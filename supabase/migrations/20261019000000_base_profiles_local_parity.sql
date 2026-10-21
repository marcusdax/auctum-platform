-- Local-parity: the hosted project already has public.profiles (this is a no-op there).
-- A fresh local stack needs it so the sign-up trigger in 20261021000000_auth_billing.sql
-- can create the member's public profile.
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  display_name text not null,
  persona_tier text not null check (persona_tier in ('farmer', 'roaster', 'shop', 'consumer')),
  tier_rank integer not null default 1,
  business_name text,
  bio text,
  location text,
  country text,
  avatar_url text,
  reputation_score numeric,
  is_distiller boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles' and policyname = 'profiles_public_read') then
    create policy profiles_public_read on public.profiles for select to anon, authenticated using (true);
  end if;
end $$;
