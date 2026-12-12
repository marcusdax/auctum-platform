-- Cupper Pro Shop Circles, Phase 1 (blueprint "Cupper Pro Shop Circles Blueprint", decisions approved 2026-10-25).
-- Additive and idempotent. Depends on 20261128000000_partner_program.sql and 20261129000000_admin_console.sql.
--
--   circles      one per owner: a shop location (shop account + location label) or a roaster org (roaster account).
--                Same rules for both. owner_id is the owner's auth user (accounts.user_id); credit goes there.
--   members      anyone can join (no certification gate). Role is derived: certified cuppers (is_certified_cupper)
--                are 'cupper' and may submit official scores; everyone else is 'observer' (taster).
--                One active home circle per member; switching is allowed once per 90 days. The 90-day rule and
--                refund terms must be accepted at join (terms_version recorded).
--   referral     joining through a circle link creates a partner_referrals row (circle_id set) for the owner, so the
--                existing checkout discount (15% first month) and invoice.paid qualification apply unchanged.
--                Circle referrals credit a fixed $19 on the 2nd paid invoice, with no yearly count cap. The referring
--                owner keeps the credit when the member later switches circles.
--   credit       bill-only at launch: partner_credits rows are plan credit. Cash payouts are NOT enabled (phase 4);
--                cash_eligible_at records the hold period for later.
--   safeguards   staff self-referral flag (owner or listed circle staff), one referral per card / household hooks
--                (hashes recorded by the service role), flagged referrals are held for admin review.
begin;

/* ------------------------------------------------------------- settings */
create table if not exists public.circle_settings (
  id boolean primary key default true check (id),
  reward_cents integer not null default 1900 check (reward_cents > 0),
  switch_cooldown_days integer not null default 90 check (switch_cooldown_days between 1 and 365),
  cash_hold_days integer not null default 60 check (cash_hold_days between 0 and 365),
  cash_payouts_enabled boolean not null default false check (cash_payouts_enabled = false), -- phase 4 lifts this
  terms_version text not null default '2026-10-25',
  updated_at timestamptz not null default now()
);
insert into public.circle_settings (id) values (true) on conflict (id) do nothing;
alter table public.circle_settings enable row level security;
drop policy if exists circle_settings_read on public.circle_settings;
create policy circle_settings_read on public.circle_settings for select to anon, authenticated using (true);

/* ------------------------------------------------------------- circles */
create table if not exists public.circles (
  id uuid primary key default gen_random_uuid(),
  owner_type text not null check (owner_type in ('shop_location', 'roaster_org')),
  owner_id uuid not null references auth.users (id) on delete cascade,
  location_label text not null default '' check (length(location_label) <= 120), -- shop location name; '' for roaster orgs
  slug text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$'),
  name text not null check (length(btrim(name)) between 3 and 80),
  blurb text not null default '' check (length(blurb) <= 500),
  status text not null default 'active' check (status in ('active', 'paused')),
  created_at timestamptz not null default now(),
  unique (owner_type, owner_id, location_label)
);
create index if not exists circles_owner on public.circles (owner_id);
alter table public.circles enable row level security;
revoke insert, update, delete on public.circles from anon, authenticated;
drop policy if exists circles_read on public.circles;
create policy circles_read on public.circles for select to anon, authenticated
  using (status = 'active' or owner_id = auth.uid() or public.is_platform_admin());

