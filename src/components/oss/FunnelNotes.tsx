/**
 * Stronger referral attribution notes for the funnel board.
 * Surfaces ?via= and ?ref= flows clearly.
 */
import { Cap } from "@/components/oss/kit";

export function FunnelNotes() {
  return (
    <div className="mt-3 border border-[var(--hairline)] bg-[var(--parchment)] p-3">
      <Cap>REFERRAL ATTRIBUTION</Cap>
      <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-slate">
        <li><strong>?via=CODE</strong> — partner program (credits on 2nd paid invoice)</li>
        <li><strong>?ref=CODE</strong> — shop customer referral (loyalty / punch)</li>
        <li>Referred accounts receive <strong>15% off</strong> first month via Stripe coupon</li>
        <li>Partner credits capped at $399 / referral and 12 / year</li>
        <li>All events land in the funnel event ledger</li>
      </ul>
      <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
        EXISTING FLOWS · CLEARER SURFACE · FUNNEL STAGE: REFERRAL
      </p>
    </div>
  );
}
