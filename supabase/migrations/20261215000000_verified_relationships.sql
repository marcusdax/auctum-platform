-- Flavor Foundry Phase 6: verified farmer-roaster relationships (additive; no money moves).
--
--   * farmer_roaster_relationships: one row per invitation between one farmer and one roaster.
--       invited   -> the inviter has confirmed; the other side has not
--       confirmed -> BOTH sides confirmed; waiting for an AUCTUM admin to verify
--       verified  -> an admin has seen proof of a prior verified lot or invoice and recorded it (evidence text)
--       declined / withdrawn / revoked -> ended (declined by the invitee, withdrawn by the inviter, revoked by either party or an admin)
--     Only one live (invited, confirmed or verified) row can exist per pair. Ended rows stay as history; a new invitation is a new row.
--   * relationship_events: who did what, when. It forbids UPDATE but not DELETE, so erasing an account can still cascade.
--   * A verified relationship lets the roaster send a DIRECT lot request to that farmer: request_custom_lot_direct. A direct request
--     does not need the farmer to have listed open lab capacity and it never goes through the future opportunity board (Phase 9).
--     The 5% AUCTUM fee, the $900 design credit and the $3/lb floor are exactly the same as any other lot; a relationship buys no discount.
--   * Plan gating, enforced HERE and not only in the UI: the feature keys foundry:verified-relationships and foundry:de-novo are on
--     Roaster Business ($199), Founding Roaster and Roaster Scale (mirrors src/lib/plans.ts). A roaster needs the first to invite, accept
--     or send a direct request, and the second to author or request a DE NOVO lot. Farmers are always free: they can invite, accept,
--     decline and revoke on any plan, and a farmer never pays a fee.
--   * Public badge: profile_verified_relationships(profile) returns only VERIFIED pairs (both confirmed, admin verified) so both
--     profiles can show "Verified relationship". It never returns evidence text, e-mail, or anything about lots.
-- All writes go through security-definer RPCs; the tables are read-only to clients (RLS: the two parties and platform admins).

begin;

/* ---------------------------------------------------------------- plan features (mirrors src/lib/plans.ts FOUNDRY_BUSINESS) */

with grant_keys (code, keys) as (values
  ('roaster_business', array['foundry:verified-relationships', 'foundry:de-novo']::text[]),
  ('roaster_founding', array['foundry:verified-relationships', 'foundry:de-novo']::text[]),
  ('roaster_scale',    array['foundry:verified-relationships', 'foundry:de-novo']::text[])
)
update public.billing_plans b
   set features = b.features || array(select k from unnest(g.keys) k where not (k = any (b.features)))
  from grant_keys g
 where b.code = g.code;

/* ---------------------------------------------------------------- tables */

