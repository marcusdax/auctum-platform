/** Member's saved Brand Kit (business name, palette colors, inline logo) used by Marketing Studio & BrandBadge. */
import { supabase } from "@/lib/supabase";

export type Brand = {
  business: string;
  primary: string;
  accent: string;
  logo: string;
};

const KEY = "auctum_brand_kit_v1";
const DEFAULT_BRAND: Brand = {
  business: "",
  primary: "#1a4d2e",
  accent: "#c4a35a",
  logo: "",
};

function sanitizeBrand(raw: unknown): Brand {
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    business: typeof b.business === "string" ? b.business.slice(0, 120) : "",
    primary: typeof b.primary === "string" && /^#[0-9a-f]{6}$/i.test(b.primary) ? b.primary : DEFAULT_BRAND.primary,
    accent: typeof b.accent === "string" && /^#[0-9a-f]{6}$/i.test(b.accent) ? b.accent : DEFAULT_BRAND.accent,
    logo: typeof b.logo === "string" ? b.logo : "",
  };
}

export function loadBrand(): Brand {
  if (typeof window === "undefined") return { ...DEFAULT_BRAND };
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? sanitizeBrand(JSON.parse(raw)) : { ...DEFAULT_BRAND };
  } catch {
    return { ...DEFAULT_BRAND };
  }
}

export async function pullBrand(profileId: string): Promise<Brand> {
  const local = loadBrand();
  if (!profileId) return local;
  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("metadata")
      .eq("id", profileId)
      .maybeSingle();
    if (error || !data?.metadata || typeof data.metadata !== "object") return local;
    const meta = data.metadata as Record<string, unknown>;
    if (!meta.brand_kit || typeof meta.brand_kit !== "object") return local;
    const merged = sanitizeBrand({ ...local, ...(meta.brand_kit as Record<string, unknown>) });
    try {
      window.localStorage.setItem(KEY, JSON.stringify(merged));
    } catch {
      /* ignore quota */
    }
    return merged;
  } catch {
    return local;
  }
}

export async function pushBrand(brand: Brand): Promise<void> {
  const clean = sanitizeBrand(brand);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(clean));
      window.dispatchEvent(new Event("storage"));
    } catch {
      /* ignore quota */
    }
  }
  try {
    const { data: userRes } = await supabase.auth.getUser();
    const uid = userRes?.user?.id;
    if (!uid) return;
    const { data: prof } = await supabase
      .from("profiles")
      .select("id, metadata")
      .eq("user_id", uid)
      .maybeSingle();
    if (!prof?.id) return;
    const prevMeta = (prof.metadata && typeof prof.metadata === "object" ? prof.metadata : {}) as Record<string, unknown>;
    await supabase
      .from("profiles")
      .update({ metadata: { ...prevMeta, brand_kit: clean } })
      .eq("id", prof.id);
  } catch {
    /* offline-safe */
  }
}
