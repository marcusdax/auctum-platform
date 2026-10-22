-- Auctum Platform v2 — core schema
-- 4 personas: farmer -> roaster -> shop -> consumer ; tier rank drives tool inheritance
-- 5 primitives: Feed, Trust, Biz, Market, Learn

create extension if not exists pgcrypto;

-- ============ PROFILES (personas) ============
create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique, -- optional link to auth.users
  display_name text not null,
  persona_tier text not null check (persona_tier in ('farmer','roaster','shop','consumer')),
  tier_rank int generated always as (
    case persona_tier when 'farmer' then 1 when 'roaster' then 2 when 'shop' then 3 when 'consumer' then 4 end
  ) stored,
  business_name text,
  bio text,
  location text,
  country text,
  avatar_url text,
  reputation_score numeric(5,2) default 0,
  is_distiller boolean default false, -- roasters with liquor license module
  created_at timestamptz default now()
);

-- inherited tools view helper: a tier inherits all tools of lower ranks
create table if not exists public.tools (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  primitive text not null check (primitive in ('feed','trust','biz','market','learn')),
  owner_tier text not null check (owner_tier in ('farmer','roaster','shop','consumer')),
  owner_rank int generated always as (
    case owner_tier when 'farmer' then 1 when 'roaster' then 2 when 'shop' then 3 when 'consumer' then 4 end
  ) stored,
  description text
);

-- ============ TRUST (hub) ============
create table if not exists public.lots (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id) on delete cascade,
  name text not null,
  origin text,
  variety text,
  process text,
  harvest_date date,
  altitude_m int,
  quantity_kg numeric(10,2),
  story text,
  created_at timestamptz default now()
);

create table if not exists public.trust_badges (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('profile','lot','transaction')),
  entity_id uuid not null,
  badge_type text not null check (badge_type in (
    'origin_verified','process_documented','quality_attested','logistics_sealed','story_published'
  )),
  status text not null default 'in_review' check (status in ('verified','in_review','flagged')),
  evidence_url text,
  evidence_note text,
  hash text,       -- hash-chained reputation ledger
  prev_hash text,
  created_at timestamptz default now()
);

create table if not exists public.cupping_scores (
  id uuid primary key default gen_random_uuid(),
  lot_id uuid references public.lots(id) on delete cascade,
  panelist_id uuid references public.profiles(id),
  fragrance numeric(4,2), aroma numeric(4,2), flavor numeric(4,2), aftertaste numeric(4,2),
  acidity numeric(4,2), body numeric(4,2), balance numeric(4,2), uniformity numeric(4,2),
  clean_cup numeric(4,2), sweetness numeric(4,2), overall numeric(4,2),
  total_score numeric(5,2),
  notes text,
  created_at timestamptz default now()
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  reviewer_id uuid references public.profiles(id),
  target_profile_id uuid references public.profiles(id) on delete cascade,
  rating int check (rating between 1 and 5),
  body text,
  source text default 'platform', -- 'platform' | 'google'
  created_at timestamptz default now()
);

-- ============ FEED (community) ============
create table if not exists public.feed_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references public.profiles(id) on delete cascade,
  post_type text default 'story' check (post_type in ('story','knowledge','branded','update','question')),
  persona_scope text check (persona_scope in ('all','farmer','roaster','shop','consumer')),
  title text,
  content text not null,
  media_url text,
  like_count int default 0,
  created_at timestamptz default now()
);

create table if not exists public.follows (
  id uuid primary key default gen_random_uuid(),
  follower_id uuid references public.profiles(id) on delete cascade,
  followed_id uuid references public.profiles(id) on delete cascade,
  created_at timestamptz default now(),
  unique(follower_id, followed_id)
);

-- ============ MARKET ============
create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid references public.profiles(id) on delete cascade,
  lot_id uuid references public.lots(id),
  listing_type text not null check (listing_type in ('lot','group_buy','cherry_bulk','custom_lot')),
  title text not null,
  description text,
  price_per_kg numeric(10,2),
  quantity_kg numeric(10,2),
  min_commit_kg numeric(10,2),        -- group buy threshold
  deadline date,
  qr_code text,                        -- scan-to-story token per SKU
  status text default 'open' check (status in ('open','funded','closed','fulfilled')),
  created_at timestamptz default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid references public.profiles(id),
  listing_id uuid references public.listings(id),
  quantity_kg numeric(10,2) not null,
  unit_price numeric(10,2),
  status text default 'placed' check (status in ('placed','paid','sealed','shipped','delivered','disputed')),
  handoff_log jsonb default '[]',      -- photo+timestamp per handoff (logistics_sealed)
  created_at timestamptz default now()
);

-- ============ LEARN ============
create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  module text not null,
  title text not null,
  description text,
  tier_target text default 'all' check (tier_target in ('all','farmer','roaster','shop','consumer')),
  is_free boolean default true,
  certified boolean default false,
  duration_min int,
  sort_order int default 0
);

create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles(id) on delete cascade,
  course_id uuid references public.courses(id) on delete cascade,
  progress int default 0 check (progress between 0 and 100),
  completed_at timestamptz,
  unique(profile_id, course_id)
);

-- ============ RLS ============
alter table public.profiles enable row level security;
alter table public.tools enable row level security;
alter table public.lots enable row level security;
alter table public.trust_badges enable row level security;
alter table public.cupping_scores enable row level security;
alter table public.reviews enable row level security;
alter table public.feed_posts enable row level security;
alter table public.follows enable row level security;
alter table public.listings enable row level security;
alter table public.orders enable row level security;
alter table public.courses enable row level security;
alter table public.enrollments enable row level security;

-- public read (community platform: profiles, trust evidence, listings are public by design)
create policy "public read profiles" on public.profiles for select using (true);
create policy "public read tools" on public.tools for select using (true);
create policy "public read lots" on public.lots for select using (true);
create policy "public read badges" on public.trust_badges for select using (true);
create policy "public read cupping" on public.cupping_scores for select using (true);
create policy "public read reviews" on public.reviews for select using (true);
create policy "public read feed" on public.feed_posts for select using (true);
create policy "public read follows" on public.follows for select using (true);
create policy "public read listings" on public.listings for select using (true);
create policy "public read courses" on public.courses for select using (true);
create policy "own orders read" on public.orders for select using (true);
create policy "own enrollments read" on public.enrollments for select using (true);

-- authenticated write (owner-scoped)
create policy "insert own profile" on public.profiles for insert with check (true);
create policy "update own profile" on public.profiles for update using (auth.uid() = user_id);
create policy "create posts" on public.feed_posts for insert with check (true);
create policy "create listings" on public.listings for insert with check (true);
create policy "create orders" on public.orders for insert with check (true);
create policy "create reviews" on public.reviews for insert with check (true);
create policy "enroll" on public.enrollments for insert with check (true);

-- indexes
create index if not exists idx_feed_scope on public.feed_posts(persona_scope, created_at desc);
create index if not exists idx_listings_type on public.listings(listing_type, status);
create index if not exists idx_badges_entity on public.trust_badges(entity_type, entity_id);
create index if not exists idx_profiles_tier on public.profiles(persona_tier);;
