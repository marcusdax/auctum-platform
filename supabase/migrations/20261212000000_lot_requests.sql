-- Flavor Foundry Phase 3: the roaster-requested custom lot (additive only).
--
--   * custom_lots gets a second source, 'roaster_request': a roaster asks one farmer to ferment a lot to one of
--     the roaster's protocol versions. Its lifecycle is requested → accepted → scheduled → fermenting →
--     qc_cupping → shipped → delivered → feedback (plus the terminal side-states declined and cancelled).
--     The existing group-sell lifecycle (committed → … → roast_linked) is untouched; advance_custom_lot cannot
--     move a request lot (its stage names have no rank in custom_lot_stage_rank, and 'shipped' needs a group-buy
--     commit nobody on a request holds).
--   * The farmer's ACCEPT books a Fermentation Lab slot (lab_slots, Phase 2) in the same transaction.
--   * The QC gate: an independent cupper records the result. Tiers HOUSE and SEMI need one approval from a
--     CUPPER_TIER_2 holder; DE NOVO needs three distinct CUPPER_PANEL holders. The credential is checked through
--     edu_gate (new action foundry.lot_cupping_panel; the Tier 2 path reuses cupping.independent_standard_check).
--     Independence is enforced by different accounts, different business names and a signed attestation; the
--     platform has no employment data.
--   * NO money moves. The cupper fee and AUCTUM's 20% share are display-only snapshots; escrow is Phase 5.
--   * Request lots are private to the two parties and platform admins (custom_lots_read narrowed for them).
-- All writes go through security-definer RPCs; tables stay read-only to clients.

begin;

/* ---------------------------------------------------------------- columns */

alter table public.custom_lots drop constraint if exists custom_lots_source_check;
alter table public.custom_lots add constraint custom_lots_source_check
  check (source in ('composition', 'coop_pool', 'roaster_request'));
alter table public.custom_lots drop constraint if exists custom_lots_stage_check;
alter table public.custom_lots add constraint custom_lots_stage_check
  check (stage in ('committed', 'harvest', 'fermentation', 'drying_milling', 'shipped', 'received', 'roast_linked',
                   'requested', 'accepted', 'scheduled', 'fermenting', 'qc_cupping', 'delivered', 'feedback',
                   'declined', 'cancelled'));

alter table public.custom_lots
  add column if not exists roaster_account_id uuid references auth.users (id) on delete cascade,
  add column if not exists lab_slot_id uuid references public.lab_slots (id) on delete set null,
  add column if not exists preferred_slot_id uuid references public.lab_slots (id) on delete set null,
  add column if not exists kg_requested numeric(10, 1) check (kg_requested is null or kg_requested > 0),
  add column if not exists roast_target text check (roast_target is null or length(roast_target) <= 500),
  add column if not exists tier text check (tier is null or tier in ('HOUSE', 'SEMI', 'DE NOVO')),
  add column if not exists qc_round int not null default 0,
  add column if not exists cupper_fee_usd numeric(8, 2),
  add column if not exists cupper_platform_pct int check (cupper_platform_pct is null or cupper_platform_pct between 0 and 100),
  add column if not exists feedback_score numeric(4, 1) check (feedback_score is null or feedback_score between 0 and 100),
  add column if not exists feedback_note text check (feedback_note is null or length(feedback_note) <= 2000);

alter table public.custom_lots drop constraint if exists custom_lots_request_shape;
alter table public.custom_lots add constraint custom_lots_request_shape
  check (source <> 'roaster_request'
         or (roaster_account_id is not null and protocol_version_id is not null and kg_requested is not null and tier is not null));
create index if not exists custom_lots_request_farmer on public.custom_lots (farmer_account_id) where source = 'roaster_request';
create index if not exists custom_lots_request_roaster on public.custom_lots (roaster_account_id) where source = 'roaster_request';

/* ---------------------------------------------------------------- privacy: a request is visible to its two parties */

