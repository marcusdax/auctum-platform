/**
 * House Rule #1: Money is numeric(14,4) in SQL and decimal string in JSON ("3.0000").
 * Never use floating-point math for money arithmetic. Weights are integer grams (bigint/safe int).
 */

const SCALE = 10000n; // 4 decimal places (0.0001 USD precision)
const GRAMS_PER_LB_NUM = 45359237n; // 1 lb = 453.59237 grams exactly
const GRAMS_PER_LB_DEN = 100000n;

export type DecimalString = string;

export function parseMoneyToScaled(value: string | number): bigint {
  const str = String(value).trim();
  const match = /^(-)?(\d+)(?:\.(\d+))?$/.exec(str);
  if (!match) {
    throw new Error(`Invalid decimal money string: "${value}"`);
  }
  const sign = match[1] ? -1n : 1n;
  const whole = BigInt(match[2]);
  const fracRaw = (match[3] || "").slice(0, 4).padEnd(4, "0");
  const frac = BigInt(fracRaw);
  return sign * (whole * SCALE + frac);
}

export function formatScaledToMoney(scaled: bigint): DecimalString {
  const negative = scaled < 0n;
  const abs = negative ? -scaled : scaled;
  const whole = abs / SCALE;
  const frac = (abs % SCALE).toString().padStart(4, "0");
  return `${negative ? "-" : ""}${whole}.${frac}`;
}

export function addMoney(a: string, b: string): DecimalString {
  return formatScaledToMoney(parseMoneyToScaled(a) + parseMoneyToScaled(b));
}

export function subMoney(a: string, b: string): DecimalString {
  return formatScaledToMoney(parseMoneyToScaled(a) - parseMoneyToScaled(b));
}

export function mulMoneyPct(amount: string, pctDecimal: string): DecimalString {
  const a = parseMoneyToScaled(amount);
  const p = parseMoneyToScaled(pctDecimal);
  // (a * p) / (100 * SCALE) rounded half-up
  const denom = 100n * SCALE;
  const prod = a * p;
  const rounded = prod >= 0n ? (prod + denom / 2n) / denom : (prod - denom / 2n) / denom;
  return formatScaledToMoney(rounded);
}

export function compareMoney(a: string, b: string): -1 | 0 | 1 {
  const sa = parseMoneyToScaled(a);
  const sb = parseMoneyToScaled(b);
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

export function kgToIntegerGrams(kg: number): number {
  if (!Number.isFinite(kg) || kg < 0) {
    throw new Error(`Weight kg must be a non-negative finite number; received ${kg}`);
  }
  return Math.round(kg * 1000);
}

export function gramsToKgString(grams: number): string {
  const intGrams = Math.trunc(grams);
  const wholeKg = Math.floor(intGrams / 1000);
  const remGrams = Math.abs(intGrams % 1000)
    .toString()
    .padStart(3, "0");
  return `${wholeKg}.${remGrams}`;
}

export function computePayoutFromGramsAndRate(netGrams: number, ratePerLbUsd: string): {
  netGrams: number;
  weightLbApprox: string;
  totalUsd: DecimalString;
  formulaVersion: "money-v1.0";
} {
  const g = BigInt(Math.trunc(netGrams));
  const rateScaled = parseMoneyToScaled(ratePerLbUsd);
  // lb = netGrams * 100000 / 45359237
  // usd_scaled = g * 100000 * rateScaled / 45359237
  const num = g * GRAMS_PER_LB_DEN * rateScaled;
  const usdScaled = (num + GRAMS_PER_LB_NUM / 2n) / GRAMS_PER_LB_NUM;
  const lbScaled = (g * GRAMS_PER_LB_DEN * SCALE + GRAMS_PER_LB_NUM / 2n) / GRAMS_PER_LB_NUM;

  return {
    netGrams: Math.trunc(netGrams),
    weightLbApprox: formatScaledToMoney(lbScaled),
    totalUsd: formatScaledToMoney(usdScaled),
    formulaVersion: "money-v1.0",
  };
}

/**
 * Price per lb implied by a USD total over integer grams, rounded half-up to 4 dp.
 * Exact integer math: rate = total * 45359237 / (grams * 100000).
 */
export function ratePerLbFromTotal(totalUsd: string, netGrams: number): DecimalString {
  const g = BigInt(Math.trunc(netGrams));
  if (g <= 0n) {
    throw new Error(`netGrams must be a positive integer; received ${netGrams}`);
  }
  const num = parseMoneyToScaled(totalUsd) * GRAMS_PER_LB_NUM;
  const den = g * GRAMS_PER_LB_DEN;
  const rounded = num >= 0n ? (num + den / 2n) / den : (num - den / 2n) / den;
  return formatScaledToMoney(rounded);
}
