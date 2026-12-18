import {
  compareMoney,
  formatScaledToMoney,
  mulMoneyPct,
  parseMoneyToScaled,
  ratePerLbFromTotal,
  subMoney,
  type DecimalString,
} from "./money.ts";
import { priceFloorForCupScore, type PriceTrack } from "./gate.ts";

export interface SettlementReason {
  code: "FLOOR_DEFICIT" | "NADE-2.0" | "MARKET_BENCH_MISSING";
  reason: string;
  remedy: string;
}

export interface CollectorSettlementInput {
  netGrams: number;
  cupScore: number;
  grossCoffeeUsd: string;
  fertilizerAdvanceUsd: string;
  collectorSharePct: string;
  /** C-market reference in USD/lb. Needed only below cup score 80. */
  marketBenchUsdPerLb: string | null;
}

export interface CollectorSettlement {
  grossCoffeeUsd: DecimalString;
  collectorFeeUsd: DecimalString;
  fertilizerAdvanceUsd: DecimalString;
  netCashToFarmerUsd: DecimalString;
  /** Advance not covered by this delivery; recovered from the next one, never silently dropped. */
  advanceCarriedForwardUsd: DecimalString;
  farmerSharePct: DecimalString;
  collectorSharePct: DecimalString;
  effectiveFarmerUsdPerLb: DecimalString;
  track: PriceTrack;
  requiredFloorUsdPerLb: DecimalString | null;
  compliant: boolean;
  reasons: SettlementReason[];
  decisionNeeded: string | null;
  working: {
    formulaVersion: "collector-settlement-v1.0";
    inputs: CollectorSettlementInput;
  };
}

const ZERO = "0.0000";
const HUNDRED = "100.0000";
const MIN_FARMER_SHARE = "80.0000";

function clampMoney(value: string, lo: string, hi: string | null): DecimalString {
  const v = formatScaledToMoney(parseMoneyToScaled(value));
  if (compareMoney(v, lo) < 0) return lo;
  if (hi !== null && compareMoney(v, hi) > 0) return hi;
  return v;
}

/**
 * Deterministic collector-to-farmer settlement (House Rules 1, 4, 5, 6).
 * Money is decimal strings, weight is integer grams; every block carries code, reason and remedy;
 * inputs and formulaVersion are returned with the result; a missing market bench below 80
 * raises DecisionNeeded rather than assuming a floor.
 */
export function computeCollectorSettlement(input: CollectorSettlementInput): CollectorSettlement {
  const netGrams = Math.trunc(input.netGrams);
  if (!Number.isSafeInteger(netGrams) || netGrams <= 0) {
    throw new Error(`netGrams must be a positive integer; received ${input.netGrams}`);
  }

  const gross = clampMoney(input.grossCoffeeUsd, ZERO, null);
  const advance = clampMoney(input.fertilizerAdvanceUsd, ZERO, null);
  const collectorPct = clampMoney(input.collectorSharePct, ZERO, HUNDRED);
  const farmerPct = subMoney(HUNDRED, collectorPct);

  const collectorFee = mulMoneyPct(gross, collectorPct);
  const farmerProceeds = subMoney(gross, collectorFee);
  const shortfall = compareMoney(advance, farmerProceeds) > 0;
  const netCash = shortfall ? ZERO : subMoney(farmerProceeds, advance);
  const carriedForward = shortfall ? subMoney(advance, farmerProceeds) : ZERO;
  const effectiveRate = ratePerLbFromTotal(farmerProceeds, netGrams);

  const { track, requiredFloorUsdPerLb } = priceFloorForCupScore(input.cupScore, input.marketBenchUsdPerLb);

  const reasons: SettlementReason[] = [];
  let decisionNeeded: string | null = null;

  if (requiredFloorUsdPerLb === null) {
    decisionNeeded = `Cup score ${input.cupScore} is on the ${track} track, whose floor depends on the market bench; enter today's C-market price (USD/lb) before this receipt can be certified.`;
    reasons.push({
      code: "MARKET_BENCH_MISSING",
      reason: "The price floor below cup score 80 is set from the market bench, and none was given.",
      remedy: "Enter today's C-market reference price in USD/lb and re-issue the receipt.",
    });
  } else if (compareMoney(effectiveRate, requiredFloorUsdPerLb) < 0) {
    reasons.push({
      code: "FLOOR_DEFICIT",
      reason: `Farmer receives $${effectiveRate}/lb after the collector fee, below the $${requiredFloorUsdPerLb}/lb ${track} floor.`,
      remedy: `Raise the coffee value or lower the collector fee so the farmer receives at least $${requiredFloorUsdPerLb}/lb.`,
    });
  }

  if (compareMoney(farmerPct, MIN_FARMER_SHARE) < 0) {
    reasons.push({
      code: "NADE-2.0",
      reason: `Farmer share is ${farmerPct}%, below the 80% minimum; the collector may keep at most 20%.`,
      remedy: "Lower the collector share to 20% or less and re-issue the receipt.",
    });
  }

  return {
    grossCoffeeUsd: gross,
    collectorFeeUsd: collectorFee,
    fertilizerAdvanceUsd: advance,
    netCashToFarmerUsd: netCash,
    advanceCarriedForwardUsd: carriedForward,
    farmerSharePct: farmerPct,
    collectorSharePct: collectorPct,
    effectiveFarmerUsdPerLb: effectiveRate,
    track,
    requiredFloorUsdPerLb,
    compliant: reasons.length === 0,
    reasons,
    decisionNeeded,
    working: {
      formulaVersion: "collector-settlement-v1.0",
      inputs: { ...input, netGrams },
    },
  };
}
