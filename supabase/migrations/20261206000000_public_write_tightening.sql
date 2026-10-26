-- Phase 1 — data safety: close the open (`with check true`, role public) write
-- policies. Writes now require a signed-in member writing as their own profile.
-- Note: signed-out "demo" harvest/plot writes stop working (intended).
drop policy if exists "insert own profile" on public.profiles;
create policy "insert own profile" on public.profiles for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "write harvest" on public.harvest_logs;
create policy "write harvest" on public.harvest_logs for insert to authenticated
  with check (owner_id = public.auth_profile_id());

drop policy if exists "write plots" on public.plots;
create policy "write plots" on public.plots for insert to authenticated
  with check (owner_id = public.auth_profile_id());

drop policy if exists "create listings" on public.listings;
create policy "create listings" on public.listings for insert to authenticated
  with check (seller_id = public.auth_profile_id());

drop policy if exists "create reviews" on public.reviews;
create policy "create reviews" on public.reviews for insert to authenticated
  with check (reviewer_id = public.auth_profile_id());

drop policy if exists "write menu_items" on public.menu_items;
create policy "write menu_items" on public.menu_items for insert to authenticated
  with check (shop_id = public.auth_profile_id());
drop policy if exists "update menu_items" on public.menu_items;
create policy "update menu_items" on public.menu_items for update to authenticated
  using (shop_id = public.auth_profile_id()) with check (shop_id = public.auth_profile_id());

drop policy if exists "write catalog" on public.roaster_catalog_items;
create policy "write catalog" on public.roaster_catalog_items for insert to authenticated
  with check (roaster_id = public.auth_profile_id());
drop policy if exists "update catalog" on public.roaster_catalog_items;
create policy "update catalog" on public.roaster_catalog_items for update to authenticated
  using (roaster_id = public.auth_profile_id()) with check (roaster_id = public.auth_profile_id());
