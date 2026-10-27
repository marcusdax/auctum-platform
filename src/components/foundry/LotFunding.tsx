/**
 * Flavor Foundry Phase 5 — funding a lot and the milestone releases, on the lot card.
 * OFF BY DEFAULT and STRIPE TEST MODE ONLY. While the switch is off this renders one grey line: "needs legal + Stripe
 * sign-off". Even when it is on, the banner stays: the sign-off gate is part of the screen, not a footnote.
 */
import { useCallback, useEffect, useState } from "react";
import { FormError, SelectInput, TextInput } from "@/components/primitives/biztools";
import {
  FUNDING_RULES, RELEASE_LABEL, SIGNOFF_NOTE, STATUS_LABEL, floorPerKgCents, quoteRefusal, usd,
  type FundingMethod, type FundingQuote,
} from "@/lib/lotFunding";
import {
  cancelLotFunding, decideLotRefund, fundingOverview, openLotDispute, processLotReleases, quoteLotFunding, requestLotRefund,
  resolveLotDispute, startLotFunding, testSettleLotFunding, type FundingOverview,
} from "@/lib/lotFundingData";

const mono = "font-mono text-[10px] uppercase tracking-[0.12em]";
const btn = "border px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.1em] disabled:opacity-40";

export function GateBanner({ signoffs }: { signoffs?: { legal: boolean; stripe: boolean } }) {
  return (
    <div className="border border-[var(--oxblood)] p-2" data-testid="funding-gate" role="note">
      <p className={`${mono} text-[var(--oxblood)]`}>NO REAL MONEY MOVES · {SIGNOFF_NOTE.toUpperCase()}</p>
      {signoffs && (
        <p className={`mt-1 ${mono} text-slate`}>
          LEGAL SIGN-OFF: {signoffs.legal ? "RECORDED" : "PENDING"} · STRIPE SIGN-OFF: {signoffs.stripe ? "RECORDED" : "PENDING"} · LIVE CHARGES: NOT AVAILABLE
        </p>
      )}
    </div>
  );
}

