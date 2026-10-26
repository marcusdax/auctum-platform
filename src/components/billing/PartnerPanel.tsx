/**
 * AUCTUM platform referral panel (Sales Funnel Phase 2): enroll, copy your ?via= link, see pending /
 * qualified referrals and your plan-credit balance. Used on /account and the Funnel tab's Referral stage.
 */
import { markStep } from "@/lib/onboardingClient";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { fmtMoney } from "@/lib/plans";
import { DEFAULT_TERMS, REFERRAL_DISCLOSURE, partnerLink, rewardLabel } from "@/lib/partner";
import type { PartnerSummary } from "@/lib/partner";

const btn = "border px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] disabled:opacity-40";

export default function PartnerPanel({ compact = false }: { compact?: boolean }) {
  const { session, entitlements, can } = useAuth();
  const member = entitlements.mode === "member" && !!session;
  const [s, setS] = useState<PartnerSummary | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("partner_summary");
    if (error) setErr("Referrals aren't on this project yet.");
    else setS(data as PartnerSummary);
  }, []);
  useEffect(() => {
    if (!member) return;
    let off = false;
    void supabase.rpc("partner_summary").then(({ data, error }) => {
      if (off) return;
      if (error) setErr("Referrals aren't on this project yet.");
      else setS(data as PartnerSummary);
    });
    return () => {
      off = true;
    };
  }, [member]);

  const enroll = async () => {
    setBusy(true);
    const { error } = await supabase.rpc("partner_enroll");
    setBusy(false);
    if (error) setErr(error.message);
    else void load();
  };

  const link = s?.code ? partnerLink(window.location.origin, s.code) : null;

  return (
    <section aria-label="AUCTUM referrals" className={compact ? "border border-[var(--hairline)] p-4" : "mt-8 border border-[var(--hairline)] p-6"}>
      <p className="kicker">REFER A BUSINESS TO AUCTUM</p>
      <p className="mt-2 text-sm text-slate">{rewardLabel(s?.terms ?? DEFAULT_TERMS, fmtMoney)}</p>
      {!member ? (
        <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.12em] text-slate">
          <Link to="/account?mode=signup" className="text-oxblood underline underline-offset-2">SIGN IN</Link> TO GET YOUR REFERRAL LINK
        </p>
      ) : !can("funnel:referral") ? (
        <p className="mt-4 text-sm text-slate">Your plan doesn't include referrals.</p>
      ) : link ? (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <code className="break-all border border-[var(--hairline)] px-3 py-2 font-mono text-xs text-ink">{link}</code>
            <button
              type="button"
              className={btn}
              onClick={() => { void markStep("link_copied"); void navigator.clipboard?.writeText(link).then(() => setCopied(true)); }}
            >
              {copied ? "COPIED" : "COPY LINK"}
            </button>
          </div>
          <p data-testid="referral-disclosure" className="mt-2 font-mono text-[10px] uppercase tracking-[0.1em] text-slate">DISCLOSURE · {REFERRAL_DISCLOSURE}</p>
          <dl className="mt-4 grid grid-cols-3 gap-4 font-mono text-[11px] uppercase tracking-[0.1em]">
            <div><dt className="text-slate">Pending</dt><dd className="text-xl text-ink">{s?.pending ?? 0}</dd></div>
            <div><dt className="text-slate">Qualified</dt><dd className="text-xl text-ink">{s?.qualified ?? 0}</dd></div>
            <div><dt className="text-slate">Plan credit</dt><dd className="text-xl text-ink">{fmtMoney(s?.credit_cents ?? 0)}</dd></div>
          </dl>
        </>
      ) : (
        <button type="button" className={`${btn} mt-4`} disabled={busy} onClick={() => void enroll()}>
          {busy ? "CREATING…" : "GET MY REFERRAL LINK"}
        </button>
      )}
      {err && <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.12em] text-oxblood">{err}</p>}
    </section>
  );
}
