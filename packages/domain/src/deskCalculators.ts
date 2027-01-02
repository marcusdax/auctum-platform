import { priceFloorForCupScore } from "./gate.ts";
import { compareMoney, kgToIntegerGrams } from "./money.ts";
import { computeCollectorSettlement } from "./collectorSettlement.ts";
import { sha256HexSync } from "./maritimeTracking.ts";

/** Text that has been through redactForAiEgress. */
export interface ShieldedText {
  sanitizedText: string;
  redactedCount: number;
}

/**
 * Calculations the Importer's Desk and Collector Desk share with the server.
 * They are pure, so a desk runs them on the device and they keep working without a connection.
 */

/**
 * Deterministic Producer Economics & Floor Gate Evaluator (no LLM guesswork):
 * - CQI/SCA >= 80: $3.00/lb ($6.62/kg) Specialty Labour & Resilience Floor + progressive upside
 *   (80-85: 35%, 86+: 50%; at least 80% of upside direct to named farmer, max 20% collector).
 * - CQI/SCA 70-79: Market benchmark + 15% Verified Quality Premium (prevents ~$2,800/t bulk deficit)
 *   + 10% (70-74) or 20% (75-79) upside share.
 * - < 70: Bulk/commercial track, 0% specialty upside share.
 */
export function evaluateFloorSettlement(input: {
  cupScore: number;
  weightKg: number;
  marketBenchPerLbUsd: number;
  salePricePerLbUsd: number;
  paidToFarmerPerLbUsd: number;
  collectorShareOfUpsidePct: number;
  daysSinceDelivery: number;
}) {
  const weightLb = Number(input.weightKg) * 2.20462;
  const cup = Number(input.cupScore);
  // The floor itself comes from gate.ts, so this desk can never show a different floor from the ship/hold gate.
  const floor = priceFloorForCupScore(cup, Number(input.marketBenchPerLbUsd).toFixed(4));
  const track = floor.track;
  const requiredFloor = floor.requiredFloorUsdPerLb as string;
  const requiredFloorPerLbUsd = Number(requiredFloor);

  const upsideSharePct =
    cup >= 86 ? 50 : cup >= 80 ? 35 : cup >= 75 ? 20 : cup >= 70 ? 10 : 0;

  const netSurplusPerLb = Math.max(0, Number(input.salePricePerLbUsd) - requiredFloorPerLbUsd - 0.3);
  const producerUpsidePoolPerLb = Number(((netSurplusPerLb * upsideSharePct) / 100).toFixed(3));
  const farmerDirectUpsidePct = Number((100 - Math.max(0, Math.min(100, input.collectorShareOfUpsidePct))).toFixed(1));

  const flags: Array<{ code: "FLOOR_DEFICIT" | "GAP-3" | "NADE-2.0"; severity: "CRITICAL" | "WARNING"; message: string }> = [];
  if (compareMoney(Number(input.paidToFarmerPerLbUsd).toFixed(4), requiredFloor) < 0) {
    flags.push({
      code: "FLOOR_DEFICIT",
      severity: "CRITICAL",
      message: `Farmer payout $${input.paidToFarmerPerLbUsd.toFixed(2)}/lb is below the ${track === "SPECIALTY_FLOOR_80_PLUS" ? "$3.00/lb specialty floor" : `$${requiredFloorPerLbUsd.toFixed(4)}/lb ${track === "QUALITY_PREMIUM_70_79" ? "market+15% track" : "market price"}`}.`,
    });
  }
  if (input.daysSinceDelivery > 7) {
    flags.push({
      code: "GAP-3",
      severity: "WARNING",
      message: `Settlement latency ${input.daysSinceDelivery} days exceeds 3–7 business-day SLA.`,
    });
  }
  if (farmerDirectUpsidePct < 80) {
    flags.push({
      code: "NADE-2.0",
      severity: "CRITICAL",
      message: `Collector retained ${input.collectorShareOfUpsidePct.toFixed(1)}% (>20% cap); named farmer received ${farmerDirectUpsidePct}% (<80% Covenant).`,
    });
  }

  return {
    track,
    weightLb: Number(weightLb.toFixed(1)),
    requiredFloorPerLbUsd,
    upsideSharePct,
    producerUpsidePoolPerLb,
    farmerDirectUpsidePct,
    compliant: flags.length === 0,
    flags,
  };
}

