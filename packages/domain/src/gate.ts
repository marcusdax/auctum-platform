import { isMoistureHeld } from "./moistureLimit.ts";
import { compareMoney, mulMoneyPct, parseMoneyToScaled, formatScaledToMoney } from "./money.ts";

export type GateVerdict = "ship" | "hold";

export interface GateReason {
  code: string;
  severity: "CRITICAL" | "WARNING";
  reason: string;
  remedy: string;
}

export interface LotFacts {
  lotId: string;
  cupScore: number;
  netGrams: number;
  cherryGrams: number;
  paidUsdPerLb: string;
  marketBenchUsdPerLb: string;
  salePriceUsdPerLb: string;
  farmerDirectUpsidePct: string; // e.g. "84.0000"
  daysSinceDelivery: number;
  eudrPlotsValid: boolean;
  overlappingPlotIds: string[];
  openCanopyAlerts: number; // review queue flag; human sign-off required if > 0
  documentWeightVariancePct: number;
  sealMismatch: boolean;
  moisturePct: number;
  auditOutcome: "pass" | "conditional" | "fail" | "pending";
}

export interface LotGateEvaluation {
  lotId: string;
  verdict: GateVerdict;
  reasons: GateReason[];
  decisionNeeded: string | null;
  working: {
    formulaVersion: "gate-v1.0";
    track: "SPECIALTY_FLOOR_80_PLUS" | "QUALITY_PREMIUM_70_79" | "BULK_UNDER_70";
    requiredFloorUsdPerLb: string;
    upsideSharePct: string;
    paidUsdPerLb: string;
    farmerDirectUpsidePct: string;
    recoveryPct: number;
    moisturePct: number;
    weightVariancePct: number;
  };
}

export type PriceTrack = "SPECIALTY_FLOOR_80_PLUS" | "QUALITY_PREMIUM_70_79" | "BULK_UNDER_70";

/**
 * Farmgate price floor by cup score: $3.00/lb for 80+, Market + 15% for 70-79, market for <70.
 * The 80+ floor needs no market data; below 80 a missing bench returns null so callers raise
 * DecisionNeeded instead of assuming a number (House Rule 6).
 */
export function priceFloorForCupScore(
  cupScore: number,
  marketBenchUsdPerLb: string | null,
): { track: PriceTrack; requiredFloorUsdPerLb: string | null } {
  const track: PriceTrack =
    cupScore >= 80 ? "SPECIALTY_FLOOR_80_PLUS" : cupScore >= 70 ? "QUALITY_PREMIUM_70_79" : "BULK_UNDER_70";
  if (track === "SPECIALTY_FLOOR_80_PLUS") return { track, requiredFloorUsdPerLb: "3.0000" };
  if (marketBenchUsdPerLb === null || marketBenchUsdPerLb === undefined || String(marketBenchUsdPerLb).trim() === "") {
    return { track, requiredFloorUsdPerLb: null };
  }
  return {
    track,
    requiredFloorUsdPerLb:
      track === "QUALITY_PREMIUM_70_79"
        ? mulMoneyPct(marketBenchUsdPerLb, "115.0000")
        : formatScaledToMoney(parseMoneyToScaled(marketBenchUsdPerLb)),
  };
}

/**
 * Deterministic Ship / Hold gate evaluator.
 * Models never override this verdict; every blocked state includes code, reason, and remedy.
 */
