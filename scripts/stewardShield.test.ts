import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeSolubleCoffeeMassBalance,
  computeTimesFmOfferForecast,
  evaluateFloorSettlement,
  evaluateGreenGradeScan,
  generateCollectorZaloReceipt,
  issueRing4ErasureTombstone,
  reconcileLogisticsDocument,
  redactForAiEgress,
  validatePlotPolygonTopology,
} from "../server/sovereignShield.ts";
import {
  DisabledIntegrationError,
  fetchTortelliniCncBatch,
  getTortelliniCncAdapterStatus,
} from "../server/integrations/tortelliniCnc.ts";

test("Sovereign Shield redacts PII, bank accounts, coordinates, and commercial FOB before AI egress", () => {
  const sample =
    "Farmer Nguyen Van An email an@farm.vn phone +84 912 345 678 coords 12.668100, 108.041200 MoMo:0912345678 CCCD 066089012345 FOB:$3.42/lb";
  const report = redactForAiEgress(sample);
  assert.ok(!report.sanitizedText.includes("an@farm.vn"));
  assert.ok(!report.sanitizedText.includes("912 345 678"));
  assert.ok(!report.sanitizedText.includes("12.668100"));
  assert.ok(!report.sanitizedText.includes("066089012345"));
  assert.ok(!report.sanitizedText.includes("$3.42/lb"));
  assert.equal(report.categories.emails, 1);
  assert.equal(report.categories.phoneNumbers, 1);
  assert.equal(report.categories.gpsCoordinates, 1);
  assert.equal(report.categories.bankOrWalletIds, 1);
  assert.equal(report.categories.nationalIds, 1);
  assert.equal(report.categories.contractPrices, 1);
});

test("evaluateFloorSettlement gates 80+ to $3.00/lb and 70-79 to Market+15%, flagging GAP-3 and NADE-2.0", () => {
  const fine84 = evaluateFloorSettlement({
    cupScore: 84,
    weightKg: 453.6,
    marketBenchPerLbUsd: 1.48,
    salePricePerLbUsd: 4.5,
    paidToFarmerPerLbUsd: 3.42,
    collectorShareOfUpsidePct: 15,
    daysSinceDelivery: 4,
  });
  assert.equal(fine84.track, "SPECIALTY_FLOOR_80_PLUS");
  assert.equal(fine84.requiredFloorPerLbUsd, 3.0);
  assert.equal(fine84.upsideSharePct, 35);
  assert.equal(fine84.compliant, true);

  const sub80Flagged = evaluateFloorSettlement({
    cupScore: 76.4,
    weightKg: 1000,
    marketBenchPerLbUsd: 1.48,
    salePricePerLbUsd: 2.35,
    paidToFarmerPerLbUsd: 1.72,
    collectorShareOfUpsidePct: 24,
    daysSinceDelivery: 9,
  });
  assert.equal(sub80Flagged.track, "QUALITY_PREMIUM_70_79");
  assert.equal(sub80Flagged.requiredFloorPerLbUsd, 1.702); // the exact floor the ship/hold gate uses, not a rounded one
  assert.equal(sub80Flagged.compliant, false);
  assert.deepEqual(
    sub80Flagged.flags.map((f) => f.code),
    ["GAP-3", "NADE-2.0"]
  );
});

test("validatePlotPolygonTopology rejects overlapping parcels and accepts clean closed rings", () => {
  const neighbors: Array<{ plotCode: string; bbox: [number, number, number, number] }> = [
    { plotCode: "VN-DL-PLOT-013", bbox: [108.0422, 12.6685, 108.0445, 12.6708] },
  ];
  const overlapping = validatePlotPolygonTopology(
    [
      [108.0412, 12.6681],
      [108.0431, 12.6681],
      [108.0431, 12.6699],
      [108.0412, 12.6699],
      [108.0412, 12.6681],
    ],
    neighbors
  );
  assert.equal(overlapping.valid, false);
  assert.equal(overlapping.reasonCode, "BOUNDARY_OVERLAP");

  const clean = validatePlotPolygonTopology(
    [
      [108.1124, 12.7122],
      [108.1141, 12.7122],
      [108.1141, 12.7138],
      [108.1124, 12.7138],
      [108.1124, 12.7122],
    ],
    neighbors
  );
  assert.equal(clean.valid, true);
  assert.ok(clean.areaHa > 1);
});

test("reconcileLogisticsDocument detects weight delta & seal mismatch while shielding PII", () => {
  const res = reconcileLogisticsDocument({
    lotCode: "VN-GL-2704",
    docType: "BOL",
    extractedNetWeightKg: 17400,
    extractedSealCode: "SEAL-WRONG",
    extractedMoisturePct: 12.8,
    manifestCherryKg: 88200,
    manifestGreenKg: 17910,
    manifestSealCode: "SEAL-VN-8804",
    documentText: "Contact driver +84 912 345 678 FOB:$3.18/lb",
  });
  assert.equal(res.disposition, "TIER_3_HOLD_DISPUTE");
  assert.equal(res.sealMatch, false);
  assert.equal(res.moistureOk, false);
  assert.ok(res.shieldRedactions >= 2);
});

