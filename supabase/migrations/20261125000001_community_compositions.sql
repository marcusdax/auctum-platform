-- Community Compositions: pooled Flavor Foundry lots sold in 25 / 50 kg shares (additive).
create table if not exists public.community_compositions (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  directions text,
  foundry jsonb not null,               -- same shape as recipe_versions.foundry (dials, mode, tier…)
  mode text not null default 'accent' check (mode in ('accent','sequential','parallel')),
  tier text not null default 'HOUSE' check (tier in ('HOUSE','SEMI','DE NOVO')),
  target_kg numeric(10,2) not null check (target_kg > 0),
  deadline timestamptz,
  status text not null default 'open' check (status in ('open','filled','executing','closed')),
  recipe_version_id uuid references public.recipe_versions(id) on delete set null,
  created_by uuid references public.profiles(id),
  created_at timestamptz default now()
);

create table if not exists public.community_composition_commits (
  id uuid primary key default gen_random_uuid(),
  composition_id uuid not null references public.community_compositions(id) on delete cascade,
  buyer_id uuid references public.profiles(id),
  share_kg int not null check (share_kg in (25, 50)),
  shares int not null default 1 check (shares > 0),
  quantity_kg numeric(10,2) generated always as (share_kg * shares) stored,
  created_at timestamptz default now()
);
create index if not exists community_commits_comp_idx on public.community_composition_commits (composition_id);

alter table public.community_compositions enable row level security;
alter table public.community_composition_commits enable row level security;
create policy "public read compositions" on public.community_compositions for select using (true);
create policy "write compositions" on public.community_compositions for insert with check (true);
create policy "public read composition commits" on public.community_composition_commits for select using (true);
create policy "write composition commits" on public.community_composition_commits for insert with check (true);
