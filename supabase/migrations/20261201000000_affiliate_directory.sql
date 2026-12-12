-- Sales Funnel Phase 3: Partner Directory + member affiliate links (blueprint "AUCTUM Sales Funnel & Affiliate Blueprint").
-- Additive and idempotent. Depends on 20261128000000_partner_program.sql (partners, funnel_events) and
-- 20261129000000_admin_console.sql (admin_guard, admin_log). Exchange seller click-out (?auctum-ref=) is Phase 4, not here.
--
-- Doctrine: AUCTUM never rewrites or tags a member's own outbound links; every link shows who earns.
-- Creator affiliates reuse public.partners (kind = 'creator') and the existing ?via= attribution, so they earn under the
-- APPROVED partner terms in partner_program_settings (one month of plan x locations, $399 cap, 12/yr, 2nd paid invoice,
-- 15% first month for the referee) — nothing here changes those terms or public.partner_qualify().
--
-- PLACEHOLDERS (undecided on the blueprint — Marcus to confirm): every column of affiliate_settings below.
begin;

/* ------------------------------------------------------------- settings (placeholders) */
create table if not exists public.affiliate_settings (
  id boolean primary key default true check (id),
  -- PLACEHOLDER (open question 3): AUCTUM earning third-party affiliate fees from the directory. Off by default.
  auctum_earns_enabled boolean not null default false,
  -- PLACEHOLDER (open question 7): cupper/creator partner applications. Off by default.
  creator_partners_enabled boolean not null default false,
  -- PLACEHOLDER: creators are reviewed by an admin before their partner link is issued.
  creator_requires_review boolean not null default true,
  -- PLACEHOLDER: links a member may add to their public profile.
  max_links_per_user integer not null default 12 check (max_links_per_user between 1 and 100),
  -- PLACEHOLDER copy pending legal review (FTC-style disclosure shown beside every member affiliate link).
  default_disclosure text not null default 'Affiliate link — I may earn a commission if you buy through it. AUCTUM earns nothing from it.'
    check (length(default_disclosure) between 10 and 300),
  updated_at timestamptz not null default now()
);
insert into public.affiliate_settings (id) values (true) on conflict (id) do nothing;
alter table public.affiliate_settings enable row level security;
drop policy if exists affiliate_settings_read on public.affiliate_settings;
create policy affiliate_settings_read on public.affiliate_settings for select to anon, authenticated using (true);

/* ------------------------------------------------------------- directory */
create table if not exists public.affiliate_programs (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
  name text not null check (length(name) between 2 and 80),
  category text not null check (length(category) between 2 and 40),
  personas text[] not null default '{}',
  apply_url text not null check (apply_url ~ '^https://'),
  -- AUCTUM's own referral link into the program; shown only when affiliate_settings.auctum_earns_enabled.
  auctum_ref_url text check (auctum_ref_url is null or auctum_ref_url ~ '^https://'),
  blurb text not null default '',
  active boolean not null default true,
  sort integer not null default 100,
  checked_at timestamptz, -- last time an admin confirmed the program and URL still exist
  updated_at timestamptz not null default now()
);
alter table public.affiliate_programs enable row level security;
drop policy if exists affiliate_programs_read on public.affiliate_programs;
create policy affiliate_programs_read on public.affiliate_programs for select to anon, authenticated
  using (active or public.is_platform_admin());

-- Seed: the seven programs listed on the blueprint (Partner Directory table). No AUCTUM ref URLs.
insert into public.affiliate_programs (slug, name, category, personas, apply_url, blurb, sort) values
  ('shopify', 'Shopify Affiliate Program', 'E-commerce', array['roaster', 'shop'], 'https://www.shopify.com/affiliates', 'Online store platform.', 10),
  ('square', 'Square Affiliate Program', 'POS / payments', array['shop', 'roaster'], 'https://squareup.com/us/en/affiliate', 'POS and card payments.', 20),
  ('kit', 'Kit Affiliate Program', 'Email marketing', array['roaster', 'consumer'], 'https://kit.com/affiliate', 'Email newsletters for creators and roasters.', 30),
  ('beehiiv', 'beehiiv Partner Program', 'Newsletters', array['consumer'], 'https://www.beehiiv.com/partners', 'Newsletters for cuppers and educators.', 40),
  ('klaviyo', 'Klaviyo K:Partners', 'Email / SMS (agency)', array['roaster', 'shop'], 'https://www.klaviyo.com/partners', 'For agencies serving roasters.', 50),
  ('later', 'Later Affiliate Program', 'Social scheduling', array['shop', 'consumer'], 'https://later.com/affiliate-program/', 'Social post scheduling.', 60),
  ('amazon-associates', 'Amazon Associates', 'Marketplace / gear', array['consumer', 'shop'], 'https://affiliate-program.amazon.com/', 'Brew gear and accessories.', 70)
