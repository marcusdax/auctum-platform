-- Warehouse Reading Retention: how long storage readings are kept, and the only way they are removed.
-- Migration: 20270108000000_warehouse_reading_retention
-- Rollback:  supabase/migrations/rollbacks/20270108000000_warehouse_reading_retention.rollback.sql
--
--   every reading            2 years after it was taken. If a saved storage record covers it, 2 years after that stay ended.
--                            A file loaded late is kept at least 30 days after it was loaded.
--   hourly low/high/average  5 years
--   saved storage records    5 years after the stay ended
--   anything on hold         kept until the hold ends, however old it is
--   file fingerprints, holds and the deletion log  kept for good
--
-- The job is OFF until a platform admin turns it on. warehouse_retention_preview() shows what it would remove.
-- An hour's readings are removed together, and only after the hour's low, high and average are saved.
begin;

-- ─── 1. Switch ───────────────────────────────────────────────────────────────
create table if not exists public.warehouse_retention_settings (
  only_row    boolean primary key default true check (only_row),
  enabled     boolean not null default false,
  changed_by  uuid references auth.users (id) on delete set null,
  changed_at  timestamptz not null default now()
);
insert into public.warehouse_retention_settings (only_row) values (true) on conflict do nothing;

-- ─── 2. Hourly summary ───────────────────────────────────────────────────────
create table if not exists public.warehouse_climate_hours (
  warehouse_profile_id  uuid not null references public.warehouse_partner_profiles (id) on delete restrict,
  bay_code              text not null,
  sensor_id             text not null,
  rack_tier             text check (rack_tier in ('floor', 'low', 'mid', 'top')),
  hour_at               timestamptz not null,
  readings              integer not null check (readings > 0),
  temp_low_c            numeric(5,2) not null,
  temp_high_c           numeric(5,2) not null,
  temp_avg_c            numeric(5,2) not null,
  rh_low_pct            numeric(5,2) not null,
  rh_high_pct           numeric(5,2) not null,
  rh_avg_pct            numeric(5,2) not null,
  created_at            timestamptz not null default now(),
  primary key (warehouse_profile_id, bay_code, sensor_id, hour_at),
  check (temp_low_c <= temp_avg_c and temp_avg_c <= temp_high_c and rh_low_pct <= rh_avg_pct and rh_avg_pct <= rh_high_pct)
);

-- ─── 3. Saved storage records ────────────────────────────────────────────────
create table if not exists public.warehouse_storage_records (
  id                    uuid primary key default gen_random_uuid(),
  warehouse_profile_id  uuid not null references public.warehouse_partner_profiles (id) on delete restrict,
  lot_code              text not null check (lot_code ~ '^[A-Z0-9][A-Z0-9._/-]{0,79}$'),
  bay_code              text not null check (bay_code ~ '^[A-Z0-9][A-Z0-9._/-]{0,39}$'),
  stay_from             timestamptz not null,
  stay_to               timestamptz not null check (stay_to > stay_from),
  body                  text not null check (octet_length(body) between 2 and 262144),
  body_sha256           text not null check (body_sha256 ~ '^[a-f0-9]{64}$'),
  engine_version        text not null check (length(engine_version) between 1 and 80),
  supersedes            uuid references public.warehouse_storage_records (id) on delete set null,
  created_by            uuid references auth.users (id) on delete set null,
  created_at            timestamptz not null default now()
);
create index if not exists warehouse_storage_records_stay_idx on public.warehouse_storage_records (warehouse_profile_id, bay_code, stay_to);
create index if not exists warehouse_storage_records_supersedes_idx on public.warehouse_storage_records (supersedes) where supersedes is not null;

