import { useSearchParams } from "react-router-dom";
import type { PersonaTier } from "@/lib/fallback-data";
import { useAuth } from "@/lib/auth";
import { canSwitchPersona, isViewingAs, parseTier, resolvePersona } from "@/lib/persona";

export const TIER_COLORS: Record<PersonaTier, string> = {
  farmer: "var(--c-farmer)",
  roaster: "var(--c-roaster)",
  shop: "var(--c-shop)",
  consumer: "var(--c-consumer)",
  patron: "var(--c-patron)",
};

export const TIER_LABELS: Record<PersonaTier, string> = {
  farmer: "FARMER",
  roaster: "ROASTER",
  shop: "SHOP",
  consumer: "CONSUMER",
  patron: "PATRON",
};

export const TIER_ORDER: PersonaTier[] = ["farmer", "roaster", "shop", "consumer", "patron"];

/**
 * The one persona hook for every /app page (replaces the two ?tier= copies that
 * disagreed — farmer vs roaster defaults). Rules live in src/lib/persona.ts:
 * members get their account persona; only platform admins can "View as" another
 * persona (via ?tier=); signed-out visitors may preview with ?tier=.
 * The setter is a no-op for everyone who may not switch.
 */
export function usePersona(): [PersonaTier, (t: PersonaTier) => void] {
  const [params, setParams] = useSearchParams();
  const { user, isAdmin, entitlements } = useAuth();
  const input = { signedIn: !!user, isAdmin, accountPersona: entitlements.persona, urlTier: params.get("tier") };
  const tier = resolvePersona(input) as PersonaTier;
  const setTier = (t: PersonaTier) => {
    if (!canSwitchPersona(input)) return;
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (t === parseTier(entitlements.persona)) next.delete("tier");
        else next.set("tier", t);
        return next;
      },
      { replace: true }
    );
  };
  return [tier, setTier];
}

/** Whether the current viewer gets the admin "View as" switcher. */
export function usePersonaSwitch(): { canSwitch: boolean; viewingAs: boolean; own: PersonaTier | null } {
  const [params] = useSearchParams();
  const { user, isAdmin, entitlements } = useAuth();
  const input = { signedIn: !!user, isAdmin, accountPersona: entitlements.persona, urlTier: params.get("tier") };
  return { canSwitch: canSwitchPersona(input), viewingAs: isViewingAs(input), own: parseTier(entitlements.persona) as PersonaTier | null };
}
