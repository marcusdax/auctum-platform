-- Warehouse Reading Imports: an approved warehouse can load its own sensor file.
-- Migration: 20270106000000_warehouse_reading_imports
-- Rollback:  supabase/migrations/rollbacks/20270106000000_warehouse_reading_imports.rollback.sql
--
--  1. warehouse_reading_imports       one row per saved file: who, which columns and units, where each sensor sat.
--  2. warehouse_reading_import_undos  an import saved by mistake is undone by a new row. Nothing is edited or deleted.
--  3. warehouse_bay_readings          gains import_id, so every reading says which file it came from.
--
-- One sensor has one reading per moment. A repeat is counted and skipped. A clash is counted and refused.
-- The bay comes from the placements, never from a reading. File names are not stored, since they can name people.
-- Clients can't write to these tables. Both functions check that the caller runs the warehouse.
begin;

create table if not exists public.warehouse_reading_imports (
  id                    uuid primary key default gen_random_uuid(),
  warehouse_profile_id  uuid not null references public.warehouse_partner_profiles (id) on delete restrict,
  imported_by           uuid references auth.users (id) on delete set null,
  source                text not null check (source in ('file')),
  file_sha256           text not null check (file_sha256 ~ '^[a-f0-9]{64}$'),
  recipe                jsonb not null check (jsonb_typeof(recipe) = 'object' and pg_column_size(recipe) <= 8192),
  placements            jsonb not null check (jsonb_typeof(placements) = 'object'),
  engine_version        text not null check (length(engine_version) between 1 and 80),
  rows_seen             integer not null check (rows_seen >= 0),
  rows_refused          integer not null check (rows_refused >= 0),
  rows_repeated         integer not null check (rows_repeated >= 0),
  rows_saved            integer not null check (rows_saved > 0),
  first_reading_at      timestamptz not null,
  last_reading_at       timestamptz not null check (last_reading_at >= first_reading_at),
  created_at            timestamptz not null default now()
);
create index if not exists warehouse_reading_imports_profile_idx
  on public.warehouse_reading_imports (warehouse_profile_id, created_at desc);

