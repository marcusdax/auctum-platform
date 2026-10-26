-- Phase 1 — identity + data safety (2/2): admin-only "Delete all demo data".
--
-- Hash chains, deliberately:
--   * transparency_log is append-only (trigger forbid_change) and is the Merkle
--     log. The purge NEVER touches it: the tree and every published root stay
--     valid. Leaves whose ref_id pointed at a purged row are recorded in
--     demo_purge_tombstones (table_name='transparency_log', row_id=ref_id,
--     seq) so a verifier can tell "row purged as demo" from "row missing".
--   * trust_badges / story_entries / recipe_versions carry per-entity
--     hash/prev_hash chains. Before a hashed row is deleted, its id, hash and
--     prev_hash are copied into demo_purge_tombstones, so any surviving
--     successor's prev_hash still resolves to a recorded hash.
--   * The 11 demo LOGIN accounts are not deleted (auth users stay, flagged
--     is_demo and hidden); their content is purged. Seed profiles
--     (user_id is null) are deleted.

-- Append-only guard: allow deletes ONLY inside admin_purge_demo (transaction-local
-- flag + platform admin). transparency_log and tree_heads are never bypassable.
create or replace function public.forbid_change()
 returns trigger language plpgsql as $function$
declare v_owner text;
begin
  if tg_op = 'DELETE' then
    v_owner := to_jsonb(old) ->> 'account_id';
    if v_owner is not null and not exists (select 1 from auth.users where id = v_owner::uuid) then
      return old;
    end if;
    if tg_table_name not in ('transparency_log', 'tree_heads')
       and coalesce(current_setting('auctum.demo_purge', true), '') = 'on'
       and public.is_platform_admin() then
      return old;
    end if;
  end if;
  raise exception '% is append-only (% refused)', tg_table_name, lower(tg_op) using errcode = '42501';
end $function$;

create table if not exists public.demo_purge_tombstones (
  id bigint generated always as identity primary key,
  table_name text not null,
  row_id uuid,
  seq bigint,
  hash text,
  prev_hash text,
  note text,
  purged_at timestamptz not null default now(),
  purged_by uuid
);
alter table public.demo_purge_tombstones enable row level security;
drop policy if exists demo_purge_tombstones_admin on public.demo_purge_tombstones;
create policy demo_purge_tombstones_admin on public.demo_purge_tombstones for select to authenticated
  using (public.is_platform_admin());

-- tenant tables whose sample rows have account_id is null
create or replace function public._demo_tenant_tables() returns text[]
language sql immutable as $$
  select array['automations','campaign_deliveries','campaigns','certificates','crm_activities',
    'crm_contacts','farm_logs','form_definitions','green_inventory','inventory_moves','loyalty_cards',
    'pos_sales','quality_inspections','recipe_lines','referral_codes','referral_events','review_sources',
    'score_rules','stamp_events','subscribers','cycle_ledger','price_lists','rfq_quotes','rfqs']
$$;

create or replace function public._row_exists(p_table text, p_id uuid) returns boolean
language plpgsql stable set search_path = public as $$
declare ok boolean;
begin
  execute format('select exists (select 1 from public.%I where id = $1)', p_table) into ok using p_id;
  return ok;
end $$;
revoke all on function public._row_exists(text, uuid) from public, anon, authenticated;

create or replace function public.admin_demo_summary() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare out jsonb := '{}'::jsonb; t text; n bigint;
begin
  perform public.admin_guard();
  out := out || jsonb_build_object(
    'profiles', (select count(*) from profiles where is_demo),
    'seed_profiles', (select count(*) from profiles where is_demo and user_id is null),
    'demo_logins', (select count(*) from accounts where is_demo));
  foreach t in array public._demo_tenant_tables() loop
    execute format('select count(*) from public.%I where account_id is null or account_id in (select user_id from accounts where is_demo)', t) into n;
    if n > 0 then out := out || jsonb_build_object(t, n); end if;
  end loop;
  return out;
end $$;

