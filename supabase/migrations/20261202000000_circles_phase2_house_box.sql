-- Circles phase 2 · House box
-- A circle owner (shop location or roaster org) builds one house box a month from its own menu, products or
-- recipes, and pays for it (approved decision: the shop pays for its own menu box). Every active member gets a
-- pickup slot with a short code / QR; staff confirm the pickup in store. A member can instead pay for shipping
-- through the existing card rail (new payment kind 'shipment', direct charge on the owner's connected account).
-- Exit test: 90% of pickup boxes collected by the due date (box_ontime_stats).
-- Writes go through security-definer RPCs only. Applied and live on hosted (verified 2026-10-26); tables
-- are empty until a circle owner builds its first box.

begin;

/* ---------------------------------------------------------------- settings */
alter table public.circle_settings
  add column if not exists box_pickup_window_days integer not null default 14 check (box_pickup_window_days between 1 and 60),
  add column if not exists box_ontime_target_pct integer not null default 90 check (box_ontime_target_pct between 1 and 100),
  add column if not exists box_ship_fee_max_cents integer not null default 2500 check (box_ship_fee_max_cents between 0 and 10000);

/* ---------------------------------------------------------------- tables */
create table if not exists public.sample_boxes (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  kind text not null default 'house' check (kind in ('house')),            -- 'featured' arrives in phase 3
  title text not null check (length(btrim(title)) between 3 and 80),
  notes text not null default '' check (length(notes) <= 1000),
  -- [{source: product|menu_item|recipe|custom, ref_id, name, grams}]
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 4),
  pickup_opens_on date not null,
  pickup_due_on date not null,
  ship_fee_cents integer check (ship_fee_cents is null or ship_fee_cents between 100 and 10000), -- null = pickup only
  paid_by text not null default 'owner' check (paid_by = 'owner'),
  status text not null default 'draft' check (status in ('draft', 'published', 'closed')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  closed_at timestamptz,
  unique (circle_id, month, kind),
  check (pickup_due_on >= pickup_opens_on)
);
create index if not exists sample_boxes_circle on public.sample_boxes (circle_id, month desc);

create table if not exists public.sample_shipments (
  id uuid primary key default gen_random_uuid(),
  box_id uuid not null references public.sample_boxes (id) on delete cascade,
  member_user_id uuid not null references auth.users (id) on delete cascade,
  method text not null default 'pickup' check (method in ('pickup', 'ship')),
  status text not null default 'pickup_ready'
    check (status in ('pickup_ready', 'picked_up', 'ship_requested', 'ship_paid', 'shipped', 'delivered', 'missed', 'canceled')),
  pickup_code text not null check (pickup_code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  picked_up_at timestamptz,
  confirmed_by uuid references auth.users (id) on delete set null,
  ship_to jsonb,                                   -- {name,line1,line2,city,region,postal,country}
  ship_fee_cents integer check (ship_fee_cents is null or ship_fee_cents > 0),
  ship_paid_at timestamptz,
  payment_id text,
  carrier text check (carrier is null or length(carrier) <= 40),
  tracking_number text check (tracking_number is null or length(tracking_number) <= 80),
  tracking_url text check (tracking_url is null or tracking_url ~* '^https://'),
  shipped_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (box_id, member_user_id),
  unique (box_id, pickup_code)
);
create index if not exists sample_shipments_member on public.sample_shipments (member_user_id, created_at desc);

alter table public.sample_boxes enable row level security;
alter table public.sample_shipments enable row level security;
revoke insert, update, delete on public.sample_boxes, public.sample_shipments from anon, authenticated;
drop policy if exists sample_boxes_read on public.sample_boxes;
create policy sample_boxes_read on public.sample_boxes for select to authenticated using (
  public.is_circle_owner_staff(circle_id) or public.is_platform_admin()
  or (status <> 'draft' and exists (select 1 from circle_members m where m.circle_id = sample_boxes.circle_id and m.user_id = auth.uid())));
drop policy if exists sample_shipments_read on public.sample_shipments;
create policy sample_shipments_read on public.sample_shipments for select to authenticated using (
  member_user_id = auth.uid() or public.is_platform_admin()
  or exists (select 1 from sample_boxes b where b.id = box_id and public.is_circle_owner_staff(b.circle_id)));

/* ---------------------------------------------------------------- payments rail: new kind 'shipment' */
alter table public.payments add column if not exists shipment_id uuid references public.sample_shipments (id) on delete set null;
alter table public.payments drop constraint if exists payments_kind_check;
alter table public.payments add constraint payments_kind_check check (kind in ('order', 'invoice', 'cycle', 'shipment'));
alter table public.payments drop constraint if exists payments_one_ref;
alter table public.payments add constraint payments_one_ref check (
    (kind = 'order' and order_id is not null and invoice_id is null and cycle_id is null and shipment_id is null)
    or (kind = 'invoice' and invoice_id is not null and order_id is null and cycle_id is null and shipment_id is null)
    or (kind = 'cycle' and cycle_id is not null and order_id is null and invoice_id is null and shipment_id is null)
    or (kind = 'shipment' and shipment_id is not null and order_id is null and invoice_id is null and cycle_id is null));
create index if not exists payments_shipment_idx on public.payments (shipment_id) where shipment_id is not null;

create or replace function public.circle_owner_account(p_circle uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select owner_id from circles where id = p_circle;
$$;
revoke all on function public.circle_owner_account(uuid) from public, anon;

-- payment_quote and settle_payment: phase-1 rail bodies, plus a 'shipment' branch
create or replace function public.payment_quote(p_kind text, p_ref uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_seller uuid; v_amount numeric; v_currency text := 'USD'; v_paid boolean := false; v_reason text;
  v_status text; o orders; i invoices; so sales_orders; c order_cycles; ca connected_accounts; sh sample_shipments; bx sample_boxes; v_ship boolean := false;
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
  elsif p_kind = 'shipment' then
    -- Circles house box: member-paid shipping, charged directly on the circle owner's connected account
    select * into sh from sample_shipments where id = p_ref;
    if sh.id is null then return fail || jsonb_build_object('reason', 'not_found'); end if;
    if sh.member_user_id is distinct from v_uid then return fail || jsonb_build_object('reason', 'not_a_party'); end if;
    if sh.method <> 'ship' or sh.status not in ('ship_requested', 'ship_paid', 'shipped', 'delivered') then return fail || jsonb_build_object('reason', 'not_found'); end if;
    select * into bx from sample_boxes where id = sh.box_id;
    v_seller := public.circle_owner_account(bx.circle_id); v_amount := sh.ship_fee_cents / 100.0;
    v_paid := sh.ship_paid_at is not null; v_ship := true;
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
  if v_ship then
    -- shipping is a pass-through cost: no marketplace take or platform margin (CIRCLES_SHIP_TAKE decision)
    v_take := 0; v_margin := 0;
  end if;
  if exists (select 1 from payments p where p.status = 'processing' and p.payer_account_id = v_uid
               and ((p_kind = 'invoice' and p.invoice_id = p_ref) or (p_kind = 'order' and p.order_id = p_ref) or (p_kind = 'cycle' and p.cycle_id = p_ref) or (p_kind = 'shipment' and p.shipment_id = p_ref))) then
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
  elsif p.kind = 'shipment' then
    update sample_shipments set status = 'ship_paid', ship_paid_at = now(), payment_id = p.id, updated_at = now()
     where id = p.shipment_id and ship_paid_at is null;
    v_ref := p.shipment_id; v_label := 'circle box shipping';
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


/* ---------------------------------------------------------------- helpers */
create or replace function public.box_new_code(p_box uuid) returns text
language plpgsql volatile security definer set search_path = public as $$
declare v text; a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; i int;
begin
  loop
    v := '';
    for i in 1..6 loop v := v || substr(a, 1 + floor(random() * 32)::int, 1); end loop;
    exit when not exists (select 1 from sample_shipments where box_id = p_box and pickup_code = v);
  end loop;
  return v;
end $$;
revoke all on function public.box_new_code(uuid) from public, anon, authenticated;

-- give every active member of the box's circle a pickup slot (idempotent)
create or replace function public.box_fill_slots(p_box uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare b sample_boxes; m record; n int := 0;
begin
  select * into b from sample_boxes where id = p_box;
  if b.id is null or b.status <> 'published' then return 0; end if;
  for m in select user_id from circle_members cm where cm.circle_id = b.circle_id and cm.left_at is null
            and not exists (select 1 from sample_shipments s where s.box_id = b.id and s.member_user_id = cm.user_id) loop
    insert into sample_shipments (box_id, member_user_id, pickup_code) values (b.id, m.user_id, public.box_new_code(b.id))
      on conflict do nothing;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.box_fill_slots(uuid) from public, anon, authenticated;

-- on-time pickup: of pickup slots that are collected or past due, the share collected by the due date
create or replace function public.box_ontime_stats(p_circle uuid default null, p_box uuid default null) returns jsonb
language sql stable security definer set search_path = public as $$
  with s as (
    select sh.*, b.pickup_due_on from sample_shipments sh join sample_boxes b on b.id = sh.box_id
     where b.status <> 'draft' and sh.method = 'pickup' and sh.status <> 'canceled'
       and (p_circle is null or b.circle_id = p_circle) and (p_box is null or b.id = p_box)
       and (sh.picked_up_at is not null or b.pickup_due_on < current_date))
  select jsonb_build_object(
    'eligible', count(*),
    'on_time', count(*) filter (where picked_up_at is not null and picked_up_at::date <= pickup_due_on),
    'late', count(*) filter (where picked_up_at is not null and picked_up_at::date > pickup_due_on),
    'missed', count(*) filter (where picked_up_at is null),
    'pct', case when count(*) = 0 then null
                else round(100.0 * count(*) filter (where picked_up_at is not null and picked_up_at::date <= pickup_due_on) / count(*), 1) end,
    'target_pct', (select box_ontime_target_pct from circle_settings where id))
  from s;
$$;
revoke all on function public.box_ontime_stats(uuid, uuid) from public, anon, authenticated;

/* ---------------------------------------------------------------- owner RPCs */
-- what the owner can put in a box: its own products, menu items and roast recipes
create or replace function public.box_menu_options(p_circle uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_owner uuid := public.circle_owner_account(p_circle); v_profile uuid;
begin
  if not public.is_circle_owner_staff(p_circle) then raise exception 'circle staff only' using errcode = '42501'; end if;
  select profile_id into v_profile from accounts where user_id = v_owner;
  return jsonb_build_object(
    'products', coalesce((select jsonb_agg(jsonb_build_object('source', 'product', 'ref_id', p.id, 'name', p.name) order by p.name)
                 from products p where p.account_id = v_owner and p.kind in ('roasted', 'retail', 'green_lot')), '[]'::jsonb),
    'menu_items', coalesce((select jsonb_agg(jsonb_build_object('source', 'menu_item', 'ref_id', mi.id, 'name', mi.name) order by mi.name)
                 from menu_items mi where v_profile is not null and mi.shop_id = v_profile and coalesce(mi.active, true)), '[]'::jsonb),
    'recipes', coalesce((select jsonb_agg(jsonb_build_object('source', 'recipe', 'ref_id', r.id, 'name', r.name) order by r.name)
                 from recipes r where v_profile is not null and r.owner_id = v_profile), '[]'::jsonb));
end $$;

-- create or edit this circle's house box for a month (draft or published; items are frozen once published)
create or replace function public.box_save(p_circle uuid, p_month date, p_title text, p_items jsonb, p_notes text default '',
                                           p_pickup_opens_on date default null, p_pickup_due_on date default null,
                                           p_ship_fee_cents integer default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_owner uuid := public.circle_owner_account(p_circle);
  v_profile uuid; v_month date := date_trunc('month', p_month)::date; it jsonb; b sample_boxes; v_items jsonb := '[]'::jsonb;
  v_open date; v_due date; st circle_settings;
begin
  if v_owner is null or v_owner is distinct from auth.uid() then raise exception 'circle owner only' using errcode = '42501'; end if;
  if v_month < date_trunc('month', current_date)::date then raise exception 'pick this month or a later one'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 4 then raise exception 'a box holds 1 to 4 coffees'; end if;
  select * into st from circle_settings where id;
  if p_ship_fee_cents is not null and p_ship_fee_cents > st.box_ship_fee_max_cents then
    raise exception 'shipping fee is above the % cent cap', st.box_ship_fee_max_cents;
  end if;
  select profile_id into v_profile from accounts where user_id = v_owner;
  for it in select * from jsonb_array_elements(p_items) loop
    if it->>'source' = 'product' then
      if not exists (select 1 from products where id = (it->>'ref_id')::uuid and account_id = v_owner) then raise exception 'item is not on your menu'; end if;
    elsif it->>'source' = 'menu_item' then
      if not exists (select 1 from menu_items where id = (it->>'ref_id')::uuid and shop_id = v_profile) then raise exception 'item is not on your menu'; end if;
    elsif it->>'source' = 'recipe' then
      if not exists (select 1 from recipes where id = (it->>'ref_id')::uuid and owner_id = v_profile) then raise exception 'recipe is not yours'; end if;
    elsif coalesce(it->>'source', 'custom') <> 'custom' then raise exception 'unknown item source';
    end if;
    if length(btrim(coalesce(it->>'name', ''))) not between 2 and 80 then raise exception 'each coffee needs a name'; end if;
    v_items := v_items || jsonb_build_array(jsonb_build_object('source', coalesce(it->>'source', 'custom'), 'ref_id', it->'ref_id',
                 'name', btrim(it->>'name'), 'grams', least(greatest(coalesce((it->>'grams')::int, 100), 10), 1000)));
  end loop;
  v_open := coalesce(p_pickup_opens_on, greatest(v_month, current_date));
  v_due := coalesce(p_pickup_due_on, v_open + st.box_pickup_window_days);
  select * into b from sample_boxes where circle_id = p_circle and month = v_month and kind = 'house';
  if b.id is not null and b.status <> 'draft' then raise exception 'this box is already published'; end if;
  insert into sample_boxes (circle_id, month, title, notes, items, pickup_opens_on, pickup_due_on, ship_fee_cents, created_by)
  values (p_circle, v_month, btrim(p_title), coalesce(p_notes, ''), v_items, v_open, v_due, p_ship_fee_cents, auth.uid())
  on conflict (circle_id, month, kind) do update set title = excluded.title, notes = excluded.notes, items = excluded.items,
     pickup_opens_on = excluded.pickup_opens_on, pickup_due_on = excluded.pickup_due_on, ship_fee_cents = excluded.ship_fee_cents
  returning * into b;
  return to_jsonb(b);
end $$;

create or replace function public.box_publish(p_box uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b sample_boxes; n int;
begin
  select * into b from sample_boxes where id = p_box;
  if b.id is null or public.circle_owner_account(b.circle_id) is distinct from auth.uid() then raise exception 'circle owner only' using errcode = '42501'; end if;
  if b.status <> 'draft' then raise exception 'already published'; end if;
  update sample_boxes set status = 'published', published_at = now() where id = p_box returning * into b;
  n := public.box_fill_slots(p_box);
  insert into funnel_events (account_id, stage, source, ref) values (auth.uid(), 'retain', 'box_published', b.id::text);
  perform public.notify(s.member_user_id, 'cupping', 'Your circle box is ready',
         b.title || ' — pick it up by ' || to_char(b.pickup_due_on, 'Mon DD') || '. Show your code at the counter.', '/app/circle')
    from sample_shipments s where s.box_id = b.id;
  return to_jsonb(b) || jsonb_build_object('slots', n);
end $$;

-- close the month: unpicked pickup slots become 'missed'
create or replace function public.box_close(p_box uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b sample_boxes;
begin
  select * into b from sample_boxes where id = p_box;
  if b.id is null or public.circle_owner_account(b.circle_id) is distinct from auth.uid() then raise exception 'circle owner only' using errcode = '42501'; end if;
  update sample_shipments set status = 'missed', updated_at = now() where box_id = p_box and status = 'pickup_ready';
  update sample_boxes set status = 'closed', closed_at = now() where id = p_box returning * into b;
  return to_jsonb(b) || jsonb_build_object('stats', public.box_ontime_stats(null, p_box));
end $$;

-- owner / staff board: boxes, every slot, and the on-time metric
create or replace function public.box_owner_board(p_circle uuid) returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare b sample_boxes;
begin
  if not public.is_circle_owner_staff(p_circle) then raise exception 'circle staff only' using errcode = '42501'; end if;
  for b in select * from sample_boxes where circle_id = p_circle and status = 'published' loop perform public.box_fill_slots(b.id); end loop;
  return jsonb_build_object(
    'stats', public.box_ontime_stats(p_circle, null),
    'boxes', coalesce((select jsonb_agg(to_jsonb(x) order by x.month desc) from (
      select bx.*, public.box_ontime_stats(null, bx.id) as stats,
        coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'member', public.sender_name(s.member_user_id), 'method', s.method,
                   'status', s.status, 'picked_up_at', s.picked_up_at, 'ship_to', s.ship_to, 'ship_paid_at', s.ship_paid_at,
                   'carrier', s.carrier, 'tracking_number', s.tracking_number, 'tracking_url', s.tracking_url,
                   'shipped_at', s.shipped_at, 'delivered_at', s.delivered_at) order by s.status, s.created_at)
                  from sample_shipments s where s.box_id = bx.id), '[]'::jsonb) as slots
        from sample_boxes bx where bx.circle_id = p_circle order by bx.month desc limit 12) x), '[]'::jsonb));
end $$;

-- staff confirm an in-store pickup by the member's code (typed, or read off the QR)
create or replace function public.box_confirm_pickup(p_circle uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s sample_shipments; v_code text := regexp_replace(regexp_replace(upper(btrim(coalesce(p_code, ''))), '^AUCTUM-BOX:', ''), '[^A-Z0-9]', '', 'g');
begin
  if not public.is_circle_owner_staff(p_circle) then raise exception 'circle staff only' using errcode = '42501'; end if;
  select sh.* into s from sample_shipments sh join sample_boxes b on b.id = sh.box_id
   where b.circle_id = p_circle and b.status = 'published' and sh.pickup_code = v_code
   order by b.month desc limit 1;
  if s.id is null then raise exception 'no open box with that code'; end if;
  if s.status = 'picked_up' then return jsonb_build_object('ok', false, 'reason', 'already_picked_up', 'member', public.sender_name(s.member_user_id), 'picked_up_at', s.picked_up_at); end if;
  if s.method <> 'pickup' or s.status <> 'pickup_ready' then return jsonb_build_object('ok', false, 'reason', 'shipping', 'member', public.sender_name(s.member_user_id)); end if;
  update sample_shipments set status = 'picked_up', picked_up_at = now(), confirmed_by = auth.uid(), updated_at = now()
   where id = s.id returning * into s;
  insert into funnel_events (account_id, stage, source, ref) values (s.member_user_id, 'retain', 'box_picked_up', s.box_id::text);
  return jsonb_build_object('ok', true, 'member', public.sender_name(s.member_user_id), 'picked_up_at', s.picked_up_at);
end $$;

-- staff add tracking once a paid shipment leaves, and mark it delivered
create or replace function public.box_mark_shipped(p_shipment uuid, p_carrier text, p_tracking text, p_tracking_url text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s sample_shipments; b sample_boxes;
begin
  select * into s from sample_shipments where id = p_shipment;
  select * into b from sample_boxes where id = s.box_id;
  if s.id is null or not public.is_circle_owner_staff(b.circle_id) then raise exception 'circle staff only' using errcode = '42501'; end if;
  if s.status not in ('ship_paid', 'shipped') then raise exception 'shipping is not paid yet'; end if;
  if length(btrim(coalesce(p_tracking, ''))) < 4 then raise exception 'add a tracking number'; end if;
  update sample_shipments set status = 'shipped', carrier = nullif(btrim(p_carrier), ''), tracking_number = btrim(p_tracking),
         tracking_url = nullif(btrim(coalesce(p_tracking_url, '')), ''), shipped_at = coalesce(shipped_at, now()), updated_at = now()
   where id = p_shipment returning * into s;
  insert into funnel_events (account_id, stage, source, ref) values (s.member_user_id, 'retain', 'box_shipped', s.box_id::text);
  perform public.notify(s.member_user_id, 'cupping', 'Your circle box shipped',
    coalesce(s.carrier || ' ', '') || 'tracking ' || s.tracking_number, '/app/circle');
  return to_jsonb(s) - 'ship_to';
end $$;

create or replace function public.box_mark_delivered(p_shipment uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s sample_shipments; b sample_boxes;
begin
  select * into s from sample_shipments where id = p_shipment;
  select * into b from sample_boxes where id = s.box_id;
  if s.id is null or not public.is_circle_owner_staff(b.circle_id) then raise exception 'circle staff only' using errcode = '42501'; end if;
  if s.status <> 'shipped' then raise exception 'not shipped yet'; end if;
  update sample_shipments set status = 'delivered', delivered_at = now(), updated_at = now() where id = p_shipment returning * into s;
  return to_jsonb(s) - 'ship_to';
end $$;

/* ---------------------------------------------------------------- member RPCs */
-- this month's box in my home circle, with my slot (created on first look if I joined after publish)
create or replace function public.box_mine() returns jsonb
language plpgsql security definer set search_path = public as $$
declare m circle_members; b sample_boxes; s sample_shipments;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into m from circle_members where user_id = auth.uid() and left_at is null limit 1;
  if m.id is null then return jsonb_build_object('box', null); end if;
  select * into b from sample_boxes where circle_id = m.circle_id and status in ('published', 'closed')
   order by month desc limit 1;
  if b.id is null then return jsonb_build_object('box', null); end if;
  if b.status = 'published' then perform public.box_fill_slots(b.id); end if;
  select * into s from sample_shipments where box_id = b.id and member_user_id = auth.uid();
  return jsonb_build_object('box', to_jsonb(b) - 'created_by', 'slot', to_jsonb(s) - 'confirmed_by',
    'circle', (select jsonb_build_object('name', c.name, 'slug', c.slug, 'location_label', c.location_label) from circles c where c.id = b.circle_id));
end $$;

-- switch my slot to shipping (I pay the owner's flat fee through the card rail) or back to pickup before paying
create or replace function public.box_request_shipping(p_shipment uuid, p_ship_to jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s sample_shipments; b sample_boxes;
begin
  select * into s from sample_shipments where id = p_shipment;
  if s.id is null or s.member_user_id is distinct from auth.uid() then raise exception 'not your box' using errcode = '42501'; end if;
  select * into b from sample_boxes where id = s.box_id;
  if b.status <> 'published' then raise exception 'this box is closed'; end if;
  if b.ship_fee_cents is null then raise exception 'this circle offers pickup only'; end if;
  if s.status not in ('pickup_ready', 'ship_requested') then raise exception 'this box can no longer be shipped'; end if;
  if p_ship_to is null then
    update sample_shipments set method = 'pickup', status = 'pickup_ready', ship_to = null, ship_fee_cents = null, updated_at = now()
     where id = s.id returning * into s;
  else
    if length(btrim(coalesce(p_ship_to->>'name', ''))) < 2 or length(btrim(coalesce(p_ship_to->>'line1', ''))) < 3
       or length(btrim(coalesce(p_ship_to->>'city', ''))) < 2 or length(btrim(coalesce(p_ship_to->>'postal', ''))) < 3 then
      raise exception 'add a name, street, city and postal code';
    end if;
    update sample_shipments set method = 'ship', status = 'ship_requested', updated_at = now(), ship_fee_cents = b.ship_fee_cents,
           ship_to = jsonb_build_object('name', btrim(p_ship_to->>'name'), 'line1', btrim(p_ship_to->>'line1'),
             'line2', btrim(coalesce(p_ship_to->>'line2', '')), 'city', btrim(p_ship_to->>'city'),
             'region', btrim(coalesce(p_ship_to->>'region', '')), 'postal', btrim(p_ship_to->>'postal'),
             'country', upper(coalesce(nullif(btrim(p_ship_to->>'country'), ''), 'US')))
     where id = s.id returning * into s;
  end if;
  return to_jsonb(s) - 'confirmed_by';
end $$;

/* ---------------------------------------------------------------- admin */
create or replace function public.admin_boxes_overview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return jsonb_build_object(
    'stats', public.box_ontime_stats(null, null),
    'boxes', coalesce((select jsonb_agg(to_jsonb(x)) from (
      select b.id, b.month, b.title, b.status, b.pickup_due_on, b.ship_fee_cents, c.slug as circle_slug, c.name as circle_name,
             (select count(*) from sample_shipments s where s.box_id = b.id) as slots,
             (select count(*) from sample_shipments s where s.box_id = b.id and s.method = 'ship') as shipping,
             public.box_ontime_stats(null, b.id) as stats
        from sample_boxes b join circles c on c.id = b.circle_id
       order by b.month desc, b.created_at desc limit 200) x), '[]'::jsonb));
end $$;

/* ---------------------------------------------------------------- grants */
revoke all on function public.box_menu_options(uuid), public.box_save(uuid, date, text, jsonb, text, date, date, integer),
  public.box_publish(uuid), public.box_close(uuid), public.box_owner_board(uuid), public.box_confirm_pickup(uuid, text),
  public.box_mark_shipped(uuid, text, text, text), public.box_mark_delivered(uuid), public.box_mine(),
  public.box_request_shipping(uuid, jsonb), public.admin_boxes_overview() from public, anon;
grant execute on function public.box_menu_options(uuid), public.box_save(uuid, date, text, jsonb, text, date, date, integer),
  public.box_publish(uuid), public.box_close(uuid), public.box_owner_board(uuid), public.box_confirm_pickup(uuid, text),
  public.box_mark_shipped(uuid, text, text, text), public.box_mark_delivered(uuid), public.box_mine(),
  public.box_request_shipping(uuid, jsonb), public.admin_boxes_overview() to authenticated;

commit;