create table if not exists public.warehouse_reading_import_undos (
  import_id   uuid primary key references public.warehouse_reading_imports (id) on delete restrict,
  undone_by   uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

-- The table is empty in production, so this index builds at once and the check holds for every new row.
alter table public.warehouse_bay_readings
  add column if not exists import_id uuid references public.warehouse_reading_imports (id) on delete restrict;
alter table public.warehouse_bay_readings drop constraint if exists warehouse_bay_readings_has_source;
alter table public.warehouse_bay_readings add constraint warehouse_bay_readings_has_source check (import_id is not null) not valid;
create unique index if not exists warehouse_bay_readings_import_moment_idx
  on public.warehouse_bay_readings (import_id, sensor_id, recorded_at);
create index if not exists warehouse_bay_readings_sensor_moment_idx
  on public.warehouse_bay_readings (warehouse_profile_id, sensor_id, recorded_at);

alter table public.warehouse_reading_imports enable row level security;
alter table public.warehouse_reading_import_undos enable row level security;
revoke all on public.warehouse_reading_imports, public.warehouse_reading_import_undos from anon, authenticated;
grant select on public.warehouse_reading_imports, public.warehouse_reading_import_undos to authenticated;
drop policy if exists reading_imports_read on public.warehouse_reading_imports;
create policy reading_imports_read on public.warehouse_reading_imports for select to authenticated
  using (public.owns_warehouse(warehouse_profile_id) or public.is_platform_admin());
drop policy if exists reading_import_undos_read on public.warehouse_reading_import_undos;
create policy reading_import_undos_read on public.warehouse_reading_import_undos for select to authenticated
  using (exists (select 1 from public.warehouse_reading_imports i
                  where i.id = import_id and (public.owns_warehouse(i.warehouse_profile_id) or public.is_platform_admin())));

drop trigger if exists warehouse_reading_imports_append_only on public.warehouse_reading_imports;
create trigger warehouse_reading_imports_append_only before update or delete on public.warehouse_reading_imports
  for each row execute function public.warehouse_ledger_append_only();
drop trigger if exists warehouse_reading_import_undos_append_only on public.warehouse_reading_import_undos;
create trigger warehouse_reading_import_undos_append_only before update or delete on public.warehouse_reading_import_undos
  for each row execute function public.warehouse_ledger_append_only();

/*
 * Saves one file's readings, all or nothing. p_readings is a list of [sensor, time, °C, humidity].
 * p_placements is {"sensor": ["BAY", "floor|low|mid|top"]}.
 */
create or replace function public.import_warehouse_readings(
  p_profile uuid, p_file_sha256 text, p_recipe jsonb, p_engine_version text,
  p_placements jsonb, p_readings jsonb, p_rows_seen integer, p_rows_refused integer, p_rows_repeated integer)
returns table (import_id uuid, saved integer, repeated integer, clashed integer)
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := gen_random_uuid(); v_count integer; v_today bigint;
begin
  if auth.uid() is null or not public.runs_warehouse(p_profile) then
    raise exception 'WAREHOUSE_NOT_ACTIVE: only an approved warehouse can save sensor readings' using errcode = '42501';
  end if;
  if p_readings is null or jsonb_typeof(p_readings) <> 'array' or p_placements is null or jsonb_typeof(p_placements) <> 'object' then
    raise exception 'READINGS_NOT_VALID: this file could not be read. Choose it again';
  end if;
  v_count := jsonb_array_length(p_readings);
  if v_count < 1 or v_count > 50000 then
    raise exception 'TOO_MANY_READINGS: one import can hold 1 to 50,000 readings. Split the file by month';
  end if;
  if (select count(*) from jsonb_object_keys(p_placements)) > 200 or exists (
    select 1 from jsonb_each(p_placements) p
     where p.key !~ '^[A-Za-z0-9][A-Za-z0-9 /:._#()+-]{0,79}$' or p.key ~ '[0-9]{3}[ .-][0-9]{3}[ .-][0-9]{4}'
        or jsonb_typeof(p.value) <> 'array'
        or coalesce(p.value ->> 0, '') !~ '^[A-Z0-9][A-Z0-9._/-]{0,39}$'
        or coalesce(p.value ->> 1, '') not in ('floor', 'low', 'mid', 'top')) then
    raise exception 'PLACEMENT_NOT_VALID: give every sensor a bay code and a rack level';
  end if;

  -- One import at a time per warehouse, so two tabs can't both save the same moment.
  perform pg_advisory_xact_lock(hashtextextended('warehouse_readings:' || p_profile::text, 0));
  select coalesce(sum(i.rows_saved), 0) into v_today from public.warehouse_reading_imports i
   where i.warehouse_profile_id = p_profile and i.created_at > now() - interval '1 day';
  if v_today + v_count > 1000000 then
    raise exception 'DAILY_LIMIT: a warehouse can save 1,000,000 readings a day. Continue tomorrow';
  end if;

  if exists (
    select 1 from jsonb_array_elements(p_readings) e
     where jsonb_typeof(e) <> 'array' or jsonb_typeof(e -> 0) is distinct from 'string' or jsonb_typeof(e -> 1) is distinct from 'string'
        or jsonb_typeof(e -> 2) is distinct from 'number' or jsonb_typeof(e -> 3) is distinct from 'number'
        or not (p_placements ? (e ->> 0))
        or (e ->> 1) !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?Z$') then
    raise exception 'READINGS_NOT_VALID: a reading is incomplete or its sensor has no place';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_readings) e
     where (e ->> 1)::timestamptz > now() + interval '10 minutes'
        or (e ->> 2)::numeric not between -40 and 60 or (e ->> 3)::numeric not between 0 and 100) then
    raise exception 'READINGS_NOT_VALID: a reading is in the future or outside what a sensor can report';
  end if;

  return query
  with raw as (
    select e.v ->> 0 as sensor, (e.v ->> 1)::timestamptz as at, round((e.v ->> 2)::numeric, 2) as t, round((e.v ->> 3)::numeric, 2) as h, e.n
      from jsonb_array_elements(p_readings) with ordinality e(v, n)
  ), ranked as (
    select r.*, row_number() over w as nth, first_value(r.t) over w as t1, first_value(r.h) over w as h1
      from raw r window w as (partition by r.sensor, r.at order by r.n)
  ), judged as materialized (
    select k.*,
           case when k.nth > 1 then case when k.t = k.t1 and k.h = k.h1 then 'repeat' else 'clash' end
                when live.id is null then 'new'
                when live.temp_c = k.t and live.rh_pct = k.h then 'repeat'
                else 'clash' end as verdict
      from ranked k
      left join lateral (
        select b.id, b.temp_c, b.rh_pct from public.warehouse_bay_readings b
         where b.warehouse_profile_id = p_profile and b.sensor_id = k.sensor and b.recorded_at = k.at
           and not exists (select 1 from public.warehouse_reading_import_undos u where u.import_id = b.import_id)
         limit 1) live on true
  ), tally as (
    select count(*) filter (where j.verdict = 'new')::integer as fresh, count(*) filter (where j.verdict = 'repeat')::integer as again,
           count(*) filter (where j.verdict = 'clash')::integer as clash,
           min(j.at) filter (where j.verdict = 'new') as first_at, max(j.at) filter (where j.verdict = 'new') as last_at
      from judged j
  ), header as (
    insert into public.warehouse_reading_imports
      (id, warehouse_profile_id, imported_by, source, file_sha256, recipe, placements, engine_version,
       rows_seen, rows_refused, rows_repeated, rows_saved, first_reading_at, last_reading_at)
    select v_id, p_profile, auth.uid(), 'file', p_file_sha256, p_recipe, p_placements, p_engine_version,
           p_rows_seen, p_rows_refused + y.clash, p_rows_repeated + y.again, y.fresh, y.first_at, y.last_at
      from tally y where y.fresh > 0
    returning warehouse_reading_imports.id
  ), body as (
    insert into public.warehouse_bay_readings
      (warehouse_profile_id, import_id, sensor_id, bay_code, rack_tier, temp_c, rh_pct, recorded_at)
    select p_profile, header.id, j.sensor, p_placements -> j.sensor ->> 0, p_placements -> j.sensor ->> 1, j.t, j.h, j.at
      from judged j cross join header where j.verdict = 'new'
  )
  select (select header.id from header), y.fresh, y.again, y.clash from tally y;