test("computeTimesFmOfferForecast computes 7 horizon points and 4 hedge VaR scenarios", () => {
  const forecast = computeTimesFmOfferForecast({
    origin: "Vietnam Robusta 80+",
    spotPriceUsdPerLb: 2.55,
    floorCommitmentUsdPerLb: 3.0,
    volumeTonnes: 36,
  });
  assert.equal(forecast.series.length, 7);
  assert.equal(forecast.varScenarios.length, 4);
  assert.ok(forecast.recommendedMinimumOfferUsdPerLb >= 3.55);
});

test("generateCollectorZaloReceipt separates fertilizer advance, enforces >=80% split, and shields phone/MoMo PII", () => {
  const rec = generateCollectorZaloReceipt({
    farmerAlias: "Plot #14 Cư M'gar",
    collectorHandle: "Karmic Circle Collector #01",
    coffeeKg: 453.6,
    cupScore: 82.75,
    grossCoffeeUsd: 3500,
    fertilizerAdvanceUsd: 180,
    collectorSharePct: 14,
    voiceTranscript: "Hộ ông An SĐT +84 912 345 678 ví MoMo:0912345678",
  });
  assert.equal(rec.farmerSharePct, "86.0000");
  assert.equal(rec.splitCompliant, true);
  assert.equal(rec.netCashToFarmerUsd, "2830.0000");
  assert.ok(!rec.sanitizedTranscript.includes("0912345678"));
  assert.ok(rec.zaloMessageVi.includes("Xác nhận thu mua"));
});

test("evaluateGreenGradeScan classifies 80+ specialty vs 70-79 quality track and moisture spec", () => {
  const specialty = evaluateGreenGradeScan({
    sampleCode: "VN-80-SPEC",
    cat1FullDefects: 0,
    cat2FullDefects: 3,
    moisturePct: 11.6,
    quakerCount: 1,
  });
  assert.ok(specialty.predictedCupScore >= 80);
  assert.equal(specialty.moistureInSpec, true);
  assert.ok(specialty.gradeBand.startsWith("80+"));

  const qualityTrack = evaluateGreenGradeScan({
    sampleCode: "VN-76-QUAL",
    cat1FullDefects: 1,
    cat2FullDefects: 9,
    moisturePct: 12.9,
    quakerCount: 4,
  });
  assert.ok(qualityTrack.gradeBand.startsWith("70–79"));
  assert.equal(qualityTrack.moistureInSpec, false);
});

test("Tortellini CNC integration stays isolated and disabled with zero fabricated telemetry", async () => {
  const status = getTortelliniCncAdapterStatus();
  assert.equal(status.enabled, false);
  assert.equal(status.fabricatedDataAllowed, false);
  assert.equal(status.status, "ISOLATED_DISABLED");
  await assert.rejects(() => fetchTortelliniCncBatch("BATCH-01"), DisabledIntegrationError);
});

test("issueRing4ErasureTombstone purges PII off-ledger while preserving chain continuity and Floor Paid proof", () => {
  const tomb = issueRing4ErasureTombstone({
    subjectHandle: "nguyen-van-an-plot-14",
    lotCode: "VN-DL-2701",
    previousChainHash: "abc123",
    jurisdiction: "VN_DECREE13_LAW91",
  });
  assert.equal(tomb.personalDataStatus, "PII_PURGED_OFF_LEDGER");
  assert.equal(tomb.floorPaidProofPreserved, true);
  assert.equal(tomb.eudrFiveYearChainRetained, true);
  assert.equal(tomb.chainContinuityVerified, true);
  assert.ok(!JSON.stringify(tomb).includes("nguyen-van-an-plot-14"));
});

test("computeSolubleCoffeeMassBalance enforces 2.6:1 green-to-soluble ratio for EUDR Dec 30 2027 scope", () => {
  const cleared = computeSolubleCoffeeMassBalance({
    solubleLotCode: "VN-SOL-2027-01",
    solubleOutputKg: 5000,
    verifiedGreenInputKg: 13200,
  });
  assert.equal(cleared.requiredGreenInputKg, 13000);
  assert.equal(cleared.massBalanceCompliant, true);
  assert.equal(cleared.eudrScopeDate, "2027-12-30");

  const deficit = computeSolubleCoffeeMassBalance({
    solubleLotCode: "VN-SOL-2027-02",
    solubleOutputKg: 5000,
    verifiedGreenInputKg: 12000,
  });
  assert.equal(deficit.massBalanceCompliant, false);
  assert.equal(deficit.verdict, "INSUFFICIENT_VERIFIED_GREEN_INPUT");
});


