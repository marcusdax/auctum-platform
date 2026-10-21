-- POS: tickets, tenders, receipts, voids/refunds, shifts with Z-report, offline-safe charges
-- (opensourcepos / Odoo POS patterns; OSS embedding status, priority 7).
--
--   pos_charge()   one ticket per charge, idempotent on a client-generated key (an offline
--                  charge synced three times is one sale); prices come from menu_items when the
--                  item is on the menu; cash tender computes change; retail lines move stock;
--                  a customer phone converts a pending referral and counts a visit.
--   pos_void()     same shift only: the whole ticket is reversed (negative lines, stock back).
--   pos_refund()   any quantity of any line, once; reversed the same way.
--   pos_close_shift()  counted cash vs expected → variance; the Z-report is stored and immutable.

begin;

alter table public.menu_items add column if not exists barcode text;

alter table public.pos_sales drop constraint if exists pos_sales_qty_check;
alter table public.pos_sales
  add column if not exists kind text not null default 'sale' check (kind in ('sale', 'refund')),
  add column if not exists ticket_id uuid;
alter table public.pos_sales add constraint pos_sales_qty_check check ((kind = 'sale' and qty > 0) or (kind = 'refund' and qty < 0));

create table if not exists public.pos_shifts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references auth.users (id) on delete cascade,
  opened_at timestamptz not null default now(),
  opening_float numeric(10, 2) not null default 0 check (opening_float >= 0),
  closed_at timestamptz,
  counted_cash numeric(10, 2),
  expected_cash numeric(10, 2),
  variance numeric(10, 2),
  z_report jsonb
);
create unique index if not exists pos_one_open_shift on public.pos_shifts (account_id) where closed_at is null;

create table if not exists public.pos_tickets (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references auth.users (id) on delete cascade,
  shift_id uuid references public.pos_shifts (id),
  receipt_no int not null,
  client_key text not null,
  lines jsonb not null,
  subtotal numeric(10, 2) not null,
  tax numeric(10, 2) not null,
  total numeric(10, 2) not null,
  tax_rate numeric(6, 4) not null,
  tender text not null check (tender in ('cash', 'card', 'other')),
  cash_tendered numeric(10, 2),
  change_due numeric(10, 2),
  customer_phone text,
  status text not null default 'paid' check (status in ('paid', 'void', 'refunded', 'partially_refunded')),
  void_reason text,
  refunded jsonb not null default '[]'::jsonb,
  hash text not null,
  created_at timestamptz not null default now(),
  unique (account_id, client_key),
  unique (account_id, receipt_no)
);

