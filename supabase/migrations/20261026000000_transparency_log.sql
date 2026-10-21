-- Append-only transparency log with signed tree heads (Trillian pattern; OSS embedding status, priority 5).
--
-- Before: the browser re-derived leaves from source tables sorted by timestamp, so any new kind
-- of leaf or any edit silently changed history, and anyone could write a tree head.
-- After:
--   * public.transparency_log is the log itself: one row per attestation, in insertion order
--     (seq), never updated or deleted. Triggers append a leaf when a badge, price benchmark,
--     certificate, roast-recipe version (Artisan) or farm log (farmOS) is written — and a NEW
--     leaf when a badge or farm log changes, so history is kept rather than rewritten.
--   * Certificates, roast versions and tree heads are immutable at the database.
--   * Tree heads are computed and Ed25519-signed by the tree-head Edge Function (service role)
--     with the same RFC 6962 code the browser verifies with; heads can be mirrored to a witness.

begin;

create table if not exists public.transparency_log (
  seq bigint generated always as identity primary key,
  leaf_type text not null check (leaf_type in ('badge', 'benchmark', 'certificate', 'roast_version', 'farm_log')),
  ref_id uuid not null,
  revision int not null default 1,
  leaf jsonb not null,
  created_at timestamptz not null default now(),
  unique (leaf_type, ref_id, revision)
);

alter table public.transparency_log enable row level security;
revoke all on table public.transparency_log from anon, authenticated;
grant select on table public.transparency_log to anon, authenticated;
drop policy if exists transparency_log_read on public.transparency_log;
create policy transparency_log_read on public.transparency_log for select to anon, authenticated using (true);

create or replace function public.forbid_change() returns trigger
language plpgsql as $$
declare v_owner text;
begin
  -- rows may still go when their owner's account is erased (the cascade runs after the user row is gone)
  if tg_op = 'DELETE' then
    v_owner := to_jsonb(old) ->> 'account_id';
    if v_owner is not null and not exists (select 1 from auth.users where id = v_owner::uuid) then
      return old;
    end if;
  end if;
  raise exception '% is append-only (% refused)', tg_table_name, lower(tg_op) using errcode = '42501';
end $$;

drop trigger if exists append_only on public.transparency_log;
create trigger append_only before update or delete on public.transparency_log
  for each row execute function public.forbid_change();

alter table public.tree_heads
  add column if not exists signature text,
  add column if not exists key_id text,
  add column if not exists signed_at timestamptz,
  add column if not exists witnessed_at timestamptz;

do $$
declare t text;
begin
  foreach t in array array['tree_heads', 'certificates'] loop
    execute format('drop trigger if exists append_only on public.%I', t);
    execute format('create trigger append_only before update or delete on public.%I for each row execute function public.forbid_change()', t);
  end loop;
  -- roast-recipe versions are immutable: a change is a new version
  if to_regclass('public.recipe_versions') is not null then
    execute 'drop trigger if exists append_only on public.recipe_versions';
    execute 'create trigger append_only before update or delete on public.recipe_versions for each row execute function public.forbid_change()';
  end if;
end $$;

-- Leaf bodies: the attested fields plus "kind" (the browser hashes canonicalJson(leaf)).
create or replace function public.log_leaf_body(p_type text, r jsonb) returns jsonb
language sql immutable as $$
  select case p_type
    when 'badge' then jsonb_build_object('kind', 'badge', 'id', r->'id', 'entity_type', r->'entity_type', 'entity_id', r->'entity_id',
                                         'badge_type', r->'badge_type', 'status', r->'status', 'evidence_note', r->'evidence_note', 'created_at', r->'created_at')
    when 'benchmark' then jsonb_build_object('kind', 'benchmark', 'id', r->'id', 'origin', r->'origin', 'grade', r->'grade',
                                             'price_per_lb', r->'price_per_lb', 'source', r->'source', 'captured_at', r->'captured_at')
    when 'certificate' then jsonb_build_object('kind', 'certificate', 'id', r->'id', 'holder_label', r->'holder_label', 'course_id', r->'course_id',
                                               'course_title', r->'course_title', 'score_pct', r->'score_pct', 'cert_hash', r->'cert_hash', 'issued_at', r->'issued_at')
    when 'roast_version' then jsonb_build_object('kind', 'roast_version', 'id', r->'id', 'recipe_id', r->'recipe_id', 'version', r->'version',
                                                 'charge_temp_c', r->'charge_temp_c', 'drop_temp_c', r->'drop_temp_c', 'duration_s', r->'duration_s',
                                                 'hash', r->'hash', 'prev_hash', r->'prev_hash', 'created_at', r->'created_at')
    when 'farm_log' then jsonb_build_object('kind', 'farm_log', 'id', r->'id', 'plot_id', r->'plot_id', 'log_type', r->'log_type', 'name', r->'name',
                                            'quantity', r->'quantity', 'unit', r->'unit', 'status', r->'status', 'timestamp', r->'timestamp', 'hash', r->'hash')
  end;
