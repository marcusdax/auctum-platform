/**
 * Content audit (curriculum spec v1 §4.4): lesson content must cite
 * thresholds through `{{policy.<key>}}` tokens, never as typed numbers.
 * Used by scripts/education.test.ts and by the migration generator, which
 * refuses to emit a migration while any finding stands.
 */

import { policyTokensIn, policyValues } from './policy.ts';

const NUMBER_WORDS =
  'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred';
const UNITS = String.raw`(?:%|per\s?cent|percent|hours?|h\b|days?|business days|pts?\b|points?|lb\b|kg\b|°C)`;

const PATTERNS: Array<[string, RegExp]> = [
  ['number with unit', new RegExp(String.raw`(?<![\w.{])\d+(?:[.,]\d+)?(?:\s?[–-]\s?\d+(?:[.,]\d+)?)?[\s-]?${UNITS}`, 'gi')],
  ['number word with unit', new RegExp(String.raw`\b(?:${NUMBER_WORDS})(?:[\s-](?:${NUMBER_WORDS}))?[\s-]${UNITS}`, 'gi')],
  ['instrument reading', /\bAgtron\s\d+/gi],
  ['money amount', /\$\s?\d/g],
  ['threshold phrase', new RegExp(String.raw`\b(?:\d+|${NUMBER_WORDS})\s(?:of|out of)\s(?:\d+|${NUMBER_WORDS})\b`, 'gi')],
];

export interface AuditFinding {
  where: string;
  rule: string;
  match: string;
}

/**
 * Rules that apply to assessment prompts. Prompts may carry the inputs of a
 * worked problem (a reading of 1.2 pts, a price of $3.18/lb), so digit and
 * money rules are not applied there; spelled-out thresholds and "16 of 20"
 * pass bars still are.
 */
export const PROMPT_RULES = ['unknown policy token', 'number word with unit', 'instrument reading', 'threshold phrase'];

/** Findings for one piece of learner-facing text (tokens are removed first). */
export function auditText(where: string, text: string, rules?: string[]): AuditFinding[] {
  const out: AuditFinding[] = [];
  const values = policyValues();
  for (const key of policyTokensIn(text)) {
    if (!(key in values)) out.push({ where, rule: 'unknown policy token', match: key });
  }
  const stripped = text.replace(/\{\{policy\.[A-Za-z0-9_.]+\}\}/g, '·');
  for (const [rule, re] of PATTERNS) {
    if (rules && !rules.includes(rule)) continue;
    for (const m of stripped.matchAll(re)) out.push({ where, rule, match: m[0] });
  }
  return rules ? out.filter((f) => rules.includes(f.rule)) : out;
}
