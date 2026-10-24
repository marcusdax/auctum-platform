-- Cupper Pro plan seed — follows the generated plan-catalog sync style
-- (scripts/gen-billing-migration.ts → 20261119000000_plan_catalog.sql): an idempotent
-- upsert into the canonical billing_plans mirror. No new tables; the catalog in
-- src/lib/plans.ts remains the single source of truth.
--
-- [VERIFY] run `node scripts/gen-billing-migration.ts` locally and diff: the regenerated
-- supabase/migrations/20261119000000_plan_catalog.sql must include this same cupper_pro row
-- (it is generated from src/lib/plans.ts). Until Stripe has a recurring price with
-- metadata plan_code=cupper_pro, billing_plans.stripe_price_id stays null and checkout
-- answers billing_not_configured — create the Stripe price at go-live (ops manual §2b).
begin;

with incoming (code, persona_tier, name, amount_cents, currency, interval, rank, blurb, features, seat_limit) as (values
  ('cupper_pro', 'consumer', 'Cupper Pro', 1900, 'usd', 'month', 1, 'For certified cuppers — claim 3 sample packages a month, funded by the listing roaster or shop as their marketing. Everything in the free Cupper plan stays free.', array['cupping:samples']::text[], null)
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
