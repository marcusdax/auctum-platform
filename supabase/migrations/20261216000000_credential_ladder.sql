-- Flavor Foundry Phase 8: the credential ladder (additive; every table and function it touches keeps its shape).
--
--   * Track G (Fermentation Processing) now issues FERMENT_OPERATOR and Track F (Buyer Literacy) issues BUYER_LITERATE.
--     Both courses already existed with no credential; finishing them now issues one through the existing edu_try_issue path.
--   * Producer levels, shown as a badge and enforced as gated actions on edu_gated_actions:
--       Listed     a farmer account (no gate)
--       Qualified  holds a current FERMENT_OPERATOR                         -> may accept a roaster's lot request
--       Proven     Qualified + 3 clean lots                                 -> may accept a De Novo lot request
--       Partner    Proven + one clean lot whose independent cupping averaged 86+ (the top band of the lot bonus table)
--     Proven and Partner are credentials (LADDER_PROVEN, LADDER_PARTNER) issued, suspended and reinstated by ladder_sync from the
--     track record, so the credential event log shows when and why a level was gained or lost.
--   * A clean lot = a roaster-request lot that reached delivered or feedback with no failed cupping round, no dispute and no refund.
--     The track-record view (farmer_track_record) is the single source of that count; clients read it only through my_ladder()
--     and profile_ladder().
--   * QC prerequisite: a request lot cannot enter qc_cupping until its fermentation QC checks (Fermentation Lab, Phase 2) are on file
--     and the latest check of each kind passed.
-- Constants are mirrored in src/lib/ladder.ts and parity-tested (scripts/ladder.test.ts). No money moves.

begin;

/* ---------------------------------------------------------------- credentials and the courses that issue them */

insert into public.edu_credential_types (credential_type, course_slug, renewal_term_days, is_gating, issuance, practical_assessor) values
  ('FERMENT_OPERATOR', 'track-g-fermentation-processing', 365, true, 'track', null),
  ('BUYER_LITERATE', 'track-f-buyer-literacy', null, false, 'track', null),
  ('LADDER_PROVEN', null, null, true, 'external', null),
  ('LADDER_PARTNER', null, null, true, 'external', null)
on conflict (credential_type) do update set course_slug = excluded.course_slug, renewal_term_days = excluded.renewal_term_days,
  is_gating = excluded.is_gating, issuance = excluded.issuance, practical_assessor = excluded.practical_assessor;

update public.edu_courses set credential_type = 'FERMENT_OPERATOR', is_gating = true, renewal_term_days = 365
 where slug = 'track-g-fermentation-processing';
update public.edu_courses set credential_type = 'BUYER_LITERATE', is_gating = false, renewal_term_days = null
 where slug = 'track-f-buyer-literacy';

insert into public.edu_i18n (locale, key, value, translation_status, variant_of) values
  ('en', 'cred.FERMENT_OPERATOR', 'Fermentation Operator', 'source', null),
  ('en', 'cred.BUYER_LITERATE', 'Buyer Literate', 'source', null),
  ('en', 'cred.LADDER_PROVEN', 'Proven Producer', 'source', null),
  ('en', 'cred.LADDER_PARTNER', 'Partner Producer', 'source', null),
  ('en', 'action.accept_lot_request', 'accepting a roaster''s custom lot request', 'source', null),
  ('en', 'action.accept_de_novo', 'accepting a De Novo lot request', 'source', null),
  ('en', 'action.partner_status', 'holding Partner status', 'source', null)
on conflict (locale, key) do update set value = excluded.value, translation_status = excluded.translation_status, variant_of = excluded.variant_of;

insert into public.edu_gated_actions (action, requires_credential, money_adjacent, label_key, label_en, remedy_module, surface) values
  ('ladder.accept_lot_request', 'FERMENT_OPERATOR', true, 'action.accept_lot_request', 'Accept a roaster''s custom lot request', 'G1', 'Market › Lot requests › Accept'),
  ('ladder.accept_de_novo_request', 'LADDER_PROVEN', true, 'action.accept_de_novo', 'Accept a De Novo lot request', 'G5', 'Market › Lot requests › Accept'),
  ('ladder.partner_status', 'LADDER_PARTNER', false, 'action.partner_status', 'Hold Partner status', 'G5', 'Profile › level badge')
