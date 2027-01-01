-- Rollback for 20270101000000_warehouse_partner_opt_in.sql
begin;

delete from public.compliance_attestations
where slug = 'us_ca_warehouse_affiliate_nexus';

drop table if exists public.warehouse_split_pools;
drop table if exists public.warehouse_partner_profiles;

alter table public.partners
  drop constraint if exists partners_kind_check;

alter table public.partners
  add constraint partners_kind_check
  check (kind in ('platform', 'creator', 'seller'));

commit;

notify pgrst, 'reload schema';