-- ─── 4. Holds: an open dispute stops the clock ───────────────────────────────
create table if not exists public.warehouse_reading_holds (
  id                    uuid primary key default gen_random_uuid(),
  warehouse_profile_id  uuid not null references public.warehouse_partner_profiles (id) on delete restrict,
  lot_code              text not null check (lot_code ~ '^[A-Z0-9][A-Z0-9._/-]{0,79}$'),
  bay_code              text check (bay_code ~ '^[A-Z0-9][A-Z0-9._/-]{0,39}$'),  -- null: every bay
  held_from             timestamptz not null,
  held_to               timestamptz not null check (held_to > held_from),
  reason                text not null check (reason in ('dispute', 'insurance_claim', 'legal_request', 'recall')),
  opened_by             uuid references auth.users (id) on delete set null,
  opened_at             timestamptz not null default now()
);
create index if not exists warehouse_reading_holds_profile_idx on public.warehouse_reading_holds (warehouse_profile_id, held_from);
create table if not exists public.warehouse_reading_hold_releases (
  hold_id      uuid primary key references public.warehouse_reading_holds (id) on delete restrict,
  released_by  uuid references auth.users (id) on delete set null,
  outcome      text not null check (outcome in ('settled', 'withdrawn', 'opened_by_mistake')),
  released_at  timestamptz not null default now()
);

-- ─── 5. Deletion log ─────────────────────────────────────────────────────────
create table if not exists public.warehouse_retention_log (
  id                    uuid primary key default gen_random_uuid(),
  warehouse_profile_id  uuid not null references public.warehouse_partner_profiles (id) on delete restrict,
  what                  text not null check (what in ('readings', 'hours', 'records')),
  rows_removed          integer not null check (rows_removed > 0),
  oldest_at             timestamptz not null,
  newest_at             timestamptz not null,
  rule_version          text not null,
  ran_at                timestamptz not null default now()
);
create index if not exists warehouse_retention_log_profile_idx on public.warehouse_retention_log (warehouse_profile_id, ran_at desc);

-- The job looks for the oldest readings across every warehouse. BRIN stays tiny on a table filled in time order.
create index if not exists warehouse_bay_readings_recorded_brin on public.warehouse_bay_readings using brin (recorded_at);

-- ─── 6. Who may read, and no direct writes ───────────────────────────────────
alter table public.warehouse_retention_settings enable row level security;
alter table public.warehouse_climate_hours enable row level security;
alter table public.warehouse_storage_records enable row level security;
alter table public.warehouse_reading_holds enable row level security;
alter table public.warehouse_reading_hold_releases enable row level security;
alter table public.warehouse_retention_log enable row level security;
revoke all on public.warehouse_retention_settings, public.warehouse_climate_hours, public.warehouse_storage_records,
  public.warehouse_reading_holds, public.warehouse_reading_hold_releases, public.warehouse_retention_log from anon, authenticated;
grant select on public.warehouse_retention_settings, public.warehouse_climate_hours, public.warehouse_storage_records,
  public.warehouse_reading_holds, public.warehouse_reading_hold_releases, public.warehouse_retention_log to authenticated;

drop policy if exists retention_settings_read on public.warehouse_retention_settings;
create policy retention_settings_read on public.warehouse_retention_settings for select to authenticated using (true);
drop policy if exists climate_hours_read on public.warehouse_climate_hours;
create policy climate_hours_read on public.warehouse_climate_hours for select to authenticated
  using (public.owns_warehouse(warehouse_profile_id) or public.is_platform_admin());
drop policy if exists storage_records_read on public.warehouse_storage_records;
create policy storage_records_read on public.warehouse_storage_records for select to authenticated
  using (public.owns_warehouse(warehouse_profile_id) or public.is_platform_admin());
drop policy if exists reading_holds_read on public.warehouse_reading_holds;
create policy reading_holds_read on public.warehouse_reading_holds for select to authenticated
  using (opened_by = (select auth.uid()) or public.owns_warehouse(warehouse_profile_id) or public.is_platform_admin());
drop policy if exists reading_hold_releases_read on public.warehouse_reading_hold_releases;
create policy reading_hold_releases_read on public.warehouse_reading_hold_releases for select to authenticated
  using (exists (select 1 from public.warehouse_reading_holds h where h.id = hold_id));  -- row security on holds decides
drop policy if exists retention_log_read on public.warehouse_retention_log;
create policy retention_log_read on public.warehouse_retention_log for select to authenticated
  using (public.owns_warehouse(warehouse_profile_id) or public.is_platform_admin());

