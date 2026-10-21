import { useSearchParams } from "react-router-dom";
import type { PersonaTier } from "@/lib/fallback-data";

export const TIER_COLORS: Record<PersonaTier, string> = {
  farmer: "var(--c-farmer)",
  roaster: "var(--c-roaster)",
  shop: "var(--c-shop)",
  consumer: "var(--c-consumer)",
};

export const TIER_LABELS: Record<PersonaTier, string> = {
  farmer: "FARMER",
  roaster: "ROASTER",
  shop: "SHOP",
  consumer: "CONSUMER",
};

export const TIER_ORDER: PersonaTier[] = ["farmer", "roaster", "shop", "consumer"];

/**
 * Persona state for app pages, resolved from `?tier=` (app.md §S0/S1).
 * The search param is the shared source of truth across /app routes, so the
 * demo switcher swaps every variant instantly without a reload.
 */
export function usePersona(): [PersonaTier, (t: PersonaTier) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get("tier");
  const tier: PersonaTier =
    raw === "roaster" || raw === "shop" || raw === "consumer" ? raw : "farmer";
  const setTier = (t: PersonaTier) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("tier", t);
        return next;
      },
      { replace: true }
    );
  return [tier, setTier];
}