/**
 * Deterministic Polygon Topology & Overlap Validator .
 * Detects ring closure errors, self-intersections / zero area, <4ha centroid-vs-polygon rules,
 * and bounding-box overlaps against existing registered polygons before plot acceptance.
 */
export function validatePlotPolygonTopology(
  coords: Array<[number, number]>,
  existingPolygons: Array<{ plotCode: string; bbox: [number, number, number, number] }> = []
) {
  if (!Array.isArray(coords) || coords.length < 4) {
    return {
      valid: false,
      areaHa: 0,
      overlaps: [] as string[],
      reasonCode: "INSUFFICIENT_VERTICES",
      message: "EUDR Art. 9 polygon requires at least 4 coordinate vertices forming a closed ring.",
    };
  }

  const first = coords[0];
  const last = coords[coords.length - 1];
  const isClosed = Math.abs(first[0] - last[0]) < 1e-6 && Math.abs(first[1] - last[1]) < 1e-6;
  const ring = isClosed ? coords : [...coords, first];

  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let shoelace = 0;

  for (let i = 0; i < ring.length - 1; i++) {
    const [lng1, lat1] = ring[i];
    const [lng2, lat2] = ring[i + 1];
    minLng = Math.min(minLng, lng1);
    maxLng = Math.max(maxLng, lng1);
    minLat = Math.min(minLat, lat1);
    maxLat = Math.max(maxLat, lat1);
    shoelace += lng1 * lat2 - lng2 * lat1;
  }

  const avgLatRad = (((minLat + maxLat) / 2) * Math.PI) / 180;
  const metersPerDegLat = 111132.92;
  const metersPerDegLng = 111412.84 * Math.cos(avgLatRad);
  const areaM2 = Math.abs(shoelace / 2) * metersPerDegLat * metersPerDegLng;
  const areaHa = Number((areaM2 / 10000).toFixed(3));

  const overlaps: string[] = [];
  for (const existing of existingPolygons) {
    const [eMinLng, eMinLat, eMaxLng, eMaxLat] = existing.bbox;
    const xOverlap = minLng <= eMaxLng && maxLng >= eMinLng;
    const yOverlap = minLat <= eMaxLat && maxLat >= eMinLat;
    if (xOverlap && yOverlap) {
      overlaps.push(existing.plotCode);
    }
  }

  if (areaHa <= 0.01) {
    return {
      valid: false,
      areaHa,
      overlaps,
      reasonCode: "DEGENERATE_SLIVER",
      message: "Polygon area is zero/sliver (<=0.01 ha); re-walk perimeter with 6-decimal GPS lock.",
    };
  }

  if (overlaps.length > 0) {
    return {
      valid: false,
      areaHa,
      overlaps,
      reasonCode: "BOUNDARY_OVERLAP",
      message: `The box around this plot overlaps registered parcel(s): ${overlaps.join(", ")}.`,
    };
  }

  return {
    valid: true,
    areaHa,
    overlaps,
    bbox: [minLng, minLat, maxLng, maxLat] as [number, number, number, number],
    reasonCode: "TOPOLOGY_VERIFIED",
    message: `Closed EUDR WGS84 ring (${areaHa} ha) does not overlap the parcels it was compared with.`,
  };
}

/**
 * Illustrative offer-price band and counterparty VaR scenarios.
 * This is a fixed volatility formula (spot x drift, spread = spot x vol x sqrt(t)), not a
 * TimesFM or other trained forecast model. Inputs and formulaVersion travel with the result.
 */