-- ─── 7. Nothing is edited, and only the job removes ──────────────────────────
/*
 * Lets one delete through: from the job itself (the function's owner, with the job's own flag set for this
 * transaction), and only for a row past its age. Every other update or delete fails, for the service role too.
 */
create or replace function public.warehouse_retention_guard() returns trigger
language plpgsql set search_path = '' as $$
declare v_old_enough boolean;
begin
  if tg_op = 'DELETE' and coalesce(current_setting('auctum.retention_job', true), '') = 'on'
     and current_user = (select pg_catalog.pg_get_userbyid(c.relowner) from pg_catalog.pg_class c where c.oid = tg_relid) then
    v_old_enough := case tg_table_name
      when 'warehouse_bay_readings' then (to_jsonb(old) ->> 'recorded_at')::timestamptz < now() - interval '2 years'
      when 'warehouse_climate_hours' then (to_jsonb(old) ->> 'hour_at')::timestamptz < now() - interval '5 years'
      when 'warehouse_storage_records' then (to_jsonb(old) ->> 'stay_to')::timestamptz < now() - interval '5 years'
      else false end;
    if v_old_enough then return old; end if;
  end if;
  raise exception 'APPEND_ONLY: % rows cannot be changed or deleted. Insert a correction instead.', tg_table_name;
end $$;

drop trigger if exists warehouse_bay_readings_append_only on public.warehouse_bay_readings;
create trigger warehouse_bay_readings_append_only before update or delete on public.warehouse_bay_readings
  for each row execute function public.warehouse_retention_guard();
drop trigger if exists warehouse_climate_hours_append_only on public.warehouse_climate_hours;
create trigger warehouse_climate_hours_append_only before update or delete on public.warehouse_climate_hours
  for each row execute function public.warehouse_retention_guard();
-- Updates are allowed only where a foreign key clears a pointer (an account closed, a superseded record aged out).
drop trigger if exists warehouse_storage_records_append_only on public.warehouse_storage_records;
create trigger warehouse_storage_records_append_only before delete on public.warehouse_storage_records
  for each row execute function public.warehouse_retention_guard();
drop trigger if exists warehouse_storage_records_no_edit on public.warehouse_storage_records;
create trigger warehouse_storage_records_no_edit before update of id, warehouse_profile_id, lot_code, bay_code, stay_from, stay_to, body, body_sha256, engine_version, created_at
  on public.warehouse_storage_records for each row execute function public.warehouse_ledger_append_only();
drop trigger if exists warehouse_reading_holds_append_only on public.warehouse_reading_holds;
create trigger warehouse_reading_holds_append_only before delete or update of id, warehouse_profile_id, lot_code, bay_code, held_from, held_to, reason, opened_at
  on public.warehouse_reading_holds for each row execute function public.warehouse_ledger_append_only();
drop trigger if exists warehouse_reading_hold_releases_append_only on public.warehouse_reading_hold_releases;
create trigger warehouse_reading_hold_releases_append_only before delete or update of hold_id, outcome, released_at
  on public.warehouse_reading_hold_releases for each row execute function public.warehouse_ledger_append_only();
drop trigger if exists warehouse_retention_log_append_only on public.warehouse_retention_log;
create trigger warehouse_retention_log_append_only before update or delete on public.warehouse_retention_log
  for each row execute function public.warehouse_ledger_append_only();

-- ─── 8. The rule, in one place ───────────────────────────────────────────────
/* True while an open hold covers any part of this time in this bay. */
create or replace function public.warehouse_time_is_held(p_profile uuid, p_bay text, p_from timestamptz, p_to timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.warehouse_reading_holds h
     where h.warehouse_profile_id = p_profile and (h.bay_code is null or h.bay_code = p_bay)
       and h.held_from < p_to and h.held_to > p_from
       and not exists (select 1 from public.warehouse_reading_hold_releases r where r.hold_id = h.id));
$$;

