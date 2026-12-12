-- AUCTUM Platform — Sprint Logistics-1: Global Shipping & Logistics Control Tower
-- Preserves all AUCTUM house rules:
--   1. Row-Level Security (RLS) on every tenant-scoped table
--   2. Money as numeric(14,4) (never float), weights as integer grams (bigint)
--   3. Zero polymorphic foreign keys (explicit nullable FKs + XOR CHECK)
--   4. Insert-only audit / evaluation / compliance tables

create table if not exists shipment_voyage (
  id uuid primary key,
  tenant_id uuid not null references tenant(id),
  container_id text references container(id),
  iso6346 text not null,
  incoterm_2020 text not null check (incoterm_2020 in (
    'EXW', 'FCA', 'FAS', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP'
  )),
  transport_mode text not null check (transport_mode in (
    'OCEAN_FCL', 'OCEAN_LCL', 'AIR_CARGO', 'RAIL_INTERMODAL', 'ROAD_DRAYAGE'
  )),
  origin_unlocode char(5) not null,
  destination_unlocode char(5) not null,
  routing_scenario text not null check (routing_scenario in (
    'BASELINE_SUEZ', 'RED_SEA_CAPE_DIVERSION', 'PANAMA_DRAFT_CAP', 'PORT_STRIKE_REROUTE', 'AIR_EXPRESS'
  )),
  net_weight_g bigint not null check (net_weight_g > 0),
  fob_value_usd numeric(14,4) not null check (fob_value_usd >= 0),
  total_landed_cost_usd numeric(14,4) not null check (total_landed_cost_usd >= 0),
  working_capital_carry_usd numeric(14,4) not null check (working_capital_carry_usd >= 0),
  landed_cost_per_lb_usd numeric(14,4) not null check (landed_cost_per_lb_usd >= 0),
  formula_version text not null,
  working jsonb not null,
  created_by_actor_id text not null,
  created_at timestamptz not null default now()
);

create table if not exists demurrage_ledger_event (
  id uuid primary key,
  tenant_id uuid not null references tenant(id),
  voyage_id uuid references shipment_voyage(id),
  iso6346 text not null,
  port_unlocode char(5) not null,
  clock_kind text not null check (clock_kind in ('DEMURRAGE', 'DETENTION', 'CHASSIS_SPLIT')),
  free_days_granted integer not null check (free_days_granted >= 0),
  days_elapsed integer not null check (days_elapsed >= 0),
  accrued_usd numeric(14,4) not null check (accrued_usd >= 0),
  projected_7d_usd numeric(14,4) not null check (projected_7d_usd >= 0),
  projected_14d_usd numeric(14,4) not null check (projected_14d_usd >= 0),
  risk_tier text not null check (risk_tier in ('ON_TRACK', 'WARNING_48H', 'BREACHED_ESCALATE')),
  reason_code text not null,
  reason text not null,
  remedy text not null,
  working jsonb not null,
  recorded_by_actor_id text not null,
  recorded_at timestamptz not null default now()
);

create index if not exists idx_demurrage_ledger_tenant_voyage
  on demurrage_ledger_event (tenant_id, iso6346, recorded_at desc);

-- Insert-only customs & advance manifest compliance gate (zero polymorphic FKs: container_id XOR lot_id)
create table if not exists customs_clearance_check (
  id uuid primary key,
  tenant_id uuid not null references tenant(id),
  container_id text references container(id),
  lot_id text references lot(id),
  corridor_jurisdiction text not null check (corridor_jurisdiction in ('EU', 'US', 'UK', 'JP', 'CH')),
  hs_code text not null,
  regime_code text not null check (regime_code in (
    'ISF_10_2', 'EU_ICS2_ENS', 'EUDR_TRACES_DDS', 'UCP_600_LC',
    'EVFTA_REX', 'FDA_PRIOR_NOTICE', 'OFAC_SANCTIONS', 'OTA_EU_2023_915'
  )),
  advisory_only boolean not null default true,
  verdict text not null check (verdict in ('CLEAR_TO_LOAD', 'ACTION_REQUIRED', 'COMPLIANCE_HOLD')),
  reason_code text not null,
  reason text not null,
  remedy text not null,
  working jsonb not null,
  payload_sha256 char(64) not null,
  reviewed_by_actor_id text not null,
  reviewed_at timestamptz not null default now(),
  constraint chk_customs_subject_xor check ((container_id is null) <> (lot_id is null))
);

-- Insert-only GLEC Framework v3 / ISO 14083 Scope 3 & EU ETS Maritime audit table
create table if not exists carbon_ets_audit (
  id uuid primary key,
  tenant_id uuid not null references tenant(id),
  voyage_id uuid references shipment_voyage(id),
  corridor_code text not null,
  fuel_class text not null check (fuel_class in ('VLSFO', 'BIO_METHANOL', 'LNG', 'JET_A1', 'DIESEL_EURO6', 'ELECTRIC_RAIL')),
  distance_km numeric(10,2) not null check (distance_km > 0),
  net_weight_g bigint not null check (net_weight_g > 0),
  wtw_kg_co2e numeric(14,4) not null check (wtw_kg_co2e >= 0),
  ttw_kg_co2e numeric(14,4) not null check (ttw_kg_co2e >= 0),
  eu_ets_surcharge_usd numeric(14,4) not null check (eu_ets_surcharge_usd >= 0),
  fueleu_penalty_usd numeric(14,4) not null check (fueleu_penalty_usd >= 0),
  formula_version text not null,
  working jsonb not null,
  payload_sha256 char(64) not null,
  evaluated_by_actor_id text not null,
  evaluated_at timestamptz not null default now()
);

-- Row-Level Security on EVERY new tenant-scoped table
alter table shipment_voyage enable row level security;
create policy shipment_voyage_tenant on shipment_voyage
  using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table demurrage_ledger_event enable row level security;
create policy demurrage_ledger_event_tenant on demurrage_ledger_event
  using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table customs_clearance_check enable row level security;
create policy customs_clearance_check_tenant on customs_clearance_check
  using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table carbon_ets_audit enable row level security;
create policy carbon_ets_audit_tenant on carbon_ets_audit
  using (tenant_id = current_setting('app.tenant_id', true)::uuid);
