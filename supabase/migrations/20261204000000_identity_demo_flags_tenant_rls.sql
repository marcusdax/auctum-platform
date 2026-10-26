-- Phase 1 — identity + data safety (1/2)
--   * is_demo on profiles + accounts; backfill the 12 seed profiles (user_id is null)
--     and the 11 demo login accounts (auth metadata is_demo=true)
--   * demo rows hidden from non-admins (RESTRICTIVE demo_hidden policies + map_pins)
--   * referral code DEMOAFF1 paused
--   * tenant RLS: sample rows (account_id is null) no longer readable by anon/members
--   * rehome real-user tenant rows written under a seeded sample business
--   * public feed/listings read policies tidied (moderation stays RESTRICTIVE)
-- Idempotent; safe to re-run.

-- 1. flags -------------------------------------------------------------------
alter table public.profiles add column if not exists is_demo boolean not null default false;
alter table public.accounts add column if not exists is_demo boolean not null default false;

update public.profiles set is_demo = true
 where user_id is null
    or user_id in (select id from auth.users where coalesce(raw_user_meta_data->>'is_demo','') = 'true');
update public.accounts set is_demo = true
 where user_id in (select id from auth.users where coalesce(raw_user_meta_data->>'is_demo','') = 'true');

create index if not exists profiles_is_demo_idx on public.profiles (is_demo) where is_demo;

-- 2. helpers -----------------------------------------------------------------
create or replace function public.auth_profile_id() returns uuid
language sql stable security definer set search_path = public as $$
  select profile_id from accounts where user_id = auth.uid()
$$;

