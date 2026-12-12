/**
 * Paywall — shown in place of a tool (or a sub-tab) the member's plan does
 * not include. Offers the plans of that persona that unlock it; signed-out
 * visitors are sent to create an account first.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { BILLING_ERRORS, billingRedirect, useAuth } from "@/lib/auth";
import { FOUNDING, PLANS, fmtPlanPrice } from "@/lib/plans";
import type { PersonaTier } from "@/lib/fallback-data";

export default function Paywall({ feature, tier, title, accent = "var(--oxblood)" }: { feature: string; tier: PersonaTier; title: string; accent?: string }) {
  const { user, entitlements } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const offers = PLANS.filter((p) => p.persona_tier === tier && p.features.includes(feature)).sort((a, b) => a.amount_cents - b.amount_cents);
  const hasTierPlan = entitlements.plans.some((code) => PLANS.find((p) => p.code === code)?.persona_tier === tier);

  const subscribe = async (code: string) => {
    setErr(null);
    setBusy(code);
    const r = await billingRedirect("create-checkout-session", { plan_code: code });
    setBusy(null);
    if (r.url) window.location.assign(r.url);
    else setErr(BILLING_ERRORS[r.error ?? ""] ?? r.error ?? "Checkout failed.");
  };

  const manage = async () => {
    setErr(null);
    setBusy("portal");
    const r = await billingRedirect("customer-portal");
    setBusy(null);
    if (r.url) window.location.assign(r.url);
    else setErr(BILLING_ERRORS[r.error ?? ""] ?? r.error ?? "Could not open billing.");
  };

  return (
    <div className="bg-fabric-parchment border border-[var(--hairline)] p-6" role="region" aria-label="Upgrade required">
      <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em]" style={{ color: accent }}>
        LOCKED — {title.toUpperCase()}
      </p>
      <h3 className="mt-2 font-display text-2xl text-ink">
        {hasTierPlan ? "Your current plan doesn't include this." : "This tool is part of a paid plan."}
      </h3>
      <p className="mt-2 text-sm text-slate">Farmer tools, Learn, Feed and Trust stay free forever. Floor payments are never gated.</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {offers.map((p) => (
          <div key={p.code} className="bg-fabric-parchment flex flex-col gap-2 border border-[var(--hairline)] p-4">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">{p.name}</p>
            {p.founding && <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em]" style={{ color: accent }}>FIRST {FOUNDING.seats} MEMBERS · LOCKED {FOUNDING.lockMonths} MONTHS</p>}
            <p className="font-mono text-2xl text-ink tabular-nums">{fmtPlanPrice(p)}</p>
            <p className="text-xs leading-relaxed text-slate">{p.blurb}</p>
            {!user ? (
              <Link to={`/account?mode=signup&persona=${tier}&plan=${p.code}`} className="mt-auto border px-3 py-2 text-center font-mono text-[10px] font-medium uppercase tracking-[0.14em]" style={{ borderColor: accent, color: accent }}>
                SIGN UP &amp; SUBSCRIBE →
              </Link>
            ) : hasTierPlan ? (
              <button type="button" onClick={() => void manage()} disabled={busy !== null} className="mt-auto border px-3 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] disabled:opacity-40" style={{ borderColor: accent, color: accent }}>
                {busy === "portal" ? "OPENING…" : "CHANGE PLAN →"}
              </button>
            ) : (
              <button type="button" onClick={() => void subscribe(p.code)} disabled={busy !== null} className="mt-auto border px-3 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] disabled:opacity-40" style={{ borderColor: accent, color: accent }}>
                {busy === p.code ? "OPENING CHECKOUT…" : `SUBSCRIBE — ${fmtPlanPrice(p)} →`}
              </button>
            )}
          </div>
        ))}
      </div>
      {err && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border border-[var(--hairline)] bg-[var(--parchment-deep)]/50 px-3 py-2">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-oxblood">{err}</p>
          <Link to="/account" className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] underline" style={{ color: accent }}>
            RESERVE FOUNDING SEAT ON ACCOUNT →
          </Link>
        </div>
      )}
    </div>
  );
}

/** Thin banner shown on Biz for signed-out visitors. */
export function DemoBanner() {
  return (
    <p className="mb-6 border border-dashed border-[var(--hairline)] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
      DEMO — YOU'RE EXPLORING SEEDED DATA ·{" "}
      <Link to="/account?mode=signup" className="text-oxblood underline underline-offset-2">
        CREATE AN ACCOUNT
      </Link>{" "}
      TO RUN YOUR OWN BUSINESS ON AUCTUM
    </p>
  );
}
