-- OSS integration registry: which open-source projects power/pattern each surface
create table if not exists public.integrations (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  repo text not null,           -- owner/name
  url text not null,
  stars int,
  license text,
  stack text,                   -- tech stack
  personas text[] default '{}',
  primitive text check (primitive in ('feed','trust','biz','market','learn')),
  pairing_stack text check (pairing_stack in ('trust','market','biz','learn','feed')),
  integration_idea text,
  risk text,
  tool_slugs text[] default '{}'  -- Biz tools this repo backs
);
alter table public.integrations enable row level security;
create policy "public read integrations" on public.integrations for select using (true);;
