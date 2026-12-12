-- Marketing Studio (poster/sign templates, brand kit, locally-generated QR) — a new first-class
-- tool card for all three business persona desks, split out of where it first landed (buried as a
-- tab inside the shop-only Customer Feed tool, invisible to farmers and roasters entirely).
-- Every Biz tool card is plan-gated by Biz.tsx's `can('tool:'+slug)` check, so without this
-- migration the card renders as a locked paywall for every persona despite being free.
--
-- One tool, one slug, shared by all three persona desks (same component, same route) — slug is
-- globally unique in this table, so it carries a single owner_tier (farmer, chosen arbitrarily)
-- for the Doors page's showcase grid and the Copartner's tool map; the real per-persona
-- entitlement gate below is billing_plans.features, not this row's owner_tier.
begin;

insert into public.tools (slug, name, primitive, owner_tier, description) values
  ('marketing-studio', 'Marketing Studio', 'biz', 'farmer', 'Posters and signs with your logo, your own colors and a scannable link, generated on your device. Free for farmers, roasters and shops.')
  on conflict (slug) do nothing;

update public.billing_plans set features = features || array['tool:marketing-studio']::text[], updated_at = now()
  where code = 'farmer_free' and not ('tool:marketing-studio' = any (features));

update public.billing_plans set features = features || array['tool:marketing-studio']::text[], updated_at = now()
  where persona_tier = 'roaster' and not ('tool:marketing-studio' = any (features));

update public.billing_plans set features = features || array['tool:marketing-studio']::text[], updated_at = now()
  where persona_tier = 'shop' and not ('tool:marketing-studio' = any (features));

commit;

notify pgrst, 'reload schema';
