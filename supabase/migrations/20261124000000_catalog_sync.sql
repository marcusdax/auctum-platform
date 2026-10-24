-- Plan catalog sync delta: cupper_pro added (approved 2026-10-24, decision log #1).
--
-- 20261119000000_plan_catalog.sql is regenerated in place by scripts/gen-billing-migration.ts, so it stays
-- correct for a fresh database (local reset) but an ALREADY-migrated database (hosted) never re-runs a
-- timestamp it has already applied. Every catalog change after the first hosted deploy therefore needs a new
-- dated copy of the same idempotent upsert to actually reach hosted — this is that copy. It replays the
-- WHOLE catalog (safe: on conflict, unchanged rows write their own values back), not just the new row, so a
-- database at any prior catalog state converges to the same place.
begin;

alter table public.billing_plans add column if not exists seat_limit integer check (seat_limit is null or seat_limit > 0);

with incoming (code, persona_tier, name, amount_cents, currency, interval, rank, blurb, features, seat_limit) as (values
  ('farmer_free', 'farmer', 'Farmer', 0, 'usd', 'month', 0, 'Free forever — every farmer tool, your products and orders, buyers CRM and buyer updates, Learn, Feed, Trust.', array['tool:agronomy-scorecard', 'tool:price-benchmark', 'tool:income-guarantee-tracker', 'tool:harvest-log', 'tool:plot-map', 'tool:learn-catalog', 'tool:farm-products', 'tool:farm-orders', 'tool:buyers-crm', 'biz:crm', 'biz:orders', 'biz:products', 'biz:campaigns']::text[], null),
  ('consumer_free', 'consumer', 'Cupper', 0, 'usd', 'month', 0, 'Free — Trust home, scan-to-story, follow, Feed, Learn.', '{}'::text[], null),
  ('cupper_pro', 'consumer', 'Cupper Pro', 1900, 'usd', 'month', 1, 'Everything free, plus up to 3 sample packages a month from roasters and shops on the platform — for certified cuppers (CUPPER_TIER_1 or CUPPER_TIER_2, earned free in Learn).', array['cupper:samples']::text[], null),
  ('roaster_pro', 'roaster', 'Roaster Pro', 7900, 'usd', 'month', 1, 'Ten roaster tools: lot verification & intake QC, recipe versioning & Artisan import, catalog & price lists, counterparty score, order pipeline & RFQ, cooperative purchase & order cycles, marketing composer, products & storefront, sales orders & invoices, customer feed & CRM.', array['tool:lot-verify', 'tool:recipe-versioning', 'tool:menu-builder', 'tool:counterparty-score', 'tool:order-pipeline', 'tool:cooperative-purchase', 'tool:marketing-composer', 'tool:roaster-customer-feed', 'tool:sales-orders', 'tool:roaster-products', 'biz:crm', 'biz:orders', 'biz:products']::text[], null),
  ('roaster_business', 'roaster', 'Roaster Business', 19900, 'usd', 'month', 2, 'Everything in Pro + email campaigns and automations, License Compliance (distillers), multi-seat.', array['tool:lot-verify', 'tool:recipe-versioning', 'tool:menu-builder', 'tool:counterparty-score', 'tool:order-pipeline', 'tool:cooperative-purchase', 'tool:marketing-composer', 'tool:roaster-customer-feed', 'tool:sales-orders', 'tool:roaster-products', 'tool:compliance-license', 'seats:multi', 'biz:crm', 'biz:orders', 'biz:products', 'biz:campaigns', 'biz:automations']::text[], null),
  ('roaster_scale', 'roaster', 'Roaster Scale', 39900, 'usd', 'month', 3, 'Everything in Business for multi-facility roasters — several facilities and a team on one account; custom volume.', array['tool:lot-verify', 'tool:recipe-versioning', 'tool:menu-builder', 'tool:counterparty-score', 'tool:order-pipeline', 'tool:cooperative-purchase', 'tool:marketing-composer', 'tool:roaster-customer-feed', 'tool:sales-orders', 'tool:roaster-products', 'tool:compliance-license', 'seats:multi', 'biz:crm', 'biz:orders', 'biz:products', 'biz:campaigns', 'biz:automations', 'locations:multi']::text[], null),
  ('roaster_founding', 'roaster', 'Founding Roaster (24 mo)', 9950, 'usd', 'month', 2, 'Roaster Business at half price, locked for 24 months — for the first 50 paying members, with the Founding Member badge.', array['tool:lot-verify', 'tool:recipe-versioning', 'tool:menu-builder', 'tool:counterparty-score', 'tool:order-pipeline', 'tool:cooperative-purchase', 'tool:marketing-composer', 'tool:roaster-customer-feed', 'tool:sales-orders', 'tool:roaster-products', 'tool:compliance-license', 'seats:multi', 'biz:crm', 'biz:orders', 'biz:products', 'biz:campaigns', 'biz:automations']::text[], 50),
  ('shop_pro', 'shop', 'Shop Pro', 6900, 'usd', 'month', 1, 'All 14 shop tools: POS & inventory, online store & orders, vendors, menu engineering & recipe costing, loyalty, punch cards & referrals, QR print batches, reviews, SEO & schema, story ledger, procurement.', array['tool:menu-engineering', 'tool:loyalty', 'tool:pos-integration', 'tool:seo-pages', 'tool:review-aggregation', 'tool:margin-dashboard', 'tool:qr-generator', 'tool:story-ledger', 'tool:customer-feed', 'tool:curated-lots', 'tool:schema-export', 'tool:procurement-ledger', 'tool:online-store', 'tool:vendors', 'biz:orders', 'biz:products']::text[], null),
  ('shop_business', 'shop', 'Shop Business', 17900, 'usd', 'month', 2, 'Everything in Shop Pro + email campaigns, automations, CRM and multi-location.', array['tool:menu-engineering', 'tool:loyalty', 'tool:pos-integration', 'tool:seo-pages', 'tool:review-aggregation', 'tool:margin-dashboard', 'tool:qr-generator', 'tool:story-ledger', 'tool:customer-feed', 'tool:curated-lots', 'tool:schema-export', 'tool:procurement-ledger', 'tool:online-store', 'tool:vendors', 'biz:orders', 'biz:products', 'shop:campaigns', 'shop:automations', 'shop:crm', 'locations:multi', 'biz:crm', 'biz:campaigns', 'biz:automations']::text[], null),
  ('shop_scale', 'shop', 'Shop Scale', 34900, 'usd', 'month', 3, 'Everything in Business for groups and franchises — multi-seat teams across locations; custom pricing from 5 locations.', array['tool:menu-engineering', 'tool:loyalty', 'tool:pos-integration', 'tool:seo-pages', 'tool:review-aggregation', 'tool:margin-dashboard', 'tool:qr-generator', 'tool:story-ledger', 'tool:customer-feed', 'tool:curated-lots', 'tool:schema-export', 'tool:procurement-ledger', 'tool:online-store', 'tool:vendors', 'biz:orders', 'biz:products', 'shop:campaigns', 'shop:automations', 'shop:crm', 'locations:multi', 'biz:crm', 'biz:campaigns', 'biz:automations', 'seats:multi']::text[], null),
  ('shop_founding', 'shop', 'Founding Shop (24 mo)', 8950, 'usd', 'month', 2, 'Shop Business at half price, locked for 24 months — for the first 50 paying members, with the Founding Member badge.', array['tool:menu-engineering', 'tool:loyalty', 'tool:pos-integration', 'tool:seo-pages', 'tool:review-aggregation', 'tool:margin-dashboard', 'tool:qr-generator', 'tool:story-ledger', 'tool:customer-feed', 'tool:curated-lots', 'tool:schema-export', 'tool:procurement-ledger', 'tool:online-store', 'tool:vendors', 'biz:orders', 'biz:products', 'shop:campaigns', 'shop:automations', 'shop:crm', 'locations:multi', 'biz:crm', 'biz:campaigns', 'biz:automations']::text[], 50)
)
insert into public.billing_plans as b (code, persona_tier, name, amount_cents, currency, interval, rank, blurb, features, seat_limit)
select * from incoming
on conflict (code) do update set
  persona_tier = excluded.persona_tier,
  name = excluded.name,
  stripe_price_id = case when b.amount_cents = excluded.amount_cents then b.stripe_price_id end,
  amount_cents = excluded.amount_cents,
  interval = excluded.interval,
  rank = excluded.rank,
  blurb = excluded.blurb,
  features = excluded.features,
  seat_limit = excluded.seat_limit,
  updated_at = now();

notify pgrst, 'reload schema';
commit;