create table if not exists public.circle_staff (
  circle_id uuid not null references public.circles (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (circle_id, user_id)
);
alter table public.circle_staff enable row level security;
revoke insert, update, delete on public.circle_staff from anon, authenticated;

create table if not exists public.circle_members (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  terms_version text not null,
  terms_accepted_at timestamptz not null default now(),
  referral_id uuid references public.partner_referrals (id) on delete set null -- set only on the join that referred them
);
create unique index if not exists circle_members_one_home on public.circle_members (user_id) where left_at is null;
create index if not exists circle_members_circle on public.circle_members (circle_id) where left_at is null;
alter table public.circle_members enable row level security;
revoke insert, update, delete on public.circle_members from anon, authenticated;

-- owner or listed staff of a circle (one helper for shop locations and roaster orgs alike)
create or replace function public.is_circle_owner_staff(p_circle uuid, p_user uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from circles c where c.id = p_circle and c.owner_id = p_user)
      or exists (select 1 from circle_staff s where s.circle_id = p_circle and s.user_id = p_user);
$$;
grant execute on function public.is_circle_owner_staff(uuid, uuid) to authenticated;

drop policy if exists circle_staff_read on public.circle_staff;
create policy circle_staff_read on public.circle_staff for select to authenticated
  using (user_id = auth.uid() or public.is_circle_owner_staff(circle_id) or public.is_platform_admin());
drop policy if exists circle_members_read on public.circle_members;
create policy circle_members_read on public.circle_members for select to authenticated
  using (user_id = auth.uid() or public.is_circle_owner_staff(circle_id) or public.is_platform_admin());

-- derived role: only certified cuppers submit official scores
create or replace function public.circle_role(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when public.is_certified_cupper(p_user) then 'cupper' else 'observer' end;
$$;
grant execute on function public.circle_role(uuid) to authenticated;

/* ------------------------------------------------------------- referral extensions */
alter table public.partner_referrals add column if not exists circle_id uuid references public.circles (id) on delete set null;
alter table public.partner_referrals add column if not exists flags text[] not null default '{}';
alter table public.partner_referrals add column if not exists review_status text not null default 'clear'
  check (review_status in ('clear', 'held', 'released', 'void'));
alter table public.partner_credits add column if not exists cash_eligible_at timestamptz; -- hold period; cash is phase 4
alter table public.partner_credits drop constraint if exists partner_credits_status_check;
alter table public.partner_credits add constraint partner_credits_status_check check (status in ('credited', 'held', 'reversed'));

-- one-referral-per-card / per-household hooks: the service role records salted hashes, never raw values
create table if not exists public.referral_fingerprints (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('card', 'household')),
  hash text not null check (length(hash) between 16 and 128),
  created_at timestamptz not null default now(),
  unique (user_id, kind, hash)
);
create index if not exists referral_fingerprints_hash on public.referral_fingerprints (kind, hash);
alter table public.referral_fingerprints enable row level security;
revoke all on public.referral_fingerprints from anon, authenticated;

create or replace function public.circle_record_fingerprint(p_user uuid, p_kind text, p_hash text) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into referral_fingerprints (user_id, kind, hash) values (p_user, p_kind, p_hash) on conflict do nothing;
  -- another referred account already used this card / household: flag this member's referral for review
  if exists (select 1 from referral_fingerprints f join partner_referrals r on r.referee_user_id = f.user_id
              where f.kind = p_kind and f.hash = p_hash and f.user_id <> p_user) then
    update partner_referrals set flags = array(select distinct unnest(flags || ('duplicate_' || p_kind))), review_status = 'held'
     where referee_user_id = p_user and review_status = 'clear';
  end if;
end $$;
revoke execute on function public.circle_record_fingerprint(uuid, text, text) from public, anon, authenticated;

/* ------------------------------------------------------------- owner RPCs */
create or replace function public.circle_create(p_owner_type text, p_name text, p_slug text, p_location text default '', p_blurb text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_tier text; c circles; v_code text;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select persona_tier into v_tier from accounts where user_id = auth.uid();
  if not ((p_owner_type = 'shop_location' and v_tier = 'shop') or (p_owner_type = 'roaster_org' and v_tier = 'roaster')) then
    raise exception 'circles are run by shop or roaster accounts' using errcode = '42501';
  end if;
  insert into circles (owner_type, owner_id, location_label, slug, name, blurb)
  values (p_owner_type, auth.uid(), case when p_owner_type = 'shop_location' then btrim(coalesce(p_location, '')) else '' end,
          lower(btrim(p_slug)), btrim(p_name), coalesce(p_blurb, ''))
  returning * into c;
  -- the owner needs a partner row so circle referrals ride the partner program
  if not exists (select 1 from partners where user_id = auth.uid()) then
    loop
      v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
      exit when not exists (select 1 from partners where code = v_code);
    end loop;
    insert into partners (user_id, kind, code) values (auth.uid(), 'seller', v_code);
  end if;
  insert into funnel_events (account_id, stage, source, ref) values (auth.uid(), 'attract', 'circle_created', c.slug);
  return to_jsonb(c);
end $$;

create or replace function public.circle_staff_set(p_circle uuid, p_user uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from circles where id = p_circle and owner_id = auth.uid()) then
    raise exception 'only the circle owner manages staff' using errcode = '42501';
  end if;
  if p_on then insert into circle_staff (circle_id, user_id) values (p_circle, p_user) on conflict do nothing;
  else delete from circle_staff where circle_id = p_circle and user_id = p_user; end if;
end $$;

create or replace function public.circle_owner_summary(p_circle uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_circle_owner_staff(p_circle) then raise exception 'circle staff only' using errcode = '42501'; end if;
  return jsonb_build_object(
    'circle', (select to_jsonb(c) from circles c where c.id = p_circle),
    'members', (select count(*) from circle_members where circle_id = p_circle and left_at is null),
    'cuppers', (select count(*) from circle_members m where m.circle_id = p_circle and m.left_at is null and public.is_certified_cupper(m.user_id)),
    'referrals', (select jsonb_build_object(
        'pending', count(*) filter (where status = 'pending'),
        'qualified', count(*) filter (where status = 'qualified'),
        'held', count(*) filter (where review_status = 'held'))
      from partner_referrals where circle_id = p_circle),
    'credit_cents', (select coalesce(sum(pc.amount_cents), 0) from partner_credits pc join partner_referrals r on r.id = pc.referral_id
                      where r.circle_id = p_circle and pc.status = 'credited'),
    'staff', coalesce((select jsonb_agg(user_id) from circle_staff where circle_id = p_circle), '[]'::jsonb));
end $$;

/* ------------------------------------------------------------- member RPCs */
create or replace function public.circle_public(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', c.id, 'slug', c.slug, 'name', c.name, 'blurb', c.blurb, 'owner_type', c.owner_type,
           'location_label', c.location_label,
           'members', (select count(*) from circle_members m where m.circle_id = c.id and m.left_at is null),
           'terms_version', (select terms_version from circle_settings where id),
           'switch_cooldown_days', (select switch_cooldown_days from circle_settings where id))
    from circles c where c.slug = lower(btrim(p_slug)) and c.status = 'active';
$$;

create or replace function public.circle_join(p_slug text, p_terms_version text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c circles; st circle_settings; cur circle_members; v_last timestamptz; v_ref uuid; v_flags text[] := '{}'; v_status text;
begin
  if auth.uid() is null then return jsonb_build_object('status', 'signed_out'); end if;
  select * into st from circle_settings where id;
  if p_terms_version is distinct from st.terms_version then raise exception 'accept the current circle terms first' using errcode = '22023'; end if;
  select * into c from circles where slug = lower(btrim(p_slug)) and status = 'active';
  if c.id is null then return jsonb_build_object('status', 'unknown_circle'); end if;
  select * into cur from circle_members where user_id = auth.uid() and left_at is null for update;
  if cur.circle_id = c.id then return jsonb_build_object('status', 'already_member', 'role', public.circle_role(auth.uid())); end if;
  if cur.id is not null then
    select max(joined_at) into v_last from circle_members where user_id = auth.uid();
    if v_last > now() - make_interval(days => st.switch_cooldown_days) then
      return jsonb_build_object('status', 'cooldown', 'next_switch_at', v_last + make_interval(days => st.switch_cooldown_days));
    end if;
    update circle_members set left_at = now() where id = cur.id;
  end if;

  -- referral: only a member's first attribution counts, never for existing customers; the referrer keeps it on switch
  if c.owner_id <> auth.uid()
     and not exists (select 1 from partner_referrals where referee_user_id = auth.uid())
     and not exists (select 1 from billing_subscriptions where user_id = auth.uid()) then
    if exists (select 1 from circle_staff s where s.circle_id = c.id and s.user_id = auth.uid()) then v_flags := v_flags || 'staff_self_referral'::text; end if;
    insert into partner_referrals (partner_user_id, referee_user_id, landing_path, circle_id, flags, review_status)
    values (c.owner_id, auth.uid(), '/c/' || c.slug, c.id, v_flags, case when cardinality(v_flags) > 0 then 'held' else 'clear' end)
    returning id into v_ref;
    insert into funnel_events (account_id, stage, source, ref) values (c.owner_id, 'referral', 'circle_link', c.slug);
  elsif c.owner_id = auth.uid() then
    v_status := 'owner';
  end if;

  insert into circle_members (circle_id, user_id, terms_version, referral_id) values (c.id, auth.uid(), st.terms_version, v_ref);
  insert into funnel_events (account_id, stage, source, ref) values (c.owner_id, 'capture', 'circle_join', c.slug);
  return jsonb_build_object('status', coalesce(v_status, case when cur.id is null then 'joined' else 'switched' end),
                            'role', public.circle_role(auth.uid()), 'referred', v_ref is not null);
end $$;

create or replace function public.circle_mine() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'home', (select jsonb_build_object('circle', to_jsonb(c), 'joined_at', m.joined_at, 'role', public.circle_role(auth.uid()))
               from circle_members m join circles c on c.id = m.circle_id where m.user_id = auth.uid() and m.left_at is null),
    'next_switch_at', (select max(joined_at) + make_interval(days => (select switch_cooldown_days from circle_settings where id))
                         from circle_members where user_id = auth.uid()),
    'owned', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at) from circles c where c.owner_id = auth.uid()), '[]'::jsonb))
  where auth.uid() is not null;
