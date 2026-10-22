-- Open Food Network / Foodsoft patterns for cooperative purchase (OSS embedding status, priority 11):
--   * a commitment belongs to a cycle and a signed-in member (cycle_commit), inside the cycle window;
--   * finalize allocates each listing's available kg pro-rata when it is over-subscribed (Foodsoft),
--     charges each member for allocated kg plus the cycle's fees, and writes one draft order per
--     member per listing (the Medusa cart the member confirms and pays);
--   * each member sees their own ledger lines across every cycle (Foodsoft member account);
--   * producer shopfront: a seller's listings and the open cycles that carry them (OFN enterprise page).
-- Anonymous legacy commits (buyer_id null, no member) still count toward the progress bar but are
-- never charged.

begin;

alter table public.order_cycles
  add column if not exists fee_pct numeric(5, 2) not null default 0 check (fee_pct between 0 and 20),
  add column if not exists fee_flat_usd numeric(10, 2) not null default 0 check (fee_flat_usd between 0 and 500),
  add column if not exists fee_label text not null default 'Coordinator fee';

alter table public.group_buy_commits
  add column if not exists cycle_id uuid references public.order_cycles (id) on delete set null,
  add column if not exists member_id uuid references auth.users (id) on delete set null,
  add column if not exists allocated_kg numeric,
  add column if not exists order_id uuid;

alter table public.cycle_ledger
  add column if not exists member_id uuid references auth.users (id) on delete set null;

-- draft orders (written by finalize) and declined drafts are order states too; the hosted
-- project's orders_status_check predates them
do $$
begin
  if exists (select 1 from pg_constraint where conrelid = 'public.orders'::regclass and conname = 'orders_status_check') then
    alter table public.orders drop constraint orders_status_check;
    alter table public.orders add constraint orders_status_check
      check (status in ('draft', 'placed', 'paid', 'sealed', 'shipped', 'delivered', 'disputed', 'declined'));
  end if;
end $$;

create index if not exists group_buy_commits_cycle on public.group_buy_commits (cycle_id);
create index if not exists cycle_ledger_member on public.cycle_ledger (member_id);

-- Members read their own lines in any cycle; the coordinator reads the whole cycle.
drop policy if exists cycle_ledger_read on public.cycle_ledger;
create policy cycle_ledger_read on public.cycle_ledger for select to anon, authenticated
  using (account_id is null or account_id = auth.uid() or member_id = auth.uid());

/* ---------------------------------------------------------------- commit */

create or replace function public.cycle_commit(p_cycle uuid, p_listing uuid, p_kg numeric) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c order_cycles; l listings; v_id uuid; v_total numeric;
begin
  if auth.uid() is null then raise exception 'sign in to commit to a cycle' using errcode = '42501'; end if;
  select * into c from order_cycles where id = p_cycle;
  if c.id is null then raise exception 'unknown cycle'; end if;
  if c.status in ('closed', 'finalized') or now() < c.opens_at or now() > c.closes_at then
    raise exception 'this cycle is not open (% → %)', to_char(c.opens_at, 'YYYY-MM-DD'), to_char(c.closes_at, 'YYYY-MM-DD');
  end if;
  if not p_listing = any (c.listing_ids) then raise exception 'that listing is not in this cycle'; end if;
  select * into l from listings where id = p_listing;
  if p_kg is null or p_kg <= 0 then raise exception 'commit a positive quantity'; end if;
  if l.min_commit_kg is not null and p_kg < l.min_commit_kg then raise exception 'minimum commitment is % kg', l.min_commit_kg; end if;
  -- one line per member per listing per cycle: a second commit replaces the first
  update group_buy_commits set quantity_kg = p_kg, created_at = now()
   where cycle_id = c.id and listing_id = p_listing and member_id = auth.uid()
  returning id into v_id;
  if v_id is null then
    insert into group_buy_commits (listing_id, buyer_id, quantity_kg, cycle_id, member_id)
    values (p_listing, (select profile_id from accounts where user_id = auth.uid()), p_kg, c.id, auth.uid())
    returning id into v_id;
  end if;
  select coalesce(sum(quantity_kg), 0) into v_total from group_buy_commits where cycle_id = c.id and listing_id = p_listing;
  return jsonb_build_object('commitId', v_id, 'kg', p_kg, 'committedKg', v_total, 'availableKg', l.quantity_kg);
