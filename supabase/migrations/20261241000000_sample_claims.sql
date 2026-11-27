-- Cupper Pro sample packages: roasters and shops flag a product as a sample SKU
-- (products.is_sample) and fund it as a marketing cost; a Cupper Pro member with an active
-- CUPPER_* credential claims up to 3 samples per calendar month at $0. Auctum does not
-- subsidize the product. Each claim is a ledger row (sample_claims) plus a $0 sales order
-- (channel 'sample'), so fulfilment rides the existing order pipeline and the seller sees
-- claims among their orders. Claiming never changes rank or placement — samples list and
-- rank organically like every other product.

begin;

/* ---------------------------------------------------------------- products: the sample flag */

alter table public.products add column if not exists is_sample boolean not null default false;
-- the seller funds the sample: a sample SKU is always $0
alter table public.products drop constraint if exists products_sample_free;
alter table public.products add constraint products_sample_free check (not is_sample or coalesce(price, 0) = 0);
create index if not exists products_samples on public.products (status, is_sample) where status = 'published' and is_sample;

-- a $0 sample order is a sales order like any other, on its own channel
do $$
declare c text;
begin
  for c in select conname from pg_constraint where conrelid = 'public.sales_orders'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%channel%' loop
    execute format('alter table public.sales_orders drop constraint %I', c);
  end loop;
end $$;
alter table public.sales_orders add constraint sales_orders_channel_check
  check (channel in ('market', 'feed', 'storefront', 'manual', 'sample'));

/* ---------------------------------------------------------------- the claims ledger */

create table if not exists public.sample_claims (
  id uuid primary key default gen_random_uuid(),
  claimer_id uuid not null references auth.users (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  lot_id uuid,
  order_id uuid references public.sales_orders (id) on delete set null,
  month text not null default to_char(now(), 'YYYY-MM'),
  status text not null default 'claimed' check (status in ('claimed', 'fulfilled', 'cancelled')),
  claimed_at timestamptz not null default now()
);
create index if not exists sample_claims_claimer_month on public.sample_claims (claimer_id, month);
create index if not exists sample_claims_product on public.sample_claims (product_id);
-- one claim per member per sample product per calendar month (a cancelled claim frees the slot)
create unique index if not exists sample_claims_once_per_month on public.sample_claims (claimer_id, product_id, month) where status <> 'cancelled';

alter table public.sample_claims enable row level security;
grant select on public.sample_claims to authenticated;
drop policy if exists sample_claims_read on public.sample_claims;
create policy sample_claims_read on public.sample_claims for select to authenticated
  using (claimer_id = auth.uid()
         or exists (select 1 from public.products p where p.id = product_id and p.account_id = auth.uid()));
-- no insert/update/delete policies: claims are written only by claim_sample (security definer)

/* ---------------------------------------------------------------- allowance (one call per screen) */

-- What the claim button needs: signed in, Cupper Pro held, credential active, and how many
-- of this month's 3 claims are left.
create or replace function public.my_sample_allowance() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'signed_in', auth.uid() is not null,
    'subscribed', exists (select 1 from public.my_active_plans() c where c = 'cupper_pro'),
    'certified', auth.uid() is not null and public.is_certified_cupper(auth.uid()),
    'eligible', exists (select 1 from public.my_active_plans() c where c = 'cupper_pro')
                and public.is_certified_cupper(auth.uid()),
    'limit', 3,
    'month', to_char(now(), 'YYYY-MM'),
    'used', (select count(*) from public.sample_claims sc
              where sc.claimer_id = auth.uid() and sc.month = to_char(now(), 'YYYY-MM') and sc.status <> 'cancelled'),
    'remaining', greatest(0, 3 - (select count(*) from public.sample_claims sc
              where sc.claimer_id = auth.uid() and sc.month = to_char(now(), 'YYYY-MM') and sc.status <> 'cancelled')))
$$;
grant execute on function public.my_sample_allowance() to anon, authenticated;

/* ---------------------------------------------------------------- claim */

