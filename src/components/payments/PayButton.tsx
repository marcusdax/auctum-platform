/**
 * PAY ONLINE for an invoice, legacy order or group-buy balance. Asks the server for a quote first and only
 * offers card payment when the seller takes cards and the rail is on; otherwise it says how to pay instead.
 * Offline (or signed out) it never writes anything: "PAYMENT REQUIRES CONNECTION".
 */
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { fmtCents, paymentError, quotePayment, type PaymentKind, type PaymentQuote } from "@/lib/payments";

const PaymentSheet = lazy(() => import("./PaymentSheet"));

const useOnline = () => {
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
};

export default function PayButton({ kind, refId, accent, onPaid, compact }: { kind: PaymentKind; refId: string; accent: string; onPaid?: () => void; compact?: boolean }) {
  const { user } = useAuth();
  const online = useOnline();
  const [quote, setQuote] = useState<PaymentQuote | null>(null);
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setQuote(await quotePayment(kind, refId));
    } catch {
      setQuote(null);
    }
  }, [kind, refId]);
  useEffect(() => {
    if (user && online) void load();
  }, [user, online, load]);

  const label = "font-mono text-[10px] uppercase tracking-[0.12em]";
  if (!user) return null;
  if (!online) return <span className={`${label} text-slate`}>{paymentError("offline")}</span>;
  if (!quote) return null;
  if (!quote.payable) {
    // nothing to say when it is paid or not this member's bill; otherwise how to pay instead
    if (["already_paid", "not_a_party", "not_found", "zero_amount"].includes(quote.reason ?? "")) return null;
    return compact ? null : <span className={`${label} text-slate`}>{paymentError(quote.reason)}</span>;
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`border px-2 py-1 ${label} font-semibold`} style={{ borderColor: accent, color: accent }}>
        PAY ONLINE · {fmtCents(quote.amountCents)}
      </button>
      {open && (
        <Suspense fallback={null}>
          <PaymentSheet
            kind={kind}
            refId={refId}
            quote={quote}
            accent={accent}
            onClose={() => {
              setOpen(false);
              void load();
            }}
            onPaid={() => {
              setOpen(false);
              void load();
              onPaid?.();
            }}
          />
        </Suspense>
      )}
    </>
  );
}
