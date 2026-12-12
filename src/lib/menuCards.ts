/**
 * Flavor Foundry Menu (Edition II) — recipe cards shown under Market → Community Compositions.
 * Data lives in menuCards.generated.ts (scripts/gen-menu-cards.py reads the menu .docx). Nothing here is
 * invented: a field the document does not give is null and the card leaves it blank.
 */
export interface MenuArchetype {
  /** Outcome-spine archetype code, e.g. "A-0602" */
  code: string;
  name: string;
  subtitle: string;
  /** Sensory family code, e.g. "S-06" */
  familyCode: string;
  family: string;
  targetCup: string | null;
  primaryRoute: string | null;
  alternateRoute: string | null;
  varietals: string | null;
  /** numeric SCA score band when the menu gives one */
  band: [number, number] | null;
  /** band exactly as written (A-0904 is a relative band) */
  bandText: string | null;
  confidence: string | null;
  /** 1–5 (●●●○○ = 3) */
  difficulty: number | null;
  whatKillsIt: string | null;
}

export interface FieldRecipe {
  number: number;
  title: string;
  ingredients: string[];
  equipment: string[];
  steps: string[];
  criticalNote: string | null;
  targets: { label: string; header: string[]; rows: string[][] } | null;
  table?: null;
}

/** Process codes referenced in a route string ("HON-05 + YST-06 → DRY-02" → ["HON-05","YST-06","DRY-02"]). */
export function routeCodes(route: string | null): string[] {
  return route ? [...route.matchAll(/\b[A-Z]{3}-\d{2}\b/g)].map((m) => m[0]) : [];
}

export function familiesOf(list: MenuArchetype[]): { code: string; name: string }[] {
  const seen = new Map<string, string>();
  for (const a of list) if (!seen.has(a.familyCode)) seen.set(a.familyCode, a.family);
  return [...seen].map(([code, name]) => ({ code, name }));
}
