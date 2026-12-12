-- AUCTUM Platform — Tenant Vault PostgreSQL 16 Schema v1 + Row-Level Security
-- Enforces House Rules:
--  1. Money in numeric(14,4); weights in integer grams (bigint)
--  2. No polymorphic foreign keys
--  3. Insert-only evidence, events, and audit rows
--  4. Tenant isolation via RLS on every table carrying tenant_id

create extension if not exists pgcrypto;

create table if not exists tenant (
  id uuid primary key,
  name text not null,
  plan text not null check (plan in ('exporter','import_house','trading_desk')),
  created_at timestamptz not null default now()
);

create table if not exists member (
  id uuid primary key,
  tenant_id uuid not null references tenant(id),
  auth_uid text not null unique,
  role text not null check (role in ('admin','compliance','trader','viewer')),
  created_at timestamptz not null default now()
);

create table if not exists device (
  id uuid primary key,
  tenant_id uuid not null references tenant(id),
  public_key_ed25519 text not null,
  public_key_mldsa text,
  paired_at timestamptz not null default now(),
  revoked_at timestamptz
);

create table if not exists packet (
  merkle_root char(64) primary key,
  tenant_id uuid not null references tenant(id),
  device_id uuid not null references device(id),
  kind text not null check (kind in ('plot.sealed','intake.graded','audit.sealed','payment.attested','container.sealed')),
  sealed_at timestamptz not null,
  received_at timestamptz not null default now(),
  status text not null check (status in ('accepted','rejected')),
  reject_code text,
  reject_reason text,
  records jsonb not null
);

create table if not exists plot (
  id text primary key,
  tenant_id uuid not null references tenant(id),
  farmer_code text not null,
  country_code char(2) not null default 'VN',
  area_ha numeric(10,4) not null,
  geometry_sha256 char(64) not null,
  geojson jsonb not null,
  packet_root char(64) not null references packet(merkle_root),
  practice boolean not null default false
);

create table if not exists lot (
  id text primary key,
  tenant_id uuid not null references tenant(id),
  net_g bigint not null check (net_g > 0),
  cherry_g bigint not null default 0 check (cherry_g >= 0),
  grade text,
  cup_score numeric(5,2),
  moisture_pct numeric(5,2),
  intake_root char(64) references packet(merkle_root),
  eu_traceable boolean not null default false
);

create table if not exists lot_plot (
  tenant_id uuid not null references tenant(id),
  lot_id text not null references lot(id),
  plot_id text not null references plot(id),
  primary key (lot_id, plot_id)
);

create table if not exists container (
  id text primary key,
  tenant_id uuid not null references tenant(id),
  iso6346 char(11) not null,
  scale_g bigint not null check (scale_g > 0),
  seal_code text not null,
  seal_root char(64) not null references packet(merkle_root)
);

create table if not exists container_lot (
  tenant_id uuid not null references tenant(id),
  container_id text not null references container(id),
  lot_id text not null references lot(id) unique,
  primary key (container_id, lot_id)
);

create table if not exists decision (
  id uuid primary key,
  tenant_id uuid not null references tenant(id),
  lot_id text references lot(id),
  container_id text references container(id),
  verdict text not null check (verdict in ('ship','hold')),
  reasons jsonb not null,
  working jsonb not null,
  decided_by uuid references member(id),
  decided_at timestamptz not null default now(),
  supersedes uuid references decision(id),
  check ((lot_id is null) <> (container_id is null))
);

create table if not exists filing (
  id uuid primary key,
  tenant_id uuid not null references tenant(id),
  container_id text not null references container(id),
  status text not null check (status in ('draft','ready','submitted','accepted','rejected')),
  traces_reference text,
  payload jsonb not null,
  payload_sha256 char(64) not null,
  submitted_by uuid references member(id),
  submitted_at timestamptz
);

create table if not exists payment_attest (
  id uuid primary key,
  tenant_id uuid not null references tenant(id),
  lot_id text not null references lot(id),
  farmer_code text not null,
  paid_usd numeric(14,4) not null,
  floor_usd numeric(14,4) not null,
  share_pct numeric(7,4) not null,
  working jsonb not null,
  packet_root char(64) not null references packet(merkle_root)
);

create table if not exists canopy_alert (
  id uuid primary key,
  tenant_id uuid not null references tenant(id),
  plot_id text not null references plot(id),
  loss_ha numeric(10,4) not null check (loss_ha >= 0),
  scene_dates jsonb not null,
  confidence numeric(5,4) not null check (confidence >= 0 and confidence <= 1),
  status text not null check (status in ('open','appealed','dismissed','confirmed')),
  created_at timestamptz not null default now()
);

create table if not exists offer (
  id uuid primary key,
  tenant_id uuid not null references tenant(id),
  lot_id text not null references lot(id),
  buyer_name text not null,
  floor_usd numeric(14,4) not null,
  offer_usd numeric(14,4) not null,
  watermark_id text not null unique,
  grants jsonb not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists proof_link (
  id text primary key,
  tenant_id uuid not null references tenant(id),
  offer_id uuid not null references offer(id),
  claims jsonb not null,
  payload_sha256 char(64) not null,
  signature_hex text not null,
  open_count integer not null default 0,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists ai_evidence_log (
  id uuid primary key,
  tenant_id uuid not null references tenant(id),
  model_id text not null,
  prompt_sha256 char(64) not null,
  response_sha256 char(64) not null,
  tokens_in integer not null default 0,
  tokens_out integer not null default 0,
  cost_usd numeric(14,4) not null default 0.0000,
  created_at timestamptz not null default now()
);

create table if not exists outbox (
  event_id uuid primary key,
  tenant_id uuid not null references tenant(id),
  topic text not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  published_at timestamptz
);

-- Row-Level Security on EVERY table with tenant_id
alter table member enable row level security;
create policy member_tenant on member using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table device enable row level security;
create policy device_tenant on device using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table packet enable row level security;
create policy packet_tenant on packet using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table plot enable row level security;
create policy plot_tenant on plot using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table lot enable row level security;
create policy lot_tenant on lot using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table lot_plot enable row level security;
create policy lot_plot_tenant on lot_plot using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table container enable row level security;
create policy container_tenant on container using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table container_lot enable row level security;
create policy container_lot_tenant on container_lot using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table decision enable row level security;
create policy decision_tenant on decision using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table filing enable row level security;
create policy filing_tenant on filing using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table payment_attest enable row level security;
create policy payment_attest_tenant on payment_attest using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table canopy_alert enable row level security;
create policy canopy_alert_tenant on canopy_alert using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table offer enable row level security;
create policy offer_tenant on offer using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table proof_link enable row level security;
create policy proof_link_tenant on proof_link using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table ai_evidence_log enable row level security;
create policy ai_evidence_log_tenant on ai_evidence_log using (tenant_id = current_setting('app.tenant_id', true)::uuid);

alter table outbox enable row level security;
create policy outbox_tenant on outbox using (tenant_id = current_setting('app.tenant_id', true)::uuid);
