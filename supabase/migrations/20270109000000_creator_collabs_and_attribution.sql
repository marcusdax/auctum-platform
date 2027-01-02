-- Sprint 6: Marketing Studio Pro campaigns, Creator Collaborations, and append-only Space Referral Attribution.
-- House rules:
--   1. Money stored as exact decimal strings (budget, compensation_usd).
--   4. space_referral_events is append-only (insert-only, no update/delete policies).
--   7. Zero PII stored in creator_collabs or space_referral_events (no emails, IPs, or user agents).

create table if not exists public.marketing_campaigns (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  channel text not null check (channel in ('email', 'social', 'print', 'qr', 'sms', 'event')),
  status text not null default 'draft' check (status in ('draft', 'active', 'paused', 'completed')),
  start_date text not null default '',
  end_date text not null default '',
  budget text not null default '0.00',
  lot_code text,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists marketing_campaigns_user_idx on public.marketing_campaigns (user_id, created_at desc);

alter table public.marketing_campaigns enable row level security;

drop policy if exists "marketing_campaigns_owner_select" on public.marketing_campaigns;
create policy "marketing_campaigns_owner_select"
  on public.marketing_campaigns for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "marketing_campaigns_owner_insert" on public.marketing_campaigns;
create policy "marketing_campaigns_owner_insert"
  on public.marketing_campaigns for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "marketing_campaigns_owner_update" on public.marketing_campaigns;
create policy "marketing_campaigns_owner_update"
  on public.marketing_campaigns for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "marketing_campaigns_owner_delete" on public.marketing_campaigns;
create policy "marketing_campaigns_owner_delete"
  on public.marketing_campaigns for delete to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Creator / Influencer collaborations linked to Spaces & verified lots
-- ---------------------------------------------------------------------------

create table if not exists public.creator_collabs (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  creator_handle text not null,
  creator_tier text not null check (creator_tier in ('origin_storyteller', 'q_grader_host', 'roaster_educator', 'cupping_host')),
  space_slug text not null,
  lot_code text not null default '',
  deliverable text not null check (deliverable in ('Live Cupping', 'Origin Reel', 'Brew Guide', 'Space AMA', 'Tasting Thread')),
  disclosure_tag text not null,
  uses_ai_visuals boolean not null default false,
  ai_disclosure_included boolean not null default false,
  compensation_usd text not null default '0.00',
  status text not null default 'invited' check (status in ('invited', 'brief_accepted', 'in_review', 'live', 'completed')),
  tracking_code text not null,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists creator_collabs_space_idx on public.creator_collabs (space_slug, status);
create index if not exists creator_collabs_tracking_idx on public.creator_collabs (tracking_code);
create index if not exists creator_collabs_user_idx on public.creator_collabs (user_id, created_at desc);

alter table public.creator_collabs enable row level security;

drop policy if exists "creator_collabs_public_live_select" on public.creator_collabs;
create policy "creator_collabs_public_live_select"
  on public.creator_collabs for select to anon, authenticated
  using (status in ('live', 'completed') or user_id = auth.uid());

drop policy if exists "creator_collabs_owner_insert" on public.creator_collabs;
create policy "creator_collabs_owner_insert"
  on public.creator_collabs for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "creator_collabs_owner_update" on public.creator_collabs;
create policy "creator_collabs_owner_update"
  on public.creator_collabs for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "creator_collabs_owner_delete" on public.creator_collabs;
create policy "creator_collabs_owner_delete"
  on public.creator_collabs for delete to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Append-only, zero-PII Space referral attribution ledger (insert-only)
-- ---------------------------------------------------------------------------

create table if not exists public.space_referral_events (
  id uuid primary key default gen_random_uuid(),
  tracking_code text not null check (length(tracking_code) between 3 and 48),
  space_slug text not null,
  lot_code text,
  event_type text not null default 'space_visit' check (event_type in ('space_visit', 'lot_view', 'cupping_join', 'qr_scan')),
  occurred_at timestamptz not null default now()
);

create index if not exists space_referral_events_tracking_idx on public.space_referral_events (tracking_code, occurred_at desc);
create index if not exists space_referral_events_space_idx on public.space_referral_events (space_slug, occurred_at desc);

alter table public.space_referral_events enable row level security;

drop policy if exists "space_referral_events_insert_only" on public.space_referral_events;
create policy "space_referral_events_insert_only"
  on public.space_referral_events for insert to anon, authenticated
  with check (length(tracking_code) between 3 and 48);

drop policy if exists "space_referral_events_read" on public.space_referral_events;
create policy "space_referral_events_read"
  on public.space_referral_events for select to authenticated
  using (true);
