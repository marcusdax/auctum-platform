/**
 * The ONLY payments client module (SPEC §3.3). Components never touch Stripe objects; Stripe.js is loaded
 * only inside components/payments/PaymentSheet.tsx. Amounts and fees always come from the server
 * (SQL payment_quote) — nothing here computes a charge.
 *
 * Charge model: Stripe Connect direct charges on the seller's own Stripe account (docs/payments/SPRINT-PLAN.md).
 */
import { supabase } from "@/lib/supabase";
import { paymentsRedirect } from "@/lib/auth";

export type PaymentKind = "order" | "invoice" | "cycle" | "shipment";

export interface PaymentQuote {
  ok: boolean;
  kind: PaymentKind;
  refId: string;
  amountCents: number;
  /** Stripe's card processing (estimate) — paid by the seller to Stripe, never to Auctum */
  feeCents: number;
  marginCents: number;
  takeCents: number;
  applicationFeeCents: number;
  takePct: number;
  processingPct: number;
  processingFlatCents: number;
  currency: "usd";
  sellerName: string;
  sellerConnectedAccount: string | null;
  sellerChargesEnabled: boolean;
  alreadyPaid: boolean;
  payable: boolean;
  reason: string | null;
}

export interface PaymentSession {
  paymentId: string;
  clientSecret: string;
  amountCents: number;
  applicationFeeCents: number;
  currency: "usd";
  sellerName: string;
  /** the seller's connected account — Stripe.js confirms the direct charge there */
  stripeAccount: string;
  publishableKey: string;
}

export interface ConnectStatus {
  connected: boolean;
  stripeAccountId: string | null;
  status: string;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  detailsSubmitted: boolean;
  takePct: number;
  foundingMember: boolean;
  paymentsEnabled: boolean;
  /** roasters and shops; farmers and consumers never need a connected account */
  eligible: boolean;
}

export const PAYMENTS_ERRORS: Record<string, string> = {
  sign_in_required: "Sign in to pay.",
  invalid_request: "That payment request was incomplete — reload and try again.",
  not_found: "That bill isn't open for payment.",
  not_a_party: "Only the buyer on this bill can pay it.",
  already_paid: "This is already paid.",
  payment_in_progress: "A payment for this is already going through — check back in a minute.",
  zero_amount: "Nothing is owed on this.",
  pay_through_cycle: "This group-buy order is paid through your cycle balance — pay it under MY MEMBER ACCOUNT.",
  seller_not_connected: "This seller doesn't take card payments yet — pay by the method you agreed.",
  unsupported_currency: "Card payments are in US dollars only for now — pay by the method you agreed.",
  payments_disabled: "Card payments are switched off right now — pay by the method you agreed.",
  payments_not_configured: "Card payments aren't set up on this site yet.",
  farmers_consumers_exempt: "Farmers and coffee drinkers never need a payments account.",
  offline: "PAYMENT REQUIRES CONNECTION",
};

export const paymentError = (code: string | null | undefined) => (code ? PAYMENTS_ERRORS[code] ?? code : null);

/** The server's quote: amount, fees and whether it can be paid by card now. */
export async function quotePayment(kind: PaymentKind, ref: string): Promise<PaymentQuote> {
  const { data, error } = await supabase.rpc("payment_quote", { p_kind: kind, p_ref: ref });
  if (error) throw new Error(error.message);
  return data as PaymentQuote;
}

const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/** Start (or resume) a card payment. Pass the same key to retry the same click safely. */
export async function createPaymentSession(kind: PaymentKind, ref: string, idempotencyKey = newKey()): Promise<PaymentSession> {
  if (typeof navigator !== "undefined" && !navigator.onLine) throw new Error("offline");
  const { data, error } = await paymentsRedirect<PaymentSession>("create-payment-intent", { kind, ref, idempotencyKey });
  if (error || !data) throw new Error(error ?? "not_found");
  return data;
}

export async function connectStatus(): Promise<ConnectStatus | null> {
  const { data, error } = await supabase.rpc("connect_status");
  return error ? null : (data as ConnectStatus);
}

/** Open (or resume) Stripe onboarding; returns a URL to send the seller to, or their status when done. */
export async function startConnectOnboarding(): Promise<{ url?: string; status?: ConnectStatus; error?: string }> {
  const { data, error } = await paymentsRedirect<{ url?: string; status?: ConnectStatus }>("connect-onboarding");
  if (error || !data) return { error: error ?? "payments_not_configured" };
  return data;
}

/** Whether a seller takes card payments right now (for showing PAY ONLINE). */
export async function sellerAcceptsCards(seller: string): Promise<boolean> {
  const { data } = await supabase.rpc("seller_accepts_cards", { p_seller: seller });
  return data === true;
}

export const fmtCents = (cents: number) => `$${(cents / 100).toFixed(2)}`;
