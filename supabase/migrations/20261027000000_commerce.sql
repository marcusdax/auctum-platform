-- Price lists at checkout (Medusa) and purchasing with green-bean inventory (ERPNext).
-- OSS embedding status, priority 6.
--
--   Medusa   a seller puts buyers into customer groups; when a buyer orders a listing, the
--            database prices the order (best active list for the buyer's groups whose minimum
--            is met) — the browser's price is ignored.
--   ERPNext  awarding an RFQ creates the purchase order in the pipeline; a supplier's
--            "verified badges" on a quote are counted from the ledger, not typed in; accepted
--            intake inspections post received kilos to a green-bean inventory ledger.

begin;

/* ================================================================ Medusa: customer groups */

create table if not exists public.customer_group_members (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references auth.users (id) on delete cascade,      -- the seller
  customer_group text not null check (customer_group ~ '^[a-z0-9 _-]{2,40}$'),
  member_id uuid not null references auth.users (id) on delete cascade,
  member_label text not null default '',
  created_at timestamptz not null default now(),
  unique (account_id, customer_group, member_id)
);
alter table public.customer_group_members enable row level security;
revoke all on table public.customer_group_members from anon, authenticated;
grant select, delete on table public.customer_group_members to authenticated;
drop policy if exists cgm_read on public.customer_group_members;
create policy cgm_read on public.customer_group_members for select to authenticated using (account_id = auth.uid() or member_id = auth.uid());
drop policy if exists cgm_delete on public.customer_group_members;
create policy cgm_delete on public.customer_group_members for delete to authenticated using (account_id = auth.uid());

-- The seller adds a buyer to a group by the buyer's sign-in email.
create or replace function public.add_group_member(p_group text, p_email text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_member uuid; v_label text; v_group text := lower(btrim(p_group));
begin
  if not public.tenant_can('tool:menu-builder') then raise exception 'Roaster Pro plan required' using errcode = '42501'; end if;
  select u.id into v_member from auth.users u where lower(u.email) = lower(btrim(p_email));
  if v_member is null then return jsonb_build_object('status', 'no_account'); end if;
  if v_member = auth.uid() then return jsonb_build_object('status', 'self'); end if;
  v_label := public.sender_name(v_member);
  insert into customer_group_members (account_id, customer_group, member_id, member_label)
  values (auth.uid(), v_group, v_member, v_label)
  on conflict (account_id, customer_group, member_id) do nothing;
  return jsonb_build_object('status', 'added', 'member', v_label, 'group', v_group);
end $$;

-- Seller account behind a listing: the account whose public profile is the listing's seller.
create or replace function public.listing_seller_account(p_listing uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select a.user_id from listings l join accounts a on a.profile_id = l.seller_id where l.id = p_listing),
    (select p.user_id from listings l join profiles p on p.id = l.seller_id join auth.users u on u.id = p.user_id where l.id = p_listing));
$$;

-- Medusa rule: the best active list for the buyer's groups with this seller whose minimum is met.
create or replace function public.quote_price(p_listing uuid, p_qty numeric) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_base numeric; v_seller uuid; pl price_lists;
begin
  select price_per_kg into v_base from listings where id = p_listing;
  if v_base is null then return jsonb_build_object('basePerKg', null); end if;
  v_seller := public.listing_seller_account(p_listing);
  if auth.uid() is not null and v_seller is not null then
    select l.* into pl from price_lists l
     where l.account_id = v_seller and l.active and coalesce(p_qty, 0) >= l.min_kg
       and l.customer_group in (select m.customer_group from customer_group_members m where m.account_id = v_seller and m.member_id = auth.uid())
     order by l.discount_pct desc, l.min_kg desc limit 1;
  end if;
  return jsonb_build_object(
    'basePerKg', v_base,
    'unitPerKg', round(v_base * (1 - coalesce(pl.discount_pct, 0) / 100), 2),
    'discountPct', coalesce(pl.discount_pct, 0),
    'priceList', pl.name, 'priceListId', pl.id, 'group', pl.customer_group);
end $$;

