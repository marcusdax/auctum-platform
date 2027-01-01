import { useState } from "react";
import {
  PROOF_LINK_FORMULA_VERSION,
  signExpiringProofLink,
  verifyExpiringProofLink,
  type ExpiringProofLink,
  type ProofLinkVerdict,
} from "../../../packages/domain/src/index.ts";
import TermExplain from "@/components/shared/TermExplain";

const DEMO_SIGNING_KEY = "auctum-oakland-annex-pilot-hmac-key";

/**
 * Interactive generator and verifier for Expiring HMAC Proof Links.
 * Prints zero-PII QR verification links for WR#, DO#, and split-box labels that expire
 * automatically so lost labels do not expose shipment history forever.
 */
export default function ProofLinkPanel({
  defaultSubject = "DO-2027-0412 / LOT-OAK-8841",
  floorMode,
  onActionNotice,
}: {
  defaultSubject?: string;
  floorMode: boolean;
  onActionNotice: (msg: string) => void;
}) {
  const [subject, setSubject] = useState(defaultSubject);
  const [ttlHours, setTtlHours] = useState<24 | 72 | 168>(72);
  const [link, setLink] = useState<ExpiringProofLink | null>(null);
  const [verdict, setVerdict] = useState<ProofLinkVerdict | null>(null);

  const btnMinH = floorMode ? "min-h-[52px]" : "min-h-[40px]";

  const handleIssue = async () => {
    const nowEpoch = Math.floor(Date.now() / 1000);
    const expiresAt = nowEpoch + ttlHours * 3600;
    const signed = await signExpiringProofLink(DEMO_SIGNING_KEY, subject.trim(), expiresAt);
    setLink(signed);
    const check = await verifyExpiringProofLink(DEMO_SIGNING_KEY, signed, nowEpoch);
    setVerdict(check);
    onActionNotice(`Issued expiring zero-PII proof link for ${signed.subject} (${ttlHours}h TTL).`);
  };

  const handleVerify = async (simulateExpired: boolean) => {
    if (!link) return;
    const testEpoch = simulateExpired ? link.exp + 60 : Math.floor(Date.now() / 1000);
    const check = await verifyExpiringProofLink(DEMO_SIGNING_KEY, link, testEpoch);
    setVerdict(check);
  };

  return (
    <div className="border border-[var(--hairline)] bg-burlap-card p-4 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
            <TermExplain id="expiring_proof_link">Expiring Zero-PII Proof Link</TermExplain>
          </p>
          <p className="mt-0.5 text-xs text-slate">
            Create a signed QR verification link for a printed WR#, DO#, or split-box label.
          </p>
        </div>
        <span className="font-mono text-[10px] text-slate">Rule: {PROOF_LINK_FORMULA_VERSION}</span>
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_140px_auto]">
        <label className="block text-xs">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">Label Subject (No PII)</span>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-fabric-parchment px-3 font-mono text-xs text-ink"
          />
        </label>
        <label className="block text-xs">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">Link Lifetime</span>
          <select
            value={ttlHours}
            onChange={(e) => setTtlHours(Number(e.target.value) as 24 | 72 | 168)}
            className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-fabric-parchment px-2.5 font-mono text-xs text-ink"
          >
            <option value={24}>24 hours</option>
            <option value={72}>72 hours</option>
            <option value={168}>7 days</option>
          </select>
        </label>
        <div className="flex items-end">
          <button
            type="button"
            disabled={!subject.trim()}
            onClick={handleIssue}
            className={`${btnMinH} w-full cursor-pointer bg-[var(--ink)] px-4 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-parchment disabled:opacity-40`}
          >
            Issue Link
          </button>
        </div>
      </div>

      {link && (
        <div className="border border-[var(--hairline)] bg-fabric-parchment p-3 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] text-ink">
              Expires: <strong>{new Date(link.exp * 1000).toLocaleString()}</strong>
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleVerify(false)}
                className="min-h-[34px] cursor-pointer border border-[var(--hairline)] bg-burlap-card px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink hover:border-ink"
              >
                Verify Live
              </button>
              <button
                type="button"
                onClick={() => handleVerify(true)}
                className="min-h-[34px] cursor-pointer border border-[var(--hairline)] bg-burlap-card px-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-oxblood hover:border-[var(--oxblood)]"
              >
                Test Expired
              </button>
            </div>
          </div>

          {verdict && (
            <p className={`font-mono text-[11px] ${verdict.valid ? "text-ink" : "text-oxblood"}`}>
              {verdict.valid
                ? "VERIFIED: HMAC-SHA-256 signature matches and link is inside its expiry window."
                : `${verdict.code}: ${verdict.reason} Remedy: ${verdict.remedy}`}
            </p>
          )}

          <details className="pt-1">
            <summary className="cursor-pointer font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
              Inspect signed URL &amp; HMAC digest
            </summary>
            <p className="mt-1.5 break-all font-mono text-[10px] text-ink">
              https://auctum.coffee/verify?subject={encodeURIComponent(link.subject)}&amp;exp={link.exp}&amp;sig={link.sig}
            </p>
          </details>
        </div>
      )}
    </div>
  );
}
