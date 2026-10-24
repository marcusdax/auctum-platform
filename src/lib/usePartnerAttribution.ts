import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { captureFromUrl, fresh, PARTNER_STORAGE_KEY } from "@/lib/partner";
import type { StoredCode } from "@/lib/partner";

const readStored = (): StoredCode | null => {
  try {
    return JSON.parse(localStorage.getItem(PARTNER_STORAGE_KEY) ?? "null") as StoredCode | null;
  } catch {
    return null;
  }
};

/** Keep a ?via= code from any landing page; once the visitor is a signed-in member, attribute it and forget it. */
export function usePartnerAttribution() {
  const { search } = useLocation();
  const { session, entitlements } = useAuth();
  useEffect(() => {
    if (!search.includes("via=")) return;
    const next = captureFromUrl(window.location.href, readStored(), Date.now());
    if (next) localStorage.setItem(PARTNER_STORAGE_KEY, JSON.stringify(next));
  }, [search]);
  useEffect(() => {
    if (!session || entitlements.mode !== "member") return;
    const st = readStored();
    if (!st) return;
    if (!fresh(st, Date.now())) return void localStorage.removeItem(PARTNER_STORAGE_KEY);
    void supabase.rpc("partner_attribute", { p_code: st.code, p_path: st.path }).then(({ data, error }) => {
      const status = (data as { status?: string } | null)?.status;
      if (!error && status !== "signed_out") localStorage.removeItem(PARTNER_STORAGE_KEY);
    });
  }, [session, entitlements.mode]);
}
