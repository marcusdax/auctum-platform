/**
 * Shared Brand Kit — logo, colors, and business name usable by any tool.
 * Cached in localStorage for instant, offline-safe reads, and synced to the
 * signed-in member's own profiles.metadata (see update_profile_metadata, added
 * in 20261226000000_profile_metadata.sql) so it follows them across devices.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";

export type Brand = {
  logo: string | null;
  primary: string;
  accent: string;
  business: string;
};

const KEY = "auctum-brand";

export function loadBrand(): Brand {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { logo: null, primary: "#1a4d2e", accent: "#c4a35a", business: "" };
}

export function saveBrand(b: Brand) {
  localStorage.setItem(KEY, JSON.stringify(b));
}

/** Pull the signed-in member's brand kit from the server and cache it locally. Signed out or offline: the local cache stands. */
export async function pullBrand(profileId: string): Promise<Brand> {
  try {
    const { data } = await supabase.from("profiles").select("metadata").eq("id", profileId).maybeSingle();
    const server = (data as any)?.metadata?.brand_kit as Brand | undefined;
    if (server) {
      saveBrand(server);
      return server;
    }
  } catch {}
  return loadBrand();
}

/** Save locally and push to the server (the RPC scopes to the caller's own profile) so other devices and sign-ins pick it up. */
export async function pushBrand(b: Brand): Promise<void> {
  saveBrand(b);
  try {
    await supabase.rpc("update_profile_metadata", { p_key: "brand_kit", p_value: b });
  } catch {
    /* offline — the local save still stands, pullBrand retries next time */
  }
}

export function BrandBadge() {
  const { profileId } = useAuth();
  const [brand, setBrand] = useState<Brand>(loadBrand());

  useEffect(() => {
    const onStorage = () => setBrand(loadBrand());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (profileId) void pullBrand(profileId).then(setBrand);
  }, [profileId]);

  if (!brand.business && !brand.logo) return null;

  return (
    <div className="mt-2 flex items-center gap-2 border border-[var(--hairline)] bg-[var(--parchment)] p-2">
      {brand.logo && <img src={brand.logo} alt="" className="h-8 w-8 object-contain" />}
      <div>
        <p className="font-mono text-xs font-semibold">{brand.business || "Your Business"}</p>
        <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">Powered by auctum.coffee</p>
      </div>
    </div>
  );
}