alter table public.orders
  add column if not exists account_id uuid references auth.users (id) on delete set null,
  add column if not exists base_unit_price numeric,
  add column if not exists discount_pct numeric,
  add column if not exists price_list_id uuid,
  add column if not exists rfq_id uuid,
  add column if not exists quote_id uuid;

-- The database prices every listing order; whatever price the client sent is replaced.
create or replace function public.price_order() returns trigger
language plpgsql security definer set search_path = public as $$
declare q jsonb;
begin
  if coalesce(current_setting('app.tenant_write', true), '') = 'on' then return new; end if;
  if new.listing_id is not null then
    q := public.quote_price(new.listing_id, new.quantity_kg);
    if (q ->> 'basePerKg') is not null then
      new.base_unit_price := (q ->> 'basePerKg')::numeric;
      new.unit_price := (q ->> 'unitPerKg')::numeric;
      new.discount_pct := (q ->> 'discountPct')::numeric;
      new.price_list_id := (q ->> 'priceListId')::uuid;
    end if;
  end if;
  if coalesce(auth.role(), '') <> 'service_role' then new.account_id := auth.uid(); end if;
  return new;
end $$;
drop trigger if exists price_order on public.orders;
create trigger price_order before insert on public.orders for each row execute function public.price_order();

/* ================================================================ ERPNext: supplier quotes, award → order */

-- A supplier's verified badges are counted from the ledger (distinct verified badge types on their lots).
create or replace function public.quote_badges() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_profile uuid;
begin
  if new.supplier_id is null then return new; end if;
  select profile_id into v_profile from accounts where user_id = new.supplier_id;
  new.verified_badges := coalesce((
    select least(count(distinct b.badge_type), 5) from trust_badges b join lots l on l.id = b.entity_id
     where l.owner_id = v_profile and b.status = 'verified'), 0);
  if new.supplier_label is null or new.supplier_label = '' then new.supplier_label := public.sender_name(new.supplier_id); end if;
  return new;
end $$;
drop trigger if exists quote_badges on public.rfq_quotes;
create trigger quote_badges before insert or update on public.rfq_quotes for each row execute function public.quote_badges();

