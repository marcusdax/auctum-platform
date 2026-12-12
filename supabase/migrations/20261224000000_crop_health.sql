-- Crop Health (farmer tool) — HealthyCropping pattern reimplemented: a farmer photographs a
-- leaf, the crop-health Edge Function asks Claude's vision model to classify the most common
-- coffee leaf diseases/pests and severity, and the result is kept as a dated observation.
-- No TFLite model or GPL/MIT source is embedded — only the data model and flow are reused.
begin;

create table if not exists public.crop_observations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid,
  plot_id uuid references public.plots (id) on delete set null,
  photo_path text not null,
  status text not null default 'pending' check (status in ('pending', 'analyzed', 'error')),
  class text check (class is null or class in ('healthy', 'leaf_rust', 'leaf_miner', 'cercospora', 'brown_leaf_spot', 'red_spider_mite', 'other_unclear')),
  severity text check (severity is null or severity in ('none', 'low', 'moderate', 'high', 'severe')),
  confidence numeric check (confidence is null or (confidence >= 0 and confidence <= 1)),
  notes text,
  error text,
  created_at timestamptz not null default now()
);
create index if not exists crop_observations_owner on public.crop_observations (owner_id, created_at desc);

alter table public.crop_observations enable row level security;
-- demo parity: the hosted project's tables are publicly readable and writable by the app;
-- the crop-health Edge Function is the only writer in practice (it runs as service role and
-- sets owner_id from the caller's own JWT) and the client always filters to its own owner_id
drop policy if exists crop_observations_local_read on public.crop_observations;
create policy crop_observations_local_read on public.crop_observations for select to anon, authenticated using (true);
drop policy if exists crop_observations_local_insert on public.crop_observations;
create policy crop_observations_local_insert on public.crop_observations for insert to anon, authenticated with check (true);
drop policy if exists crop_observations_local_update on public.crop_observations;
create policy crop_observations_local_update on public.crop_observations for update to anon, authenticated using (true) with check (true);

insert into public.tools (slug, name, primitive, owner_tier, description)
  values ('crop-health', 'Crop Health', 'biz', 'farmer', 'Photograph a leaf — AI flags rust, leaf miner, Cercospora, brown leaf spot or red spider mite, with severity.')
  on conflict (slug) do nothing;

update public.billing_plans set features = features || array['tool:crop-health']::text[], updated_at = now()
  where code = 'farmer_free' and not ('tool:crop-health' = any (features));

commit;

notify pgrst, 'reload schema';
