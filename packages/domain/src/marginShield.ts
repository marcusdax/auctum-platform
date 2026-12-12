/**
 * Margin & C-Market Shield — Exact ISO 6346 Container Check-Digit Verifier &
 * ICE C-Market Differential VaR / Margin-Call Liquidity Stress Engine.
 *
 * House rules: money is decimal string with 4 fractional digits (numeric(14,4) parity),
 * weights are integer grams, and every computed figure stores its working.
 */

import { formatScaledToMoney, parseMoneyToScaled } from "./money.ts";

// ISO 6346 letter-to-numeric table (omits multiples of 11: 11, 22, 33)
const ISO6346_CHAR_VALUES: Record<string, number> = {
  A: 10, B: 12, C: 13, D: 14, E: 15, F: 16, G: 17, H: 18, I: 19, J: 20,
  K: 21, L: 23, M: 24, N: 25, O: 26, P: 27, Q: 28, R: 29, S: 30, T: 31,
  U: 32, V: 34, W: 35, X: 36, Y: 37, Z: 38,
};

export interface Iso6346Verification {
  input: string;
  normalized: string;
  valid: boolean;
  expectedCheckDigit: number | null;
  actualCheckDigit: number | null;
  reasonCode: string;
  reason: string;
  remedy: string;
}

/**
 * Deterministic ISO 6346 container identifier verification (4-letter owner/category +
 * 6 serial digits + 1 weighted mod-11 check digit).
 */
export function validateIso6346ContainerId(raw: string): Iso6346Verification {
  const normalized = raw.trim().toUpperCase().replace(/[\s-]/g, "");
  if (!/^[A-Z]{3}[UJZ]\d{7}$/.test(normalized)) {
    return {
      input: raw,
      normalized,
      valid: false,
      expectedCheckDigit: null,
      actualCheckDigit: null,
      reasonCode: "ISO6346_FORMAT_INVALID",
      reason: `Container ID "${raw}" does not match ISO 6346 structure (3 owner letters + U/J/Z category + 7 digits).`,
      remedy: "Verify container door stencil photograph against Bill of Lading before submitting customs or TRACES-NT filings.",
    };
  }

  let weightedSum = 0;
  for (let i = 0; i < 10; i++) {
    const ch = normalized[i];
    const val = i < 4 ? ISO6346_CHAR_VALUES[ch] : Number(ch);
    weightedSum += val * Math.pow(2, i);
  }
  const remainder = weightedSum % 11;
  const expectedCheckDigit = remainder === 10 ? 0 : remainder;
  const actualCheckDigit = Number(normalized[10]);
  const valid = expectedCheckDigit === actualCheckDigit;

  return {
    input: raw,
    normalized,
    valid,
    expectedCheckDigit,
    actualCheckDigit,
    reasonCode: valid ? "ISO6346_VALID" : "ISO6346_CHECK_DIGIT_MISMATCH",
    reason: valid
      ? `Container ID ${normalized} passed ISO 6346 check-digit verification (${actualCheckDigit}).`
      : `Container ID ${normalized} failed ISO 6346 check digit: read ${actualCheckDigit}, expected ${expectedCheckDigit}.`,
    remedy: valid
      ? "Proceed to Bill of Lading mass-balance cross-check."
      : `Correct OCR digit ${actualCheckDigit} -> ${expectedCheckDigit} or request amended Bill of Lading from freight forwarder.`,
  };
}

export interface DifferentialStressInput {
  bookName: string;
  unfixedContainers: number;     // 20-ft containers (~16,500 kg / 36,376 lbs each)
  containerNetGrams?: number;    // default 16,500,000 g (275 x 60kg bags)
  iceCentsPerLb: number;         // current ICE Arabica C futures benchmark (cents/lb)
  originDifferentialCents: number; // e.g. +24 cents/lb
  shockCentsPerLb: number;       // simulated adverse or favorable shock, e.g. -20 or +30
  hedgeCoveragePct: number;      // 0 - 100% currently hedged via futures/forwards
  logisticsAndFinanceUsdPerLb?: string; // decimal string e.g. "0.3800"
  farmerFloorUsdPerLb?: string;  // decimal string e.g. "3.0000"
}

export interface DifferentialStressResult {
  bookName: string;
  totalNetGrams: number;
  totalLbs: number;
  unhedgedLbs: number;
  baselineLandedUsdPerLb: string;
  shockedLandedUsdPerLb: string;
  unhedgedPnlUsd: string;
  estimatedMarginCallUsd: string;
  floorHeadroomUsdPerLb: string;
  recommendedInstrument: "FIXED_FORWARD" | "ICE_FUTURES_HEDGE" | "CALL_OPTION_COLLAR";
  riskStatus: "CONTAINED" | "WATCH" | "ACTION_REQUIRED";
  reason: string;
  remedy: string;
  working: {
    formulaVersion: "margin-shield-var-v1.0";
    unfixedContainers: number;
    containerNetGrams: number;
    iceCentsPerLb: number;
    originDifferentialCents: number;
    shockCentsPerLb: number;
    hedgeCoveragePct: number;
  };
}

