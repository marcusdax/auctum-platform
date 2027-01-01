/**
 * Release SLI Attribution (feature A2).
 *
 * The 48-hour promise becomes a real SLO when a missed release is attributed to the
 * party that held the ball. A release with gate blocks is HELD (blocked, not loaded);
 * a release without blocks is judged by its clock and attributed to the slowest stage's
 * owner. This rolls releases up by owner so the warehouse, importer, buyer and quality
 * teams each see their own error budget.
 *
 * Deterministic; feeds the warehouse_release_events table and the pilot scorecard.
 */

import { measureReleaseClock, type DeskBlock, type ReleaseStage } from "./warehouseDesk.ts";

export const RELEASE_SLI_FORMULA_VERSION = "release-sli-2027.1" as const;

export type ReleaseOwner = "warehouse" | "importer" | "buyer" | "quality";

const STAGE_OWNER: Record<ReleaseStage, ReleaseOwner> = {
  requested: "importer",
  signed: "importer",
  picked: "warehouse",
  staged: "warehouse",
  loaded: "warehouse",
};

export interface ReleaseEvent {
  releaseId: string;
  times: Partial<Record<ReleaseStage, string>>;
  /** The gate verdict's blocks, in order; the first one names who holds the ball. */
  blocks: DeskBlock[];
}

export interface OwnerSlice {
  total: number;
  onTime: number;
  atRisk: number;
  late: number;
  held: number;
}

export interface ReleaseSli {
  total: number;
  onTime: number;
  atRisk: number;
  late: number;
  held: number;
  /** Percent of releasable (non-held) releases loaded inside the target window. */
  attainmentPct: number;
  byOwner: Record<ReleaseOwner, OwnerSlice>;
  formulaVersion: typeof RELEASE_SLI_FORMULA_VERSION;
}

const emptyOwner = (): OwnerSlice => ({ total: 0, onTime: 0, atRisk: 0, late: 0, held: 0 });

export function evaluateReleaseSli(events: ReleaseEvent[], now: string, targetHours = 48): ReleaseSli {
  const byOwner: Record<ReleaseOwner, OwnerSlice> = { warehouse: emptyOwner(), importer: emptyOwner(), buyer: emptyOwner(), quality: emptyOwner() };
  let onTime = 0, atRisk = 0, late = 0, held = 0;

  for (const e of events) {
    const heldRelease = e.blocks.length > 0;
    const owner: ReleaseOwner = heldRelease
      ? e.blocks[0].owner
      : measureReleaseClock(e.times, now, targetHours).slowestStage
        ? STAGE_OWNER[measureReleaseClock(e.times, now, targetHours).slowestStage!]
        : "warehouse";
    byOwner[owner].total += 1;

    if (heldRelease) {
      held += 1;
      byOwner[owner].held += 1;
      continue;
    }
    const clock = measureReleaseClock(e.times, now, targetHours);
    if (clock.status === "ON_TIME") {
      onTime += 1;
      byOwner[owner].onTime += 1;
    } else if (clock.status === "AT_RISK") {
      atRisk += 1;
      byOwner[owner].atRisk += 1;
    } else {
      late += 1;
      byOwner[owner].late += 1;
    }
  }

  const releasable = onTime + atRisk + late;
  return {
    total: events.length,
    onTime,
    atRisk,
    late,
    held,
    attainmentPct: releasable === 0 ? 0 : Math.round((onTime / releasable) * 1000) / 10,
    byOwner,
    formulaVersion: RELEASE_SLI_FORMULA_VERSION,
  };
}