/* The oldest whole hours whose readings may go. The preview and the job both use this, so they can't disagree. */
create or replace function public.warehouse_hours_due(p_limit integer)
returns table (warehouse_profile_id uuid, bay_code text, sensor_id text, hour_at timestamptz, readings bigint)
language sql stable security definer set search_path = '' as $$
  select b.warehouse_profile_id, b.bay_code, b.sensor_id, date_trunc('hour', b.recorded_at, 'UTC'), count(*)
    from public.warehouse_bay_readings b
   where b.recorded_at < date_trunc('hour', now() - interval '2 years', 'UTC')
   group by 1, 2, 3, 4
  having max(b.created_at) < now() - interval '30 days'
     and not public.warehouse_time_is_held(b.warehouse_profile_id, b.bay_code,
           date_trunc('hour', b.recorded_at, 'UTC'), date_trunc('hour', b.recorded_at, 'UTC') + interval '1 hour')
     and not exists (
           select 1 from public.warehouse_storage_records s
            where s.warehouse_profile_id = b.warehouse_profile_id and s.bay_code = b.bay_code
              and s.stay_from < date_trunc('hour', b.recorded_at, 'UTC') + interval '1 hour'
              and s.stay_to > date_trunc('hour', b.recorded_at, 'UTC')
              and s.stay_to > now() - interval '2 years')
   order by 4, 1, 2, 3
   limit p_limit;
$$;

/* One pass of the job. It changes nothing while the switch is off. */
create or replace function public.warehouse_retention_tick(p_hours integer default 20000) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_rule constant text := 'warehouse-retention-2027.1'; v_readings bigint; v_hours bigint; v_records bigint;
begin
  if not (select s.enabled from public.warehouse_retention_settings s) then
    return jsonb_build_object('ran', false, 'reason', 'RETENTION_OFF');
  end if;
  if not pg_try_advisory_xact_lock(hashtextextended('warehouse_retention', 0)) then
    return jsonb_build_object('ran', false, 'reason', 'ALREADY_RUNNING');
  end if;
  -- A hold opened while the job runs waits for it, and one already open is seen. Neither can be missed.
  lock table public.warehouse_reading_holds in share mode;
  perform set_config('auctum.retention_job', 'on', true);

  create temp table if not exists pg_temp.retention_due (
    warehouse_profile_id uuid, bay_code text, sensor_id text, hour_at timestamptz) on commit drop;
  truncate pg_temp.retention_due;
  insert into pg_temp.retention_due
    select d.warehouse_profile_id, d.bay_code, d.sensor_id, d.hour_at from public.warehouse_hours_due(greatest(1, least(p_hours, 50000))) d;
  analyze pg_temp.retention_due;

  -- Save each hour first. Readings from an undone import are removed too, but never counted.
  insert into public.warehouse_climate_hours
    (warehouse_profile_id, bay_code, sensor_id, rack_tier, hour_at, readings,
     temp_low_c, temp_high_c, temp_avg_c, rh_low_pct, rh_high_pct, rh_avg_pct)
  select d.warehouse_profile_id, d.bay_code, d.sensor_id, min(b.rack_tier), d.hour_at, count(*),
         min(b.temp_c), max(b.temp_c), round(avg(b.temp_c), 2), min(b.rh_pct), max(b.rh_pct), round(avg(b.rh_pct), 2)
    from pg_temp.retention_due d
    join public.warehouse_bay_readings b on b.warehouse_profile_id = d.warehouse_profile_id and b.sensor_id = d.sensor_id
     and b.bay_code = d.bay_code and b.recorded_at >= d.hour_at and b.recorded_at < d.hour_at + interval '1 hour'
   where not exists (select 1 from public.warehouse_reading_import_undos u where u.import_id = b.import_id)
     and d.hour_at >= now() - interval '5 years'
   group by 1, 2, 3, 5
  on conflict do nothing;

  with gone as (
    delete from public.warehouse_bay_readings b using pg_temp.retention_due d
     where b.warehouse_profile_id = d.warehouse_profile_id and b.sensor_id = d.sensor_id and b.bay_code = d.bay_code
       and b.recorded_at >= d.hour_at and b.recorded_at < d.hour_at + interval '1 hour'
    returning b.warehouse_profile_id, b.recorded_at
  ), logged as (
    insert into public.warehouse_retention_log (warehouse_profile_id, what, rows_removed, oldest_at, newest_at, rule_version)
    select g.warehouse_profile_id, 'readings', count(*), min(g.recorded_at), max(g.recorded_at), v_rule from gone g group by 1
    returning rows_removed)
  select coalesce(sum(l.rows_removed), 0) into v_readings from logged l;

  with gone as (
    delete from public.warehouse_climate_hours h
     where h.hour_at < now() - interval '5 years'
       and not public.warehouse_time_is_held(h.warehouse_profile_id, h.bay_code, h.hour_at, h.hour_at + interval '1 hour')
       and not exists (select 1 from public.warehouse_storage_records s
                        where s.warehouse_profile_id = h.warehouse_profile_id and s.bay_code = h.bay_code
                          and s.stay_from < h.hour_at + interval '1 hour' and s.stay_to > h.hour_at
                          and s.stay_to > now() - interval '5 years')
    returning h.warehouse_profile_id, h.hour_at
  ), logged as (
    insert into public.warehouse_retention_log (warehouse_profile_id, what, rows_removed, oldest_at, newest_at, rule_version)
    select g.warehouse_profile_id, 'hours', count(*), min(g.hour_at), max(g.hour_at), v_rule from gone g group by 1
    returning rows_removed)
  select coalesce(sum(l.rows_removed), 0) into v_hours from logged l;

  with gone as (
    delete from public.warehouse_storage_records s
     where s.stay_to < now() - interval '5 years'
       and not public.warehouse_time_is_held(s.warehouse_profile_id, s.bay_code, s.stay_from, s.stay_to)
    returning s.warehouse_profile_id, s.stay_to
  ), logged as (
    insert into public.warehouse_retention_log (warehouse_profile_id, what, rows_removed, oldest_at, newest_at, rule_version)
    select g.warehouse_profile_id, 'records', count(*), min(g.stay_to), max(g.stay_to), v_rule from gone g group by 1
    returning rows_removed)
  select coalesce(sum(l.rows_removed), 0) into v_records from logged l;

  perform set_config('auctum.retention_job', 'off', true);
  return jsonb_build_object('ran', true, 'readings', v_readings, 'hours', v_hours, 'records', v_records, 'rule', v_rule);
