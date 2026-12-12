-- Flavor Foundry Phase 5 — funding a custom lot and releasing the farmer's money in milestones.
--
-- SWITCHED OFF BY DEFAULT and TEST MODE ONLY. Nothing here can take a live payment: every funding row is check-constrained to
-- mode = 'test', the master switch (Vault app_LOT_FUNDING_ENABLED) defaults to 'false', and every RPC refuses while it is off.
-- Going live needs legal + Stripe sign-off and a later migration that adds a live mode; none is prepared here.
--
-- Model: the roaster pays lot price + 5% fee + cupper fee - design-fee credit in ONE Stripe charge held by AUCTUM (platform-held
-- funds). The farmer's lot price sits in an escrow bucket and is released in the Phase 4 milestones (30/20/40/10) to the farmer's
-- payee through the Phase 4 payout rails — which are stubs, so a release only reaches "ready, waiting for the provider".
-- Every cent is recorded in an append-only double-entry ledger. Farmers are never charged and never see the roaster's side.
--
-- This file is applied by hand through the Management API after review; it is NOT applied by merging the PR.

begin;

/* ---------------------------------------------------------------- settings: the switch and the sign-offs (Vault) */

create or replace function public.integration_key_names() returns text[]
language sql immutable as $$
  select array['ANTHROPIC_API_KEY', 'COPARTNER_DAILY_LIMIT', 'FALLBACK_AI_API_KEY', 'FALLBACK_AI_PROVIDER', 'FALLBACK_AI_MODEL',
               'EMAIL_PROVIDER', 'RESEND_API_KEY', 'POSTMARK_SERVER_TOKEN', 'EMAIL_FROM',
               'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'SITE_URL',
               'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_STREAM_TOKEN',
               'STRIPE_PUBLISHABLE_KEY', 'STRIPE_CONNECT_WEBHOOK_SECRET', 'PAYMENTS_ENABLED',
               'PAYMENTS_PROCESSING_FEE_PCT', 'PAYMENTS_PROCESSING_FEE_FLAT_CENTS', 'PAYMENTS_PLATFORM_MARGIN_BPS',
               'MARKETPLACE_TAKE_PCT', 'FOUNDING_TAKE_PCT', 'FOUNDING_WINDOW_OPEN',
               'LOT_FUNDING_ENABLED', 'LOT_FUNDING_LEGAL_SIGNOFF', 'LOT_FUNDING_STRIPE_SIGNOFF']::text[];
$$;

-- A Phase 5 switch: the Vault value, else 'false'. Only these three names exist; there is deliberately no mode setting.
create or replace function public.lot_funding_flag(p_name text) returns boolean
language plpgsql stable security definer set search_path = public, vault as $$
declare v text;
begin
  if p_name not in ('LOT_FUNDING_ENABLED', 'LOT_FUNDING_LEGAL_SIGNOFF', 'LOT_FUNDING_STRIPE_SIGNOFF') then return false; end if;
  select nullif(btrim(d.decrypted_secret), '') into v from vault.decrypted_secrets d where d.name = 'app_' || p_name;
  return coalesce(lower(v) = 'true', false);
end $$;
revoke all on function public.lot_funding_flag(text) from public, anon, authenticated;

create or replace function public.lot_funding_gate() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('enabled', public.lot_funding_flag('LOT_FUNDING_ENABLED'), 'mode', 'test', 'live', false,
                            'legalSignoff', public.lot_funding_flag('LOT_FUNDING_LEGAL_SIGNOFF'),
                            'stripeSignoff', public.lot_funding_flag('LOT_FUNDING_STRIPE_SIGNOFF'))
$$;
revoke all on function public.lot_funding_gate() from public, anon;
grant execute on function public.lot_funding_gate() to authenticated;

create or replace function public.lot_funding_require() returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.lot_funding_flag('LOT_FUNDING_ENABLED') then
    raise exception 'Lot funding is not switched on. It needs legal and Stripe sign-off first.' using errcode = '55000';
  end if;
end $$;
revoke all on function public.lot_funding_require() from public, anon, authenticated;

/* ---------------------------------------------------------------- the rules (mirror of src/lib/lotFunding.ts) */

create or replace function public.lot_funding_fee_bps() returns int language sql immutable as $$ select 500 $$;
create or replace function public.lot_funding_design_fee_cents() returns bigint language sql immutable as $$ select 90000::bigint $$;
create or replace function public.lot_funding_design_window_days() returns int language sql immutable as $$ select 90 $$;
create or replace function public.lot_funding_floor_cents_per_lb() returns bigint language sql immutable as $$ select 300::bigint $$;
create or replace function public.lot_funding_lb_per_kg_micro() returns bigint language sql immutable as $$ select 2204623::bigint $$;
create or replace function public.lot_funding_bank_min_cents() returns bigint language sql immutable as $$ select 1000000::bigint $$;

