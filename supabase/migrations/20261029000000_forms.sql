-- Field forms library, submissions, photos and ODK Collect interop (getodk/collect pattern;
-- OSS embedding status, priority 8) — plus farmOS fermentation series (priority 9).
--
--   form_definitions   versioned XLSForm surveys (account NULL = the shared built-ins, seeded
--                      from src/lib/forms.ts); a co-op publishes its own versions.
--   form_submissions   one row per finalized form instance, idempotent on instance_id (offline
--                      outboxes and ODK Collect may resend). A harvest submission also writes
--                      public.harvest_logs; a fermentation submission writes the readings series.
--   odk_tokens         per-device tokens for the odk Edge Function (OpenRosa formList,
--                      form download, submission) — real ODK Collect phones post straight in.
--   storage            private bucket field-photos, one folder per account.

begin;

create table if not exists public.form_definitions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references auth.users (id) on delete cascade,
  form_id text not null check (form_id ~ '^[a-z][a-z0-9_]{1,40}$'),
  version int not null check (version > 0),
  title text not null,
  survey jsonb not null,
  published boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists form_definitions_key on public.form_definitions (coalesce(account_id, '00000000-0000-0000-0000-000000000000'::uuid), form_id, version);

create table if not exists public.form_submissions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references auth.users (id) on delete cascade,
  form_id text not null,
  version int not null,
  instance_id text not null,
  data jsonb not null,
  media jsonb not null default '[]'::jsonb,
  source text not null default 'web' check (source in ('web', 'odk_collect')),
  harvest_log_id uuid,
  submitted_at timestamptz not null default now(),
  unique (account_id, instance_id)
);

-- farmOS: a fermentation log is a time series of readings
create table if not exists public.fermentation_readings (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references auth.users (id) on delete cascade,
  submission_id uuid not null references public.form_submissions (id) on delete cascade,
  plot_id uuid,
  method text,
  started date,
  hour int not null,
  temp_c numeric(5, 2),
  ph numeric(4, 2),
  brix numeric(4, 1)
);

