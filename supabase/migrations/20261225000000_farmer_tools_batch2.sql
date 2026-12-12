-- Four more farmer tools, already entitled in src/lib/plans.ts (farmer_free features) but not
-- yet registered or backed by real tables: field-intelligence, farm-management, sensor-monitor,
-- eudr-compliance (shown to farmers as "Export Readiness" — no EUDR/DDS/polygon jargon in the
-- farmer-facing UI, per docs/eudr-compliance-concept.md §1).
--
-- field-intelligence and eudr-compliance need no new tables: field-intelligence reads Open-Meteo
-- and SoilGrids live by plot coordinates (no persistence), and eudr-compliance reads the plots
-- table's existing geo_lat/geo_lng/boundary/capture_method/area_ha columns (already shipped by
-- the PlotWalk feature) plus profiles for the export-record header.
begin;

create table if not exists public.farm_activities (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid,
  plot_id uuid references public.plots (id) on delete set null,
  title text not null,
  category text not null default 'other' check (category in ('planting', 'pruning', 'fertilizing', 'pest_control', 'harvest', 'irrigation', 'other')),
  due_date date,
  completed_at timestamptz,
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists farm_activities_owner on public.farm_activities (owner_id, created_at desc);
alter table public.farm_activities enable row level security;
drop policy if exists farm_activities_local_read on public.farm_activities;
create policy farm_activities_local_read on public.farm_activities for select to anon, authenticated using (true);
drop policy if exists farm_activities_local_insert on public.farm_activities;
create policy farm_activities_local_insert on public.farm_activities for insert to anon, authenticated with check (true);
drop policy if exists farm_activities_local_update on public.farm_activities;
create policy farm_activities_local_update on public.farm_activities for update to anon, authenticated using (true) with check (true);

-- one row per (owner, checklist item) — an organic-certification readiness checklist (LiteFarm
-- pattern); the item set is a fixed, versioned list the client knows, not stored row-by-row here
create table if not exists public.farm_cert_checks (
  owner_id uuid not null,
  item_key text not null,
  done boolean not null default false,
  done_at timestamptz,
  primary key (owner_id, item_key)
);
alter table public.farm_cert_checks enable row level security;
drop policy if exists farm_cert_checks_local_read on public.farm_cert_checks;
create policy farm_cert_checks_local_read on public.farm_cert_checks for select to anon, authenticated using (true);
drop policy if exists farm_cert_checks_local_upsert on public.farm_cert_checks;
create policy farm_cert_checks_local_upsert on public.farm_cert_checks for insert to anon, authenticated with check (true);
drop policy if exists farm_cert_checks_local_update on public.farm_cert_checks;
create policy farm_cert_checks_local_update on public.farm_cert_checks for update to anon, authenticated using (true) with check (true);

create table if not exists public.sensor_readings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid,
  plot_id uuid references public.plots (id) on delete set null,
  sensor_type text not null check (sensor_type in ('soil_moisture', 'soil_temp', 'air_temp', 'humidity', 'rainfall')),
  value numeric not null,
  unit text not null,
  note text,
  recorded_at timestamptz not null default now()
);
create index if not exists sensor_readings_owner on public.sensor_readings (owner_id, recorded_at desc);
alter table public.sensor_readings enable row level security;
drop policy if exists sensor_readings_local_read on public.sensor_readings;
create policy sensor_readings_local_read on public.sensor_readings for select to anon, authenticated using (true);
drop policy if exists sensor_readings_local_insert on public.sensor_readings;
create policy sensor_readings_local_insert on public.sensor_readings for insert to anon, authenticated with check (true);

insert into public.tools (slug, name, primitive, owner_tier, description) values
  ('field-intelligence', 'Field Intelligence', 'biz', 'farmer', 'Live 7-day weather, growing-degree days and soil profile for each of your plots.'),
  ('farm-management', 'Farm Activities', 'biz', 'farmer', 'Plan and track field work; an organic-certification readiness checklist.'),
  ('sensor-monitor', 'Sensor Readings', 'biz', 'farmer', 'Soil and weather readings from the field, with simple low/high flags.'),
  ('eudr-compliance', 'Export Readiness', 'biz', 'farmer', 'Export-record status for your plots, and a downloadable record — plain language, no acronyms.')
  on conflict (slug) do nothing;

update public.billing_plans set features = features ||
  array['tool:field-intelligence', 'tool:farm-management', 'tool:sensor-monitor', 'tool:eudr-compliance']::text[],
  updated_at = now()
  where code = 'farmer_free'
  and not (features @> array['tool:field-intelligence', 'tool:farm-management', 'tool:sensor-monitor', 'tool:eudr-compliance']::text[]);

commit;

notify pgrst, 'reload schema';
