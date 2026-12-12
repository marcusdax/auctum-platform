-- PATRON: the premium access point into AUCTUM.COFFEE for top-tier buyers who commission high-value Foundry lots.
--
--   * A fifth persona, 'patron'. It cannot be chosen at sign-up (handle_new_auth_user still coerces unknown tiers to
--     'consumer'). A signed-in consumer applies; a platform admin approves or declines; approval is the only door in.
--   * A commission is the patron's brief: a tier, a quantity, how it is delivered (roasted or green), and either a named
--     roaster (and optionally a named farm and a nominated cupper team) or the board, which any roaster may claim. A
--     roaster accepts it by creating an ordinary Phase 3 lot request, so every later stage is the existing lifecycle
--     (requested → … → feedback), the existing independent cupping gate and the existing ledger leaves.
--   * The patron never reads the lot rows or their events directly (those carry private notes between the farm and the
--     roaster). The patron reads through security-definer RPCs that return a fixed, narrow shape: the provenance dossier.
--   * FEES ARE UNCHANGED. This migration adds no rate, no fee column and no money movement. The fulfilling roaster is the
--     roaster of record and the existing lot terms apply to it. Whether a patron pays AUCTUM anything is a decision for the
--     owner (docs/patron.md). Funding stays off.
-- Additive. Re-runnable.

begin;

/* ------------------------------------------------------------------ the persona */

alter table public.accounts drop constraint if exists accounts_persona_tier_check;
alter table public.accounts add constraint accounts_persona_tier_check
  check (persona_tier = any (array['farmer', 'roaster', 'shop', 'consumer', 'patron']));
alter table public.profiles drop constraint if exists profiles_persona_tier_check;
alter table public.profiles add constraint profiles_persona_tier_check
  check (persona_tier = any (array['farmer', 'roaster', 'shop', 'consumer', 'patron']));
-- tier_rank is generated from persona_tier; a patron ranks after the consumer
alter table public.profiles alter column tier_rank set expression as (
  case persona_tier when 'farmer' then 1 when 'roaster' then 2 when 'shop' then 3 when 'consumer' then 4 when 'patron' then 5 else null end);

