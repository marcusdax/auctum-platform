-- Cupping surfaces RLS tightening (ops manual §6).
--
-- The demo-parity migration (20261019000001_base_tables_local_parity.sql) and the early OSS
-- patterns migration (20261020_oss_patterns.sql) used broad `to anon, authenticated … with check
-- (true)` write policies (`*_local_insert/_update`, `*_anon_insert`) so the demo could write
-- anywhere. The social/cupping tables must not carry those:
--
--   · cupping_groups, cupping_group_members, cupping_group_scores, cupping_group_links —
--     all writes go through security-definer RPCs (cupping_group_create/_join/_add/_start,
--     cupping_submit, cupping_group_close, cupping_link_decide) which carry their own gates
--     (is_certified_cupper, convener, seat). No direct client writes exist, so direct-write
--     policies are removed and write grants revoked for client roles.
--   · spaces, space_posts — 20261102000000_spaces.sql already replaced every policy with
--     authenticated, owner-scoped ones; the owner-scoped set is re-asserted here (idempotent)
--     and any lingering anon/local variant is dropped.
--   · cupping_scores (legacy scorecard) — the Scan lot page renders it to signed-out visitors,
--     so public READ stays open ("public read cupping"). Writes: the panel row is written by
--     cupping_group_close (security definer); the broad anon+authenticated local-parity write
--     policies are replaced by one authenticated, own-profile insert (ops-manual §6 style).
--
-- Idempotent: every block guards on the table (and, where needed, the column / helper function)
-- existing, because in filename order this file precedes the spaces and social migrations — on a
-- fresh chain those install the same tight policies later; on the hosted project everything
-- exists and is tightened here.

begin;

/* ------------------------------------------------------------------ */
/* 1 · drop broad anon / local-parity policies + revoke anon writes    */
/* ------------------------------------------------------------------ */

do $$
declare
  t text;
  p record;
begin
  foreach t in array array[
    'cupping_groups', 'cupping_group_members', 'cupping_group_scores', 'cupping_group_links',
    'space_posts', 'spaces', 'cupping_scores'
  ] loop
    if to_regclass('public.' || t) is null then
      continue;
    end if;
    for p in
      select policyname, cmd, roles from pg_policies where schemaname = 'public' and tablename = t
    loop
      -- demo-parity / anon-named policies go away entirely (their reads are covered by the
      -- canonical *_read policies); any write policy granted to anon goes away too
      if p.policyname ~ '(^|_)(local|anon)(_|$)' or (p.cmd <> 'SELECT' and 'anon' = any (p.roles)) then
        execute format('drop policy %I on public.%I', p.policyname, t);
      end if;
    end loop;
    execute format('revoke insert, update, delete on public.%I from anon', t);
  end loop;
end $$;

/* ------------------------------------------------------------------ */
/* 2 · cupping group tables — writes are RPC-owned, close direct writes */
/* ------------------------------------------------------------------ */

do $$
declare
  t text;
begin
  foreach t in array array['cupping_groups', 'cupping_group_members', 'cupping_group_scores', 'cupping_group_links'] loop
    if to_regclass('public.' || t) is null then
      continue;
    end if;
    -- security-definer RPCs run as the function owner and are unaffected; clients never write
    -- these tables directly. Reads stay governed by the existing cupping_*_read policies.
    execute format('revoke insert, update, delete on public.%I from authenticated', t);
  end loop;
end $$;

/* ------------------------------------------------------------------ */
/* 3 · spaces + space_posts — re-assert owner-scoped writes            */
/* ------------------------------------------------------------------ */

-- mirrors 20261102000000_spaces.sql; skipped on a fresh chain where its columns/functions do not
-- exist yet (that migration installs the same policies when it runs)
do $$
begin
  if to_regclass('public.spaces') is not null
     and exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'spaces' and column_name = 'account_id') then
    drop policy if exists spaces_insert on public.spaces;
    create policy spaces_insert on public.spaces for insert to authenticated with check (account_id = auth.uid());
    drop policy if exists spaces_update on public.spaces;
    create policy spaces_update on public.spaces for update to authenticated using (account_id = auth.uid()) with check (account_id = auth.uid());
    drop policy if exists spaces_delete on public.spaces;
    create policy spaces_delete on public.spaces for delete to authenticated using (account_id = auth.uid());
  end if;

  if to_regclass('public.space_posts') is not null
     and exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'space_posts' and column_name = 'author_id')
     and to_regprocedure('public.space_role(uuid)') is not null
     and to_regprocedure('public.space_is_mod(uuid)') is not null then
    drop policy if exists space_posts_insert on public.space_posts;
    create policy space_posts_insert on public.space_posts for insert to authenticated
      with check (author_id = auth.uid() and public.space_role(space_id) is not null and hidden_at is null);
    drop policy if exists space_posts_update on public.space_posts;
    create policy space_posts_update on public.space_posts for update to authenticated
      using (author_id = auth.uid()) with check (author_id = auth.uid() and hidden_at is null);
    drop policy if exists space_posts_delete on public.space_posts;
    create policy space_posts_delete on public.space_posts for delete to authenticated
      using (author_id = auth.uid() or public.space_is_mod(space_id));
  end if;
end $$;

/* ------------------------------------------------------------------ */
/* 4 · cupping_scores — public read stays; own-profile insert only     */
/* ------------------------------------------------------------------ */

-- The lot page's public scorecard ("public read cupping", select using true) is untouched.
-- The panel row is written by cupping_group_close (security definer). A signed-in member may only
-- ever file a card as their own profile (accounts.profile_id) — appended, not edited: update and
-- delete stay revoked for client roles.
-- panelist_id is cast to text so the same policy holds on local-parity stacks where the column is
-- text rather than uuid.
do $$
begin
  if to_regclass('public.cupping_scores') is not null and to_regclass('public.accounts') is not null then
    execute 'revoke update, delete on public.cupping_scores from anon, authenticated';
    execute 'grant insert on public.cupping_scores to authenticated';
    drop policy if exists cupping_scores_own_insert on public.cupping_scores;
    create policy cupping_scores_own_insert on public.cupping_scores for insert to authenticated
      with check (panelist_id::text = (select profile_id::text from public.accounts where user_id = auth.uid()));
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
