/**
 * Demurrage-Coupled Release Clock (feature A1).
 *
 * A late release is not only a missed 48-hour SLA — it is a per-diem demurrage
 * exposure. This couples the release clock (warehouseDesk.ts) with the container's
 * free-time position (demurrageGuard.ts) so the floor sees one number: a release
 * that is both late and inside billable free-time.
 *
 * Deterministic; models advise, rules decide.
 */

import { measureReleaseClock, type ReleaseStage, type ReleaseClockResult } from "./warehouseDesk.ts";
import { evaluateDemurrageAndDetention, type DemurrageInput, type DemurrageResult } from "./demurrageGuard.ts";

export const COUPLED_CLOCK_FORMULA_VERSION = "coupled-release-clock-2027.1" as const;

export interface CoupledReleaseClock {
  release: ReleaseClockResult;
  demurrage: DemurrageResult;
  coupling: {
    code: "DEMURRAGE_COUPLED" | "NO_COUPLING";
    reason: string;
    remedy: string;
  };
  formulaVersion: typeof COUPLED_CLOCK_FORMULA_VERSION;
}

export function coupleReleaseToDemurrage(
  times: Partial<Record<ReleaseStage, string>>,
  now: string,
  demurrage: DemurrageInput,
  targetHours = 48,
): CoupledReleaseClock {
  const release = measureReleaseClock(times, now, targetHours);
  const d = evaluateDemurrageAndDetention(demurrage);
  const coupled = d.riskTier !== "ON_TRACK" && release.status !== "ON_TIME";
  return {
    release,
    demurrage: d,
    coupling: coupled
      ? {
          code: "DEMURRAGE_COUPLED",
          reason: `Release is ${release.status.toLowerCase()} (${Math.max(0, release.minutesLeft)} min left of ${targetHours}h) and container ${d.iso6346} is ${d.riskTier} with $${d.totalAccruedUsd} accrued (7d exposure $${d.projected7dUsd}).`,
          remedy: "Prioritize the release ahead of other dock work before the demurrage per-diem escalates.",
        }
      : {
          code: "NO_COUPLING",
          reason: "Release SLA and demurrage free-time are both currently healthy.",
          remedy: "Continue normal dock sequencing.",
        },
    formulaVersion: COUPLED_CLOCK_FORMULA_VERSION,
  };
}
