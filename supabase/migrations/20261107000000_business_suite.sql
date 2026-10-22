-- Business suite: every persona runs its business inside Auctum.
--
--   * persona-neutral features biz:crm / biz:orders / biz:products / biz:campaigns / biz:automations;
--     a shop:* gate is also satisfied by the matching biz:* feature, so the existing CRM, email
--     and automation tables serve farmers and roasters with no second copy;
--   * plans mirror the shop structure: farmers get CRM, orders, products and buyer emails free
--     (500 marketing emails a month on unpaid plans); roasters get CRM, orders and products in Pro,
--     campaigns and automations in Business; shops get the online store and vendors in Pro;
--   * products (with images) that publish to the Market — coffee products need a verified lot,
--     the same gate as every Market listing;
--   * sales orders with server pricing, stock, status history and customer emails; numbered
--     invoices with offline payment (Invoice Ninja / Crater pattern);
--   * CRM contacts as customers, vendors or both; "contact seller" from the Feed or a product
--     creates a lead in the seller's CRM (Krayin/Chatwoot pattern); products can be promoted to
--     the Feed;
--   * automations can start on first_order and order_shipped.

begin;

/* ---------------------------------------------------------------- gates */

-- Free plans grant their tools to everyone (farmer tools are free to all), but free business
-- features (biz:crm, biz:campaigns, …) only to accounts of that plan's persona — a roaster or
-- shop never gets the farmer's free CRM or email in place of its own paid plan.
create or replace function public.has_feature(feature text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.billing_plans p
     where p.amount_cents = 0 and p.active and feature = any (p.features)
       and (feature like 'tool:%' or p.persona_tier = (select a.persona_tier from public.accounts a where a.user_id = auth.uid()))
  ) or exists (
    select 1 from public.billing_plans p where p.code in (select public.my_active_plans()) and feature = any (p.features)
  )
$$;

create or replace function public.my_entitlements()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'signed_in', auth.uid() is not null,
    'persona_tier', (select a.persona_tier from public.accounts a where a.user_id = auth.uid()),
    'plans', coalesce((select jsonb_agg(c) from public.my_active_plans() c), '[]'::jsonb),
    'features', coalesce((
      select jsonb_agg(distinct f)
        from public.billing_plans p, unnest(p.features) f
       where p.active and (p.code in (select public.my_active_plans())
              or (p.amount_cents = 0 and (f like 'tool:%' or p.persona_tier = (select a.persona_tier from public.accounts a where a.user_id = auth.uid()))))
    ), '[]'::jsonb),
    'subscription', (
      select jsonb_build_object('plan_code', s.plan_code, 'status', s.status, 'current_period_end', s.current_period_end, 'cancel_at_period_end', s.cancel_at_period_end)
        from public.billing_subscriptions s where s.user_id = auth.uid()
       order by (s.status in ('active', 'trialing')) desc, s.updated_at desc limit 1
    )
  )
$$;

create or replace function public.tenant_can(feature text) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    public.has_feature(feature)
    or (feature like 'shop:%' and public.has_feature('biz:' || substring(feature from 6))));
$$;

update public.billing_plans set features = features || array['tool:farm-products', 'tool:farm-orders', 'tool:buyers-crm', 'biz:crm', 'biz:orders', 'biz:products', 'biz:campaigns']::text[],
  blurb = 'Free forever — every farmer tool, your products and orders, buyers CRM and buyer updates, Learn, Feed, Trust.'
 where code = 'farmer_free' and not ('biz:crm' = any (features));
update public.billing_plans set features = features || array['tool:roaster-customer-feed', 'tool:sales-orders', 'tool:roaster-products', 'biz:crm', 'biz:orders', 'biz:products']::text[],
  blurb = 'Ten roaster tools: lot verification & intake QC, recipe versioning & Artisan import, catalog & price lists, counterparty score, order pipeline & RFQ, cooperative purchase & order cycles, marketing composer, products & storefront, sales orders & invoices, customer feed & CRM.'
 where code = 'roaster_pro' and not ('biz:crm' = any (features));
update public.billing_plans set features = features || array['tool:roaster-customer-feed', 'tool:sales-orders', 'tool:roaster-products', 'biz:crm', 'biz:orders', 'biz:products', 'biz:campaigns', 'biz:automations']::text[],
  blurb = 'Everything in Pro + email campaigns and automations, License Compliance (distillers), multi-seat.'
 where code = 'roaster_business' and not ('biz:crm' = any (features));
update public.billing_plans set features = features || array['tool:online-store', 'tool:vendors', 'biz:orders', 'biz:products']::text[],
  blurb = 'All 14 shop tools: POS & inventory, online store & orders, vendors, menu engineering & recipe costing, loyalty, punch cards & referrals, QR print batches, reviews, SEO & schema, story ledger, procurement.'
 where code = 'shop_pro' and not ('biz:orders' = any (features));
update public.billing_plans set features = features || array['tool:online-store', 'tool:vendors', 'biz:orders', 'biz:products', 'biz:crm', 'biz:campaigns', 'biz:automations']::text[]
 where code = 'shop_business' and not ('biz:orders' = any (features));

