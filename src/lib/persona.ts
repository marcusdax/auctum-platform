/**
 * Persona resolution — the one rule every /app page follows (Phase 1, decision 1).
 *
 *   signed in, member  → the account's persona (accounts/profiles.persona_tier). `?tier=` is ignored.
 *   signed in, admin   → `?tier=` acts as "View as"; without it, the admin's own persona.
 *   signed out         → `?tier=` picks the preview (signed-out previews are gated in a later phase),
 *                        default farmer.
 *   still loading      → the account persona if known, else the default; never a URL-chosen persona
 *                        for a member.
 *
 * Pure (no React, no Supabase) so scripts/persona.test.ts can exercise it directly.
 */
export type Tier = "farmer" | "roaster" | "shop" | "consumer" | "patron";

export const DEFAULT_TIER: Tier = "farmer";

export function parseTier(raw: string | null | undefined): Tier | null {
  return raw === "farmer" || raw === "roaster" || raw === "shop" || raw === "consumer" || raw === "patron" ? raw : null;
}

export interface PersonaInput {
  signedIn: boolean;
  isAdmin: boolean;
  /** persona_tier from my_entitlements / account metadata; null while loading or unknown */
  accountPersona: string | null | undefined;
  /** raw `?tier=` value */
  urlTier: string | null | undefined;
}

export function resolvePersona(i: PersonaInput): Tier {
  const own = parseTier(i.accountPersona);
  const url = parseTier(i.urlTier);
  if (!i.signedIn) return url ?? DEFAULT_TIER;
  if (i.isAdmin && url) return url;
  return own ?? DEFAULT_TIER;
}

/** Only platform admins get a persona switcher ("View as"). Nobody else — signed in or out. */
export function canSwitchPersona(i: Pick<PersonaInput, "signedIn" | "isAdmin">): boolean {
  return i.signedIn && i.isAdmin;
}

/** True when an admin is looking at a persona other than their own. */
export function isViewingAs(i: PersonaInput): boolean {
  if (!canSwitchPersona(i)) return false;
  const url = parseTier(i.urlTier);
  return url !== null && url !== parseTier(i.accountPersona);
}

/**
 * Demo-content filter used by client lists that merge rows from several sources.
 * The database already hides is_demo rows from non-admins (RLS, 20261204000000);
 * this is the belt-and-braces copy for anything assembled client-side.
 */
export function visibleToViewer<T extends { is_demo?: boolean | null }>(rows: T[], isAdmin: boolean): T[] {
  return isAdmin ? rows : rows.filter((r) => !r.is_demo);
}

/**
 * Owner of a business-tool write: the member's own profile when signed in (null if
 * they have none yet — the tool must refuse), the sample business when signed out
 * (local preview mirror only). Never a sample id for a signed-in member.
 */
export function businessIdFor(i: { signedIn: boolean; profileId: string | null | undefined; sampleId: string }): string | null {
  return i.signedIn ? i.profileId ?? null : i.sampleId;
}
