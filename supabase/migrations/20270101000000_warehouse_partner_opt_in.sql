-- AUCTUM Premier Storage Partner: Warehouse Opt-In Incentive & Fractional Group-Buy Split Pools
-- Migration: 20270101000000_warehouse_partner_opt_in
-- Rollback:  supabase/migrations/rollbacks/20270101000000_warehouse_partner_opt_in.rollback.sql
--
-- Follows AUCTUM House Rules:
-- - Money stored as numeric(14,4); weights stored as integer/bigint grams.
-- - Row-Level Security enabled on every table with tenant_id and platform_admins policies.
-- - Additive extension of public.partners.kind to include 'warehouse'.
-- - Seeds us_ca_warehouse_affiliate_nexus attestation as pending (never fabricated as signed).

begin;

-- ─── 1. Extend partners.kind to allow 'warehouse' opt-in partners ─────────────
alter table public.partners
  drop constraint if exists partners_kind_check;

alter table public.partners
  add constraint partners_kind_check
  check (kind in ('platform', 'creator', 'seller', 'warehouse'));

-- ─── 2. warehouse_partner_profiles (Opt-In Premier Storage Partner registry) ──
create table if not exists public.warehouse_partner_profiles (
  id                          uuid primary key default gen_random_uuid(),
  tenant_id                   uuid not null references auth.users(id) on delete cascade,
  partner_user_id             uuid references public.partners(user_id) on delete set null,
  facility_name               text not null,
  facility_state              text not null,
  port_unlocode               text,
  opt_in_status               text not null default 'pending' check (opt_in_status in ('pending', 'active', 'paused')),
  incentive_track             text not null default 'track1_credits' check (incentive_track in ('track1_credits', 'track2_cash_bounty')),
  split_handling_fee_usd      numeric(14,4) not null default 15.0000 check (split_handling_fee_usd >= 0),
  monthly_storage_per_bag_usd numeric(14,4) not null default 4.5000 check (monthly_storage_per_bag_usd >= 0),
  cdph_pfr_ref                text,
  fda_facility_ref            text,
  ca_affiliate_nexus_cleared  boolean not null default false,
  opted_in_at                 timestamptz not null default now(),
  supersedes                  uuid references public.warehouse_partner_profiles(id),
  created_at                  timestamptz not null default now()
);

create index if not exists warehouse_partner_profiles_tenant_idx
  on public.warehouse_partner_profiles (tenant_id, opt_in_status, opted_in_at desc);

create index if not exists warehouse_partner_profiles_state_idx
  on public.warehouse_partner_profiles (facility_state, opt_in_status);

alter table public.warehouse_partner_profiles enable row level security;

drop policy if exists "tenant_or_admin_read_warehouse_profiles" on public.warehouse_partner_profiles;
create policy "tenant_or_admin_read_warehouse_profiles" on public.warehouse_partner_profiles
  for select to authenticated
  using (
    tenant_id = auth.uid()
    or opt_in_status = 'active'
    or exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid())
  );

drop policy if exists "tenant_insert_own_warehouse_profile" on public.warehouse_partner_profiles;
create policy "tenant_insert_own_warehouse_profile" on public.warehouse_partner_profiles
  for insert to authenticated
  with check (
    tenant_id = auth.uid()
    and ca_affiliate_nexus_cleared = false
  );

drop policy if exists "admins_manage_warehouse_profiles" on public.warehouse_partner_profiles;
create policy "admins_manage_warehouse_profiles" on public.warehouse_partner_profiles
  for all to authenticated
  using (exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid()))
  with check (exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid()));

-- ─── 3. warehouse_split_pools (Fractional group-buy lot splits anchored at warehouse) ──
create table if not exists public.warehouse_split_pools (
  id                     uuid primary key default gen_random_uuid(),
  tenant_id              uuid not null,
  warehouse_profile_id   uuid not null references public.warehouse_partner_profiles(id) on delete restrict,
  order_cycle_id         uuid references public.order_cycles(id) on delete set null,
  parent_lot_code        text not null,
  parent_net_grams       bigint not null check (parent_net_grams > 0),
  reserved_grams         bigint not null default 0 check (reserved_grams >= 0),
  min_split_grams        integer not null default 5000 check (min_split_grams > 0),
  split_handling_fee_usd numeric(14,4) not null default 15.0000 check (split_handling_fee_usd >= 0),
  fulfillment_rail       text not null default 'b2b_roaster_shop' check (fulfillment_rail in ('b2b_roaster_shop', 'direct_unprepared_bean')),
  status                 text not null default 'open' check (status in ('open', 'funded', 'released', 'canceled')),
  formula_version        text not null default 'warehouse-premier-2027.1',
  supersedes             uuid references public.warehouse_split_pools(id),
  created_at             timestamptz not null default now(),
  constraint warehouse_split_pools_mass_balance_check check (reserved_grams <= parent_net_grams)
);

create index if not exists warehouse_split_pools_tenant_status_idx
  on public.warehouse_split_pools (tenant_id, status, created_at desc);

create index if not exists warehouse_split_pools_warehouse_idx
  on public.warehouse_split_pools (warehouse_profile_id, status);

alter table public.warehouse_split_pools enable row level security;

drop policy if exists "read_open_or_own_warehouse_split_pools" on public.warehouse_split_pools;
create policy "read_open_or_own_warehouse_split_pools" on public.warehouse_split_pools
  for select to authenticated
  using (
    status in ('open', 'funded')
    or tenant_id = auth.uid()
    or exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid())
  );

drop policy if exists "tenant_insert_own_warehouse_split_pools" on public.warehouse_split_pools;
create policy "tenant_insert_own_warehouse_split_pools" on public.warehouse_split_pools
  for insert to authenticated
  with check (
    tenant_id = auth.uid()
    or exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid())
  );

-- ─── 4. Seed California Warehouse Affiliate-Nexus Release Gate as pending ─────
insert into public.compliance_attestations (slug, jurisdiction, title, status) values
  ('us_ca_warehouse_affiliate_nexus', 'US-CA', 'California Warehouse Opt-In Track 2 Affiliate Nexus & Bailment Boundary Signoff', 'pending')
on conflict (slug) do nothing;

commit;

notify pgrst, 'reload schema';