const GRAMS_PER_LB = 453.59237;

export function simulateDifferentialExposure(input: DifferentialStressInput): DifferentialStressResult {
  const containerNetGrams = input.containerNetGrams ?? 16_500_000;
  const totalNetGrams = Math.round(input.unfixedContainers * containerNetGrams);
  const totalLbs = Number((totalNetGrams / GRAMS_PER_LB).toFixed(2));
  const clampedHedge = Math.max(0, Math.min(100, input.hedgeCoveragePct));
  const unhedgedLbs = Number((totalLbs * (1 - clampedHedge / 100)).toFixed(2));

  const logScaled = parseMoneyToScaled(input.logisticsAndFinanceUsdPerLb ?? "0.3800");
  const floorScaled = parseMoneyToScaled(input.farmerFloorUsdPerLb ?? "3.0000");

  const baseFobScaled = BigInt(Math.round((input.iceCentsPerLb + input.originDifferentialCents) * 100));
  const shockedFobScaled = BigInt(
    Math.round((input.iceCentsPerLb + input.originDifferentialCents + input.shockCentsPerLb) * 100)
  );

  const baseLandedScaled = baseFobScaled + logScaled;
  const shockedLandedScaled = shockedFobScaled + logScaled;
  const pnlScaled = BigInt(Math.round((input.shockCentsPerLb / 100) * unhedgedLbs * 10000));
  const absPnlScaled = pnlScaled < 0n ? -pnlScaled : pnlScaled;
  // Margin call liquidity reserve when market moves against open futures/hedged leg or adverse inventory mark-to-market
  const marginCallScaled = input.shockCentsPerLb < 0 ? absPnlScaled / 2n : 0n;
  const headroomScaled = shockedLandedScaled - floorScaled;

  const recommendedInstrument: "FIXED_FORWARD" | "ICE_FUTURES_HEDGE" | "CALL_OPTION_COLLAR" =
    input.unfixedContainers <= 3
      ? "FIXED_FORWARD"
      : Math.abs(input.shockCentsPerLb) >= 30
      ? "CALL_OPTION_COLLAR"
      : "ICE_FUTURES_HEDGE";

  const absPnlUsd = Number(absPnlScaled) / 10000;
  const riskStatus: "CONTAINED" | "WATCH" | "ACTION_REQUIRED" =
    input.shockCentsPerLb < 0 && absPnlUsd >= 25_000
      ? "ACTION_REQUIRED"
      : input.shockCentsPerLb < 0 && absPnlUsd >= 10_000
      ? "WATCH"
      : "CONTAINED";

  const unhedgedPnlUsd = formatScaledToMoney(pnlScaled);
  const estimatedMarginCallUsd = formatScaledToMoney(marginCallScaled);

  const reason =
    riskStatus === "ACTION_REQUIRED"
      ? `A ${input.shockCentsPerLb}c/lb ICE C shock creates $${unhedgedPnlUsd} P&L exposure across ${input.unfixedContainers} unfixed containers (${clampedHedge}% hedged) with ~$${estimatedMarginCallUsd} margin liquidity impact.`
      : `Current book (${input.unfixedContainers} containers, ${clampedHedge}% hedged) stays within liquidity guardrails under a ${input.shockCentsPerLb}c/lb C-market move.`;

  const remedy =
    recommendedInstrument === "FIXED_FORWARD"
      ? "Lock fixed-price forward contracts directly with verified exporter to avoid brokerage margin calls."
      : recommendedInstrument === "CALL_OPTION_COLLAR"
      ? "Layer ICE Arabica call/put collar options to cap margin-call liquidity drawdowns while protecting the $3.00/lb farmer floor."
      : "Fix differential basis on 50–75% of open lots via ICE Coffee C futures aligned to roaster forward commitments.";

  return {
    bookName: input.bookName,
    totalNetGrams,
    totalLbs,
    unhedgedLbs,
    baselineLandedUsdPerLb: formatScaledToMoney(baseLandedScaled),
    shockedLandedUsdPerLb: formatScaledToMoney(shockedLandedScaled),
    unhedgedPnlUsd,
    estimatedMarginCallUsd,
    floorHeadroomUsdPerLb: formatScaledToMoney(headroomScaled),
    recommendedInstrument,
    riskStatus,
    reason,
    remedy,
    working: {
      formulaVersion: "margin-shield-var-v1.0",
      unfixedContainers: input.unfixedContainers,
      containerNetGrams,
      iceCentsPerLb: input.iceCentsPerLb,
      originDifferentialCents: input.originDifferentialCents,
      shockCentsPerLb: input.shockCentsPerLb,
      hedgeCoveragePct: clampedHedge,
    },
  };
}
