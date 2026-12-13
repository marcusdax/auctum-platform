-- AUCTUM Platform — Sprint Maritime Tracking: Vessel Voyages, Automated Port Arrival Logs & Operator-Sealed Sightings
-- Adheres to all AUCTUM house rules:
--   1. RLS on every tenant-scoped table
--   2. Money as numeric(14,4), weights as integer grams (bigint)
--   3. Zero polymorphic foreign keys (explicit nullable FKs + XOR CHECK)
--   4. Insert-only audit, arrival log, and sighting event logs

create table if not exists vessel_voyage_target (
  id uuid primary key,
  tenant_id uuid not null references tenant(id),
  container_id text references container(id),
  iso6346 char(11) not null,
  master_bl text,
  carrier_code text not null,
  vessel_name text not null,
  imo_number char(7),
  mmsi_number char(9),
  origin_unlocode char(5) not null,
  destination_unlocode char(5) not null,
  planned_eta timestamptz not null,
  observed_eta timestamptz,
  milestone_status text not null check (milestone_status in (
    'GATE_OUT_ORIGIN', 'LOADED_ON_BOARD', 'IN_TRANSIT', 'AT_ANCHOR', 'BERTHED', 'DISCHARGED', 'EMPTY_RETURNED'
  )),
  working jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists maritime_sighting_event (
  id uuid primary key,
  tenant_id uuid not null references tenant(id),
  voyage_id uuid references vessel_voyage_target(id),
  container_id text references container(id),
  lot_id text references lot(id),
  iso6346 char(11) not null,
  imo_number char(7),
  mmsi_number char(9),
  provider_source text not null,
  milestone_status text not null,
  eta_delta_hours integer not null,
  computed_risk_tier text not null check (computed_risk_tier in ('ON_TRACK', 'WARNING_48H', 'BREACHED_ESCALATE')),
  formula_version text not null,
  payload_sha256 char(64) not null,
  working jsonb not null,
  recorded_by_actor_id text not null,
  recorded_at timestamptz not null default now(),
  constraint chk_maritime_sighting_xor check ((container_id is null) <> (lot_id is null))
);

create table if not exists port_arrival_log (
  id uuid primary key,
  tenant_id uuid not null references tenant(id),
  voyage_id uuid references vessel_voyage_target(id),
  container_id text not null references container(id),
  iso6346 char(11) not null,
  port_unlocode char(5) not null,
  event_type text not null check (event_type in (
    'EXPECTED_ARRIVAL', 'PILOT_BOARDED', 'BERTHED', 'DISCHARGED', 'CUSTOMS_RELEASED'
  )),
  planned_eta timestamptz not null,
  observed_eta_or_ata timestamptz not null,
  delay_hours integer not null,
  free_days_allocated integer not null,
  risk_tier text not null check (risk_tier in ('ON_TRACK', 'WARNING_48H', 'BREACHED_ESCALATE')),
  estimated_demurrage_usd numeric(14,4) not null,
  projected_7d_usd numeric(14,4) not null,
  adapter_mode text not null,
  payload_sha256 char(64) not null,
  working jsonb not null,
  recorded_at timestamptz not null default now()
);

create index if not exists idx_maritime_sighting_tenant_iso
  on maritime_sighting_event (tenant_id, iso6346, recorded_at desc);

create index if not exists idx_port_arrival_log_tenant_iso
  on port_arrival_log (tenant_id, iso6346, recorded_at desc);

-- RLS
alter table vessel_voyage_target enable row level security;
create policy vessel_voyage_target_tenant on vessel_voyage_target
  using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table maritime_sighting_event enable row level security;
create policy maritime_sighting_event_tenant on maritime_sighting_event
  using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table port_arrival_log enable row level security;
create policy port_arrival_log_tenant on port_arrival_log
  using (tenant_id = current_setting('app.tenant_id', true)::uuid);