create or replace function public.patron_set_persona(p_user uuid, p_tier text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('app.tenant_write', 'on', true);
  update accounts set persona_tier = p_tier, updated_at = now() where user_id = p_user;
  update profiles set persona_tier = p_tier where user_id = p_user;
  perform set_config('app.tenant_write', 'off', true);
end $$;
revoke all on function public.patron_set_persona(uuid, text) from public, anon, authenticated;

-- admin_set_tier keeps its behavior and gains the fifth tier (still admin-only and audited)
create or replace function public.admin_set_tier(p_user uuid, p_tier text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old text;
begin
  perform public.admin_guard();
  if p_tier not in ('farmer', 'roaster', 'shop', 'consumer', 'patron') then raise exception 'unknown tier'; end if;
  select persona_tier into v_old from accounts where user_id = p_user;
  insert into accounts (user_id, persona_tier) values (p_user, p_tier)
    on conflict (user_id) do update set persona_tier = excluded.persona_tier, updated_at = now();
  perform public.admin_log('account.set_tier', p_user::text, jsonb_build_object('from', v_old, 'to', p_tier));
  return jsonb_build_object('user_id', p_user, 'persona_tier', p_tier);
end $$;

/* ------------------------------------------------------------------ applications */

create table if not exists public.patron_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  organization text not null check (length(btrim(organization)) between 2 and 160),
  role_title text check (role_title is null or length(role_title) <= 120),
  website text check (website is null or length(website) <= 200),
  scale text not null check (scale in ('first_lot', 'several_lots', 'ongoing_program')),
  intent text not null check (length(btrim(intent)) between 40 and 1500),
  referral text check (referral is null or length(referral) <= 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined', 'withdrawn')),
  admin_note text check (admin_note is null or length(admin_note) <= 1000),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists patron_applications_one_pending on public.patron_applications (user_id) where status = 'pending';
create index if not exists patron_applications_status on public.patron_applications (status, created_at);

alter table public.patron_applications enable row level security;
revoke all on table public.patron_applications from public, anon;
revoke insert, update, delete, truncate on table public.patron_applications from authenticated;
grant select on table public.patron_applications to authenticated;
drop policy if exists patron_applications_read on public.patron_applications;
create policy patron_applications_read on public.patron_applications for select to authenticated
  using (user_id = auth.uid() or public.is_platform_admin());

create or replace function public.patron_apply(p_organization text, p_role_title text, p_website text, p_scale text, p_intent text, p_referral text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_tier text; v_id uuid;
begin
  if v_uid is null then raise exception 'sign in to apply for Patron access' using errcode = '42501'; end if;
  select persona_tier into v_tier from accounts where user_id = v_uid;
  if v_tier = 'patron' then raise exception 'this account already has Patron access'; end if;
  if v_tier is distinct from 'consumer' then
    raise exception 'Patron access is held on its own account. Sign in with a separate address to apply' using errcode = '42501';
  end if;
  if exists (select 1 from patron_applications where user_id = v_uid and status = 'pending') then
    raise exception 'your application is already with us';
  end if;
  if p_scale not in ('first_lot', 'several_lots', 'ongoing_program') then raise exception 'choose the scale you have in mind'; end if;
  if length(btrim(coalesce(p_organization, ''))) < 2 then raise exception 'tell us who is commissioning'; end if;
  if length(btrim(coalesce(p_intent, ''))) < 40 then raise exception 'describe the commission in a few sentences (at least 40 characters)'; end if;
  insert into patron_applications (user_id, organization, role_title, website, scale, intent, referral)
    values (v_uid, left(btrim(p_organization), 160), nullif(left(btrim(coalesce(p_role_title, '')), 120), ''),
            nullif(left(btrim(coalesce(p_website, '')), 200), ''), p_scale, left(btrim(p_intent), 1500),
            nullif(left(btrim(coalesce(p_referral, '')), 300), ''))
    returning id into v_id;
  return jsonb_build_object('id', v_id, 'status', 'pending');
end $$;
revoke all on function public.patron_apply(text, text, text, text, text, text) from public, anon;
grant execute on function public.patron_apply(text, text, text, text, text, text) to authenticated;

create or replace function public.patron_my_application() returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(r) from (
    select id, organization, role_title, website, scale, intent, referral, status, admin_note, decided_at, created_at
      from patron_applications where user_id = auth.uid() order by created_at desc limit 1) r
$$;
revoke all on function public.patron_my_application() from public, anon;
grant execute on function public.patron_my_application() to authenticated;

create or replace function public.patron_withdraw_application() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  update patron_applications set status = 'withdrawn', decided_at = now() where user_id = auth.uid() and status = 'pending';
  get diagnostics v_n = row_count;
  return jsonb_build_object('withdrawn', v_n);
end $$;
revoke all on function public.patron_withdraw_application() from public, anon;
grant execute on function public.patron_withdraw_application() to authenticated;

create or replace function public.admin_patron_applications(p_status text default null) returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform public.admin_guard();
  return coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc) from (
    select p.id, p.user_id, u.email, a.display_name, a.persona_tier, a.is_demo, p.organization, p.role_title, p.website, p.scale,
           p.intent, p.referral, p.status, p.admin_note, p.decided_at, p.created_at
      from patron_applications p join auth.users u on u.id = p.user_id left join accounts a on a.user_id = p.user_id
     where p_status is null or p.status = p_status limit 200) r), '[]'::jsonb);
end $$;
revoke all on function public.admin_patron_applications(text) from public, anon;
grant execute on function public.admin_patron_applications(text) to authenticated;

create or replace function public.admin_patron_decide(p_id uuid, p_approve boolean, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_admin uuid; a patron_applications; v_tier text;
begin
  v_admin := public.admin_guard();
  select * into a from patron_applications where id = p_id for update;
  if a.id is null then raise exception 'application not found'; end if;
  if a.status <> 'pending' then raise exception 'this application is already %', a.status; end if;
  if not p_approve and length(btrim(coalesce(p_note, ''))) < 3 then raise exception 'say why in a few words, so the applicant is not left guessing'; end if;
  if p_approve then
    select persona_tier into v_tier from accounts where user_id = a.user_id;
    if v_tier is distinct from 'consumer' then
      raise exception 'this account is a % account. Patron access needs a consumer account', coalesce(v_tier, 'unknown');
    end if;
    perform public.patron_set_persona(a.user_id, 'patron');
  end if;
  update patron_applications set status = case when p_approve then 'approved' else 'declined' end,
         admin_note = left(nullif(btrim(coalesce(p_note, '')), ''), 1000), decided_by = v_admin, decided_at = now() where id = a.id;
  perform public.admin_log(case when p_approve then 'patron.approve' else 'patron.decline' end, a.user_id::text,
                           jsonb_build_object('application', a.id, 'organization', a.organization));
  perform public.notify(a.user_id, 'task',
    case when p_approve then 'Your Patron access is open' else 'About your Patron application' end,
    case when p_approve then 'Your application was approved. Your account now opens the Patron workspace.'
         else 'Your application was not approved at this time.' || coalesce(' ' || nullif(btrim(p_note), ''), '') end,
    '/app');
  return jsonb_build_object('id', a.id, 'status', case when p_approve then 'approved' else 'declined' end);
end $$;
revoke all on function public.admin_patron_decide(uuid, boolean, text) from public, anon;
grant execute on function public.admin_patron_decide(uuid, boolean, text) to authenticated;

/* ------------------------------------------------------------------ commissions */

create table if not exists public.patron_commissions (
  id uuid primary key default gen_random_uuid(),
  patron_id uuid not null references auth.users (id) on delete cascade,
  via text not null check (via in ('team', 'board')),
  roaster_account_id uuid references auth.users (id) on delete set null,
  farmer_account_id uuid references auth.users (id) on delete set null,
  tier text not null check (tier in ('HOUSE', 'SEMI', 'DE NOVO')),
  kg numeric(10, 1) not null check (kg > 0 and kg <= 100000),
  delivery text not null check (delivery in ('roasted', 'green')),
  brief text not null check (length(btrim(brief)) between 20 and 1500),
  cupper_ids uuid[] not null default '{}' check (cardinality(cupper_ids) <= 5),
  status text not null default 'open' check (status in ('open', 'in_production', 'withdrawn', 'declined')),
  custom_lot_id uuid references public.custom_lots (id) on delete set null,
  roast_recipe text check (roast_recipe is null or length(roast_recipe) <= 2000),
  recipe_published_at timestamptz,
  decline_note text check (decline_note is null or length(decline_note) <= 500),
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (via <> 'team' or roaster_account_id is not null)
);
create index if not exists patron_commissions_patron on public.patron_commissions (patron_id, created_at desc);
create index if not exists patron_commissions_roaster on public.patron_commissions (roaster_account_id) where roaster_account_id is not null;
create index if not exists patron_commissions_board on public.patron_commissions (created_at) where via = 'board' and status = 'open';

alter table public.custom_lots
  add column if not exists patron_commission_id uuid references public.patron_commissions (id) on delete set null,
  add column if not exists patron_cupper_ids uuid[] not null default '{}';

alter table public.patron_commissions enable row level security;
revoke all on table public.patron_commissions from public, anon;
revoke insert, update, delete, truncate on table public.patron_commissions from authenticated;
grant select on table public.patron_commissions to authenticated;
drop policy if exists patron_commissions_read on public.patron_commissions;
create policy patron_commissions_read on public.patron_commissions for select to authenticated
  using (patron_id = auth.uid() or roaster_account_id = auth.uid() or public.is_platform_admin());

create or replace function public.patron_is_patron(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from accounts where user_id = p and persona_tier = 'patron')
$$;
revoke all on function public.patron_is_patron(uuid) from public, anon, authenticated;

/* picker lists for the patron: roasters, farms with an open Fermentation Lab window, cuppers who hold the credential */
create or replace function public.patron_roasters() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not public.patron_is_patron(v_uid) then raise exception 'Patron access only' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.user_id, 'name', public.lot_request_name(a.user_id)) order by public.lot_request_name(a.user_id))
    from accounts a where a.persona_tier = 'roaster' and public.lab_account_is_demo(a.user_id) = public.lab_account_is_demo(v_uid)), '[]'::jsonb);