insert into public.tools (id, slug, name, primitive, owner_tier, description) values
  (gen_random_uuid(), 'farm-products', 'Products & Listings', 'biz', 'farmer', 'Your cherry, parchment and green lots for sale — photos, price, stock, published to the Market'),
  (gen_random_uuid(), 'farm-orders', 'Orders & Invoices', 'biz', 'farmer', 'Orders from buyers, status updates, numbered invoices and payments'),
  (gen_random_uuid(), 'buyers-crm', 'Buyers CRM', 'biz', 'farmer', 'Your buyers and collectors, follow-ups, quotes and harvest updates by email'),
  (gen_random_uuid(), 'roaster-customer-feed', 'Customer Feed', 'biz', 'roaster', 'Customers and leads, email campaigns, automated updates and posts'),
  (gen_random_uuid(), 'sales-orders', 'Sales Orders & Invoices', 'biz', 'roaster', 'Wholesale and retail orders, fulfilment, invoices and payments'),
  (gen_random_uuid(), 'roaster-products', 'Products & Storefront', 'biz', 'roaster', 'Roasted coffee, green resale and merch — published to your storefront and the Market'),
  (gen_random_uuid(), 'online-store', 'Online Store', 'biz', 'shop', 'Retail bags, merch and gift cards for online orders, with order management'),
  (gen_random_uuid(), 'vendors', 'Vendors', 'biz', 'shop', 'Your roasters and suppliers, reorders and purchase history')
on conflict (slug) do nothing;

/* ---------------------------------------------------------------- notifications + CRM vocabulary */

do $$
declare c text;
begin
  for c in select conname from pg_constraint where conrelid = 'public.notifications'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%kind%' loop
    execute format('alter table public.notifications drop constraint %I', c);
  end loop;
  for c in select conname from pg_constraint where conrelid = 'public.crm_contacts'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%stage%' loop
    execute format('alter table public.crm_contacts drop constraint %I', c);
  end loop;
  for c in select conname from pg_constraint where conrelid = 'public.automations'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%trigger%' loop
    execute format('alter table public.automations drop constraint %I', c);
  end loop;
end $$;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('comment', 'like', 'post', 'join', 'moderation', 'invite', 'task', 'quote', 'order', 'lead', 'invoice'));
alter table public.crm_contacts add constraint crm_contacts_stage_check
  check (stage in ('lead', 'first_visit', 'regular', 'customer', 'advocate', 'wholesale_lead'));
alter table public.automations add constraint automations_trigger_check
  check (trigger in ('subscribed', 'first_visit', 'lapsed_30d', 'first_order', 'order_shipped'));

alter table public.crm_contacts
  add column if not exists kind text not null default 'customer' check (kind in ('customer', 'vendor', 'both')),
  add column if not exists auctum_account_id uuid references auth.users (id) on delete set null;
create index if not exists crm_contacts_account_email on public.crm_contacts (account_id, lower(email));

-- Shop Pro keeps vendor contacts in the Vendors tool without the full CRM (a Business feature).
drop policy if exists crm_contacts_vendor_insert on public.crm_contacts;
create policy crm_contacts_vendor_insert on public.crm_contacts for insert to authenticated
  with check (account_id = auth.uid() and kind = 'vendor' and public.tenant_can('tool:vendors'));
drop policy if exists crm_contacts_vendor_update on public.crm_contacts;
create policy crm_contacts_vendor_update on public.crm_contacts for update to authenticated
  using (account_id = auth.uid() and kind = 'vendor' and public.tenant_can('tool:vendors'))
  with check (account_id = auth.uid() and kind = 'vendor');

/* ---------------------------------------------------------------- free-plan email cap */

create or replace function public.email_cap() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  if new.kind not in ('campaign', 'automation') or new.account_id is null then return new; end if;
  if exists (select 1 from billing_subscriptions s join billing_plans p on p.code = s.plan_code
              where s.user_id = new.account_id and s.status in ('active', 'trialing') and p.amount_cents > 0
                and (s.current_period_end is null or s.current_period_end > now())) then
    return new;
  end if;
  select count(*) into v_n from email_queue
   where account_id = new.account_id and kind in ('campaign', 'automation') and created_at >= date_trunc('month', now());
  if v_n >= 500 then
    raise exception 'free plans send up to 500 marketing emails a month — this month''s allowance is used (order and invoice emails are not affected)' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists email_cap on public.email_queue;
create trigger email_cap before insert on public.email_queue for each row execute function public.email_cap();

/* ---------------------------------------------------------------- products */

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  seller_profile_id uuid,
  persona text not null default 'farmer' check (persona in ('farmer', 'roaster', 'shop', 'consumer')),
  kind text not null check (kind in ('cherry', 'parchment', 'green_lot', 'roasted', 'retail', 'merch', 'equipment', 'service')),
  name text not null check (length(btrim(name)) between 2 and 140),
  description_md text not null default '' check (description_md !~* '<\s*(script|iframe|object|embed|style)'),
  unit text not null default 'kg' check (unit in ('kg', 'lb', 'bag', 'box', 'each', 'hour')),
  price numeric(12, 2) not null check (price >= 0),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  stock_qty numeric(12, 2) check (stock_qty is null or stock_qty >= 0),
  min_order_qty numeric(12, 2) not null default 1 check (min_order_qty > 0),
  lot_id uuid,
  image_urls text[] not null default '{}' check (cardinality(image_urls) <= 8),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists products_published on public.products (status, kind) where status = 'published';
