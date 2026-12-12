-- AUCTUM Platform — Sprint 9 Hardening: 3-Tier Exception State Machine,
-- Blind Retained Sample Custody, Adaptive Supplier Scorecards, Key Rotation, & Passkeys
-- Additive migration preserving 0001 invariants (RLS on every table with tenant_id,
-- bigint grams, numeric(14,4) money, zero polymorphic FKs, segregation-of-duties check).

create table if not exists custody_exception (
  id text primary key,
  tenant_id uuid not null references tenant(id),
  lot_id text not null references lot(id),
  supplier_code text not null,
  tier integer not null check (tier in (1, 2, 3)),
  code text not null,
  title text not null,
  summary text not null,
  detected_by_actor_id text not null,
  detected_at timestamptz not null default now(),
  status text not null check (status in (
    'OPEN',
    'BLIND_PANEL_REQUIRED',
    'QUARANTINE_HOLD',
    'DISPOSED_RELEASED',
    'DISPOSED_SORT_CLEAN',
    'DISPOSED_DISCOUNT_ESCROW',
    'DISPOSED_REJECT_RETURN'
  )),
  sla_deadline_at timestamptz not null,
  blind_sample_ref text,
  reviewed_by_actor_id text,
  reviewed_at timestamptz,
  disposition_action text check (disposition_action in ('RELEASE', 'SORT_CLEAN', 'DISCOUNT_ESCROW', 'REJECT_RETURN')),
  reason text,
  remedy text,
  escrow_delta_usd numeric(14,4) not null default 0.0000,
  client_mutation_id text,
  constraint chk_segregated_reviewer check (
    reviewed_by_actor_id is null or lower(reviewed_by_actor_id) <> lower(detected_by_actor_id)
  )
);

create table if not exists retained_sample_pull (
  id text primary key,
  tenant_id uuid not null references tenant(id),
  lot_id text not null references lot(id),
  container_id text references container(id),
  seal_code text not null,
  panel_blind_code text not null unique,
  sample_weight_g bigint not null check (sample_weight_g > 0),
  storage_temp_c numeric(5,2) not null,
  relative_humidity_pct numeric(5,2) not null,
  pulled_by_actor_id text not null,
  pulled_at timestamptz not null default now()
);

create table if not exists supplier_scorecard (
  tenant_id uuid not null references tenant(id),
  supplier_code text not null,
  total_lots integer not null check (total_lots >= 0),
  tier1_count integer not null default 0 check (tier1_count >= 0),
  tier2_count integer not null default 0 check (tier2_count >= 0),
  tier3_count integer not null default 0 check (tier3_count >= 0),
  inspection_frequency_pct integer not null check (inspection_frequency_pct in (10, 50, 100)),
  hold_for_panel_required boolean not null default false,
  last_incident_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (tenant_id, supplier_code)
);

create table if not exists key_rotation_event (
  id uuid primary key,
  tenant_id uuid not null references tenant(id),
  device_id uuid not null references device(id),
  reason text not null check (reason in ('scheduled_rotation', 'suspected_compromise', 'device_decommissioned')),
  previous_key_sha256 char(64) not null,
  new_public_key_ed25519 text not null,
  new_public_key_mldsa text,
  rotated_by_actor_id text not null,
  rotated_at timestamptz not null default now()
);

create table if not exists passkey_credential (
  id uuid primary key,
  tenant_id uuid not null references tenant(id),
  actor_uid text not null,
  credential_id text not null unique,
  public_key_cose text not null,
  sign_count bigint not null default 0 check (sign_count >= 0),
  transports jsonb not null default '["internal","hybrid"]'::jsonb,
  created_at timestamptz not null default now()
);

-- Row-Level Security on EVERY Sprint 9 table
alter table custody_exception enable row level security;
create policy custody_exception_tenant on custody_exception using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table retained_sample_pull enable row level security;
create policy retained_sample_pull_tenant on retained_sample_pull using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table supplier_scorecard enable row level security;
create policy supplier_scorecard_tenant on supplier_scorecard using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table key_rotation_event enable row level security;
create policy key_rotation_event_tenant on key_rotation_event using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table passkey_credential enable row level security;
create policy passkey_credential_tenant on passkey_credential using (tenant_id = current_setting('app.tenant_id', true)::uuid);
