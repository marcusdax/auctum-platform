/** Validation for the "create your first recipe" flow (pure, so it is unit-tested). */
export const RECIPE_NAME_MAX = 80;
export const DEFAULT_RECIPE_NAME = "My first roast";

export type RecipeNameCheck = { ok: true; name: string } | { ok: false; error: string };

/** Trim, collapse inner whitespace, and refuse empty, over-long or duplicate (case-insensitive) names. */
export function checkRecipeName(raw: string, existing: readonly string[]): RecipeNameCheck {
  const name = raw.replace(/\s+/g, " ").trim();
  if (!name) return { ok: false, error: "Give the recipe a name." };
  if (name.length > RECIPE_NAME_MAX) return { ok: false, error: `Keep the name under ${RECIPE_NAME_MAX} characters.` };
  if (existing.some((e) => e.trim().toLowerCase() === name.toLowerCase())) return { ok: false, error: "You already have a recipe with that name." };
  return { ok: true, name };
}
