-- Removes file imports for sensor readings. Saved readings stay, but they lose the record of which file
-- they came from, and readings from undone imports count again. Export both import tables first.
begin;
drop function if exists public.warehouse_bay_history(uuid, text, timestamptz, timestamptz);
drop function if exists public.undo_warehouse_reading_import(uuid);
drop function if exists public.import_warehouse_readings(uuid, text, jsonb, text, jsonb, jsonb, integer, integer, integer);
drop index if exists public.warehouse_bay_readings_sensor_moment_idx;
drop index if exists public.warehouse_bay_readings_import_moment_idx;
alter table public.warehouse_bay_readings drop constraint if exists warehouse_bay_readings_has_source;
alter table public.warehouse_bay_readings drop column if exists import_id;
drop table if exists public.warehouse_reading_import_undos;
drop table if exists public.warehouse_reading_imports;
commit;
notify pgrst, 'reload schema';
