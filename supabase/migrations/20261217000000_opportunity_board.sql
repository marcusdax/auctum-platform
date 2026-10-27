-- Flavor Foundry Phase 9: the opportunity board (additive; no money moves).
--
--   A roaster posts an OPEN lot opportunity (a saved protocol version, kilos, a roast target and the minimum farmer level that may apply).
--   Farmers see a queue filtered by their credential-ladder level (Phase 8), apply with an optional lab window and a short message, and the
--   roaster selects ONE applicant. Selecting creates an ordinary lot request (stage `requested`) through lot_request_insert, so everything
--   after that is the existing lifecycle: the farmer still accepts into a slot (and the Phase 8 level gate still applies), then
--   scheduled -> fermenting -> qc_cupping -> shipped -> delivered -> feedback. The 5% lot fee, the $900 design credit and the $3/lb floor are
--   exactly the same as any other lot.
--   NO paid boosts and NO ranking: the queue is newest first, applicants are listed in the order they applied, and there is no column,
--   plan feature or function that can promote a post or an applicant. A level is a filter, never a score.
--   Minimum level for an opportunity: Qualified for HOUSE and SEMI, Proven for DE NOVO (the same gates as accepting a request); a roaster may
--   raise it (Proven, or Partner only) but never lower it.
-- All writes go through security-definer RPCs; the tables are not readable by clients.

begin;

/* ---------------------------------------------------------------- tables */