end $$;

/* Takes an import out of every record. Its rows stay on file, and the same file can then be saved again. */
create or replace function public.undo_warehouse_reading_import(p_import uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_profile uuid;
begin
  select i.warehouse_profile_id into v_profile from public.warehouse_reading_imports i where i.id = p_import;
  if auth.uid() is null or v_profile is null or not public.runs_warehouse(v_profile) then
    raise exception 'IMPORT_NOT_FOUND: that import isn''t one of yours' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('warehouse_readings:' || v_profile::text, 0));
  insert into public.warehouse_reading_import_undos (import_id, undone_by) values (p_import, auth.uid()) on conflict do nothing;
  return true;
end $$;

/* Every live reading for one bay and stay, as [sensor, level, time, °C, humidity]. Row security decides who sees it. */
create or replace function public.warehouse_bay_history(p_profile uuid, p_bay text, p_from timestamptz, p_to timestamptz)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare v_rows jsonb; v_count integer;
begin
  if p_from is null or p_to is null or p_to <= p_from or p_to > p_from + interval '2 years' then
    raise exception 'STAY_NOT_VALID: the stay must end after it starts and last no more than 2 years';
  end if;
  select count(*), coalesce(jsonb_agg(jsonb_build_array(q.sensor_id, q.rack_tier, to_char(q.recorded_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), q.temp_c, q.rh_pct) order by q.recorded_at, q.sensor_id), '[]'::jsonb)
    into v_count, v_rows
    from (select b.sensor_id, b.rack_tier, b.recorded_at, b.temp_c, b.rh_pct from public.warehouse_bay_readings b
           where b.warehouse_profile_id = p_profile and b.bay_code = p_bay and b.recorded_at >= p_from and b.recorded_at < p_to
             and not exists (select 1 from public.warehouse_reading_import_undos u where u.import_id = b.import_id)
           limit 100001) q;
  if v_count > 100000 then
    raise exception 'STAY_TOO_LONG: this stay holds more than 100,000 readings. Choose a shorter one';
  end if;
  return v_rows;
end $$;

revoke all on function public.import_warehouse_readings(uuid, text, jsonb, text, jsonb, jsonb, integer, integer, integer) from public, anon;
grant execute on function public.import_warehouse_readings(uuid, text, jsonb, text, jsonb, jsonb, integer, integer, integer) to authenticated;
revoke all on function public.undo_warehouse_reading_import(uuid) from public, anon;
grant execute on function public.undo_warehouse_reading_import(uuid) to authenticated;
revoke all on function public.warehouse_bay_history(uuid, text, timestamptz, timestamptz) from public, anon;
grant execute on function public.warehouse_bay_history(uuid, text, timestamptz, timestamptz) to authenticated;

commit;

notify pgrst, 'reload schema';
