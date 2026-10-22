-- Settings: profile, contact and website details; avatars and logos; email reply-to and invoice
-- payment instructions; POS links (ingest tokens); platform admins and integration keys kept in
-- Supabase Vault (write-only from the Settings page, read only by Edge Functions).
--
-- Also closes two gaps found while adding settings: a member could edit their own
-- profiles.reputation_score and accounts.persona_tier (which scopes free features).

begin;

/* ---------------------------------------------------------------- locks */

create or replace function public.profile_guard() returns trigger
language plpgsql as $$
begin
  if coalesce(auth.role(), '') = 'service_role' or current_user in ('postgres', 'supabase_admin')
     or coalesce(current_setting('app.tenant_write', true), '') = 'on' then
    return new;
  end if;
  if new.user_id is distinct from old.user_id or new.persona_tier is distinct from old.persona_tier
     or new.reputation_score is distinct from old.reputation_score or new.is_distiller is distinct from old.is_distiller then
    raise exception 'persona, reputation and verification fields are set by Auctum, not edited by members' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists profile_guard on public.profiles;
create trigger profile_guard before update on public.profiles for each row execute function public.profile_guard();

create or replace function public.account_guard() returns trigger
language plpgsql as $$
begin
  if coalesce(auth.role(), '') = 'service_role' or current_user in ('postgres', 'supabase_admin')
     or coalesce(current_setting('app.tenant_write', true), '') = 'on' then
    return new;
  end if;
  if new.user_id is distinct from old.user_id or new.persona_tier is distinct from old.persona_tier or new.profile_id is distinct from old.profile_id then
    raise exception 'your persona and profile link are fixed — contact Auctum to change persona' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists account_guard on public.accounts;
create trigger account_guard before update on public.accounts for each row execute function public.account_guard();

/* ---------------------------------------------------------------- profile + contact details */

alter table public.profiles
  add column if not exists logo_url text,
  add column if not exists website text check (website is null or website ~* '^https?://[^\s]+$'),
  add column if not exists instagram text,
  add column if not exists facebook text,
  add column if not exists tiktok text,
  add column if not exists whatsapp text,
  add column if not exists phone_public text;

