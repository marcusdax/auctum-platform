-- Sales Funnel Phase 1: add funnel:* feature keys to existing plans (no new plan, no new card).
-- Additive only: appends keys to billing_plans.features, never removes or reprices anything. Idempotent.
-- Mirrors src/lib/plans.ts (FUNNEL_FREE / FUNNEL_PRO / FUNNEL_BUSINESS / FUNNEL_SCALE).
begin;

with grant_keys (code, keys) as (values
  ('farmer_free',      array['funnel:board', 'funnel:referral']::text[]),
  ('consumer_free',    array['funnel:board', 'funnel:referral']::text[]),
  ('cupper_pro',       array['funnel:board', 'funnel:referral']::text[]),
  ('roaster_pro',      array['funnel:board', 'funnel:referral', 'funnel:capture']::text[]),
  ('shop_pro',         array['funnel:board', 'funnel:referral', 'funnel:capture']::text[]),
  ('roaster_business', array['funnel:board', 'funnel:referral', 'funnel:capture', 'funnel:nurture', 'funnel:attribution']::text[]),
  ('roaster_founding', array['funnel:board', 'funnel:referral', 'funnel:capture', 'funnel:nurture', 'funnel:attribution']::text[]),
  ('shop_business',    array['funnel:board', 'funnel:referral', 'funnel:capture', 'funnel:nurture', 'funnel:attribution']::text[]),
  ('shop_founding',    array['funnel:board', 'funnel:referral', 'funnel:capture', 'funnel:nurture', 'funnel:attribution']::text[]),
  ('roaster_scale',    array['funnel:board', 'funnel:referral', 'funnel:capture', 'funnel:nurture', 'funnel:attribution', 'funnel:multi-location']::text[]),
  ('shop_scale',       array['funnel:board', 'funnel:referral', 'funnel:capture', 'funnel:nurture', 'funnel:attribution', 'funnel:multi-location']::text[])
)
update public.billing_plans b
   set features = b.features || array(select k from unnest(g.keys) k where not (k = any (b.features)))
  from grant_keys g
 where b.code = g.code;

commit;