export function FundingPanel({ lotId, role, kg, accent }: { lotId: string; role: "farmer" | "roaster"; kg: number; accent: string }) {
  const [ov, setOv] = useState<FundingOverview | null>(null);
  const [off, setOff] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dollars, setDollars] = useState("");
  const [method, setMethod] = useState<FundingMethod>("card");
  const [quote, setQuote] = useState<FundingQuote | null>(null);
  const [reason, setReason] = useState("");
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const first = await fundingOverview(lotId);
        if (!first.gate.enabled) { if (alive) { setOv(first); setOff(true); } return; }
        await processLotReleases(lotId).catch(() => undefined);   // idempotent: queue any milestone the lot has reached
        const o = await fundingOverview(lotId);
        if (alive) { setOv(o); setOff(false); setErr(null); }
      } catch (e) {
        if (alive) { setOff(true); setErr(/not switched on/.test((e as Error).message) ? null : (e as Error).message); }
      }
    })();
    return () => { alive = false; };
  }, [lotId, tick]);

  const run = async (fn: () => Promise<unknown>) => {
    setErr(null); setBusy(true);
    try { await fn(); reload(); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  const cents = Math.round(Number(dollars) * 100);
  const refusal = quote ? quoteRefusal(quote, method) : null;
  const preview = () => run(async () => {
    if (!(cents > 0)) throw new Error("Enter a price per kg.");
    // the server's quote is the truth; the local rulebook only shows the same numbers while typing
    setQuote(await quoteLotFunding(lotId, cents));
  });

  if (off || !ov) {
    return (
      <div className="mt-3 border border-dashed border-[var(--hairline)] p-3" data-testid="funding-panel-off">
        <p className={`${mono} text-slate`}>FUNDING AND MILESTONE RELEASES · NOT SWITCHED ON · {SIGNOFF_NOTE.toUpperCase()}</p>
        <FormError msg={err} />
      </div>
    );
  }
  const f = ov.funding;
  const gate = ov.gate;
  const staff = f?.viewer === "admin";
  const signoffs = { legal: gate.legalSignoff, stripe: gate.stripeSignoff };

  return (
    <div className="mt-3 border border-dashed border-[var(--hairline)] p-3" data-testid="funding-panel">
      <p className={`${mono} text-slate`}>FUNDING AND MILESTONE RELEASES · {role === "farmer" ? "YOU PAY NOTHING" : "5% FEE ON TOP, PAID BY THE ROASTER"}</p>
      <div className="mt-2"><GateBanner signoffs={signoffs} /></div>

      {!f && role === "roaster" && (
        <div className="mt-3 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <TextInput value={dollars} onChange={(e) => { setDollars(e.target.value); setQuote(null); }} placeholder="PRICE PER KG (USD)" className="max-w-[170px]" aria-label="Price per kg in US dollars" inputMode="decimal" />
            <SelectInput value={method} onChange={(e) => setMethod(e.target.value as FundingMethod)} aria-label="Funding method" className="max-w-[200px]">
              <option value="card">Card (Stripe test)</option>
              <option value="bank_transfer">Bank transfer (large lots)</option>
            </SelectInput>
            <button type="button" disabled={busy} className={btn} style={{ borderColor: accent, color: accent }} onClick={() => void preview()}>SEE THE QUOTE</button>
          </div>
          <p className={`${mono} text-slate`}>FLOOR: {usd(floorPerKgCents())}/KG ($3.00/LB) × {kg} KG · LOT PRICE MUST BE AT LEAST THE FLOOR</p>
          {quote && <QuoteLines q={quote} />}
          {quote && refusal && <p className="text-sm text-[var(--oxblood)]" data-testid="quote-refusal">{refusal}</p>}
          {quote && !refusal && (
            <button type="button" disabled={busy} className={btn} style={{ borderColor: accent, color: accent }} onClick={() => void run(() => startLotFunding(lotId, cents, method))}>
              START FUNDING (TEST MODE) →
            </button>
          )}
        </div>
      )}
      {!f && role === "farmer" && <p className="mt-2 text-sm text-slate">The roaster has not funded this lot yet. When they do, the lot price is held by AUCTUM and released to you in four steps.</p>}

      {f && (
        <div className="mt-3 space-y-2">
          <p className="text-sm text-ink" data-testid="funding-status">{STATUS_LABEL[f.status]} · {f.mode.toUpperCase()} MODE</p>
          {f.viewer !== "farmer" && f.totalChargeCents != null && (
            <p className={`${mono} text-slate`}>
              LOT {usd(f.lotPriceCents)} + 5% FEE {usd(f.feeCents ?? 0)} + CUPPER FEE {usd(f.cupperFeeCents ?? 0)}
              {(f.designCreditCents ?? 0) > 0 && ` − DESIGN FEE CREDIT ${usd(f.designCreditCents ?? 0)}`} = CHARGE {usd(f.totalChargeCents)}
            </p>
          )}
          {role === "farmer" && <p className={`${mono} text-slate`}>YOU RECEIVE {usd(f.lotPriceCents)} FOR THIS LOT · AUCTUM'S FEE IS PAID BY THE ROASTER</p>}
          <p className={`${mono} text-slate`}>HELD BY AUCTUM {usd(f.heldCents)} · QUEUED FOR PAYOUT {usd(f.queuedCents)}</p>
          <ul className="divide-y divide-[var(--hairline)] text-sm" data-testid="release-schedule">
            {f.milestones.map((m) => (
              <li key={m.milestone} className="flex flex-wrap items-baseline justify-between gap-2 py-1.5">
                <span className="text-ink">{m.milestone === "cup_bonus" ? "Cup-score bonus" : m.milestone[0].toUpperCase() + m.milestone.slice(1)} · {usd(m.amountCents)}{m.pct > 0 ? ` (${m.pct}%)` : ""}</span>
                <span className={`${mono} text-slate`}>{m.status === "held" ? "HELD UNTIL REACHED" : RELEASE_LABEL[m.status].toUpperCase()}</span>
              </li>
            ))}
          </ul>
          {f.bonusStatus === "due" && (
            <p className={`${mono} text-slate`}>CUP-SCORE BONUS {usd(f.bonusCents)} (+5% FEE {usd(f.bonusFeeCents ?? 0)}) IS DUE FROM THE ROASTER · PROPOSED LADDER, NOT FINAL</p>
          )}
          {f.disputeReason && f.status === "disputed" && <p className="text-sm text-[var(--oxblood)]">Dispute: {f.disputeReason}</p>}
          {f.refundedCents ? <p className={`${mono} text-slate`}>REFUNDED TO THE ROASTER {usd(f.refundedCents)}</p> : null}

          <div className="flex flex-wrap items-center gap-2">
            {role === "roaster" && (f.status === "awaiting_payment" || f.status === "awaiting_transfer") && (
              <button type="button" disabled={busy} className={btn} style={{ borderColor: "var(--oxblood)", color: "var(--oxblood)" }} onClick={() => void run(() => cancelLotFunding(f.id))}>CANCEL FUNDING</button>
            )}
            {(f.status === "funded" || f.status === "releasing") && (
              <>
                <TextInput value={reason} onChange={(e) => setReason(e.target.value)} placeholder="WHAT WENT WRONG? (10+ CHARACTERS)" className="max-w-[300px]" aria-label="Dispute or refund reason" />
                <button type="button" disabled={busy} className={btn} style={{ borderColor: "var(--oxblood)", color: "var(--oxblood)" }} onClick={() => void run(() => openLotDispute(f.id, reason))}>OPEN A DISPUTE</button>
                {role === "roaster" && f.status === "funded" && (
                  <button type="button" disabled={busy} className={btn} style={{ borderColor: "var(--oxblood)", color: "var(--oxblood)" }} onClick={() => void run(() => requestLotRefund(f.id, reason))}>REQUEST A REFUND</button>
                )}
              </>
            )}
          </div>

          {staff && (
            <div className="border border-[var(--hairline)] p-2" data-testid="funding-staff">
              <p className={`${mono} text-slate`}>STAFF · TEST-MODE CONTROLS</p>
              <div className="mt-1 flex flex-wrap gap-2">
                {(f.status === "awaiting_payment" || f.status === "awaiting_transfer") && <button type="button" disabled={busy} className={btn} onClick={() => void run(() => testSettleLotFunding(f.id, "initial"))}>SIMULATE THE STRIPE TEST PAYMENT</button>}
                {f.bonusStatus === "due" && <button type="button" disabled={busy} className={btn} onClick={() => void run(() => testSettleLotFunding(f.id, "bonus"))}>SIMULATE THE BONUS TOP-UP</button>}
                {f.status === "disputed" && (
                  <>
                    <button type="button" disabled={busy} className={btn} onClick={() => void run(() => resolveLotDispute(f.id, "resume"))}>RESOLVE: RESUME RELEASES</button>
                    <button type="button" disabled={busy} className={btn} onClick={() => void run(() => resolveLotDispute(f.id, "refund"))}>RESOLVE: REFUND THE UNRELEASED PART</button>
                  </>
                )}
                {f.status === "refund_requested" && (
                  <>
                    <button type="button" disabled={busy} className={btn} onClick={() => void run(() => decideLotRefund(f.id, true))}>APPROVE REFUND</button>
                    <button type="button" disabled={busy} className={btn} onClick={() => void run(() => decideLotRefund(f.id, false))}>DECLINE REFUND</button>
                  </>
                )}
              </div>
              {f.ledger && <p className={`mt-1 ${mono} text-slate`}>{f.ledger.length} LEDGER ENTRIES · {f.stripePaymentIntent ?? "NO PAYMENT INTENT"}</p>}
            </div>
          )}
        </div>
      )}
      <FormError msg={err} />
    </div>
  );
}

function QuoteLines({ q }: { q: FundingQuote }) {
  return (
    <div className="text-sm" data-testid="quote-lines">
      <ul className="divide-y divide-[var(--hairline)]">
        <Line label={`Lot price (${q.kg} kg × ${usd(q.pricePerKgCents)}/kg)`} v={usd(q.lotPriceCents)} />
        <Line label={`AUCTUM fee, ${FUNDING_RULES.feeBps / 100}% on top, paid by the roaster`} v={usd(q.feeCents)} />
        <Line label="Cupper fee" v={usd(q.cupperFeeCents)} />
        {q.designCreditCents > 0 && <Line label="Design fee credited to this lot" v={`− ${usd(q.designCreditCents)}`} />}
        <Line label="Total charged to the roaster" v={usd(q.totalChargeCents)} strong />
      </ul>
      <p className={`mt-1 ${mono} text-slate`}>THE FARMER RECEIVES {usd(q.lotPriceCents)} · {q.milestones.map((m) => `${m.pct}% ${usd(m.amountCents)}`).join(" · ")}</p>
      <p className={`${mono} text-slate`}>BANK TRANSFER: {q.bankTransferAllowed ? "AVAILABLE FOR THIS LOT" : `FOR LOTS OF ${usd(FUNDING_RULES.bankTransferMinCents)}+`}</p>
    </div>
  );
}
const Line = ({ label, v, strong }: { label: string; v: string; strong?: boolean }) => (
  <li className={`flex justify-between gap-3 py-1 ${strong ? "font-medium text-ink" : "text-ink"}`}><span>{label}</span><span className="tabular-nums">{v}</span></li>
);