create table if not exists public.farmer_roaster_relationships (
  id uuid primary key default gen_random_uuid(),
  farmer_account_id uuid not null references auth.users (id) on delete cascade,
  roaster_account_id uuid not null references auth.users (id) on delete cascade,
  initiated_by text not null check (initiated_by in ('farmer', 'roaster')),
  status text not null default 'invited' check (status in ('invited', 'confirmed', 'verified', 'declined', 'withdrawn', 'revoked')),
  message text check (message is null or char_length(message) <= 300),
  farmer_confirmed_at timestamptz,
  roaster_confirmed_at timestamptz,
  verified_at timestamptz,
  verified_by uuid references auth.users (id) on delete set null,
  evidence text check (evidence is null or char_length(btrim(evidence)) between 5 and 500),
  ended_at timestamptz,
  ended_by uuid references auth.users (id) on delete set null,
  ended_reason text check (ended_reason is null or char_length(ended_reason) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint relationships_two_parties check (farmer_account_id <> roaster_account_id),
  -- the inviter has always confirmed; both have confirmed from 'confirmed' on
  constraint relationships_inviter_confirmed check (
    (initiated_by = 'farmer' and farmer_confirmed_at is not null) or (initiated_by = 'roaster' and roaster_confirmed_at is not null)),
  constraint relationships_both_confirmed check (
    status not in ('confirmed', 'verified') or (farmer_confirmed_at is not null and roaster_confirmed_at is not null)),
  constraint relationships_verified_shape check (
    (status = 'verified' and verified_at is not null and evidence is not null) or (status <> 'verified' and (verified_at is null or status = 'revoked'))),
  constraint relationships_ended_shape check (
    (status in ('declined', 'withdrawn', 'revoked') and ended_at is not null) or (status in ('invited', 'confirmed', 'verified') and ended_at is null))
);
create unique index if not exists relationships_one_live_pair
  on public.farmer_roaster_relationships (farmer_account_id, roaster_account_id) where status in ('invited', 'confirmed', 'verified');
create index if not exists relationships_farmer on public.farmer_roaster_relationships (farmer_account_id);
create index if not exists relationships_roaster on public.farmer_roaster_relationships (roaster_account_id);
create index if not exists relationships_awaiting_admin on public.farmer_roaster_relationships (created_at) where status = 'confirmed';

create table if not exists public.relationship_events (
  id uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.farmer_roaster_relationships (id) on delete cascade,
  event text not null check (event in ('invited', 'accepted', 'declined', 'withdrawn', 'verified', 'revoked', 'direct_request')),
  actor_id uuid references auth.users (id) on delete set null,
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists relationship_events_rel on public.relationship_events (relationship_id, created_at);

create or replace function public.relationship_events_no_update() returns trigger language plpgsql as $$
begin raise exception 'relationship_events is append-only'; end $$;
revoke all on function public.relationship_events_no_update() from public, anon, authenticated;
drop trigger if exists relationship_events_no_update on public.relationship_events;
create trigger relationship_events_no_update before update on public.relationship_events for each row execute function public.relationship_events_no_update();

alter table public.farmer_roaster_relationships enable row level security;
alter table public.relationship_events enable row level security;

drop policy if exists relationships_read on public.farmer_roaster_relationships;
create policy relationships_read on public.farmer_roaster_relationships for select to authenticated
  using (auth.uid() in (farmer_account_id, roaster_account_id) or public.is_platform_admin());
drop policy if exists relationship_events_read on public.relationship_events;
create policy relationship_events_read on public.relationship_events for select to authenticated
  using (exists (select 1 from public.farmer_roaster_relationships r
                  where r.id = relationship_id and (auth.uid() in (r.farmer_account_id, r.roaster_account_id) or public.is_platform_admin())));

revoke all on public.farmer_roaster_relationships, public.relationship_events from public, anon, authenticated;
grant select on public.farmer_roaster_relationships, public.relationship_events to authenticated;

-- a lot can point at the relationship it was requested through
alter table public.custom_lots
  add column if not exists relationship_id uuid references public.farmer_roaster_relationships (id) on delete set null,
  add column if not exists direct_request boolean not null default false;
alter table public.custom_lots drop constraint if exists custom_lots_direct_shape;
alter table public.custom_lots add constraint custom_lots_direct_shape check (not direct_request or source = 'roaster_request');

/* ---------------------------------------------------------------- internal helpers (closed to every client role) */

create or replace function public.relationship_event(p_rel uuid, p_event text, p_actor uuid, p_note text) returns void
language sql security definer set search_path = public as $$
  insert into relationship_events (relationship_id, event, actor_id, note) values (p_rel, p_event, p_actor, left(nullif(btrim(coalesce(p_note, '')), ''), 500));
$$;
revoke all on function public.relationship_event(uuid, text, uuid, text) from public, anon, authenticated;

create or replace function public.relationship_plan_error(p_feature text) returns text language sql immutable as $$
  select case p_feature
    when 'foundry:de-novo' then 'De Novo lots are part of Roaster Business ($199/mo) and up. Upgrade to author or request one; House and Semi lots stay open on every plan.'
    else 'Verified relationships are part of Roaster Business ($199/mo) and up. Farmers are always free; a roaster needs Business to invite, accept or send a direct request.'
  end
$$;
revoke all on function public.relationship_plan_error(text) from public, anon, authenticated;

/* ---------------------------------------------------------------- De Novo authoring is Roaster Business and up (server-side) */

create or replace function public.protocol_version_denovo_gate() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_owner uuid; v_user uuid; v_persona text;
begin
  if new.tier is distinct from 'DE NOVO' or coalesce(new.is_backfill, false) then return new; end if;
  select fp.owner_id into v_owner from fermentation_protocols fp where fp.id = new.protocol_id;
  select a.user_id, a.persona_tier into v_user, v_persona from accounts a where a.profile_id = v_owner or a.user_id = v_owner limit 1;
  -- farmers author their own protocols for free; rows with no owning account (seed data) are not gated
  if v_user is null or v_persona in ('farmer', 'consumer') then return new; end if;
  if not public.account_has_feature(v_user, 'foundry:de-novo') then
    raise exception '%', public.relationship_plan_error('foundry:de-novo') using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.protocol_version_denovo_gate() from public, anon, authenticated;
drop trigger if exists protocol_versions_denovo_gate on public.protocol_versions;
create trigger protocol_versions_denovo_gate before insert on public.protocol_versions for each row execute function public.protocol_version_denovo_gate();

/* ---------------------------------------------------------------- one creator for every roaster request (open and direct) */

create or replace function public.lot_request_insert(p_uid uuid, p_farmer uuid, p_protocol_version uuid, p_kg numeric, p_roast_target text, p_slot uuid, p_rel uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_acc accounts; v_pv protocol_versions; v_name text; v_tier text; v_lot uuid; v_title text; v_target text;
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
  v_target := left(nullif(btrim(coalesce(p_roast_target, '')), ''), 500);
  if v_target is null or length(v_target) < 3 then raise exception 'describe the roast target in a few words'; end if;
  if p_slot is not null and not exists (select 1 from lab_slots where id = p_slot and account_id = p_farmer and status = 'open') then
    raise exception 'that window is not open';
  end if;
  v_title := left(v_name || ' v' || v_pv.version || ' · custom lot request', 160);
  insert into custom_lots (farmer_account_id, seller_profile_id, source, title, stage, protocol_version_id, roaster_account_id,
                           preferred_slot_id, kg_requested, roast_target, tier, cupper_fee_usd, cupper_platform_pct, relationship_id, direct_request)
    values (p_farmer, (select profile_id from accounts where user_id = p_farmer), 'roaster_request', v_title, 'requested', v_pv.id, p_uid,
            p_slot, round(p_kg, 1), v_target, v_tier, public.lot_request_cupper_fee(v_tier), public.lot_request_platform_pct(), p_rel, p_rel is not null)
    returning id into v_lot;
  insert into custom_lot_events (custom_lot_id, stage, actor_id, note) values (v_lot, 'requested', p_uid, case when p_rel is not null then 'direct request · verified relationship' end);
  -- the public ledger sees the stage and, for a direct request, that a verified relationship stood behind it (never who)
  perform public.custom_lot_leaf(v_lot, 'requested', case when p_rel is not null then 'direct request · verified relationship' end);
  if p_rel is not null then perform public.relationship_event(p_rel, 'direct_request', p_uid, null); end if;
  return jsonb_build_object('customLotId', v_lot, 'stage', 'requested', 'tier', v_tier, 'direct', p_rel is not null);
end $$;
revoke all on function public.lot_request_insert(uuid, uuid, uuid, numeric, text, uuid, uuid) from public, anon, authenticated;

-- the open path keeps its signature and behaviour (plus the De Novo plan gate); everything else moved into lot_request_insert
create or replace function public.request_custom_lot(p_farmer uuid, p_protocol_version uuid, p_kg numeric, p_roast_target text, p_slot uuid default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  return public.lot_request_insert(auth.uid(), p_farmer, p_protocol_version, p_kg, p_roast_target, p_slot, null);
end $$;
revoke all on function public.request_custom_lot(uuid, uuid, numeric, text, uuid) from public, anon;
grant execute on function public.request_custom_lot(uuid, uuid, numeric, text, uuid) to authenticated;

/* ---------------------------------------------------------------- invite / respond / withdraw / revoke / verify */

create or replace function public.relationship_directory(p_query text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_persona text; v_q text := btrim(coalesce(p_query, '')); v_other text;
begin
  if v_uid is null then raise exception 'sign in to look for a partner' using errcode = '42501'; end if;
  select persona_tier into v_persona from accounts where user_id = v_uid;
  if v_persona not in ('farmer', 'roaster') then raise exception 'relationships are between a farmer and a roaster' using errcode = '42501'; end if;
  if char_length(v_q) < 3 then return '[]'::jsonb; end if;   -- no browsing the whole directory
  v_other := case when v_persona = 'farmer' then 'roaster' else 'farmer' end;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', a.user_id, 'name', public.lot_request_name(a.user_id)) order by public.lot_request_name(a.user_id))
    from (select a.* from accounts a
           where a.persona_tier = v_other and a.user_id <> v_uid and public.lab_account_is_demo(a.user_id) = public.lab_account_is_demo(v_uid)
             and (a.business_name ilike '%' || replace(replace(v_q, '%', ''), '_', '') || '%' or a.display_name ilike '%' || replace(replace(v_q, '%', ''), '_', '') || '%')
             and not exists (select 1 from farmer_roaster_relationships r
                              where r.status in ('invited', 'confirmed', 'verified')
                                and r.farmer_account_id = case when v_persona = 'farmer' then v_uid else a.user_id end
                                and r.roaster_account_id = case when v_persona = 'roaster' then v_uid else a.user_id end)
           order by public.lot_request_name(a.user_id) limit 10) a), '[]'::jsonb);
end $$;
revoke all on function public.relationship_directory(text) from public, anon;
grant execute on function public.relationship_directory(text) to authenticated;

create or replace function public.invite_relationship(p_counterpart uuid, p_message text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_persona text; v_other text; v_farmer uuid; v_roaster uuid; v_id uuid; v_msg text := left(nullif(btrim(coalesce(p_message, '')), ''), 300);
begin
  if v_uid is null then raise exception 'sign in to invite a partner' using errcode = '42501'; end if;
  select persona_tier into v_persona from accounts where user_id = v_uid;
  if v_persona not in ('farmer', 'roaster') then raise exception 'relationships are between a farmer and a roaster' using errcode = '42501'; end if;
  if v_persona = 'roaster' and not public.account_has_feature(v_uid, 'foundry:verified-relationships') then
    raise exception '%', public.relationship_plan_error('foundry:verified-relationships') using errcode = '42501';
  end if;
  v_other := case when v_persona = 'farmer' then 'roaster' else 'farmer' end;
  if p_counterpart is null or p_counterpart = v_uid or (select persona_tier from accounts where user_id = p_counterpart) is distinct from v_other
     or public.lab_account_is_demo(p_counterpart) is distinct from public.lab_account_is_demo(v_uid) then
    raise exception 'choose a % to invite', v_other;
  end if;
  v_farmer := case when v_persona = 'farmer' then v_uid else p_counterpart end;
  v_roaster := case when v_persona = 'roaster' then v_uid else p_counterpart end;
  if exists (select 1 from farmer_roaster_relationships where farmer_account_id = v_farmer and roaster_account_id = v_roaster and status in ('invited', 'confirmed', 'verified')) then
    raise exception 'you already have a live invitation or relationship with them';
  end if;
  if (select count(*) from farmer_roaster_relationships where status = 'invited' and initiated_by = v_persona
        and (case when v_persona = 'farmer' then farmer_account_id else roaster_account_id end) = v_uid) >= 20 then
    raise exception 'you have 20 invitations waiting; withdraw one before sending another';
  end if;
  insert into farmer_roaster_relationships (farmer_account_id, roaster_account_id, initiated_by, message, farmer_confirmed_at, roaster_confirmed_at)
    values (v_farmer, v_roaster, v_persona, v_msg,
            case when v_persona = 'farmer' then now() end, case when v_persona = 'roaster' then now() end)
    returning id into v_id;
  perform public.relationship_event(v_id, 'invited', v_uid, v_msg);
  return jsonb_build_object('id', v_id, 'status', 'invited');
end $$;
revoke all on function public.invite_relationship(uuid, text) from public, anon;
grant execute on function public.invite_relationship(uuid, text) to authenticated;

create or replace function public.respond_relationship(p_id uuid, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); r farmer_roaster_relationships; v_is_farmer boolean;
begin
  if v_uid is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into r from farmer_roaster_relationships where id = p_id for update;
  if r.id is null or v_uid not in (r.farmer_account_id, r.roaster_account_id) then raise exception 'not your invitation' using errcode = '42501'; end if;
  v_is_farmer := v_uid = r.farmer_account_id;
  if r.status <> 'invited' then raise exception 'this invitation is already %', r.status; end if;
  if (r.initiated_by = 'farmer') = v_is_farmer then raise exception 'you sent this invitation; the other side answers it (or withdraw it)'; end if;
  if p_accept then
    if not v_is_farmer and not public.account_has_feature(v_uid, 'foundry:verified-relationships') then
      raise exception '%', public.relationship_plan_error('foundry:verified-relationships') using errcode = '42501';
    end if;
    update farmer_roaster_relationships
       set status = 'confirmed', updated_at = now(),
           farmer_confirmed_at = coalesce(farmer_confirmed_at, now()), roaster_confirmed_at = coalesce(roaster_confirmed_at, now())
     where id = r.id;
    perform public.relationship_event(r.id, 'accepted', v_uid, null);
    return jsonb_build_object('id', r.id, 'status', 'confirmed');
  end if;
  update farmer_roaster_relationships set status = 'declined', ended_at = now(), ended_by = v_uid, updated_at = now() where id = r.id;
  perform public.relationship_event(r.id, 'declined', v_uid, null);
  return jsonb_build_object('id', r.id, 'status', 'declined');
end $$;
revoke all on function public.respond_relationship(uuid, boolean) from public, anon;
grant execute on function public.respond_relationship(uuid, boolean) to authenticated;

create or replace function public.withdraw_relationship(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); r farmer_roaster_relationships;
begin
  if v_uid is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into r from farmer_roaster_relationships where id = p_id for update;
  if r.id is null or v_uid not in (r.farmer_account_id, r.roaster_account_id) then raise exception 'not your invitation' using errcode = '42501'; end if;
  if r.status <> 'invited' then raise exception 'this invitation is already %', r.status; end if;
  if (r.initiated_by = 'farmer') <> (v_uid = r.farmer_account_id) then raise exception 'only the side that sent an invitation can withdraw it'; end if;
  update farmer_roaster_relationships set status = 'withdrawn', ended_at = now(), ended_by = v_uid, updated_at = now() where id = r.id;
  perform public.relationship_event(r.id, 'withdrawn', v_uid, null);
  return jsonb_build_object('id', r.id, 'status', 'withdrawn');
end $$;
revoke all on function public.withdraw_relationship(uuid) from public, anon;
grant execute on function public.withdraw_relationship(uuid) to authenticated;

create or replace function public.revoke_relationship(p_id uuid, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); r farmer_roaster_relationships; v_admin boolean := public.is_platform_admin(); v_reason text := left(nullif(btrim(coalesce(p_reason, '')), ''), 300);
begin
  if v_uid is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into r from farmer_roaster_relationships where id = p_id for update;
  if r.id is null or (v_uid not in (r.farmer_account_id, r.roaster_account_id) and not v_admin) then raise exception 'not your relationship' using errcode = '42501'; end if;
  if r.status not in ('confirmed', 'verified') then raise exception 'only a confirmed or verified relationship can be revoked (this one is %)', r.status; end if;
  if v_admin and v_uid not in (r.farmer_account_id, r.roaster_account_id) and (v_reason is null or length(v_reason) < 5) then
    raise exception 'give a reason of at least five characters when revoking as an admin';
  end if;
  -- farmers can always leave; a roaster can always leave too (revoking is never plan-gated)
  update farmer_roaster_relationships set status = 'revoked', ended_at = now(), ended_by = v_uid, ended_reason = v_reason, updated_at = now() where id = r.id;
  perform public.relationship_event(r.id, 'revoked', v_uid, v_reason);
  return jsonb_build_object('id', r.id, 'status', 'revoked');
end $$;
revoke all on function public.revoke_relationship(uuid, text) from public, anon;
grant execute on function public.revoke_relationship(uuid, text) to authenticated;

create or replace function public.verify_relationship(p_id uuid, p_evidence text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); r farmer_roaster_relationships; v_ev text := left(nullif(btrim(coalesce(p_evidence, '')), ''), 500);
begin
  if v_uid is null or not public.is_platform_admin() then raise exception 'only an AUCTUM admin can verify a relationship' using errcode = '42501'; end if;
  if v_ev is null or length(v_ev) < 5 then raise exception 'record the proof you saw (a prior verified lot or invoice), at least five characters'; end if;
  select * into r from farmer_roaster_relationships where id = p_id for update;
  if r.id is null then raise exception 'no such relationship'; end if;
  if r.status <> 'confirmed' then raise exception 'only a relationship both sides have confirmed can be verified (this one is %)', r.status; end if;
  update farmer_roaster_relationships set status = 'verified', verified_at = now(), verified_by = v_uid, evidence = v_ev, updated_at = now() where id = r.id;
  perform public.relationship_event(r.id, 'verified', v_uid, v_ev);
  return jsonb_build_object('id', r.id, 'status', 'verified');
end $$;
revoke all on function public.verify_relationship(uuid, text) from public, anon;
grant execute on function public.verify_relationship(uuid, text) to authenticated;

/* ---------------------------------------------------------------- reads */

-- my relationships; 'turn' says who has to act next. Evidence is the admin's note and is shown to the two parties only once verified.
create or replace function public.relationships_mine() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then return jsonb_build_object('canUse', false, 'items', '[]'::jsonb); end if;
  return jsonb_build_object(
    'canUse', public.account_has_feature(v_uid, 'foundry:verified-relationships'),
    'canDeNovo', public.account_has_feature(v_uid, 'foundry:de-novo'),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'status', r.status, 'role', case when r.farmer_account_id = v_uid then 'farmer' else 'roaster' end,
        'counterpartId', case when r.farmer_account_id = v_uid then r.roaster_account_id else r.farmer_account_id end,
        'counterpart', public.lot_request_name(case when r.farmer_account_id = v_uid then r.roaster_account_id else r.farmer_account_id end),
        'initiatedByMe', (r.initiated_by = 'farmer') = (r.farmer_account_id = v_uid),
        'turn', case r.status when 'invited' then case when (r.initiated_by = 'farmer') = (r.farmer_account_id = v_uid) then 'them' else 'you' end
                              when 'confirmed' then 'admin' else null end,
        'message', r.message, 'verifiedAt', r.verified_at, 'evidence', case when r.status = 'verified' then r.evidence end,
        'endedAt', r.ended_at, 'endedReason', r.ended_reason, 'endedByMe', r.ended_by = v_uid,
        'createdAt', r.created_at, 'updatedAt', r.updated_at) order by r.updated_at desc)
      from farmer_roaster_relationships r where v_uid in (r.farmer_account_id, r.roaster_account_id)), '[]'::jsonb));
