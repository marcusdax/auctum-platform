/**
 * Admin "View as" plan override. The persona switcher already lets a platform admin look at the app as a farmer, roaster, shop or
 * consumer; this adds the plan, so every screen can be seen exactly as that plan's account sees it (paywalls, locked cards, Foundry
 * gates). It is UI-only: the database still decides with the admin's own entitlements, which the banner says plainly.
 *
 * Pure (no React, no Supabase) apart from the tiny sessionStorage store, so scripts/viewAs.test.ts can run it under node.
 * The override is kept in sessionStorage (it survives navigation, not a new tab) and is ignored for anyone who is not an admin.
 */
import { FOUNDRY_FEATURES, PLANS, planByCode, type Plan, type PlanCode } from "./plans.ts";

export type ViewTier = "farmer" | "roaster" | "shop" | "consumer" | "patron";

const KEY = "auctum.viewAsPlan";
const listeners = new Set<() => void>();

export function getViewAsPlan(): PlanCode | null {
  try {
    const v = typeof window === "undefined" || typeof sessionStorage === "undefined" ? null : sessionStorage.getItem(KEY);
    return v && planByCode(v) ? (v as PlanCode) : null;
  } catch {
    return null;
  }
}

export function setViewAsPlan(code: PlanCode | null): void {
  try {
    if (typeof window === "undefined" || typeof sessionStorage === "undefined") return;
    if (code) sessionStorage.setItem(KEY, code);
    else sessionStorage.removeItem(KEY);
  } catch {
    /* storage unavailable: the override simply does not persist */
  }
  listeners.forEach((l) => l());
}

export function subscribeViewAs(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** The plans an admin can look through for one persona, cheapest first. */
export function viewAsPlans(tier: ViewTier): Plan[] {
  return PLANS.filter((p) => p.persona_tier === tier).sort((a, b) => a.rank - b.rank || a.amount_cents - b.amount_cents);
}

/** What the override changes: the plan list and the feature set. Null when the plan does not belong to the persona being viewed. */
export function viewAsEntitlements(code: string | null, tier: ViewTier | null): { plans: PlanCode[]; features: Set<string> } | null {
  const plan = code ? planByCode(code) : undefined;
  if (!plan || !tier || plan.persona_tier !== tier) return null;
  return { plans: [plan.code], features: new Set(plan.features) };
}

export interface AccessRow {
  tool: string;
  to: string;
  /** who the tool is for */
  who: "farmer" | "roaster" | "patron" | "any";
  /** what a plan needs, in words */
  needs: string;
}

/** The Flavor Foundry surfaces and the gate each one sits behind, for the coverage table in Admin > Platform settings. */
export const FOUNDRY_SURFACES: AccessRow[] = [
  { tool: "Lot requests (House, Semi)", to: "/app/market?tab=requests", who: "any", needs: "Any plan; farmers need to be Qualified to accept" },
  { tool: "Lab slots (Fermentation Lab)", to: "/app/biz?tier=farmer&tool=fermentation-lab", who: "farmer", needs: "Free for farmers" },
  { tool: "Credential ladder", to: "/app/market?tab=requests", who: "farmer", needs: "Free for farmers; earned from lots" },
  { tool: "Opportunity board", to: "/app/market?tab=opportunities", who: "any", needs: "Any plan" },
  { tool: "Verified relationships", to: "/app/market?tab=partners", who: "roaster", needs: FOUNDRY_FEATURES.verifiedRelationships },
  { tool: "De Novo lots", to: "/app/market?tab=requests", who: "roaster", needs: FOUNDRY_FEATURES.deNovo },
  { tool: "Patron commissions (fulfil)", to: "/app/market?tab=commissions", who: "roaster", needs: "Any roaster; a De Novo commission needs the De Novo plan feature, as any De Novo lot does" },
  { tool: "Patron commissions + dossier", to: "/app/market?tab=commissions", who: "patron", needs: "By application, approved by an admin; no plan" },
  { tool: "Recipe versioning + Artisan / Kaffelogic export", to: "/app/biz?tool=recipe-versioning", who: "roaster", needs: "tool:recipe-versioning (Roaster Pro and up)" },
];

/** Whether a plan (null = no plan) opens one surface for its persona, the same rule the screens apply with can(). */
export function surfaceOpen(row: AccessRow, plan: Plan | null, tier: ViewTier): boolean {
  if (row.who !== "any" && row.who !== tier) return false;
  if (row.who === "any" && tier === "patron") return false; // a Patron holds no plan and opens only the Patron surfaces
  const has = (f: string) => !!plan && plan.features.includes(f);
  switch (row.tool) {
    case "Verified relationships": return has(FOUNDRY_FEATURES.verifiedRelationships);
    case "De Novo lots": return has(FOUNDRY_FEATURES.deNovo);
    case "Recipe versioning + Artisan / Kaffelogic export": return has("tool:recipe-versioning");
    default: return true;
  }
}