export function evaluateLotGate(facts: LotFacts): LotGateEvaluation {
  const reasons: GateReason[] = [];
  let decisionNeeded: string | null = null;

  const floor = priceFloorForCupScore(facts.cupScore, facts.marketBenchUsdPerLb);
  const track = floor.track;
  const requiredFloorUsdPerLb = floor.requiredFloorUsdPerLb as string;

  const upsideSharePct =
    facts.cupScore >= 86
      ? "50.0000"
      : facts.cupScore >= 80
      ? "35.0000"
      : facts.cupScore >= 75
      ? "20.0000"
      : facts.cupScore >= 70
      ? "10.0000"
      : "0.0000";

  // 1. EUDR Geolocation validity
  if (!facts.eudrPlotsValid) {
    reasons.push({
      code: "EUDR_PLOT_INVALID",
      severity: "CRITICAL",
      reason: "One or more constituent plots lack a valid 6-decimal WGS84 geometry.",
      remedy: "Re-walk plots > 4 ha as closed polygons in AUCTUM Field Plot Walk.",
    });
  }

  // 2. Network Register plot boundary overlap
  if (facts.overlappingPlotIds.length > 0) {
    reasons.push({
      code: "BOUNDARY_OVERLAP",
      severity: "CRITICAL",
      reason: `Plot boundary overlaps registered parcel(s): ${facts.overlappingPlotIds.join(", ")}.`,
      remedy: "Split or correct overlapping vertices in Network Register before filing.",
    });
  }

  // 3. Price floor compliance ($3.00/lb 80+ or Market + 15% 70-79)
  if (compareMoney(facts.paidUsdPerLb, requiredFloorUsdPerLb) < 0) {
    reasons.push({
      code: "FLOOR_DEFICIT",
      severity: "CRITICAL",
      reason: `Farmgate payout $${facts.paidUsdPerLb}/lb sits below the required $${requiredFloorUsdPerLb}/lb ${track} floor.`,
      remedy: `Issue top-up settlement to at least $${requiredFloorUsdPerLb}/lb and record payment.attested packet.`,
    });
  }

  // 4. NADE-2.0 Collector upside share cap (<=20% collector, >=80% direct to named farmer)
  if (parseMoneyToScaled(facts.farmerDirectUpsidePct) < parseMoneyToScaled("80.0000")) {
    reasons.push({
      code: "NADE-2.0",
      severity: "CRITICAL",
      reason: `Direct farmer upside share is ${facts.farmerDirectUpsidePct}%, below the 80% Importer Covenant minimum.`,
      remedy: "Rebalance split schedule so collector retains at most 20% and issue supplemental farmer disbursement.",
    });
  }

  // 5. GAP-3 Settlement latency (>7 business days)
  if (facts.daysSinceDelivery > 7) {
    reasons.push({
      code: "GAP-3",
      severity: "WARNING",
      reason: `Settlement latency of ${facts.daysSinceDelivery} days exceeds the 3-7 business day SLA.`,
      remedy: "Release pending settlement and log timestamped payment attestation receipt.",
    });
  }

  // 6. Shipping document seal / mass-balance variance (>0.5%)
  if (facts.sealMismatch) {
    reasons.push({
      code: "SEAL_MISMATCH",
      severity: "CRITICAL",
      reason: "Shipping document seal number does not match the container seal ledger.",
      remedy: "Quarantine container document set and inspect physical bolt seal photographs.",
    });
  }
  if (facts.documentWeightVariancePct > 0.5) {
    reasons.push({
      code: "MASS_BALANCE_VARIANCE",
      severity: facts.documentWeightVariancePct > 2.5 ? "CRITICAL" : "WARNING",
      reason: `Documented green weight differs from intake manifest by ${facts.documentWeightVariancePct.toFixed(2)}% (> 0.50% tolerance).`,
      remedy: "Re-weigh bagged container stack on calibrated scale and attach signed weighbridge ticket.",
    });
  }

  // 7. Moisture band (11.0 - 12.5% spec / 10.5 - 12.5% quarantine tolerance)
  if (facts.moisturePct < 10.5 || isMoistureHeld(facts.moisturePct)) {
    reasons.push({
      code: "MOISTURE_OUT_OF_BAND",
      severity: "CRITICAL",
      reason: `Green moisture ${facts.moisturePct.toFixed(1)}% falls outside safe 10.5-12.5% band.`,
      remedy: "Hold for 24-48h conditioning / re-cupping and seal fresh GrainPro liner.",
    });
  }

  // 8. Origin audit outcome
  if (facts.auditOutcome === "fail" || facts.auditOutcome === "pending") {
    reasons.push({
      code: facts.auditOutcome === "fail" ? "AUDIT_FAILED" : "AUDIT_PENDING",
      severity: "CRITICAL",
      reason: `Field audit status is "${facts.auditOutcome}".`,
      remedy: "Complete corrective checklist items and upload signed audit.sealed packet.",
    });
  }

  // 9. Canopy Watch (advisory review: triggers DecisionNeeded rather than silent auto-block unless held)
  if (facts.openCanopyAlerts > 0) {
    decisionNeeded = `${facts.openCanopyAlerts} open Canopy Watch alert(s) post-31 Dec 2020 require compliance lead review or False-Forest Appeal attachment before final approval.`;
  }

  const recoveryPct =
    facts.cherryGrams > 0 ? Number(((facts.netGrams / facts.cherryGrams) * 100).toFixed(2)) : 0;

  const hasHoldSignal = reasons.length > 0;
  return {
    lotId: facts.lotId,
    verdict: hasHoldSignal ? "hold" : "ship",
    reasons,
    decisionNeeded,
    working: {
      formulaVersion: "gate-v1.0",
      track,
      requiredFloorUsdPerLb,
      upsideSharePct,
      paidUsdPerLb: facts.paidUsdPerLb,
      farmerDirectUpsidePct: facts.farmerDirectUpsidePct,
      recoveryPct,
      moisturePct: facts.moisturePct,
      weightVariancePct: facts.documentWeightVariancePct,
    },
  };
}

export function evaluateContainerMassBalance(input: {
  containerId: string;
  scaleGrams: number;
  lotWeightsGrams: Array<{ lotId: string; netGrams: number }>;
}) {
  const sumLotGrams = input.lotWeightsGrams.reduce((acc, item) => acc + Math.trunc(item.netGrams), 0);
  const scaleGrams = Math.trunc(input.scaleGrams);
  const deltaGrams = scaleGrams - sumLotGrams;
  const variancePct = sumLotGrams > 0 ? Number(((Math.abs(deltaGrams) / sumLotGrams) * 100).toFixed(3)) : 100;
  const withinTolerance = sumLotGrams > 0 && variancePct <= 0.5;

  return {
    containerId: input.containerId,
    scaleGrams,
    sumLotGrams,
    deltaGrams,
    variancePct,
    tolerancePct: 0.5,
    withinTolerance,
    code: withinTolerance ? "MASS_BALANCE_VERIFIED" : "CONTAINER_MASS_BALANCE_DRIFT",
    reason: withinTolerance
      ? `Container scale weight (${scaleGrams} g) matches stuffed lot sum (${sumLotGrams} g) within ${variancePct}% (<= 0.5%).`
      : `Container scale (${scaleGrams} g) vs stuffed lots (${sumLotGrams} g) variance ${variancePct}% exceeds ±0.5% tolerance.`,
    remedy: withinTolerance
      ? "None required."
      : "Recount bags and verify stuffing tally against individual intake.graded net weights.",
    formulaVersion: "container-mass-v1.0",
  };
}
