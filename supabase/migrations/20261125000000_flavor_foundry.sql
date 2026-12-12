-- Flavor Foundry (roaster · recipe-versioning → FLAVOR FOUNDRY tab).
-- A Foundry profile is saved as the recipe's next hash-chained version: the roast
-- dials land in the existing charge_temp_c / drop_temp_c / duration_s columns, and
-- the nine process dials, composition mode, lot size, predicted tier/band and top
-- sensory families ride in a new jsonb column. Additive and nullable — Artisan /
-- Croaster versions are unaffected, and the client loads plain versions onto the
-- roast dials when `foundry` is null.
alter table public.recipe_versions
  add column if not exists foundry jsonb;

comment on column public.recipe_versions.foundry is
  'Flavor Foundry payload {v, dials, mode, kg, tier, band, top} — see src/lib/foundry.ts';

create index if not exists recipe_versions_foundry_tier_idx
  on public.recipe_versions ((foundry ->> 'tier'))
  where foundry is not null;
