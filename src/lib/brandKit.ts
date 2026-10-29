/**
 * Shared Brand Kit data: logo, colors and business name usable by any tool.
 * Cached in localStorage for instant, offline-safe reads, and synced to the signed-in member's own
 * profiles.metadata.brand_kit (update_profile_metadata, 20261226000000_profile_metadata.sql).
 * profiles are publicly readable, so nothing private belongs here.
 */
import { supabase } from "@/lib/supabase";

export type Brand = {
  logo: string | null;
  primary: string;
  accent: string;
  business: string;
};

const KEY = "auctum-brand";
export const DEFAULT_BRAND: Brand = { logo: null, primary: "#1a4d2e", accent: "#c4a35a", business: "" };

type ProfileMetadata = { brand_kit?: Brand; persona_profile?: unknown } | null;

export function loadBrand(): Brand {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_BRAND, ...(JSON.parse(raw) as Partial<Brand>) };
  } catch {
    /* unreadable cache: fall back to the default */
  }
  return DEFAULT_BRAND;
}

export function saveBrand(b: Brand) {
  localStorage.setItem(KEY, JSON.stringify(b));
}

/** Pull the signed-in member's brand kit from the server and cache it locally. Signed out or offline: the local cache stands. */
export async function pullBrand(profileId: string): Promise<Brand> {
  try {
    const { data } = await supabase.from("profiles").select("metadata").eq("id", profileId).maybeSingle();
    const server = ((data as { metadata: ProfileMetadata } | null)?.metadata ?? null)?.brand_kit;
    if (server) {
      saveBrand(server);
      return server;
    }
  } catch {
    /* offline: the local cache stands */
  }
  return loadBrand();
}

/** Save locally and push to the server (the RPC scopes to the caller's own profile). */
export async function pushBrand(b: Brand): Promise<boolean> {
  saveBrand(b);
  try {
    const { error } = await supabase.rpc("update_profile_metadata", { p_key: "brand_kit", p_value: b });
    return !error;
  } catch {
    return false;
  }
}