create table if not exists public.odk_tokens (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users (id) on delete cascade,
  label text not null default 'ODK Collect',
  token_sha256 text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

do $$
declare t text;
begin
  foreach t in array array['form_definitions', 'form_submissions', 'fermentation_readings', 'odk_tokens'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select on table public.%I to authenticated', t);
  end loop;
end $$;
grant select on public.form_definitions to anon;
drop policy if exists form_definitions_read on public.form_definitions;
create policy form_definitions_read on public.form_definitions for select to anon, authenticated using (account_id is null or account_id = auth.uid());
drop policy if exists form_submissions_own on public.form_submissions;
create policy form_submissions_own on public.form_submissions for select to authenticated using (account_id = auth.uid());
drop policy if exists fermentation_own on public.fermentation_readings;
create policy fermentation_own on public.fermentation_readings for select to authenticated using (account_id = auth.uid());
drop policy if exists odk_tokens_own on public.odk_tokens;
create policy odk_tokens_own on public.odk_tokens for select to authenticated using (account_id = auth.uid());

/* ---------------------------------------------------------------- publish / submit */

create or replace function public.publish_form(p_form_id text, p_title text, p_survey jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  if not public.tenant_can('tool:harvest-log') then raise exception 'sign in to publish forms' using errcode = '42501'; end if;
  if jsonb_typeof(p_survey) <> 'array' or jsonb_array_length(p_survey) = 0 then raise exception 'survey is empty'; end if;
  select coalesce(max(version), 0) + 1 into v from form_definitions
   where form_id = p_form_id and (account_id = auth.uid() or account_id is null);
  insert into form_definitions (account_id, form_id, version, title, survey) values (auth.uid(), p_form_id, v, p_title, p_survey);
  return jsonb_build_object('formId', p_form_id, 'version', v);
end $$;

-- Writes the submission; derived rows (harvest log, fermentation series) come from the trigger.
create or replace function public.submit_form_for(p_account uuid, p_form_id text, p_version int, p_instance text, p_data jsonb, p_media jsonb, p_source text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s form_submissions;
begin
  if p_instance is null or length(p_instance) < 8 then raise exception 'instance id required'; end if;
  if not exists (select 1 from form_definitions where form_id = p_form_id and version = p_version and (account_id is null or account_id = p_account)) then
    raise exception 'unknown form % version %', p_form_id, p_version;
  end if;
  select * into s from form_submissions where account_id = p_account and instance_id = p_instance;
  if s.id is not null then return jsonb_build_object('submissionId', s.id, 'harvestLogId', s.harvest_log_id, 'duplicate', true); end if;
  perform set_config('app.tenant_write', 'on', true);
  insert into form_submissions (account_id, form_id, version, instance_id, data, media, source)
  values (p_account, p_form_id, p_version, p_instance, p_data, coalesce(p_media, '[]'::jsonb), p_source)
  returning * into s;
  perform set_config('app.tenant_write', 'off', true);
  select * into s from form_submissions where id = s.id;
  return jsonb_build_object('submissionId', s.id, 'harvestLogId', s.harvest_log_id, 'duplicate', false);
end $$;

create or replace function public.submit_form(p_form_id text, p_version int, p_instance text, p_data jsonb, p_media jsonb default '[]'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.tenant_can('tool:harvest-log') then raise exception 'sign in to submit' using errcode = '42501'; end if;
  return public.submit_form_for(auth.uid(), p_form_id, p_version, p_instance, p_data, p_media, 'web');
end $$;

create or replace function public.num_or_null(v text) returns numeric
language sql immutable as $$ select case when v ~ '^-?[0-9]+(\.[0-9]+)?$' then v::numeric end $$;

create or replace function public.submission_derive() returns trigger
language plpgsql security definer set search_path = public as $$
declare d jsonb := new.data; v_log uuid; v_profile uuid; r jsonb; v_plot uuid;
begin
  begin v_plot := (d ->> 'plot')::uuid; exception when others then v_plot := null; end;
  if new.form_id = 'harvest' then
    select profile_id into v_profile from accounts where user_id = new.account_id;
    insert into harvest_logs (plot_id, owner_id, harvest_date, weight_kg, moisture_pct, brix, ph, temp_c, note, synced, hash)
    values (v_plot, v_profile, (d ->> 'harvest_date')::date, public.num_or_null(d ->> 'weight_kg'), public.num_or_null(d ->> 'moisture_pct'),
            public.num_or_null(d ->> 'brix'), public.num_or_null(d ->> 'ph'), public.num_or_null(d ->> 'temp_c'),
            nullif(concat_ws(' · ', 'stage=' || (d ->> 'stage'), case when d ->> 'defects' <> '' then 'defects=' || (d ->> 'defects') end,
                             case when d ->> 'gps' <> '' then 'gps=' || (d ->> 'gps') end, case when d ->> 'pickers_kg' <> '' then 'pickers=' || (d ->> 'pickers_kg') || 'kg' end,
                             nullif(d ->> 'note', ''), 'form=harvest v' || new.version || ' ' || new.source), ''),
            true, encode(extensions.digest(new.instance_id || '|' || d::text, 'sha256'), 'hex'))
    returning id into v_log;
    update form_submissions set harvest_log_id = v_log where id = new.id;
  elsif new.form_id = 'fermentation' then
    for r in select * from jsonb_array_elements(coalesce(d -> 'readings', '[]'::jsonb)) loop
      insert into fermentation_readings (account_id, submission_id, plot_id, method, started, hour, temp_c, ph, brix)
      values (new.account_id, new.id, v_plot, d ->> 'method', (d ->> 'started')::date, (r ->> 'hour')::int,
              public.num_or_null(r ->> 'temp'), public.num_or_null(r ->> 'reading_ph'), public.num_or_null(r ->> 'reading_brix'));
    end loop;
    -- the series is also a farmOS activity log (hashed and appended to the transparency log)
    insert into farm_logs (plot_id, owner_id, log_type, name, quantity, unit, status, timestamp, notes, account_id)
    values (v_plot, new.account_id, 'activity', 'Fermentation — ' || coalesce(d ->> 'method', '?'), jsonb_array_length(coalesce(d -> 'readings', '[]'::jsonb)),
            'readings', 'done', coalesce((d ->> 'started')::timestamptz, now()), 'form submission ' || new.instance_id, new.account_id);
  end if;
  return new;
end $$;
drop trigger if exists submission_derive on public.form_submissions;
create trigger submission_derive after insert on public.form_submissions for each row execute function public.submission_derive();

/* ---------------------------------------------------------------- ODK device tokens */

create or replace function public.create_odk_token(p_label text default 'ODK Collect') returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_token text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  insert into odk_tokens (account_id, label, token_sha256) values (auth.uid(), left(coalesce(p_label, 'ODK Collect'), 60), encode(extensions.digest(v_token, 'sha256'), 'hex'));
  return jsonb_build_object('token', v_token);  -- shown once; only the hash is stored
end $$;

create or replace function public.revoke_odk_token(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update odk_tokens set revoked_at = now() where id = p_id and account_id = auth.uid();
$$;

create or replace function public.odk_account(p_token text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  update odk_tokens set last_used_at = now()
   where token_sha256 = encode(extensions.digest(p_token, 'sha256'), 'hex') and revoked_at is null
  returning account_id into v;
  return v;
end $$;

revoke all on function public.submit_form_for(uuid, text, int, text, jsonb, jsonb, text), public.odk_account(text) from public, anon, authenticated;
grant execute on function public.publish_form(text, text, jsonb), public.submit_form(text, int, text, jsonb, jsonb), public.create_odk_token(text), public.revoke_odk_token(uuid) to authenticated;

/* ---------------------------------------------------------------- storage: field photos */

do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('field-photos', 'field-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
    drop policy if exists field_photos_insert on storage.objects;
    create policy field_photos_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'field-photos' and (storage.foldername(name))[1] = auth.uid()::text);
    drop policy if exists field_photos_read on storage.objects;
    create policy field_photos_read on storage.objects for select to authenticated
      using (bucket_id = 'field-photos' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
end $$;

commit;

notify pgrst, 'reload schema';
