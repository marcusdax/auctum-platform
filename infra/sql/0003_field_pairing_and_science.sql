-- AUCTUM Platform — Sprint Next: Persona-Scoped Field Pairing, Bidirectional Device Inbox,
-- Insert-Only Scientific Evaluation Ledger, and Margin Shield VaR Snapshots.
-- Preserves all 0001/0002 house rules: RLS on every table with tenant_id,
-- numeric(14,4) money, bigint grams, zero polymorphic FKs, insert-only audit trails.

create table if not exists pairing_code (
  id uuid primary key,
  tenant_id uuid not null references tenant(id),
  code_hash char(64) not null unique,
  issued_by_actor_id text not null,
  issued_by_persona text not null check (issued_by_persona in (
    'steward_admin', 'compliance', 'qc', 'ops', 'finance', 'collector', 'roaster', 'farmer'
  )),
  actor_role text not null check (actor_role in ('collector', 'auditor', 'qc', 'logistics', 'finance')),
  allowed_modes text[] not null,
  region_shard text not null,
  device_label text not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  consumed_by_device_id uuid references device(id),
  created_at timestamptz not null default now()
);

alter table device
  add column if not exists actor_role text not null default 'collector'
    check (actor_role in ('collector', 'auditor', 'qc', 'logistics', 'finance')),
  add column if not exists allowed_modes text[] not null default array['PLOT_WALK', 'HARVEST']::text[],
  add column if not exists region_shard text not null default 'vn-central-highlands',
  add column if not exists key_attestation_level text not null default 'keystore'
    check (key_attestation_level in ('strongbox', 'tee', 'keystore', 'webcrypto', 'software')),
  add column if not exists last_heartbeat_at timestamptz,
  add column if not exists last_sync_latency_ms integer check (last_sync_latency_ms is null or last_sync_latency_ms >= 0),
  add column if not exists outbox_pending_count integer not null default 0 check (outbox_pending_count >= 0),
  add column if not exists model_manifest_sha256 char(64);

create table if not exists device_inbox (
  id uuid primary key,
  tenant_id uuid not null references tenant(id),
  device_id uuid not null references device(id),
  topic text not null check (topic in (
    'register.updated.v1',
    'lot.decided.v1',
    'model.manifest.v1',
    'booking.manifest.v1',
    'device.revoked.v1'
  )),
  payload jsonb not null,
  payload_sha256 char(64) not null,
  issued_by_actor_id text not null,
  created_at timestamptz not null default now(),
  acked_at timestamptz
);

create index if not exists idx_device_inbox_pending
  on device_inbox (tenant_id, device_id, created_at)
  where acked_at is null;

-- Insert-only scientific evaluation ledger (strictly zero polymorphic FKs: lot_id XOR plot_id)
create table if not exists science_evaluation (
  id uuid primary key,
  tenant_id uuid not null references tenant(id),
  lot_id text references lot(id),
  plot_id text references plot(id),
  engine text not null check (engine in (
    'gab_shelflife_ota',
    'speclab_ftnir',
    'canopy_sar_optical',
    'dual_sided_green_grade'
  )),
  formula_version text not null,
  advisory_only boolean not null default true,
  verdict text not null,
  reason_code text not null,
  reason text not null,
  remedy text not null,
  working jsonb not null,
  payload_sha256 char(64) not null,
  evaluated_by_actor_id text not null,
  evaluated_at timestamptz not null default now(),
  constraint chk_science_subject_xor check ((lot_id is null) <> (plot_id is null))
);

create table if not exists margin_stress_snapshot (
  id uuid primary key,
  tenant_id uuid not null references tenant(id),
  book_name text not null,
  total_net_g bigint not null check (total_net_g > 0),
  ice_cents_per_lb numeric(10,4) not null,
  shock_cents_per_lb numeric(10,4) not null,
  hedge_coverage_pct numeric(7,4) not null check (hedge_coverage_pct >= 0 and hedge_coverage_pct <= 100),
  unhedged_pnl_usd numeric(14,4) not null,
  estimated_margin_call_usd numeric(14,4) not null check (estimated_margin_call_usd >= 0),
  floor_headroom_usd_lb numeric(14,4) not null,
  recommended_instrument text not null check (recommended_instrument in (
    'FIXED_FORWARD', 'ICE_FUTURES_HEDGE', 'CALL_OPTION_COLLAR'
  )),
  risk_status text not null check (risk_status in ('CONTAINED', 'WATCH', 'ACTION_REQUIRED')),
  working jsonb not null,
  created_by_actor_id text not null,
  created_at timestamptz not null default now()
);

-- Row-Level Security on EVERY new tenant-scoped table
alter table pairing_code enable row level security;
create policy pairing_code_tenant on pairing_code
  using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table device_inbox enable row level security;
create policy device_inbox_tenant on device_inbox
  using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table science_evaluation enable row level security;
create policy science_evaluation_tenant on science_evaluation
  using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table margin_stress_snapshot enable row level security;
create policy margin_stress_snapshot_tenant on margin_stress_snapshot
  using (tenant_id = current_setting('app.tenant_id', true)::uuid);
