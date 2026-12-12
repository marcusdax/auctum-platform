-- Flavor Foundry Phase 3 follow-up: the upfront quote for a roaster-requested custom lot (additive only).
--
--   * Adds the Farmer OSP (Original Sourced Price, $/kg) to a lot request — the price the roaster is
--     offering the farmer for the lot, agreed outside the platform and entered when the request is sent
--     (open path and the Phase 6 direct path both carry it through lot_request_insert, the one creator
--     for both). The OSP must clear the True Price Floor ($3.00/lb), the same floor Phase 5 funding uses.
--   * lot_request_quote() is the single source of truth for the four-line upfront quote (OSP, Design &
--     Protocol Fee, Independent Cupper Fee, Ledger & Escrow Fee) that request_custom_lot and the board
--     return; src/lib/lotRequests.ts mirrors it and scripts/lotRequests.test.ts holds the two together.
--   * lot_request_value_share() is a pure, display-only estimate of the post-sale split (AUCTUM 15% of
--     gross profit, the remainder 60% farmer / 40% roaster) for the "what happens after the roast sells"
--     explainer. It reads nothing and writes nothing — the platform has no downstream retail sale data.
--   * STILL NO MONEY MOVES: every figure here is a quote, never a charge. Escrow is Phase 5.
-- All writes go through security-definer RPCs; tables stay read-only to clients.

begin;

/* ---------------------------------------------------------------- the Farmer OSP ($/kg, agreed outside the platform) */

alter table public.custom_lots
  add column if not exists osp_per_kg_usd numeric(8, 2) check (osp_per_kg_usd is null or osp_per_kg_usd > 0);

-- backfill: lots requested before this feature existed have no OSP on file. Set them to the True Price Floor
-- ($3.00/lb, per kg) rather than leave them null, so the new NOT NULL shape below does not break old rows.
update public.custom_lots set osp_per_kg_usd = ceil(300 * 2.204623)::numeric / 100
  where source = 'roaster_request' and osp_per_kg_usd is null;

alter table public.custom_lots drop constraint if exists custom_lots_request_shape;
alter table public.custom_lots add constraint custom_lots_request_shape
  check (source <> 'roaster_request'
         or (roaster_account_id is not null and protocol_version_id is not null and kg_requested is not null
             and tier is not null and osp_per_kg_usd is not null));

/* ---------------------------------------------------------------- quote constants (mirrored in src/lib/lotRequests.ts; parity-tested) */

create or replace function public.lot_request_design_fee_usd() returns numeric language sql immutable as $$ select 900::numeric $$;
create or replace function public.lot_request_design_fee_creditable_pct() returns int language sql immutable as $$ select 50 $$;
create or replace function public.lot_request_escrow_pct() returns numeric language sql immutable as $$ select 1.5::numeric $$;
-- True Price Floor ($3.00/lb), per kg: same conversion Phase 5 funding uses (1 kg = 2.204623 lb), rounded up to the cent.
create or replace function public.lot_request_floor_per_kg_usd() returns numeric language sql immutable as $$
  select ceil(300 * 2.204623)::numeric / 100
$$;

-- The four-line upfront quote: what the roaster owes before the farmer accepts.
create or replace function public.lot_request_quote(p_tier text, p_kg numeric, p_osp_per_kg numeric) returns jsonb
language sql immutable as $$
  select jsonb_build_object(
    'tier', p_tier, 'kg', p_kg, 'ospPerKg', p_osp_per_kg,
    'ospTotal', round(p_kg * p_osp_per_kg, 2),
    'designFee', public.lot_request_design_fee_usd(),
    'designFeeCreditablePct', public.lot_request_design_fee_creditable_pct(),
    'designFeeCreditable', round(public.lot_request_design_fee_usd() * public.lot_request_design_fee_creditable_pct() / 100, 2),
    'cupperFee', public.lot_request_cupper_fee(p_tier),
    'escrowPct', public.lot_request_escrow_pct(),
    'escrowFee', round(round(p_kg * p_osp_per_kg, 2) * public.lot_request_escrow_pct() / 100, 2),
    'totalUpfrontQuote', round(p_kg * p_osp_per_kg, 2) + public.lot_request_design_fee_usd() + public.lot_request_cupper_fee(p_tier)
                          + round(round(p_kg * p_osp_per_kg, 2) * public.lot_request_escrow_pct() / 100, 2),
    'auctumCollectsUpfront', public.lot_request_design_fee_usd() + public.lot_request_cupper_fee(p_tier)
                              + round(round(p_kg * p_osp_per_kg, 2) * public.lot_request_escrow_pct() / 100, 2),
    'farmerReceives', round(p_kg * p_osp_per_kg, 2),
    'floorPerKgUsd', public.lot_request_floor_per_kg_usd(),
    'floorOk', p_osp_per_kg >= public.lot_request_floor_per_kg_usd()
  )
