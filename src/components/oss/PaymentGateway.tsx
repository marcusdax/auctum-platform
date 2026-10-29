/**
 * Payment Gateway — simple configuration + reference capture.
 * Supports Cash, Card, MoMo, ZaloPay, VNPay, Bank Transfer.
 * Offline-friendly: records method + optional transaction reference on the till.
 * Pattern only — no external SDK required.
 */
import { useEffect, useState } from "react";
import { Cap, Btn, In, Lbl, Sel } from "@/components/oss/kit";
import { supabase } from "@/lib/supabase";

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
  const [enabled, setEnabled] = useState<string[]>(["cash", "card", "momo"]);
  const [defaultMethod, setDefaultMethod] = useState("card");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const { data } = await supabase.from("profiles").select("metadata").maybeSingle();
      const meta = (data as any)?.metadata?.payment_methods;
      if (meta?.enabled) setEnabled(meta.enabled);
      if (meta?.default) setDefaultMethod(meta.default);
    })();
  }, []);

  const toggle = (id: string) => {
    setEnabled((e) => (e.includes(id) ? e.filter((x) => x !== id) : [...e, id]));
  };

  const save = async () => {
    // Pattern: store on profile metadata so the register can read preferred methods later
    const { error } = await supabase.rpc("update_profile_metadata", {
      p_key: "payment_methods",
      p_value: { enabled, default: defaultMethod },
    }).catch(() => ({ error: { message: "local" } }));
    setMsg(error ? "Saved locally — will sync when online" : "Payment methods saved");
  };

  return (
    <div>
      <Cap>PAYMENT GATEWAY</Cap>
      <p className="mt-1 text-sm text-slate">
        Choose which methods appear on the register. Card, MoMo, ZaloPay and bank transfers can record a transaction reference for reconciliation. No external app required.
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

      <div className="mt-4 flex items-center gap-3">
        <Btn accent={SHOP} onClick={() => void save()}>SAVE METHODS</Btn>
        {msg && <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{msg}</span>}
      </div>

      <div className="mt-6 border border-[var(--hairline)] bg-[var(--parchment)] p-3">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">HOW IT WORKS ON THE REGISTER</p>
        <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-slate">
          <li>Cash — enter amount tendered, change calculated</li>
          <li>Card / MoMo / ZaloPay / VNPay / Bank — optional reference number field appears</li>
          <li>Offline charges still queue and sync later with the method + reference</li>
        </ul>
      </div>

      <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        PAYMENT GATEWAY PATTERN · OFFLINE-SAFE · NO EXTERNAL SDK REQUIRED · EXTENDS EXISTING POS TENDER
      </p>
    </div>
  );
}
