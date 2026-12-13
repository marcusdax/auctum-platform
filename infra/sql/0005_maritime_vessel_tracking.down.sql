-- Rollback for 0005_maritime_vessel_tracking.sql

drop index if exists idx_port_arrival_log_tenant_iso;
drop policy if exists port_arrival_log_tenant on port_arrival_log;
drop table if exists port_arrival_log;

drop index if exists idx_maritime_sighting_tenant_iso;
drop policy if exists maritime_sighting_event_tenant on maritime_sighting_event;
drop table if exists maritime_sighting_event;

drop policy if exists vessel_voyage_target_tenant on vessel_voyage_target;
drop table if exists vessel_voyage_target;
