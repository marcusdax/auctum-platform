-- Payments rail (docs/payments/SPRINT-PLAN.md, Track B): buyers pay sellers by card for business-suite
-- invoices, legacy wholesale orders and group-buy cycle balances.
--
-- Charge model (AMENDMENT 1): Stripe Connect DIRECT charges on the seller's own Stripe account
-- (Stripe-dashboard accounts via Account Links). The seller is merchant of record: refunds, disputes and
-- Stripe's processing fee hit the seller's balance. Auctum's application fee = marketplace take + platform
-- margin. The processing fee is quoted for disclosure only.
--
-- Creeds: farmers and consumers are never charged and never need a connected account; floor payments are
-- never gated or tied to payment state; all fee math lives here; every money parameter comes from Vault
-- settings (payment_param) — this migration's defaults table is the only place default values appear.

begin;

/* ---------------------------------------------------------------- settings */

-- Settings page keys (stored in Vault as app_<NAME>); adds the payments keys to the existing list.
create or replace function public.integration_key_names() returns text[]
language sql immutable as $$
  select array['ANTHROPIC_API_KEY', 'COPARTNER_DAILY_LIMIT', 'FALLBACK_AI_API_KEY', 'FALLBACK_AI_PROVIDER', 'FALLBACK_AI_MODEL',
               'EMAIL_PROVIDER', 'RESEND_API_KEY', 'POSTMARK_SERVER_TOKEN', 'EMAIL_FROM',
               'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'SITE_URL',
               'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_STREAM_TOKEN',
               'STRIPE_PUBLISHABLE_KEY', 'STRIPE_CONNECT_WEBHOOK_SECRET', 'PAYMENTS_ENABLED',
               'PAYMENTS_PROCESSING_FEE_PCT', 'PAYMENTS_PROCESSING_FEE_FLAT_CENTS', 'PAYMENTS_PLATFORM_MARGIN_BPS',
               'MARKETPLACE_TAKE_PCT', 'FOUNDING_TAKE_PCT', 'FOUNDING_WINDOW_OPEN']::text[];
$$;

-- A payments parameter: the Settings-page (Vault) value, else the default below. Service/definer use only.
create or replace function public.payment_param(p_name text) returns text
language plpgsql stable security definer set search_path = public, vault as $$
declare v text;
begin
  select nullif(btrim(d.decrypted_secret), '') into v from vault.decrypted_secrets d where d.name = 'app_' || p_name;
  if v is not null then return v; end if;
  return case p_name
    when 'PAYMENTS_ENABLED' then 'false'                 -- kill switch: off until the go-live checklist
    when 'PAYMENTS_PROCESSING_FEE_PCT' then '2.9'        -- Stripe's standard card rate, quoted to buyers (seller pays Stripe)
    when 'PAYMENTS_PROCESSING_FEE_FLAT_CENTS' then '30'
    when 'PAYMENTS_PLATFORM_MARGIN_BPS' then '0'         -- founder decision; unset at ship
    when 'MARKETPLACE_TAKE_PCT' then '2.0'
    when 'FOUNDING_TAKE_PCT' then '1.25'
    when 'FOUNDING_WINDOW_OPEN' then 'true'
  end;
end $$;
revoke all on function public.payment_param(text) from public, anon, authenticated;

create or replace function public.payment_num(p_name text) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(public.payment_param(p_name), '')::numeric, 0);
$$;
revoke all on function public.payment_num(text) from public, anon, authenticated;

/* ---------------------------------------------------------------- tables */