end $$;

create or replace function public.cycle_withdraw(p_cycle uuid, p_listing uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare c order_cycles;
begin
  select * into c from order_cycles where id = p_cycle;
  if c.id is null or c.status in ('closed', 'finalized') or now() > c.closes_at then raise exception 'the cycle has closed — commitments are final'; end if;
  delete from group_buy_commits where cycle_id = p_cycle and listing_id = p_listing and member_id = auth.uid();
  return found;
end $$;

/* ---------------------------------------------------------------- allocation (pure) */

-- Pro-rata allocation to 0.1 kg; the remainder (largest fractional parts first, then earliest) is
-- handed out 0.1 kg at a time so the allocation never exceeds what is available.
create or replace function public.cycle_allocation(p_cycle uuid, p_listing uuid)
returns table (commit_id uuid, member_id uuid, committed_kg numeric, allocated_kg numeric)
language plpgsql stable security definer set search_path = public as $$
declare v_avail numeric; v_total numeric;
begin
  select quantity_kg into v_avail from listings where id = p_listing;
  select coalesce(sum(g.quantity_kg), 0) into v_total from group_buy_commits g where g.cycle_id = p_cycle and g.listing_id = p_listing and g.member_id is not null;
  if v_avail is null or v_total <= v_avail then
    return query select g.id, g.member_id, g.quantity_kg, g.quantity_kg from group_buy_commits g
                  where g.cycle_id = p_cycle and g.listing_id = p_listing and g.member_id is not null order by g.created_at;
    return;
  end if;
  return query
  with base as (
    select g.id, g.member_id m, g.quantity_kg q, g.created_at,
           g.quantity_kg * v_avail / v_total raw,
           floor(g.quantity_kg * v_avail / v_total * 10) / 10 fl
      from group_buy_commits g where g.cycle_id = p_cycle and g.listing_id = p_listing and g.member_id is not null
  ), spare as (select round((v_avail - sum(fl)) * 10)::int n from base),
  ranked as (select b.*, row_number() over (order by (b.raw - b.fl) desc, b.created_at) rk from base b)
  select r.id, r.m, r.q, round(r.fl + case when r.rk <= (select n from spare) then 0.1 else 0 end, 1)
    from ranked r order by r.created_at;
end $$;

/* ---------------------------------------------------------------- finalize */

create or replace function public.cycle_finalize(p_cycle uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c order_cycles; v_listing uuid; a record; l listings; q jsonb; v_unit numeric; v_sub numeric;
        v_members int := 0; v_orders int := 0; v_charged numeric := 0; v_short int := 0; v_order uuid;
        m record;
begin
  select * into c from order_cycles where id = p_cycle for update;
  if c.id is null or c.account_id is distinct from auth.uid() or not public.tenant_can('tool:cooperative-purchase') then
    raise exception 'only the coordinator finalizes a cycle' using errcode = '42501';
  end if;
  if c.status = 'finalized' then return jsonb_build_object('status', 'finalized', 'duplicate', true); end if;
  if now() < c.closes_at and c.status <> 'closed' then raise exception 'close the cycle before finalizing (it is still taking commitments)'; end if;

  perform set_config('app.tenant_write', 'on', true);
  foreach v_listing in array c.listing_ids loop
    select * into l from listings where id = v_listing;
    for a in select * from public.cycle_allocation(c.id, v_listing) loop
      if a.allocated_kg < a.committed_kg then v_short := v_short + 1; end if;
      if a.allocated_kg <= 0 then
        update group_buy_commits set allocated_kg = 0 where id = a.commit_id;
        continue;
      end if;
      -- price with the member's price list (Medusa customer group), at the allocated quantity
      perform set_config('request.jwt.claim.sub', a.member_id::text, true);
      q := public.quote_price(v_listing, a.allocated_kg);
      perform set_config('request.jwt.claim.sub', c.account_id::text, true);
      v_unit := coalesce((q ->> 'unitPerKg')::numeric, l.price_per_kg, 0);
      v_sub := round(a.allocated_kg * v_unit, 2);
      insert into orders (buyer_id, listing_id, quantity_kg, unit_price, base_unit_price, discount_pct, price_list_id, status, handoff_log, account_id)
      values ((select profile_id from accounts where user_id = a.member_id), v_listing, a.allocated_kg, v_unit,
              coalesce((q ->> 'basePerKg')::numeric, l.price_per_kg), coalesce((q ->> 'discountPct')::numeric, 0), (q ->> 'priceListId')::uuid,
              'draft',
              jsonb_build_array(jsonb_build_object('stage', 'draft', 'at', now(), 'note',
                'cycle ' || c.name || ': allocated ' || a.allocated_kg || ' of ' || a.committed_kg || ' kg committed')),
              a.member_id)
      returning id into v_order;
      v_orders := v_orders + 1;
      update group_buy_commits set allocated_kg = a.allocated_kg, order_id = v_order where id = a.commit_id;
      insert into cycle_ledger (cycle_id, member_label, member_id, kind, amount_usd, memo, account_id)
      values (c.id, public.sender_name(a.member_id), a.member_id, 'charge', v_sub,
              a.allocated_kg || ' kg × ' || v_unit || ' · ' || coalesce(l.title, 'listing')
                || case when a.allocated_kg < a.committed_kg then ' (pro-rata of ' || a.committed_kg || ' kg)' else '' end,
              c.account_id);
      v_charged := v_charged + v_sub;
    end loop;
  end loop;

  -- cycle fees, once per charged member: a percentage of their goods plus a flat amount
  for m in select member_id, sum(amount_usd) goods from cycle_ledger where cycle_id = c.id and kind = 'charge' and member_id is not null group by member_id loop
    v_members := v_members + 1;
    if c.fee_pct > 0 or c.fee_flat_usd > 0 then
      insert into cycle_ledger (cycle_id, member_label, member_id, kind, amount_usd, memo, account_id)
      values (c.id, public.sender_name(m.member_id), m.member_id, 'charge', round(m.goods * c.fee_pct / 100 + c.fee_flat_usd, 2),
              c.fee_label || ' · ' || c.fee_pct || '% + ' || c.fee_flat_usd, c.account_id);
      v_charged := v_charged + round(m.goods * c.fee_pct / 100 + c.fee_flat_usd, 2);
    end if;
  end loop;
  update order_cycles set status = 'finalized' where id = c.id;
  perform set_config('app.tenant_write', 'off', true);
  return jsonb_build_object('status', 'finalized', 'members', v_members, 'draftOrders', v_orders, 'chargedUsd', v_charged, 'proRata', v_short);
end $$;

-- Coordinator records a member's payment against their balance (no overpayments).
create or replace function public.cycle_record_payment(p_cycle uuid, p_member uuid, p_amount numeric) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c order_cycles; v_owed numeric;
begin
  select * into c from order_cycles where id = p_cycle;
  if c.id is null or c.account_id is distinct from auth.uid() then raise exception 'only the coordinator records payments' using errcode = '42501'; end if;
  select coalesce(sum(amount_usd), 0) into v_owed from cycle_ledger where cycle_id = c.id and member_id = p_member;
  if p_amount is null or p_amount <= 0 then raise exception 'a positive amount is required'; end if;
  if p_amount > v_owed + 0.005 then raise exception 'member owes % — overpayments are not ledgered', v_owed; end if;
  perform set_config('app.tenant_write', 'on', true);
  insert into cycle_ledger (cycle_id, member_label, member_id, kind, amount_usd, memo, account_id)
  values (c.id, public.sender_name(p_member), p_member, 'payment', -p_amount, 'Payment received', c.account_id);
  perform set_config('app.tenant_write', 'off', true);
  return jsonb_build_object('balance', v_owed - p_amount);
end $$;

-- The member's own account across every cycle (Foodsoft "my ordergroup").
create or replace function public.my_cycle_account() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'balanceUsd', coalesce((select sum(amount_usd) from cycle_ledger where member_id = auth.uid()), 0),
    'cycles', coalesce((
      select jsonb_agg(x order by x->>'closesAt' desc) from (
        select jsonb_build_object('cycleId', c.id, 'name', c.name, 'status', c.status, 'closesAt', c.closes_at,
          'balanceUsd', coalesce((select sum(amount_usd) from cycle_ledger e where e.cycle_id = c.id and e.member_id = auth.uid()), 0),
          'commits', coalesce((select jsonb_agg(jsonb_build_object('listingId', g.listing_id, 'title', l.title, 'committedKg', g.quantity_kg, 'allocatedKg', g.allocated_kg, 'orderId', g.order_id))
                                 from group_buy_commits g left join listings l on l.id = g.listing_id where g.cycle_id = c.id and g.member_id = auth.uid()), '[]'::jsonb),
          'lines', coalesce((select jsonb_agg(jsonb_build_object('kind', e.kind, 'amountUsd', e.amount_usd, 'memo', e.memo, 'at', e.created_at) order by e.created_at)
                               from cycle_ledger e where e.cycle_id = c.id and e.member_id = auth.uid()), '[]'::jsonb)) x
          from order_cycles c
         where exists (select 1 from group_buy_commits g where g.cycle_id = c.id and g.member_id = auth.uid())
            or exists (select 1 from cycle_ledger e where e.cycle_id = c.id and e.member_id = auth.uid())) s), '[]'::jsonb));
$$;

-- A draft order belongs to its member: they confirm it (→ placed) or decline it.
create or replace function public.confirm_draft_order(p_order uuid, p_accept boolean default true) returns text
language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  select * into o from orders where id = p_order for update;
  if o.id is null or o.account_id is distinct from auth.uid() then raise exception 'not your order' using errcode = '42501'; end if;
  if o.status <> 'draft' then return o.status; end if;
  update orders set status = case when p_accept then 'placed' else 'declined' end,
                    handoff_log = coalesce(handoff_log, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('stage', case when p_accept then 'placed' else 'declined' end, 'at', now()))
   where id = o.id;
  return case when p_accept then 'placed' else 'declined' end;
end $$;

/* ---------------------------------------------------------------- producer shopfront */

create or replace function public.producer_shopfront(p_seller uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'seller', (select jsonb_build_object('id', p.id, 'name', p.display_name) from profiles p where p.id = p_seller),
    'listings', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'title', l.title, 'type', l.listing_type, 'pricePerKg', l.price_per_kg,
                                                              'quantityKg', l.quantity_kg, 'minCommitKg', l.min_commit_kg, 'status', l.status, 'lotId', l.lot_id,
                                                              'committedKg', (select coalesce(sum(g.quantity_kg), 0) from group_buy_commits g where g.listing_id = l.id))
                                           order by l.created_at desc)
                            from listings l where l.seller_id = p_seller), '[]'::jsonb),
    'openCycles', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'opensAt', c.opens_at, 'closesAt', c.closes_at, 'coordinator', c.coordinator_label,
                                                                'listingIds', c.listing_ids, 'feePct', c.fee_pct, 'feeFlatUsd', c.fee_flat_usd) order by c.closes_at)
                              from order_cycles c
                             where c.status not in ('closed', 'finalized') and c.closes_at > now()
                               and exists (select 1 from listings l where l.seller_id = p_seller and l.id = any (c.listing_ids))), '[]'::jsonb));
$$;

revoke all on function public.cycle_commit(uuid, uuid, numeric), public.cycle_withdraw(uuid, uuid), public.cycle_finalize(uuid),
  public.cycle_record_payment(uuid, uuid, numeric), public.my_cycle_account(), public.confirm_draft_order(uuid, boolean),
  public.cycle_allocation(uuid, uuid) from public, anon;
grant execute on function public.cycle_commit(uuid, uuid, numeric), public.cycle_withdraw(uuid, uuid), public.cycle_finalize(uuid),
  public.cycle_record_payment(uuid, uuid, numeric), public.my_cycle_account(), public.confirm_draft_order(uuid, boolean),
  public.cycle_allocation(uuid, uuid) to authenticated;
grant execute on function public.producer_shopfront(uuid) to anon, authenticated;

commit;

notify pgrst, 'reload schema';