$$;

-- Post-sale Value Share estimate: gross profit = revenue - OSP - the roaster's direct costs; AUCTUM keeps 15% of
-- gross profit, the remainder splits 60% farmer / 40% roaster. Display-only; no table reads or writes.
create or replace function public.lot_request_value_share(p_revenue_usd numeric, p_roaster_costs_usd numeric, p_osp_total_usd numeric) returns jsonb
language sql immutable as $$
  select jsonb_build_object(
    'revenue', p_revenue_usd, 'roasterCosts', p_roaster_costs_usd, 'ospTotal', p_osp_total_usd,
    'grossProfit', p_revenue_usd - p_osp_total_usd - p_roaster_costs_usd,
    'platformPct', 15, 'farmerPct', 60, 'roasterPct', 40,
    'platformShare', round((p_revenue_usd - p_osp_total_usd - p_roaster_costs_usd) * 0.15, 2),
    'farmerShare', round((p_revenue_usd - p_osp_total_usd - p_roaster_costs_usd) * 0.85 * 0.60, 2),
    'roasterShare', round((p_revenue_usd - p_osp_total_usd - p_roaster_costs_usd) * 0.85 * 0.40, 2),
    'farmerTotal', p_osp_total_usd + round((p_revenue_usd - p_osp_total_usd - p_roaster_costs_usd) * 0.85 * 0.60, 2),
    'roasterTotal', p_roaster_costs_usd + round((p_revenue_usd - p_osp_total_usd - p_roaster_costs_usd) * 0.85 * 0.40, 2)
  )
$$;

/* ---------------------------------------------------------------- the one creator for both the open and direct paths now carries the OSP */