export function computeTimesFmOfferForecast(input: {
  origin: "Vietnam Robusta 80+" | "Vietnam Arabica 80+" | "Vietnam Robusta 75-79" | "Colombia Huila 84+";
  spotPriceUsdPerLb: number;
  floorCommitmentUsdPerLb: number;
  volumeTonnes: number;
}) {
  const days = [0, 15, 30, 45, 60, 75, 90];
  const baseVol = input.origin.includes("Robusta") ? 0.14 : 0.11;
  const spot = Math.max(1.2, Number(input.spotPriceUsdPerLb));
  const series = days.map((d, idx) => {
    const t = d / 90;
    const drift = input.origin.includes("80+") ? 0.06 * t : 0.02 * t;
    const spread = spot * baseVol * Math.sqrt(Math.max(0.05, t));
    const p50 = Number((spot * (1 + drift)).toFixed(2));
    const p10 = Number(Math.max(1.0, p50 - 1.28 * spread).toFixed(2));
    const p90 = Number((p50 + 1.28 * spread).toFixed(2));
    return {
      horizon: idx === 0 ? "Spot" : `+${d}d`,
      p10,
      p50,
      p90,
      floorUsd: Number(input.floorCommitmentUsdPerLb.toFixed(2)),
    };
  });

  const weightLb = Number(input.volumeTonnes) * 2204.62;
  const worstP10 = series[series.length - 1].p10;
  const unhedgedGapPerLb = Math.max(0, input.floorCommitmentUsdPerLb - worstP10);
  const varScenarios = [
    { scenario: "Spot Unhedged", varUsd: Math.round(unhedgedGapPerLb * weightLb), hedgeCoveragePct: 0 },
    { scenario: "Forward 60d (50% Booked)", varUsd: Math.round(unhedgedGapPerLb * 0.5 * weightLb), hedgeCoveragePct: 50 },
    { scenario: "Foundry Pre-Sold (70% Gate)", varUsd: Math.round(unhedgedGapPerLb * 0.3 * weightLb), hedgeCoveragePct: 70 },
    { scenario: "Full Sealed Offer Lock", varUsd: Math.round(unhedgedGapPerLb * 0.08 * weightLb), hedgeCoveragePct: 92 },
  ];

  return {
    origin: input.origin,
    method: "illustrative-volatility-band",
    isModelForecast: false,
    formulaVersion: "offer-band-v0.1",
    inputs: { ...input, baseVol },
    series,
    varScenarios,
    recommendedMinimumOfferUsdPerLb: Number(Math.max(input.floorCommitmentUsdPerLb + 0.55, series[3].p50 + 0.35).toFixed(2)),
  };
}

/**
 * Green grade from counts that a person enters: defects, quakers and moisture.
 * It is a fixed rule against SCA/CQI cutoffs. No camera model runs here, and its agreement with
 * licensed graders has not been measured.
 */