alter table public.accounts
  add column if not exists phone text check (phone is null or phone ~ '^\+?[0-9 ()-]{6,24}$'),
  add column if not exists show_phone boolean not null default false,
  add column if not exists reply_to_email text check (reply_to_email is null or reply_to_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  add column if not exists invoice_payment_instructions text not null default '' check (length(invoice_payment_instructions) <= 1000),
  add column if not exists default_currency text not null default 'USD' check (default_currency ~ '^[A-Z]{3}$'),
  add column if not exists timezone text not null default 'Asia/Ho_Chi_Minh';

-- the phone shows on the public profile only when the member says so
create or replace function public.account_phone_public() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.profile_id is not null and (tg_op = 'INSERT' or new.phone is distinct from old.phone or new.show_phone is distinct from old.show_phone) then
    perform set_config('app.tenant_write', 'on', true);
    update profiles set phone_public = case when new.show_phone then new.phone end where id = new.profile_id;
    perform set_config('app.tenant_write', 'off', true);
  end if;
  return new;
end $$;
drop trigger if exists account_phone_public on public.accounts;
create trigger account_phone_public after insert or update on public.accounts for each row execute function public.account_phone_public();

do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'])
    on conflict (id) do nothing;
    drop policy if exists avatars_write on storage.objects;
    create policy avatars_write on storage.objects for insert to authenticated
      with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
    drop policy if exists avatars_update on storage.objects;
    create policy avatars_update on storage.objects for update to authenticated
      using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
    drop policy if exists avatars_delete on storage.objects;
    create policy avatars_delete on storage.objects for delete to authenticated
      using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
end $$;

/* ---------------------------------------------------------------- email reply-to + invoice instructions */

alter table public.email_queue add column if not exists reply_to text;

create or replace function public.email_reply_to() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.reply_to is null and new.account_id is not null then
    select reply_to_email into new.reply_to from accounts where user_id = new.account_id;
  end if;
  return new;
end $$;
drop trigger if exists email_reply_to on public.email_queue;
create trigger email_reply_to before insert on public.email_queue for each row execute function public.email_reply_to();

-- invoices fall back to the seller's saved payment instructions
create or replace function public.invoice_default_notes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if btrim(coalesce(new.notes, '')) = '' then
    select invoice_payment_instructions into new.notes from accounts where user_id = new.seller_account_id;
    new.notes := coalesce(new.notes, '');
  end if;
  return new;
end $$;
drop trigger if exists invoice_default_notes on public.invoices;
create trigger invoice_default_notes before insert on public.invoices for each row execute function public.invoice_default_notes();

/* ---------------------------------------------------------------- feature check for a given account (server side) */

create or replace function public.account_has_feature(p_user uuid, feature text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from billing_plans p where p.amount_cents = 0 and p.active and feature = any (p.features)
       and (feature like 'tool:%' or p.persona_tier = (select persona_tier from accounts where user_id = p_user))
  ) or exists (
    select 1 from billing_subscriptions s join billing_plans p on p.code = s.plan_code
     where s.user_id = p_user and s.status in ('active', 'trialing') and (s.current_period_end is null or s.current_period_end > now()) and feature = any (p.features)
  );
$$;
revoke all on function public.account_has_feature(uuid, text) from public, anon, authenticated;

/* ---------------------------------------------------------------- POS links */

create table if not exists public.pos_links (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  provider text not null check (provider in ('square', 'toast', 'clover', 'lightspeed', 'sapo', 'kiotviet', 'other')),
  label text not null default '' check (length(label) <= 80),
  token_hash text not null unique,
  token_last4 text not null,
  last_used_at timestamptz,
  sales_imported int not null default 0,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.pos_links enable row level security;
revoke all on public.pos_links from anon, authenticated;
grant select on public.pos_links to authenticated;
drop policy if exists pos_links_own on public.pos_links;
create policy pos_links_own on public.pos_links for select to authenticated using (account_id = auth.uid());

create unique index if not exists pos_sales_external on public.pos_sales (account_id, ticket) where ticket like 'ext:%';

create or replace function public.create_pos_link(p_provider text, p_label text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_token text := encode(extensions.gen_random_bytes(24), 'hex'); l pos_links;
begin
  if not public.tenant_can('tool:pos-integration') then raise exception 'POS linking is part of Shop Pro' using errcode = '42501'; end if;
  if (select count(*) from pos_links where account_id = auth.uid() and revoked_at is null) >= 5 then raise exception 'up to 5 active POS links'; end if;
  insert into pos_links (account_id, provider, label, token_hash, token_last4)
  values (auth.uid(), p_provider, left(coalesce(p_label, ''), 80), encode(extensions.digest(v_token, 'sha256'), 'hex'), right(v_token, 4))
  returning * into l;
  -- the token is shown once; only its hash is stored
  return jsonb_build_object('id', l.id, 'token', v_token, 'provider', l.provider);
end $$;

create or replace function public.revoke_pos_link(p_link uuid) returns boolean
language sql security definer set search_path = public as $$
  update pos_links set revoked_at = now() where id = p_link and account_id = auth.uid() and revoked_at is null returning true;
$$;

-- Called by the pos-ingest Edge Function (service role). Lines: [{external_id, sku, qty, unit_price, sold_at}]
create or replace function public.pos_ingest(p_token text, p_sales jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l pos_links; s jsonb; mi menu_items; v_new int := 0; v_dup int := 0; v_unknown jsonb := '[]'::jsonb; v_ticket text;
begin
  select * into l from pos_links where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex') and revoked_at is null;
  if l.id is null then raise exception 'unknown or revoked POS link' using errcode = '28000'; end if;
  if not public.account_has_feature(l.account_id, 'tool:pos-integration') then raise exception 'the linked account no longer has POS integration' using errcode = '42501'; end if;
  if jsonb_typeof(p_sales) <> 'array' or jsonb_array_length(p_sales) > 500 then raise exception 'send 1–500 sales per request'; end if;
  perform set_config('app.tenant_write', 'on', true);
  for s in select * from jsonb_array_elements(p_sales) loop
    if coalesce(s ->> 'external_id', '') = '' or (s ->> 'qty') !~ '^[0-9]+$' or (s ->> 'unit_price') !~ '^[0-9]+(\.[0-9]+)?$' then
      v_unknown := v_unknown || jsonb_build_object('external_id', s ->> 'external_id', 'reason', 'external_id, integer qty and unit_price are required');
      continue;
    end if;
    select * into mi from menu_items where sku = s ->> 'sku' or (barcode is not null and barcode = s ->> 'sku') limit 1;
    if mi.id is null then
      v_unknown := v_unknown || jsonb_build_object('external_id', s ->> 'external_id', 'sku', s ->> 'sku', 'reason', 'no menu item with that SKU or barcode');
      continue;
    end if;
    v_ticket := 'ext:' || l.provider || ':' || left(s ->> 'external_id', 80);
    insert into pos_sales (shop_id, menu_item_id, qty, unit_price, sold_at, ticket, account_id)
    values (mi.shop_id, mi.id, (s ->> 'qty')::int, (s ->> 'unit_price')::numeric, coalesce((s ->> 'sold_at')::timestamptz, now()), v_ticket, l.account_id)
    on conflict (account_id, ticket) where ticket like 'ext:%' do nothing;
    if found then v_new := v_new + 1; else v_dup := v_dup + 1; end if;
  end loop;
  perform set_config('app.tenant_write', 'off', true);
  update pos_links set last_used_at = now(), sales_imported = sales_imported + v_new where id = l.id;
  return jsonb_build_object('imported', v_new, 'duplicates', v_dup, 'skipped', v_unknown);
end $$;
revoke all on function public.pos_ingest(text, jsonb) from public, anon, authenticated;

/* ---------------------------------------------------------------- platform admins + integration keys (Vault) */

create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.platform_admins enable row level security;
revoke all on public.platform_admins from anon, authenticated;

create or replace function public.is_platform_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from platform_admins where user_id = auth.uid());
$$;
grant execute on function public.is_platform_admin() to authenticated;

-- the keys the Settings page may set (stored in Vault as app_<NAME>)
create or replace function public.integration_key_names() returns text[]
language sql immutable as $$
  select array['ANTHROPIC_API_KEY', 'COPARTNER_DAILY_LIMIT', 'FALLBACK_AI_API_KEY', 'FALLBACK_AI_PROVIDER', 'FALLBACK_AI_MODEL',
               'EMAIL_PROVIDER', 'RESEND_API_KEY', 'POSTMARK_SERVER_TOKEN', 'EMAIL_FROM',
               'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'SITE_URL']::text[];
$$;

create or replace function public.admin_set_integration_key(p_name text, p_value text) returns jsonb
language plpgsql security definer set search_path = public, vault as $$
declare v_id uuid; v_secret text := btrim(coalesce(p_value, ''));
begin
  if not public.is_platform_admin() then raise exception 'platform admins only' using errcode = '42501'; end if;
  if not p_name = any (public.integration_key_names()) then raise exception 'unknown setting %', p_name; end if;
  select id into v_id from vault.secrets where name = 'app_' || p_name;
  if v_secret = '' then
    if v_id is not null then delete from vault.secrets where id = v_id; end if;
    return jsonb_build_object('name', p_name, 'set', false);
  end if;
  if length(v_secret) > 4000 then raise exception 'value too long'; end if;
  if v_id is null then perform vault.create_secret(v_secret, 'app_' || p_name, 'Set from Auctum Settings');
  else perform vault.update_secret(v_id, v_secret);
  end if;
  return jsonb_build_object('name', p_name, 'set', true);
end $$;

-- status for the Settings page: never the value, only whether it is set, its last 4 characters and when
create or replace function public.admin_integration_status() returns jsonb
language plpgsql stable security definer set search_path = public, vault as $$
begin
  if not public.is_platform_admin() then raise exception 'platform admins only' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_object_agg(n, jsonb_build_object('set', d.decrypted_secret is not null, 'last4', case when n in ('EMAIL_PROVIDER', 'FALLBACK_AI_PROVIDER', 'FALLBACK_AI_MODEL', 'EMAIL_FROM', 'SITE_URL', 'COPARTNER_DAILY_LIMIT', 'GOOGLE_CLIENT_ID') then d.decrypted_secret else right(d.decrypted_secret, 4) end, 'updated', s.updated_at))
      from unnest(public.integration_key_names()) n
      left join vault.secrets s on s.name = 'app_' || n
      left join vault.decrypted_secrets d on d.id = s.id), '{}'::jsonb);
end $$;

-- Edge Functions only (service role): the values set from Settings
create or replace function public.platform_integration_keys() returns jsonb
language sql stable security definer set search_path = public, vault as $$
  select coalesce(jsonb_object_agg(substring(name from 5), decrypted_secret), '{}'::jsonb)
    from vault.decrypted_secrets where name like 'app\_%' escape '\' and substring(name from 5) = any (public.integration_key_names());
$$;

revoke all on function public.admin_set_integration_key(text, text), public.admin_integration_status(), public.platform_integration_keys() from public, anon, authenticated;
grant execute on function public.admin_set_integration_key(text, text), public.admin_integration_status() to authenticated;
grant execute on function public.platform_integration_keys() to service_role;
grant execute on function public.pos_ingest(text, jsonb), public.account_has_feature(uuid, text) to service_role;
revoke all on function public.create_pos_link(text, text), public.revoke_pos_link(uuid) from public, anon;
grant execute on function public.create_pos_link(text, text), public.revoke_pos_link(uuid) to authenticated;

-- the owner account named on the hosted project is the first platform admin (no-op elsewhere)
insert into public.platform_admins (user_id)
select id from auth.users where lower(email) = 'wylder.mccarty@gmail.com'
on conflict do nothing;

commit;

notify pgrst, 'reload schema';
