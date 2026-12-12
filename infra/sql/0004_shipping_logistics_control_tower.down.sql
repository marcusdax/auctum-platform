-- Rollback for 0004_shipping_logistics_control_tower.sql

drop policy if exists carbon_ets_audit_tenant on carbon_ets_audit;
drop table if exists carbon_ets_audit;

drop policy if exists customs_clearance_check_tenant on customs_clearance_check;
drop table if exists customs_clearance_check;

drop index if exists idx_demurrage_ledger_tenant_voyage;
drop policy if exists demurrage_ledger_event_tenant on demurrage_ledger_event;
drop table if exists demurrage_ledger_event;

drop policy if exists shipment_voyage_tenant on shipment_voyage;
drop table if exists shipment_voyage;
