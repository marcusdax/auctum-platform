/**
 * Cycle-Count Drift Ledger.
 *
 * Reconciles the system record against a physical count with a per-client variance
 * tolerance, so shrink and loss are attributable instead of silently adjusted.
 * Complements the COUNT_MISMATCH block in warehouseDesk.ts: a count that drifts is
 * a new append-only correction (supersedes), never an edit.
 *
 * House rules: integer bags, code + reason + remedy on every block, stored formulaVersion.
 */

export const CYCLE_COUNT_FORMULA_VERSION = "cycle-count-2027.1" as const;

export interface CycleCountBlock {
  code: string;
  reason: string;
  remedy: string;
}

export interface CycleCountInput {
  lotId: string;
  recordBags: number;
  floorBags: number;
  /** Per-client variance tolerance in percent, e.g. 0.5 means ±0.5% of the record. */
  tolerancePct: number;
  /** How many corrections this lot already has. Drift after a correction escalates. */
  priorCorrections: number;
}

export interface CycleCountResult {
  lotId: string;
  recordBags: number;
  floorBags: number;
  varianceBags: number; // signed: floor minus record
  variancePct: number;
  verdict: "IN_TOLERANCE" | "NEEDS_RECOUNT" | "NEEDS_INVESTIGATION";
  blocks: CycleCountBlock[];
  formulaVersion: typeof CYCLE_COUNT_FORMULA_VERSION;
}

export function evaluateCycleCount(i: CycleCountInput): CycleCountResult {
  const record = (() => {
    if (!Number.isSafeInteger(i.recordBags) || i.recordBags < 1) throw new Error(`recordBags must be a whole number of at least 1; received ${i.recordBags}`);
    return i.recordBags;
  })();
  if (!Number.isSafeInteger(i.floorBags) || i.floorBags < 0) throw new Error(`floorBags must be a whole number of at least 0; received ${i.floorBags}`);
  if (!Number.isFinite(i.tolerancePct) || i.tolerancePct < 0) throw new Error(`tolerancePct must be a non-negative number; received ${i.tolerancePct}`);
  const prior = Number.isSafeInteger(i.priorCorrections) && i.priorCorrections >= 0 ? i.priorCorrections : 0;

  const variance = i.floorBags - record;
  const variancePct = Math.round((Math.abs(variance) / record) * 1000) / 10;
  const blocks: CycleCountBlock[] = [];

  let verdict: CycleCountResult["verdict"] = "IN_TOLERANCE";
  if (variance === 0) {
    // exact match, nothing to do
  } else if (variancePct <= i.tolerancePct) {
    // within tolerance: allowed, but the variance is still recorded (never silently dropped)
    blocks.push({
      code: "WITHIN_TOLERANCE",
      reason: `Floor ${i.floorBags} vs record ${record}: a ${variancePct}% variance, inside the ${i.tolerancePct}% tolerance.`,
      remedy: "Record the variance and keep the lot releasable; it counts toward shrink tracking.",
    });
  } else if (prior === 0) {
    verdict = "NEEDS_RECOUNT";
    blocks.push({
      code: "COUNT_MISMATCH",
      reason: `Floor ${i.floorBags} vs record ${record}: a ${variancePct}% variance, outside the ${i.tolerancePct}% tolerance.`,
      remedy: "Recount the lot. If the count still differs, have two people sign a correction row (supersedes).",
    });
  } else {
    verdict = "NEEDS_INVESTIGATION";
    blocks.push({
      code: "DRIFT_AFTER_CORRECTION",
      reason: `This lot already has ${prior} correction${prior === 1 ? "" : "s"} and now shows a ${variancePct}% variance.`,
      remedy: "Open a root-cause investigation (shrink, mis-pick, mis-tag) before the next release.",
    });
  }

  return {
    lotId: i.lotId,
    recordBags: record,
    floorBags: i.floorBags,
    varianceBags: variance,
    variancePct,
    verdict,
    blocks,
    formulaVersion: CYCLE_COUNT_FORMULA_VERSION,
  };
}
