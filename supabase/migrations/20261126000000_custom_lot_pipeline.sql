-- Custom-lot pipeline, Fermentation Lab and farmer group sells (additive only).
--
--   * custom_lots: one row per custom experimental lot — a community composition or a co-op pool —
--     carried through committed → harvest → fermentation → drying_milling → shipped → received →
--     roast_linked. Every move is an append-only custom_lot_events row and a transparency_log leaf.
--   * fermentation_entries: the Fermentation Lab's per-step readings (pH, Brix, temp, elapsed time,
--     photo) — each one a ledger leaf and, by default, a Feed update.
--   * fermentation_qc_checks: the QC SOP check forms embedded in each stage (pass/fail, measured vs
--     target, signer, photo REQUIRED). A lot cannot leave fermentation until every check on file passes.
--   * Farmer group sells are ordinary group_buy listings (so roasters and shops join them through the
--     existing Cooperative Purchase tool and group_buy_commits) with a custom_lots row carrying the
--     harvest date, readiness date, kg available and the Field Manual process.
-- All writes go through security-definer RPCs; tables are read-only to clients.

begin;

/* ---------------------------------------------------------------- ledger leaf types */

alter table public.transparency_log drop constraint if exists transparency_log_leaf_type_check;
alter table public.transparency_log add constraint transparency_log_leaf_type_check
  check (leaf_type in ('badge', 'benchmark', 'certificate', 'roast_version', 'farm_log', 'payment',
                       'custom_lot', 'ferment_entry', 'ferment_qc'));

/* ---------------------------------------------------------------- tables */

create table if not exists public.custom_lots (
  id uuid primary key default gen_random_uuid(),
  farmer_account_id uuid not null references auth.users (id) on delete cascade,
  seller_profile_id uuid references public.profiles (id) on delete set null,
  listing_id uuid references public.listings (id) on delete set null,
  source text not null check (source in ('composition', 'coop_pool')),
  composition_ref text,
  title text not null check (length(btrim(title)) between 3 and 160),
  recipe_number int check (recipe_number between 1 and 99),
  harvest_date date,
  ready_date date,
  kg_available numeric(10,2) check (kg_available is null or kg_available > 0),
  stage text not null default 'committed'
    check (stage in ('committed', 'harvest', 'fermentation', 'drying_milling', 'shipped', 'received', 'roast_linked')),
  roast_version_id uuid references public.recipe_versions (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ready_date is null or harvest_date is null or ready_date >= harvest_date)
);
create index if not exists custom_lots_listing on public.custom_lots (listing_id);