create table if not exists public.connected_accounts (
  user_id            uuid primary key references auth.users (id) on delete cascade,
  stripe_account_id  text unique,
  status             text not null default 'pending' check (status in ('pending', 'onboarding', 'active', 'restricted', 'disabled')),
  charges_enabled    boolean not null default false,
  payouts_enabled    boolean not null default false,
  details_submitted  boolean not null default false,
  take_pct           numeric(5,2) not null default 2.00 check (take_pct >= 0 and take_pct <= 20),
  founding_member    boolean not null default false,
  onboarded_at       timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table if not exists public.payments (
  id                    text primary key,            -- pi_…
  uuid_id               uuid not null default gen_random_uuid() unique, -- transparency_log.ref_id
  kind                  text not null check (kind in ('order', 'invoice', 'cycle')),
  order_id              uuid references public.orders (id) on delete set null,
  invoice_id            uuid references public.invoices (id) on delete set null,
  sales_order_id        uuid references public.sales_orders (id) on delete set null,
  cycle_id              uuid references public.order_cycles (id) on delete set null,
  payer_account_id      uuid not null references auth.users (id) on delete restrict,
  seller_account_id     uuid not null references auth.users (id) on delete restrict,
  stripe_account_id     text not null,               -- the seller's connected account (charge lives there)
  amount_cents          integer not null check (amount_cents > 0),
  fee_cents             integer not null check (fee_cents >= 0),   -- Stripe processing (estimate; paid by the seller to Stripe)
  margin_cents          integer not null default 0 check (margin_cents >= 0), -- Auctum platform margin
  take_cents            integer not null check (take_cents >= 0),  -- Auctum marketplace take
  application_fee_cents integer not null check (application_fee_cents >= 0),
  refunded_cents        integer not null default 0 check (refunded_cents >= 0),
  currency              char(3) not null default 'usd' check (currency = 'usd'),
  status                text not null default 'requires_payment'
                        check (status in ('requires_payment', 'processing', 'succeeded', 'failed', 'refunded', 'partially_refunded', 'disputed', 'canceled')),
  failure_message       text,
  idempotency_key       text not null,
  metadata              jsonb not null default '{}',
  created_at            timestamptz not null default now(),
  settled_at            timestamptz,
  unique (payer_account_id, idempotency_key),
  constraint payments_fee_sum check (application_fee_cents = take_cents + margin_cents),
  constraint payments_one_ref check (
    (kind = 'order' and order_id is not null and invoice_id is null and cycle_id is null)
    or (kind = 'invoice' and invoice_id is not null and order_id is null and cycle_id is null)
    or (kind = 'cycle' and cycle_id is not null and order_id is null and invoice_id is null))
);
create index if not exists payments_seller_idx on public.payments (seller_account_id, status);
create index if not exists payments_payer_idx on public.payments (payer_account_id, status);
create index if not exists payments_order_idx on public.payments (order_id) where order_id is not null;
create index if not exists payments_invoice_idx on public.payments (invoice_id) where invoice_id is not null;
create index if not exists payments_cycle_idx on public.payments (cycle_id, payer_account_id) where cycle_id is not null;

create table if not exists public.payment_events (
  id          text primary key,                      -- evt_…
  type        text not null,
  livemode    boolean not null default false,
  received_at timestamptz not null default now()
);

create table if not exists public.fee_ledger (
  id           uuid primary key default gen_random_uuid(),
  payment_id   text not null references public.payments (id) on delete restrict,
  kind         text not null check (kind in ('marketplace_take', 'platform_margin', 'refund_reversal', 'adjustment')),
  amount_cents integer not null,                     -- positive = Auctum earns, negative = reversal
  currency     char(3) not null default 'usd',
  memo         text not null default '',
  created_at   timestamptz not null default now()
);
create index if not exists fee_ledger_payment_idx on public.fee_ledger (payment_id);
drop trigger if exists append_only on public.fee_ledger;
create trigger append_only before update or delete on public.fee_ledger for each row execute function public.forbid_change();

create table if not exists public.payouts (
  id                text primary key,                -- po_…
  stripe_account_id text not null references public.connected_accounts (stripe_account_id) on delete cascade,
  amount_cents      integer not null,
  currency          char(3) not null default 'usd',
  status            text not null check (status in ('pending', 'in_transit', 'paid', 'failed', 'canceled')),
  arrival_date      date,
  failure_message   text,
  created_at        timestamptz not null default now()
);

alter table public.sales_orders add column if not exists payment_id text references public.payments (id) on delete set null;
alter table public.invoices add column if not exists payment_id text references public.payments (id) on delete set null;
alter table public.orders add column if not exists payment_id text references public.payments (id) on delete set null;

/* ---------------------------------------------------------------- RLS (service role writes everything) */

alter table public.connected_accounts enable row level security;
alter table public.payments enable row level security;
alter table public.payment_events enable row level security;   -- zero policies: service only
alter table public.fee_ledger enable row level security;
alter table public.payouts enable row level security;
revoke insert, update, delete on public.connected_accounts, public.payments, public.payment_events, public.fee_ledger, public.payouts from anon, authenticated;

drop policy if exists connected_accounts_own on public.connected_accounts;
create policy connected_accounts_own on public.connected_accounts for select to authenticated using (user_id = auth.uid());
drop policy if exists payments_party on public.payments;
create policy payments_party on public.payments for select to authenticated
  using (payer_account_id = auth.uid() or seller_account_id = auth.uid());
drop policy if exists fee_ledger_party on public.fee_ledger;
create policy fee_ledger_party on public.fee_ledger for select to authenticated
  using (exists (select 1 from payments p where p.id = payment_id and (p.payer_account_id = auth.uid() or p.seller_account_id = auth.uid())));
drop policy if exists payouts_own on public.payouts;
create policy payouts_own on public.payouts for select to authenticated
  using (stripe_account_id = (select c.stripe_account_id from connected_accounts c where c.user_id = auth.uid()));

/* ---------------------------------------------------------------- transparency log: settled payments */

alter table public.transparency_log drop constraint if exists transparency_log_leaf_type_check;
alter table public.transparency_log add constraint transparency_log_leaf_type_check
  check (leaf_type in ('badge', 'benchmark', 'certificate', 'roast_version', 'farm_log', 'payment'));

/* ---------------------------------------------------------------- quote (the only source of amounts) */

-- Who sells a legacy order: the listing's seller, else the awarded RFQ supplier.
create or replace function public.order_seller(o orders) returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select a.user_id from listings l join accounts a on a.profile_id = l.seller_id where l.id = o.listing_id limit 1),
    (select q.supplier_id from rfq_quotes q where q.id = o.quote_id));