end $$;
revoke all on function public.patron_roasters() from public, anon;
grant execute on function public.patron_roasters() to authenticated;

create or replace function public.patron_cuppers(p_tier text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_cred text := case when p_tier = 'DE NOVO' then 'CUPPER_PANEL' else 'CUPPER_TIER_2' end;
begin
  if v_uid is null or not public.patron_is_patron(v_uid) then raise exception 'Patron access only' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', c.user_id, 'name', public.lot_request_name(c.user_id), 'credential', c.credential_type)
                                    order by public.lot_request_name(c.user_id))
    from edu_credentials c
    where c.credential_type = v_cred and c.revoked_at is null and (c.expires_at is null or c.expires_at > now())
      and c.user_id <> v_uid and public.lab_account_is_demo(c.user_id) = public.lab_account_is_demo(v_uid)
      and coalesce(public.lot_request_gate(c.user_id, p_tier) ->> 'mode', '') in ('ok', 'override')), '[]'::jsonb);
end $$;
revoke all on function public.patron_cuppers(text) from public, anon;
grant execute on function public.patron_cuppers(text) to authenticated;

create or replace function public.patron_commission_create(
  p_via text, p_roaster uuid, p_farmer uuid, p_tier text, p_kg numeric, p_delivery text, p_brief text, p_cuppers uuid[] default '{}')
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_demo boolean; v_id uuid; v_c uuid; v_cuppers uuid[] := coalesce(p_cuppers, '{}');
begin
  if v_uid is null or not public.patron_is_patron(v_uid) then raise exception 'Patron access only' using errcode = '42501'; end if;
  v_demo := public.lab_account_is_demo(v_uid);
  if p_via not in ('team', 'board') then raise exception 'choose a roaster, or the board'; end if;
  if p_tier is null or public.lot_request_moq_kg(p_tier) is null then raise exception 'choose a tier'; end if;
  if p_kg is null or p_kg < public.lot_request_moq_kg(p_tier) then
    raise exception 'the minimum for a % lot is % kg', p_tier, public.lot_request_moq_kg(p_tier);
  end if;
  if p_kg > 100000 then raise exception 'that is more than any one slot'; end if;
  if p_delivery not in ('roasted', 'green') then raise exception 'choose roasted or green'; end if;
  if length(btrim(coalesce(p_brief, ''))) < 20 then raise exception 'describe the commission in a few sentences (at least 20 characters)'; end if;
  if (select count(*) from patron_commissions where patron_id = v_uid and status = 'open') >= 10 then
    raise exception 'you have 10 commissions waiting for a roaster; withdraw one first';
  end if;
  if p_via = 'team' then
    if p_roaster is null or (select persona_tier from accounts where user_id = p_roaster) is distinct from 'roaster'
       or public.lab_account_is_demo(p_roaster) is distinct from v_demo then raise exception 'choose a roaster'; end if;
  else
    p_roaster := null;
  end if;
  if p_farmer is not null and ((select persona_tier from accounts where user_id = p_farmer) is distinct from 'farmer'
       or public.lab_account_is_demo(p_farmer) is distinct from v_demo) then raise exception 'choose a farm'; end if;
  if cardinality(v_cuppers) > 5 then raise exception 'name at most five cuppers'; end if;
  if p_tier = 'DE NOVO' and cardinality(v_cuppers) between 1 and 2 then
    raise exception 'a De Novo lot needs a three-seat panel: name three or more cuppers, or leave the team to AUCTUM';
  end if;
  foreach v_c in array v_cuppers loop
    if v_c = v_uid or coalesce(public.lot_request_gate(v_c, p_tier) ->> 'mode', '') not in ('ok', 'override')
       or public.lab_account_is_demo(v_c) is distinct from v_demo then
      raise exception 'one of the cuppers you named does not hold a current % credential', case when p_tier = 'DE NOVO' then 'Cupper Panel' else 'Cupper Tier 2' end;
    end if;
  end loop;
  insert into patron_commissions (patron_id, via, roaster_account_id, farmer_account_id, tier, kg, delivery, brief, cupper_ids)
    values (v_uid, p_via, p_roaster, p_farmer, p_tier, round(p_kg, 1), p_delivery, left(btrim(p_brief), 1500), (select coalesce(array_agg(distinct x), '{}') from unnest(v_cuppers) x))
    returning id into v_id;
  if p_via = 'team' then
    perform public.notify(p_roaster, 'task', 'A Patron has commissioned a lot with you', 'Open Market › Patron commissions to accept or decline.', '/app/market');
  end if;
  return jsonb_build_object('id', v_id, 'status', 'open');
