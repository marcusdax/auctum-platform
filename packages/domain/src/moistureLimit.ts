/**
 * One moisture rule for every desk.
 *  - Coffee above 12.5% is held.
 *  - A contract can set another hold point for its lot, but only between 11% and 13%.
 *  - From 13% the lot is quarantined, whatever the contract says.
 */
export const MOISTURE_HOLD_ABOVE_PCT = 12.5;
export const MOISTURE_QUARANTINE_FROM_PCT = 13.0;
export const AGREED_MOISTURE_RANGE_PCT = { lowest: 11, highest: 13 } as const;

/** The hold point for a lot. Throws when a contract limit is outside the allowed range. */
export function moistureHoldPoint(agreedPct?: number): number {
  if (agreedPct === undefined) return MOISTURE_HOLD_ABOVE_PCT;
  const { lowest, highest } = AGREED_MOISTURE_RANGE_PCT;
  if (!Number.isFinite(agreedPct) || agreedPct < lowest || agreedPct > highest)
    throw new Error(`MOISTURE_LIMIT_OUT_OF_RANGE: a contract can set the moisture limit from ${lowest}% to ${highest}%.`);
  return agreedPct;
}

/** True when a measured moisture must hold the lot. */
export const isMoistureHeld = (pct: number, agreedPct?: number): boolean => pct > moistureHoldPoint(agreedPct) || pct >= MOISTURE_QUARANTINE_FROM_PCT;