on conflict (action) do update set requires_credential = excluded.requires_credential, money_adjacent = excluded.money_adjacent,
  label_key = excluded.label_key, label_en = excluded.label_en, remedy_module = excluded.remedy_module, surface = excluded.surface;

/* ---------------------------------------------------------------- constants (mirrored in src/lib/ladder.ts; parity-tested) */

create or replace function public.ladder_proven_lots() returns int language sql immutable as $$ select 3 $$;
create or replace function public.ladder_partner_score() returns numeric language sql immutable as $$ select 86::numeric $$;
create or replace function public.ladder_partner_lots() returns int language sql immutable as $$ select 1 $$;
revoke all on function public.ladder_proven_lots(), public.ladder_partner_score(), public.ladder_partner_lots() from public, anon, authenticated;

/* ---------------------------------------------------------------- the track record (one row per farmer who has run a request lot) */

create or replace view public.farmer_track_record as
with lot as (
  select l.id, l.farmer_account_id as farmer_id, l.stage, l.updated_at,
         exists (select 1 from public.lot_cupping_results r where r.custom_lot_id = l.id and not r.approved) as had_fail,
         exists (select 1 from public.lot_funding f where f.custom_lot_id = l.id and f.status in ('disputed', 'refund_requested', 'refunded')) as disputed,
         (select avg(r.score) from public.lot_cupping_results r where r.custom_lot_id = l.id and r.round = l.qc_round) as avg_score
    from public.custom_lots l
   where l.source = 'roaster_request' and l.stage not in ('declined', 'cancelled')
), judged as (
  select lot.*, (lot.stage in ('delivered', 'feedback') and not lot.had_fail and not lot.disputed) as clean from lot
)
select farmer_id,
       count(*)::int as lots_run,
       (count(*) filter (where clean))::int as clean_lots,
       (count(*) filter (where clean and avg_score >= public.ladder_partner_score()))::int as partner_lots,
       (count(*) filter (where had_fail))::int as failed_lots,
       (count(*) filter (where disputed))::int as disputed_lots,
       max(avg_score) filter (where clean) as best_score,
       max(updated_at) filter (where clean) as last_clean_at
  from judged group by farmer_id;
revoke all on table public.farmer_track_record from public, anon, authenticated;

/* ---------------------------------------------------------------- level */

create or replace function public.ladder_cred_ok(p_user uuid, p_type text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from edu_credentials c where c.user_id = p_user and c.credential_type = p_type
                   and public.edu_credential_state(c) not in ('not_held', 'lapsed'))
$$;
revoke all on function public.ladder_cred_ok(uuid, text) from public, anon, authenticated;