end $$;
revoke all on function public.patron_commission_create(text, uuid, uuid, text, numeric, text, text, uuid[]) from public, anon;
grant execute on function public.patron_commission_create(text, uuid, uuid, text, numeric, text, text, uuid[]) to authenticated;

create or replace function public.patron_commission_withdraw(p_commission uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c patron_commissions;
begin
  select * into c from patron_commissions where id = p_commission and patron_id = auth.uid() for update;
  if c.id is null then raise exception 'not your commission' using errcode = '42501'; end if;
  if c.status <> 'open' then raise exception 'a commission a roaster has already taken cannot be withdrawn here; the roaster and farm hold the lot'; end if;
  update patron_commissions set status = 'withdrawn', updated_at = now() where id = c.id;
  return jsonb_build_object('id', c.id, 'status', 'withdrawn');
end $$;
revoke all on function public.patron_commission_withdraw(uuid) from public, anon;
grant execute on function public.patron_commission_withdraw(uuid) to authenticated;

-- the roaster says no to a commission addressed to them
create or replace function public.patron_commission_decline(p_commission uuid, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c patron_commissions;
begin
  select * into c from patron_commissions where id = p_commission and via = 'team' and roaster_account_id = auth.uid() for update;
  if c.id is null then raise exception 'not your commission' using errcode = '42501'; end if;
  if c.status <> 'open' then raise exception 'this commission is already %', c.status; end if;
  update patron_commissions set status = 'declined', decline_note = left(nullif(btrim(coalesce(p_note, '')), ''), 500), updated_at = now() where id = c.id;
  perform public.notify(c.patron_id, 'task', 'A roaster declined your commission', coalesce(nullif(btrim(p_note), ''), 'You can send the brief to another roaster or to the board.'), '/app/market');
  return jsonb_build_object('id', c.id, 'status', 'declined');
end $$;
revoke all on function public.patron_commission_decline(uuid, text) from public, anon;
grant execute on function public.patron_commission_decline(uuid, text) to authenticated;

-- a roaster takes a commission: the named roaster, or any roaster for a board commission. It creates the ordinary lot request
-- (so the farm's accept, the lab slot, the cupping gate and the ledger are the existing ones) and links it to the commission.
create or replace function public.patron_commission_claim(p_commission uuid, p_farmer uuid, p_protocol_version uuid, p_slot uuid, p_roast_target text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); c patron_commissions; v_tier text; v_target text; v_res jsonb; v_lot uuid; v_stage text;
begin
  if v_uid is null then raise exception 'sign in' using errcode = '42501'; end if;
  if (select persona_tier from accounts where user_id = v_uid) is distinct from 'roaster' then raise exception 'commissions are fulfilled by roasters' using errcode = '42501'; end if;
  select * into c from patron_commissions where id = p_commission for update;
  if c.id is null then raise exception 'commission not found'; end if;
  if public.lab_account_is_demo(c.patron_id) is distinct from public.lab_account_is_demo(v_uid) then raise exception 'commission not found'; end if;
  if c.via = 'team' and c.roaster_account_id is distinct from v_uid then raise exception 'this commission is addressed to another roaster' using errcode = '42501'; end if;
  if c.status = 'in_production' then
    select stage into v_stage from custom_lots where id = c.custom_lot_id;
    if c.roaster_account_id is distinct from v_uid or v_stage not in ('declined', 'cancelled') then
      raise exception 'this commission is already in production';
    end if;
  elsif c.status <> 'open' then raise exception 'this commission is already %', c.status;
  end if;
  if c.farmer_account_id is not null and p_farmer is distinct from c.farmer_account_id then
    raise exception 'the patron has named a farm for this commission; request that farm';
  end if;
  select coalesce(pv.tier, 'SEMI') into v_tier from protocol_versions pv where pv.id = p_protocol_version;
  if v_tier is distinct from c.tier then raise exception 'this is a % commission; choose one of your % protocol versions', c.tier, c.tier; end if;
  v_target := case when c.delivery = 'green' then coalesce(nullif(btrim(p_roast_target), ''), 'Green coffee, not roasted: delivered to the patron') else p_roast_target end;
  v_res := public.lot_request_insert(v_uid, p_farmer, p_protocol_version, c.kg, v_target, p_slot, null);
  v_lot := (v_res ->> 'customLotId')::uuid;
  update custom_lots set patron_commission_id = c.id, patron_cupper_ids = c.cupper_ids where id = v_lot;
  update patron_commissions set status = 'in_production', roaster_account_id = v_uid, farmer_account_id = p_farmer, custom_lot_id = v_lot,
         claimed_at = now(), updated_at = now() where id = c.id;
  perform public.notify(c.patron_id, 'task', 'A roaster has taken your commission', 'Follow it in Market › Commissions. Your dossier opens as the lot moves.', '/app/market');
  return jsonb_build_object('commissionId', c.id, 'customLotId', v_lot);
end $$;
revoke all on function public.patron_commission_claim(uuid, uuid, uuid, uuid, text) from public, anon;
grant execute on function public.patron_commission_claim(uuid, uuid, uuid, uuid, text) to authenticated;

-- the roaster of record publishes the roast recipe into the dossier
create or replace function public.patron_commission_recipe(p_commission uuid, p_recipe text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c patron_commissions;
begin
  select * into c from patron_commissions where id = p_commission and roaster_account_id = auth.uid() and status = 'in_production' for update;
  if c.id is null then raise exception 'not your commission' using errcode = '42501'; end if;
  if length(btrim(coalesce(p_recipe, ''))) < 10 then raise exception 'write the recipe: profile, charge temperature, development, finish'; end if;
  update patron_commissions set roast_recipe = left(btrim(p_recipe), 2000), recipe_published_at = now(), updated_at = now() where id = c.id;
  return jsonb_build_object('id', c.id, 'published', true);
end $$;
revoke all on function public.patron_commission_recipe(uuid, text) from public, anon;
grant execute on function public.patron_commission_recipe(uuid, text) to authenticated;

-- the patron stops naming cuppers (the cupping queue then opens to any credentialed, independent cupper)
create or replace function public.patron_commission_open_cupping(p_commission uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c patron_commissions;
begin
  select * into c from patron_commissions where id = p_commission and patron_id = auth.uid() for update;
  if c.id is null then raise exception 'not your commission' using errcode = '42501'; end if;
  update patron_commissions set cupper_ids = '{}', updated_at = now() where id = c.id;
  update custom_lots set patron_cupper_ids = '{}' where patron_commission_id = c.id;
  return jsonb_build_object('id', c.id, 'cuppers', 0);
end $$;
revoke all on function public.patron_commission_open_cupping(uuid) from public, anon;
grant execute on function public.patron_commission_open_cupping(uuid) to authenticated;

/* the named cuppers see (and may record) a patron's lot first: the existing cupping queue and recorder honor the nomination */
create or replace function public.record_lot_cupping(p_lot uuid, p_score numeric, p_notes text, p_independent boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); l custom_lots; v_gate jsonb; v_cred text; v_me text; v_f text; v_r text; v_state jsonb; v_ok boolean;
begin
  if v_uid is null then raise exception 'sign in to record a cupping' using errcode = '42501'; end if;
  select * into l from custom_lots where id = p_lot and source = 'roaster_request' for update;
  if l.id is null then raise exception 'lot not found'; end if;
  if l.stage <> 'qc_cupping' then raise exception 'this lot is not waiting for a cupping'; end if;
  if cardinality(l.patron_cupper_ids) > 0 and v_uid <> all (l.patron_cupper_ids) then
    raise exception 'the patron named the cuppers for this lot' using errcode = '42501';
  end if;
  if v_uid in (l.farmer_account_id, l.roaster_account_id) then
    raise exception 'the farmer and the roaster cannot cup their own lot' using errcode = '42501';
  end if;
  v_me := lower(btrim(coalesce((select business_name from accounts where user_id = v_uid), '')));
  v_f := lower(btrim(coalesce((select business_name from accounts where user_id = l.farmer_account_id), '')));
  v_r := lower(btrim(coalesce((select business_name from accounts where user_id = l.roaster_account_id), '')));
  if v_me <> '' and v_me in (v_f, v_r) then
    raise exception 'a cupper from the same business as the farmer or the roaster is not independent' using errcode = '42501';
  end if;
  if p_independent is distinct from true then
    raise exception 'confirm you are independent: not employed by, and no financial stake in, either side' using errcode = '42501';
  end if;
  v_gate := public.lot_request_gate(v_uid, l.tier);
  if coalesce(v_gate ->> 'mode', '') not in ('ok', 'override') then
    raise exception 'cupping this lot needs a current % credential', case when l.tier = 'DE NOVO' then 'Cupper Panel' else 'Cupper Tier 2' end using errcode = '42501';
  end if;
  v_cred := case when l.tier = 'DE NOVO' then 'CUPPER_PANEL' else 'CUPPER_TIER_2' end;
  if p_score is null or p_score < 0 or p_score > 100 then raise exception 'a cup score is 0 to 100'; end if;
  v_state := public.lot_cupping_state(l.id);
  if (v_state ->> 'open')::boolean is not true then
    raise exception 'this round is already closed';
  end if;
  v_ok := p_score >= public.lot_request_pass_score();
  insert into lot_cupping_results (custom_lot_id, round, account_id, credential, score, approved, notes, independence_attested)
    values (l.id, l.qc_round, v_uid, v_cred, round(p_score, 1), v_ok, left(nullif(btrim(coalesce(p_notes, '')), ''), 2000), true);
  perform public.custom_lot_leaf(l.id, 'qc_cupping', case when v_ok then 'cupping recorded: approved' else 'cupping recorded: below the pass score' end);
  return jsonb_build_object('customLotId', l.id, 'approved', v_ok, 'state', public.lot_cupping_state(l.id));
end $$;

create or replace function public.lots_awaiting_cupping() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_me text;
begin
  if v_uid is null then return '[]'::jsonb; end if;
  v_me := lower(btrim(coalesce((select business_name from accounts where user_id = v_uid), '')));
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', l.id, 'title', l.title, 'tier', l.tier, 'kg', l.kg_requested, 'round', l.qc_round,
      'farmer', public.lot_request_name(l.farmer_account_id), 'roaster', public.lot_request_name(l.roaster_account_id),
      'fee', l.cupper_fee_usd, 'platformPct', l.cupper_platform_pct,
      'state', public.lot_cupping_state(l.id),
      'mine', exists (select 1 from lot_cupping_results r where r.custom_lot_id = l.id and r.round = l.qc_round and r.account_id = v_uid),
      'eligible', coalesce(public.lot_request_gate(v_uid, l.tier) ->> 'mode', '') in ('ok', 'override')) order by l.updated_at)
    from custom_lots l
    where l.source = 'roaster_request' and l.stage = 'qc_cupping'
      and v_uid not in (l.farmer_account_id, l.roaster_account_id)
      and (cardinality(l.patron_cupper_ids) = 0 or v_uid = any (l.patron_cupper_ids))
      and (v_me = '' or v_me not in (lower(btrim(coalesce((select business_name from accounts where user_id = l.farmer_account_id), ''))),
                                     lower(btrim(coalesce((select business_name from accounts where user_id = l.roaster_account_id), '')))))
      and public.lab_account_is_demo(l.farmer_account_id) = public.lab_account_is_demo(v_uid)
      and coalesce(public.lot_request_gate(v_uid, l.tier) ->> 'mode', '') in ('ok', 'override')
  ), '[]'::jsonb);
end $$;

/* ------------------------------------------------------------------ the provenance dossier (a fixed, narrow shape) */

create or replace function public.patron_dossier_json(c patron_commissions) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare l custom_lots; v_pv protocol_versions; v_pname text; v_stage text; v_release text;
begin
  select * into l from custom_lots where id = c.custom_lot_id;
  if l.id is not null then
    select * into v_pv from protocol_versions where id = l.protocol_version_id;
    select name into v_pname from fermentation_protocols where id = v_pv.protocol_id;
  end if;
  v_stage := case when c.status = 'in_production' then coalesce(l.stage, 'requested') end;
  v_release := case
    when c.status = 'withdrawn' then 'withdrawn' when c.status = 'declined' then 'declined'
    when c.status = 'open' then 'waiting for a roaster'
    when v_stage in ('delivered', 'feedback') then 'released to the patron'
    when v_stage in ('declined', 'cancelled') then 'the farm did not take this lot; the roaster will request another'
    when v_stage = 'shipped' then 'cleared by cupping, in transit'
    else 'in production' end;
  return jsonb_build_object(
    'id', c.id, 'status', c.status, 'via', c.via, 'tier', c.tier, 'kg', c.kg, 'delivery', c.delivery, 'brief', c.brief,
    'createdAt', c.created_at, 'claimedAt', c.claimed_at, 'declineNote', c.decline_note,
    'roaster', case when c.roaster_account_id is not null then public.lot_request_name(c.roaster_account_id) end,
    'farm', case when c.farmer_account_id is not null then public.lot_request_name(c.farmer_account_id) end,
    'namedCuppers', cardinality(c.cupper_ids),
    'stage', v_stage,
    'protocol', case when v_pv.id is not null then jsonb_build_object('name', v_pname, 'version', v_pv.version, 'tier', coalesce(v_pv.tier, 'SEMI'), 'hash', v_pv.hash) end,
    'labSlot', (select jsonb_build_object('startsOn', s.starts_on, 'endsOn', s.ends_on) from lab_slots s where s.id = l.lab_slot_id),
    'milestones', coalesce((select jsonb_agg(jsonb_build_object('stage', e.stage, 'at', e.created_at) order by e.created_at)
                              from custom_lot_events e where e.custom_lot_id = l.id), '[]'::jsonb),
    'cupping', case when l.id is not null then jsonb_build_object('state', public.lot_cupping_state(l.id),
                 'results', coalesce((select jsonb_agg(jsonb_build_object('round', r.round, 'credential', r.credential, 'score', r.score,
                              'approved', r.approved, 'at', r.created_at) order by r.created_at)
                              from lot_cupping_results r where r.custom_lot_id = l.id), '[]'::jsonb)) end,
    'roastTarget', l.roast_target,
    'roastRecipe', case when c.recipe_published_at is not null then c.roast_recipe end,
    'recipePublishedAt', c.recipe_published_at,
    'release', jsonb_build_object('status', v_release, 'fundingLive', false),
    'updatedAt', greatest(c.updated_at, coalesce(l.updated_at, c.updated_at)));
end $$;
revoke all on function public.patron_dossier_json(patron_commissions) from public, anon, authenticated;

create or replace function public.patron_dossier(p_commission uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c patron_commissions; v_uid uuid := auth.uid();
begin
  select * into c from patron_commissions where id = p_commission;
  if c.id is null or v_uid is null or (v_uid <> c.patron_id and c.roaster_account_id is distinct from v_uid and not public.is_platform_admin()) then
    raise exception 'not your commission' using errcode = '42501';
  end if;
  return public.patron_dossier_json(c);
end $$;
revoke all on function public.patron_dossier(uuid) from public, anon;
grant execute on function public.patron_dossier(uuid) to authenticated;

create or replace function public.patron_commissions_mine() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not public.patron_is_patron(v_uid) then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(public.patron_dossier_json(c) order by c.created_at desc)
                     from patron_commissions c where c.patron_id = v_uid), '[]'::jsonb);