do $$
declare t text;
begin
  foreach t in array array['pos_shifts', 'pos_tickets'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select on table public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_own', t);
    execute format('create policy %I on public.%I for select to authenticated using (account_id = auth.uid())', t || '_own', t);
  end loop;
end $$;

create or replace function public.pos_open_shift_id(p_float numeric default 0) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  select id into v from pos_shifts where account_id = auth.uid() and closed_at is null;
  if v is null then
    insert into pos_shifts (account_id, opening_float) values (auth.uid(), greatest(coalesce(p_float, 0), 0)) returning id into v;
  end if;
  return v;
end $$;

create or replace function public.pos_open_shift(p_float numeric) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.tenant_can('tool:pos-integration') then raise exception 'Shop Pro plan required' using errcode = '42501'; end if;
  return jsonb_build_object('shiftId', public.pos_open_shift_id(p_float));
end $$;

/* ---------------------------------------------------------------- charge */

create or replace function public.pos_charge(p_key text, p_lines jsonb, p_tender text, p_cash numeric, p_phone text, p_tax_rate numeric default 0.0875)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t pos_tickets; l jsonb; mi menu_items; v_lines jsonb := '[]'::jsonb; v_sub numeric := 0; v_qty int; v_price numeric;
        v_shift uuid; v_no int; v_total numeric; v_tax numeric; v_change numeric; v_id uuid; v_now timestamptz := now();
begin
  if not public.tenant_can('tool:pos-integration') then raise exception 'Shop Pro plan required' using errcode = '42501'; end if;
  if p_key is null or length(p_key) < 8 then raise exception 'client key required'; end if;
  select * into t from pos_tickets where account_id = auth.uid() and client_key = p_key;
  if t.id is not null then return to_jsonb(t) || jsonb_build_object('duplicate', true); end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'ticket is empty'; end if;
  if p_tender not in ('cash', 'card', 'other') then raise exception 'unknown tender'; end if;
  if p_tax_rate < 0 or p_tax_rate > 0.5 then raise exception 'tax rate out of range'; end if;

  for l in select * from jsonb_array_elements(p_lines) loop
    v_qty := (l ->> 'qty')::int;
    if v_qty is null or v_qty < 1 or v_qty > 999 then raise exception 'bad quantity'; end if;
    mi := null;
    begin
      select * into mi from menu_items where id = (l ->> 'menu_item_id')::uuid;
    exception when invalid_text_representation then mi := null;
    end;
    -- the menu's price wins over the client's; off-menu items keep the price keyed at the till
    v_price := coalesce(mi.price, (l ->> 'price')::numeric);
    if v_price is null or v_price < 0 then raise exception 'bad price'; end if;
    v_lines := v_lines || jsonb_build_object('menu_item_id', coalesce(mi.id::text, l ->> 'menu_item_id'), 'sku', coalesce(mi.sku, l ->> 'sku'),
                                             'name', coalesce(mi.name, l ->> 'name'), 'category', coalesce(mi.category, l ->> 'category'),
                                             'qty', v_qty, 'price', v_price);
    v_sub := v_sub + v_qty * v_price;
  end loop;
  v_tax := round(v_sub * p_tax_rate, 2);
  v_total := round(v_sub, 2) + v_tax;
  if p_tender = 'cash' then
    if p_cash is null or p_cash < v_total then raise exception 'cash tendered (%) is less than the total (%)', coalesce(p_cash, 0), v_total; end if;
    v_change := round(p_cash - v_total, 2);
  end if;

  v_shift := public.pos_open_shift_id(0);
  select coalesce(max(receipt_no), 0) + 1 into v_no from pos_tickets where account_id = auth.uid();
  insert into pos_tickets (account_id, shift_id, receipt_no, client_key, lines, subtotal, tax, total, tax_rate, tender, cash_tendered, change_due, customer_phone, hash, created_at)
  values (auth.uid(), v_shift, v_no, p_key, v_lines, round(v_sub, 2), v_tax, v_total, p_tax_rate, p_tender, case when p_tender = 'cash' then p_cash end, v_change,
          nullif(btrim(coalesce(p_phone, '')), ''),
          encode(extensions.digest(auth.uid() || '|' || v_no || '|' || v_lines::text || '|' || v_total, 'sha256'), 'hex'), v_now)
  returning id into v_id;

  -- one sales line per item (menu engineering) and a stock move per retail line (inventory)
  for l in select * from jsonb_array_elements(v_lines) loop
    insert into pos_sales (shop_id, menu_item_id, qty, unit_price, sold_at, ticket, ticket_id, kind)
    values (coalesce((select m.shop_id from menu_items m where m.id::text = l ->> 'menu_item_id'), gen_random_uuid()), case when (l ->> 'menu_item_id') ~ '^[0-9a-f-]{36}$' then (l ->> 'menu_item_id')::uuid else gen_random_uuid() end,
            (l ->> 'qty')::int, (l ->> 'price')::numeric, v_now, 'R' || v_no, v_id, 'sale');
    if l ->> 'category' = 'retail' then
      insert into inventory_moves (shop_id, sku, label, kind, qty, unit, note, created_at)
      values (gen_random_uuid(), coalesce(l ->> 'sku', '?'), l ->> 'name', 'sale', -(l ->> 'qty')::numeric, 'ea', 'POS receipt R' || v_no, v_now);
    end if;
  end loop;

  -- a known customer: convert a pending referral; their purchase is a visit
  if nullif(btrim(coalesce(p_phone, '')), '') is not null then
    perform public.referral_convert(auth.uid(), p_phone, 'pos');
    update subscribers
       set attribs = attribs || jsonb_build_object('visits', public.attr_num(attribs, 'visits') + 1, 'last_visit', to_char(now(), 'YYYY-MM-DD'),
                                                   'spend', public.attr_num(attribs, 'spend') + v_total)
     where account_id = auth.uid() and public.phone_digits(attribs ->> 'phone') = public.phone_digits(p_phone) and public.phone_digits(attribs ->> 'phone') <> '';
  end if;

  select * into t from pos_tickets where id = v_id;
  return to_jsonb(t) || jsonb_build_object('duplicate', false);
end $$;

/* ---------------------------------------------------------------- reverse (void / refund) */

create or replace function public.pos_reverse_lines(t pos_tickets, p_lines jsonb, p_note text) returns numeric
language plpgsql security definer set search_path = public as $$
declare l jsonb; v_sub numeric := 0;
begin
  for l in select * from jsonb_array_elements(p_lines) loop
    insert into pos_sales (shop_id, menu_item_id, qty, unit_price, sold_at, ticket, ticket_id, kind)
    values (gen_random_uuid(), case when (l ->> 'menu_item_id') ~ '^[0-9a-f-]{36}$' then (l ->> 'menu_item_id')::uuid else gen_random_uuid() end,
            -(l ->> 'qty')::int, (l ->> 'price')::numeric, now(), p_note, t.id, 'refund');
    if l ->> 'category' = 'retail' then
      insert into inventory_moves (shop_id, sku, label, kind, qty, unit, note, created_at)
      values (gen_random_uuid(), coalesce(l ->> 'sku', '?'), l ->> 'name', 'adjust', (l ->> 'qty')::numeric, 'ea', p_note || ' — back to stock', now());
    end if;
    v_sub := v_sub + (l ->> 'qty')::int * (l ->> 'price')::numeric;
  end loop;
  return v_sub;
end $$;

create or replace function public.pos_void(p_ticket uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t pos_tickets; s pos_shifts;
begin
  select * into t from pos_tickets where id = p_ticket for update;
  if t.id is null or t.account_id is distinct from auth.uid() or not public.tenant_can('tool:pos-integration') then raise exception 'not your ticket' using errcode = '42501'; end if;
  if t.status <> 'paid' then raise exception 'ticket is already %', t.status; end if;
  select * into s from pos_shifts where id = t.shift_id;
  if s.closed_at is not null then raise exception 'the shift is closed — refund it instead'; end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'state the reason'; end if;
  perform public.pos_reverse_lines(t, t.lines, 'VOID R' || t.receipt_no);
  update pos_tickets set status = 'void', void_reason = btrim(p_reason) where id = t.id;
  return jsonb_build_object('status', 'void', 'receiptNo', t.receipt_no, 'total', t.total);
end $$;

-- p_lines: [{menu_item_id, qty}] — quantities to give back, never more than were sold and not yet refunded
create or replace function public.pos_refund(p_ticket uuid, p_lines jsonb, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t pos_tickets; r jsonb; sold jsonb; v_left int; v_back jsonb := '[]'::jsonb; v_sub numeric; v_amount numeric; v_all boolean := true;
begin
  select * into t from pos_tickets where id = p_ticket for update;
  if t.id is null or t.account_id is distinct from auth.uid() or not public.tenant_can('tool:pos-integration') then raise exception 'not your ticket' using errcode = '42501'; end if;
  if t.status in ('void', 'refunded') then raise exception 'ticket is already %', t.status; end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'state the reason'; end if;
  for r in select * from jsonb_array_elements(p_lines) loop
    select x into sold from jsonb_array_elements(t.lines) x where x ->> 'menu_item_id' = r ->> 'menu_item_id';
    if sold is null then raise exception 'item not on this ticket'; end if;
    v_left := (sold ->> 'qty')::int - coalesce((select sum((y ->> 'qty')::int) from jsonb_array_elements(t.refunded) y where y ->> 'menu_item_id' = r ->> 'menu_item_id'), 0);
    if (r ->> 'qty')::int < 1 or (r ->> 'qty')::int > v_left then raise exception 'only % of % left to refund', v_left, sold ->> 'name'; end if;
    v_back := v_back || (sold || jsonb_build_object('qty', (r ->> 'qty')::int));
  end loop;
  v_sub := public.pos_reverse_lines(t, v_back, 'REFUND R' || t.receipt_no);
  v_amount := round(v_sub * (1 + t.tax_rate), 2);
  t.refunded := t.refunded || v_back;
  for r in select * from jsonb_array_elements(t.lines) loop
    if (r ->> 'qty')::int > coalesce((select sum((y ->> 'qty')::int) from jsonb_array_elements(t.refunded) y where y ->> 'menu_item_id' = r ->> 'menu_item_id'), 0) then v_all := false; end if;
  end loop;
  update pos_tickets set refunded = t.refunded, status = case when v_all then 'refunded' else 'partially_refunded' end, void_reason = btrim(p_reason) where id = t.id;
  return jsonb_build_object('status', case when v_all then 'refunded' else 'partially_refunded' end, 'refundAmount', v_amount, 'receiptNo', t.receipt_no);
end $$;

/* ---------------------------------------------------------------- shift close / Z-report */

create or replace function public.pos_close_shift(p_counted numeric) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s pos_shifts; z jsonb; v_cash_sales numeric; v_cash_refunds numeric; v_expected numeric;
begin
  if not public.tenant_can('tool:pos-integration') then raise exception 'Shop Pro plan required' using errcode = '42501'; end if;
  select * into s from pos_shifts where account_id = auth.uid() and closed_at is null for update;
  if s.id is null then raise exception 'no open shift'; end if;
  if p_counted is null or p_counted < 0 then raise exception 'count the drawer first'; end if;
  select coalesce(sum(total), 0) into v_cash_sales from pos_tickets where shift_id = s.id and tender = 'cash' and status <> 'void';
  select coalesce(sum(-qty * unit_price), 0) into v_cash_refunds from pos_sales ps join pos_tickets t on t.id = ps.ticket_id
   where t.shift_id = s.id and t.tender = 'cash' and ps.kind = 'refund' and t.status <> 'void';
  v_cash_refunds := round(v_cash_refunds * (1 + coalesce((select max(tax_rate) from pos_tickets where shift_id = s.id), 0)), 2);
  v_expected := s.opening_float + v_cash_sales - v_cash_refunds;
  z := jsonb_build_object(
    'openedAt', s.opened_at, 'closedAt', now(), 'openingFloat', s.opening_float,
    'tickets', (select count(*) from pos_tickets where shift_id = s.id),
    'voids', (select count(*) from pos_tickets where shift_id = s.id and status = 'void'),
    'byTender', (select coalesce(jsonb_object_agg(tender, total), '{}'::jsonb) from (
                   select tender, sum(total) total from pos_tickets where shift_id = s.id and status <> 'void' group by tender) x),
    'grossSales', (select coalesce(sum(total), 0) from pos_tickets where shift_id = s.id and status <> 'void'),
    'tax', (select coalesce(sum(tax), 0) from pos_tickets where shift_id = s.id and status <> 'void'),
    'refunds', (select coalesce(sum(-ps.qty * ps.unit_price), 0) from pos_sales ps join pos_tickets t on t.id = ps.ticket_id
                 where t.shift_id = s.id and ps.kind = 'refund' and t.status <> 'void'),
    'expectedCash', v_expected, 'countedCash', p_counted, 'variance', round(p_counted - v_expected, 2));
  update pos_shifts set closed_at = now(), counted_cash = p_counted, expected_cash = v_expected, variance = round(p_counted - v_expected, 2), z_report = z where id = s.id;
  return z;
end $$;

-- a closed shift's Z-report is final
create or replace function public.pos_shift_final() returns trigger
language plpgsql as $$
begin
  if old.closed_at is not null then raise exception 'a closed shift cannot change' using errcode = '42501'; end if;
  return new;
end $$;
drop trigger if exists pos_shift_final on public.pos_shifts;
create trigger pos_shift_final before update on public.pos_shifts for each row execute function public.pos_shift_final();

/* ---------------------------------------------------------------- email receipt */

create or replace function public.pos_email_receipt(p_ticket uuid, p_email text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t pos_tickets; l jsonb; v_body text := '';
begin
  select * into t from pos_tickets where id = p_ticket;
  if t.id is null or t.account_id is distinct from auth.uid() or not public.tenant_can('tool:pos-integration') then raise exception 'not your ticket' using errcode = '42501'; end if;
  if p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'not an email address'; end if;
  for l in select * from jsonb_array_elements(t.lines) loop
    v_body := v_body || (l ->> 'qty') || ' × ' || (l ->> 'name') || '  $' || to_char((l ->> 'qty')::int * (l ->> 'price')::numeric, 'FM999990.00') || E'\n';
  end loop;
  v_body := 'Receipt R' || t.receipt_no || ' · ' || to_char(t.created_at, 'YYYY-MM-DD HH24:MI') || E'\n\n' || v_body ||
            E'\nSubtotal  $' || to_char(t.subtotal, 'FM999990.00') || E'\nTax       $' || to_char(t.tax, 'FM999990.00') ||
            E'\nTotal     $' || to_char(t.total, 'FM999990.00') || E'\nPaid by ' || t.tender ||
            case when t.change_due is not null then ' · change $' || to_char(t.change_due, 'FM999990.00') else '' end ||
            case when t.status <> 'paid' then E'\nStatus: ' || t.status else '' end ||
            E'\n\nReceipt hash ' || t.hash;
  insert into email_queue (account_id, kind, to_email, from_name, subject, body)
  values (auth.uid(), 'receipt', lower(btrim(p_email)), public.sender_name(auth.uid()), 'Your receipt R' || t.receipt_no || ' from ' || public.sender_name(auth.uid()), v_body);
  return jsonb_build_object('queued', true);
end $$;

revoke all on function public.pos_open_shift_id(numeric), public.pos_reverse_lines(public.pos_tickets, jsonb, text) from public, anon, authenticated;
revoke all on function public.pos_open_shift(numeric), public.pos_charge(text, jsonb, text, numeric, text, numeric), public.pos_void(uuid, text),
  public.pos_refund(uuid, jsonb, text), public.pos_close_shift(numeric), public.pos_email_receipt(uuid, text) from public, anon;
grant execute on function public.pos_open_shift(numeric), public.pos_charge(text, jsonb, text, numeric, text, numeric), public.pos_void(uuid, text),
  public.pos_refund(uuid, jsonb, text), public.pos_close_shift(numeric), public.pos_email_receipt(uuid, text) to authenticated;

commit;

notify pgrst, 'reload schema';
