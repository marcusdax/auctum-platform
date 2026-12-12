/**
 * Which business owns a write (Phase 1, decision 3).
 *
 * Signed in: always the member's own profile (accounts.profile_id) — never a
 * seeded sample business. Signed out: the sample business id, so the public
 * preview keeps writing to the browser's local mirror only (RLS refuses
 * anonymous writes to the database).
 * null = signed in but the account has no profile yet (or it is still
 * loading): tools must refuse the write rather than fall back to a sample.
 */
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { businessIdFor } from "@/lib/persona";

export function useBusinessId(sampleId: string): string | null {
  const { user, profileId } = useAuth();
  return businessIdFor({ signedIn: !!user, profileId, sampleId });
}

export const NO_BUSINESS = "YOUR ACCOUNT HAS NO BUSINESS PROFILE YET — FINISH SETTINGS → PROFILE, THEN TRY AGAIN.";

/** Non-hook variant for async tool runners (Copartner): the caller's own profile id or null. */
export async function myProfileId(): Promise<string | null> {
  try {
    const { data: s } = await supabase.auth.getSession();
    const uid = s.session?.user.id;
    if (!uid) return null;
    const { data } = await supabase.from("accounts").select("profile_id").eq("user_id", uid).maybeSingle();
    return (data as { profile_id: string | null } | null)?.profile_id ?? null;
  } catch {
    return null;
  }
}