-- true when the profile p may be shown to the current viewer
create or replace function public.demo_visible(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p is null
      or not exists (select 1 from profiles where id = p and is_demo)
      or public.is_platform_admin()
      or exists (select 1 from profiles where id = p and user_id = auth.uid())
$$;
grant execute on function public.auth_profile_id() to anon, authenticated;
grant execute on function public.demo_visible(uuid) to anon, authenticated;

-- 3. hide demo profiles + their content from non-admins ------------------------
drop policy if exists demo_hidden on public.profiles;
create policy demo_hidden on public.profiles as restrictive for select to anon, authenticated
  using (not is_demo or user_id = auth.uid() or public.is_platform_admin());

do $$
declare r record;
begin
  for r in select * from (values
    ('feed_posts','author_id'), ('lots','owner_id'), ('listings','seller_id'),
    ('reviews','reviewer_id'), ('cupping_scores','panelist_id'), ('plots','owner_id'),
    ('harvest_logs','owner_id'), ('menu_items','shop_id'), ('roaster_catalog_items','roaster_id'),
    ('farmer_payouts','farmer_id'), ('spaces','owner_profile_id'), ('story_entries','shop_id'),
    ('loyalty_members','shop_id'), ('recipes','owner_id'), ('orders','buyer_id'),
    ('custom_lots','seller_profile_id'), ('products','seller_profile_id')) v(t, c)
  loop
    execute format('drop policy if exists demo_hidden on public.%I', r.t);
    execute format('create policy demo_hidden on public.%I as restrictive for select to anon, authenticated using (public.demo_visible(%I))', r.t, r.c);
  end loop;
end $$;

-- 4. DEMOAFF1 off ------------------------------------------------------------
update public.partners set status = 'paused' where code = 'DEMOAFF1';

-- 5. rehome real-user rows saved under a sample business ----------------------
--    (tenant rows with an owner account whose shop/owner/buyer column points at a demo profile)
do $$
declare r record; n int;
begin
  for r in
    select c.table_name t, c.column_name col
      from information_schema.columns c
      join information_schema.columns a on a.table_schema = c.table_schema and a.table_name = c.table_name and a.column_name = 'account_id'
     where c.table_schema = 'public' and c.column_name in ('shop_id','owner_id','buyer_id','roaster_id','seller_id')
       and c.table_name in (select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE')
  loop
    execute format(
      'update public.%1$I x set %2$I = a.profile_id from public.accounts a
        where x.account_id = a.user_id and a.profile_id is not null and not a.is_demo
          and x.%2$I in (select id from public.profiles where is_demo)', r.t, r.col);
    get diagnostics n = row_count;
    if n > 0 then raise notice 'rehomed % row(s) in %.%', n, r.t, r.col; end if;
  end loop;
end $$;

-- 6. tenant RLS: own rows; sample rows (account_id null) only for admins --------
do $$
declare t text;
begin
  foreach t in array array['automations','campaign_deliveries','campaigns','certificates','crm_activities',
    'crm_contacts','farm_logs','form_definitions','green_inventory','inventory_moves','loyalty_cards',
    'pos_sales','quality_inspections','recipe_lines','referral_codes','referral_events','review_sources',
    'score_rules','stamp_events','subscribers']
  loop
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (account_id = auth.uid() or (account_id is null and public.is_platform_admin()))', t || '_read', t);
  end loop;
end $$;

drop policy if exists cycle_ledger_read on public.cycle_ledger;
create policy cycle_ledger_read on public.cycle_ledger for select to authenticated
  using (account_id = auth.uid() or member_id = auth.uid() or (account_id is null and public.is_platform_admin()));

-- active price lists stay public (they are published), but only real accounts' ones
drop policy if exists price_lists_read on public.price_lists;
create policy price_lists_read on public.price_lists for select to anon, authenticated
  using (account_id = auth.uid() or (account_id is not null and active) or (account_id is null and public.is_platform_admin()));

drop policy if exists rfqs_read on public.rfqs;
create policy rfqs_read on public.rfqs for select to authenticated
  using (account_id = auth.uid() or (account_id is not null and status = 'open') or (account_id is null and public.is_platform_admin()));

drop policy if exists rfq_quotes_read on public.rfq_quotes;
create policy rfq_quotes_read on public.rfq_quotes for select to authenticated
  using (account_id = auth.uid()
      or exists (select 1 from public.rfqs r where r.id = rfq_quotes.rfq_id and r.account_id = auth.uid())
      or (account_id is null and public.is_platform_admin()));

-- 7. public feed / listings: explicit roles; moderation stays RESTRICTIVE -----
drop policy if exists "public read feed" on public.feed_posts;
drop policy if exists feed_posts_public_read on public.feed_posts;
create policy feed_posts_public_read on public.feed_posts for select to anon, authenticated using (true);
drop policy if exists "public read listings" on public.listings;
drop policy if exists listings_public_read on public.listings;
create policy listings_public_read on public.listings for select to anon, authenticated using (true);
drop policy if exists "public read profiles" on public.profiles;   -- duplicate of profiles_public_read

-- 8. map: no demo pins for non-admins; flag them for admins ---------------------
create or replace function public.map_pins()
 returns jsonb language sql stable security definer set search_path to 'public'
as $function$
  with base as (
    select p.*,
           coalesce(p.geo_lat, (select avg(pl.geo_lat) from plots pl where pl.owner_id = p.id and pl.geo_lat is not null)) as lat,
           coalesce(p.geo_lng, (select avg(pl.geo_lng) from plots pl where pl.owner_id = p.id and pl.geo_lng is not null)) as lng,
           (select count(*) from plots pl where pl.owner_id = p.id and pl.geo_lat is not null) as mapped_plots
      from profiles p
     where p.map_visibility <> 'hidden'
       and (not p.is_demo or public.is_platform_admin())
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', b.id, 'name', coalesce(nullif(b.business_name, ''), b.display_name), 'displayName', b.display_name,
      'persona', b.persona_tier, 'lat', public.map_round(b.lat, b.map_visibility)::float8, 'lng', public.map_round(b.lng, b.map_visibility)::float8,
      'precision', case when b.map_visibility = 'exact' then 'exact' else 'area' end,
      'place', concat_ws(', ', nullif(b.location, ''), nullif(b.country, '')),
      'source', case when b.geo_lat is null then 'plots' else coalesce(b.geo_source, 'map') end,
      'verified', b.persona_tier = 'farmer' and b.mapped_plots > 0 and exists (
        select 1 from lots l join trust_badges t on t.entity_type = 'lot' and t.entity_id = l.id
         where l.owner_id = b.id and t.badge_type = 'origin_verified' and t.status = 'verified'),
      'mappedPlots', b.mapped_plots,
      'lots', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'origin', l.origin)) from lots l where l.owner_id = b.id), '[]'::jsonb),
      'products', (select count(*) from products pr where pr.seller_profile_id = b.id and pr.status = 'published'),
      'reputation', b.reputation_score,
      'demo', b.is_demo
    )), '[]'::jsonb)
  from base b where b.lat is not null and b.lng is not null;
$function$;