drop policy if exists custom_lots_read on public.custom_lots;
create policy custom_lots_read on public.custom_lots for select to anon, authenticated
  using (source <> 'roaster_request' or farmer_account_id = auth.uid() or roaster_account_id = auth.uid() or public.is_platform_admin());
drop policy if exists custom_lot_events_read on public.custom_lot_events;
create policy custom_lot_events_read on public.custom_lot_events for select to anon, authenticated
  using (exists (select 1 from public.custom_lots l where l.id = custom_lot_id));

/* ---------------------------------------------------------------- cupping results (append-only) */

create table if not exists public.lot_cupping_results (
  id uuid primary key default gen_random_uuid(),
  custom_lot_id uuid not null references public.custom_lots (id) on delete cascade,
  round int not null check (round >= 1),
  account_id uuid not null references auth.users (id) on delete cascade,   -- the cupper
  credential text not null check (credential in ('CUPPER_TIER_2', 'CUPPER_PANEL')),
  score numeric(4, 1) not null check (score between 0 and 100),
  approved boolean not null,
  notes text check (notes is null or length(notes) <= 2000),
  independence_attested boolean not null check (independence_attested),
  created_at timestamptz not null default now(),
  unique (custom_lot_id, round, account_id)
);
create index if not exists lot_cupping_results_lot on public.lot_cupping_results (custom_lot_id, round);

-- append-only; a delete is allowed only when the lot itself is gone (cascade) or the cupper's account was erased
create or replace function public.lot_cupping_results_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE'
     and (not exists (select 1 from public.custom_lots where id = old.custom_lot_id)
          or not exists (select 1 from auth.users where id = old.account_id)) then
    return old;
  end if;
  raise exception 'lot_cupping_results is append-only (% refused)', lower(tg_op) using errcode = '42501';
end $$;
drop trigger if exists append_only on public.lot_cupping_results;
create trigger append_only before update or delete on public.lot_cupping_results
  for each row execute function public.lot_cupping_results_guard();

alter table public.lot_cupping_results enable row level security;
revoke all on table public.lot_cupping_results from anon;
revoke insert, update, delete, truncate on table public.lot_cupping_results from authenticated;
grant select on table public.lot_cupping_results to authenticated;
drop policy if exists lot_cupping_results_read on public.lot_cupping_results;
create policy lot_cupping_results_read on public.lot_cupping_results for select to authenticated
  using (account_id = auth.uid() or public.is_platform_admin()
         or exists (select 1 from public.custom_lots l where l.id = custom_lot_id));   -- custom_lots RLS limits this to the parties

/* ---------------------------------------------------------------- the credential gate */

insert into public.edu_gated_actions (action, requires_credential, money_adjacent, label_key, label_en, remedy_module, surface) values
  ('foundry.lot_cupping_panel', 'CUPPER_PANEL', true, 'action.cupping_check',
   'Sit on the cupping panel for a De Novo custom lot', 'A5', 'Market › Lot Requests › Cupping queue')
on conflict (action) do update set requires_credential = excluded.requires_credential, money_adjacent = excluded.money_adjacent,
  label_key = excluded.label_key, label_en = excluded.label_en, remedy_module = excluded.remedy_module, surface = excluded.surface;

/* ---------------------------------------------------------------- constants (mirrored in src/lib/lotRequests.ts; parity-tested) */

create or replace function public.lot_request_stage_rank(p text) returns int language sql immutable as $$
  select array_position(array['requested', 'accepted', 'scheduled', 'fermenting', 'qc_cupping', 'shipped', 'delivered', 'feedback'], p)
$$;
create or replace function public.lot_request_moq_kg(p_tier text) returns int language sql immutable as $$
  select case p_tier when 'HOUSE' then 300 when 'SEMI' then 600 when 'DE NOVO' then 600 end
$$;
-- Example planning amounts (Revenue Model): $75 for one Tier 2 cupper, $300 for a De Novo panel. AUCTUM keeps 20%.
create or replace function public.lot_request_cupper_fee(p_tier text) returns numeric language sql immutable as $$
  select case p_tier when 'DE NOVO' then 300 else 75 end::numeric
