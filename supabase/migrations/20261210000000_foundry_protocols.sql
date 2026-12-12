-- Flavor Foundry, Phase 1 of the Lot-to-Roast pipeline: split the FERMENTATION PROTOCOL from the ROAST PROFILE.
--
-- Until now a Foundry save wrote all 13 dials into one recipe_versions row (`foundry` jsonb), so changing the
-- tank also created a new roast version. Now:
--   * fermentation_protocols / protocol_versions hold the nine process dials, hash-chained and append-only
--     (same guard and read/write rules as recipes / recipe_versions);
--   * new roast versions keep only the roast dials plus a pointer (recipe_versions.protocol_version_id);
--   * existing roast versions are NEVER rewritten (recipe_versions is append-only). Their process dials are
--     COPIED into protocol_versions below, and protocol_backfill_links maps each old roast version to the
--     protocol version it was copied into. The legacy `foundry` column stays readable.
--   * custom_lots gets a nullable protocol_version_id for the lot link (populated by the Phase 3 lifecycle).
-- Additive and re-runnable.

/* ------------------------------------------------------------------ tables */

create table if not exists public.fermentation_protocols (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles (id) on delete cascade,
  name text not null check (length(btrim(name)) between 2 and 120),
  source_recipe_id uuid,   -- informational (no FK: the table is append-only, so a set-null action could not run)
  created_at timestamptz not null default now()
);
create unique index if not exists fermentation_protocols_source_recipe
  on public.fermentation_protocols (source_recipe_id) where source_recipe_id is not null;
create index if not exists fermentation_protocols_owner on public.fermentation_protocols (owner_id);

create table if not exists public.protocol_versions (
  id uuid primary key default gen_random_uuid(),
  protocol_id uuid not null references public.fermentation_protocols (id) on delete cascade,
  version int not null check (version >= 1),
  dials jsonb not null check (jsonb_typeof(dials) = 'object'),
  tier text check (tier is null or tier in ('HOUSE', 'SEMI', 'DE NOVO')),
  notes text,
  hash text,
  prev_hash text,
  is_backfill boolean not null default false,
  created_at timestamptz not null default now(),
  unique (protocol_id, version)
);

-- Maps a legacy roast version to the protocol version its process dials were copied into.
create table if not exists public.protocol_backfill_links (
  recipe_version_id uuid primary key references public.recipe_versions (id) on delete cascade,
  protocol_version_id uuid not null references public.protocol_versions (id) on delete cascade
);
create index if not exists protocol_backfill_links_pv on public.protocol_backfill_links (protocol_version_id);

alter table public.recipe_versions
  add column if not exists protocol_version_id uuid references public.protocol_versions (id);
comment on column public.recipe_versions.protocol_version_id is
  'Fermentation protocol version this roast was built for (new saves). Legacy rows resolve through protocol_backfill_links.';
create index if not exists recipe_versions_protocol_version on public.recipe_versions (protocol_version_id)
  where protocol_version_id is not null;

alter table public.custom_lots
  add column if not exists protocol_version_id uuid references public.protocol_versions (id) on delete set null;
comment on column public.custom_lots.protocol_version_id is
  'Fermentation protocol version the lot is fermented to; populated by the Phase 3 lifecycle.';

/* ------------------------------------------------------------------ guard + RLS (matches recipes / recipe_versions) */

do $$
declare t text;
begin
  foreach t in array array['fermentation_protocols', 'protocol_versions'] loop
    execute format('drop trigger if exists append_only on public.%I', t);
    execute format('create trigger append_only before update or delete on public.%I for each row execute function public.forbid_change()', t);
  end loop;
end $$;

alter table public.fermentation_protocols enable row level security;
alter table public.protocol_versions enable row level security;
alter table public.protocol_backfill_links enable row level security;

drop policy if exists "public read fermentation_protocols" on public.fermentation_protocols;
create policy "public read fermentation_protocols" on public.fermentation_protocols for select using (true);
drop policy if exists "public read protocol_versions" on public.protocol_versions;
create policy "public read protocol_versions" on public.protocol_versions for select using (true);
drop policy if exists "public read protocol_backfill_links" on public.protocol_backfill_links;
create policy "public read protocol_backfill_links" on public.protocol_backfill_links for select using (true);