on conflict (slug) do nothing;

/* ------------------------------------------------------------- member affiliate links */
create table if not exists public.user_affiliate_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  program_id uuid references public.affiliate_programs (id) on delete set null,
  label text not null check (length(btrim(label)) between 2 and 80),
  url text not null check (url ~ '^https://' and length(url) <= 500),
  disclosure text not null check (length(disclosure) between 10 and 300),
  public boolean not null default true,
  status text not null default 'active' check (status in ('active', 'hidden')),
  hidden_reason text,
  clicks integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists user_affiliate_links_user on public.user_affiliate_links (user_id, created_at);
alter table public.user_affiliate_links enable row level security;
drop policy if exists user_affiliate_links_own on public.user_affiliate_links;
create policy user_affiliate_links_own on public.user_affiliate_links for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.user_affiliate_links from anon, authenticated; -- writes go through the RPCs below

create or replace function public.affiliate_url_ok(p_url text) returns boolean
language sql immutable as $$
  select p_url ~ '^https://[A-Za-z0-9.-]+\.[A-Za-z]{2,}(/[^\s<>"]*)?$' and length(p_url) <= 500
$$;

create or replace function public.affiliate_link_save(p_id uuid, p_label text, p_url text, p_program uuid default null,
  p_disclosure text default null, p_public boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s affiliate_settings; r user_affiliate_links; v_url text := btrim(coalesce(p_url, ''));
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into s from affiliate_settings where id;
  if not public.affiliate_url_ok(v_url) then raise exception 'link must be a full https:// address'; end if;
  if p_program is not null and not exists (select 1 from affiliate_programs where id = p_program and active) then
    raise exception 'unknown program';
  end if;
  if p_id is null then
    if (select count(*) from user_affiliate_links where user_id = auth.uid()) >= s.max_links_per_user then
      raise exception 'you can add up to % links', s.max_links_per_user;
    end if;
    insert into user_affiliate_links (user_id, program_id, label, url, disclosure, public)
    values (auth.uid(), p_program, btrim(p_label), v_url, coalesce(nullif(btrim(p_disclosure), ''), s.default_disclosure), coalesce(p_public, true))
    returning * into r;
  else
    update user_affiliate_links set program_id = p_program, label = btrim(p_label), url = v_url,
           disclosure = coalesce(nullif(btrim(p_disclosure), ''), s.default_disclosure), public = coalesce(p_public, true)
     where id = p_id and user_id = auth.uid() returning * into r;
    if r.id is null then raise exception 'not your link'; end if;
  end if;
  return to_jsonb(r);
end $$;

create or replace function public.affiliate_link_delete(p_id uuid) returns void
language sql security definer set search_path = public as $$
  delete from user_affiliate_links where id = p_id and user_id = auth.uid();
$$;

-- Public block on /p/:handle: active, public links of the account that owns the profile. URL returned unchanged.
create or replace function public.affiliate_links_public(p_profile uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'label', l.label, 'url', l.url, 'disclosure', l.disclosure,
           'program', p.name) order by l.created_at), '[]'::jsonb)
    from user_affiliate_links l join accounts a on a.user_id = l.user_id left join affiliate_programs p on p.id = l.program_id
   where a.profile_id = p_profile and l.public and l.status = 'active';
$$;

