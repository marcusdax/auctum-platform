-- Removes the members' saved desk records. This deletes their data: export public.desk_saved_records first.
begin;
drop function if exists public.save_desk_records(jsonb);
drop table if exists public.desk_saved_records;
commit;
notify pgrst, 'reload schema';