$$;
revoke all on function public.order_seller(orders) from public, anon, authenticated;

create or replace function public.payment_quote(p_kind text, p_ref uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_seller uuid; v_amount numeric; v_currency text := 'USD'; v_paid boolean := false; v_reason text;
  v_status text; o orders; i invoices; so sales_orders; c order_cycles; ca connected_accounts;
  v_cents int; v_fee int; v_margin int; v_take int;
  fail jsonb := jsonb_build_object('ok', false, 'kind', p_kind, 'refId', p_ref);
begin
  if v_uid is null then return fail || jsonb_build_object('reason', 'not_a_party'); end if;
  if p_kind = 'invoice' then
    select * into i from invoices where id = p_ref;
    if i.id is null then return fail || jsonb_build_object('reason', 'not_found'); end if;
    select * into so from sales_orders where id = i.order_id;
    if so.buyer_account_id is distinct from v_uid then return fail || jsonb_build_object('reason', 'not_a_party'); end if;
    if i.status = 'void' then return fail || jsonb_build_object('reason', 'not_found'); end if;
    v_seller := i.seller_account_id; v_amount := i.total; v_currency := upper(i.currency); v_paid := i.status = 'paid';
  elsif p_kind = 'order' then
    select * into o from orders where id = p_ref;
    if o.id is null then return fail || jsonb_build_object('reason', 'not_found'); end if;
    if o.account_id is distinct from v_uid and o.buyer_id is distinct from (select profile_id from accounts where user_id = v_uid) then
      return fail || jsonb_build_object('reason', 'not_a_party');
    end if;
    if o.status in ('draft', 'declined') then return fail || jsonb_build_object('reason', 'not_found'); end if;
    -- a group-buy order is paid through the member's cycle balance (to the coordinator), never twice
    if exists (select 1 from group_buy_commits g where g.order_id = o.id) then return fail || jsonb_build_object('reason', 'pay_through_cycle'); end if;
    v_seller := public.order_seller(o); v_amount := coalesce(o.quantity_kg, 0) * coalesce(o.unit_price, 0);
    v_paid := o.status not in ('placed');
  elsif p_kind = 'cycle' then
    select * into c from order_cycles where id = p_ref;
    if c.id is null then return fail || jsonb_build_object('reason', 'not_found'); end if;
    if not exists (select 1 from cycle_ledger where cycle_id = c.id and member_id = v_uid) then return fail || jsonb_build_object('reason', 'not_a_party'); end if;
    v_seller := c.account_id;
    select coalesce(sum(amount_usd), 0) into v_amount from cycle_ledger where cycle_id = c.id and member_id = v_uid;
    v_paid := v_amount <= 0 and exists (select 1 from cycle_ledger where cycle_id = c.id and member_id = v_uid and kind = 'payment');
  else
    return fail || jsonb_build_object('reason', 'not_found');
  end if;

  if v_paid then return fail || jsonb_build_object('reason', 'already_paid', 'alreadyPaid', true); end if;
  if v_amount is null or v_amount <= 0 then return fail || jsonb_build_object('reason', 'zero_amount'); end if;
  if v_currency <> 'USD' then return fail || jsonb_build_object('reason', 'unsupported_currency'); end if;
  if v_seller is null then return fail || jsonb_build_object('reason', 'seller_not_connected'); end if;

  select * into ca from connected_accounts where user_id = v_seller;
  v_cents := round(v_amount * 100);
  v_fee := round(v_cents * public.payment_num('PAYMENTS_PROCESSING_FEE_PCT') / 100) + round(public.payment_num('PAYMENTS_PROCESSING_FEE_FLAT_CENTS'));
  v_margin := round(v_cents * public.payment_num('PAYMENTS_PLATFORM_MARGIN_BPS') / 10000);
  v_take := round(v_cents * coalesce(ca.take_pct, public.payment_num('MARKETPLACE_TAKE_PCT')) / 100);
  if exists (select 1 from payments p where p.status = 'processing' and p.payer_account_id = v_uid
               and ((p_kind = 'invoice' and p.invoice_id = p_ref) or (p_kind = 'order' and p.order_id = p_ref) or (p_kind = 'cycle' and p.cycle_id = p_ref))) then
    v_reason := 'payment_in_progress';
  elsif ca.stripe_account_id is null or not ca.charges_enabled then
    v_reason := 'seller_not_connected';
  elsif public.payment_param('PAYMENTS_ENABLED') <> 'true' then
    v_reason := 'payments_disabled';
  end if;

  return jsonb_build_object(
    'ok', v_reason is null, 'kind', p_kind, 'refId', p_ref,
    'amountCents', v_cents, 'feeCents', v_fee, 'marginCents', v_margin, 'takeCents', v_take,
    'applicationFeeCents', v_take + v_margin, 'takePct', coalesce(ca.take_pct, public.payment_num('MARKETPLACE_TAKE_PCT')),
    'processingPct', public.payment_num('PAYMENTS_PROCESSING_FEE_PCT'), 'processingFlatCents', round(public.payment_num('PAYMENTS_PROCESSING_FEE_FLAT_CENTS')),
    'currency', 'usd', 'sellerAccountId', v_seller, 'sellerName', public.sender_name(v_seller),
    'sellerConnectedAccount', ca.stripe_account_id, 'sellerChargesEnabled', coalesce(ca.charges_enabled, false),
    'alreadyPaid', false, 'payable', v_reason is null, 'reason', v_reason);
end $$;
revoke all on function public.payment_quote(text, uuid) from public, anon;
grant execute on function public.payment_quote(text, uuid) to authenticated;

/* ---------------------------------------------------------------- settle / fail / refund / dispute (service role) */

create or replace function public.settle_payment(p_payment_id text) returns void
language plpgsql security definer set search_path = public as $$
declare p payments; v_prev text; v_hash text; i invoices; so sales_orders; v_ref uuid; v_label text;
begin
  update payments set status = 'succeeded', settled_at = now()
   where id = p_payment_id and status in ('requires_payment', 'processing')
  returning * into p;
  if p.id is null then
    -- transition-guarded: a settled/failed payment is a no-op; an unknown one is an error so Stripe retries
    if not exists (select 1 from payments where id = p_payment_id) then raise exception 'unknown payment %', p_payment_id; end if;
    return;
  end if;

  insert into fee_ledger (payment_id, kind, amount_cents, memo) values
    (p.id, 'marketplace_take', p.take_cents, 'Marketplace take'),
    (p.id, 'platform_margin', p.margin_cents, 'Platform margin');

  perform set_config('app.tenant_write', 'on', true);
  if p.kind = 'order' then
    select coalesce((handoff_log -> -1) ->> 'hash', 'GENESIS') into v_prev from orders where id = p.order_id;
    v_hash := encode(extensions.digest(v_prev || '|paid|' || p.id || '|' || p.amount_cents || '|' || now(), 'sha256'), 'hex');
    update orders set status = 'paid', payment_id = p.id,
           handoff_log = coalesce(handoff_log, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
             'stage', 'paid', 'event', 'PAID', 'at', now(), 'note', 'card payment', 'paymentId', p.id, 'prev', v_prev, 'hash', v_hash))
     where id = p.order_id and status = 'placed';
    v_ref := p.order_id; v_label := 'order';
  elsif p.kind = 'invoice' then
    update invoices set status = 'paid', paid_at = now(), payment_method = 'card', payment_ref = p.id, payment_id = p.id
     where id = p.invoice_id and status <> 'paid' returning * into i;
    update sales_orders set payment_status = 'paid', payment_id = p.id, updated_at = now()
     where id = coalesce(i.order_id, p.sales_order_id) returning * into so;
    if so.id is not null and i.id is not null then
      perform public.order_email(so, 'Payment received — INV-' || lpad(i.invoice_no::text, 4, '0'),
        i.seller_name || ' received your card payment of ' || to_char(p.amount_cents / 100.0, 'FM999999990.00') || ' USD. Thank you.');
      perform public.crm_note(so.seller_account_id, so.customer_id, 'INV-' || lpad(i.invoice_no::text, 4, '0') || ' paid by card (' || p.id || ')');
    end if;
    v_ref := p.invoice_id; v_label := 'invoice';
  else
    insert into cycle_ledger (cycle_id, member_label, member_id, kind, amount_usd, memo, account_id)
    select p.cycle_id, public.sender_name(p.payer_account_id), p.payer_account_id, 'payment', -(p.amount_cents / 100.0), 'Card payment ' || p.id, c.account_id
      from order_cycles c where c.id = p.cycle_id;
    v_ref := p.cycle_id; v_label := 'group-buy balance';
  end if;
  perform set_config('app.tenant_write', 'off', true);

  -- settled truth is a Merkle leaf (no PII: ids and amounts only)
  insert into transparency_log (leaf_type, ref_id, leaf) values ('payment', p.uuid_id, jsonb_build_object(
    'kind', 'payment', 'paymentId', p.id, 'paymentKind', p.kind, 'refId', v_ref, 'amountCents', p.amount_cents,
    'feeCents', p.fee_cents, 'takeCents', p.take_cents, 'currency', p.currency, 'settledAt', p.settled_at));

  perform public.notify(p.seller_account_id, 'invoice', 'Card payment received',
    public.sender_name(p.payer_account_id) || ' paid ' || to_char(p.amount_cents / 100.0, 'FM999999990.00') || ' USD for a ' || v_label || '. Stripe pays it out to your account.', '/app/biz');
  perform public.notify(p.payer_account_id, 'invoice', 'Payment confirmed',
    'Your card payment of ' || to_char(p.amount_cents / 100.0, 'FM999999990.00') || ' USD to ' || public.sender_name(p.seller_account_id) || ' went through.', '/app/biz');
