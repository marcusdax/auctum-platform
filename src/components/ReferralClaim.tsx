/**
 * "Amara invited you" — shown wherever a referral link lands. The visitor
 * leaves a name and phone; their first stamp at that shop rewards the referrer.
 */
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { captureRef, markClaimed, type StoredRef } from "@/lib/referral";

const NOTE: Record<string, string> = {
  self: "That is the referrer's own number — referrals are for new people.",
  already_referred: "This number was already referred at this shop.",
  existing_customer: "You are already a customer here — referrals count for new people only.",
  unknown_code: "This referral code is not on record.",
  invalid: "Enter your name and a phone number with at least 7 digits.",
};

export default function ReferralClaim() {
  const location = useLocation();
  const [ref, setRef] = useState<StoredRef | null>(null);
  const [who, setWho] = useState<{ referrer: string; shop: string } | null>(null);
  const [f, setF] = useState({ name: "", phone: "" });
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const r = captureRef(location.search, location.pathname);
    setRef(r);
    if (!r || r.claimed) return;
    void supabase.rpc("referral_lookup", { p_code: r.code }).then(({ data }) => setWho((data as { referrer: string; shop: string } | null) ?? null));
  }, [location.search, location.pathname]);

  if (!ref || ref.claimed || !who) return null;

  const claim = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { data, error } = await supabase.rpc("claim_referral", { p_code: ref.code, p_name: f.name, p_phone: f.phone, p_path: ref.path });
    setBusy(false);
    if (error) return setState({ ok: false, text: "Could not reach the ledger — try again in a moment." });
    const status = (data as { status: string }).status;
    if (status === "claimed") {
      markClaimed();
      return setState({ ok: true, text: `Done. Show your phone number at ${who.shop}: your first stamp there thanks ${who.referrer} with one too.` });
    }
    setState({ ok: false, text: NOTE[status] ?? "Not claimed." });
  };

  return (
    <section className="my-6 border p-4" style={{ borderColor: "var(--c-shop)" }} aria-label="Referral">
      <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: "var(--c-shop)" }}>
        {who.referrer.toUpperCase()} INVITED YOU TO {who.shop.toUpperCase()}
      </p>
      {state?.ok ? (
        <p className="mt-2 text-sm text-ink">{state.text}</p>
      ) : (
        <form onSubmit={claim} className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Your name" aria-label="Your name" className="border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm text-ink" />
          <input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="Phone" inputMode="tel" aria-label="Phone" className="border border-[var(--hairline)] bg-transparent px-3 py-2 text-sm text-ink" />
          <button type="submit" disabled={busy} className="border px-4 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] disabled:opacity-40" style={{ borderColor: "var(--c-shop)", color: "var(--c-shop)" }}>
            CLAIM →
          </button>
        </form>
      )}
      {state && !state.ok && <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-oxblood">{state.text}</p>}
      <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">YOUR NUMBER IS ONLY USED TO MATCH YOUR FIRST STAMP. {who.referrer.toUpperCase()} NEVER SEES IT.</p>
    </section>
  );
}