create table if not exists public.custom_lot_events (
  id uuid primary key default gen_random_uuid(),
  custom_lot_id uuid not null references public.custom_lots (id) on delete cascade,
  stage text not null,
  actor_id uuid references auth.users (id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists custom_lot_events_lot on public.custom_lot_events (custom_lot_id, created_at);

create table if not exists public.fermentation_entries (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users (id) on delete cascade,
  custom_lot_id uuid references public.custom_lots (id) on delete set null,
  recipe_number int not null check (recipe_number between 1 and 99),
  step_index int not null check (step_index >= 0),
  stage text not null check (stage in ('harvest', 'fermentation', 'drying_milling')),
  ph numeric(4,2) check (ph is null or ph between 0 and 14),
  brix numeric(5,2) check (brix is null or brix between 0 and 100),
  temp_c numeric(5,2) check (temp_c is null or temp_c between -10 and 90),
  elapsed_min int check (elapsed_min is null or elapsed_min >= 0),
  photo_path text,
  note text,
  feed_post_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists fermentation_entries_lot on public.fermentation_entries (custom_lot_id, created_at);

create table if not exists public.fermentation_qc_checks (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users (id) on delete cascade,
  custom_lot_id uuid references public.custom_lots (id) on delete set null,
  entry_id uuid references public.fermentation_entries (id) on delete set null,
  recipe_number int not null check (recipe_number between 1 and 99),
  stage text not null check (stage in ('harvest', 'fermentation', 'drying_milling')),
  check_label text not null check (length(btrim(check_label)) > 0),
  target text not null,
  measured text not null check (length(btrim(measured)) > 0),
  passed boolean not null,
  signer text not null check (length(btrim(signer)) >= 2),
  photo_path text not null check (length(btrim(photo_path)) > 0),
  created_at timestamptz not null default now()
);
create index if not exists fermentation_qc_lot on public.fermentation_qc_checks (custom_lot_id, stage);

do $$
declare t text;
begin
  foreach t in array array['custom_lot_events', 'fermentation_entries', 'fermentation_qc_checks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop trigger if exists append_only on public.%I', t);
    execute format('create trigger append_only before update or delete on public.%I for each row execute function public.forbid_change()', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to anon, authenticated using (true)', t || '_read', t);
    execute format('revoke insert, update, delete on table public.%I from anon, authenticated', t);
  end loop;
end $$;
alter table public.custom_lots enable row level security;
drop policy if exists custom_lots_read on public.custom_lots;
create policy custom_lots_read on public.custom_lots for select to anon, authenticated using (true);
revoke insert, update, delete on table public.custom_lots from anon, authenticated;

/* ---------------------------------------------------------------- photos */

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('ferment-photos', 'ferment-photos', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
  on conflict (id) do nothing;
drop policy if exists ferment_photos_insert on storage.objects;
create policy ferment_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'ferment-photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists ferment_photos_read on storage.objects;
create policy ferment_photos_read on storage.objects for select to anon, authenticated using (bucket_id = 'ferment-photos');

/* ---------------------------------------------------------------- helpers */

create or replace function public.custom_lot_stage_rank(p_stage text) returns int
language sql immutable as $$
  select array_position(array['committed', 'harvest', 'fermentation', 'drying_milling', 'shipped', 'received', 'roast_linked'], p_stage);
$$;

create or replace function public.custom_lot_leaf(p_lot uuid, p_stage text, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare v_rev int;
begin
  select coalesce(max(revision), 0) + 1 into v_rev from transparency_log where leaf_type = 'custom_lot' and ref_id = p_lot;
  insert into transparency_log (leaf_type, ref_id, revision, leaf) values ('custom_lot', p_lot, v_rev, jsonb_build_object(
    'kind', 'custom_lot', 'id', p_lot, 'stage', p_stage, 'note', p_note, 'revision', v_rev, 'at', now()));
end $$;
revoke all on function public.custom_lot_leaf(uuid, text, text) from public, anon, authenticated;

/* ---------------------------------------------------------------- farmer: create a group sell */

create or replace function public.create_custom_lot_offer(
  p_title text, p_recipe int, p_harvest date, p_ready date, p_kg numeric, p_min_commit numeric,
  p_price numeric, p_source text default 'coop_pool', p_composition text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_profile uuid; v_listing uuid; v_lot uuid;
begin
  if v_uid is null then raise exception 'sign in to open a group sell' using errcode = '42501'; end if;
  if (select persona_tier from accounts where user_id = v_uid) is distinct from 'farmer' then
    raise exception 'group sells are opened by farmers' using errcode = '42501';
  end if;
  if p_harvest is null or p_ready is null or p_ready < p_harvest then raise exception 'readiness date must be on or after harvest date'; end if;
  if not (p_kg > 0) or not (p_min_commit > 0) or p_min_commit > p_kg then raise exception 'min commit must be positive and no more than kg available'; end if;
  if not (p_price > 0) then raise exception 'price per kg must be positive'; end if;
  select profile_id into v_profile from accounts where user_id = v_uid;
  insert into listings (seller_id, listing_type, title, description, price_per_kg, quantity_kg, min_commit_kg, deadline, status)
    values (v_profile, 'group_buy', btrim(p_title),
            'Custom experimental lot — group sell. Field Manual process ' || coalesce(p_recipe::text, '—') || '. Ready ' || p_ready::text || '.',
            p_price, p_kg, p_min_commit, p_harvest, 'open')
    returning id into v_listing;
  insert into custom_lots (farmer_account_id, seller_profile_id, listing_id, source, composition_ref, title, recipe_number, harvest_date, ready_date, kg_available)
    values (v_uid, v_profile, v_listing, coalesce(p_source, 'coop_pool'), p_composition, btrim(p_title), p_recipe, p_harvest, p_ready, p_kg)
    returning id into v_lot;
  insert into custom_lot_events (custom_lot_id, stage, actor_id, note) values (v_lot, 'committed', v_uid, 'group sell opened');
  perform public.custom_lot_leaf(v_lot, 'committed', 'group sell opened');
  return jsonb_build_object('customLotId', v_lot, 'listingId', v_listing);
end $$;
revoke all on function public.create_custom_lot_offer(text, int, date, date, numeric, numeric, numeric, text, text) from public, anon;
grant execute on function public.create_custom_lot_offer(text, int, date, date, numeric, numeric, numeric, text, text) to authenticated;

/* ---------------------------------------------------------------- advance a stage */

-- Farmer moves committed → … → shipped; a committed buyer marks received and links the roast version.
-- Leaving fermentation needs at least one QC check on file and every check for the lot passing.
create or replace function public.advance_custom_lot(p_lot uuid, p_stage text, p_note text default null, p_roast_version uuid default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); l custom_lots; v_buyer boolean;
begin
  select * into l from custom_lots where id = p_lot for update;
  if l.id is null then raise exception 'custom lot not found'; end if;
  if public.custom_lot_stage_rank(p_stage) is distinct from public.custom_lot_stage_rank(l.stage) + 1 then
    raise exception 'stages move one at a time: % → %', l.stage, p_stage;
  end if;
  v_buyer := exists (select 1 from group_buy_commits c join accounts a on a.profile_id = c.buyer_id
                     where c.listing_id = l.listing_id and a.user_id = v_uid);
  if p_stage in ('received', 'roast_linked') then
    if not v_buyer then raise exception 'only a committed buyer can mark %', p_stage using errcode = '42501'; end if;
  elsif v_uid is distinct from l.farmer_account_id then
    raise exception 'only the farmer moves the lot to %', p_stage using errcode = '42501';
  end if;
  if p_stage = 'drying_milling' then
    if not exists (select 1 from fermentation_qc_checks where custom_lot_id = l.id and stage = 'fermentation') then
      raise exception 'record the fermentation QC checks before drying';
    end if;
    if exists (select 1 from fermentation_qc_checks where custom_lot_id = l.id and not passed) then
      raise exception 'a QC check failed — re-check and sign a passing record before moving on';
    end if;
  end if;
  if p_stage = 'roast_linked' then
    if p_roast_version is null or not exists (select 1 from recipe_versions where id = p_roast_version) then
      raise exception 'link an existing roast version';
    end if;
    update custom_lots set roast_version_id = p_roast_version where id = l.id;
  end if;
  update custom_lots set stage = p_stage, updated_at = now() where id = l.id;
  insert into custom_lot_events (custom_lot_id, stage, actor_id, note) values (l.id, p_stage, v_uid, nullif(btrim(coalesce(p_note, '')), ''));
  perform public.custom_lot_leaf(l.id, p_stage, p_note);
  return jsonb_build_object('customLotId', l.id, 'stage', p_stage);
end $$;
revoke all on function public.advance_custom_lot(uuid, text, text, uuid) from public, anon;
grant execute on function public.advance_custom_lot(uuid, text, text, uuid) to authenticated;

/* ---------------------------------------------------------------- Fermentation Lab entries */

create or replace function public.log_fermentation_entry(
  p_recipe int, p_step int, p_stage text, p_ph numeric, p_brix numeric, p_temp numeric, p_minutes int,
  p_photo text, p_note text, p_lot uuid default null, p_post boolean default true
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); e fermentation_entries; v_profile uuid; v_post uuid;
begin
  if v_uid is null then raise exception 'sign in to log a reading' using errcode = '42501'; end if;
  if p_lot is not null and not exists (select 1 from custom_lots where id = p_lot and farmer_account_id = v_uid) then
    raise exception 'not your custom lot' using errcode = '42501';
  end if;
  if p_ph is null and p_brix is null and p_temp is null and p_minutes is null and p_photo is null then
    raise exception 'record at least one reading or a photo';
  end if;
  insert into fermentation_entries (account_id, custom_lot_id, recipe_number, step_index, stage, ph, brix, temp_c, elapsed_min, photo_path, note)
    values (v_uid, p_lot, p_recipe, p_step, p_stage, p_ph, p_brix, p_temp, p_minutes, nullif(p_photo, ''), left(nullif(btrim(coalesce(p_note, '')), ''), 2000))
    returning * into e;
  insert into transparency_log (leaf_type, ref_id, revision, leaf) values ('ferment_entry', e.id, 1, jsonb_build_object(
    'kind', 'ferment_entry', 'id', e.id, 'custom_lot_id', e.custom_lot_id, 'recipe', e.recipe_number, 'step', e.step_index,
    'stage', e.stage, 'ph', e.ph, 'brix', e.brix, 'temp_c', e.temp_c, 'elapsed_min', e.elapsed_min, 'photo', e.photo_path, 'created_at', e.created_at));
  if coalesce(p_post, true) then
    select profile_id into v_profile from accounts where user_id = v_uid;
    if v_profile is not null then
      insert into feed_posts (author_id, post_type, persona_scope, title, content, media_url)
        values (v_profile, 'update', 'all', 'Fermentation Lab · process ' || e.recipe_number || ' · step ' || (e.step_index + 1),
                concat_ws(' · ', case when e.ph is not null then 'pH ' || e.ph end, case when e.brix is not null then e.brix || ' °Bx' end,
                          case when e.temp_c is not null then e.temp_c || ' °C' end, case when e.elapsed_min is not null then e.elapsed_min || ' min' end,
                          coalesce(e.note, 'Ledgered reading')),
                case when e.photo_path is not null then 'ferment-photos/' || e.photo_path end)
        returning id into v_post;
    end if;
  end if;
  return jsonb_build_object('entryId', e.id, 'postId', v_post);
end $$;
revoke all on function public.log_fermentation_entry(int, int, text, numeric, numeric, numeric, int, text, text, uuid, boolean) from public, anon;
grant execute on function public.log_fermentation_entry(int, int, text, numeric, numeric, numeric, int, text, text, uuid, boolean) to authenticated;

create or replace function public.record_qc_check(
  p_recipe int, p_stage text, p_check text, p_target text, p_measured text, p_passed boolean, p_signer text,
  p_photo text, p_entry uuid default null, p_lot uuid default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); q fermentation_qc_checks;
begin
  if v_uid is null then raise exception 'sign in to sign a QC check' using errcode = '42501'; end if;
  if p_lot is not null and not exists (select 1 from custom_lots where id = p_lot and farmer_account_id = v_uid) then
    raise exception 'not your custom lot' using errcode = '42501';
  end if;
  if coalesce(btrim(p_photo), '') = '' then raise exception 'a QC check needs its photo'; end if;
  insert into fermentation_qc_checks (account_id, custom_lot_id, entry_id, recipe_number, stage, check_label, target, measured, passed, signer, photo_path)
    values (v_uid, p_lot, p_entry, p_recipe, p_stage, btrim(p_check), coalesce(p_target, ''), btrim(p_measured), p_passed, btrim(p_signer), p_photo)
    returning * into q;
  insert into transparency_log (leaf_type, ref_id, revision, leaf) values ('ferment_qc', q.id, 1, jsonb_build_object(
    'kind', 'ferment_qc', 'id', q.id, 'custom_lot_id', q.custom_lot_id, 'entry_id', q.entry_id, 'recipe', q.recipe_number, 'stage', q.stage,
    'check', q.check_label, 'target', q.target, 'measured', q.measured, 'passed', q.passed, 'signer', q.signer, 'photo', q.photo_path,
    'created_at', q.created_at));
  return jsonb_build_object('checkId', q.id, 'passed', q.passed);
end $$;
revoke all on function public.record_qc_check(int, text, text, text, text, boolean, text, text, uuid, uuid) from public, anon;
grant execute on function public.record_qc_check(int, text, text, text, text, boolean, text, text, uuid, uuid) to authenticated;

/* ---------------------------------------------------------------- tool registry + entitlement */

insert into public.tools (slug, name, primitive, owner_tier, description)
  values ('fermentation-lab', 'Fermentation Lab', 'biz', 'farmer', 'Field Manual processes, step by step — readings, photos and QC checks to the ledger.')
  on conflict (slug) do nothing;

update public.billing_plans set features = features || array['tool:fermentation-lab']::text[], updated_at = now()
  where code = 'farmer_free' and not ('tool:fermentation-lab' = any (features));

notify pgrst, 'reload schema';
commit;
