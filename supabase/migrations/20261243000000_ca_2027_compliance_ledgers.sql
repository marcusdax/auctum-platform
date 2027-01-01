-- California 2027 SaaS Compliance Ledgers (SB 122 / CDTFA Regs. 1502.2, 1600-1600.3 & CA ARL AB 2863)
-- Migration: 20261243000000_ca_2027_compliance_ledgers
-- Rollback:  supabase/migrations/rollbacks/20261243000000_ca_2027_compliance_ledgers.rollback.sql
--
-- Follows AUCTUM House Rules:
-- - Money stored as numeric(14,4) (never floating-point).
-- - Insert-only audit/exemption/consent tables (corrections insert a new row referencing supersedes).
-- - Row-Level Security enabled on every table with tenant_id / user_id and platform_admins policies.
-- - Zero raw PII in consent logs (hashed ip_sha256 and user_agent_sha256 only).

begin;

-- ─── 1. billing_arl_consents (CA ARL AB 2863 3-year+ immutable consent ledger) ──
create table if not exists public.billing_arl_consents (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id          uuid not null,
  user_id            uuid not null references auth.users(id),
  plan_code          text not null,
  disclosure_version text not null,
  accepted_at        timestamptz not null default now(),
  retain_until       date not null,
  ip_sha256          text,
  user_agent_sha256  text,
  supersedes         uuid references public.billing_arl_consents(id),
  created_at         timestamptz not null default now()
);

create index if not exists billing_arl_consents_tenant_user_idx
  on public.billing_arl_consents (tenant_id, user_id, accepted_at desc);

alter table public.billing_arl_consents enable row level security;

drop policy if exists "users_read_own_arl_consents" on public.billing_arl_consents;
create policy "users_read_own_arl_consents" on public.billing_arl_consents
  for select to authenticated
  using (
    user_id = auth.uid()
    or tenant_id = auth.uid()
    or exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid())
  );

drop policy if exists "users_insert_own_arl_consents" on public.billing_arl_consents;
create policy "users_insert_own_arl_consents" on public.billing_arl_consents
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and tenant_id = auth.uid()
  );

-- ─── 2. tax_exemption_certificates (MPU Reg. 1600.2, Direct-Pay 1600.1, Safe Harbor) ──
create table if not exists public.tax_exemption_certificates (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id          uuid not null,
  purchaser_entity_id text not null,
  legal_entity_name  text not null,
  certificate_type   text not null check (
    certificate_type in (
      'mpu_blanket',
      'direct_pay_5m',
      'direct_pay_waiver',
      'out_of_state_safe_harbor',
      'resale',
      'exempt_entity'
    )
  ),
  jurisdiction       text not null default 'US-CA',
  allocation_pct     numeric(7,4) check (allocation_pct is null or (allocation_pct >= 0 and allocation_pct <= 100)),
  ca_locations       integer check (ca_locations is null or ca_locations >= 0),
  total_locations    integer check (total_locations is null or total_locations > 0),
  certificate_ref    text,
  effective_from     date not null,
  expires_on         date,
  supersedes         uuid references public.tax_exemption_certificates(id),
  recorded_by        uuid references auth.users(id),
  created_at         timestamptz not null default now(),
  constraint tax_exemption_locations_check check (
    ca_locations is null or total_locations is null or ca_locations <= total_locations
  )
);

create index if not exists tax_exemption_certs_tenant_entity_idx
  on public.tax_exemption_certificates (tenant_id, purchaser_entity_id, effective_from desc);

alter table public.tax_exemption_certificates enable row level security;

drop policy if exists "tenant_or_admin_read_tax_certs" on public.tax_exemption_certificates;
create policy "tenant_or_admin_read_tax_certs" on public.tax_exemption_certificates
  for select to authenticated
  using (
    tenant_id = auth.uid()
    or exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid())
  );

drop policy if exists "admins_insert_tax_certs" on public.tax_exemption_certificates;
create policy "admins_insert_tax_certs" on public.tax_exemption_certificates
  for insert to authenticated
  with check (
    exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid())
  );

-- ─── 3. ca_nexus_and_threshold_ledger (Insert-only $500k nexus & $5M direct-pay tracker) ──
create table if not exists public.ca_nexus_and_threshold_ledger (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null,
  purchaser_entity_id text not null,
  plan_code           text not null,
  line_item_type      text not null check (
    line_item_type in (
      'saas_subscription',
      'custom_software_reg1502_2',
      'digital_infrastructure',
      'separately_stated_support',
      'trade_facilitation_fee',
      'physical_coffee_samples',
      'bundled_cupper_pro'
    )
  ),
  sourcing_tier       text not null check (
    sourcing_tier in (
      'billing',
      'shipping_delivery',
      'payment_instrument_mailing',
      'mailing',
      'out_of_state_safe_harbor',
      'none'
    )
  ),
  in_california       boolean not null,
  taxable_amount_usd  numeric(14,4) not null default 0 check (taxable_amount_usd >= 0),
  exempt_amount_usd   numeric(14,4) not null default 0 check (exempt_amount_usd >= 0),
  ca_tax_usd          numeric(14,4) not null default 0 check (ca_tax_usd >= 0),
  formula_version     text not null default 'ca-sb122-emergency-2027.1',
  effective_date      date not null,
  supersedes          uuid references public.ca_nexus_and_threshold_ledger(id),
  created_at          timestamptz not null default now()
);

create index if not exists ca_nexus_ledger_date_entity_idx
  on public.ca_nexus_and_threshold_ledger (effective_date desc, purchaser_entity_id);

create index if not exists ca_nexus_ledger_tenant_idx
  on public.ca_nexus_and_threshold_ledger (tenant_id, effective_date desc);

alter table public.ca_nexus_and_threshold_ledger enable row level security;

drop policy if exists "tenant_or_admin_read_ca_nexus_ledger" on public.ca_nexus_and_threshold_ledger;
create policy "tenant_or_admin_read_ca_nexus_ledger" on public.ca_nexus_and_threshold_ledger
  for select to authenticated
  using (
    tenant_id = auth.uid()
    or exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid())
  );

drop policy if exists "admins_insert_ca_nexus_ledger" on public.ca_nexus_and_threshold_ledger;
create policy "admins_insert_ca_nexus_ledger" on public.ca_nexus_and_threshold_ledger
  for insert to authenticated
  with check (
    exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid())
  );

-- ─── 4. Seed California 2027 Release-Gate Attestations as pending ─────────────
insert into public.compliance_attestations (slug, jurisdiction, title, status) values
  ('us_ca_sb122_salt', 'US-CA', 'California SB 122 / CDTFA Emergency Regs (1502.2, 1600-1600.3) Nexus & Taxability Signoff', 'pending'),
  ('us_ca_arl_ab2863', 'US-CA', 'California Automatic Renewal Law (AB 2863) Consent, Notice & Click-to-Cancel Audit', 'pending'),
  ('us_ca_cppa_2027', 'US-CA', 'California CPPA 2027 ADMT, Risk Assessment & Service Provider Cooperation Review', 'pending')
on conflict (slug) do nothing;

commit;

notify pgrst, 'reload schema';
