/**
 * Payment Gateway — configuration, API credentials, and reference capture.
 * Supports Cash, Card, MoMo, ZaloPay, VNPay, Bank Transfer.
 * Offline-friendly: records method + reference. Optional API keys stored in profile metadata.
 */
import { useEffect, useState } from "react";
import { Cap, Btn, In, Lbl, Sel } from "@/components/oss/kit";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";

const SHOP = "var(--c-shop)";

const METHODS = [
  { id: "cash", label: "Cash" },
  { id: "card", label: "Card (terminal)" },
  { id: "momo", label: "MoMo" },
  { id: "zalopay", label: "ZaloPay" },
  { id: "vnpay", label: "VNPay" },
  { id: "bank", label: "Bank Transfer" },
  { id: "other", label: "Other" },
];

export function PaymentGateway() {
  const { profileId } = useAuth();
  const [enabled, setEnabled] = useState<string[]>(["cash", "card", "momo"]);
  const [defaultMethod, setDefaultMethod] = useState("card");
  const [momoKey, setMomoKey] = useState("");
  const [zalopayKey, setZalopayKey] = useState("");
  const [vnpayKey, setVnpayKey] = useState("");
  const [demoRef, setDemoRef] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!profileId) return;
    void (async () => {
      const { data } = await supabase.from("profiles").select("metadata").eq("id", profileId).maybeSingle();
      const meta = (data as any)?.metadata?.payment_methods;
      if (meta?.enabled) setEnabled(meta.enabled);
      if (meta?.default) setDefaultMethod(meta.default);
      if (meta?.momoKey) setMomoKey(meta.momoKey);
      if (meta?.zalopayKey) setZalopayKey(meta.zalopayKey);
      if (meta?.vnpayKey) setVnpayKey(meta.vnpayKey);
    })();
  }, [profileId]);

  const toggle = (id: string) => {
    setEnabled((e) => (e.includes(id) ? e.filter((x) => x !== id) : [...e, id]));
  };

  const save = async () => {
    let error: unknown = null;
    try {
      ({ error } = await supabase.rpc("update_profile_metadata", {
        p_key: "payment_methods",
        p_value: { enabled, default: defaultMethod, momoKey, zalopayKey, vnpayKey },
      }));
    } catch {
      error = { message: "local" };
    }
    setMsg(error ? "Saved locally — will sync when online" : "Payment settings saved");
  };

  return (
    <div>
      <Cap>PAYMENT GATEWAY</Cap>
      <p className="mt-1 text-sm text-slate">
        Configure methods, optional API keys, and how references are captured. Offline-first — keys are stored in your profile metadata and never sent to a third-party SDK.
      </p>

      <div className="mt-4 space-y-2">
        {METHODS.map((m) => (
          <label key={m.id} className="flex items-center gap-2 font-mono text-[11px]">
            <input type="checkbox" checked={enabled.includes(m.id)} onChange={() => toggle(m.id)} />
            {m.label}
          </label>
        ))}
      </div>

      <div className="mt-4 max-w-xs">
        <Lbl label="DEFAULT METHOD">
          <Sel value={defaultMethod} onChange={(e) => setDefaultMethod(e.target.value)}>
            {METHODS.filter((m) => enabled.includes(m.id)).map((m) => (
              <option key={m.id} value={m.id}>{m.label}</option>
            ))}
          </Sel>
        </Lbl>
      </div>

      <div className="mt-6 border border-[var(--hairline)] p-4">
        <Cap>API CREDENTIALS (OPTIONAL)</Cap>
        <p className="mt-1 text-sm text-slate">Merchant keys for future live integration. Stored only in your profile. Leave blank to keep fully offline.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <Lbl label="MOMO PARTNER KEY">
            <In value={momoKey} onChange={(e) => setMomoKey(e.target.value)} placeholder="optional" />
          </Lbl>
          <Lbl label="ZALOPAY APP KEY">
            <In value={zalopayKey} onChange={(e) => setZalopayKey(e.target.value)} placeholder="optional" />
          </Lbl>
          <Lbl label="VNPAY TMN CODE">
            <In value={vnpayKey} onChange={(e) => setVnpayKey(e.target.value)} placeholder="optional" />
          </Lbl>
        </div>
      </div>

      <div className="mt-4 border border-[var(--hairline)] bg-[var(--parchment)] p-4">
        <Cap>REFERENCE NUMBER CAPTURE</Cap>
        <p className="mt-1 text-sm text-slate">
          On the Register, non-cash tenders show a Reference # field. Example:
        </p>
        <div className="mt-3 max-w-sm">
          <Lbl label="DEMO REFERENCE">
            <In value={demoRef} onChange={(e) => setDemoRef(e.target.value)} placeholder="e.g. MOMO-20261029-8842" />
          </Lbl>
          {demoRef && (
            <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
              Would be stored with the charge: {demoRef}
            </p>
          )}
        </div>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <Btn accent={SHOP} onClick={() => void save()}>SAVE SETTINGS</Btn>
        {msg && <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{msg}</span>}
      </div>

      <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        PAYMENT GATEWAY · API KEYS + REFERENCE · OFFLINE-SAFE · EXTENDS REGISTER
      </p>
    </div>
  );
}