create or replace function public.lot_request_insert(p_uid uuid, p_farmer uuid, p_protocol_version uuid, p_kg numeric, p_roast_target text, p_osp_per_kg numeric, p_slot uuid, p_rel uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_acc accounts; v_pv protocol_versions; v_name text; v_tier text; v_lot uuid; v_title text; v_target text; v_osp numeric;
begin
  if p_uid is null then raise exception 'sign in to request a custom lot' using errcode = '42501'; end if;
  select * into v_acc from accounts where user_id = p_uid;
  if v_acc.persona_tier is distinct from 'roaster' then raise exception 'custom lot requests are for roasters' using errcode = '42501'; end if;
  if p_farmer is null or p_farmer = p_uid or (select persona_tier from accounts where user_id = p_farmer) is distinct from 'farmer' then
    raise exception 'choose a farmer';
  end if;
  if public.lab_account_is_demo(p_farmer) is distinct from public.lab_account_is_demo(p_uid) then
    raise exception 'choose a farmer';
  end if;
  select pv.* into v_pv from protocol_versions pv join fermentation_protocols fp on fp.id = pv.protocol_id
   where pv.id = p_protocol_version and (fp.owner_id = p_uid or fp.owner_id = v_acc.profile_id);
  if v_pv.id is null then raise exception 'choose one of your own protocol versions'; end if;
  select fp.name into v_name from fermentation_protocols fp where fp.id = v_pv.protocol_id;
  v_tier := coalesce(v_pv.tier, 'SEMI');
  if v_tier = 'DE NOVO' and not public.account_has_feature(p_uid, 'foundry:de-novo') then
    raise exception '%', public.relationship_plan_error('foundry:de-novo') using errcode = '42501';
  end if;
  if p_kg is null or p_kg < public.lot_request_moq_kg(v_tier) then
    raise exception 'the minimum for a % lot is % kg', v_tier, public.lot_request_moq_kg(v_tier);
  end if;
  if p_kg > 100000 then raise exception 'that is more than any one slot'; end if;
  v_osp := round(p_osp_per_kg, 2);
  if v_osp is null or v_osp <= 0 then raise exception 'enter the farmer OSP, in dollars per kg'; end if;
  if v_osp < public.lot_request_floor_per_kg_usd() then
    raise exception 'below the True Price Floor: OSP must be at least $%/kg', public.lot_request_floor_per_kg_usd();
  end if;
  v_target := left(nullif(btrim(coalesce(p_roast_target, '')), ''), 500);
  if v_target is null or length(v_target) < 3 then raise exception 'describe the roast target in a few words'; end if;
  if p_slot is not null and not exists (select 1 from lab_slots where id = p_slot and account_id = p_farmer and status = 'open') then
    raise exception 'that window is not open';
  end if;
  v_title := left(v_name || ' v' || v_pv.version || ' · custom lot request', 160);
  insert into custom_lots (farmer_account_id, seller_profile_id, source, title, stage, protocol_version_id, roaster_account_id,
                           preferred_slot_id, kg_requested, roast_target, tier, osp_per_kg_usd, cupper_fee_usd, cupper_platform_pct, relationship_id, direct_request)
    values (p_farmer, (select profile_id from accounts where user_id = p_farmer), 'roaster_request', v_title, 'requested', v_pv.id, p_uid,
            p_slot, round(p_kg, 1), v_target, v_tier, v_osp, public.lot_request_cupper_fee(v_tier), public.lot_request_platform_pct(), p_rel, p_rel is not null)
    returning id into v_lot;
  insert into custom_lot_events (custom_lot_id, stage, actor_id, note) values (v_lot, 'requested', p_uid, case when p_rel is not null then 'direct request · verified relationship' end);
  -- the public ledger sees the stage and, for a direct request, that a verified relationship stood behind it (never who, never the OSP)
  perform public.custom_lot_leaf(v_lot, 'requested', case when p_rel is not null then 'direct request · verified relationship' end);
  if p_rel is not null then perform public.relationship_event(p_rel, 'direct_request', p_uid, null); end if;
  return jsonb_build_object('customLotId', v_lot, 'stage', 'requested', 'tier', v_tier, 'direct', p_rel is not null,
                             'quote', public.lot_request_quote(v_tier, round(p_kg, 1), v_osp));
end $$;
revoke all on function public.lot_request_insert(uuid, uuid, uuid, numeric, text, numeric, uuid, uuid) from public, anon, authenticated;
drop function if exists public.lot_request_insert(uuid, uuid, uuid, numeric, text, uuid, uuid);

drop function if exists public.request_custom_lot(uuid, uuid, numeric, text, uuid);
create or replace function public.request_custom_lot(p_farmer uuid, p_protocol_version uuid, p_kg numeric, p_roast_target text, p_osp_per_kg numeric, p_slot uuid default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  return public.lot_request_insert(auth.uid(), p_farmer, p_protocol_version, p_kg, p_roast_target, p_osp_per_kg, p_slot, null);
end $$;
revoke all on function public.request_custom_lot(uuid, uuid, numeric, text, numeric, uuid) from public, anon;
grant execute on function public.request_custom_lot(uuid, uuid, numeric, text, numeric, uuid) to authenticated;

drop function if exists public.request_custom_lot_direct(uuid, uuid, numeric, text, uuid);
create or replace function public.request_custom_lot_direct(p_relationship uuid, p_protocol_version uuid, p_kg numeric, p_roast_target text, p_osp_per_kg numeric, p_slot uuid default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); r farmer_roaster_relationships;
begin
  if v_uid is null then raise exception 'sign in to request a custom lot' using errcode = '42501'; end if;
  if not public.account_has_feature(v_uid, 'foundry:verified-relationships') then
    raise exception '%', public.relationship_plan_error('foundry:verified-relationships') using errcode = '42501';
  end if;
  select * into r from farmer_roaster_relationships where id = p_relationship;
  if r.id is null or r.roaster_account_id is distinct from v_uid then raise exception 'not your relationship' using errcode = '42501'; end if;
  if r.status <> 'verified' then raise exception 'a direct request needs a verified relationship (this one is %)', r.status; end if;
  return public.lot_request_insert(v_uid, r.farmer_account_id, p_protocol_version, p_kg, p_roast_target, p_osp_per_kg, p_slot, r.id);
end $$;
revoke all on function public.request_custom_lot_direct(uuid, uuid, numeric, text, numeric, uuid) from public, anon;
grant execute on function public.request_custom_lot_direct(uuid, uuid, numeric, text, numeric, uuid) to authenticated;

/* ---------------------------------------------------------------- the board: carry the OSP and quote through */

create or replace function public.lot_request_board() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', l.id, 'title', l.title, 'stage', l.stage, 'tier', l.tier, 'kg', l.kg_requested, 'roastTarget', l.roast_target,
      'role', case when l.farmer_account_id = v_uid then 'farmer' else 'roaster' end,
      'farmer', public.lot_request_name(l.farmer_account_id), 'roaster', public.lot_request_name(l.roaster_account_id),
      'protocolVersionId', l.protocol_version_id, 'preferredSlotId', l.preferred_slot_id,
      'slot', (select jsonb_build_object('id', s.id, 'starts_on', s.starts_on, 'ends_on', s.ends_on) from lab_slots s where s.id = l.lab_slot_id),
      'fee', l.cupper_fee_usd, 'platformPct', l.cupper_platform_pct,
      'ospPerKg', l.osp_per_kg_usd, 'quote', public.lot_request_quote(l.tier, l.kg_requested, l.osp_per_kg_usd),
      'cupping', public.lot_cupping_state(l.id),
      'results', coalesce((select jsonb_agg(jsonb_build_object('round', r.round, 'credential', r.credential, 'score', r.score,
                    'approved', r.approved, 'at', r.created_at) order by r.created_at)
                  from lot_cupping_results r where r.custom_lot_id = l.id), '[]'::jsonb),
      'feedbackScore', l.feedback_score, 'feedbackNote', l.feedback_note,
      'direct', l.direct_request,
      'verifiedRelationship', exists (select 1 from farmer_roaster_relationships r where r.id = l.relationship_id and r.status = 'verified'),
      'farmerLevel', public.ladder_level(l.farmer_account_id),
      'acceptCheck', case when l.farmer_account_id = v_uid and l.stage = 'requested' then public.ladder_accept_check(v_uid, l.tier) end,
      'qc', case when l.stage in ('scheduled', 'fermenting', 'qc_cupping') then public.lot_qc_state(l.id) end,
      'createdAt', l.created_at, 'updatedAt', l.updated_at) order by l.direct_request desc, l.created_at desc)
    from custom_lots l
    where l.source = 'roaster_request' and v_uid in (l.farmer_account_id, l.roaster_account_id)
  ), '[]'::jsonb);