create or replace function public.lot_funding_div_round(a bigint, b bigint) returns bigint language sql immutable as $$ select (a + b / 2) / b $$;

create or replace function public.lot_funding_floor_cents(p_kg numeric) returns bigint language sql immutable as $$
  select ((public.lot_funding_floor_cents_per_lb() * public.lot_funding_lb_per_kg_micro() * round(p_kg * 10)::bigint) + (10 * 1000000) - 1) / (10 * 1000000)
$$;

-- milestone amounts of a lot price: floor(price * pct / 100) for the first three, the remainder for the last
create or replace function public.lot_funding_milestone_amount(p_lot_price bigint, p_milestone text) returns bigint language sql immutable as $$
  select case p_milestone
    when 'deposit' then (p_lot_price * 30) / 100
    when 'fermentation' then (p_lot_price * 20) / 100
    when 'delivery' then (p_lot_price * 40) / 100
    when 'feedback' then p_lot_price - (p_lot_price * 30) / 100 - (p_lot_price * 20) / 100 - (p_lot_price * 40) / 100
    else 0::bigint end
$$;

-- cup-score bonus ladder, % of lot price (PROPOSAL, needs Marcus's decision)
create or replace function public.lot_funding_bonus_pct(p_score numeric) returns int language sql immutable as $$
  select case when p_score is null then 0 when p_score >= 86 then 5 when p_score >= 80 then 3 when p_score >= 75 then 1 else 0 end
$$;

create or replace function public.lot_funding_quote_calc(p_ppk bigint, p_kg numeric, p_cupper_fee_cents bigint, p_cupper_pct int, p_credit_avail bigint)
returns jsonb language plpgsql immutable as $$
declare v_lot bigint; v_floor bigint; v_fee bigint; v_cp bigint; v_credit bigint; v_total bigint;
begin
  v_lot := public.lot_funding_div_round(p_ppk * round(p_kg * 10)::bigint, 10);
  v_floor := public.lot_funding_floor_cents(p_kg);
  v_fee := public.lot_funding_div_round(v_lot * public.lot_funding_fee_bps(), 10000);
  v_cp := public.lot_funding_div_round(p_cupper_fee_cents * p_cupper_pct, 100);
  v_credit := least(greatest(0, coalesce(p_credit_avail, 0)), public.lot_funding_design_fee_cents(), v_lot);
  v_total := v_lot + v_fee + p_cupper_fee_cents - v_credit;
  return jsonb_build_object('pricePerKgCents', p_ppk, 'kg', p_kg, 'lotPriceCents', v_lot, 'floorCents', v_floor, 'floorOk', v_lot >= v_floor,
    'feeCents', v_fee, 'cupperFeeCents', p_cupper_fee_cents, 'cupperPlatformCents', v_cp, 'cupperNetCents', p_cupper_fee_cents - v_cp,
    'designCreditCents', v_credit, 'totalChargeCents', v_total, 'bankTransferAllowed', v_total >= public.lot_funding_bank_min_cents(),
    'milestones', (select jsonb_agg(jsonb_build_object('milestone', m, 'amountCents', public.lot_funding_milestone_amount(v_lot, m)) order by o)
                   from (values ('deposit', 1), ('fermentation', 2), ('delivery', 3), ('feedback', 4)) t (m, o)));
end $$;
revoke all on function public.lot_funding_quote_calc(bigint, numeric, bigint, int, bigint) from public, anon;
grant execute on function public.lot_funding_quote_calc(bigint, numeric, bigint, int, bigint) to authenticated;

/* ---------------------------------------------------------------- design fee records (test mode) */

create table if not exists public.design_fee_payments (
  id uuid primary key default gen_random_uuid(),
  roaster_account_id uuid not null references auth.users (id) on delete cascade,
  amount_cents bigint not null default 90000 check (amount_cents = 90000),
  mode text not null default 'test' check (mode = 'test'),
  stripe_payment_intent text check (stripe_payment_intent is null or stripe_payment_intent like 'pi\_%' escape '\'),
  paid_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '90 days',
  credited_funding_id uuid,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists design_fee_payments_roaster on public.design_fee_payments (roaster_account_id, paid_at);
alter table public.design_fee_payments enable row level security;
drop policy if exists design_fee_payments_read on public.design_fee_payments;
create policy design_fee_payments_read on public.design_fee_payments for select to authenticated
  using (roaster_account_id = auth.uid() or public.is_platform_admin());
revoke all on table public.design_fee_payments from anon, authenticated;
grant select on table public.design_fee_payments to authenticated;

/* ---------------------------------------------------------------- funding, ledger, releases */

create table if not exists public.lot_funding (
  id uuid primary key default gen_random_uuid(),
  custom_lot_id uuid not null references public.custom_lots (id) on delete restrict,
  roaster_account_id uuid not null references auth.users (id) on delete restrict,
  farmer_account_id uuid not null references auth.users (id) on delete restrict,
  mode text not null default 'test' check (mode = 'test'),                       -- no live mode exists in this phase
  method text not null check (method in ('card', 'bank_transfer')),
  status text not null default 'awaiting_payment' check (status in
    ('awaiting_payment', 'awaiting_transfer', 'funded', 'releasing', 'completed', 'disputed', 'refund_requested', 'refunded', 'cancelled')),
  prior_status text,
  price_per_kg_cents bigint not null check (price_per_kg_cents > 0),
  kg numeric(10, 1) not null check (kg > 0),
  lot_price_cents bigint not null check (lot_price_cents > 0),
  floor_cents bigint not null,
  fee_cents bigint not null check (fee_cents >= 0),
  cupper_fee_cents bigint not null check (cupper_fee_cents >= 0),
  cupper_platform_cents bigint not null check (cupper_platform_cents >= 0),
  design_credit_cents bigint not null default 0 check (design_credit_cents >= 0),
  design_fee_payment_id uuid references public.design_fee_payments (id) on delete set null,
  total_charge_cents bigint not null,
  bonus_status text not null default 'pending' check (bonus_status in ('pending', 'waived', 'due', 'paid')),
  bonus_cents bigint not null default 0 check (bonus_cents >= 0),
  bonus_fee_cents bigint not null default 0 check (bonus_fee_cents >= 0),
  stripe_payment_intent text check (stripe_payment_intent is null or stripe_payment_intent like 'pi\_%' escape '\'),
  stripe_transfer_group text,
  dispute_reason text check (dispute_reason is null or length(dispute_reason) <= 1000),
  refund_reason text check (refund_reason is null or length(refund_reason) <= 1000),
  refunded_cents bigint not null default 0 check (refunded_cents >= 0),
  funded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (lot_price_cents >= floor_cents),                                        -- the floor check is also a constraint
  check (total_charge_cents = lot_price_cents + fee_cents + cupper_fee_cents - design_credit_cents),
  check (design_credit_cents <= lot_price_cents)
);
create unique index if not exists lot_funding_one_active on public.lot_funding (custom_lot_id) where status not in ('cancelled', 'refunded');
create index if not exists lot_funding_roaster on public.lot_funding (roaster_account_id);
create index if not exists lot_funding_farmer on public.lot_funding (farmer_account_id);
alter table public.design_fee_payments drop constraint if exists design_fee_credited_fk;
alter table public.design_fee_payments add constraint design_fee_credited_fk
  foreign key (credited_funding_id) references public.lot_funding (id) on delete set null;

create table if not exists public.lot_escrow_ledger (
  id uuid primary key default gen_random_uuid(),
  funding_id uuid not null references public.lot_funding (id) on delete restrict,
  kind text not null check (kind in ('funding_in', 'design_credit', 'platform_fee', 'cupper_fee', 'cupper_platform_share',
                                      'bonus_in', 'bonus_fee', 'release', 'refund', 'refund_fee', 'refund_design_credit')),
  entry_key text not null,
  debit_bucket text not null check (debit_bucket in ('external_stripe', 'external_refund', 'design_fee_held', 'escrow_farmer', 'release_queue', 'platform_fee', 'cupper_held', 'platform_cupper_share')),
  credit_bucket text not null check (credit_bucket in ('external_stripe', 'external_refund', 'design_fee_held', 'escrow_farmer', 'release_queue', 'platform_fee', 'cupper_held', 'platform_cupper_share')),
  amount_cents bigint not null check (amount_cents > 0),
  milestone text,
  actor_id uuid references auth.users (id) on delete set null,
  note text,
  created_at timestamptz not null default now(),
  check (debit_bucket <> credit_bucket),
  unique (funding_id, kind, entry_key)
);
create index if not exists lot_escrow_ledger_funding on public.lot_escrow_ledger (funding_id, created_at);
drop trigger if exists append_only on public.lot_escrow_ledger;
create trigger append_only before update or delete on public.lot_escrow_ledger for each row execute function public.forbid_change();

create table if not exists public.lot_releases (
  id uuid primary key default gen_random_uuid(),
  funding_id uuid not null references public.lot_funding (id) on delete restrict,
  milestone text not null check (milestone in ('deposit', 'fermentation', 'delivery', 'feedback', 'cup_bonus')),
  amount_cents bigint not null check (amount_cents > 0),
  -- no 'sent' here: the payout rails are stubs. A later phase adds it together with a real provider transfer id.
  status text not null check (status in ('no_payee', 'needs_provider_account', 'manual_review')),
  queued_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (funding_id, milestone)
);

alter table public.lot_funding enable row level security;
alter table public.lot_escrow_ledger enable row level security;
alter table public.lot_releases enable row level security;
drop policy if exists lot_funding_admin_read on public.lot_funding;
create policy lot_funding_admin_read on public.lot_funding for select to authenticated using (public.is_platform_admin());
drop policy if exists lot_escrow_ledger_admin_read on public.lot_escrow_ledger;
create policy lot_escrow_ledger_admin_read on public.lot_escrow_ledger for select to authenticated using (public.is_platform_admin());
drop policy if exists lot_releases_admin_read on public.lot_releases;
create policy lot_releases_admin_read on public.lot_releases for select to authenticated using (public.is_platform_admin());
revoke all on table public.lot_funding, public.lot_escrow_ledger, public.lot_releases from anon, authenticated;
grant select on table public.lot_funding, public.lot_escrow_ledger, public.lot_releases to authenticated;

/* ---------------------------------------------------------------- ledger helpers */

create or replace function public.lot_funding_post(p_funding uuid, p_kind text, p_key text, p_debit text, p_credit text, p_amount bigint, p_milestone text, p_actor uuid, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_amount is null or p_amount <= 0 then return; end if;
  insert into lot_escrow_ledger (funding_id, kind, entry_key, debit_bucket, credit_bucket, amount_cents, milestone, actor_id, note)
    values (p_funding, p_kind, p_key, p_debit, p_credit, p_amount, p_milestone, p_actor, left(p_note, 300))
    on conflict (funding_id, kind, entry_key) do nothing;
end $$;
revoke all on function public.lot_funding_post(uuid, text, text, text, text, bigint, text, uuid, text) from public, anon, authenticated;

create or replace function public.lot_funding_balance(p_funding uuid, p_bucket text) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(case when credit_bucket = p_bucket then amount_cents else 0 end) - sum(case when debit_bucket = p_bucket then amount_cents else 0 end), 0)::bigint
  from lot_escrow_ledger where funding_id = p_funding
$$;
revoke all on function public.lot_funding_balance(uuid, text) from public, anon, authenticated;

/* ---------------------------------------------------------------- quote and start (roaster) */

create or replace function public.lot_funding_credit_available(p_roaster uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce((select amount_cents from design_fee_payments
                   where roaster_account_id = p_roaster and credited_funding_id is null and expires_at > now() order by paid_at limit 1), 0)::bigint
$$;
revoke all on function public.lot_funding_credit_available(uuid) from public, anon, authenticated;

create or replace function public.quote_lot_funding(p_lot uuid, p_price_per_kg_cents bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); l custom_lots;
begin
  perform public.lot_funding_require();
  select * into l from custom_lots where id = p_lot and source = 'roaster_request';
  if l.id is null or (l.roaster_account_id is distinct from v_uid and not public.is_platform_admin()) then raise exception 'not your lot' using errcode = '42501'; end if;
  if p_price_per_kg_cents is null or p_price_per_kg_cents <= 0 or p_price_per_kg_cents > 10000000 then raise exception 'enter a price per kg'; end if;
  return public.lot_funding_quote_calc(p_price_per_kg_cents, l.kg_requested, round(coalesce(l.cupper_fee_usd, 0) * 100)::bigint,
           coalesce(l.cupper_platform_pct, 20), public.lot_funding_credit_available(l.roaster_account_id));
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
    select id into v_credit_row from design_fee_payments where roaster_account_id = v_uid and credited_funding_id is null and expires_at > now() order by paid_at limit 1 for update;
  end if;
  insert into lot_funding (custom_lot_id, roaster_account_id, farmer_account_id, method, status, price_per_kg_cents, kg, lot_price_cents, floor_cents,
                           fee_cents, cupper_fee_cents, cupper_platform_cents, design_credit_cents, design_fee_payment_id, total_charge_cents)
    values (l.id, v_uid, l.farmer_account_id, p_method, case when p_method = 'card' then 'awaiting_payment' else 'awaiting_transfer' end,
            p_price_per_kg_cents, l.kg_requested, (q ->> 'lotPriceCents')::bigint, (q ->> 'floorCents')::bigint, (q ->> 'feeCents')::bigint,
            (q ->> 'cupperFeeCents')::bigint, (q ->> 'cupperPlatformCents')::bigint, (q ->> 'designCreditCents')::bigint, v_credit_row,
            (q ->> 'totalChargeCents')::bigint)
    returning id into v_id;
  if v_credit_row is not null then update design_fee_payments set credited_funding_id = v_id where id = v_credit_row; end if;
  return jsonb_build_object('fundingId', v_id, 'status', case when p_method = 'card' then 'awaiting_payment' else 'awaiting_transfer' end, 'quote', q);
end $$;
revoke all on function public.start_lot_funding(uuid, bigint, text) from public, anon;
grant execute on function public.start_lot_funding(uuid, bigint, text) to authenticated;

create or replace function public.cancel_lot_funding(p_funding uuid) returns void
language plpgsql security definer set search_path = public as $$
declare f lot_funding;
begin
  perform public.lot_funding_require();
  select * into f from lot_funding where id = p_funding for update;
  if f.id is null or f.roaster_account_id is distinct from auth.uid() then raise exception 'not your funding' using errcode = '42501'; end if;
  if f.status not in ('awaiting_payment', 'awaiting_transfer') then raise exception 'only an unpaid funding can be cancelled'; end if;
  update lot_funding set status = 'cancelled', updated_at = now() where id = f.id;
  update design_fee_payments set credited_funding_id = null where credited_funding_id = f.id;
end $$;
revoke all on function public.cancel_lot_funding(uuid) from public, anon;
grant execute on function public.cancel_lot_funding(uuid) to authenticated;

/* ---------------------------------------------------------------- settlement (what the Stripe TEST webhook calls) */

-- The webhook (service role) and the admin test simulator both land here. Idempotent. p_kind: 'initial' | 'bonus'.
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
    perform public.lot_funding_post(f.id, 'funding_in', 'escrow', 'external_stripe', 'escrow_farmer', f.lot_price_cents - f.design_credit_cents, null, p_actor, 'test-mode charge');
    perform public.lot_funding_post(f.id, 'design_credit', 'design', 'design_fee_held', 'escrow_farmer', f.design_credit_cents, null, p_actor, 'design fee credited to the lot');
    perform public.lot_funding_post(f.id, 'platform_fee', 'fee', 'external_stripe', 'platform_fee', f.fee_cents, null, p_actor, '5% roaster-paid fee');
    perform public.lot_funding_post(f.id, 'cupper_fee', 'cupper', 'external_stripe', 'cupper_held', f.cupper_fee_cents - f.cupper_platform_cents, null, p_actor, 'cupper fee, cupper share');
    perform public.lot_funding_post(f.id, 'cupper_platform_share', 'cupper_share', 'external_stripe', 'platform_cupper_share', f.cupper_platform_cents, null, p_actor, 'cupper fee, AUCTUM share');
    update lot_funding set status = 'funded', funded_at = now(), stripe_payment_intent = coalesce(p_payment_intent, stripe_payment_intent),
           stripe_transfer_group = 'lot_' || f.id::text, updated_at = now() where id = f.id;
  elsif p_kind = 'bonus' then
    if f.bonus_status = 'paid' then return; end if;
    if f.bonus_status <> 'due' then raise exception 'no bonus is due'; end if;
    perform public.lot_funding_post(f.id, 'bonus_in', 'bonus', 'external_stripe', 'escrow_farmer', f.bonus_cents, 'cup_bonus', p_actor, 'cup-score bonus top-up');
    perform public.lot_funding_post(f.id, 'bonus_fee', 'bonus_fee', 'external_stripe', 'platform_fee', f.bonus_fee_cents, 'cup_bonus', p_actor, '5% fee on the bonus');
    update lot_funding set bonus_status = 'paid', updated_at = now() where id = f.id;
  else
    raise exception 'unknown settlement kind';
  end if;
  perform public.process_lot_releases(f.custom_lot_id);
end $$;
revoke all on function public.settle_lot_funding(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.settle_lot_funding(uuid, text, text, uuid) to service_role;

-- TEST-MODE simulator for staff: stands in for the Stripe test webhook so the flow can be exercised without a Stripe account.
create or replace function public.admin_test_settle_lot_funding(p_funding uuid, p_kind text default 'initial') returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'staff only' using errcode = '42501'; end if;
  perform public.settle_lot_funding(p_funding, p_kind, 'pi_test_simulated_' || left(replace(p_funding::text, '-', ''), 12), auth.uid());
end $$;
revoke all on function public.admin_test_settle_lot_funding(uuid, text) from public, anon;
grant execute on function public.admin_test_settle_lot_funding(uuid, text) to authenticated;

-- Staff record a design fee as paid (test mode). The real path is a Stripe test payment; this is the audited stand-in.
create or replace function public.admin_record_design_fee(p_roaster uuid, p_note text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  perform public.lot_funding_require();
  if not public.is_platform_admin() then raise exception 'staff only' using errcode = '42501'; end if;
  insert into design_fee_payments (roaster_account_id, note) values (p_roaster, left(p_note, 300)) returning id into v;
  return v;
end $$;
revoke all on function public.admin_record_design_fee(uuid, text) from public, anon;
grant execute on function public.admin_record_design_fee(uuid, text) to authenticated;

/* ---------------------------------------------------------------- milestone release (through the Phase 4 payout plan) */

create or replace function public.process_lot_releases(p_lot uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); l custom_lots; f lot_funding; m record; v_rank int; v_payee payees; v_status text; v_amount bigint;
  v_open int; v_queued int;
begin
  perform public.lot_funding_require();
  select * into l from custom_lots where id = p_lot and source = 'roaster_request';
  if l.id is null then return; end if;
  if v_uid is not null and v_uid not in (l.farmer_account_id, l.roaster_account_id) and not public.is_platform_admin() then raise exception 'not your lot' using errcode = '42501'; end if;
  select * into f from lot_funding where custom_lot_id = l.id and status in ('funded', 'releasing') for update;
  if f.id is null then return; end if;                               -- disputes, refunds and unfunded lots release nothing
  v_rank := public.payout_stage_rank(l.stage);
  select p.* into v_payee from custom_lot_payouts o join payees p on p.id = o.payee_id
    where o.custom_lot_id = l.id and p.status = 'ready' order by o.created_at limit 1;

  -- the cup-score bonus is decided once, at feedback
  if f.bonus_status = 'pending' and l.stage = 'feedback' and l.feedback_score is not null then
    v_amount := public.lot_funding_div_round(f.lot_price_cents * public.lot_funding_bonus_pct(l.feedback_score), 100);
    if v_amount = 0 then
      update lot_funding set bonus_status = 'waived', updated_at = now() where id = f.id;
    else
      update lot_funding set bonus_status = 'due', bonus_cents = v_amount, bonus_fee_cents = public.lot_funding_div_round(v_amount * public.lot_funding_fee_bps(), 10000), updated_at = now() where id = f.id;
    end if;
    select * into f from lot_funding where id = f.id;
  end if;

  for m in select * from public.payout_milestones() where milestone <> 'cup_bonus' order by ord loop
    continue when v_rank < public.payout_stage_rank(m.trigger_stage);
    -- never more than what AUCTUM still holds for the farmer (a partial refund shrinks the last milestones first)
    v_amount := least(public.lot_funding_milestone_amount(f.lot_price_cents, m.milestone), public.lot_funding_balance(f.id, 'escrow_farmer'));
    continue when v_amount <= 0 or exists (select 1 from lot_releases r where r.funding_id = f.id and r.milestone = m.milestone and r.queued_at is not null);
    if v_payee.id is null then v_status := 'no_payee';
    elsif v_payee.rail = 'manual' then v_status := 'manual_review';
    else v_status := 'needs_provider_account'; end if;
    insert into lot_releases (funding_id, milestone, amount_cents, status, queued_at)
      values (f.id, m.milestone, v_amount, v_status, case when v_status = 'no_payee' then null else now() end)
      on conflict (funding_id, milestone) do update set status = excluded.status, amount_cents = excluded.amount_cents,
        queued_at = coalesce(lot_releases.queued_at, excluded.queued_at), updated_at = now()
      where lot_releases.queued_at is null;
    if v_status <> 'no_payee' then
      perform public.lot_funding_post(f.id, 'release', m.milestone, 'escrow_farmer', 'release_queue', v_amount, m.milestone, v_uid, 'queued for the payout rail');
    end if;
  end loop;

  if f.bonus_status = 'paid' and f.bonus_cents > 0 then
    v_status := case when v_payee.id is null then 'no_payee' when v_payee.rail = 'manual' then 'manual_review' else 'needs_provider_account' end;
    insert into lot_releases (funding_id, milestone, amount_cents, status, queued_at)
      values (f.id, 'cup_bonus', f.bonus_cents, v_status, case when v_status = 'no_payee' then null else now() end)
      on conflict (funding_id, milestone) do update set status = excluded.status, amount_cents = excluded.amount_cents, queued_at = coalesce(lot_releases.queued_at, excluded.queued_at), updated_at = now()
      where lot_releases.queued_at is null;
    if v_status <> 'no_payee' then
      perform public.lot_funding_post(f.id, 'release', 'cup_bonus', 'escrow_farmer', 'release_queue', f.bonus_cents, 'cup_bonus', v_uid, 'queued for the payout rail');
    end if;
  end if;

  select count(*) filter (where queued_at is not null), count(*) filter (where queued_at is null) into v_queued, v_open from lot_releases where funding_id = f.id;
  -- completed = the lot reached feedback, the bonus is settled one way or the other, and nothing is left in escrow or waiting for a payee
  select * into f from lot_funding where id = f.id;
  update lot_funding set updated_at = now(), status = case
      when v_rank >= public.payout_stage_rank('feedback') and v_open = 0 and f.bonus_status in ('waived', 'paid')
           and public.lot_funding_balance(f.id, 'escrow_farmer') = 0 then 'completed'
      when v_queued >= 1 then 'releasing' else status end
    where id = f.id;
end $$;
revoke all on function public.process_lot_releases(uuid) from public, anon;
grant execute on function public.process_lot_releases(uuid) to authenticated;

/* ---------------------------------------------------------------- disputes and refunds */

-- Moves unreleased escrow back to the roaster (design-fee part as credit, fee in proportion; the cupper fee stays).
create or replace function public.lot_funding_refund_escrow(p_funding uuid, p_amount bigint, p_actor uuid, p_reason text) returns bigint
language plpgsql security definer set search_path = public as $$
declare f lot_funding; v_esc bigint; v_amt bigint; v_credit_back bigint; v_fee_back bigint; v_key text;
begin
  select * into f from lot_funding where id = p_funding for update;
  v_esc := public.lot_funding_balance(f.id, 'escrow_farmer');
  v_amt := least(greatest(p_amount, 0), v_esc, f.lot_price_cents);
  if v_amt <= 0 then return 0; end if;
  v_key := 'r' || (select count(*) + 1 from lot_escrow_ledger where funding_id = f.id and kind = 'refund');
  v_credit_back := least(f.design_credit_cents, v_amt);
  v_fee_back := public.lot_funding_div_round(f.fee_cents * v_amt, f.lot_price_cents);
  perform public.lot_funding_post(f.id, 'refund', v_key, 'escrow_farmer', 'external_refund', v_amt - v_credit_back, null, p_actor, p_reason);
  perform public.lot_funding_post(f.id, 'refund_design_credit', v_key, 'escrow_farmer', 'design_fee_held', v_credit_back, null, p_actor, 'design credit restored');
  perform public.lot_funding_post(f.id, 'refund_fee', v_key, 'platform_fee', 'external_refund', v_fee_back, null, p_actor, 'fee returned in proportion');
  update lot_funding set refunded_cents = refunded_cents + (v_amt - v_credit_back) + v_fee_back, updated_at = now() where id = f.id;
  return v_amt;
end $$;
revoke all on function public.lot_funding_refund_escrow(uuid, bigint, uuid, text) from public, anon, authenticated;

create or replace function public.open_lot_dispute(p_funding uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare f lot_funding; v_uid uuid := auth.uid();
begin
  perform public.lot_funding_require();
  select * into f from lot_funding where id = p_funding for update;
  if f.id is null or v_uid not in (f.roaster_account_id, f.farmer_account_id) then raise exception 'not your funding' using errcode = '42501'; end if;
  if f.status not in ('funded', 'releasing') then raise exception 'only a funded lot can be disputed'; end if;
  if p_reason is null or length(btrim(p_reason)) < 10 then raise exception 'say what went wrong (at least 10 characters)'; end if;
  update lot_funding set prior_status = status, status = 'disputed', dispute_reason = left(btrim(p_reason), 1000), updated_at = now() where id = f.id;
end $$;
revoke all on function public.open_lot_dispute(uuid, text) from public, anon;
grant execute on function public.open_lot_dispute(uuid, text) to authenticated;

-- outcome: 'resume' (releases continue), 'refund' (all unreleased escrow back), 'partial_refund' (p_refund_cents back, then resume)
create or replace function public.admin_resolve_lot_dispute(p_funding uuid, p_outcome text, p_refund_cents bigint default 0) returns void
language plpgsql security definer set search_path = public as $$
declare f lot_funding; v_left bigint;
begin
  perform public.lot_funding_require();
  if not public.is_platform_admin() then raise exception 'staff only' using errcode = '42501'; end if;
  select * into f from lot_funding where id = p_funding for update;
  if f.id is null or f.status <> 'disputed' then raise exception 'not in dispute'; end if;
  if p_outcome = 'refund' then
    perform public.lot_funding_refund_escrow(f.id, public.lot_funding_balance(f.id, 'escrow_farmer'), auth.uid(), 'dispute resolved: refund');
    update lot_funding set status = 'refunded', updated_at = now() where id = f.id;
    update design_fee_payments set credited_funding_id = null where credited_funding_id = f.id and expires_at > now();
  elsif p_outcome = 'partial_refund' then
    if p_refund_cents is null or p_refund_cents <= 0 then raise exception 'enter the refund amount'; end if;
    perform public.lot_funding_refund_escrow(f.id, p_refund_cents, auth.uid(), 'dispute resolved: partial refund');
    update lot_funding set status = coalesce(prior_status, 'funded'), updated_at = now() where id = f.id;
  elsif p_outcome = 'resume' then
    update lot_funding set status = coalesce(prior_status, 'funded'), updated_at = now() where id = f.id;
  else
    raise exception 'outcome must be resume, partial_refund or refund';
  end if;
  perform public.process_lot_releases(f.custom_lot_id);
end $$;
revoke all on function public.admin_resolve_lot_dispute(uuid, text, bigint) from public, anon;
grant execute on function public.admin_resolve_lot_dispute(uuid, text, bigint) to authenticated;

-- The roaster asks for a refund; only possible while nothing has been released to the farmer.
create or replace function public.request_lot_refund(p_funding uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare f lot_funding;
begin
  perform public.lot_funding_require();
  select * into f from lot_funding where id = p_funding for update;
  if f.id is null or f.roaster_account_id is distinct from auth.uid() then raise exception 'not your funding' using errcode = '42501'; end if;
  if f.status <> 'funded' then raise exception 'a refund can be requested only before any milestone has been released'; end if;
  if exists (select 1 from lot_releases where funding_id = f.id and queued_at is not null) then raise exception 'a milestone has already been released; open a dispute instead'; end if;
  if p_reason is null or length(btrim(p_reason)) < 10 then raise exception 'say why (at least 10 characters)'; end if;
  update lot_funding set prior_status = status, status = 'refund_requested', refund_reason = left(btrim(p_reason), 1000), updated_at = now() where id = f.id;
end $$;
revoke all on function public.request_lot_refund(uuid, text) from public, anon;
grant execute on function public.request_lot_refund(uuid, text) to authenticated;

create or replace function public.admin_decide_lot_refund(p_funding uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare f lot_funding;
begin
  perform public.lot_funding_require();
  if not public.is_platform_admin() then raise exception 'staff only' using errcode = '42501'; end if;
  select * into f from lot_funding where id = p_funding for update;
  if f.id is null or f.status <> 'refund_requested' then raise exception 'no refund is pending'; end if;
  if p_approve then
    perform public.lot_funding_refund_escrow(f.id, public.lot_funding_balance(f.id, 'escrow_farmer'), auth.uid(), 'refund approved');
    update lot_funding set status = 'refunded', updated_at = now() where id = f.id;
    update design_fee_payments set credited_funding_id = null where credited_funding_id = f.id and expires_at > now();
  else
    update lot_funding set status = coalesce(prior_status, 'funded'), updated_at = now() where id = f.id;
  end if;
end $$;
revoke all on function public.admin_decide_lot_refund(uuid, boolean) from public, anon;
grant execute on function public.admin_decide_lot_refund(uuid, boolean) to authenticated;

/* ---------------------------------------------------------------- the view each party gets */

-- roaster: the whole quote and totals. farmer: what they will receive and when, never the roaster's fee, cupper fee or credit.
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
      'designCreditAvailableCents', case when v_roaster or v_admin then public.lot_funding_credit_available(l.roaster_account_id) else null end);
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
      || case when v_roaster or v_admin then jsonb_build_object('pricePerKgCents', f.price_per_kg_cents, 'floorCents', f.floor_cents, 'feeCents', f.fee_cents,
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