end $$;
revoke all on function public.relationships_mine() from public, anon;
grant execute on function public.relationships_mine() to authenticated;

create or replace function public.relationships_admin_queue() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', r.id, 'status', r.status, 'farmer', public.lot_request_name(r.farmer_account_id),
             'roaster', public.lot_request_name(r.roaster_account_id), 'since', r.updated_at, 'verifiedAt', r.verified_at, 'evidence', r.evidence)
           order by (r.status = 'confirmed') desc, r.updated_at desc)
    from (select * from farmer_roaster_relationships where status in ('confirmed', 'verified') order by (status = 'confirmed') desc, updated_at desc limit 100) r), '[]'::jsonb);
end $$;
revoke all on function public.relationships_admin_queue() from public, anon;
grant execute on function public.relationships_admin_queue() to authenticated;

-- roaster: farmers I can send a direct request to (verified, live, and I still hold the plan feature)
create or replace function public.direct_request_partners() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not public.account_has_feature(v_uid, 'foundry:verified-relationships') then return '[]'::jsonb; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('relationshipId', r.id, 'farmerId', r.farmer_account_id, 'name', public.lot_request_name(r.farmer_account_id),
      'slots', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'starts_on', s.starts_on, 'ends_on', s.ends_on, 'free_kg', s.capacity_kg - s.booked_kg) order by s.starts_on)
                from lab_slots s where s.account_id = r.farmer_account_id and s.status = 'open' and s.booked_kg < s.capacity_kg and s.ends_on >= current_date), '[]'::jsonb))
      order by public.lot_request_name(r.farmer_account_id))
    from farmer_roaster_relationships r where r.roaster_account_id = v_uid and r.status = 'verified'), '[]'::jsonb);