create table if not exists public.lot_opportunities (
  id uuid primary key default gen_random_uuid(),
  roaster_account_id uuid not null references auth.users (id) on delete cascade,
  protocol_version_id uuid not null references public.protocol_versions (id),
  tier text not null check (tier in ('HOUSE', 'SEMI', 'DE NOVO')),
  kg numeric(9, 1) not null check (kg > 0 and kg <= 100000),
  roast_target text not null check (char_length(btrim(roast_target)) between 3 and 500),
  min_level text not null check (min_level in ('qualified', 'proven', 'partner')),
  note text check (note is null or char_length(note) <= 300),
  status text not null default 'open' check (status in ('open', 'filled', 'closed')),
  closes_at timestamptz not null,
  filled_lot_id uuid references public.custom_lots (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists lot_opportunities_open on public.lot_opportunities (status, created_at desc);
create index if not exists lot_opportunities_roaster on public.lot_opportunities (roaster_account_id, created_at desc);

create table if not exists public.lot_opportunity_applications (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references public.lot_opportunities (id) on delete cascade,
  farmer_account_id uuid not null references auth.users (id) on delete cascade,
  preferred_slot_id uuid references public.lab_slots (id) on delete set null,
  message text check (message is null or char_length(message) <= 300),
  status text not null default 'applied' check (status in ('applied', 'selected', 'declined', 'withdrawn')),
  created_at timestamptz not null default now(),
  unique (opportunity_id, farmer_account_id)
);
create index if not exists lot_opportunity_applications_farmer on public.lot_opportunity_applications (farmer_account_id, created_at desc);

alter table public.lot_opportunities enable row level security;
alter table public.lot_opportunity_applications enable row level security;
revoke all on table public.lot_opportunities, public.lot_opportunity_applications from public, anon, authenticated;

/* ---------------------------------------------------------------- constants and helpers (internal) */

create or replace function public.opportunity_max_open() returns int language sql immutable as $$ select 5 $$;
create or replace function public.opportunity_max_days() returns int language sql immutable as $$ select 30 $$;
create or replace function public.ladder_rank(p_level text) returns int language sql immutable as $$
  select case p_level when 'listed' then 0 when 'qualified' then 1 when 'proven' then 2 when 'partner' then 3 else -1 end
$$;
create or replace function public.opportunity_floor_level(p_tier text) returns text language sql immutable as $$
  select case p_tier when 'DE NOVO' then 'proven' else 'qualified' end
$$;
revoke all on function public.opportunity_max_open(), public.opportunity_max_days(), public.ladder_rank(text), public.opportunity_floor_level(text) from public, anon, authenticated;

-- may this farmer apply to this opportunity? (level filter + the same accept gate a request has)
create or replace function public.opportunity_can_apply(p_farmer uuid, p_opp public.lot_opportunities) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_level text := public.ladder_level(p_farmer); v_chk jsonb;
begin
  if v_level is null then return jsonb_build_object('ok', false, 'reason', 'only farmers apply to opportunities'); end if;
  if public.ladder_rank(v_level) < public.ladder_rank(p_opp.min_level) then
    return jsonb_build_object('ok', false, 'reason', format('This opportunity needs %s level. You are %s.', initcap(p_opp.min_level), initcap(v_level)));
  end if;
  v_chk := public.ladder_accept_check(p_farmer, p_opp.tier);
  if (v_chk ->> 'allowed')::boolean is not true then
    return jsonb_build_object('ok', false, 'reason', v_chk ->> 'reason');
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.opportunity_can_apply(uuid, public.lot_opportunities) from public, anon, authenticated;

/* ---------------------------------------------------------------- roaster: post, close */

create or replace function public.post_lot_opportunity(p_protocol_version uuid, p_kg numeric, p_roast_target text, p_min_level text default null, p_days int default 14, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_acc accounts; v_pv protocol_versions; v_tier text; v_floor text; v_min text; v_target text; v_id uuid; v_days int := coalesce(p_days, 14);
begin
  if v_uid is null then raise exception 'sign in to post an opportunity' using errcode = '42501'; end if;
  select * into v_acc from accounts where user_id = v_uid;
  if v_acc.persona_tier is distinct from 'roaster' then raise exception 'opportunities are posted by roasters' using errcode = '42501'; end if;
  select pv.* into v_pv from protocol_versions pv join fermentation_protocols fp on fp.id = pv.protocol_id
   where pv.id = p_protocol_version and (fp.owner_id = v_uid or fp.owner_id = v_acc.profile_id);
  if v_pv.id is null then raise exception 'choose one of your own protocol versions'; end if;
  v_tier := coalesce(v_pv.tier, 'SEMI');
  if v_tier = 'DE NOVO' and not public.account_has_feature(v_uid, 'foundry:de-novo') then
    raise exception '%', public.relationship_plan_error('foundry:de-novo') using errcode = '42501';
  end if;
  if p_kg is null or p_kg < public.lot_request_moq_kg(v_tier) then
    raise exception 'the minimum for a % lot is % kg', v_tier, public.lot_request_moq_kg(v_tier);
  end if;
  if p_kg > 100000 then raise exception 'that is more than any one slot'; end if;
  v_target := left(nullif(btrim(coalesce(p_roast_target, '')), ''), 500);
  if v_target is null or length(v_target) < 3 then raise exception 'describe the roast target in a few words'; end if;
  v_floor := public.opportunity_floor_level(v_tier);
  v_min := coalesce(nullif(p_min_level, ''), v_floor);
  if v_min not in ('qualified', 'proven', 'partner') then raise exception 'the minimum level is qualified, proven or partner'; end if;
  if public.ladder_rank(v_min) < public.ladder_rank(v_floor) then
    raise exception 'a % lot needs at least % level, the same as accepting a request', v_tier, initcap(v_floor);
  end if;
  if v_days < 1 or v_days > public.opportunity_max_days() then raise exception 'an opportunity stays open for 1 to % days', public.opportunity_max_days(); end if;
  if (select count(*) from lot_opportunities where roaster_account_id = v_uid and status = 'open' and closes_at > now()) >= public.opportunity_max_open() then
    raise exception 'you have % open opportunities; close or fill one before posting another', public.opportunity_max_open();
  end if;
  insert into lot_opportunities (roaster_account_id, protocol_version_id, tier, kg, roast_target, min_level, note, closes_at)
    values (v_uid, v_pv.id, v_tier, round(p_kg, 1), v_target, v_min, left(nullif(btrim(coalesce(p_note, '')), ''), 300), now() + make_interval(days => v_days))
    returning id into v_id;
  return jsonb_build_object('opportunityId', v_id, 'tier', v_tier, 'minLevel', v_min);
end $$;
revoke all on function public.post_lot_opportunity(uuid, numeric, text, text, int, text) from public, anon;
grant execute on function public.post_lot_opportunity(uuid, numeric, text, text, int, text) to authenticated;

create or replace function public.close_lot_opportunity(p_opportunity uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); o lot_opportunities;
begin
  select * into o from lot_opportunities where id = p_opportunity for update;
  if o.id is null or o.roaster_account_id is distinct from v_uid then raise exception 'not your opportunity' using errcode = '42501'; end if;
  if o.status <> 'open' then raise exception 'this opportunity is already %', o.status; end if;
  update lot_opportunities set status = 'closed', updated_at = now() where id = o.id;
  update lot_opportunity_applications set status = 'declined' where opportunity_id = o.id and status = 'applied';
  return jsonb_build_object('opportunityId', o.id, 'status', 'closed');
end $$;
revoke all on function public.close_lot_opportunity(uuid) from public, anon;
grant execute on function public.close_lot_opportunity(uuid) to authenticated;

/* ---------------------------------------------------------------- farmer: apply, withdraw */

create or replace function public.apply_to_opportunity(p_opportunity uuid, p_slot uuid default null, p_message text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); o lot_opportunities; v_ok jsonb; v_id uuid;
begin
  if v_uid is null then raise exception 'sign in to apply' using errcode = '42501'; end if;
  select * into o from lot_opportunities where id = p_opportunity;
  if o.id is null or o.status <> 'open' or o.closes_at <= now()
     or public.lab_account_is_demo(o.roaster_account_id) is distinct from public.lab_account_is_demo(v_uid) then
    raise exception 'this opportunity is not open';
  end if;
  perform public.ladder_sync(v_uid);
  v_ok := public.opportunity_can_apply(v_uid, o);
  if (v_ok ->> 'ok')::boolean is not true then raise exception '%', v_ok ->> 'reason' using errcode = '42501'; end if;
  if p_slot is not null and not exists (select 1 from lab_slots where id = p_slot and account_id = v_uid and status = 'open' and ends_on >= current_date) then
    raise exception 'choose one of your own open lab windows';
  end if;
  if exists (select 1 from lot_opportunity_applications where opportunity_id = o.id and farmer_account_id = v_uid and status in ('applied', 'selected')) then
    raise exception 'you have already applied';
  end if;
  insert into lot_opportunity_applications (opportunity_id, farmer_account_id, preferred_slot_id, message)
    values (o.id, v_uid, p_slot, left(nullif(btrim(coalesce(p_message, '')), ''), 300))
    on conflict (opportunity_id, farmer_account_id) do update set status = 'applied', preferred_slot_id = excluded.preferred_slot_id, message = excluded.message, created_at = now()
    returning id into v_id;
  return jsonb_build_object('applicationId', v_id, 'status', 'applied');
end $$;
revoke all on function public.apply_to_opportunity(uuid, uuid, text) from public, anon;
grant execute on function public.apply_to_opportunity(uuid, uuid, text) to authenticated;

create or replace function public.withdraw_opportunity_application(p_application uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); a lot_opportunity_applications;
begin
  select * into a from lot_opportunity_applications where id = p_application for update;
  if a.id is null or a.farmer_account_id is distinct from v_uid then raise exception 'not your application' using errcode = '42501'; end if;
  if a.status <> 'applied' then raise exception 'this application is already %', a.status; end if;
  update lot_opportunity_applications set status = 'withdrawn' where id = a.id;
  return jsonb_build_object('applicationId', a.id, 'status', 'withdrawn');
end $$;
revoke all on function public.withdraw_opportunity_application(uuid) from public, anon;
grant execute on function public.withdraw_opportunity_application(uuid) to authenticated;

/* ---------------------------------------------------------------- roaster: select one applicant -> an ordinary lot request */

create or replace function public.select_opportunity_applicant(p_application uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); a lot_opportunity_applications; o lot_opportunities; v_ok jsonb; v_slot uuid; v_res jsonb; v_lot uuid;
begin
  select * into a from lot_opportunity_applications where id = p_application;
  if a.id is null then raise exception 'application not found'; end if;
  select * into o from lot_opportunities where id = a.opportunity_id for update;
  if o.roaster_account_id is distinct from v_uid then raise exception 'not your opportunity' using errcode = '42501'; end if;
  if o.status <> 'open' then raise exception 'this opportunity is already %', o.status; end if;
  if a.status <> 'applied' then raise exception 'this application is already %', a.status; end if;
  v_ok := public.opportunity_can_apply(a.farmer_account_id, o);
  if (v_ok ->> 'ok')::boolean is not true then raise exception 'this farmer no longer meets the level: %', v_ok ->> 'reason'; end if;
  v_slot := case when exists (select 1 from lab_slots where id = a.preferred_slot_id and account_id = a.farmer_account_id and status = 'open' and ends_on >= current_date)
                 then a.preferred_slot_id end;
  v_res := public.lot_request_insert(v_uid, a.farmer_account_id, o.protocol_version_id, o.kg, o.roast_target, v_slot, null);
  v_lot := (v_res ->> 'customLotId')::uuid;
  update lot_opportunities set status = 'filled', filled_lot_id = v_lot, updated_at = now() where id = o.id;
  update lot_opportunity_applications set status = 'selected' where id = a.id;
  update lot_opportunity_applications set status = 'declined' where opportunity_id = o.id and id <> a.id and status = 'applied';
  return v_res || jsonb_build_object('opportunityId', o.id);
end $$;
revoke all on function public.select_opportunity_applicant(uuid) from public, anon;
grant execute on function public.select_opportunity_applicant(uuid) to authenticated;

/* ---------------------------------------------------------------- the board */

create or replace function public.opportunity_board() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_persona text; v_demo boolean; v_level text; v_rank int;
begin
  if v_uid is null then raise exception 'sign in to see the opportunity board' using errcode = '42501'; end if;
  select persona_tier into v_persona from accounts where user_id = v_uid;
  v_demo := public.lab_account_is_demo(v_uid);
  if v_persona = 'farmer' then
    v_level := public.ladder_sync(v_uid);
    v_rank := public.ladder_rank(v_level);
    return jsonb_build_object('role', 'farmer', 'level', v_level,
      -- the queue, filtered by level: only what this farmer may apply to (newest first; nothing is promoted or ranked)
      'open', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', o.id, 'roaster', public.lot_request_name(o.roaster_account_id), 'tier', o.tier, 'kg', o.kg, 'roastTarget', o.roast_target,
          'minLevel', o.min_level, 'note', o.note, 'closesAt', o.closes_at, 'createdAt', o.created_at,
          'fee', public.lot_request_cupper_fee(o.tier), 'platformPct', public.lot_request_platform_pct(),
          'application', (select jsonb_build_object('id', x.id, 'status', x.status) from lot_opportunity_applications x where x.opportunity_id = o.id and x.farmer_account_id = v_uid),
          'canApply', (public.opportunity_can_apply(v_uid, o) ->> 'ok')::boolean,
          'reason', public.opportunity_can_apply(v_uid, o) ->> 'reason') order by o.created_at desc, o.id)
        from lot_opportunities o
        where o.status = 'open' and o.closes_at > now() and public.lab_account_is_demo(o.roaster_account_id) = v_demo
          and public.ladder_rank(o.min_level) <= v_rank), '[]'::jsonb),
      -- how many more exist above this farmer's level (a count per level, nothing else), so the filter is never silent
      'locked', jsonb_build_object(
        'qualified', (select count(*) from lot_opportunities o where o.status = 'open' and o.closes_at > now() and o.min_level = 'qualified' and v_rank < 1 and public.lab_account_is_demo(o.roaster_account_id) = v_demo),
        'proven', (select count(*) from lot_opportunities o where o.status = 'open' and o.closes_at > now() and o.min_level = 'proven' and v_rank < 2 and public.lab_account_is_demo(o.roaster_account_id) = v_demo),
        'partner', (select count(*) from lot_opportunities o where o.status = 'open' and o.closes_at > now() and o.min_level = 'partner' and v_rank < 3 and public.lab_account_is_demo(o.roaster_account_id) = v_demo)),
      'mine', coalesce((
        select jsonb_agg(jsonb_build_object('id', x.id, 'status', x.status, 'opportunityId', o.id, 'roaster', public.lot_request_name(o.roaster_account_id),
          'tier', o.tier, 'kg', o.kg, 'roastTarget', o.roast_target, 'customLotId', case when x.status = 'selected' then o.filled_lot_id end, 'appliedAt', x.created_at) order by x.created_at desc)
        from lot_opportunity_applications x join lot_opportunities o on o.id = x.opportunity_id where x.farmer_account_id = v_uid), '[]'::jsonb));
  elsif v_persona = 'roaster' then
    return jsonb_build_object('role', 'roaster', 'maxOpen', public.opportunity_max_open(), 'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', o.id, 'tier', o.tier, 'kg', o.kg, 'roastTarget', o.roast_target, 'minLevel', o.min_level, 'note', o.note,
        'status', case when o.status = 'open' and o.closes_at <= now() then 'expired' else o.status end,
        'closesAt', o.closes_at, 'createdAt', o.created_at, 'customLotId', o.filled_lot_id,
        'protocol', (select fp.name || ' v' || pv.version from protocol_versions pv join fermentation_protocols fp on fp.id = pv.protocol_id where pv.id = o.protocol_version_id),
        -- applicants in the order they applied; the level and clean-lot count are information, never a rank
        'applicants', coalesce((
          select jsonb_agg(jsonb_build_object('id', x.id, 'farmer', public.lot_request_name(x.farmer_account_id), 'status', x.status, 'message', x.message, 'appliedAt', x.created_at,
            'level', public.ladder_level(x.farmer_account_id),
            'cleanLots', coalesce((select t.clean_lots from farmer_track_record t where t.farmer_id = x.farmer_account_id), 0),
            'slot', (select jsonb_build_object('starts_on', s.starts_on, 'ends_on', s.ends_on) from lab_slots s where s.id = x.preferred_slot_id)) order by x.created_at, x.id)
          from lot_opportunity_applications x where x.opportunity_id = o.id), '[]'::jsonb)) order by o.created_at desc, o.id)
      from lot_opportunities o where o.roaster_account_id = v_uid), '[]'::jsonb));
  end if;
  return jsonb_build_object('role', null);
end $$;
revoke all on function public.opportunity_board() from public, anon;
grant execute on function public.opportunity_board() to authenticated;

notify pgrst, 'reload schema';
commit;
