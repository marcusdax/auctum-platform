-- Phase 3: getting-started checklist.
-- Most steps are derived from real rows by public.my_onboarding(). Steps with no data source
-- (price check run, table QR printed, partner link copied, lot scanned) and the card's dismissal
-- are recorded in public.onboarding_steps, one row per user per step. Idempotent.

create table if not exists public.onboarding_steps (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  step text not null check (step ~ '^[a-z_]{2,32}$'),
  done_at timestamptz not null default now(),
  primary key (user_id, step)
);
alter table public.onboarding_steps enable row level security;
drop policy if exists onboarding_steps_own_read on public.onboarding_steps;
create policy onboarding_steps_own_read on public.onboarding_steps for select using (user_id = auth.uid());
drop policy if exists onboarding_steps_own_insert on public.onboarding_steps;
create policy onboarding_steps_own_insert on public.onboarding_steps for insert with check (user_id = auth.uid());
drop policy if exists onboarding_steps_own_delete on public.onboarding_steps;
create policy onboarding_steps_own_delete on public.onboarding_steps for delete using (user_id = auth.uid());
grant select, insert, delete on public.onboarding_steps to authenticated;

create or replace function public.my_onboarding()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  pid uuid;
  facts jsonb;
begin
  if uid is null then return null; end if;
  select profile_id into pid from accounts where user_id = uid;
  facts := jsonb_build_object(
    'profile',   exists (select 1 from profiles p where p.id = pid and nullif(trim(p.bio), '') is not null
                          and coalesce(p.avatar_url, p.logo_url) is not null and nullif(trim(p.location), '') is not null),
    'map',       exists (select 1 from profiles p where p.id = pid and coalesce(p.map_visibility, 'area') <> 'hidden' and p.geo_lat is not null),
    'plan',      exists (select 1 from billing_subscriptions s where s.user_id = uid and s.status in ('active', 'trialing')),
    'plot',      exists (select 1 from plots where owner_id = pid),
    'harvest',   exists (select 1 from harvest_logs where owner_id = pid),
    'lot',       exists (select 1 from lots where owner_id = pid),
    'learn',     exists (select 1 from edu_enrollments where user_id = uid) or exists (select 1 from enrollments where profile_id = pid),
    'credential',exists (select 1 from edu_credentials where user_id = uid and revoked_at is null),
    'roast',     exists (select 1 from recipes where owner_id in (uid, pid)),
    'catalog',   exists (select 1 from roaster_catalog_items where roaster_id = pid),
    'price_list',exists (select 1 from price_lists where owner_id = pid or account_id in (uid, pid)),
    'menu',      exists (select 1 from menu_items where shop_id = pid),
    'customers', exists (select 1 from crm_contacts where shop_id = pid or account_id in (uid, pid))
                 or exists (select 1 from subscribers where shop_id = pid or account_id in (uid, pid)),
    'loyalty',   exists (select 1 from loyalty_cards where shop_id = pid or account_id in (uid, pid))
                 or exists (select 1 from loyalty_members where shop_id = pid),
    'campaign',  exists (select 1 from campaigns where shop_id = pid or account_id in (uid, pid)),
    'circle',    exists (select 1 from circles where owner_id = uid),
    'joined_circle', exists (select 1 from circle_members where user_id = uid and left_at is null),
    'stripe',    exists (select 1 from connected_accounts where user_id = uid and details_submitted),
    'follow3',   (select count(*) from follows where follower_id = pid) >= 3,
    'post',      exists (select 1 from feed_posts where author_id = pid) or exists (select 1 from space_posts where author_id in (uid, pid)),
    'score',     exists (select 1 from cupping_scores where panelist_id = pid) or exists (select 1 from cupping_group_scores where user_id = uid),
    'partner',   exists (select 1 from partners where user_id = uid),
    'partner_applied', exists (select 1 from affiliate_applications where user_id = uid) or exists (select 1 from partners where user_id = uid),
    'referral',  exists (select 1 from partner_referrals where partner_user_id = uid)
  );
  return jsonb_build_object(
    'facts', facts,
    'manual', coalesce((select jsonb_agg(step) from onboarding_steps where user_id = uid), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.my_onboarding() from public, anon;
grant execute on function public.my_onboarding() to authenticated;

-- menu_items: consolidate owner writes (adds owner DELETE alongside the existing insert/update policies) and
-- remove anon write grants. Reads stay public, still filtered by the RESTRICTIVE demo_hidden policy.
drop policy if exists menu_items_read on public.menu_items;
create policy menu_items_read on public.menu_items for select using (public.demo_visible(shop_id));
drop policy if exists menu_items_owner_write on public.menu_items;
create policy menu_items_owner_write on public.menu_items for all
  using (shop_id in (select profile_id from accounts where user_id = auth.uid()))
  with check (shop_id in (select profile_id from accounts where user_id = auth.uid()));
revoke insert, update, delete, truncate on public.menu_items from anon;
