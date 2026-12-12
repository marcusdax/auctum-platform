/** Pure helpers for the add-menu-item form (scripts/onboarding.test.ts). */
export function menuItemProblem(i: { name: string; price: number }): string | null {
  if (i.name.trim().length < 2) return "Name the item.";
  if (!Number.isFinite(i.price) || i.price <= 0 || i.price > 10_000) return "Enter a price above 0.";
  return null;
}
export function skuFor(name: string, now = Date.now()): string {
  const base = name.toUpperCase().normalize("NFKD").replace(/[^A-Z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 16) || "ITEM";
  return `${base}-${now.toString(36).slice(-4).toUpperCase()}`;
}