-- A Cupper Pro certified cupper claims one sample package. Guard order: sign-in → active
-- cupper_pro subscription → active CUPPER_* credential → published sample product → not the
-- seller's own product → under the 3-per-month cap → ledger row → $0 order. Idempotent: a
-- repeat claim of the same product in the same month returns the existing claim and order.
create or replace function public.claim_sample(p_product uuid, p_ship_to text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare p products; v_month text := to_char(now(), 'YYYY-MM'); v_used int; v_claim uuid; v_order uuid; v_order_no int;
        v_name text; v_email text; v_contact uuid;
begin
  if auth.uid() is null then raise exception 'sign in to claim a sample' using errcode = '42501'; end if;
  if not exists (select 1 from public.my_active_plans() c where c = 'cupper_pro') then
    raise exception 'sample claims come with Cupper Pro ($19/mo) — upgrade from the Pricing page' using errcode = '42501';
  end if;
  if not public.is_certified_cupper(auth.uid()) then
    raise exception 'sample claims are for certified cuppers — earn a cupper credential in Learn' using errcode = '42501';
  end if;
  select * into p from products where id = p_product;
  if p.id is null or p.status <> 'published' or not p.is_sample then raise exception 'that product is not a claimable sample'; end if;
  if p.account_id = auth.uid() then raise exception 'you cannot claim your own sample'; end if;

  -- serialize this member's claims for the month so concurrent tabs cannot race past the cap
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text || ':sample_claims'));
  select count(*) into v_used from sample_claims
   where claimer_id = auth.uid() and month = v_month and status <> 'cancelled';
  if v_used >= 3 then raise exception 'you have claimed your 3 samples for % — the allowance resets next month', v_month; end if;

  insert into sample_claims (claimer_id, product_id, lot_id, month)
  values (auth.uid(), p.id, p.lot_id, v_month)
  on conflict (claimer_id, product_id, month) where status <> 'cancelled' do nothing
  returning id into v_claim;
  if v_claim is null then
    select id, order_id into v_claim, v_order from sample_claims
     where claimer_id = auth.uid() and product_id = p.id and month = v_month and status <> 'cancelled';
    return jsonb_build_object('status', 'claimed', 'claimId', v_claim, 'orderId', v_order, 'already', true, 'month', v_month,
                              'used', v_used, 'remaining', greatest(0, 3 - v_used));
  end if;

  -- the $0 order: a sales order on the 'sample' channel, priced at zero — the roaster/shop
  -- funds the product as marketing; nothing is charged or invoiced
  select coalesce(nullif(a.business_name, ''), a.display_name), u.email into v_name, v_email
    from accounts a join auth.users u on u.id = a.user_id where a.user_id = auth.uid();
  v_contact := public.crm_contact_for(p.account_id, auth.uid(), v_name, v_email, null, 'customer');
  insert into sales_orders (seller_account_id, buyer_account_id, customer_id, order_no, channel, lines, subtotal, total, currency, buyer_name, buyer_email, ship_to, notes, history, seller_name)
  values (p.account_id, auth.uid(), v_contact, public.next_order_no(p.account_id), 'sample',
          jsonb_build_array(jsonb_build_object('product_id', p.id, 'name', p.name, 'unit', p.unit, 'qty', 1, 'unit_price', 0, 'amount', 0)),
          0, 0, p.currency, coalesce(v_name, ''), v_email, left(coalesce(p_ship_to, ''), 500),
          'Cupper Pro sample claim (' || v_month || ')',
          jsonb_build_array(jsonb_build_object('status', 'requested', 'at', now(), 'by', 'buyer')), public.sender_name(p.account_id))
  returning id, order_no into v_order, v_order_no;
  update sample_claims set order_id = v_order where id = v_claim;
  perform public.crm_note(p.account_id, v_contact, 'Sample claim — ' || p.name || ' (' || v_month || ', $0, order #' || v_order_no || ')');
  perform public.notify(p.account_id, 'order', 'Sample claimed: ' || p.name,
                        coalesce(v_name, 'A Cupper Pro member') || ' claimed a sample package — fulfil it from your orders.',
                        '/app/biz?tool=' || (case (select persona_tier from accounts where user_id = p.account_id) when 'farmer' then 'farm-orders' when 'shop' then 'online-store' else 'sales-orders' end));
  return jsonb_build_object('status', 'claimed', 'claimId', v_claim, 'orderId', v_order, 'orderNo', v_order_no, 'already', false, 'month', v_month,
                            'used', v_used + 1, 'remaining', greatest(0, 3 - v_used - 1));
end $$;
revoke all on function public.claim_sample(uuid, text) from public, anon;
grant execute on function public.claim_sample(uuid, text) to authenticated;

notify pgrst, 'reload schema';
commit;