end $$;
revoke all on function public.direct_request_partners() from public, anon;
grant execute on function public.direct_request_partners() to authenticated;

-- public badge data for a profile page: VERIFIED pairs only, names only
create or replace function public.profile_verified_relationships(p_profile uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', cp.display_name, 'persona', cp.persona_tier, 'since', r.verified_at) order by r.verified_at), '[]'::jsonb)
    from accounts me
    join farmer_roaster_relationships r on r.status = 'verified' and me.user_id in (r.farmer_account_id, r.roaster_account_id)
    join accounts other on other.user_id = case when me.user_id = r.farmer_account_id then r.roaster_account_id else r.farmer_account_id end
    join profiles cp on cp.id = other.profile_id
   where me.profile_id = p_profile and p_profile is not null
     and (not coalesce(cp.is_demo, false) or public.is_platform_admin())
$$;
revoke all on function public.profile_verified_relationships(uuid) from public, anon, authenticated;
grant execute on function public.profile_verified_relationships(uuid) to anon, authenticated;

/* ---------------------------------------------------------------- direct request (the verified pair skips the open queue) */

create or replace function public.request_custom_lot_direct(p_relationship uuid, p_protocol_version uuid, p_kg numeric, p_roast_target text, p_slot uuid default null)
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
  return public.lot_request_insert(v_uid, r.farmer_account_id, p_protocol_version, p_kg, p_roast_target, p_slot, r.id);
end $$;
revoke all on function public.request_custom_lot_direct(uuid, uuid, numeric, text, uuid) from public, anon;
grant execute on function public.request_custom_lot_direct(uuid, uuid, numeric, text, uuid) to authenticated;

/* ---------------------------------------------------------------- the board gets the badge and puts direct requests first */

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
      'direct', l.direct_request,
      'verifiedRelationship', exists (select 1 from farmer_roaster_relationships r where r.id = l.relationship_id and r.status = 'verified'),
      'createdAt', l.created_at, 'updatedAt', l.updated_at) order by l.direct_request desc, l.created_at desc)
    from custom_lots l
    where l.source = 'roaster_request' and v_uid in (l.farmer_account_id, l.roaster_account_id)
  ), '[]'::jsonb);
end $$;
revoke all on function public.lot_request_board() from public, anon;
grant execute on function public.lot_request_board() to authenticated;


notify pgrst, 'reload schema';
commit;
