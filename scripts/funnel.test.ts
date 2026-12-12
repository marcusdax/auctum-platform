import { test } from "node:test";
import assert from "node:assert/strict";
import { EXAMPLE_SOURCE, FUNNEL_FEATURES, FUNNEL_STAGES, PERSONA_TOOLS, stageCounts, stepRates, weakestStage } from "../src/lib/funnel.ts";
import { PLANS, planByCode } from "../src/lib/plans.ts";

test("six stages in funnel order", () => {
  assert.deepEqual([...FUNNEL_STAGES], ["attract", "capture", "nurture", "convert", "retain", "referral"]);
});

test("stage counts map existing tables and ignore bad numbers", () => {
  const c = stageCounts({ contactsByStage: { first_visit: 10, regular: 2, wholesale_lead: 1, advocate: 1 }, subscribers: 5, deliveriesEngaged: -3, loyaltyCards: NaN, referralsConverted: 2.7 });
  assert.deepEqual(c, { attract: 10, capture: 5, nurture: 0, convert: 3, retain: 0, referral: 3 });
});

test("step rates and weakest stage", () => {
  const c = stageCounts(EXAMPLE_SOURCE);
  const r = stepRates(c);
  assert.equal(r.attract, null);
  assert.equal(r.capture, Math.round((64 / 120) * 1000) / 1000);
  assert.equal(stepRates({ attract: 0, capture: 0, nurture: 0, convert: 0, retain: 0, referral: 0 }).capture, null);
  assert.equal(weakestStage({ attract: 0, capture: 0, nurture: 0, convert: 0, retain: 0, referral: 0 }), null);
  assert.equal(weakestStage(c), "referral");
});

test("every persona has one tool per stage", () => {
  for (const tools of Object.values(PERSONA_TOOLS)) assert.deepEqual(tools.map((t) => t.stage), [...FUNNEL_STAGES]);
});

test("tier mapping: board + referral everywhere, nurture on Business, no new plan card", () => {
  for (const p of PLANS) {
    assert.ok(p.features.includes(FUNNEL_FEATURES.board), `${p.code} has board`);
    assert.ok(p.features.includes(FUNNEL_FEATURES.referral), `${p.code} has referral`);
  }
  for (const code of ["roaster_pro", "shop_pro"]) assert.ok(planByCode(code)!.features.includes(FUNNEL_FEATURES.capture));
  for (const code of ["roaster_business", "shop_business", "roaster_founding", "shop_founding", "roaster_scale", "shop_scale"]) {
    assert.ok(planByCode(code)!.features.includes(FUNNEL_FEATURES.nurture), code);
    assert.ok(planByCode(code)!.features.includes(FUNNEL_FEATURES.attribution), code);
  }
  assert.ok(!planByCode("roaster_pro")!.features.includes(FUNNEL_FEATURES.nurture));
  for (const code of ["roaster_scale", "shop_scale"]) assert.ok(planByCode(code)!.features.includes(FUNNEL_FEATURES.multiLocation));
  assert.equal(PLANS.some((p) => /funnel/i.test(p.code)), false, "no Sales Funnel plan card");
});