-- 'listed' | 'qualified' | 'proven' | 'partner'; null when the account is not a farmer
create or replace function public.ladder_level(p_user uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare v_clean int; v_partner int;
begin
  if (select persona_tier from accounts where user_id = p_user) is distinct from 'farmer' then return null; end if;
  if not public.ladder_cred_ok(p_user, 'FERMENT_OPERATOR') then return 'listed'; end if;
  select coalesce(clean_lots, 0), coalesce(partner_lots, 0) into v_clean, v_partner from farmer_track_record where farmer_id = p_user;
  v_clean := coalesce(v_clean, 0);
  v_partner := coalesce(v_partner, 0);
  if v_clean >= public.ladder_proven_lots() and v_partner >= public.ladder_partner_lots() then return 'partner'; end if;
  if v_clean >= public.ladder_proven_lots() then return 'proven'; end if;
  return 'qualified';
end $$;
revoke all on function public.ladder_level(uuid) from public, anon, authenticated;

-- issue / suspend / reinstate one derived credential and log why
create or replace function public.ladder_set(p_user uuid, p_type text, p_want boolean, p_evidence jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare c edu_credentials;
begin
  select * into c from edu_credentials where user_id = p_user and credential_type = p_type for update;
  if p_want then
    if c.id is null then
      insert into edu_credentials (user_id, credential_type, issued_by_user_id, content_version_set_json) values (p_user, p_type, null, '{}'::jsonb) returning * into c;
      insert into edu_credential_events (credential_id, user_id, event_type, reason, evidence_json) values (c.id, p_user, 'issued', 'track record', p_evidence);
      perform public.edu_emit('education.credential.issued', p_user, jsonb_build_object('credentialType', p_type, 'credentialId', c.id));
    elsif c.revoked_at is not null then
      update edu_credentials set revoked_at = null, updated_at = now() where id = c.id;
      insert into edu_credential_events (credential_id, user_id, event_type, reason, evidence_json) values (c.id, p_user, 'reinstated', 'track record', p_evidence);
    end if;
  elsif c.id is not null and c.revoked_at is null then
    update edu_credentials set revoked_at = now(), updated_at = now() where id = c.id;
    insert into edu_credential_events (credential_id, user_id, event_type, reason, evidence_json) values (c.id, p_user, 'suspended', 'track record no longer meets the level', p_evidence);
  end if;
end $$;
revoke all on function public.ladder_set(uuid, text, boolean, jsonb) from public, anon, authenticated;

create or replace function public.ladder_sync(p_user uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_level text; v_ev jsonb;
begin
  v_level := public.ladder_level(p_user);
  if v_level is null then return null; end if;
  select jsonb_build_object('cleanLots', coalesce(t.clean_lots, 0), 'partnerLots', coalesce(t.partner_lots, 0), 'level', v_level)
    into v_ev from (select 1) x left join farmer_track_record t on t.farmer_id = p_user;
  perform public.ladder_set(p_user, 'LADDER_PROVEN', v_level in ('proven', 'partner'), v_ev);
  perform public.ladder_set(p_user, 'LADDER_PARTNER', v_level = 'partner', v_ev);
  return v_level;
end $$;
revoke all on function public.ladder_sync(uuid) from public, anon, authenticated;

-- may this farmer accept a lot of this tier? (credential gate through edu_gate, so an audited override still works)
create or replace function public.ladder_accept_check(p_user uuid, p_tier text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare g jsonb; v_clean int; v_level text := public.ladder_level(p_user);
begin
  g := public.edu_gate(p_user, 'ladder.accept_lot_request', 'en');
  if (g ->> 'allowed')::boolean is not true then
    return jsonb_build_object('allowed', false, 'level', v_level, 'need', 'qualified', 'reason', g ->> 'sentence');
  end if;
  if p_tier = 'DE NOVO' then
    g := public.edu_gate(p_user, 'ladder.accept_de_novo_request', 'en');
    if (g ->> 'allowed')::boolean is not true then
      select coalesce(clean_lots, 0) into v_clean from farmer_track_record where farmer_id = p_user;
      return jsonb_build_object('allowed', false, 'level', v_level, 'need', 'proven',
        'reason', format('De Novo lots need Proven level: %s clean lots with no failed cupping and no dispute. You have %s.', public.ladder_proven_lots(), coalesce(v_clean, 0)));
    end if;
  end if;
  return jsonb_build_object('allowed', true, 'level', v_level);
end $$;
revoke all on function public.ladder_accept_check(uuid, text) from public, anon, authenticated;

/* ---------------------------------------------------------------- keep the level current when a lot's record changes */

create or replace function public.ladder_lot_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.source = 'roaster_request' and new.stage in ('delivered', 'feedback') and old.stage is distinct from new.stage then
    perform public.ladder_sync(new.farmer_account_id);
  end if;
  return new;
end $$;
revoke all on function public.ladder_lot_trigger() from public, anon, authenticated;
drop trigger if exists ladder_lot_sync on public.custom_lots;
create trigger ladder_lot_sync after update of stage on public.custom_lots for each row execute function public.ladder_lot_trigger();

create or replace function public.ladder_funding_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_farmer uuid;
begin
  if new.status in ('disputed', 'refund_requested', 'refunded') and old.status is distinct from new.status then
    select farmer_account_id into v_farmer from custom_lots where id = new.custom_lot_id;
    if v_farmer is not null then perform public.ladder_sync(v_farmer); end if;
  end if;
  return new;
end $$;
revoke all on function public.ladder_funding_trigger() from public, anon, authenticated;
drop trigger if exists ladder_funding_sync on public.lot_funding;
create trigger ladder_funding_sync after update of status on public.lot_funding for each row execute function public.ladder_funding_trigger();

/* ---------------------------------------------------------------- reads: mine and the public badge */

create or replace function public.my_ladder() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_persona text; v_level text; t farmer_track_record; v_next text;
begin
  if v_uid is null then raise exception 'sign in to see your level' using errcode = '42501'; end if;
  select persona_tier into v_persona from accounts where user_id = v_uid;
  v_level := public.ladder_sync(v_uid);
  select * into t from farmer_track_record where farmer_id = v_uid;
  v_next := case v_level
    when 'listed' then 'Finish Track G, Fermentation Processing, to become Qualified and accept roaster requests.'
    when 'qualified' then format('Run %s clean lots (%s so far) to become Proven and unlock De Novo requests.', public.ladder_proven_lots(), coalesce(t.clean_lots, 0))
    when 'proven' then format('One clean lot that cups %s or higher with an independent cupper makes you a Partner.', public.ladder_partner_score())
    when 'partner' then 'You hold the top level. Keep your cupping gate clean and your Track G credential current.'
    else null end;
  return jsonb_build_object(
    'persona', v_persona, 'level', v_level, 'next', v_next,
    'record', jsonb_build_object('lotsRun', coalesce(t.lots_run, 0), 'cleanLots', coalesce(t.clean_lots, 0), 'partnerLots', coalesce(t.partner_lots, 0),
                                 'failedLots', coalesce(t.failed_lots, 0), 'disputedLots', coalesce(t.disputed_lots, 0), 'bestScore', t.best_score,
                                 'provenNeed', public.ladder_proven_lots(), 'partnerScore', public.ladder_partner_score(), 'partnerNeed', public.ladder_partner_lots()),
    'credentials', jsonb_build_object(
      'fermentOperator', coalesce((select public.edu_credential_state(c) from edu_credentials c where c.user_id = v_uid and c.credential_type = 'FERMENT_OPERATOR'), 'not_held'),
      'buyerLiterate', coalesce((select public.edu_credential_state(c) from edu_credentials c where c.user_id = v_uid and c.credential_type = 'BUYER_LITERATE'), 'not_held')));
end $$;
revoke all on function public.my_ladder() from public, anon;
grant execute on function public.my_ladder() to authenticated;

-- public badge for a profile page: the level and a clean-lot count for a farmer, the Buyer Literate mark for a roaster
create or replace function public.profile_ladder(p_profile uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a accounts;
begin
  select * into a from accounts where profile_id = p_profile and p_profile is not null limit 1;
  if a.user_id is null then return null; end if;
  if a.persona_tier = 'farmer' then
    return jsonb_build_object('persona', 'farmer', 'level', public.ladder_level(a.user_id),
      'cleanLots', coalesce((select clean_lots from farmer_track_record where farmer_id = a.user_id), 0));
  elsif a.persona_tier = 'roaster' then
    return jsonb_build_object('persona', 'roaster', 'buyerLiterate', public.ladder_cred_ok(a.user_id, 'BUYER_LITERATE'));
  end if;
  return null;
end $$;
revoke all on function public.profile_ladder(uuid) from public, anon, authenticated;
grant execute on function public.profile_ladder(uuid) to anon, authenticated;

/* ---------------------------------------------------------------- enforcement: accept needs a level; cupping needs the QC checks */

create or replace function public.accept_custom_lot(p_lot uuid, p_slot uuid, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); l custom_lots; s lab_slots; v_booked numeric; v_ok jsonb;
begin
  select * into l from custom_lots where id = p_lot and source = 'roaster_request' for update;
  if l.id is null or l.farmer_account_id is distinct from v_uid then raise exception 'not your request' using errcode = '42501'; end if;
  if l.stage <> 'requested' then raise exception 'this request is already %', l.stage; end if;
  perform public.ladder_sync(v_uid);
  v_ok := public.ladder_accept_check(v_uid, l.tier);
  if (v_ok ->> 'allowed')::boolean is not true then raise exception '%', v_ok ->> 'reason' using errcode = '42501'; end if;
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

-- fermentation QC on file for this lot: at least one check, and the latest check of each kind passed (hidden checks do not count)
create or replace function public.lot_qc_state(p_lot uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'checks', (select count(*) from fermentation_qc_checks q where q.custom_lot_id = p_lot and q.stage = 'fermentation' and q.hidden_at is null),
    'failing', (select count(*) from fermentation_qc_checks q where q.custom_lot_id = p_lot and q.stage = 'fermentation' and q.hidden_at is null and not q.passed
                  and not exists (select 1 from fermentation_qc_checks q2 where q2.custom_lot_id = q.custom_lot_id and q2.stage = q.stage and q2.check_label = q.check_label
                                    and q2.hidden_at is null and q2.id <> q.id and q2.created_at >= q.created_at and q2.passed)))
$$;
revoke all on function public.lot_qc_state(uuid) from public, anon, authenticated;

create or replace function public.advance_lot_request(p_lot uuid, p_stage text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); l custom_lots; v_state jsonb; v_back boolean; v_qc jsonb;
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
    v_qc := public.lot_qc_state(l.id);
    if (v_qc ->> 'checks')::int = 0 then
      raise exception 'sign at least one fermentation QC check for this lot in the Fermentation Lab before it goes to cupping';
    end if;
    if (v_qc ->> 'failing')::int > 0 then
      raise exception 'a fermentation QC check on this lot failed; re-check it and sign a passing record before cupping';
    end if;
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

/* ---------------------------------------------------------------- the roaster sees who it is asking; the farmer sees what blocks an accept */

create or replace function public.lot_request_farmers() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_demo boolean;
begin
  if v_uid is null then raise exception 'sign in to request a custom lot' using errcode = '42501'; end if;
  v_demo := public.lab_account_is_demo(v_uid);
  return coalesce((
    select jsonb_agg(f order by f ->> 'name') from (
      select jsonb_build_object('id', a.user_id, 'name', public.lot_request_name(a.user_id), 'level', public.ladder_level(a.user_id),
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

/* ---------------------------------------------------------------- backfill: issue what existing progress and admins already earned */

do $$
declare r record;
begin
  -- anyone who had already finished Track F or G before it issued a credential
  for r in select distinct e.user_id, e.course_id from edu_enrollments e join edu_courses c on c.id = e.course_id
            where c.slug in ('track-f-buyer-literacy', 'track-g-fermentation-processing') loop
    perform public.edu_try_issue(r.user_id, r.course_id, null, false);
  end loop;
  -- platform admins are fully certified for walkthroughs and support (same rule as the earlier admin elevation)
  for r in select pa.user_id from platform_admins pa loop
    perform public.edu_issue_or_renew(r.user_id, 'FERMENT_OPERATOR', null, 'platform admin: full certification', jsonb_build_object('admin', true), false);
    perform public.edu_issue_or_renew(r.user_id, 'BUYER_LITERATE', null, 'platform admin: full certification', jsonb_build_object('admin', true), false);
  end loop;
  for r in select user_id from accounts where persona_tier = 'farmer' loop
    perform public.ladder_sync(r.user_id);
  end loop;
end $$;

notify pgrst, 'reload schema';
commit;