create index if not exists products_account on public.products (account_id);

create or replace function public.product_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
declare a accounts;
begin
  if tg_op = 'INSERT' then
    -- the owner is whoever creates it; never re-stamped (stock moves run as buyers and sellers)
    if coalesce(current_setting('app.tenant_write', true), '') <> 'on' then new.account_id := auth.uid(); end if;
    select * into a from accounts where user_id = new.account_id;
    new.seller_profile_id := a.profile_id;
    new.persona := coalesce(a.persona_tier, new.persona);
  else
    new.account_id := old.account_id;
    new.seller_profile_id := old.seller_profile_id;
    new.persona := old.persona;
  end if;
  new.updated_at := now();
  -- the Market gate: coffee goes live only on a lot with at least one verified badge
  if new.status = 'published' and new.kind in ('cherry', 'parchment', 'green_lot', 'roasted')
     and (tg_op = 'INSERT' or old.status <> 'published' or new.lot_id is distinct from old.lot_id or new.kind <> old.kind) then
    if new.lot_id is null or not exists (select 1 from trust_badges b where b.entity_type = 'lot' and b.entity_id = new.lot_id and b.status = 'verified') then
      raise exception 'coffee products need a lot with at least one verified badge before they go live — verify the lot first, or save as a draft' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists product_stamp on public.products;
create trigger product_stamp before insert or update on public.products for each row execute function public.product_stamp();

alter table public.products enable row level security;
grant select on public.products to anon, authenticated;
grant insert, update, delete on public.products to authenticated;
drop policy if exists products_read on public.products;
create policy products_read on public.products for select to anon, authenticated using (status = 'published' or account_id = auth.uid());
drop policy if exists products_write on public.products;
create policy products_write on public.products for insert to authenticated with check (account_id = auth.uid() and public.tenant_can('biz:products'));
drop policy if exists products_update on public.products;
create policy products_update on public.products for update to authenticated using (account_id = auth.uid()) with check (account_id = auth.uid() and public.tenant_can('biz:products'));
drop policy if exists products_delete on public.products;
create policy products_delete on public.products for delete to authenticated using (account_id = auth.uid() and status <> 'published');

do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('product-images', 'product-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
    drop policy if exists product_images_write on storage.objects;
    create policy product_images_write on storage.objects for insert to authenticated
      with check (bucket_id = 'product-images' and (storage.foldername(name))[1] = auth.uid()::text);
    drop policy if exists product_images_delete on storage.objects;
    create policy product_images_delete on storage.objects for delete to authenticated
      using (bucket_id = 'product-images' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
end $$;

/* ---------------------------------------------------------------- sales orders + invoices */

create table if not exists public.sales_orders (
  id uuid primary key default gen_random_uuid(),
  seller_account_id uuid not null references auth.users (id) on delete cascade,
  buyer_account_id uuid references auth.users (id) on delete set null,
  customer_id uuid references public.crm_contacts (id) on delete set null,
  order_no int not null,
  status text not null default 'requested' check (status in ('requested', 'confirmed', 'shipped', 'delivered', 'completed', 'cancelled')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'invoiced', 'paid')),
  channel text not null default 'market' check (channel in ('market', 'feed', 'storefront', 'manual')),
  lines jsonb not null,
  subtotal numeric(12, 2) not null,
  total numeric(12, 2) not null,
  currency text not null default 'USD',
  seller_name text not null default '',
  buyer_name text not null default '',
  buyer_email text,
  buyer_phone text,
  ship_to text not null default '',
  notes text not null default '',
  stock_taken boolean not null default false,
  history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (seller_account_id, order_no)
);
create index if not exists sales_orders_buyer on public.sales_orders (buyer_account_id);
alter table public.sales_orders add column if not exists seller_name text not null default '';

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  seller_account_id uuid not null references auth.users (id) on delete cascade,
  order_id uuid not null references public.sales_orders (id) on delete cascade,
  invoice_no int not null,
  status text not null default 'open' check (status in ('open', 'paid', 'void')),
  seller_name text not null,
  buyer_name text not null default '',
  buyer_email text,
  lines jsonb not null,
  total numeric(12, 2) not null,
  currency text not null default 'USD',
  notes text not null default '',
  issued_at timestamptz not null default now(),
  due_date date not null,
  paid_at timestamptz,
  payment_method text check (payment_method is null or payment_method in ('bank_transfer', 'cash', 'card', 'mobile_money', 'other')),
  payment_ref text,
  unique (seller_account_id, invoice_no)
);
create unique index if not exists invoices_one_open_per_order on public.invoices (order_id) where status <> 'void';