end $$;

-- ─── 9. What people can do ───────────────────────────────────────────────────
/* What the next pass would remove, per warehouse. It changes nothing. */
create or replace function public.warehouse_retention_preview()
returns table (facility_name text, readings bigint, oldest_at timestamptz, newest_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then
    raise exception 'ADMIN_ONLY: only a platform admin can see this' using errcode = '42501';
  end if;
  return query
    select p.facility_name::text, sum(d.readings)::bigint, min(d.hour_at), max(d.hour_at)
      from public.warehouse_hours_due(20000) d join public.warehouse_partner_profiles p on p.id = d.warehouse_profile_id
     group by p.id, p.facility_name order by 2 desc;
end $$;

create or replace function public.set_warehouse_retention(p_enabled boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then
    raise exception 'ADMIN_ONLY: only a platform admin can change this' using errcode = '42501';
  end if;
  if p_enabled is null then raise exception 'CHOICE_NEEDED: say on or off'; end if;
  update public.warehouse_retention_settings set enabled = p_enabled, changed_by = auth.uid(), changed_at = now() where only_row;
  return p_enabled;
end $$;

/* Opens a hold. The warehouse, a platform admin, or the importer who owns the lot can open one. */
create or replace function public.open_warehouse_reading_hold(
  p_profile uuid, p_lot text, p_bay text, p_from timestamptz, p_to timestamptz, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_lot text := upper(trim(p_lot)); v_bay text := nullif(upper(trim(p_bay)), '');
begin
  if auth.uid() is null or not (
       public.runs_warehouse(p_profile) or public.is_platform_admin()
       or exists (select 1 from public.warehouse_release_events e
                   where e.warehouse_profile_id = p_profile and e.tenant_id = auth.uid() and upper(e.lot_code) = v_lot)) then
    raise exception 'HOLD_NOT_ALLOWED: only the warehouse or the lot''s importer can hold its readings' using errcode = '42501';
  end if;
  insert into public.warehouse_reading_holds (warehouse_profile_id, lot_code, bay_code, held_from, held_to, reason, opened_by)
  values (p_profile, v_lot, v_bay, p_from, p_to, p_reason, auth.uid()) returning id into v_id;
  return v_id;
end $$;

/* Ends a hold. One side of a dispute can't end it alone, so this needs a platform admin. */
create or replace function public.release_warehouse_reading_hold(p_hold uuid, p_outcome text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_platform_admin() then
    raise exception 'ADMIN_ONLY: ask AUCTUM to end a hold, so neither side can end it alone' using errcode = '42501';
  end if;
  if not exists (select 1 from public.warehouse_reading_holds h where h.id = p_hold) then
    raise exception 'HOLD_NOT_FOUND: there is no hold with that id';
  end if;
  insert into public.warehouse_reading_hold_releases (hold_id, released_by, outcome) values (p_hold, auth.uid(), p_outcome)
  on conflict do nothing;
  return true;
end $$;

/* Saves a finished storage record. A correction names the record it replaces. */
create or replace function public.save_warehouse_storage_record(
  p_profile uuid, p_lot text, p_bay text, p_from timestamptz, p_to timestamptz, p_body text, p_engine_version text, p_supersedes uuid default null)
returns table (id uuid, body_sha256 text) language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.runs_warehouse(p_profile) then
    raise exception 'WAREHOUSE_NOT_ACTIVE: only an approved warehouse can save a storage record' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to <= p_from or p_to > p_from + interval '2 years' or p_to > now() + interval '10 minutes' then
    raise exception 'STAY_NOT_VALID: the stay must have ended, after it started, and last no more than 2 years';
  end if;
  if p_supersedes is not null and not exists (
       select 1 from public.warehouse_storage_records s where s.id = p_supersedes and s.warehouse_profile_id = p_profile) then
    raise exception 'RECORD_NOT_FOUND: the record this replaces isn''t one of yours';
  end if;
  return query
    insert into public.warehouse_storage_records as r
      (warehouse_profile_id, lot_code, bay_code, stay_from, stay_to, body, body_sha256, engine_version, supersedes, created_by)
    values (p_profile, upper(trim(p_lot)), upper(trim(p_bay)), p_from, p_to, p_body,
            encode(sha256(convert_to(p_body, 'UTF8')), 'hex'), p_engine_version, p_supersedes, auth.uid())
    returning r.id, r.body_sha256;
end $$;

revoke all on function public.warehouse_retention_guard() from public, anon, authenticated;
revoke all on function public.warehouse_time_is_held(uuid, text, timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.warehouse_hours_due(integer) from public, anon, authenticated;
revoke all on function public.warehouse_retention_tick(integer) from public, anon, authenticated;
revoke all on function public.warehouse_retention_preview() from public, anon;
revoke all on function public.set_warehouse_retention(boolean) from public, anon;
revoke all on function public.open_warehouse_reading_hold(uuid, text, text, timestamptz, timestamptz, text) from public, anon;
revoke all on function public.release_warehouse_reading_hold(uuid, text) from public, anon;
revoke all on function public.save_warehouse_storage_record(uuid, text, text, timestamptz, timestamptz, text, text, uuid) from public, anon;
grant execute on function public.warehouse_retention_preview() to authenticated;
grant execute on function public.set_warehouse_retention(boolean) to authenticated;
grant execute on function public.open_warehouse_reading_hold(uuid, text, text, timestamptz, timestamptz, text) to authenticated;
grant execute on function public.release_warehouse_reading_hold(uuid, text) to authenticated;
grant execute on function public.save_warehouse_storage_record(uuid, text, text, timestamptz, timestamptz, text, text, uuid) to authenticated;

-- ─── 10. Schedule: every 10 minutes from 07:00 to 09:50 UTC, a quiet time in the US ──
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('warehouse_retention', '*/10 7-9 * * *', 'select public.warehouse_retention_tick()');
  end if;
end $$;

commit;
notify pgrst, 'reload schema';