$$;

/* ------------------------------------------------------------- qualification (replaces partner_qualify) */
-- Identical to 20261128000000 for non-circle referrals. Circle referrals: fixed circle_settings.reward_cents, no yearly
-- count cap, credit is held (status 'held') while the referral is flagged for review.
create or replace function public.partner_qualify() returns trigger
language plpgsql security definer set search_path = public as $$
declare r partner_referrals; st partner_program_settings; cs circle_settings; v_paid integer; v_plan integer; v_year integer; v_amount integer;
begin
  if coalesce(new.amount_paid_cents, 0) <= 0 then return new; end if;
  select * into r from partner_referrals where referee_user_id = new.user_id and status = 'pending' for update;
  if r.id is null then return new; end if;
  select * into st from partner_program_settings where id;
  select count(*) into v_paid from billing_invoices where user_id = new.user_id and amount_paid_cents > 0;
  update partner_referrals set paid_invoices = v_paid, plan_code = coalesce(new.plan_code, plan_code), quantity = new.quantity where id = r.id;
  if v_paid < coalesce(st.qualify_after_paid_invoices, 2) then return new; end if;
  update partner_referrals set status = 'qualified', qualified_at = now() where id = r.id;
  insert into funnel_events (account_id, stage, source, ref) values (r.partner_user_id, 'referral',
    case when r.circle_id is null then 'partner_qualified' else 'circle_qualified' end, new.plan_code);
  if r.circle_id is not null then
    select * into cs from circle_settings where id;
    if r.review_status = 'void' then return new; end if;
    insert into partner_credits (user_id, referral_id, amount_cents, note, status, cash_eligible_at)
    values (r.partner_user_id, r.id, cs.reward_cents, 'circle referral qualified: ' || coalesce(new.plan_code, '?'),
            case when r.review_status = 'held' then 'held' else 'credited' end, now() + make_interval(days => cs.cash_hold_days))
    on conflict (referral_id) do nothing;
    return new;
  end if;
  select amount_cents into v_plan from billing_plans where code = new.plan_code;
  select count(*) into v_year from partner_credits where user_id = r.partner_user_id and status = 'credited'
    and created_at >= date_trunc('year', now());
  v_amount := public.partner_reward_cents(v_plan, new.quantity, v_year);
  if v_amount is not null and v_amount > 0 then
    insert into partner_credits (user_id, referral_id, amount_cents, note)
    values (r.partner_user_id, r.id, v_amount, 'referral qualified: ' || coalesce(new.plan_code, '?') || ' x' || new.quantity)
    on conflict (referral_id) do nothing;
  end if;
  return new;