end $$;
revoke all on function public.lot_request_board() from public, anon;
grant execute on function public.lot_request_board() to authenticated;

/* ---------------------------------------------------------------- Phase 9: the opportunity board carries the OSP too */

alter table public.lot_opportunities
  add column if not exists osp_per_kg_usd numeric(8, 2) check (osp_per_kg_usd is null or osp_per_kg_usd > 0);

drop function if exists public.post_lot_opportunity(uuid, numeric, text, text, int, text);
create or replace function public.post_lot_opportunity(p_protocol_version uuid, p_kg numeric, p_roast_target text, p_osp_per_kg numeric, p_min_level text default null, p_days int default 14, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_acc accounts; v_pv protocol_versions; v_tier text; v_floor text; v_min text; v_target text; v_osp numeric; v_id uuid; v_days int := coalesce(p_days, 14);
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
  v_osp := round(p_osp_per_kg, 2);
  if v_osp is null or v_osp <= 0 then raise exception 'enter the farmer OSP, in dollars per kg'; end if;
  if v_osp < public.lot_request_floor_per_kg_usd() then
    raise exception 'below the True Price Floor: OSP must be at least $%/kg', public.lot_request_floor_per_kg_usd();
  end if;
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
  insert into lot_opportunities (roaster_account_id, protocol_version_id, tier, kg, roast_target, osp_per_kg_usd, min_level, note, closes_at)
    values (v_uid, v_pv.id, v_tier, round(p_kg, 1), v_target, v_osp, v_min, left(nullif(btrim(coalesce(p_note, '')), ''), 300), now() + make_interval(days => v_days))
    returning id into v_id;
  return jsonb_build_object('opportunityId', v_id, 'tier', v_tier, 'minLevel', v_min);
end $$;
revoke all on function public.post_lot_opportunity(uuid, numeric, text, numeric, text, int, text) from public, anon;
grant execute on function public.post_lot_opportunity(uuid, numeric, text, numeric, text, int, text) to authenticated;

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
  v_res := public.lot_request_insert(v_uid, a.farmer_account_id, o.protocol_version_id, o.kg, o.roast_target, o.osp_per_kg_usd, v_slot, null);
  v_lot := (v_res ->> 'customLotId')::uuid;
  update lot_opportunities set status = 'filled', filled_lot_id = v_lot, updated_at = now() where id = o.id;
  update lot_opportunity_applications set status = 'selected' where id = a.id;
  update lot_opportunity_applications set status = 'declined' where opportunity_id = o.id and id <> a.id and status = 'applied';
  return v_res || jsonb_build_object('opportunityId', o.id);
end $$;
revoke all on function public.select_opportunity_applicant(uuid) from public, anon;
grant execute on function public.select_opportunity_applicant(uuid) to authenticated;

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
          'ospPerKg', o.osp_per_kg_usd, 'quote', public.lot_request_quote(o.tier, o.kg, o.osp_per_kg_usd),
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
        'ospPerKg', o.osp_per_kg_usd,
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