create or replace function public.admin_purge_demo(p_confirm text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  actor uuid := public.admin_guard();
  r record; t text; n bigint; pass int; left_over int; blocker text;
  counts jsonb := '{}'::jsonb;
begin
  if p_confirm is distinct from 'DELETE DEMO DATA' then
    raise exception 'type DELETE DEMO DATA to confirm' using errcode = '22023';
  end if;

  create temp table _demo on commit drop as select id from profiles where is_demo;
  create temp table _demo_users on commit drop as select user_id from accounts where is_demo;
  create temp table _hashed on commit drop as
    select 'trust_badges'::text t, id, hash::text h, prev_hash::text ph from trust_badges
    union all select 'story_entries', id, hash::text, prev_hash::text from story_entries
    union all select 'recipe_versions', id, hash::text, prev_hash::text from recipe_versions
    union all select 'certificates', id, null, null from certificates
    union all select 'green_inventory', id, null, null from green_inventory
    union all select 'fermentation_entries', id, null, null from fermentation_entries
    union all select 'fermentation_qc_checks', id, null, null from fermentation_qc_checks
    union all select 'custom_lot_events', id, null, null from custom_lot_events;
  perform set_config('auctum.demo_purge', 'on', true);

  -- badges have no FK to their entity: remove those on demo profiles / lots / listings
  delete from trust_badges b where b.entity_id in (select id from _demo)
     or b.entity_id in (select id from lots where owner_id in (select id from _demo))
     or b.entity_id in (select id from listings where seller_id in (select id from _demo));
  get diagnostics n = row_count; counts := counts || jsonb_build_object('trust_badges', n);

  -- rows that point at a demo listing / lot: real members' rows are kept and
  -- detached (FK set null); sample rows are removed
  create temp table _demo_things on commit drop as
    select id from listings where seller_id in (select id from _demo)
    union select id from lots where owner_id in (select id from _demo);
  for pass in 1..4 loop
  for r in
    select c.conrelid::regclass::text tbl, a.attname col, not a.attnotnull nullable,
           exists (select 1 from pg_attribute x where x.attrelid = c.conrelid and x.attname = 'account_id' and not x.attisdropped) has_acct
      from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.confrelid in ('public.listings'::regclass, 'public.lots'::regclass)
       and c.confdeltype = 'a' and c.connamespace = 'public'::regnamespace
  loop
    if r.nullable and r.has_acct then
      execute format('update %s set %I = null where %I in (select id from _demo_things) and account_id is not null and account_id not in (select user_id from _demo_users)', r.tbl, r.col, r.col);
      get diagnostics n = row_count;
      if n > 0 then counts := counts || jsonb_build_object('detached_' || r.tbl, n); end if;
    end if;
    begin
      execute format('delete from %s where %I in (select id from _demo_things)', r.tbl, r.col);
    exception when foreign_key_violation then null;  -- retried next pass / profile passes
    end;
  end loop;
  end loop;

  -- every FK column that points at profiles: repeat passes until NO ACTION
  -- children are gone (cascades take care of the rest)
  for pass in 1..6 loop
    left_over := 0;
    for r in
      select c.conrelid::regclass::text tbl, a.attname col
        from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
       where c.contype = 'f' and c.confrelid = 'public.profiles'::regclass and c.connamespace = 'public'::regnamespace
    loop
      begin
        execute format('delete from %s where %I in (select id from _demo)', r.tbl, r.col);
        get diagnostics n = row_count;
        if n > 0 then counts := counts || jsonb_build_object(r.tbl, coalesce((counts->>r.tbl)::bigint, 0) + n); end if;
      exception when foreign_key_violation then
        left_over := left_over + 1;
        blocker := r.tbl || '.' || r.col || ': ' || sqlerrm;
      end;
    end loop;
    exit when left_over = 0;
  end loop;
  if left_over > 0 then raise exception 'demo purge blocked by foreign keys (%)', blocker; end if;

  -- sample tenant rows + demo logins' tenant rows
  foreach t in array public._demo_tenant_tables() loop
    execute format('delete from public.%I where account_id is null or account_id in (select user_id from _demo_users)', t);
    get diagnostics n = row_count;
    if n > 0 then counts := counts || jsonb_build_object(t, n); end if;
  end loop;

  -- seed profiles go; demo login profiles stay (hidden) so their accounts keep working
  delete from profiles where id in (select id from _demo) and user_id is null;
  get diagnostics n = row_count; counts := counts || jsonb_build_object('profiles', n);

  -- tombstones: hashed rows that no longer exist ...
  insert into demo_purge_tombstones (table_name, row_id, hash, prev_hash, purged_by)
  select h.t, h.id, h.h, h.ph, actor from _hashed h
   where not public._row_exists(h.t, h.id);
  get diagnostics n = row_count; counts := counts || jsonb_build_object('tombstoned_hashed', n);

  -- ... and Merkle leaves whose subject is gone (the log itself is untouched)
  insert into demo_purge_tombstones (table_name, row_id, seq, note, purged_by)
  select 'transparency_log', tl.ref_id, tl.seq, tl.leaf_type, actor from transparency_log tl
   where not exists (select 1 from demo_purge_tombstones d where d.table_name = 'transparency_log' and d.seq = tl.seq)
     and ((tl.leaf_type = 'badge' and not exists (select 1 from trust_badges x where x.id = tl.ref_id))
       or (tl.leaf_type = 'farm_log' and not exists (select 1 from farm_logs x where x.id = tl.ref_id))
       or (tl.leaf_type = 'roast_version' and not exists (select 1 from recipe_versions x where x.id = tl.ref_id))
       or (tl.leaf_type = 'benchmark' and not exists (select 1 from price_benchmarks x where x.id = tl.ref_id)));
  get diagnostics n = row_count; counts := counts || jsonb_build_object('tombstoned_log_leaves', n);

  perform set_config('auctum.demo_purge', 'off', true);
  perform public.admin_log('purge_demo', 'demo', counts);
  return counts;
end $$;

revoke all on function public.admin_purge_demo(text) from public, anon;
revoke all on function public.admin_demo_summary() from public, anon;
grant execute on function public.admin_purge_demo(text) to authenticated;
grant execute on function public.admin_demo_summary() to authenticated;
