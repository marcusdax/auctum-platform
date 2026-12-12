/**
 * The label a member sees for themselves. The persona is fixed at sign-up, but a consumer account reads as
 * CUPPER PRO (cupper_pro plan), PARTNER (a partners row) or MEMBER, never the internal word "consumer".
 */
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import type { PersonaTier } from "@/lib/fallback-data";

export type Identity = "FARMER" | "ROASTER" | "SHOP" | "PATRON" | "CUPPER PRO" | "PARTNER" | "MEMBER";

export function identityFor(persona: PersonaTier | null, plans: readonly string[], isPartner: boolean): Identity {
  switch (persona) {
    case "farmer": return "FARMER";
    case "roaster": return "ROASTER";
    case "shop": return "SHOP";
    case "patron": return "PATRON";
    default:
      if (plans.includes("cupper_pro")) return "CUPPER PRO";
      if (isPartner) return "PARTNER";
      return "MEMBER";
  }
}

/** true for the personas whose tools are business tools (they see Expand, business fields, POS) */
export const isBusinessPersona = (p: PersonaTier | null) => p === "farmer" || p === "roaster" || p === "shop";

export function useIsPartner(): boolean {
  const { user } = useAuth();
  const [partner, setPartner] = useState(false);
  useEffect(() => {
    if (!user) return;
    let live = true;
    void supabase.from("partners").select("user_id").eq("user_id", user.id).limit(1).then(({ data }) => {
      if (live) setPartner((data?.length ?? 0) > 0);
    });
    return () => { live = false; };
  }, [user]);
  return user ? partner : false;
}

export function useIdentity(): Identity | null {
  const { user, entitlements } = useAuth();
  const partner = useIsPartner();
  if (!user) return null;
  return identityFor(entitlements.persona, entitlements.plans, partner);
}