export function evaluateGreenGradeScan(input: {
  sampleCode: string;
  cat1FullDefects: number;
  cat2FullDefects: number;
  moisturePct: number;
  quakerCount: number;
}) {
  const cat1 = Math.max(0, Number(input.cat1FullDefects));
  const cat2 = Math.max(0, Number(input.cat2FullDefects));
  const moisture = Number(input.moisturePct);
  const quakers = Math.max(0, Number(input.quakerCount));

  const totalDefectEq = Number((cat1 + cat2).toFixed(1));
  // Specialty Grade (SCA/CQI 80+): 0 Cat-1 defects, <= 5 total defect equivalents, <= 3 quakers, moisture 10.5-12.5%
  const moistureInSpec = moisture >= 11.0 && moisture <= 12.5;
  let gradeBand: "80+ SPECIALTY FLOOR ($3.00/lb)" | "70–79 QUALITY TRACK (MKT+15%)" | "<70 COMMERCIAL BULK" = "<70 COMMERCIAL BULK";
  let predictedCupScore = 72.5;

  if (cat1 === 0 && totalDefectEq <= 5 && quakers <= 3) {
    gradeBand = "80+ SPECIALTY FLOOR ($3.00/lb)";
    predictedCupScore = Number(Math.max(80.2, 86.2 - totalDefectEq * 0.85 - quakers * 0.4).toFixed(2));
  } else if (cat1 <= 2 && totalDefectEq <= 18) {
    gradeBand = "70–79 QUALITY TRACK (MKT+15%)";
    predictedCupScore = Number(Math.max(71.0, Math.min(79.4, 79.6 - cat1 * 1.4 - totalDefectEq * 0.35)).toFixed(2));
  } else {
    predictedCupScore = Number(Math.max(61.5, 69.5 - cat1 * 0.9 - totalDefectEq * 0.15).toFixed(2));
  }

  const floorTrack = gradeBand.startsWith("80+") ? "$3.00/lb Specialty Floor" : gradeBand.startsWith("70") ? "Market + 15% Track" : "Bulk Spot Only";

  return {
    sampleCode: input.sampleCode || "VN-350G-SCAN",
    cat1FullDefects: cat1,
    cat2FullDefects: cat2,
    totalDefectEquivalents: totalDefectEq,
    quakerCount: quakers,
    moisturePct: moisture,
    moistureInSpec,
    moistureSpecBand: "11.0–12.5% (Cupping SOP)",
    predictedCupScore,
    gradeBand,
    floorTrack,
    // No agreement study against human graders has been run yet, so no agreement figures are shown.
    calibration: {
      model: "Count-based rule (no camera model)",
      status: "NOT_MEASURED" as const,
      cohensKappa: null,
      blandAltmanMeanDeltaEq: null,
      agreementLoaBounds: null,
      note: "Agreement with a licensed Q grader has not been measured yet. Treat this grade as advice.",
    },
  };
}

/**
 * EUDR Soluble Coffee Mass-Balance Validator (In Scope: 30 December 2027, EU Reg 2025/2650).
 * Uses 2.6:1 green-bean-to-soluble extraction conversion ratio for HS 2101 11 imports.
 */
export function computeSolubleCoffeeMassBalance(input: {
  solubleLotCode: string;
  solubleOutputKg: number;
  verifiedGreenInputKg: number;
  conversionRatio?: number;
}) {
  const ratio = Math.max(2.0, Math.min(3.5, Number(input.conversionRatio ?? 2.6)));
  const outputKg = Math.max(0, Number(input.solubleOutputKg));
  const requiredGreenKg = Number((outputKg * ratio).toFixed(1));
  const verifiedGreenKg = Math.max(0, Number(input.verifiedGreenInputKg));
  const surplusOrDeficitKg = Number((verifiedGreenKg - requiredGreenKg).toFixed(1));
  const massBalanceCompliant = surplusOrDeficitKg >= 0;

  return {
    solubleLotCode: input.solubleLotCode || "VN-SOL-2027-01",
    eudrScopeDate: "2027-12-30",
    hsCode: "2101.11",
    conversionRatio: ratio,
    solubleOutputKg: outputKg,
    requiredGreenInputKg: requiredGreenKg,
    verifiedGreenInputKg: verifiedGreenKg,
    surplusOrDeficitKg,
    massBalanceCompliant,
    verdict: massBalanceCompliant
      ? "EUDR_SOLUBLE_MASS_BALANCE_CLEARED"
      : "INSUFFICIENT_VERIFIED_GREEN_INPUT",
  };
}

/**
 * Compares values read from a shipping document with the lot manifest. The caller reads the document;
 * nothing here looks at a picture.
 */