$$;

create or replace function public.log_append() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_type text := tg_argv[0]; v_body jsonb; v_rev int;
begin
  v_body := public.log_leaf_body(v_type, to_jsonb(new));
  if tg_op = 'UPDATE' and public.log_leaf_body(v_type, to_jsonb(old)) = v_body then return new; end if;
  select coalesce(max(revision), 0) + 1 into v_rev from transparency_log where leaf_type = v_type and ref_id = new.id;
  insert into transparency_log (leaf_type, ref_id, revision, leaf)
  values (v_type, new.id, v_rev, case when v_rev > 1 then v_body || jsonb_build_object('revision', v_rev) else v_body end);
  return new;
end $$;

-- farmOS logs carry a SHA-256 of their content so a printed record can be checked against the log.
alter table public.farm_logs add column if not exists hash text;
create or replace function public.farm_log_hash() returns trigger
language plpgsql as $$
begin
  new.hash := encode(extensions.digest(concat_ws('|', new.id, new.plot_id, new.log_type, new.name, new.quantity, new.unit, new.status, new.timestamp, new.notes), 'sha256'), 'hex');
  return new;
end $$;
drop trigger if exists farm_log_hash on public.farm_logs;
create trigger farm_log_hash before insert or update on public.farm_logs for each row execute function public.farm_log_hash();
-- hash existing logs before the log triggers exist (the backfill below appends them in order)
update public.farm_logs set notes = notes where hash is null;

do $$
declare spec text[]; specs text[][] := array[
  ['trust_badges', 'badge', 'insert or update'],
  ['price_benchmarks', 'benchmark', 'insert'],
  ['certificates', 'certificate', 'insert'],
  ['recipe_versions', 'roast_version', 'insert'],
  ['farm_logs', 'farm_log', 'insert or update']];
begin
  for i in 1 .. array_length(specs, 1) loop
    if to_regclass('public.' || specs[i][1]) is null then continue; end if;
    execute format('drop trigger if exists log_append on public.%I', specs[i][1]);
    execute format('create trigger log_append after %s on public.%I for each row execute function public.log_append(%L)', specs[i][3], specs[i][1], specs[i][2]);
  end loop;
end $$;

-- Backfill once, in the order the browser used before (timestamp, then id), so the
-- first heads match what visitors were already shown.
insert into public.transparency_log (leaf_type, ref_id, leaf)
select t, id, body from (
  select 'badge' t, b.id, public.log_leaf_body('badge', to_jsonb(b)) body, b.created_at::text ts from public.trust_badges b
  union all select 'benchmark', p.id, public.log_leaf_body('benchmark', to_jsonb(p)), p.captured_at::text from public.price_benchmarks p
  union all select 'certificate', c.id, public.log_leaf_body('certificate', to_jsonb(c)), c.issued_at::text from public.certificates c
  union all select 'roast_version', v.id, public.log_leaf_body('roast_version', to_jsonb(v)), v.created_at::text from public.recipe_versions v
  union all select 'farm_log', f.id, public.log_leaf_body('farm_log', to_jsonb(f)), f.timestamp::text from public.farm_logs f
) x
where not exists (select 1 from public.transparency_log l where l.leaf_type = x.t and l.ref_id = x.id)
order by ts, id;

commit;

-- After storing two Vault secrets (the tree-head function URL and the service role key), sign a head every hour:
--   select vault.create_secret('https://<project>.supabase.co/functions/v1/tree-head', 'tree_head_url');
--   select vault.create_secret('<service role key>', 'tree_head_key');
--   select public.schedule_tree_head_signer();
create or replace function public.schedule_tree_head_signer() returns text
language plpgsql security definer set search_path = public as $$
begin
  create extension if not exists pg_net;
  perform cron.unschedule(jobid) from cron.job where jobname = 'tree_head_signer';
  perform cron.schedule('tree_head_signer', '7 * * * *', $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'tree_head_url'),
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'tree_head_key')),
      body := '{}'::jsonb)
  $job$);
  return 'tree_head_signer scheduled hourly';
end $$;
revoke all on function public.schedule_tree_head_signer() from public, anon, authenticated;

notify pgrst, 'reload schema';