end $$;

create or replace function public.fail_payment(p_payment_id text, p_error text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update payments set status = 'failed', failure_message = left(coalesce(p_error, ''), 500)
   where id = p_payment_id and status in ('requires_payment', 'processing');
end $$;

-- Cumulative refund (Stripe's charge.amount_refunded). Returns the take to hand back on THIS call, so the
-- webhook refunds exactly that much of Auctum's application fee: the ledger and the money stay equal.
-- Policy: the take is reversed in proportion to the refund; the platform margin is kept.
create or replace function public.refund_payment(p_payment_id text, p_amount_refunded_cents int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p payments; v_target int; v_done int; v_delta int; v_status text;
begin
  select * into p from payments where id = p_payment_id for update;
  if p.id is null or p.status not in ('succeeded', 'partially_refunded', 'disputed', 'refunded') then
    return jsonb_build_object('reversalCents', 0, 'status', p.status);
  end if;
  v_status := case when p_amount_refunded_cents >= p.amount_cents then 'refunded' else 'partially_refunded' end;
  v_target := round(p.take_cents * least(greatest(p_amount_refunded_cents, 0), p.amount_cents)::numeric / p.amount_cents);
  select coalesce(-sum(amount_cents), 0) into v_done from fee_ledger where payment_id = p.id and kind = 'refund_reversal';
  v_delta := greatest(v_target - v_done, 0);
  if v_delta > 0 then
    insert into fee_ledger (payment_id, kind, amount_cents, memo) values (p.id, 'refund_reversal', -v_delta, 'Take returned on refund');
  end if;
  update payments set status = case when p.status = 'disputed' and v_status = 'partially_refunded' then 'disputed' else v_status end,
         refunded_cents = greatest(refunded_cents, p_amount_refunded_cents)
   where id = p.id;
  return jsonb_build_object('reversalCents', v_delta, 'status', v_status);
end $$;

-- Disputes: a status flag and notifications; money only moves through Stripe (a lost dispute is
-- followed by the refund path for the take).
create or replace function public.dispute_payment(p_payment_id text, p_outcome text) returns void
language plpgsql security definer set search_path = public as $$
declare p payments;
begin
  select * into p from payments where id = p_payment_id;
  if p.id is null then return; end if;
  if p_outcome = 'open' and p.status in ('succeeded', 'partially_refunded') then
    update payments set status = 'disputed' where id = p.id;
    perform public.notify(p.seller_account_id, 'invoice', 'A card payment is disputed', 'The buyer''s bank opened a dispute on payment ' || p.id || '. Respond in your Stripe dashboard.', '/app/settings');
    perform public.notify(p.payer_account_id, 'invoice', 'Your dispute was opened', 'Your bank opened a dispute on payment ' || p.id || '. The seller will respond through Stripe.', '/app/biz');
  elsif p_outcome = 'won' and p.status = 'disputed' then
    update payments set status = case when refunded_cents > 0 then 'partially_refunded' else 'succeeded' end where id = p.id;
    perform public.notify(p.seller_account_id, 'invoice', 'Dispute closed in your favour', 'The dispute on payment ' || p.id || ' was won.', '/app/settings');
  elsif p_outcome = 'lost' and p.status = 'disputed' then
    perform public.refund_payment(p.id, p.amount_cents);
    perform public.notify(p.seller_account_id, 'invoice', 'Dispute lost', 'The dispute on payment ' || p.id || ' was lost; Auctum''s fee on it was returned.', '/app/settings');
  end if;
end $$;

-- Stripe payout mirror for a connected account; a failed payout tells the seller.
create or replace function public.sync_payout(p_account text, p_id text, p_amount int, p_currency text, p_status text, p_arrival date, p_failure text) returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid;
begin
  select user_id into v_user from connected_accounts where stripe_account_id = p_account;
  if v_user is null then return; end if; -- not an Auctum seller
  insert into payouts (id, stripe_account_id, amount_cents, currency, status, arrival_date, failure_message)
  values (p_id, p_account, p_amount, lower(coalesce(p_currency, 'usd')), p_status, p_arrival, p_failure)
  on conflict (id) do update set status = excluded.status, arrival_date = excluded.arrival_date, failure_message = excluded.failure_message;
  if p_status = 'failed' then
    perform public.notify(v_user, 'invoice', 'A Stripe payout failed', coalesce(p_failure, 'Check your bank details') || ' — fix it in your Stripe dashboard.', '/app/settings');
  end if;
end $$;

revoke all on function public.settle_payment(text), public.fail_payment(text, text), public.refund_payment(text, int), public.dispute_payment(text, text),
  public.sync_payout(text, text, int, text, text, date, text) from public, anon, authenticated;
grant execute on function public.settle_payment(text), public.fail_payment(text, text), public.refund_payment(text, int), public.dispute_payment(text, text),
  public.sync_payout(text, text, int, text, text, date, text), public.payment_param(text), public.payment_num(text) to service_role;

/* ---------------------------------------------------------------- seller onboarding status */

create or replace function public.connect_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'connected', coalesce(c.charges_enabled, false),
    'stripeAccountId', c.stripe_account_id,
    'status', coalesce(c.status, 'pending'),
    'chargesEnabled', coalesce(c.charges_enabled, false),
    'payoutsEnabled', coalesce(c.payouts_enabled, false),
    'detailsSubmitted', coalesce(c.details_submitted, false),
    'takePct', coalesce(c.take_pct, public.payment_num(case when public.payment_param('FOUNDING_WINDOW_OPEN') = 'true' then 'FOUNDING_TAKE_PCT' else 'MARKETPLACE_TAKE_PCT' end)),
    'foundingMember', coalesce(c.founding_member, public.payment_param('FOUNDING_WINDOW_OPEN') = 'true'),
    'paymentsEnabled', public.payment_param('PAYMENTS_ENABLED') = 'true',
    'eligible', (select a.persona_tier in ('roaster', 'shop') from accounts a where a.user_id = auth.uid()))
  from (select 1) one
  left join connected_accounts c on c.user_id = auth.uid();
$$;
revoke all on function public.connect_status() from public, anon;
grant execute on function public.connect_status() to authenticated;

-- Sellers' public "pays by card" flag (for the PAY ONLINE button) without exposing the table.
create or replace function public.seller_accepts_cards(p_seller uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.payment_param('PAYMENTS_ENABLED') = 'true'
     and exists (select 1 from connected_accounts c where c.user_id = p_seller and c.charges_enabled);
$$;
grant execute on function public.seller_accepts_cards(uuid) to anon, authenticated;

/* ---------------------------------------------------------------- farmer payouts (creed: never gated) */

create or replace function public.record_farmer_payout(
  p_farmer uuid, p_kind text, p_amount_usd numeric, p_lb numeric default null, p_cup_score numeric default null, p_memo text default ''
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_floor numeric := coalesce(nullif(current_setting('app.floor_per_lb', true), '')::numeric, 3.00); v_lb numeric := p_lb;
begin
  if auth.uid() is null then raise exception 'sign in to record a payout' using errcode = '42501'; end if;
  if not (exists (select 1 from profiles p where p.id = p_farmer and p.user_id = auth.uid())
          or exists (select 1 from accounts a where a.user_id = auth.uid() and a.profile_id = p_farmer)
          or public.is_platform_admin()) then
    raise exception 'only the farmer (or a platform admin) records their payouts' using errcode = '42501';
  end if;
  if p_kind not in ('floor', 'share', 'tip') then raise exception 'kind must be floor, share or tip'; end if;
  if p_amount_usd is null or p_amount_usd <= 0 then raise exception 'a positive amount is required'; end if;
  if p_kind = 'floor' then v_lb := round(p_amount_usd / v_floor, 2); end if; -- floor lb is derived, never client-supplied
  insert into farmer_payouts (farmer_id, kind, amount_usd, lb, cup_score, memo)
  values (p_farmer, p_kind, round(p_amount_usd, 2), v_lb, p_cup_score, left(coalesce(p_memo, ''), 500))
  returning id into v_id;
  return jsonb_build_object('payoutId', v_id, 'lb', v_lb);
end $$;
revoke all on function public.record_farmer_payout(uuid, text, numeric, numeric, numeric, text) from public, anon;
grant execute on function public.record_farmer_payout(uuid, text, numeric, numeric, numeric, text) to authenticated;

notify pgrst, 'reload schema';
commit;
