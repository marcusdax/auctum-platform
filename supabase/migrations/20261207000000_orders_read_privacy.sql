-- Orders privacy: an order is readable by its buyer (buyer_id = my profile), the
-- account that wrote it (account_id: the buyer for market/RFQ orders, the cycle
-- owner for order-cycle drafts), the listing's seller, and platform admins.
-- service_role (edge functions, payment webhooks) bypasses RLS and is unaffected;
-- SECURITY DEFINER RPCs (advance_order, my_cycle_account, ...) are unaffected.
drop policy if exists "own orders read" on public.orders;
drop policy if exists orders_read on public.orders;
create policy orders_read on public.orders for select to authenticated using (
  account_id = auth.uid()
  or buyer_id = public.auth_profile_id()
  or exists (select 1 from public.listings l where l.id = orders.listing_id and l.seller_id = public.auth_profile_id())
  or public.is_platform_admin()
);

-- spaces_read: the membership branch compared space_members to itself
-- (m.space_id = m.id), so members of farmer-scoped spaces were never matched.
drop policy if exists spaces_read on public.spaces;
create policy spaces_read on public.spaces for select to anon, authenticated using (
  persona_scope <> 'farmer' or account_id = auth.uid() or my_persona() = 'farmer'
  or exists (select 1 from public.space_members m where m.space_id = spaces.id and m.user_id = auth.uid())
);