-- Click counter + the owner's funnel ledger (Referral stage). Anyone may call; it only counts.
create or replace function public.affiliate_link_click(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_owner uuid;
begin
  update user_affiliate_links set clicks = clicks + 1 where id = p_id and status = 'active' and public returning user_id into v_owner;
  if v_owner is not null and v_owner is distinct from auth.uid() then
    insert into funnel_events (account_id, stage, source, ref) values (v_owner, 'referral', 'affiliate_link', p_id::text);
  end if;
end $$;

/* ------------------------------------------------------------- creator affiliates (reuse partners) */
create table if not exists public.affiliate_applications (
  user_id uuid primary key references auth.users (id) on delete cascade,
  pitch text not null check (length(btrim(pitch)) between 10 and 1000),
  audience_url text check (audience_url is null or audience_url ~ '^https://'),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.affiliate_applications enable row level security;
drop policy if exists affiliate_applications_own on public.affiliate_applications;
create policy affiliate_applications_own on public.affiliate_applications for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.affiliate_applications from anon, authenticated;

create or replace function public.affiliate_issue_creator(p_user uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  select code into v_code from partners where user_id = p_user;
  if v_code is null then
    loop
      v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
      exit when not exists (select 1 from partners where code = v_code);
    end loop;
    insert into partners (user_id, kind, code) values (p_user, 'creator', v_code);
  else
    update partners set kind = 'creator', status = 'active' where user_id = p_user and kind <> 'seller';
  end if;
  return v_code;
end $$;
revoke execute on function public.affiliate_issue_creator(uuid) from public, anon, authenticated;

create or replace function public.affiliate_apply(p_pitch text, p_audience_url text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s affiliate_settings; v_url text := nullif(btrim(coalesce(p_audience_url, '')), '');
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into s from affiliate_settings where id;
  if not s.creator_partners_enabled then raise exception 'creator partner applications are not open yet'; end if;
  if v_url is not null and not public.affiliate_url_ok(v_url) then raise exception 'audience link must be a full https:// address'; end if;
  insert into affiliate_applications (user_id, pitch, audience_url) values (auth.uid(), btrim(p_pitch), v_url)
  on conflict (user_id) do update set pitch = excluded.pitch, audience_url = excluded.audience_url,
    status = case when affiliate_applications.status = 'approved' then 'approved' else 'pending' end;
  if not s.creator_requires_review then
    update affiliate_applications set status = 'approved', reviewed_at = now() where user_id = auth.uid();
    perform public.affiliate_issue_creator(auth.uid());
  end if;
  return (select jsonb_build_object('status', a.status, 'code', (select code from partners where user_id = a.user_id and kind = 'creator'))
            from affiliate_applications a where a.user_id = auth.uid());
end $$;

create or replace function public.affiliate_mine() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'links', coalesce((select jsonb_agg(to_jsonb(l) order by l.created_at) from user_affiliate_links l where l.user_id = auth.uid()), '[]'::jsonb),
    'application', (select jsonb_build_object('status', a.status, 'created_at', a.created_at) from affiliate_applications a where a.user_id = auth.uid()),
    'creator_code', (select code from partners where user_id = auth.uid() and kind = 'creator' and status = 'active'),
    'settings', (select to_jsonb(s) - 'id' from affiliate_settings s where s.id)
  ) where auth.uid() is not null;
$$;

/* ------------------------------------------------------------- admin */
create or replace function public.admin_affiliate_overview() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform public.admin_guard();
  return jsonb_build_object(
    'settings', (select to_jsonb(s) from affiliate_settings s where s.id),
    'programs', coalesce((select jsonb_agg(to_jsonb(p) order by p.sort, p.name) from affiliate_programs p), '[]'::jsonb),
    'applications', coalesce((select jsonb_agg(x) from (
      select a.*, u.email from affiliate_applications a left join auth.users u on u.id = a.user_id
       order by (a.status = 'pending') desc, a.created_at desc limit 200) x), '[]'::jsonb),
    'links', coalesce((select jsonb_agg(x) from (
      select l.id, l.label, l.url, l.status, l.hidden_reason, l.public, l.clicks, l.created_at, u.email
        from user_affiliate_links l left join auth.users u on u.id = l.user_id
       order by l.created_at desc limit 300) x), '[]'::jsonb));
end $$;

create or replace function public.admin_affiliate_settings(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r affiliate_settings;
begin
  perform public.admin_guard();
  update affiliate_settings set
    auctum_earns_enabled = coalesce((p->>'auctum_earns_enabled')::boolean, auctum_earns_enabled),
    creator_partners_enabled = coalesce((p->>'creator_partners_enabled')::boolean, creator_partners_enabled),
    creator_requires_review = coalesce((p->>'creator_requires_review')::boolean, creator_requires_review),
    max_links_per_user = coalesce((p->>'max_links_per_user')::integer, max_links_per_user),
    default_disclosure = coalesce(nullif(btrim(p->>'default_disclosure'), ''), default_disclosure),
    updated_at = now()
  where id returning * into r;
  perform public.admin_log('affiliate.settings', null, to_jsonb(r));
  return to_jsonb(r);
end $$;

create or replace function public.admin_affiliate_program(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  perform public.admin_guard();
  insert into affiliate_programs (slug, name, category, personas, apply_url, auctum_ref_url, blurb, active, sort, checked_at)
  values (p->>'slug', p->>'name', p->>'category',
          coalesce((select array_agg(x) from jsonb_array_elements_text(p->'personas') x), '{}'),
          p->>'apply_url', nullif(btrim(p->>'auctum_ref_url'), ''), coalesce(p->>'blurb', ''),
          coalesce((p->>'active')::boolean, true), coalesce((p->>'sort')::integer, 100),
          case when (p->>'checked')::boolean then now() end)
  on conflict (slug) do update set name = excluded.name, category = excluded.category, personas = excluded.personas,
    apply_url = excluded.apply_url, auctum_ref_url = excluded.auctum_ref_url, blurb = excluded.blurb, active = excluded.active,
    sort = excluded.sort, checked_at = coalesce(excluded.checked_at, affiliate_programs.checked_at), updated_at = now()
  returning id into v;
  perform public.admin_log('affiliate.program', v::text, p);
  return v;
end $$;

create or replace function public.admin_affiliate_application(p_user uuid, p_action text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  perform public.admin_guard();
  if p_action not in ('approve', 'reject') then raise exception 'unknown action'; end if;
  update affiliate_applications set status = case when p_action = 'approve' then 'approved' else 'rejected' end,
         reviewed_by = auth.uid(), reviewed_at = now() where user_id = p_user;
  if not found then raise exception 'no application'; end if;
  if p_action = 'approve' then v_code := public.affiliate_issue_creator(p_user);
  else update partners set status = 'paused' where user_id = p_user and kind = 'creator';
  end if;
  perform public.admin_log('affiliate.application.' || p_action, p_user::text, jsonb_build_object('code', v_code));
  return jsonb_build_object('user_id', p_user, 'action', p_action, 'code', v_code);
end $$;

create or replace function public.admin_affiliate_link(p_link uuid, p_action text, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.admin_guard();
  if p_action not in ('hide', 'restore') then raise exception 'unknown action'; end if;
  update user_affiliate_links set status = case when p_action = 'hide' then 'hidden' else 'active' end,
         hidden_reason = case when p_action = 'hide' then nullif(btrim(p_reason), '') end where id = p_link;
  if not found then raise exception 'unknown link'; end if;
  perform public.admin_log('affiliate.link.' || p_action, p_link::text, jsonb_build_object('reason', p_reason));
  return jsonb_build_object('id', p_link, 'action', p_action);
end $$;

grant execute on function public.affiliate_link_save(uuid, text, text, uuid, text, boolean) to authenticated;
grant execute on function public.affiliate_link_delete(uuid) to authenticated;
grant execute on function public.affiliate_links_public(uuid) to anon, authenticated;
grant execute on function public.affiliate_link_click(uuid) to anon, authenticated;
grant execute on function public.affiliate_apply(text, text) to authenticated;
grant execute on function public.affiliate_mine() to authenticated;
grant execute on function public.admin_affiliate_overview() to authenticated;
grant execute on function public.admin_affiliate_settings(jsonb) to authenticated;
grant execute on function public.admin_affiliate_program(jsonb) to authenticated;
grant execute on function public.admin_affiliate_application(uuid, text) to authenticated;
grant execute on function public.admin_affiliate_link(uuid, text, text) to authenticated;

commit;
