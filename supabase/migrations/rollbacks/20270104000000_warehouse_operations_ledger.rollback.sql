-- Removes the Warehouse Operations Ledger. Export warehouse_release_events,
-- warehouse_bay_readings and warehouse_sample_draws first.
begin;
drop trigger if exists warehouse_sample_draws_append_only on public.warehouse_sample_draws;
drop trigger if exists warehouse_bay_readings_append_only on public.warehouse_bay_readings;
drop trigger if exists warehouse_release_events_append_only on public.warehouse_release_events;
drop table if exists public.warehouse_sample_draws;
drop table if exists public.warehouse_bay_readings;
drop table if exists public.warehouse_release_events;
drop function if exists public.warehouse_ledger_append_only();
commit;
notify pgrst, 'reload schema';