drop policy if exists "write fermentation_protocols" on public.fermentation_protocols;
create policy "write fermentation_protocols" on public.fermentation_protocols for insert to authenticated
  with check (owner_id = auth.uid() or owner_id in (select profile_id from public.accounts where user_id = auth.uid()));
drop policy if exists "write protocol_versions" on public.protocol_versions;
create policy "write protocol_versions" on public.protocol_versions for insert to authenticated
  with check (protocol_id in (select p.id from public.fermentation_protocols p where p.owner_id = auth.uid()
    or p.owner_id in (select profile_id from public.accounts where user_id = auth.uid())));

revoke insert, update, delete, truncate on public.fermentation_protocols, public.protocol_versions, public.protocol_backfill_links from anon;
revoke insert, update, delete, truncate on public.protocol_backfill_links from authenticated;

/* ------------------------------------------------------------------ backfill (copy, never rewrite) */

-- The nine process dials (src/lib/foundry.ts PROCESS_DIALS); mirrored in src/lib/protocol.ts (parity-tested).
create or replace function public.foundry_process_dials(d jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_object_agg(k, d -> k), '{}'::jsonb)
    from unnest(array['ripeness', 'substrate', 'inoculum', 'temp', 'hours', 'oxygen', 'agitation', 'drying', 'rest']) as k
   where jsonb_typeof(d -> k) = 'number';
$$;

-- One protocol per recipe that has Foundry versions; a new protocol version only when the process dials change
-- from the previous roast version, so later roast-only tweaks do not create protocol versions. Each protocol
-- version inherits the hash of the roast version it was copied from (already chained and publicly logged);
-- prev_hash chains the protocol versions. Mirrors planBackfill() in src/lib/protocol.ts.
do $$
declare
  r record; cur_recipe uuid; p_id uuid; v int; last_dials jsonb; last_pv uuid; last_hash text; d jsonb;
begin
  for r in
    select rv.id as rid, rv.recipe_id, rv.version as rv_version, rv.hash as rv_hash, rv.created_at as rv_created, rv.foundry,
           rc.owner_id, rc.name as recipe_name
      from public.recipe_versions rv
      join public.recipes rc on rc.id = rv.recipe_id
     where rv.foundry is not null and jsonb_typeof(rv.foundry -> 'dials') = 'object'
       and rc.owner_id is not null and not rv.is_sample and not rc.is_sample
       and not exists (select 1 from public.fermentation_protocols fp where fp.source_recipe_id = rv.recipe_id)
     order by rv.recipe_id, rv.version
  loop
    d := public.foundry_process_dials(r.foundry -> 'dials');
    if d = '{}'::jsonb then continue; end if;
    if cur_recipe is distinct from r.recipe_id then
      cur_recipe := r.recipe_id; v := 0; last_dials := null; last_pv := null; last_hash := '0x0';
      insert into public.fermentation_protocols (owner_id, name, source_recipe_id, created_at)
      values (r.owner_id, left('Process · ' || r.recipe_name, 120), r.recipe_id, r.rv_created) returning id into p_id;
    end if;
    if last_dials is distinct from d then
      v := v + 1;
      insert into public.protocol_versions (protocol_id, version, dials, tier, notes, hash, prev_hash, is_backfill, created_at)
      values (p_id, v, d,
              case when r.foundry ->> 'tier' in ('HOUSE', 'SEMI', 'DE NOVO') then r.foundry ->> 'tier' end,
              'Copied from roast V' || r.rv_version || ' (legacy Foundry save)',
              r.rv_hash, last_hash, true, r.rv_created)
      returning id into last_pv;
      last_dials := d; last_hash := r.rv_hash;
    end if;
    insert into public.protocol_backfill_links (recipe_version_id, protocol_version_id) values (r.rid, last_pv)
    on conflict (recipe_version_id) do nothing;
  end loop;
end $$;
