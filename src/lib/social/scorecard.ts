/**
 * The SCA scorecard's pure math and shape — split from CuppingScorecardForm.tsx (a component file)
 * so both it and any other consumer can import the logic without tripping Fast Refresh's one-component-
 * per-file rule. The ten grading variables: fragrance/aroma, flavor, aftertaste, acidity, body, balance,
 * overall (6.00–10.00 in quarters); uniformity, clean cup, sweetness (0–10 in steps of 2); defects
 * subtracted — matching cupping_submit's server-side validation exactly.
 */
export const QUALITY = ["fragrance", "flavor", "aftertaste", "acidity", "body", "balance", "overall"] as const;
export const CUPS = ["uniformity", "clean_cup", "sweetness"] as const;
export const ATTR_LABEL: Record<string, string> = {
  fragrance: "FRAGRANCE / AROMA", flavor: "FLAVOR", aftertaste: "AFTERTASTE", acidity: "ACIDITY", body: "BODY", balance: "BALANCE", overall: "OVERALL",
  uniformity: "UNIFORMITY", clean_cup: "CLEAN CUP", sweetness: "SWEETNESS",
};

export type ScoreState = Record<string, number>;
/** A fresh form, or one pre-filled from a previously saved score (e.g. editing before a table closes). */
export const defaultScores = (prev: Record<string, unknown> = {}): ScoreState =>
  Object.fromEntries([...QUALITY.map((k) => [k, Number(prev[k] ?? 7.5)]), ...CUPS.map((k) => [k, Number(prev[k] ?? 10)]), ["defects", Number(prev.defects ?? 0)]]);
export const totalOf = (s: ScoreState) => QUALITY.reduce((a, k) => a + (s[k] ?? 0), 0) + CUPS.reduce((a, k) => a + (s[k] ?? 0), 0) - (s.defects ?? 0);
