-- Satellite crop view (OpenFarm "partly built" item #2): an NDVI reading per plot from Sentinel-2,
-- via the satellite-ndvi edge function. Admin-key-ready — the function reads
-- SENTINEL_HUB_CLIENT_ID/SENTINEL_HUB_CLIENT_SECRET through _shared/settings.ts (function secret,
-- else Settings -> Platform Keys) and answers 503 "not configured" until an admin sets them; no
-- fabricated reading is ever returned.
begin;

create table if not exists public.ndvi_readings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid,
  plot_id uuid not null references public.plots (id) on delete cascade,
  ndvi_mean numeric not null,
  ndvi_min numeric,
  ndvi_max numeric,
  cloud_pct numeric,
  scene_date date,
  created_at timestamptz not null default now()
);
create index if not exists ndvi_readings_plot on public.ndvi_readings (plot_id, created_at desc);
alter table public.ndvi_readings enable row level security;
drop policy if exists ndvi_readings_local_read on public.ndvi_readings;
create policy ndvi_readings_local_read on public.ndvi_readings for select to anon, authenticated using (true);
drop policy if exists ndvi_readings_local_insert on public.ndvi_readings;
create policy ndvi_readings_local_insert on public.ndvi_readings for insert to anon, authenticated with check (true);

update public.tools set description = 'Live 7-day weather, growing-degree days, soil profile and a satellite vegetation reading for each of your plots.'
  where slug = 'field-intelligence';

commit;

notify pgrst, 'reload schema';
