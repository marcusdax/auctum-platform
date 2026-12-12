-- Operational Compliance, Insurance Policy & Jurisdiction Legal Signoff Registry
-- Migration: 20261239000000_operational_compliance_registry
-- Admin-only tables (platform_admins) tracking active insurance policies (COIs, expiry)
-- and US/EU/Origin legal attestations for deployment release-gate governance.

begin;

-- ─── compliance_policies (Insurance Coverage Register) ────────────────────────
create table if not exists public.compliance_policies (
  id                 uuid primary key default gen_random_uuid(),
  policy_type        text not null check (policy_type in ('tech_eo_cyber','cgl','d_and_o','crime_fidelity','other')),
  carrier            text not null,
  policy_number      text not null,
  territory          text not null default 'GLOBAL',
  coverage_limit_usd bigint not null default 1000000 check (coverage_limit_usd >= 0),
  effective_date     date,
  expires_on         date not null,
  coi_ref            text,
  notes              text,
  updated_by         uuid references auth.users(id),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index if not exists compliance_policies_expires_idx
  on public.compliance_policies (expires_on asc);

alter table public.compliance_policies enable row level security;

drop policy if exists "admins_manage_compliance_policies" on public.compliance_policies;
create policy "admins_manage_compliance_policies" on public.compliance_policies
  for all to authenticated
  using (exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid()))
  with check (exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid()));

-- ─── compliance_attestations (US / EU / Origin Legal Signoffs) ────────────────
create table if not exists public.compliance_attestations (
  id            uuid primary key default gen_random_uuid(),
  slug          text unique not null,
  jurisdiction  text not null,
  title         text not null,
  status        text not null default 'pending' check (status in ('pending','signed','expired')),
  reviewer_name text,
  valid_until   date,
  evidence_note text,
  updated_by    uuid references auth.users(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

alter table public.compliance_attestations enable row level security;

drop policy if exists "admins_manage_compliance_attestations" on public.compliance_attestations;
create policy "admins_manage_compliance_attestations" on public.compliance_attestations
  for all to authenticated
  using (exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid()))
  with check (exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid()));

-- Seed baseline jurisdiction checklist items as pending (never fabricated as signed).
insert into public.compliance_attestations (slug, jurisdiction, title, status) values
  ('us_tos_privacy', 'US', 'US Terms of Service & CCPA/CPRA Privacy Review', 'pending'),
  ('eu_gdpr_sccs', 'EU/UK', 'GDPR / UK GDPR Subprocessor DPAs & SCCs', 'pending'),
  ('eu_eudr_boundary', 'EU', 'EUDR Software vs. Operator Liability Boundary', 'pending'),
  ('eu_ai_act_art12', 'EU', 'EU AI Act Art. 12/14/50 Audit & Oversight Review', 'pending'),
  ('us_ofac_stripe_kyc', 'US/GLOBAL', 'Stripe Connect Direct-Charge & OFAC/KYC Controls', 'pending'),
  ('origin_pdpd_consent', 'ORIGINS', 'Origin Plain-Language Consent (Vietnam PDPD & Smallholder)', 'pending'),
  ('dr_backup_drill', 'GLOBAL', 'Quarterly Backup Restore & 72h Breach Runbook Drill', 'pending')
on conflict (slug) do nothing;

-- ─── compliance_readiness_summary() RPC (Admin-Only) ──────────────────────────
create or replace function public.compliance_readiness_summary() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_active int;
  v_expiring int;
  v_has_eo boolean;
  v_signed int;
  v_pending int;
begin
  perform public.admin_guard();
  select
    count(*) filter (where expires_on >= current_date),
    count(*) filter (where expires_on >= current_date and expires_on <= current_date + 30),
    coalesce(bool_or(policy_type = 'tech_eo_cyber' and expires_on >= current_date), false)
  into v_active, v_expiring, v_has_eo
  from public.compliance_policies;

  select
    count(*) filter (where status = 'signed' and (valid_until is null or valid_until >= current_date)),
    count(*) filter (where status <> 'signed' or (valid_until is not null and valid_until < current_date))
  into v_signed, v_pending
  from public.compliance_attestations;

  return jsonb_build_object(
    'ready', (v_has_eo and v_pending = 0),
    'hasActiveTechEoCyber', v_has_eo,
    'activePolicies', v_active,
    'expiringPolicies', v_expiring,
    'signedAttestations', v_signed,
    'pendingAttestations', v_pending
  );
end $$;

revoke all on function public.compliance_readiness_summary() from public, anon;
grant execute on function public.compliance_readiness_summary() to authenticated;

commit;

notify pgrst, 'reload schema';
