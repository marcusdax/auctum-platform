-- Shop persona tools
create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references public.profiles(id) on delete cascade,
  sku text not null,
  name text not null,
  category text default 'espresso',
  listing_id uuid references public.listings(id),
  cost_per_unit numeric(8,2) default 0,   -- green cost allocated per serving
  price numeric(8,2) not null,
  active boolean default true,
  created_at timestamptz default now(),
  unique(shop_id, sku)
);

create table if not exists public.loyalty_members (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references public.profiles(id) on delete cascade,
  customer_name text not null,
  points int default 0,
  tier text default 'brass' check (tier in ('brass','silver','gold')),
  joined_at timestamptz default now()
);
create table if not exists public.loyalty_events (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.loyalty_members(id) on delete cascade,
  kind text check (kind in ('accrue','redeem','adjust')),
  points int not null,
  note text,
  created_at timestamptz default now()
);

create table if not exists public.story_entries (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references public.profiles(id) on delete cascade,
  listing_id uuid references public.listings(id),
  title text not null,
  body text,
  published boolean default false,
  hash text, prev_hash text,
  created_at timestamptz default now()
);

-- Farmer persona tools
create table if not exists public.price_benchmarks (
  id uuid primary key default gen_random_uuid(),
  origin text not null,
  grade text not null,          -- e.g. 'Fine Robusta', 'Arabica washed'
  price_per_lb numeric(6,2) not null,
  source text,                  -- 'ledger' | 'ICO' | 'CEPEA'
  hash text,
  captured_at timestamptz default now()
);

create table if not exists public.farmer_payouts (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid references public.profiles(id) on delete cascade,
  kind text check (kind in ('floor','share','tip')),
  amount_usd numeric(10,2) not null,
  lb numeric(10,2),
  cup_score numeric(5,2),
  memo text,
  settled_at timestamptz default now()
);

-- Roaster persona tools
create table if not exists public.roaster_catalog_items (
  id uuid primary key default gen_random_uuid(),
  roaster_id uuid references public.profiles(id) on delete cascade,
  name text not null,
  lot_id uuid references public.lots(id),
  roast_level text,
  price_per_kg numeric(8,2),
  status text default 'active' check (status in ('active','draft','retired')),
  created_at timestamptz default now()
);

alter table public.menu_items enable row level security;
alter table public.loyalty_members enable row level security;
alter table public.loyalty_events enable row level security;
alter table public.story_entries enable row level security;
alter table public.price_benchmarks enable row level security;
alter table public.farmer_payouts enable row level security;
alter table public.roaster_catalog_items enable row level security;

create policy "public read menu_items" on public.menu_items for select using (true);
create policy "write menu_items" on public.menu_items for insert with check (true);
create policy "update menu_items" on public.menu_items for update using (true) with check (true);
create policy "public read loyalty_members" on public.loyalty_members for select using (true);
create policy "write loyalty_members" on public.loyalty_members for insert with check (true);
create policy "update loyalty_members" on public.loyalty_members for update using (true) with check (true);
create policy "public read loyalty_events" on public.loyalty_events for select using (true);
create policy "write loyalty_events" on public.loyalty_events for insert with check (true);
create policy "public read story_entries" on public.story_entries for select using (true);
create policy "write story_entries" on public.story_entries for insert with check (true);
create policy "update story_entries" on public.story_entries for update using (true) with check (true);
create policy "public read benchmarks" on public.price_benchmarks for select using (true);
create policy "write benchmarks" on public.price_benchmarks for insert with check (true);
create policy "public read payouts" on public.farmer_payouts for select using (true);
create policy "write payouts" on public.farmer_payouts for insert with check (true);
create policy "public read catalog" on public.roaster_catalog_items for select using (true);
create policy "write catalog" on public.roaster_catalog_items for insert with check (true);
create policy "update catalog" on public.roaster_catalog_items for update using (true) with check (true);;