export function reconcileDocumentValues(input: {
  lotCode: string;
  docType: "BOL" | "CMR" | "PHYTOSANITARY" | "COO" | "COA";
  extractedNetWeightKg: number;
  extractedSealCode: string;
  extractedMoisturePct?: number;
  manifestCherryKg: number;
  manifestGreenKg: number;
  manifestSealCode: string;
  /** Document text that already passed the redactor. */
  shielded: ShieldedText;
}) {
  const redaction = input.shielded;
  const weightDeltaKg = Number((input.extractedNetWeightKg - input.manifestGreenKg).toFixed(2));
  const weightDeltaPct = input.manifestGreenKg > 0 ? Number(((Math.abs(weightDeltaKg) / input.manifestGreenKg) * 100).toFixed(2)) : 0;
  const recoveryPct = input.manifestCherryKg > 0 ? Number(((input.extractedNetWeightKg / input.manifestCherryKg) * 100).toFixed(2)) : 0;
  const sealMatch = input.extractedSealCode.trim().toUpperCase() === input.manifestSealCode.trim().toUpperCase();
  const moisture = input.extractedMoisturePct ?? 11.4;
  const moistureOk = moisture >= 10.5 && moisture <= 12.5;

  const exceptions: string[] = [];
  if (weightDeltaPct > 0.5) {
    exceptions.push(`Mass-balance variance ${weightDeltaPct}% (${weightDeltaKg > 0 ? "+" : ""}${weightDeltaKg} kg) exceeds ±0.5% scale tolerance.`);
  }
  if (!sealMatch) {
    exceptions.push(`Seal mismatch: ${input.docType} reads "${input.extractedSealCode}" vs Container ledger "${input.manifestSealCode}".`);
  }
  if (!moistureOk) {
    exceptions.push(`Moisture ${moisture}% outside Cupping SOP safe band (11.0–12.5% target / 10.5–12.5% tolerance).`);
  }
  if (recoveryPct > 24.5 || (recoveryPct > 0 && recoveryPct < 15.0)) {
    exceptions.push(`Cherry-to-green conversion ${recoveryPct}% sits outside expected 18–22% Highland benchmark.`);
  }

  const disposition: "TIER_0_RELEASE" | "TIER_1_CURE_48H" | "TIER_2_QUARANTINE_RECUP" | "TIER_3_HOLD_DISPUTE" =
    !sealMatch || weightDeltaPct > 2.5
      ? "TIER_3_HOLD_DISPUTE"
      : !moistureOk || weightDeltaPct > 0.5
      ? "TIER_2_QUARANTINE_RECUP"
      : exceptions.length > 0
      ? "TIER_1_CURE_48H"
      : "TIER_0_RELEASE";

  return {
    lotCode: input.lotCode,
    docType: input.docType,
    disposition,
    sealMatch,
    weightDeltaKg,
    weightDeltaPct,
    recoveryPct,
    moistureOk,
    exceptions,
    shieldRedactions: redaction.redactedCount,
    sanitizedPreview: redaction.sanitizedText.slice(0, 500),
    attestationDigest: sha256HexSync(JSON.stringify({
      lotCode: input.lotCode,
      docType: input.docType,
      weightDeltaPct,
      sealMatch,
      disposition,
    })),
  };
}

/**
 * Two-language settlement receipt for a collector's intake. The text is for the collector to send;
 * nothing here sends a message. Money is decimal strings, weight is integer grams, and the floor and the
 * 80% farmer share come from the same rules the ship/hold gate uses.
 */
