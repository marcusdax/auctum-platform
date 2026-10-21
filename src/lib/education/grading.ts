/**
 * Assessment grading (curriculum spec v1 §4) — pure, unit-testable domain
 * logic. Deterministic keys only: knowledge_check against
 * assessment_items.key_json, scenario against a rubric key with per-item
 * tolerance. practical/calibration kinds are human- or statistics-graded
 * and are rejected here by type (the app is a witness, not the examiner —
 * spec §4.3).
 *
 * Scores are decimal(5,2) percent strings; arithmetic happens in integer
 * hundredths via policy.ts helpers. Pass/fail compares at the exact
 * threshold: a score equal to the policy minimum passes.
 */

import {
  absDiffHundredths,
  formatHundredths,
  parseHundredths,
  percentScore,
} from './policy.ts';

export const ASSESSMENT_KINDS = ['knowledge_check', 'scenario', 'practical', 'calibration'] as const;
export type AssessmentKind = (typeof ASSESSMENT_KINDS)[number];

export function isAutoGradable(kind: AssessmentKind): boolean {
  return kind === 'knowledge_check' || kind === 'scenario';
}

export interface GradingItem {
  id: string;
  ordinal: number;
  prompt: string;
  itemType: 'single_choice' | 'numeric';
  /**
   * single_choice: { options: [{ id, text }...], correct: '<optionId>' }
   * numeric:        { expected: '<decimal(5,2)>' }  (+ row tolerance)
   */
  key: Record<string, unknown>;
  /** decimal(5,2) string; numeric items only. */
  tolerance: string | null;
}

/** Client response map: item id → option id (single_choice) or decimal string (numeric). */
export type Responses = Record<string, string>;

export interface ItemResult {
  itemId: string;
  correct: boolean;
  /** Present for numeric items: |observed − expected| as decimal(5,2). */
  delta?: string;
}

export interface GradeResult {
  /** decimal(5,2) percent, e.g. "83.33". */
  score: string;
  totalItems: number;
  correctItems: number;
  items: ItemResult[];
}

export function gradeItem(item: GradingItem, response: string | undefined): ItemResult {
  if (item.itemType === 'single_choice') {
    const correct = typeof item.key.correct === 'string' ? item.key.correct : undefined;
    return { itemId: item.id, correct: response !== undefined && response === correct };
  }
  // numeric
  const expected = typeof item.key.expected === 'string' ? item.key.expected : undefined;
  if (expected === undefined || response === undefined || response === '') {
    return { itemId: item.id, correct: false };
  }
  let deltaH: number;
  try {
    deltaH = absDiffHundredths(response, expected);
  } catch {
    return { itemId: item.id, correct: false };
  }
  const toleranceH = item.tolerance === null ? 0 : parseHundredths(item.tolerance);
  return {
    itemId: item.id,
    correct: deltaH <= toleranceH,
    delta: formatHundredths(deltaH),
  };
}

/** Grade a full attempt. Items are graded in ordinal order. */
export function gradeResponses(items: GradingItem[], responses: Responses): GradeResult {
  const ordered = [...items].sort((a, b) => a.ordinal - b.ordinal);
  const results = ordered.map((item) => gradeItem(item, responses[item.id]));
  const correctItems = results.filter((r) => r.correct).length;
  return {
    score: percentScore(correctItems, ordered.length),
    totalItems: ordered.length,
    correctItems,
    items: results,
  };
}

/**
 * Exact-threshold comparison: score passes when scoreHundredths >=
 * minScoreHundredths. Both are decimal(5,2) strings from the policy module.
 */
export function isPassingScore(score: string, minScore: string): boolean {
  return parseHundredths(score) >= parseHundredths(minScore);
}

/**
 * Strip grading keys from items before they leave the server — key_json is
 * never sent to the client for a graded attempt in progress (spec §7).
 */
export interface PublicItem {
  id: string;
  ordinal: number;
  prompt: string;
  itemType: 'single_choice' | 'numeric';
  options?: Array<{ id: string; text: string }>;
}

export function toPublicItem(item: GradingItem): PublicItem {
  const pub: PublicItem = {
    id: item.id,
    ordinal: item.ordinal,
    prompt: item.prompt,
    itemType: item.itemType,
  };
  if (item.itemType === 'single_choice' && Array.isArray(item.key.options)) {
    pub.options = (item.key.options as Array<{ id: unknown; text: unknown }>).map((o) => ({
      id: String(o.id),
      text: String(o.text),
    }));
  }
  return pub;
}
