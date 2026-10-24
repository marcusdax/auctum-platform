/**
 * Plan catalog invariants (SPEC §8.2; run with `npm test`). The catalog is the single source of truth for
 * prices — the billing migrations are generated from it — so these guard the numbers themselves.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FOUNDING, PLANS, cheapestPlanFor, fmtPlanPrice, fmtPrice, foundingFor, paidPlansFor, planByCode } from "../src/lib/plans.ts";

const cents = (code: string) => planByCode(code)!.amount_cents;

test("every plan code is unique and the corrected prices are in place", () => {
  assert.equal(new Set(PLANS.map((p) => p.code)).size, PLANS.length);
  assert.deepEqual(["shop_pro", "shop_business", "shop_scale"].map(cents), [6900, 17900, 34900]);
  assert.deepEqual(["roaster_pro", "roaster_business", "roaster_scale"].map(cents), [7900, 19900, 39900]);
  assert.equal(cents("farmer_free"), 0, "farmers are free forever");
  assert.equal(cents("consumer_free"), 0, "consumers are free forever");
  assert.equal(cents("cupper_pro"), 1900, "Cupper Pro is $19/mo");
});

test("cupper_pro is the consumer sample-claim plan (additive; consumer_free untouched)", () => {
  const cp = planByCode("cupper_pro")!;
  assert.equal(cp.persona_tier, "consumer");
  assert.equal(cp.interval, "month");
  assert.ok(cp.features.includes("cupping:samples"), "the sample-claim entitlement is a namespaced feature key");
  assert.deepEqual(planByCode("consumer_free")!.features, [], "the free consumer plan keeps everything it has today");
  assert.equal(cheapestPlanFor("cupping:samples", "consumer")?.code, "cupper_pro");
  assert.deepEqual(paidPlansFor("consumer").map((p) => p.code), ["cupper_pro"]);
});

test("founding = exactly half of Business, with Business features, capped at 50 seats", () => {
  for (const tier of ["shop", "roaster"] as const) {
    const f = foundingFor(tier)!;
    const biz = planByCode(`${tier}_business`)!;
    assert.equal(f.amount_cents * 2, biz.amount_cents, `${f.code} is 50% of ${biz.code}`);
    assert.deepEqual([...f.features].sort(), [...biz.features].sort());
    assert.equal(f.rank, biz.rank);
  }
  assert.equal(FOUNDING.seats, 50);
  assert.equal(FOUNDING.lockMonths, 24);
});

test("ranks rise with price within each tier (founding excepted), and Scale ⊇ Business ⊇ Pro", () => {
  for (const tier of ["shop", "roaster"] as const) {
    const ladder = PLANS.filter((p) => p.persona_tier === tier && !p.founding).sort((a, b) => a.rank - b.rank);
    for (let i = 1; i < ladder.length; i++) {
      assert.ok(ladder[i].amount_cents > ladder[i - 1].amount_cents, `${ladder[i].code} costs more than ${ladder[i - 1].code}`);
      for (const f of ladder[i - 1].features) assert.ok(ladder[i].features.includes(f), `${ladder[i].code} keeps ${f}`);
    }
  }
  assert.ok(planByCode("shop_scale")!.features.includes("seats:multi") && planByCode("roaster_scale")!.features.includes("locations:multi"));
});

test("prices render with cents only when needed; shops are per location", () => {
  assert.equal(fmtPrice(8950), "$89.50/mo");
  assert.equal(fmtPrice(9950), "$99.50/mo");
  assert.equal(fmtPrice(6900), "$69/mo");
  assert.equal(fmtPrice(1900), "$19/mo");
  assert.equal(fmtPrice(0), "$0");
  assert.equal(fmtPlanPrice(planByCode("shop_business")!), "$179/location/mo");
  assert.equal(fmtPlanPrice(planByCode("roaster_business")!), "$199/mo");
});

test("upgrade paths name standing plans; founding is offered beside them", () => {
  assert.ok(paidPlansFor("shop").every((p) => !p.founding));
  assert.equal(cheapestPlanFor("shop:campaigns", "shop")?.code, "shop_business");
  assert.equal(cheapestPlanFor("tool:loyalty", "shop")?.code, "shop_pro");
});

test("the migrations carry the catalog (run node scripts/gen-billing-migration.ts after editing plans.ts)", () => {
  const sync = readFileSync(new URL("../supabase/migrations/20261119000000_plan_catalog.sql", import.meta.url), "utf8");
  const base = readFileSync(new URL("../supabase/migrations/20261021000000_auth_billing.sql", import.meta.url), "utf8");
  // cupper_pro was added after the generator last ran: its billing_plans row is seeded by its own dated
  // migration until the generator is re-run locally (then plan_catalog carries it too — either is fine).
  const seed = readFileSync(new URL("../supabase/migrations/20261123000000_cupper_pro_plan.sql", import.meta.url), "utf8");
  const all = `${base}\n${sync}\n${seed}`;
  for (const p of PLANS) {
    assert.ok(all.includes(`('${p.code}', '${p.persona_tier}', '${p.name.replace(/'/g, "''")}', ${p.amount_cents},`), `${p.code} is seeded in a billing migration`);
  }
});
