/**
 * Personal profile for cuppers, Cupper Pro and Patrons: cached in localStorage and synced to the member's own
 * profiles.metadata.persona_profile (update_profile_metadata). Public by design: nothing private belongs here.
 */
import { supabase } from "@/lib/supabase";

export type PersonaProfile = {
  displayName: string;
  bio: string;
  avatar: string | null;
  accent: string;
  favoriteOrigin: string;
  cuppingNotes: string;
};

const PROFILE_KEY = "auctum-persona-profile";
export const DEFAULT_PERSONA_PROFILE: PersonaProfile = { displayName: "", bio: "", avatar: null, accent: "#c4a35a", favoriteOrigin: "", cuppingNotes: "" };

export function loadProfile(): PersonaProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) return { ...DEFAULT_PERSONA_PROFILE, ...(JSON.parse(raw) as Partial<PersonaProfile>) };
  } catch {
    /* unreadable cache: fall back to the default */
  }
  return DEFAULT_PERSONA_PROFILE;
}

export function saveProfile(p: PersonaProfile) {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
}

export async function pullProfile(profileId: string): Promise<PersonaProfile> {
  try {
    const { data } = await supabase.from("profiles").select("metadata").eq("id", profileId).maybeSingle();
    const server = (data as { metadata: { persona_profile?: PersonaProfile } | null } | null)?.metadata?.persona_profile;
    if (server) {
      saveProfile(server);
      return server;
    }
  } catch {
    /* offline: the local cache stands */
  }
  return loadProfile();
}

export async function pushProfile(p: PersonaProfile): Promise<boolean> {
  saveProfile(p);
  try {
    const { error } = await supabase.rpc("update_profile_metadata", { p_key: "persona_profile", p_value: p });
    return !error;
  } catch {
    return false;
  }
}