$$;
create or replace function public.lot_request_platform_pct() returns int language sql immutable as $$ select 20 $$;
create or replace function public.lot_request_pass_score() returns numeric language sql immutable as $$ select 80::numeric $$;
create or replace function public.lot_request_panel_min() returns int language sql immutable as $$ select 3 $$;

create or replace function public.lot_request_name(p uuid) returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif(btrim(a.business_name), ''), nullif(btrim(a.display_name), ''), 'AUCTUM member') from accounts a where a.user_id = p limit 1
$$;
revoke all on function public.lot_request_name(uuid) from public, anon, authenticated;

/* ---------------------------------------------------------------- helpers */

create or replace function public.lot_request_event(p_lot uuid, p_stage text, p_actor uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into custom_lot_events (custom_lot_id, stage, actor_id, note) values (p_lot, p_stage, p_actor, left(nullif(btrim(coalesce(p_note, '')), ''), 500));
  perform public.custom_lot_leaf(p_lot, p_stage, null);   -- the public ledger sees the stage, never a request's free text
end $$;
revoke all on function public.lot_request_event(uuid, text, uuid, text) from public, anon, authenticated;

-- 'ok' when the cupper may sit on this lot's gate (credential held and current, or an audited override)
create or replace function public.lot_request_gate(p_user uuid, p_tier text) returns jsonb
language sql stable security definer set search_path = public as $$
  select public.edu_gate(p_user, case when p_tier = 'DE NOVO' then 'foundry.lot_cupping_panel' else 'cupping.independent_standard_check' end, 'en')
$$;
revoke all on function public.lot_request_gate(uuid, text) from public, anon, authenticated;

/* ---------------------------------------------------------------- roaster: who can I ask? */

create or replace function public.lot_request_farmers() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_demo boolean;
begin
  if v_uid is null then raise exception 'sign in to request a custom lot' using errcode = '42501'; end if;
  v_demo := public.lab_account_is_demo(v_uid);
  return coalesce((
    select jsonb_agg(f order by f ->> 'name') from (
      select jsonb_build_object('id', a.user_id, 'name', public.lot_request_name(a.user_id),
        'slots', (select jsonb_agg(jsonb_build_object('id', s.id, 'starts_on', s.starts_on, 'ends_on', s.ends_on,
                    'free_kg', s.capacity_kg - s.booked_kg) order by s.starts_on)
                  from lab_slots s where s.account_id = a.user_id and s.status = 'open' and s.booked_kg < s.capacity_kg and s.ends_on >= current_date)) as f
      from accounts a
      where a.persona_tier = 'farmer' and a.user_id <> v_uid and public.lab_account_is_demo(a.user_id) = v_demo
        and exists (select 1 from lab_slots s where s.account_id = a.user_id and s.status = 'open' and s.booked_kg < s.capacity_kg and s.ends_on >= current_date)
    ) q), '[]'::jsonb);
end $$;
revoke all on function public.lot_request_farmers() from public, anon;
grant execute on function public.lot_request_farmers() to authenticated;

/* ---------------------------------------------------------------- roaster: request */

create or replace function public.request_custom_lot(p_farmer uuid, p_protocol_version uuid, p_kg numeric, p_roast_target text, p_slot uuid default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_acc accounts; v_pv protocol_versions; v_name text; v_tier text; v_lot uuid; v_title text; v_target text;
begin
  if v_uid is null then raise exception 'sign in to request a custom lot' using errcode = '42501'; end if;
  select * into v_acc from accounts where user_id = v_uid;
  if v_acc.persona_tier is distinct from 'roaster' then raise exception 'custom lot requests are for roasters' using errcode = '42501'; end if;
  if p_farmer is null or p_farmer = v_uid or (select persona_tier from accounts where user_id = p_farmer) is distinct from 'farmer' then
    raise exception 'choose a farmer';
  end if;
  if public.lab_account_is_demo(p_farmer) is distinct from public.lab_account_is_demo(v_uid) then
    raise exception 'choose a farmer';
  end if;
  select pv.* into v_pv from protocol_versions pv join fermentation_protocols fp on fp.id = pv.protocol_id
   where pv.id = p_protocol_version and (fp.owner_id = v_uid or fp.owner_id = v_acc.profile_id);
  if v_pv.id is null then raise exception 'choose one of your own protocol versions'; end if;
  select fp.name into v_name from fermentation_protocols fp where fp.id = v_pv.protocol_id;
  v_tier := coalesce(v_pv.tier, 'SEMI');
  if p_kg is null or p_kg < public.lot_request_moq_kg(v_tier) then
    raise exception 'the minimum for a % lot is % kg', v_tier, public.lot_request_moq_kg(v_tier);
  end if;
  if p_kg > 100000 then raise exception 'that is more than any one slot'; end if;
  v_target := left(nullif(btrim(coalesce(p_roast_target, '')), ''), 500);
  if v_target is null or length(v_target) < 3 then raise exception 'describe the roast target in a few words'; end if;
  if p_slot is not null and not exists (select 1 from lab_slots where id = p_slot and account_id = p_farmer and status = 'open') then
    raise exception 'that window is not open';
  end if;
  v_title := left(v_name || ' v' || v_pv.version || ' · custom lot request', 160);
  insert into custom_lots (farmer_account_id, seller_profile_id, source, title, stage, protocol_version_id, roaster_account_id,
                           preferred_slot_id, kg_requested, roast_target, tier, cupper_fee_usd, cupper_platform_pct)
    values (p_farmer, (select profile_id from accounts where user_id = p_farmer), 'roaster_request', v_title, 'requested', v_pv.id, v_uid,
            p_slot, round(p_kg, 1), v_target, v_tier, public.lot_request_cupper_fee(v_tier), public.lot_request_platform_pct())
    returning id into v_lot;
  perform public.lot_request_event(v_lot, 'requested', v_uid, null);
  return jsonb_build_object('customLotId', v_lot, 'stage', 'requested', 'tier', v_tier);
end $$;
revoke all on function public.request_custom_lot(uuid, uuid, numeric, text, uuid) from public, anon;
grant execute on function public.request_custom_lot(uuid, uuid, numeric, text, uuid) to authenticated;

/* ---------------------------------------------------------------- farmer: accept (books the slot), decline; roaster: cancel */

create or replace function public.accept_custom_lot(p_lot uuid, p_slot uuid, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); l custom_lots; s lab_slots; v_booked numeric;
begin
  select * into l from custom_lots where id = p_lot and source = 'roaster_request' for update;
  if l.id is null or l.farmer_account_id is distinct from v_uid then raise exception 'not your request' using errcode = '42501'; end if;
  if l.stage <> 'requested' then raise exception 'this request is already %', l.stage; end if;
  select * into s from lab_slots where id = p_slot and account_id = v_uid for update;
  if s.id is null then raise exception 'choose one of your own lab slots'; end if;
  if s.status <> 'open' or s.ends_on < current_date then raise exception 'that slot is not open'; end if;
  if s.capacity_kg - s.booked_kg < l.kg_requested then
    raise exception 'that slot has % kg free; the lot needs % kg', s.capacity_kg - s.booked_kg, l.kg_requested;
  end if;
  v_booked := s.booked_kg + l.kg_requested;
  update lab_slots set booked_kg = v_booked, status = case when v_booked >= capacity_kg then 'booked' else status end where id = s.id;
  update custom_lots set stage = 'accepted', lab_slot_id = s.id, updated_at = now() where id = l.id;
  perform public.lot_request_event(l.id, 'accepted', v_uid, p_note);
  return jsonb_build_object('customLotId', l.id, 'stage', 'accepted', 'slotId', s.id);
end $$;
revoke all on function public.accept_custom_lot(uuid, uuid, text) from public, anon;
grant execute on function public.accept_custom_lot(uuid, uuid, text) to authenticated;

create or replace function public.close_lot_request(p_lot uuid, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); l custom_lots; v_to text;
begin
  select * into l from custom_lots where id = p_lot and source = 'roaster_request' for update;
  if l.id is null or v_uid is null or v_uid not in (l.farmer_account_id, l.roaster_account_id) then
    raise exception 'not your request' using errcode = '42501';
  end if;
  if l.stage <> 'requested' then raise exception 'only a request nobody has accepted yet can be closed'; end if;
  v_to := case when v_uid = l.farmer_account_id then 'declined' else 'cancelled' end;
  update custom_lots set stage = v_to, updated_at = now() where id = l.id;
  perform public.lot_request_event(l.id, v_to, v_uid, p_note);
  return jsonb_build_object('customLotId', l.id, 'stage', v_to);
end $$;
revoke all on function public.close_lot_request(uuid, text) from public, anon;
grant execute on function public.close_lot_request(uuid, text) to authenticated;

/* ---------------------------------------------------------------- cupping gate: the independent cupper records the result */

create or replace function public.lot_cupping_state(p_lot uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare l custom_lots; v_need int; v_ok int; v_fail int;
begin
  select * into l from custom_lots where id = p_lot;
  v_need := case when l.tier = 'DE NOVO' then public.lot_request_panel_min() else 1 end;
  select count(*) filter (where approved), count(*) filter (where not approved) into v_ok, v_fail
    from lot_cupping_results where custom_lot_id = p_lot and round = l.qc_round;
  return jsonb_build_object('round', l.qc_round, 'need', v_need, 'approved', v_ok, 'failed', v_fail,
                            'passed', v_fail = 0 and v_ok >= v_need, 'open', v_fail = 0 and v_ok < v_need);
end $$;
revoke all on function public.lot_cupping_state(uuid) from public, anon, authenticated;

create or replace function public.record_lot_cupping(p_lot uuid, p_score numeric, p_notes text, p_independent boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); l custom_lots; v_gate jsonb; v_cred text; v_me text; v_f text; v_r text; v_state jsonb; v_ok boolean;
begin
  if v_uid is null then raise exception 'sign in to record a cupping' using errcode = '42501'; end if;
  select * into l from custom_lots where id = p_lot and source = 'roaster_request' for update;
  if l.id is null then raise exception 'lot not found'; end if;
  if l.stage <> 'qc_cupping' then raise exception 'this lot is not waiting for a cupping'; end if;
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
revoke all on function public.record_lot_cupping(uuid, numeric, text, boolean) from public, anon;
grant execute on function public.record_lot_cupping(uuid, numeric, text, boolean) to authenticated;

-- lots a credentialed cupper could cup (never their own side's), with the two business names so independence can be judged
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
      and (v_me = '' or v_me not in (lower(btrim(coalesce((select business_name from accounts where user_id = l.farmer_account_id), ''))),
                                     lower(btrim(coalesce((select business_name from accounts where user_id = l.roaster_account_id), '')))))
      and public.lab_account_is_demo(l.farmer_account_id) = public.lab_account_is_demo(v_uid)
      and coalesce(public.lot_request_gate(v_uid, l.tier) ->> 'mode', '') in ('ok', 'override')
  ), '[]'::jsonb);
end $$;
revoke all on function public.lots_awaiting_cupping() from public, anon;
grant execute on function public.lots_awaiting_cupping() to authenticated;

/* ---------------------------------------------------------------- advance, feedback */

create or replace function public.advance_lot_request(p_lot uuid, p_stage text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); l custom_lots; v_state jsonb; v_back boolean;
begin
  select * into l from custom_lots where id = p_lot and source = 'roaster_request' for update;
  if l.id is null or v_uid is null or v_uid not in (l.farmer_account_id, l.roaster_account_id) then
    raise exception 'not your lot' using errcode = '42501';
  end if;
  v_back := l.stage = 'qc_cupping' and p_stage = 'fermenting';
  if not v_back and public.lot_request_stage_rank(p_stage) is distinct from public.lot_request_stage_rank(l.stage) + 1 then
    raise exception 'stages move one at a time: % → %', l.stage, p_stage;
  end if;
  if p_stage = 'feedback' then raise exception 'send feedback with the feedback form'; end if;
  if p_stage = 'accepted' then raise exception 'the farmer accepts a request with a slot'; end if;
  if p_stage = 'delivered' then
    if v_uid is distinct from l.roaster_account_id then raise exception 'only the roaster marks a lot delivered' using errcode = '42501'; end if;
  elsif v_uid is distinct from l.farmer_account_id then
    raise exception 'only the farmer moves the lot to %', p_stage using errcode = '42501';
  end if;
  if p_stage = 'qc_cupping' then
    update custom_lots set qc_round = qc_round + 1 where id = l.id;
    l.qc_round := l.qc_round + 1;
  end if;
  if v_back then
    v_state := public.lot_cupping_state(l.id);
    if coalesce((v_state ->> 'failed')::int, 0) = 0 then raise exception 'rework is for a lot that failed its cupping'; end if;
  end if;
  if p_stage = 'shipped' then
    v_state := public.lot_cupping_state(l.id);
    if (v_state ->> 'passed')::boolean is not true then
      raise exception 'the cupping gate has not passed (% of % approvals)', v_state ->> 'approved', v_state ->> 'need';
    end if;
  end if;
  update custom_lots set stage = p_stage, updated_at = now() where id = l.id;
  perform public.lot_request_event(l.id, p_stage, v_uid, p_note);
  return jsonb_build_object('customLotId', l.id, 'stage', p_stage);
end $$;
revoke all on function public.advance_lot_request(uuid, text, text) from public, anon;
grant execute on function public.advance_lot_request(uuid, text, text) to authenticated;

create or replace function public.submit_lot_feedback(p_lot uuid, p_score numeric, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); l custom_lots;
begin
  select * into l from custom_lots where id = p_lot and source = 'roaster_request' for update;
  if l.id is null or l.roaster_account_id is distinct from v_uid then raise exception 'not your lot' using errcode = '42501'; end if;
  if l.stage <> 'delivered' then raise exception 'feedback comes after delivery'; end if;
  if p_score is null or p_score < 0 or p_score > 100 then raise exception 'a cup score is 0 to 100'; end if;
  update custom_lots set stage = 'feedback', feedback_score = round(p_score, 1),
         feedback_note = left(nullif(btrim(coalesce(p_note, '')), ''), 2000), updated_at = now() where id = l.id;
  perform public.lot_request_event(l.id, 'feedback', v_uid, null);
  return jsonb_build_object('customLotId', l.id, 'stage', 'feedback');
end $$;
revoke all on function public.submit_lot_feedback(uuid, numeric, text) from public, anon;
grant execute on function public.submit_lot_feedback(uuid, numeric, text) to authenticated;

/* ---------------------------------------------------------------- the board: my requests, either side */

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
      'cupping', public.lot_cupping_state(l.id),
      'results', coalesce((select jsonb_agg(jsonb_build_object('round', r.round, 'credential', r.credential, 'score', r.score,
                    'approved', r.approved, 'at', r.created_at) order by r.created_at)
                  from lot_cupping_results r where r.custom_lot_id = l.id), '[]'::jsonb),
      'feedbackScore', l.feedback_score, 'feedbackNote', l.feedback_note,
      'createdAt', l.created_at, 'updatedAt', l.updated_at) order by l.created_at desc)
    from custom_lots l
    where l.source = 'roaster_request' and v_uid in (l.farmer_account_id, l.roaster_account_id)
  ), '[]'::jsonb);
end $$;
revoke all on function public.lot_request_board() from public, anon;
grant execute on function public.lot_request_board() to authenticated;

notify pgrst, 'reload schema';
commit;
