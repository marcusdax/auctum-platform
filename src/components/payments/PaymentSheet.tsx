/**
 * The card form. The ONLY place Stripe.js loads (SPEC §3.3): stripe/stripe-js + stripe/react-stripe-js
 * (MIT), Payment Element pattern from stripe-samples/accept-a-payment (MIT). Card details go straight to
 * Stripe; the charge is a direct charge on the seller's own Stripe account (stripeAccount).
 * After Stripe confirms, the webhook settles the bill; this sheet waits for the server to say so.
 */
import { useEffect, useMemo, useState } from "react";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { createPaymentSession, fmtCents, paymentError, quotePayment, type PaymentKind, type PaymentQuote, type PaymentSession } from "@/lib/payments";

const stripeCache = new Map<string, Promise<Stripe | null>>();
const stripeFor = (pk: string, account: string) => {
  const k = `${pk}|${account}`;
  if (!stripeCache.has(k)) stripeCache.set(k, loadStripe(pk, { stripeAccount: account }));
  return stripeCache.get(k)!;
};

function Disclosure({ quote }: { quote: PaymentQuote }) {
  return (
    <p className="mt-3 text-xs leading-relaxed text-slate">
      You pay {fmtCents(quote.amountCents)} — nothing more. Card processing (about {quote.processingPct}% + {fmtCents(quote.processingFlatCents)}, charged by Stripe) and
      AUCTUM's marketplace fee ({quote.takePct}%) are deducted from {quote.sellerName}'s payout. Buyers never pay AUCTUM fees on marketplace purchases. {quote.sellerName} is the merchant of
      record; refunds are handled by them.
    </p>
  );
}

function CardForm({ session, accent, onDone }: { session: PaymentSession; accent: string; onDone: (state: "succeeded" | "processing") => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const pay = async () => {
    if (!stripe || !elements) return;
    setBusy(true);
    setErr(null);
    const { error, paymentIntent } = await stripe.confirmPayment({
      elements,
      redirect: "if_required",
      confirmParams: { return_url: window.location.href },
    });
    setBusy(false);
    if (error) return setErr(error.message ?? "The card was not charged.");
    onDone(paymentIntent?.status === "succeeded" ? "succeeded" : "processing");
  };
  return (
    <div className="mt-4">
      <PaymentElement options={{ layout: "tabs" }} />
      {err && <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-oxblood">{err}</p>}
      <button type="button" disabled={!stripe || busy} onClick={() => void pay()}
        className="mt-4 w-full border px-3 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] disabled:opacity-40"
        style={{ borderColor: accent, background: accent, color: "var(--parchment)" }}>
        {busy ? "CONFIRMING…" : `PAY ${fmtCents(session.amountCents)} TO ${session.sellerName.toUpperCase()}`}
      </button>
    </div>
  );
}

export default function PaymentSheet({ kind, refId, quote, accent, onClose, onPaid }: {
  kind: PaymentKind; refId: string; quote: PaymentQuote; accent: string; onClose: () => void; onPaid: () => void;
}) {
  const [session, setSession] = useState<PaymentSession | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [state, setState] = useState<"form" | "processing" | "succeeded">("form");
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${refId}-${Math.random().toString(36).slice(2, 10)}`
  );

  useEffect(() => {
    let live = true;
    createPaymentSession(kind, refId, idempotencyKey)
      .then((s) => live && setSession(s))
      .catch((e: Error) => live && setErr(paymentError(e.message)));
    return () => {
      live = false;
    };
  }, [kind, refId, idempotencyKey]);

  // after Stripe confirms, wait for the webhook to settle the bill (the server is the truth)
  useEffect(() => {
    if (state === "form") return;
    let tries = 0;
    const t = setInterval(async () => {
      tries++;
      const q = await quotePayment(kind, refId).catch(() => null);
      if (q?.reason === "already_paid") {
        clearInterval(t);
        setState("succeeded");
        setTimeout(onPaid, 900);
      } else if (tries > 20) clearInterval(t);
    }, 1500);
    return () => clearInterval(t);
  }, [state, kind, refId, onPaid]);

  const stripePromise = useMemo(() => (session ? stripeFor(session.publishableKey, session.stripeAccount) : null), [session]);

  return (
    <div role="dialog" aria-modal="true" aria-label="Pay online" className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-6" onClick={onClose}>
      <div className="bg-fabric-parchment fixed inset-0 opacity-85 backdrop-blur-[2px]" aria-hidden="true" />
      <div className="bg-fabric-parchment relative z-10 max-h-[92dvh] w-full max-w-md overflow-y-auto border border-[var(--ink)]/25 p-5 shadow-[0_14px_40px_rgb(23_35_29/0.16)]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-baseline justify-between gap-3">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: accent }}>PAY ONLINE — {quote.sellerName.toUpperCase()}</p>
          <button type="button" onClick={onClose} className="font-mono text-[10px] uppercase underline text-slate">CLOSE</button>
        </div>
        <p className="mt-2 font-display text-3xl text-ink">{fmtCents(quote.amountCents)}</p>
        <Disclosure quote={quote} />
        {err && <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.12em] text-oxblood">{err}</p>}
        {state === "form" && session && stripePromise && (
          <Elements stripe={stripePromise} options={{ clientSecret: session.clientSecret, appearance: { theme: "flat", variables: { colorPrimary: "#17231D", borderRadius: "0px", fontFamily: "ui-monospace, monospace" } } }}>
            <CardForm session={session} accent={accent} onDone={setState} />
          </Elements>
        )}
        {state === "form" && !session && !err && <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">OPENING A SECURE CARD FORM…</p>}
        {state === "processing" && <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">PAYMENT SENT — CONFIRMING WITH STRIPE…</p>}
        {state === "succeeded" && <p className="mt-4 font-mono text-[10px] font-semibold uppercase tracking-[0.12em]" style={{ color: accent }}>PAID ✓ — A RECEIPT IS ON ITS WAY.</p>}
      </div>
    </div>
  );
}
