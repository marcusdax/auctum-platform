-- FLAVOR FOUNDRY PRICES, LOWERED 2026-10-28 (approved by Marcus): the funding rulebook now matches the upfront quote
-- (lot_request_quote, 20261221000000_lot_request_osp_quote.sql) and src/lib/lotFunding.ts.
--   * the lot price is the roaster-set Farmer OSP, paid to the farm in full (True Price Floor $3.00/lb, $6.62/kg);
--   * the 5% lot fee is replaced by a 1.5% Ledger & Escrow Fee on the OSP, paid by the roaster on top;
--   * a $900 Design & Protocol Fee is charged on every lot; 50% of it ($450) is creditable against a LATER lot's
--     Design & Protocol Fee, never the lot it was paid on. A credit reduces AUCTUM's fee only, never the farm's price.
--     The old "kept if no lot follows within 90 days" rule is gone: a credit no longer expires;
--   * the cupper fee is unchanged ($75, or $300 for a De Novo panel; AUCTUM keeps 20%);
--   * the post-sale Value Share is display only and is never charged.
-- Funding stays switched off (lot_funding_require) and test mode only. No lot_funding rows exist when this is applied.

begin;

/* ---------------------------------------------------------------- constants */

create or replace function public.lot_funding_fee_bps() returns int language sql immutable as $$ select 150 $$;
create or replace function public.lot_funding_design_credit_pct() returns int language sql immutable as $$ select 50 $$;
create or replace function public.lot_funding_design_credit_max_cents() returns bigint language sql immutable as $$
  select public.lot_funding_div_round(public.lot_funding_design_fee_cents() * public.lot_funding_design_credit_pct(), 100)
$$;

/* ---------------------------------------------------------------- tables */

alter table public.lot_funding add column if not exists design_fee_cents bigint not null default 0 check (design_fee_cents >= 0);
alter table public.lot_funding drop constraint if exists lot_funding_check1;
alter table public.lot_funding drop constraint if exists lot_funding_check2;
alter table public.lot_funding drop constraint if exists lot_funding_total_check;
alter table public.lot_funding add constraint lot_funding_total_check
  check (total_charge_cents = lot_price_cents + fee_cents + design_fee_cents + cupper_fee_cents - design_credit_cents);
alter table public.lot_funding drop constraint if exists lot_funding_credit_check;
alter table public.lot_funding add constraint lot_funding_credit_check check (design_credit_cents <= design_fee_cents);

-- a design fee row now records the lot it was paid on, so its credit can only go to a later lot; credits no longer expire
alter table public.design_fee_payments add column if not exists source_custom_lot_id uuid references public.custom_lots (id) on delete set null;
alter table public.design_fee_payments alter column expires_at set default 'infinity'::timestamptz;
create unique index if not exists design_fee_payments_one_per_lot on public.design_fee_payments (source_custom_lot_id) where source_custom_lot_id is not null;

alter table public.lot_escrow_ledger drop constraint if exists lot_escrow_ledger_kind_check;
alter table public.lot_escrow_ledger add constraint lot_escrow_ledger_kind_check check (kind in ('funding_in', 'design_fee', 'design_credit', 'platform_fee',
  'cupper_fee', 'cupper_platform_share', 'bonus_in', 'bonus_fee', 'release', 'refund', 'refund_fee', 'refund_design_credit'));

/* ---------------------------------------------------------------- credit from an earlier lot */

