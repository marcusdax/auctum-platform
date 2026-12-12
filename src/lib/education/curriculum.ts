/**
 * Curriculum seed data (curriculum spec v1 §3) — the six tracks A–F with
 * their real modules, lessons and assessments, condensed from the governing
 * SOPs. Lesson bodies are concise markdown summaries of the spec content;
 * every lesson carries a `sourceRef` reverse index into its governing SOP
 * section (spec §6) and `contentVersion` 1.
 *
 * Thresholds are NEVER written into content (spec §4.4): assessments carry a
 * `policyRef` resolved at grade time from lib/education/policy.ts, and item
 * tolerances are copied from policy constants at seed time.
 *
 * IDs are deterministic (fixed UUIDs) so both the pg seed and the in-memory
 * fixtures are idempotent and refer to the same rows.
 */

import { buildTrackA } from './curriculum.track-a.ts';
import { buildTrackB } from './curriculum.track-b.ts';
import { buildTrackC } from './curriculum.track-c.ts';
import { buildTrackD } from './curriculum.track-d.ts';
import { buildTrackE, buildTrackECalibration } from './curriculum.track-e.ts';
import { buildTrackF } from './curriculum.track-f.ts';
import { buildTrackG } from './curriculum.track-g.ts';
import type { AssessmentSeed, CourseSeed } from './curriculum.shared.ts';

export { eduUuid } from './curriculum.shared.ts';
export type {
  AssessmentItemSeed,
  AssessmentSeed,
  CourseSeed,
  LessonSeed,
  ModuleSeed,
} from './curriculum.shared.ts';

// Deterministic construction order is unchanged (A, B, C, D, E, calibration, F),
// so every eduUuid is byte-identical to the pre-split curriculum.
const trackA = buildTrackA();
const trackB = buildTrackB();
const trackC = buildTrackC();
const trackD = buildTrackD();
const trackE = buildTrackE();
export const TRACK_E_CALIBRATION: AssessmentSeed = buildTrackECalibration();
const trackF = buildTrackF();
const trackG = buildTrackG();

export const CURRICULUM: CourseSeed[] = [trackA, trackB, trackC, trackD, trackE, trackF, trackG];

export const CURRICULUM: CourseSeed[] = [trackA, trackB, trackC, trackD, trackE, trackF];

/** Flattened views used by seeds, fixtures and routes. */
export interface FlatAssessment extends AssessmentSeed {
  moduleId: string;
  courseId: string;
}

export function flatAssessments(): FlatAssessment[] {
  const out: FlatAssessment[] = [];
  for (const course of CURRICULUM) {
    for (const mod of course.modules) {
      if (mod.assessment) out.push({ ...mod.assessment, moduleId: mod.id, courseId: course.id });
    }
  }
  // Track E recurring calibration (attaches to E7 alongside its check).
  const e7 = trackE.modules[6];
  out.push({ ...TRACK_E_CALIBRATION, moduleId: e7.id, courseId: trackE.id });
  return out;
}

/** Current (max) content version per course — seeds are all version 1. */
export function currentContentVersions(): Map<string, number> {
  const map = new Map<string, number>();
  for (const course of CURRICULUM) map.set(course.id, 1);
  return map;
}
