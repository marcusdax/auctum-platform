-- Phase 3 follow-up: saved, removable sample data for three tools (roast profiles, farm records, CRM).
-- Sample rows belong to the member, carry is_sample = true, never enter the public transparency log,
-- never tick the getting-started checklist, and remove_sample_data() deletes exactly those rows.

alter table public.recipes         add column if not exists is_sample boolean not null default false;
alter table public.recipe_versions add column if not exists is_sample boolean not null default false;
alter table public.farm_logs       add column if not exists is_sample boolean not null default false;
alter table public.crm_contacts    add column if not exists is_sample boolean not null default false;

-- Samples stay out of the transparency log, and only sample roast versions may be deleted.
drop trigger if exists log_append on public.recipe_versions;
create trigger log_append after insert on public.recipe_versions
  for each row when (not new.is_sample) execute function public.log_append('roast_version');
drop trigger if exists append_only on public.recipe_versions;
create trigger append_only before delete or update on public.recipe_versions
  for each row when (not old.is_sample) execute function public.forbid_change();
drop trigger if exists log_append on public.farm_logs;
create trigger log_append after insert or update on public.farm_logs
  for each row when (not new.is_sample) execute function public.log_append('farm_log');

-- Recipes: inserts were open to any owner_id. Members now write only their own recipes and versions.
drop policy if exists "write recipes" on public.recipes;
create policy "write recipes" on public.recipes for insert to authenticated
  with check (owner_id = auth.uid() or owner_id in (select profile_id from public.accounts where user_id = auth.uid()));
drop policy if exists "write recipe_versions" on public.recipe_versions;
create policy "write recipe_versions" on public.recipe_versions for insert to authenticated
  with check (recipe_id in (select r.id from public.recipes r where r.owner_id = auth.uid()
    or r.owner_id in (select profile_id from public.accounts where user_id = auth.uid())));
revoke insert, update, delete, truncate on public.recipes, public.recipe_versions from anon;

create or replace function public.load_sample_data(p_tool text)
returns int language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); pid uuid; rid uuid; n int := 0;
begin
  if uid is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select profile_id into pid from accounts where user_id = uid limit 1;
  if pid is null then raise exception 'no profile' using errcode = '42501'; end if;
  perform set_config('app.tenant_write', 'on', true);
  if p_tool = 'roast' then
    if exists (select 1 from recipes where owner_id = pid and is_sample) then return 0; end if;
    insert into recipes (owner_id, name, is_sample) values (pid, 'Sample · Washed Ethiopia filter', true) returning id into rid;
    insert into recipe_versions (recipe_id, version, charge_temp_c, drop_temp_c, duration_s, curve, notes, hash, prev_hash, is_sample) values
      (rid, 1, 200, 204, 560, '[{"t":0,"temp":200},{"t":90,"temp":96},{"t":240,"temp":150},{"t":420,"temp":188},{"t":500,"temp":198},{"t":560,"temp":204}]',
       'Sample. Dry end 4:00, first crack 8:20, 1:00 development.', md5('sample-roast-1-' || rid), '0x0', true),
      (rid, 2, 198, 206, 590, '[{"t":0,"temp":198},{"t":90,"temp":95},{"t":250,"temp":150},{"t":440,"temp":189},{"t":520,"temp":199},{"t":590,"temp":206}]',
       'Sample. Lower charge, longer development (1:30) for more sweetness.', md5('sample-roast-2-' || rid), md5('sample-roast-1-' || rid), true);
    n := 3;
  elsif p_tool = 'farm' then
    if not tenant_can('tool:harvest-log') then raise exception 'not on your plan' using errcode = '42501'; end if;
    if exists (select 1 from farm_logs where account_id = uid and is_sample) then return 0; end if;
    insert into farm_logs (owner_id, account_id, log_type, name, quantity, unit, status, timestamp, notes, is_sample) values
      (pid, uid, 'input', 'Sample · Compost, coffee pulp aged 90 days', 1.2, 't', 'done', now() - interval '20 days', 'Sample row. Applied under canopy rows 1–14.', true),
      (pid, uid, 'observation', 'Sample · Leaf rust check, block B', null, null, 'done', now() - interval '9 days', 'Sample row. 3 of 40 trees with spots.', true),
      (pid, uid, 'activity', 'Sample · Selective picking, ripe cherry only', 640, 'kg', 'pending', now() + interval '5 days', 'Sample row.', true);
    n := 3;
  elsif p_tool = 'crm' then
    if not tenant_can('shop:crm') then raise exception 'not on your plan' using errcode = '42501'; end if;
    if exists (select 1 from crm_contacts where account_id = uid and is_sample) then return 0; end if;
    insert into crm_contacts (shop_id, account_id, name, email, stage, kind, last_activity_at, is_sample) values
      (pid, uid, 'Sample · Amara (regular)', 'amara@example.com', 'regular', 'customer', now() - interval '2 days', true),
      (pid, uid, 'Sample · Jun (first visit)', 'jun@example.com', 'first_visit', 'customer', now() - interval '6 days', true),
      (pid, uid, 'Sample · Hillside Office (wholesale lead)', 'orders@example.com', 'wholesale_lead', 'customer', now() - interval '1 day', true);
    n := 3;
  else
    raise exception 'unknown sample set %', p_tool using errcode = '22023';
  end if;
  return n;
end $$;

create or replace function public.remove_sample_data(p_tool text)
returns int language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); pid uuid; n int := 0;
begin
  if uid is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select profile_id into pid from accounts where user_id = uid limit 1;
  if p_tool = 'roast' then
    delete from recipe_versions where is_sample and recipe_id in (select id from recipes where owner_id = pid and is_sample);
    delete from recipes where owner_id = pid and is_sample; get diagnostics n = row_count;
  elsif p_tool = 'farm' then
    delete from farm_logs where account_id = uid and is_sample; get diagnostics n = row_count;
  elsif p_tool = 'crm' then
    delete from crm_contacts where account_id = uid and is_sample; get diagnostics n = row_count;
  else
    raise exception 'unknown sample set %', p_tool using errcode = '22023';
  end if;
  return n;
end $$;

revoke all on function public.load_sample_data(text), public.remove_sample_data(text) from public, anon;
grant execute on function public.load_sample_data(text), public.remove_sample_data(text) to authenticated;

-- The getting-started checklist ignores sample rows.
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
    'roast',     exists (select 1 from recipes where owner_id in (uid, pid) and not is_sample),
    'catalog',   exists (select 1 from roaster_catalog_items where roaster_id = pid),
    'price_list',exists (select 1 from price_lists where owner_id = pid or account_id in (uid, pid)),
    'menu',      exists (select 1 from menu_items where shop_id = pid),
    'customers', exists (select 1 from crm_contacts where (shop_id = pid or account_id in (uid, pid)) and not is_sample)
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