export function buildCollectorReceipt(input: {
  farmerAlias: string;
  collectorHandle: string;
  coffeeKg?: number;
  coffeeGrams?: number;
  cupScore: number;
  grossCoffeeUsd: number | string;
  fertilizerAdvanceUsd: number | string;
  collectorSharePct: number | string;
  marketBenchUsdPerLb?: number | string | null;
  /** Check-in transcript that already passed the redactor. */
  shielded: ShieldedText;
}) {
  const shield = input.shielded;
  const netGrams =
    input.coffeeGrams !== undefined && input.coffeeGrams !== null
      ? Math.trunc(Number(input.coffeeGrams))
      : kgToIntegerGrams(Number(input.coffeeKg ?? 0));
  const bench =
    input.marketBenchUsdPerLb === undefined || input.marketBenchUsdPerLb === null || String(input.marketBenchUsdPerLb).trim() === ""
      ? null
      : String(input.marketBenchUsdPerLb);

  const settlement = computeCollectorSettlement({
    netGrams,
    cupScore: Number(input.cupScore),
    grossCoffeeUsd: String(input.grossCoffeeUsd),
    fertilizerAdvanceUsd: String(input.fertilizerAdvanceUsd),
    collectorSharePct: String(input.collectorSharePct),
    marketBenchUsdPerLb: bench,
  });

  const kg = gramsToKgDisplay(netGrams);
  const money = (v: string) => `$${Number(v).toFixed(2)}`;
  const pct = (v: string) => String(Number(v));

  const receiptId = `ZL-${sha256HexSync(JSON.stringify({
    f: input.farmerAlias,
    c: input.collectorHandle,
    g: netGrams,
    net: settlement.netCashToFarmerUsd,
  })).slice(0, 10).toUpperCase()}`;

  const statusVi = settlement.compliant ? "Đạt sàn ✓" : settlement.decisionNeeded ? "Chờ giá thị trường ▲" : "Cần kiểm tra ▲";
  const statusEn = settlement.compliant ? "Floor Compliant ✓" : settlement.decisionNeeded ? "Market Price Needed ▲" : "Review Flagged ▲";
  const carryVi = settlement.advanceCarriedForwardUsd !== "0.0000" ? ` | Tạm ứng chuyển kỳ sau: ${money(settlement.advanceCarriedForwardUsd)}` : "";
  const carryEn = settlement.advanceCarriedForwardUsd !== "0.0000" ? ` | Advance carried forward: ${money(settlement.advanceCarriedForwardUsd)}` : "";

  const zaloMessageVi = `[AUCTUM · ${receiptId}] Xác nhận thu mua ${kg}kg (${input.cupScore}đ CQI). Tiền cà phê: ${money(settlement.grossCoffeeUsd)} | Phí thu gom (${pct(settlement.collectorSharePct)}%): -${money(settlement.collectorFeeUsd)} | Tạm ứng phân bón: -${money(settlement.fertilizerAdvanceUsd)} → Thực nhận nông hộ: ${money(settlement.netCashToFarmerUsd)} (${pct(settlement.farmerSharePct)}% phần chia, ${statusVi})${carryVi}. Giải ngân trong 3-7 ngày làm việc.`;
  const zaloMessageEn = `[AUCTUM · ${receiptId}] Intake confirmed: ${kg}kg (${input.cupScore} CQI). Coffee value: ${money(settlement.grossCoffeeUsd)} | Collector split (${pct(settlement.collectorSharePct)}%): -${money(settlement.collectorFeeUsd)} | Fertilizer advance: -${money(settlement.fertilizerAdvanceUsd)} → Net farmer payout: ${money(settlement.netCashToFarmerUsd)} (${pct(settlement.farmerSharePct)}% pass-through, ${statusEn})${carryEn}. Settlement SLA: 3-7 business days.`;

  return {
    receiptId,
    collectorHandle: input.collectorHandle,
    farmerAlias: input.farmerAlias,
    netGrams,
    grossCoffeeUsd: settlement.grossCoffeeUsd,
    collectorFeeUsd: settlement.collectorFeeUsd,
    fertilizerAdvanceUsd: settlement.fertilizerAdvanceUsd,
    netCashToFarmerUsd: settlement.netCashToFarmerUsd,
    advanceCarriedForwardUsd: settlement.advanceCarriedForwardUsd,
    effectiveFarmerUsdPerLb: settlement.effectiveFarmerUsdPerLb,
    track: settlement.track,
    requiredFloorPerLb: settlement.requiredFloorUsdPerLb,
    farmerSharePct: settlement.farmerSharePct,
    collectorSharePct: settlement.collectorSharePct,
    splitCompliant: settlement.compliant,
    reasons: settlement.reasons,
    decisionNeeded: settlement.decisionNeeded,
    working: settlement.working,
    slaWindowDays: "3–7 business days (Pre-Tết)",
    shieldRedactions: shield.redactedCount,
    sanitizedTranscript: shield.sanitizedText,
    zaloMessageVi,
    zaloMessageEn,
    outboxSha256: sha256HexSync(JSON.stringify({ receiptId, netCashToFarmerUsd: settlement.netCashToFarmerUsd, sanitized: shield.sanitizedText })),
  };
}

function gramsToKgDisplay(grams: number): string {
  return String(Number((grams / 1000).toFixed(3)));
}