end $$;

/* ------------------------------------------------------------- admin review */
create or replace function public.admin_circles_overview() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform public.admin_guard();
  return jsonb_build_object(
    'settings', (select to_jsonb(s) from circle_settings s where s.id),
    'circles', coalesce((select jsonb_agg(x) from (
      select c.*, u.email as owner_email,
             (select count(*) from circle_members m where m.circle_id = c.id and m.left_at is null) as members,
             (select count(*) from partner_referrals r where r.circle_id = c.id) as referrals
        from circles c left join auth.users u on u.id = c.owner_id order by c.created_at desc limit 200) x), '[]'::jsonb),
    'referrals', coalesce((select jsonb_agg(x) from (
      select r.id, r.status, r.review_status, r.flags, r.paid_invoices, r.created_at, r.qualified_at, c.slug as circle_slug,
             ru.email as referee_email,
             (select jsonb_build_object('amount_cents', pc.amount_cents, 'status', pc.status) from partner_credits pc where pc.referral_id = r.id) as credit
        from partner_referrals r join circles c on c.id = r.circle_id left join auth.users ru on ru.id = r.referee_user_id
       order by (r.review_status = 'held') desc, r.created_at desc limit 300) x), '[]'::jsonb));
end $$;

-- release a held circle referral (credit becomes 'credited') or void it (credit reversed)
create or replace function public.admin_circle_review(p_referral uuid, p_action text, p_note text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare r partner_referrals;
begin
  perform public.admin_guard();
  select * into r from partner_referrals where id = p_referral and circle_id is not null;
  if r.id is null then raise exception 'unknown circle referral'; end if;
  if p_action = 'release' then
    update partner_referrals set review_status = 'released' where id = r.id;
    update partner_credits set status = 'credited', reviewed_by = auth.uid() where referral_id = r.id and status = 'held';
  elsif p_action = 'void' then
    update partner_referrals set review_status = 'void', status = 'void' where id = r.id;
    update partner_credits set status = 'reversed', reviewed_by = auth.uid() where referral_id = r.id;
  else raise exception 'unknown action';
  end if;
  perform public.admin_log('circle.referral_' || p_action, r.id::text, jsonb_build_object('note', p_note, 'flags', r.flags));
  return jsonb_build_object('referral', r.id, 'action', p_action);
end $$;

grant execute on function public.circle_create(text, text, text, text, text) to authenticated;
grant execute on function public.circle_staff_set(uuid, uuid, boolean) to authenticated;
grant execute on function public.circle_owner_summary(uuid) to authenticated;
grant execute on function public.circle_public(text) to anon, authenticated;
grant execute on function public.circle_join(text, text) to authenticated;
grant execute on function public.circle_mine() to authenticated;
grant execute on function public.admin_circles_overview() to authenticated;
grant execute on function public.admin_circle_review(uuid, text, text) to authenticated;

commit;
