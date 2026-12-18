import { test } from "node:test";
import assert from "node:assert/strict";
import { computeCollectorSettlement, priceFloorForCupScore } from "../packages/domain/src/index.ts";
import { generateCollectorZaloReceipt } from "../server/sovereignShield.ts";

const DECIMAL = /^-?\d+\.\d{4}$/;

test("priceFloorForCupScore: $3.00 for 80+, Market + 15% for 70-79, market for <70, DecisionNeeded without a bench", () => {
  assert.deepEqual(priceFloorForCupScore(82.75, null), { track: "SPECIALTY_FLOOR_80_PLUS", requiredFloorUsdPerLb: "3.0000" });
  assert.deepEqual(priceFloorForCupScore(75, "2.6000"), { track: "QUALITY_PREMIUM_70_79", requiredFloorUsdPerLb: "2.9900" });
  assert.deepEqual(priceFloorForCupScore(65, "2.6000"), { track: "BULK_UNDER_70", requiredFloorUsdPerLb: "2.6000" });
  assert.deepEqual(priceFloorForCupScore(75, null), { track: "QUALITY_PREMIUM_70_79", requiredFloorUsdPerLb: null });
});

test("computeCollectorSettlement uses decimal strings and integer grams, nets the advance, and passes an 80+ lot", () => {
  const s = computeCollectorSettlement({
    netGrams: 453_600,
    cupScore: 82.75,
    grossCoffeeUsd: "3500.0000",
    fertilizerAdvanceUsd: "180.0000",
    collectorSharePct: "14.0000",
    marketBenchUsdPerLb: null,
  });
  assert.equal(s.collectorFeeUsd, "490.0000");
  assert.equal(s.netCashToFarmerUsd, "2830.0000");
  assert.equal(s.advanceCarriedForwardUsd, "0.0000");
  assert.equal(s.farmerSharePct, "86.0000");
  assert.equal(s.track, "SPECIALTY_FLOOR_80_PLUS");
  assert.equal(s.requiredFloorUsdPerLb, "3.0000");
  assert.equal(s.effectiveFarmerUsdPerLb, "3.0099"); // 3010 / 1000.0168 lb, exact
  assert.equal(s.compliant, true);
  assert.deepEqual(s.reasons, []);
  assert.equal(s.decisionNeeded, null);
  assert.equal(s.working.formulaVersion, "collector-settlement-v1.0");
  assert.equal(s.working.inputs.netGrams, 453_600);
  for (const v of [s.grossCoffeeUsd, s.collectorFeeUsd, s.fertilizerAdvanceUsd, s.netCashToFarmerUsd, s.effectiveFarmerUsdPerLb]) {
    assert.match(v, DECIMAL);
  }
});

test("computeCollectorSettlement flags a 70-79 lot paid under Market + 15% with code, reason and remedy", () => {
  const s = computeCollectorSettlement({
    netGrams: 453_600,
    cupScore: 75,
    grossCoffeeUsd: "2900.0000",
    fertilizerAdvanceUsd: "0.0000",
    collectorSharePct: "10.0000",
    marketBenchUsdPerLb: "2.6000",
  });
  assert.equal(s.requiredFloorUsdPerLb, "2.9900");
  assert.equal(s.compliant, false);
  const deficit = s.reasons.find((r) => r.code === "FLOOR_DEFICIT");
  assert.ok(deficit && deficit.reason.length > 0 && deficit.remedy.length > 0);
});

test("computeCollectorSettlement raises DecisionNeeded instead of assuming a floor when a sub-80 lot has no market bench", () => {
  const s = computeCollectorSettlement({
    netGrams: 453_600,
    cupScore: 75,
    grossCoffeeUsd: "2900.0000",
    fertilizerAdvanceUsd: "0.0000",
    collectorSharePct: "10.0000",
    marketBenchUsdPerLb: null,
  });
  assert.equal(s.requiredFloorUsdPerLb, null);
  assert.equal(s.compliant, false);
  assert.ok(s.decisionNeeded && s.decisionNeeded.includes("market"));
  assert.ok(s.reasons.some((r) => r.code === "MARKET_BENCH_MISSING"));
});

test("computeCollectorSettlement blocks a collector share above 20% (NADE-2.0)", () => {
  const s = computeCollectorSettlement({
    netGrams: 453_600,
    cupScore: 84,
    grossCoffeeUsd: "5000.0000",
    fertilizerAdvanceUsd: "0.0000",
    collectorSharePct: "25.0000",
    marketBenchUsdPerLb: null,
  });
  assert.equal(s.farmerSharePct, "75.0000");
  assert.equal(s.compliant, false);
  assert.ok(s.reasons.some((r) => r.code === "NADE-2.0"));
});

test("computeCollectorSettlement carries forward an advance larger than the payout instead of dropping it", () => {
  const s = computeCollectorSettlement({
    netGrams: 100_000,
    cupScore: 82,
    grossCoffeeUsd: "1000.0000",
    fertilizerAdvanceUsd: "1200.0000",
    collectorSharePct: "10.0000",
    marketBenchUsdPerLb: null,
  });
  assert.equal(s.netCashToFarmerUsd, "0.0000");
  assert.equal(s.advanceCarriedForwardUsd, "300.0000");
});

test("generateCollectorZaloReceipt returns decimal-string money and integer grams from the domain rules", () => {
  const rec = generateCollectorZaloReceipt({
    farmerAlias: "Plot #14",
    collectorHandle: "Collector #01",
    coffeeKg: 453.6,
    cupScore: 75,
    grossCoffeeUsd: 2900,
    fertilizerAdvanceUsd: 0,
    collectorSharePct: 10,
    voiceTranscript: "",
  });
  assert.equal(rec.netGrams, 453_600);
  assert.match(rec.netCashToFarmerUsd, DECIMAL);
  // No hard-coded $1.70 floor: without a market bench the 70-79 track needs a human decision.
  assert.equal(rec.requiredFloorPerLb, null);
  assert.equal(rec.splitCompliant, false);
  assert.ok(rec.decisionNeeded);
});
