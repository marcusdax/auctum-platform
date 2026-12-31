-- Rollback for 20261243000000_ca_2027_compliance_ledgers.sql
begin;

delete from public.compliance_attestations
where slug in ('us_ca_sb122_salt', 'us_ca_arl_ab2863', 'us_ca_cppa_2027');

drop table if exists public.ca_nexus_and_threshold_ledger;
drop table if exists public.tax_exemption_certificates;
drop table if exists public.billing_arl_consents;

commit;

notify pgrst, 'reload schema';