end $$;
revoke all on function public.patron_commissions_mine() from public, anon;
grant execute on function public.patron_commissions_mine() to authenticated;

-- the roaster's side: commissions addressed to me, the open board, and the ones I hold. The board never shows who the patron is.
create or replace function public.patron_commissions_roaster() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_demo boolean;
begin
  if v_uid is null or (select persona_tier from accounts where user_id = v_uid) is distinct from 'roaster' then return '[]'::jsonb; end if;
  v_demo := public.lab_account_is_demo(v_uid);
  return coalesce((select jsonb_agg(x order by (x ->> 'createdAt') desc) from (
    select jsonb_build_object(
      'id', c.id, 'kind', case when c.status = 'open' and c.via = 'board' then 'board'
                               when c.status = 'open' then 'addressed' else 'mine' end,
      'status', c.status, 'tier', c.tier, 'kg', c.kg, 'delivery', c.delivery, 'brief', c.brief, 'createdAt', c.created_at,
      'patron', case when c.via = 'team' or c.roaster_account_id = v_uid then public.lot_request_name(c.patron_id) else 'A Patron' end,
      'farmNamed', case when c.farmer_account_id is not null then jsonb_build_object('id', c.farmer_account_id, 'name', public.lot_request_name(c.farmer_account_id)) end,
      'namedCuppers', cardinality(c.cupper_ids), 'stage', l.stage, 'customLotId', c.custom_lot_id,
      'recipePublished', c.recipe_published_at is not null, 'roastRecipe', c.roast_recipe) as x
    from patron_commissions c left join custom_lots l on l.id = c.custom_lot_id
    where public.lab_account_is_demo(c.patron_id) = v_demo
      and ((c.status = 'open' and (c.via = 'board' or c.roaster_account_id = v_uid))
        or (c.roaster_account_id = v_uid and c.status in ('in_production', 'declined')))) q), '[]'::jsonb);
end $$;
revoke all on function public.patron_commissions_roaster() from public, anon;
grant execute on function public.patron_commissions_roaster() to authenticated;

commit;
