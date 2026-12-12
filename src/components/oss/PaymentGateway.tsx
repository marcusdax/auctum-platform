/**
 * Payment Gateway — configuration, API credentials, and reference capture.
 * Supports Cash, Card, MoMo, ZaloPay, VNPay, Bank Transfer.
 * Offline-friendly: records method + reference. Optional merchant keys live in pos_payment_settings,
 * a table only the signed-in owner can read or write (never the public profile).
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
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [enabled, setEnabled] = useState<string[]>(["cash", "card", "momo"]);
  const [defaultMethod, setDefaultMethod] = useState("card");
  const [momoKey, setMomoKey] = useState("");
  const [zalopayKey, setZalopayKey] = useState("");
  const [vnpayKey, setVnpayKey] = useState("");
  const [demoRef, setDemoRef] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    void (async () => {
      const { data } = await supabase.from("pos_payment_settings").select("enabled, default_method, keys").eq("user_id", userId).maybeSingle();
      const row = data as { enabled: string[]; default_method: string; keys: Record<string, string> } | null;
      if (!row) return;
      setEnabled(row.enabled);
      setDefaultMethod(row.default_method);
      setMomoKey(row.keys?.momo ?? "");
      setZalopayKey(row.keys?.zalopay ?? "");
      setVnpayKey(row.keys?.vnpay ?? "");
    })();
  }, [userId]);

  const toggle = (id: string) => {
    setEnabled((e) => (e.includes(id) ? e.filter((x) => x !== id) : [...e, id]));
  };

  const save = async () => {
    if (!userId) {
      setMsg("Sign in to save payment settings.");
      return;
    }
    const keys = Object.fromEntries(Object.entries({ momo: momoKey, zalopay: zalopayKey, vnpay: vnpayKey }).filter(([, v]) => v.trim() !== ""));
    const { error } = await supabase.from("pos_payment_settings").upsert({ user_id: userId, enabled, default_method: defaultMethod, keys, updated_at: new Date().toISOString() });
    setMsg(error ? "Payment settings were not saved. Check your connection and save again." : "Payment settings saved.");
  };

  return (
    <div>
      <Cap>PAYMENT GATEWAY</Cap>
      <p className="mt-1 text-sm text-slate">
        Choose the payment methods you take, the default, and how references are captured. Merchant keys are stored privately and only you can read them; they are never shown on your public profile or sent to a third-party SDK.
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
        <p className="mt-1 text-sm text-slate">Merchant keys for a later live integration. Stored privately; only you can read them. Leave blank to stay fully offline.</p>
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
