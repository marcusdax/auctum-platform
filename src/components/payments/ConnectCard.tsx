/**
 * Settings → Payments: a roaster or shop connects its own Stripe account to take card payments.
 * The seller owns the account (refunds, disputes, payouts happen in their Stripe dashboard); AUCTUM keeps
 * its marketplace fee per payment. Farmers and coffee drinkers never need this (creed).
 * Onboarding pattern: stripe/stripe-connect-rocketrides (MIT) — Account Links with return/refresh.
 */
import { useCallback, useEffect, useState } from "react";
import { connectStatus, paymentError, startConnectOnboarding, type ConnectStatus } from "@/lib/payments";

export default function ConnectCard({ accent }: { accent: string }) {
  const [s, setS] = useState<ConnectStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => setS(await connectStatus()), []);

  useEffect(() => {
    void load();
    // back from Stripe: sync the account now instead of waiting for its webhook
    const p = new URLSearchParams(window.location.search);
    if (p.get("connect") === "return" || p.get("connect") === "refresh") {
      void startConnectOnboarding().then((r) => {
        if (r.status) setS(r.status);
        else if (r.url && p.get("connect") === "refresh") window.location.assign(r.url);
        else void load();
      });
    }
  }, [load]);

  const go = async () => {
    setBusy(true);
    setErr(null);
    const r = await startConnectOnboarding();
    setBusy(false);
    if (r.error) return setErr(paymentError(r.error));
    if (r.url) return window.location.assign(r.url);
    if (r.status) setS(r.status);
  };

  const mono = "font-mono text-[10px] uppercase tracking-[0.12em]";
  if (!s) return <p className={`${mono} text-slate`}>LOADING PAYMENT STATUS…</p>;
  if (!s.eligible) return <p className="text-sm text-slate">Farmers and coffee drinkers never pay AUCTUM fees and never need a payments account. Buyers pay you the way you agree.</p>;

  return (
    <div className="border border-[var(--hairline)] p-4">
      <p className={`${mono} font-semibold`} style={{ color: accent }}>
        CARD PAYMENTS — {s.chargesEnabled ? "ON" : !s.stripeAccountId ? "NOT CONNECTED" : s.status === "disabled" ? "DISABLED BY STRIPE" : s.status === "restricted" ? "STRIPE NEEDS MORE DETAILS" : "SETUP IN PROGRESS"}
        {s.foundingMember && " · FOUNDING RATE"}
      </p>
      <p className="mt-2 text-sm text-ink">
        Buyers pay your invoices, orders and group-buy balances by card. The money goes straight into your own Stripe account — you are the merchant of record and
        handle refunds there. AUCTUM keeps {s.takePct}% of each card payment; Stripe's processing fee comes out of your Stripe balance.
      </p>
      {!s.paymentsEnabled && <p className={`${mono} mt-2 text-slate`}>CARD PAYMENTS OPEN ON THIS SITE SOON — YOU CAN CONNECT NOW.</p>}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {!s.chargesEnabled && (
          <button type="button" disabled={busy} onClick={() => void go()} className={`border px-3 py-1.5 ${mono} font-semibold disabled:opacity-40`} style={{ borderColor: accent, background: accent, color: "var(--parchment)" }}>
            {busy ? "OPENING STRIPE…" : s.stripeAccountId ? "CONTINUE STRIPE SETUP →" : "CONNECT STRIPE →"}
          </button>
        )}
        {s.chargesEnabled && (
          <a href="https://dashboard.stripe.com/" target="_blank" rel="noreferrer" className={`${mono} underline`} style={{ color: accent }}>
            OPEN YOUR STRIPE DASHBOARD ↗
          </a>
        )}
        {s.stripeAccountId && <span className={`${mono} text-slate`}>PAYOUTS {s.payoutsEnabled ? "ON" : "PENDING"}</span>}
      </div>
      {err && <p className={`${mono} mt-2 text-oxblood`}>{err}</p>}
    </div>
  );
}
