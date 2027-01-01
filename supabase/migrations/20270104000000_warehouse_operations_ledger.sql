-- Warehouse Operations Ledger: append-only persistence for the Warehouse Desk Phase 2 surfaces.
-- Migration: 20270104000000_warehouse_operations_ledger
-- Rollback:  supabase/migrations/rollbacks/20270104000000_warehouse_operations_ledger.rollback.sql
--
--  1. warehouse_release_events  — release-stage transitions + the gate verdict that let it pass or held it.
--  2. warehouse_bay_readings    — rack-tier sensor telemetry feeding the Storage Record.
--  3. warehouse_sample_draws    — the Sample Custody ledger binding a cup score to a sealed sample.
--
-- House rules: append-only (a correction is a new row referencing supersedes), RLS on every table,
-- integer grams, code/reason/remedy carried in the blocks jsonb, stored formula_version.
-- Writes come only from the service role (the shadow pilot reads beside the WMS; nothing here writes back).
-- No farmer name, phone, bank/wallet or raw coordinates anywhere in these columns.

begin;

-- ─── Shared append-only trigger ──────────────────────────────────────────────
create or replace function public.warehouse_ledger_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'APPEND_ONLY: % rows cannot be changed or deleted. Insert a correction instead.', tg_table_name;
end $$;

-- ─── 1. Release events (the 48-hour SLI, attributable per owner) ──────────────
create table if not exists public.warehouse_release_events (
  id                    uuid primary key default gen_random_uuid(),
  warehouse_profile_id  uuid not null references public.warehouse_partner_profiles (id) on delete restrict,
  tenant_id             uuid not null,                          -- owning importer (auth.users id)
  lot_code              text not null check (length(lot_code) between 1 and 80),
  stage                 text not null check (stage in ('requested', 'signed', 'picked', 'staged', 'loaded')),
  occurred_at           timestamptz not null,
  gate_verdict          text check (gate_verdict in ('RELEASE', 'HOLD', 'CANCELED')),
  blocks                jsonb not null default '[]'::jsonb,     -- [{code, reason, remedy, owner}]
  formula_version       text not null,
  supersedes            uuid references public.warehouse_release_events (id),
  created_at            timestamptz not null default now()
);

create index if not exists warehouse_release_events_lot_idx
  on public.warehouse_release_events (warehouse_profile_id, lot_code, occurred_at);
create index if not exists warehouse_release_events_stage_idx
  on public.warehouse_release_events (warehouse_profile_id, stage, occurred_at);

alter table public.warehouse_release_events enable row level security;
revoke all on public.warehouse_release_events from anon, authenticated;
grant select on public.warehouse_release_events to authenticated;
drop policy if exists release_events_read on public.warehouse_release_events;
create policy release_events_read on public.warehouse_release_events for select to authenticated
  using (
    tenant_id = (select auth.uid())
    or public.owns_warehouse(warehouse_profile_id)
    or public.is_platform_admin()
  );

-- ─── 2. Bay readings (rack-stratified sensor telemetry) ───────────────────────
create table if not exists public.warehouse_bay_readings (
  id                    uuid primary key default gen_random_uuid(),
  warehouse_profile_id  uuid not null references public.warehouse_partner_profiles (id) on delete restrict,
  sensor_id             text not null check (length(sensor_id) between 1 and 80),
  bay_code              text not null check (length(bay_code) between 1 and 40),
  rack_tier             text check (rack_tier in ('floor', 'low', 'mid', 'top')),
  temp_c                numeric(5,2) not null,
  rh_pct                numeric(5,2) not null check (rh_pct between 0 and 100),
  recorded_at           timestamptz not null,
  created_at            timestamptz not null default now()
);

create index if not exists warehouse_bay_readings_bay_idx
  on public.warehouse_bay_readings (warehouse_profile_id, bay_code, rack_tier, recorded_at);

alter table public.warehouse_bay_readings enable row level security;
revoke all on public.warehouse_bay_readings from anon, authenticated;
grant select on public.warehouse_bay_readings to authenticated;
drop policy if exists bay_readings_read on public.warehouse_bay_readings;
create policy bay_readings_read on public.warehouse_bay_readings for select to authenticated
  using (
    public.owns_warehouse(warehouse_profile_id)
    or public.is_platform_admin()
  );

-- ─── 3. Sample custody ledger (weight reconciliation + cup-score binding) ─────
create table if not exists public.warehouse_sample_draws (
  id                    uuid primary key default gen_random_uuid(),
  warehouse_profile_id  uuid not null references public.warehouse_partner_profiles (id) on delete restrict,
  lot_code              text not null check (length(lot_code) between 1 and 80),
  grams_drawn           integer not null check (grams_drawn >= 0),
  bag_count_sampled     integer not null default 1 check (bag_count_sampled > 0),
  drawn_by_role         text not null check (length(drawn_by_role) between 1 and 80),
  recipient_role        text not null check (length(recipient_role) between 1 and 80),
  reseal_photo_sha256   text check (reseal_photo_sha256 is null or reseal_photo_sha256 ~ '^[a-f0-9]{64}$'),
  cup_score_ref         text,
  supersedes            uuid references public.warehouse_sample_draws (id),
  created_at            timestamptz not null default now()
);

create index if not exists warehouse_sample_draws_lot_idx
  on public.warehouse_sample_draws (warehouse_profile_id, lot_code, created_at);

alter table public.warehouse_sample_draws enable row level security;
revoke all on public.warehouse_sample_draws from anon, authenticated;
grant select on public.warehouse_sample_draws to authenticated;
drop policy if exists sample_draws_read on public.warehouse_sample_draws;
create policy sample_draws_read on public.warehouse_sample_draws for select to authenticated
  using (
    public.owns_warehouse(warehouse_profile_id)
    or public.is_platform_admin()
  );

-- ─── Append-only triggers (no update, no delete) ─────────────────────────────
drop trigger if exists warehouse_release_events_append_only on public.warehouse_release_events;
create trigger warehouse_release_events_append_only before update or delete on public.warehouse_release_events
  for each row execute function public.warehouse_ledger_append_only();
drop trigger if exists warehouse_bay_readings_append_only on public.warehouse_bay_readings;
create trigger warehouse_bay_readings_append_only before update or delete on public.warehouse_bay_readings
  for each row execute function public.warehouse_ledger_append_only();
drop trigger if exists warehouse_sample_draws_append_only on public.warehouse_sample_draws;
create trigger warehouse_sample_draws_append_only before update or delete on public.warehouse_sample_draws
  for each row execute function public.warehouse_ledger_append_only();

commit;

notify pgrst, 'reload schema';