alter table public.sales_orders enable row level security;
alter table public.invoices enable row level security;
revoke all on public.sales_orders, public.invoices from anon, authenticated;
grant select on public.sales_orders, public.invoices to authenticated;
drop policy if exists sales_orders_read on public.sales_orders;
create policy sales_orders_read on public.sales_orders for select to authenticated using (seller_account_id = auth.uid() or buyer_account_id = auth.uid());
drop policy if exists invoices_read on public.invoices;
create policy invoices_read on public.invoices for select to authenticated
  using (seller_account_id = auth.uid() or exists (select 1 from sales_orders o where o.id = order_id and o.buyer_account_id = auth.uid()));

-- Find or create the seller's CRM contact for a buyer (by Auctum account, then email).
create or replace function public.crm_contact_for(p_seller uuid, p_buyer uuid, p_name text, p_email text, p_phone text, p_stage text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  select id into v_id from crm_contacts
   where account_id = p_seller and ((p_buyer is not null and auctum_account_id = p_buyer) or (p_email is not null and lower(email) = lower(p_email)))
   order by (auctum_account_id = p_buyer) desc nulls last limit 1;
  if v_id is not null then
    update crm_contacts set last_activity_at = now(), auctum_account_id = coalesce(auctum_account_id, p_buyer),
           stage = case when stage = 'lead' and p_stage = 'customer' then 'customer' else stage end
     where id = v_id;
    return v_id;
  end if;
  perform set_config('app.tenant_write', 'on', true);
  insert into crm_contacts (account_id, shop_id, name, email, phone, stage, kind, auctum_account_id, last_activity_at)
  values (p_seller, coalesce((select profile_id from accounts where user_id = p_seller), gen_random_uuid()), coalesce(nullif(btrim(p_name), ''), coalesce(p_email, 'Auctum buyer')),
          lower(p_email), p_phone, p_stage, 'customer', p_buyer, now())
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.crm_note(p_seller uuid, p_contact uuid, p_body text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_contact is null then return; end if;
  perform set_config('app.tenant_write', 'on', true);
  insert into crm_activities (contact_id, kind, body, account_id) values (p_contact, 'note', left(p_body, 1000), p_seller);
end $$;

-- Transactional email to the order's customer (no tracking, no list footer).
create or replace function public.order_email(o sales_orders, p_subject text, p_body text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if o.buyer_email is null or o.buyer_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return; end if;
  insert into email_queue (account_id, kind, to_email, to_name, from_name, subject, body)
  values (o.seller_account_id, 'notification', lower(o.buyer_email), o.buyer_name, public.sender_name(o.seller_account_id), p_subject, p_body);
end $$;

create or replace function public.order_lines_text(p_lines jsonb, p_currency text) returns text
language sql immutable as $$
  select string_agg((l ->> 'qty') || ' ' || (l ->> 'unit') || ' × ' || (l ->> 'name') || ' @ ' || (l ->> 'unit_price') || ' = ' || (l ->> 'amount') || ' ' || p_currency, E'\n')
    from jsonb_array_elements(p_lines) l;
$$;

-- Price lines on the server from the products table; all lines must belong to one seller.
create or replace function public.price_lines(p_lines jsonb, out o_seller uuid, out o_lines jsonb, out o_total numeric, out o_currency text)
language plpgsql security definer set search_path = public as $$
declare l jsonb; p products; v_qty numeric;
begin
  o_lines := '[]'::jsonb; o_total := 0;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 or jsonb_array_length(p_lines) > 50 then raise exception '1–50 order lines'; end if;
  for l in select * from jsonb_array_elements(p_lines) loop
    select * into p from products where id = (l ->> 'product_id')::uuid;
    if p.id is null then raise exception 'unknown product'; end if;
    if o_seller is null then o_seller := p.account_id; o_currency := p.currency;
    elsif o_seller <> p.account_id then raise exception 'one seller per order — place a separate order for each seller';
    elsif o_currency <> p.currency then raise exception 'one currency per order';
    end if;
    v_qty := (l ->> 'qty')::numeric;
    if v_qty is null or v_qty <= 0 then raise exception 'every line needs a positive quantity'; end if;
    if v_qty < p.min_order_qty then raise exception '% has a minimum order of % %', p.name, p.min_order_qty, p.unit; end if;
    o_lines := o_lines || jsonb_build_object('product_id', p.id, 'name', p.name, 'unit', p.unit, 'qty', v_qty, 'unit_price', p.price, 'amount', round(v_qty * p.price, 2), 'published', p.status = 'published');
    o_total := o_total + round(v_qty * p.price, 2);
  end loop;
end $$;

create or replace function public.next_order_no(p_seller uuid) returns int
language sql security definer set search_path = public as $$
  select coalesce(max(order_no), 1000) + 1 from sales_orders where seller_account_id = p_seller;
$$;

-- A buyer orders published products (any signed-in member). Seller confirms; stock moves on confirm.
create or replace function public.place_order(p_lines jsonb, p_ship_to text default '', p_notes text default '', p_channel text default 'market') returns jsonb
language plpgsql security definer set search_path = public as $$
declare pr record; o sales_orders; v_name text; v_email text; v_contact uuid; s record;
begin
  if auth.uid() is null then raise exception 'sign in to place an order' using errcode = '42501'; end if;
  select * into pr from public.price_lines(p_lines);
  if exists (select 1 from jsonb_array_elements(pr.o_lines) x where not (x ->> 'published')::boolean) then raise exception 'that product is not on sale right now'; end if;
  if pr.o_seller = auth.uid() then raise exception 'you cannot order your own products'; end if;
  if p_channel not in ('market', 'feed', 'storefront') then raise exception 'unknown channel'; end if;
  select coalesce(nullif(a.business_name, ''), a.display_name), u.email into v_name, v_email from accounts a join auth.users u on u.id = a.user_id where a.user_id = auth.uid();
  v_contact := public.crm_contact_for(pr.o_seller, auth.uid(), v_name, v_email, null, 'customer');
  insert into sales_orders (seller_account_id, buyer_account_id, customer_id, order_no, channel, lines, subtotal, total, currency, buyer_name, buyer_email, ship_to, notes, history, seller_name)
  values (pr.o_seller, auth.uid(), v_contact, public.next_order_no(pr.o_seller), p_channel, pr.o_lines, pr.o_total, pr.o_total, pr.o_currency, coalesce(v_name, ''), v_email,
          left(coalesce(p_ship_to, ''), 500), left(coalesce(p_notes, ''), 2000), jsonb_build_array(jsonb_build_object('status', 'requested', 'at', now(), 'by', 'buyer')), public.sender_name(pr.o_seller))
  returning * into o;
  perform public.crm_note(o.seller_account_id, v_contact, 'Order #' || o.order_no || ' placed — ' || o.total || ' ' || o.currency || ' (' || p_channel || ')');
  perform public.notify(o.seller_account_id, 'order', 'New order #' || o.order_no || ' from ' || coalesce(v_name, 'a buyer'), public.order_lines_text(o.lines, o.currency), '/app/biz?tool=' || (case (select persona_tier from accounts where user_id = o.seller_account_id) when 'farmer' then 'farm-orders' when 'shop' then 'online-store' else 'sales-orders' end));
  perform public.order_email(o, 'We received your order #' || o.order_no,
    'Thank you — ' || public.sender_name(o.seller_account_id) || E' received your order.\n\n' || public.order_lines_text(o.lines, o.currency) || E'\n\nTotal ' || o.total || ' ' || o.currency ||
    E'\n\nYou will get an email when it is confirmed. Payment is by invoice; nothing is charged now.');
  -- automations: a confirmed subscriber of the seller with this email starts "first order" flows
  for s in select id from subscribers where account_id = o.seller_account_id and lower(email) = lower(v_email) and status = 'confirmed' loop
    perform public.start_runs(o.seller_account_id, s.id, 'first_order');
  end loop;
  return to_jsonb(o);
end $$;

-- A seller records an order for a customer (phone, market stall, WhatsApp). Custom lines allowed.
create or replace function public.create_sales_order(p_customer uuid, p_lines jsonb, p_notes text default '', p_ship_to text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare c crm_contacts; l jsonb; p products; v_lines jsonb := '[]'::jsonb; v_total numeric := 0; v_qty numeric; v_price numeric; o sales_orders; v_cur text := null;
begin
  if not public.tenant_can('biz:orders') then raise exception 'order management is not in your plan' using errcode = '42501'; end if;
  select * into c from crm_contacts where id = p_customer and account_id = auth.uid();
  if c.id is null then raise exception 'pick one of your CRM contacts as the customer'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 or jsonb_array_length(p_lines) > 50 then raise exception '1–50 order lines'; end if;
  for l in select * from jsonb_array_elements(p_lines) loop
    v_qty := (l ->> 'qty')::numeric;
    if v_qty is null or v_qty <= 0 then raise exception 'every line needs a positive quantity'; end if;
    if l ? 'product_id' then
      select * into p from products where id = (l ->> 'product_id')::uuid and account_id = auth.uid();
      if p.id is null then raise exception 'that product is not one of yours'; end if;
      v_price := p.price; v_cur := coalesce(v_cur, p.currency);
      v_lines := v_lines || jsonb_build_object('product_id', p.id, 'name', p.name, 'unit', p.unit, 'qty', v_qty, 'unit_price', v_price, 'amount', round(v_qty * v_price, 2));
    else
      v_price := (l ->> 'unit_price')::numeric;
      if btrim(coalesce(l ->> 'name', '')) = '' or v_price is null or v_price < 0 then raise exception 'custom lines need a name and a price'; end if;
      v_lines := v_lines || jsonb_build_object('name', btrim(l ->> 'name'), 'unit', coalesce(l ->> 'unit', 'each'), 'qty', v_qty, 'unit_price', v_price, 'amount', round(v_qty * v_price, 2));
    end if;
    v_total := v_total + round(v_qty * v_price, 2);
  end loop;
  insert into sales_orders (seller_account_id, buyer_account_id, customer_id, order_no, status, channel, lines, subtotal, total, currency, buyer_name, buyer_email, buyer_phone, ship_to, notes, history, seller_name)
  values (auth.uid(), c.auctum_account_id, c.id, public.next_order_no(auth.uid()), 'requested', 'manual', v_lines, v_total, v_total, coalesce(v_cur, 'USD'), c.name, c.email, c.phone,
          left(coalesce(p_ship_to, ''), 500), left(coalesce(p_notes, ''), 2000), jsonb_build_array(jsonb_build_object('status', 'requested', 'at', now(), 'by', 'seller')), public.sender_name(auth.uid()))
  returning * into o;
  perform public.crm_note(auth.uid(), c.id, 'Order #' || o.order_no || ' recorded — ' || o.total || ' ' || o.currency);
  update crm_contacts set stage = case when stage in ('lead', 'wholesale_lead', 'first_visit') then 'customer' else stage end, last_activity_at = now() where id = c.id;
  return to_jsonb(o);
end $$;

-- Move an order along. Seller: requested→confirmed→shipped→delivered→completed, or cancel before
-- delivery. Buyer: cancel while still requested. Stock is taken on confirm and returned on cancel.
create or replace function public.advance_sales_order(p_order uuid, p_status text, p_note text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare o sales_orders; v_by text; l jsonb; v_ok boolean; s record; v_seller text;
begin
  select * into o from sales_orders where id = p_order for update;
  if o.id is null then raise exception 'unknown order'; end if;
  if o.seller_account_id = auth.uid() then v_by := 'seller';
  elsif o.buyer_account_id = auth.uid() then v_by := 'buyer';
  else raise exception 'not your order' using errcode = '42501';
  end if;
  if o.status = p_status then return to_jsonb(o); end if;
  v_ok := case
    when v_by = 'buyer' then o.status = 'requested' and p_status = 'cancelled'
    when p_status = 'confirmed' then o.status = 'requested'
    when p_status = 'shipped' then o.status = 'confirmed'
    when p_status = 'delivered' then o.status = 'shipped'
    when p_status = 'completed' then o.status = 'delivered'
    when p_status = 'cancelled' then o.status in ('requested', 'confirmed', 'shipped')
    else false end;
  if not v_ok then raise exception 'an order that is % cannot become % (by the %)', o.status, p_status, v_by; end if;

  if p_status = 'confirmed' and not o.stock_taken then
    for l in select * from jsonb_array_elements(o.lines) where value ? 'product_id' loop
      update products set stock_qty = stock_qty - (l ->> 'qty')::numeric
       where id = (l ->> 'product_id')::uuid and stock_qty is not null;
      if exists (select 1 from products where id = (l ->> 'product_id')::uuid and stock_qty < 0) then
        raise exception 'not enough % in stock to confirm this order', l ->> 'name';
      end if;
    end loop;
    o.stock_taken := true;
  elsif p_status = 'cancelled' and o.stock_taken then
    for l in select * from jsonb_array_elements(o.lines) where value ? 'product_id' loop
      update products set stock_qty = stock_qty + (l ->> 'qty')::numeric where id = (l ->> 'product_id')::uuid and stock_qty is not null;
    end loop;
    o.stock_taken := false;
  end if;

  update sales_orders set status = p_status, stock_taken = o.stock_taken, updated_at = now(),
         history = history || jsonb_build_array(jsonb_build_object('status', p_status, 'at', now(), 'by', v_by, 'note', left(coalesce(p_note, ''), 500)))
   where id = o.id returning * into o;
  if p_status = 'cancelled' then update invoices set status = 'void' where order_id = o.id and status = 'open'; end if;

  v_seller := public.sender_name(o.seller_account_id);
  perform public.crm_note(o.seller_account_id, o.customer_id, 'Order #' || o.order_no || ' → ' || p_status || coalesce(' — ' || nullif(btrim(p_note), ''), ''));
  if v_by = 'seller' then
    perform public.notify(o.buyer_account_id, 'order', 'Order #' || o.order_no || ' from ' || v_seller || ' is ' || p_status, coalesce(p_note, ''), '/app/market?tab=orders');
    perform public.order_email(o, 'Order #' || o.order_no || ' is ' || p_status,
      v_seller || ' updated your order #' || o.order_no || ': ' || upper(p_status) || '.' || coalesce(E'\n\n' || nullif(btrim(p_note), ''), '') ||
      E'\n\n' || public.order_lines_text(o.lines, o.currency) || E'\n\nTotal ' || o.total || ' ' || o.currency);
    if p_status = 'shipped' then
      for s in select id from subscribers where account_id = o.seller_account_id and lower(email) = lower(o.buyer_email) and status = 'confirmed' loop
        perform public.start_runs(o.seller_account_id, s.id, 'order_shipped', 'order:' || o.id);
      end loop;
    end if;
  else
    perform public.notify(o.seller_account_id, 'order', 'Order #' || o.order_no || ' was cancelled by the buyer', coalesce(p_note, ''), null);
  end if;
  return to_jsonb(o);
end $$;

create or replace function public.issue_invoice(p_order uuid, p_due_days int default 14, p_notes text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare o sales_orders; i invoices;
begin
  select * into o from sales_orders where id = p_order and seller_account_id = auth.uid() for update;
  if o.id is null then raise exception 'not your order' using errcode = '42501'; end if;
  if o.status = 'cancelled' then raise exception 'a cancelled order cannot be invoiced'; end if;
  select * into i from invoices where order_id = o.id and status <> 'void';
  if i.id is not null then return to_jsonb(i); end if;
  insert into invoices (seller_account_id, order_id, invoice_no, seller_name, buyer_name, buyer_email, lines, total, currency, notes, due_date)
  values (auth.uid(), o.id, coalesce((select max(invoice_no) from invoices where seller_account_id = auth.uid()), 0) + 1, public.sender_name(auth.uid()),
          o.buyer_name, o.buyer_email, o.lines, o.total, o.currency, left(coalesce(p_notes, ''), 2000), current_date + greatest(0, least(coalesce(p_due_days, 14), 120)))
  returning * into i;
  update sales_orders set payment_status = 'invoiced', updated_at = now() where id = o.id;
  perform public.notify(o.buyer_account_id, 'invoice', 'Invoice INV-' || lpad(i.invoice_no::text, 4, '0') || ' from ' || i.seller_name, 'Due ' || i.due_date || ' — ' || i.total || ' ' || i.currency, '/app/market?tab=orders');
  perform public.order_email(o, 'Invoice INV-' || lpad(i.invoice_no::text, 4, '0') || ' from ' || i.seller_name,
    'Invoice INV-' || lpad(i.invoice_no::text, 4, '0') || ' for order #' || o.order_no || E'\n\n' || public.order_lines_text(i.lines, i.currency) ||
    E'\n\nTotal due ' || i.total || ' ' || i.currency || ' by ' || to_char(i.due_date, 'DD Mon YYYY') || coalesce(E'\n\n' || nullif(btrim(i.notes), ''), '') ||
    E'\n\nPay by the method agreed with ' || i.seller_name || '; they will mark the invoice paid.');
  perform public.crm_note(o.seller_account_id, o.customer_id, 'Invoice INV-' || lpad(i.invoice_no::text, 4, '0') || ' issued, due ' || i.due_date);
  return to_jsonb(i);
end $$;

create or replace function public.mark_invoice_paid(p_invoice uuid, p_method text, p_ref text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare i invoices; o sales_orders;
begin
  select * into i from invoices where id = p_invoice and seller_account_id = auth.uid() for update;
  if i.id is null then raise exception 'not your invoice' using errcode = '42501'; end if;
  if i.status = 'paid' then return to_jsonb(i); end if;
  if i.status = 'void' then raise exception 'this invoice was voided'; end if;
  update invoices set status = 'paid', paid_at = now(), payment_method = p_method, payment_ref = left(coalesce(p_ref, ''), 200) where id = i.id returning * into i;
  update sales_orders set payment_status = 'paid', updated_at = now() where id = i.order_id returning * into o;
  perform public.order_email(o, 'Payment received — INV-' || lpad(i.invoice_no::text, 4, '0'),
    i.seller_name || ' recorded your payment of ' || i.total || ' ' || i.currency || ' (' || replace(p_method, '_', ' ') || E'). Thank you.');
  perform public.crm_note(o.seller_account_id, o.customer_id, 'INV-' || lpad(i.invoice_no::text, 4, '0') || ' paid (' || p_method || ')');
  return to_jsonb(i);
end $$;

/* ---------------------------------------------------------------- feed: promote + contact seller */

alter table public.feed_posts add column if not exists product_id uuid references public.products (id) on delete set null;

create or replace function public.promote_product(p_product uuid, p_text text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p products; v_post uuid;
begin
  select * into p from products where id = p_product and account_id = auth.uid();
  if p.id is null then raise exception 'not your product' using errcode = '42501'; end if;
  if p.status <> 'published' then raise exception 'publish the product before promoting it'; end if;
  if length(btrim(coalesce(p_text, ''))) < 3 then raise exception 'say something about it'; end if;
  if (select count(*) from feed_posts where product_id is not null and author_id = p.seller_profile_id and created_at > now() - interval '1 day') >= 5 then
    raise exception 'up to 5 product posts a day — keep the Feed useful';
  end if;
  insert into feed_posts (author_id, post_type, persona_scope, title, content, media_url, product_id)
  values (p.seller_profile_id, 'update', 'all', p.name, left(btrim(p_text), 2000), p.image_urls[1], p.id)
  returning id into v_post;
  return jsonb_build_object('postId', v_post);
end $$;

-- "Contact seller" from a Feed post, product or profile: a lead in the seller's CRM.
create or replace function public.contact_seller(p_message text, p_product uuid default null, p_profile uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_seller uuid; v_name text; v_email text; v_contact uuid; v_what text;
begin
  if auth.uid() is null then raise exception 'sign in to contact a seller' using errcode = '42501'; end if;
  if length(btrim(coalesce(p_message, ''))) < 5 then raise exception 'write a short message'; end if;
  if p_product is not null then select account_id, name into v_seller, v_what from products where id = p_product and status = 'published';
  elsif p_profile is not null then select user_id into v_seller from accounts where profile_id = p_profile;
  end if;
  if v_seller is null then raise exception 'that seller is not on Auctum yet'; end if;
  if v_seller = auth.uid() then raise exception 'that is you'; end if;
  if (select count(*) from crm_activities a join crm_contacts c on c.id = a.contact_id
       where c.auctum_account_id = auth.uid() and a.body like 'Enquiry%' and a.created_at > now() - interval '1 day') >= 20 then
    raise exception 'too many enquiries today — try again tomorrow';
  end if;
  select coalesce(nullif(a.business_name, ''), a.display_name), u.email into v_name, v_email from accounts a join auth.users u on u.id = a.user_id where a.user_id = auth.uid();
  v_contact := public.crm_contact_for(v_seller, auth.uid(), v_name, v_email, null, 'lead');
  perform public.crm_note(v_seller, v_contact, 'Enquiry' || coalesce(' about ' || v_what, '') || ': ' || btrim(p_message));
  perform public.notify(v_seller, 'lead', coalesce(v_name, 'Someone') || ' is interested' || coalesce(' in ' || v_what, ''), btrim(p_message), null);
  return jsonb_build_object('sent', true);
end $$;

revoke all on function public.crm_contact_for(uuid, uuid, text, text, text, text), public.crm_note(uuid, uuid, text), public.order_email(sales_orders, text, text),
  public.price_lines(jsonb), public.next_order_no(uuid) from public, anon, authenticated;
revoke all on function public.place_order(jsonb, text, text, text), public.create_sales_order(uuid, jsonb, text, text), public.advance_sales_order(uuid, text, text),
  public.issue_invoice(uuid, int, text), public.mark_invoice_paid(uuid, text, text), public.promote_product(uuid, text), public.contact_seller(text, uuid, uuid) from public, anon;
grant execute on function public.place_order(jsonb, text, text, text), public.create_sales_order(uuid, jsonb, text, text), public.advance_sales_order(uuid, text, text),
  public.issue_invoice(uuid, int, text), public.mark_invoice_paid(uuid, text, text), public.promote_product(uuid, text), public.contact_seller(text, uuid, uuid) to authenticated;

/* ---------------------------------------------------------------- open-source registry */

insert into public.integrations (slug, repo, url, stars, license, stack, personas, primitive, pairing_stack, integration_idea, risk, tool_slugs)
select * from (values
  ('mercur', 'mercurjs/mercur', 'https://github.com/mercurjs/mercur', 1863, 'MIT', 'TypeScript (Medusa)', array['farmer', 'roaster', 'shop']::text[], 'biz', 'market', 'Multi-vendor marketplace pattern: every member is a vendor with their own products, orders and storefront on one shared market (vendor panel → products → Market and Feed).', 'MIT — reimplemented natively on Supabase; no Medusa server to run.', array['farm-products', 'roaster-products', 'online-store']::text[]),
  ('invoiceninja', 'invoiceninja/invoiceninja', 'https://github.com/invoiceninja/invoiceninja', 10311, 'Elastic-2.0 (source-available)', 'PHP (Laravel)', array['farmer', 'roaster', 'shop']::text[], 'biz', 'biz', 'Order to numbered invoice to recorded payment, with client emails at each step.', 'Source-available licence — pattern only, no code copied.', array['farm-orders', 'sales-orders', 'online-store']::text[]),
  ('crater', 'crater-invoice-inc/crater', 'https://github.com/crater-invoice-inc/crater', 8352, 'AGPL-3.0', 'PHP (Laravel) + Vue', array['farmer', 'roaster', 'shop']::text[], 'biz', 'biz', 'Small-business invoicing: per-seller numbering, due dates, offline payment methods, printable invoices.', 'AGPL — reimplemented natively.', array['farm-orders', 'sales-orders']::text[]),
  ('inventree', 'inventree/InvenTree', 'https://github.com/inventree/InvenTree', 7743, 'MIT', 'Python (Django)', array['shop', 'roaster']::text[], 'biz', 'biz', 'Supplier parts and purchase history: who you buy from, what and how often — reorder at today''s prices.', 'MIT — pattern reimplemented.', array['vendors']::text[]),
  ('chatwoot', 'chatwoot/chatwoot', 'https://github.com/chatwoot/chatwoot', 38089, 'MIT (core)', 'Ruby on Rails + Vue', array['farmer', 'roaster', 'shop']::text[], 'feed', 'biz', 'Conversation-to-contact capture: a message from a Feed post or product becomes a lead in the seller''s CRM, with a notification.', 'MIT core — pattern only.', array['buyers-crm', 'roaster-customer-feed', 'customer-feed']::text[]),
  ('spree', 'spree/spree', 'https://github.com/spree/spree', 15771, 'BSD-3-Clause', 'Ruby on Rails', array['shop', 'roaster']::text[], 'market', 'market', 'B2B and wholesale conventions: minimum order quantities, one order per seller, buyer account with order and invoice history.', 'BSD — pattern only.', array['online-store', 'roaster-products']::text[])
) v(slug, repo, url, stars, license, stack, personas, primitive, pairing_stack, integration_idea, risk, tool_slugs)
where not exists (select 1 from public.integrations i where i.slug = v.slug);

commit;

notify pgrst, 'reload schema';
