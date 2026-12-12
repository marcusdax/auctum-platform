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

import type { PassThresholdRef } from './policy.ts';
import type { AssessmentKind } from './grading.ts';

/** Deterministic education UUIDs: ed<prefix>0000-0000-4000-8000-<12 hex>. */
export function eduUuid(prefix: number, n: number): string {
  return `ed${prefix.toString(16)}00000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
}

export interface LessonSeed {
  id: string;
  title: string;
  bodyMd: string;
  estMinutes: number;
  sourceRef: string;
}

export interface AssessmentItemSeed {
  id: string;
  prompt: string;
  itemType: 'single_choice' | 'numeric';
  key: Record<string, unknown>;
  /** decimal(5,2) string; numeric items only. */
  tolerance: string | null;
}

export interface AssessmentSeed {
  id: string;
  kind: AssessmentKind;
  title: string;
  policyRef: PassThresholdRef | null;
  items: AssessmentItemSeed[];
}

export interface ModuleSeed {
  id: string;
  title: string;
  sourceRef: string;
  lessons: LessonSeed[];
  assessment: AssessmentSeed | null;
}

export interface CourseSeed {
  id: string;
  slug: string;
  track: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';
  track: 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
  title: string;
  audience: string;
  credentialType: string | null;
  isGating: boolean;
  optional: boolean;
  modules: ModuleSeed[];
}

// Split note: this module holds the shared seed machinery formerly kept in
// curriculum.ts (ids, interfaces, builder helpers). It is imported only by the
// curriculum.track-*.ts modules — never by the browser.
// Deterministic id sequences (course 1–6; module/lesson/assessment/item counters).
let moduleSeq = 0;
let lessonSeq = 0;
let assessmentSeq = 0;
let itemSeq = 0;

export function lesson(title: string, estMinutes: number, sourceRef: string, bodyMd: string): LessonSeed {
  lessonSeq += 1;
  return { id: eduUuid(2, lessonSeq), title, bodyMd: bodyMd.trim(), estMinutes, sourceRef };
}

export function choice(
  prompt: string,
  options: Array<[string, string]>,
  correct: string,
): AssessmentItemSeed {
  itemSeq += 1;
  return {
    id: eduUuid(4, itemSeq),
    prompt,
    itemType: 'single_choice',
    key: { options: options.map(([id, text]) => ({ id, text })), correct },
    tolerance: null,
  };
}

export function numeric(prompt: string, expected: string, tolerance: string): AssessmentItemSeed {
  itemSeq += 1;
  return { id: eduUuid(4, itemSeq), prompt, itemType: 'numeric', key: { expected }, tolerance };
}

export function assessment(
  kind: AssessmentKind,
  title: string,
  policyRef: PassThresholdRef | null,
  items: AssessmentItemSeed[],
): AssessmentSeed {
  assessmentSeq += 1;
  return { id: eduUuid(3, assessmentSeq), kind, title, policyRef, items };
}

export function module(
  title: string,
  sourceRef: string,
  lessons: LessonSeed[],
  assess: AssessmentSeed | null = null,
): ModuleSeed {
  moduleSeq += 1;
  return { id: eduUuid(1, moduleSeq), title, sourceRef, lessons, assessment: assess };
}