create or replace function public.award_rfq(p_rfq uuid, p_quote uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r rfqs; q rfq_quotes; v_order uuid; v_profile uuid;
begin
  select * into r from rfqs where id = p_rfq for update;
  if r.id is null or r.account_id is distinct from auth.uid() or not public.tenant_can('tool:order-pipeline') then
    raise exception 'only the buyer who published the RFQ can award it' using errcode = '42501';
  end if;
  if r.status <> 'open' then return jsonb_build_object('status', r.status, 'duplicate', true); end if;
  select * into q from rfq_quotes where id = p_quote and rfq_id = r.id;
  if q.id is null then raise exception 'quote not on this RFQ'; end if;
  if q.verified_badges < 1 then raise exception 'cannot award an unverified supplier — every listing needs a verified badge'; end if;
  select profile_id into v_profile from accounts where user_id = auth.uid();
  update rfqs set status = 'awarded', awarded_quote_id = q.id where id = r.id;
  perform set_config('app.tenant_write', 'on', true);
  insert into orders (buyer_id, listing_id, quantity_kg, unit_price, base_unit_price, status, handoff_log, account_id, rfq_id, quote_id)
  values (coalesce(v_profile, r.buyer_id), null, r.qty_kg, q.price_per_kg, q.price_per_kg, 'placed',
          jsonb_build_array(jsonb_build_object('stage', 'placed', 'at', now(), 'note', 'awarded from RFQ ' || r.title || ' to ' || q.supplier_label,
                                               'hash', encode(extensions.digest(r.id || '|' || q.id || '|' || now(), 'sha256'), 'hex'))),
          auth.uid(), r.id, q.id)
  returning id into v_order;
  perform set_config('app.tenant_write', 'off', true);
  return jsonb_build_object('status', 'awarded', 'orderId', v_order, 'totalUsd', round(q.price_per_kg * r.qty_kg, 2));
end $$;

/* ================================================================ ERPNext: green-bean inventory */

-- Append-only rows may still go when their owner's account is erased (the cascade runs after the user row is gone).
create or replace function public.forbid_change() returns trigger
language plpgsql as $$
declare v_owner text;
begin
  if tg_op = 'DELETE' then
    v_owner := to_jsonb(old) ->> 'account_id';
    if v_owner is not null and not exists (select 1 from auth.users where id = v_owner::uuid) then
      return old;
    end if;
  end if;
  raise exception '% is append-only (% refused)', tg_table_name, lower(tg_op) using errcode = '42501';
end $$;

alter table public.quality_inspections add column if not exists received_kg numeric(10, 2) check (received_kg is null or received_kg > 0);

create table if not exists public.green_inventory (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references auth.users (id) on delete cascade,
  lot_id uuid not null,
  batch text not null default '',
  kind text not null check (kind in ('receipt', 'roast', 'adjust', 'sale')),
  kg numeric(10, 2) not null check (kg <> 0),
  source text not null default 'manual' check (source in ('inspection', 'manual', 'order')),
  ref_id uuid,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists green_inventory_lot on public.green_inventory (account_id, lot_id);
alter table public.green_inventory enable row level security;
drop trigger if exists tenant_stamp on public.green_inventory;
create trigger tenant_stamp before insert or update on public.green_inventory for each row execute function public.tenant_stamp();
drop policy if exists green_inventory_read on public.green_inventory;
create policy green_inventory_read on public.green_inventory for select to anon, authenticated using (account_id is null or account_id = auth.uid());
drop policy if exists green_inventory_insert on public.green_inventory;
create policy green_inventory_insert on public.green_inventory for insert to authenticated
  with check (account_id = auth.uid() and public.tenant_can('tool:lot-verify') and source = 'manual' and kind in ('roast', 'adjust', 'sale'));

-- a ledger: moves are never edited; a correction is another move
drop trigger if exists append_only on public.green_inventory;
create trigger append_only before update or delete on public.green_inventory for each row execute function public.forbid_change();

-- Out-moves cannot take a lot below zero.
create or replace function public.green_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_on numeric;
begin
  if new.kg < 0 then
    -- runs before tenant_stamp (triggers fire alphabetically), so resolve the owner here
    select coalesce(sum(kg), 0) into v_on from green_inventory where account_id is not distinct from coalesce(new.account_id, auth.uid()) and lot_id = new.lot_id;
    if v_on + new.kg < 0 then raise exception 'only % kg of this lot on hand', v_on using errcode = '23514'; end if;
  end if;
  return new;
end $$;
drop trigger if exists green_guard on public.green_inventory;
create trigger green_guard before insert on public.green_inventory for each row execute function public.green_guard();

-- An accepted intake inspection with received kilos is the receipt.
create or replace function public.inspection_receipt() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.verdict = 'accepted' and new.received_kg is not null
     and not exists (select 1 from green_inventory where source = 'inspection' and ref_id = new.id) then
    perform set_config('app.tenant_write', 'on', true);
    insert into green_inventory (account_id, lot_id, batch, kind, kg, source, ref_id, note)
    values (new.account_id, new.lot_id, to_char(new.created_at, 'YYYYMMDD'), 'receipt', new.received_kg, 'inspection', new.id,
            'accepted at intake · moisture ' || new.moisture_pct || '% · aw ' || new.water_activity);
    perform set_config('app.tenant_write', 'off', true);
  end if;
  return new;
end $$;
drop trigger if exists inspection_receipt on public.quality_inspections;
create trigger inspection_receipt after insert or update on public.quality_inspections for each row execute function public.inspection_receipt();

grant select, insert on table public.green_inventory to authenticated;
grant select on table public.green_inventory to anon;

revoke all on function public.add_group_member(text, text), public.award_rfq(uuid, uuid), public.quote_price(uuid, numeric), public.listing_seller_account(uuid) from public;
grant execute on function public.add_group_member(text, text), public.award_rfq(uuid, uuid) to authenticated;
grant execute on function public.quote_price(uuid, numeric) to anon, authenticated;

commit;

notify pgrst, 'reload schema';