create or replace function public.lot_funding_credit_available(p_roaster uuid, p_lot uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce((select least(public.lot_funding_div_round(amount_cents * public.lot_funding_design_credit_pct(), 100), public.lot_funding_design_credit_max_cents())
                   from design_fee_payments
                   where roaster_account_id = p_roaster and credited_funding_id is null and expires_at > now()
                     and source_custom_lot_id is distinct from p_lot
                   order by paid_at limit 1), 0)::bigint
$$;
revoke all on function public.lot_funding_credit_available(uuid, uuid) from public, anon, authenticated;
create or replace function public.lot_funding_credit_available(p_roaster uuid) returns bigint
language sql stable security definer set search_path = public as $$ select public.lot_funding_credit_available(p_roaster, null::uuid) $$;
revoke all on function public.lot_funding_credit_available(uuid) from public, anon, authenticated;

/* ---------------------------------------------------------------- quote, start, settle, refund, view */

create or replace function public.lot_funding_quote_calc(p_ppk bigint, p_kg numeric, p_cupper_fee_cents bigint, p_cupper_pct int, p_credit_avail bigint)
returns jsonb language plpgsql immutable as $$
declare v_lot bigint; v_floor bigint; v_fee bigint; v_design bigint; v_cp bigint; v_credit bigint; v_total bigint;
begin
  v_lot := public.lot_funding_div_round(p_ppk * round(p_kg * 10)::bigint, 10);
  v_floor := public.lot_funding_floor_cents(p_kg);
  v_fee := public.lot_funding_div_round(v_lot * public.lot_funding_fee_bps(), 10000);
  v_cp := public.lot_funding_div_round(p_cupper_fee_cents * p_cupper_pct, 100);
  v_design := public.lot_funding_design_fee_cents();
  v_credit := least(greatest(0, coalesce(p_credit_avail, 0)), public.lot_funding_design_credit_max_cents());
  v_total := v_lot + v_fee + v_design + p_cupper_fee_cents - v_credit;
  return jsonb_build_object('pricePerKgCents', p_ppk, 'kg', p_kg, 'lotPriceCents', v_lot, 'floorCents', v_floor, 'floorOk', v_lot >= v_floor,
    'feeCents', v_fee, 'designFeeCents', v_design, 'cupperFeeCents', p_cupper_fee_cents, 'cupperPlatformCents', v_cp, 'cupperNetCents', p_cupper_fee_cents - v_cp,
    'designCreditCents', v_credit, 'totalChargeCents', v_total, 'bankTransferAllowed', v_total >= public.lot_funding_bank_min_cents(),
    'milestones', (select jsonb_agg(jsonb_build_object('milestone', m, 'amountCents', public.lot_funding_milestone_amount(v_lot, m)) order by o)
                   from (values ('deposit', 1), ('fermentation', 2), ('delivery', 3), ('feedback', 4)) t (m, o)));
end $$;
revoke all on function public.lot_funding_quote_calc(bigint, numeric, bigint, int, bigint) from public, anon;
grant execute on function public.lot_funding_quote_calc(bigint, numeric, bigint, int, bigint) to authenticated;

create or replace function public.quote_lot_funding(p_lot uuid, p_price_per_kg_cents bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); l custom_lots;
begin
  perform public.lot_funding_require();
  select * into l from custom_lots where id = p_lot and source = 'roaster_request';
  if l.id is null or (l.roaster_account_id is distinct from v_uid and not public.is_platform_admin()) then raise exception 'not your lot' using errcode = '42501'; end if;
  if p_price_per_kg_cents is null or p_price_per_kg_cents <= 0 or p_price_per_kg_cents > 10000000 then raise exception 'enter a price per kg'; end if;
  return public.lot_funding_quote_calc(p_price_per_kg_cents, l.kg_requested, round(coalesce(l.cupper_fee_usd, 0) * 100)::bigint,
           coalesce(l.cupper_platform_pct, 20), public.lot_funding_credit_available(l.roaster_account_id, l.id));
end $$;
revoke all on function public.quote_lot_funding(uuid, bigint) from public, anon;
grant execute on function public.quote_lot_funding(uuid, bigint) to authenticated;

create or replace function public.start_lot_funding(p_lot uuid, p_price_per_kg_cents bigint, p_method text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); l custom_lots; q jsonb; v_credit_row uuid; v_id uuid;
begin
  perform public.lot_funding_require();
  select * into l from custom_lots where id = p_lot and source = 'roaster_request' for update;
  if l.id is null or l.roaster_account_id is distinct from v_uid then raise exception 'not your lot' using errcode = '42501'; end if;
  if p_method not in ('card', 'bank_transfer') then raise exception 'choose card or bank transfer'; end if;
  if public.lot_request_stage_rank(l.stage) is null or l.stage in ('requested', 'declined', 'cancelled') then raise exception 'fund a lot after the farmer accepts it'; end if;
  if exists (select 1 from lot_funding where custom_lot_id = l.id and status not in ('cancelled', 'refunded')) then raise exception 'this lot already has a funding'; end if;
  q := public.quote_lot_funding(l.id, p_price_per_kg_cents);
  if not (q ->> 'floorOk')::boolean then raise exception 'below the True Price Floor: this lot must be at least % cents', q ->> 'floorCents'; end if;
  if p_method = 'bank_transfer' and not (q ->> 'bankTransferAllowed')::boolean then raise exception 'bank transfer is for large lots'; end if;
  if (q ->> 'designCreditCents')::bigint > 0 then
    select id into v_credit_row from design_fee_payments where roaster_account_id = v_uid and credited_funding_id is null and expires_at > now()
      and source_custom_lot_id is distinct from l.id order by paid_at limit 1 for update;
  end if;
  insert into lot_funding (custom_lot_id, roaster_account_id, farmer_account_id, method, status, price_per_kg_cents, kg, lot_price_cents, floor_cents,
                           fee_cents, design_fee_cents, cupper_fee_cents, cupper_platform_cents, design_credit_cents, design_fee_payment_id, total_charge_cents)
    values (l.id, v_uid, l.farmer_account_id, p_method, case when p_method = 'card' then 'awaiting_payment' else 'awaiting_transfer' end,
            p_price_per_kg_cents, l.kg_requested, (q ->> 'lotPriceCents')::bigint, (q ->> 'floorCents')::bigint, (q ->> 'feeCents')::bigint, (q ->> 'designFeeCents')::bigint,
            (q ->> 'cupperFeeCents')::bigint, (q ->> 'cupperPlatformCents')::bigint, (q ->> 'designCreditCents')::bigint, v_credit_row,
            (q ->> 'totalChargeCents')::bigint)
    returning id into v_id;
  if v_credit_row is not null then update design_fee_payments set credited_funding_id = v_id where id = v_credit_row; end if;
  return jsonb_build_object('fundingId', v_id, 'status', case when p_method = 'card' then 'awaiting_payment' else 'awaiting_transfer' end, 'quote', q);
end $$;
revoke all on function public.start_lot_funding(uuid, bigint, text) from public, anon;
grant execute on function public.start_lot_funding(uuid, bigint, text) to authenticated;

create or replace function public.settle_lot_funding(p_funding uuid, p_kind text, p_payment_intent text, p_actor uuid) returns void
language plpgsql security definer set search_path = public as $$
declare f lot_funding;
begin
  perform public.lot_funding_require();
  select * into f from lot_funding where id = p_funding for update;
  if f.id is null then raise exception 'unknown funding'; end if;
  if p_payment_intent is not null and p_payment_intent not like 'pi\_%' escape '\' then raise exception 'not a payment intent id'; end if;
  if p_kind = 'initial' then
    if f.status = 'funded' or f.funded_at is not null then return; end if;
    if f.status not in ('awaiting_payment', 'awaiting_transfer') then raise exception 'funding is %, not awaiting payment', f.status; end if;
    -- the whole Farmer OSP goes to escrow in cash; an earlier lot's credit only pays part of AUCTUM's Design & Protocol Fee
    perform public.lot_funding_post(f.id, 'funding_in', 'escrow', 'external_stripe', 'escrow_farmer', f.lot_price_cents, null, p_actor, 'test-mode charge: Farmer OSP');
    perform public.lot_funding_post(f.id, 'design_fee', 'design_fee', 'external_stripe', 'platform_fee', f.design_fee_cents - f.design_credit_cents, null, p_actor, 'Design & Protocol Fee');
    perform public.lot_funding_post(f.id, 'design_credit', 'design', 'design_fee_held', 'platform_fee', f.design_credit_cents, null, p_actor, 'credit from an earlier lot');
    perform public.lot_funding_post(f.id, 'platform_fee', 'fee', 'external_stripe', 'platform_fee', f.fee_cents, null, p_actor, '1.5% Ledger & Escrow Fee');
    perform public.lot_funding_post(f.id, 'cupper_fee', 'cupper', 'external_stripe', 'cupper_held', f.cupper_fee_cents - f.cupper_platform_cents, null, p_actor, 'cupper fee, cupper share');
    perform public.lot_funding_post(f.id, 'cupper_platform_share', 'cupper_share', 'external_stripe', 'platform_cupper_share', f.cupper_platform_cents, null, p_actor, 'cupper fee, AUCTUM share');
    update lot_funding set status = 'funded', funded_at = now(), stripe_payment_intent = coalesce(p_payment_intent, stripe_payment_intent),
           stripe_transfer_group = 'lot_' || f.id::text, updated_at = now() where id = f.id;
    -- this lot's Design & Protocol Fee becomes a 50% credit for a LATER lot of the same roaster (never this one)
    if f.design_fee_cents > 0 and not exists (select 1 from design_fee_payments where source_custom_lot_id = f.custom_lot_id) then
      insert into design_fee_payments (roaster_account_id, source_custom_lot_id, stripe_payment_intent, note)
        values (f.roaster_account_id, f.custom_lot_id, p_payment_intent, 'Design & Protocol Fee paid on a lot; 50% creditable to a later lot');
    end if;
  elsif p_kind = 'bonus' then
    if f.bonus_status = 'paid' then return; end if;
    if f.bonus_status <> 'due' then raise exception 'no bonus is due'; end if;
    perform public.lot_funding_post(f.id, 'bonus_in', 'bonus', 'external_stripe', 'escrow_farmer', f.bonus_cents, 'cup_bonus', p_actor, 'cup-score bonus top-up');
    perform public.lot_funding_post(f.id, 'bonus_fee', 'bonus_fee', 'external_stripe', 'platform_fee', f.bonus_fee_cents, 'cup_bonus', p_actor, '1.5% Ledger & Escrow Fee on the bonus');
    update lot_funding set bonus_status = 'paid', updated_at = now() where id = f.id;
  else
    raise exception 'unknown settlement kind';
  end if;
  perform public.process_lot_releases(f.custom_lot_id);
end $$;
revoke all on function public.settle_lot_funding(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.settle_lot_funding(uuid, text, text, uuid) to service_role;

create or replace function public.lot_funding_refund_escrow(p_funding uuid, p_amount bigint, p_actor uuid, p_reason text) returns bigint
language plpgsql security definer set search_path = public as $$
declare f lot_funding; v_esc bigint; v_amt bigint; v_fee_back bigint; v_key text;
begin
  select * into f from lot_funding where id = p_funding for update;
  v_esc := public.lot_funding_balance(f.id, 'escrow_farmer');
  v_amt := least(greatest(p_amount, 0), v_esc, f.lot_price_cents);
  if v_amt <= 0 then return 0; end if;
  v_key := 'r' || (select count(*) + 1 from lot_escrow_ledger where funding_id = f.id and kind = 'refund');
  v_fee_back := public.lot_funding_div_round(f.fee_cents * v_amt, f.lot_price_cents);
  perform public.lot_funding_post(f.id, 'refund', v_key, 'escrow_farmer', 'external_refund', v_amt, null, p_actor, p_reason);
  perform public.lot_funding_post(f.id, 'refund_fee', v_key, 'platform_fee', 'external_refund', v_fee_back, null, p_actor, 'fee returned in proportion');
  update lot_funding set refunded_cents = refunded_cents + v_amt + v_fee_back, updated_at = now() where id = f.id;
  return v_amt;
end $$;
revoke all on function public.lot_funding_refund_escrow(uuid, bigint, uuid, text) from public, anon, authenticated;

create or replace function public.lot_funding_view(p_lot uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); l custom_lots; f lot_funding; v_admin boolean := public.is_platform_admin(); v_farmer boolean; v_roaster boolean; v_gate jsonb := public.lot_funding_gate();
begin
  select * into l from custom_lots where id = p_lot and source = 'roaster_request';
  if l.id is null or (v_uid not in (l.farmer_account_id, l.roaster_account_id) and not v_admin) then raise exception 'not your lot' using errcode = '42501'; end if;
  v_farmer := l.farmer_account_id = v_uid; v_roaster := l.roaster_account_id = v_uid;
  if not (v_gate ->> 'enabled')::boolean then return jsonb_build_object('gate', v_gate, 'funding', null); end if;
  select * into f from lot_funding where custom_lot_id = l.id and status not in ('cancelled') order by created_at desc limit 1;
  if f.id is null then
    return jsonb_build_object('gate', v_gate, 'funding', null,
      'designCreditAvailableCents', case when v_roaster or v_admin then public.lot_funding_credit_available(l.roaster_account_id, l.id) else null end);
  end if;
  return jsonb_build_object('gate', v_gate,
    'funding', jsonb_build_object('id', f.id, 'status', f.status, 'method', f.method, 'mode', f.mode, 'kg', f.kg, 'lotPriceCents', f.lot_price_cents,
      'bonusStatus', f.bonus_status, 'bonusCents', f.bonus_cents, 'fundedAt', f.funded_at, 'disputeReason', f.dispute_reason,
      'heldCents', public.lot_funding_balance(f.id, 'escrow_farmer'), 'queuedCents', public.lot_funding_balance(f.id, 'release_queue'),
      'milestones', (select jsonb_agg(jsonb_build_object('milestone', t.milestone, 'pct', t.pct, 'triggerStage', t.trigger_stage,
                        'amountCents', coalesce(r.amount_cents, case when t.milestone = 'cup_bonus' then f.bonus_cents else public.lot_funding_milestone_amount(f.lot_price_cents, t.milestone) end),
                        'status', coalesce(r.status, 'held'), 'released', r.queued_at is not null) order by t.ord)
                     from public.payout_milestones() t left join lot_releases r on r.funding_id = f.id and r.milestone = t.milestone
                     where t.milestone <> 'cup_bonus' or f.bonus_cents > 0))
      || case when v_roaster or v_admin then jsonb_build_object('pricePerKgCents', f.price_per_kg_cents, 'floorCents', f.floor_cents, 'feeCents', f.fee_cents, 'designFeeCents', f.design_fee_cents,
            'cupperFeeCents', f.cupper_fee_cents, 'cupperPlatformCents', f.cupper_platform_cents, 'designCreditCents', f.design_credit_cents,
            'totalChargeCents', f.total_charge_cents, 'bonusFeeCents', f.bonus_fee_cents, 'refundedCents', f.refunded_cents, 'refundReason', f.refund_reason) else '{}'::jsonb end
      || case when v_admin then jsonb_build_object('stripePaymentIntent', f.stripe_payment_intent, 'ledger',
            coalesce((select jsonb_agg(jsonb_build_object('kind', e.kind, 'key', e.entry_key, 'debit', e.debit_bucket, 'credit', e.credit_bucket, 'amountCents', e.amount_cents, 'at', e.created_at) order by e.created_at, e.kind)
                      from lot_escrow_ledger e where e.funding_id = f.id), '[]'::jsonb)) else '{}'::jsonb end,
    'viewer', case when v_admin then 'admin' when v_roaster then 'roaster' else 'farmer' end);
end $$;
revoke all on function public.lot_funding_view(uuid) from public, anon;
grant execute on function public.lot_funding_view(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
