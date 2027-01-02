-- Stops the retention job and makes readings append-only again. Readings already removed can't be restored.
-- This drops the hourly summaries, saved storage records, holds and deletion log: export them first.
begin;
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'warehouse_retention';
  end if;
end $$;
drop trigger if exists warehouse_bay_readings_append_only on public.warehouse_bay_readings;
create trigger warehouse_bay_readings_append_only before update or delete on public.warehouse_bay_readings
  for each row execute function public.warehouse_ledger_append_only();
drop function if exists public.save_warehouse_storage_record(uuid, text, text, timestamptz, timestamptz, text, text, uuid);
drop function if exists public.release_warehouse_reading_hold(uuid, text);
drop function if exists public.open_warehouse_reading_hold(uuid, text, text, timestamptz, timestamptz, text);
drop function if exists public.set_warehouse_retention(boolean);
drop function if exists public.warehouse_retention_preview();
drop function if exists public.warehouse_retention_tick(integer);
drop function if exists public.warehouse_hours_due(integer);
drop function if exists public.warehouse_time_is_held(uuid, text, timestamptz, timestamptz);
drop index if exists public.warehouse_bay_readings_recorded_brin;
drop table if exists public.warehouse_retention_log;
drop table if exists public.warehouse_reading_hold_releases;
drop table if exists public.warehouse_reading_holds;
drop table if exists public.warehouse_storage_records;
drop table if exists public.warehouse_climate_hours;
drop table if exists public.warehouse_retention_settings;
drop function if exists public.warehouse_retention_guard();
commit;
notify pgrst, 'reload schema';
