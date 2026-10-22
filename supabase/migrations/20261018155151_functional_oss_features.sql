-- Functional tables backing the OSS-pattern features (farmOS/ODK capture, Artisan recipes,
-- Trillian anchoring, OFN/Foodsoft commits, Odoo-style ops, Kolibri progress, HumHub social, OFF scans)

-- farmOS pattern: plots with geolocation
create table if not exists public.plots (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id) on delete cascade,
  name text not null,
  geo_lat numeric(9,5),
  geo_lng numeric(9,5),
  altitude_m int,
  area_ha numeric(8,2),
  variety text,
  created_at timestamptz default now()
);

-- ODK Collect pattern: offline-capable field capture records
create table if not exists public.harvest_logs (
  id uuid primary key default gen_random_uuid(),
  plot_id uuid references public.plots(id) on delete cascade,
  owner_id uuid references public.profiles(id) on delete cascade,
  harvest_date date default current_date,
  weight_kg numeric(10,2),
  moisture_pct numeric(4,1),
  brix numeric(4,1),
  ph numeric(3,1),
  temp_c numeric(4,1),
  note text,
  synced boolean default true,        -- offline queue synced flag
  hash text,                          -- anchored into the ledger on insert
  created_at timestamptz default now()
);

-- farmOS agronomy scorecards per plot
create table if not exists public.plot_scores (
  id uuid primary key default gen_random_uuid(),
  plot_id uuid references public.plots(id) on delete cascade,
  dimension text not null,            -- soil / canopy / cherry ripeness / processing discipline
  score numeric(4,2) check (score between 0 and 10),
  scored_at timestamptz default now()
);

-- Artisan pattern: immutable versioned recipes with hash chain
create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id) on delete cascade,
  lot_id uuid references public.lots(id),
  name text not null,
  created_at timestamptz default now()
);
create table if not exists public.recipe_versions (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid references public.recipes(id) on delete cascade,
  version int not null,
  charge_temp_c numeric(5,1),
  drop_temp_c numeric(5,1),
  duration_s int,
  curve jsonb default '[]',           -- [{t, temp}] roast curve points
  notes text,
  hash text, prev_hash text,
  created_at timestamptz default now(),
  unique(recipe_id, version)
);

-- Distiller/shop license compliance records
create table if not exists public.license_records (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles(id) on delete cascade,
  license_type text not null,         -- e.g. 'DSP spirits', 'food service', 'retail'
  jurisdiction text,
  license_number text,
  expires_at date,
  status text default 'active' check (status in ('active','expiring','lapsed')),
  created_at timestamptz default now()
);

-- OFN/Foodsoft pattern: group-buy commitments (order-cycle aggregation)
create table if not exists public.group_buy_commits (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid references public.listings(id) on delete cascade,
  buyer_id uuid references public.profiles(id),
  quantity_kg numeric(10,2) not null,
  created_at timestamptz default now()
);

-- Open Food Facts pattern: scan events power "verified N times today"
create table if not exists public.scan_events (
  id uuid primary key default gen_random_uuid(),
  qr_code text,                       -- listing qr_code token
  listing_id uuid references public.listings(id),
  scanned_at timestamptz default now()
);

-- Tip the Farmer intents on mobile-money rails
create table if not exists public.tips (
  id uuid primary key default gen_random_uuid(),
  from_profile_id uuid references public.profiles(id),
  to_profile_id uuid references public.profiles(id),
  amount_usd numeric(8,2) not null,
  rail text check (rail in ('momo','zalopay','mpesa','telebirr')),
  created_at timestamptz default now()
);

-- RLS
alter table public.plots enable row level security;
alter table public.harvest_logs enable row level security;
alter table public.plot_scores enable row level security;
alter table public.recipes enable row level security;
alter table public.recipe_versions enable row level security;
alter table public.license_records enable row level security;
alter table public.group_buy_commits enable row level security;
alter table public.scan_events enable row level security;
alter table public.tips enable row level security;

create policy "public read plots" on public.plots for select using (true);
create policy "write plots" on public.plots for insert with check (true);
create policy "public read harvest" on public.harvest_logs for select using (true);
create policy "write harvest" on public.harvest_logs for insert with check (true);
create policy "public read plot_scores" on public.plot_scores for select using (true);
create policy "write plot_scores" on public.plot_scores for insert with check (true);
create policy "public read recipes" on public.recipes for select using (true);
create policy "write recipes" on public.recipes for insert with check (true);
create policy "public read recipe_versions" on public.recipe_versions for select using (true);
create policy "write recipe_versions" on public.recipe_versions for insert with check (true);
create policy "public read licenses" on public.license_records for select using (true);
create policy "write licenses" on public.license_records for insert with check (true);
create policy "public read commits" on public.group_buy_commits for select using (true);
create policy "write commits" on public.group_buy_commits for insert with check (true);
create policy "public read scans" on public.scan_events for select using (true);
create policy "write scans" on public.scan_events for insert with check (true);
create policy "public read tips" on public.tips for select using (true);
create policy "write tips" on public.tips for insert with check (true);;
