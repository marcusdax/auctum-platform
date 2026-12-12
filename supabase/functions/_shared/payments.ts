// Shared helpers for the payments-rail Edge Functions (connect-onboarding, create-payment-intent,
// payments-webhook). Reuses the billing helpers; adds a Stripe client that tests can point at stripe-mock
// (github.com/stripe/stripe-mock, MIT) and a client that acts as the signed-in member.
//
// Charge model: Stripe Connect DIRECT charges on the seller's own account (docs/payments/SPRINT-PLAN.md).
import Stripe from "npm:stripe@17.7.0";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.49.1";
import { setting } from "./settings.ts";

export { admin, allowedOrigin, corsHeaders, json, userFromRequest } from "./billing.ts";

/**
 * Stripe client for the rail, or null when no secret key is configured. STRIPE_API_HOST (a function
 * secret, local only — e.g. "host.docker.internal:12111") sends requests to stripe-mock instead.
 */
export function paymentsStripe(): Stripe | null {
  const key = setting("STRIPE_SECRET_KEY");
  if (!key) return null;
  const mock = Deno.env.get("STRIPE_API_HOST");
  const [host, port] = (mock ?? "").split(":");
  return new Stripe(key, {
    apiVersion: "2025-02-24.acacia",
    httpClient: Stripe.createFetchHttpClient(),
    ...(mock ? { host, port: Number(port || 12111), protocol: "http" as const } : {}),
  });
}

/** A database client acting as the caller (RLS and auth.uid() apply) — for payment_quote and connect_status. */
export function asCaller(req: Request): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
}

/** payment_quote reasons → HTTP status (SPEC §3.2). */
export const QUOTE_STATUS: Record<string, number> = {
  not_found: 404,
  not_a_party: 403,
  already_paid: 409,
  payment_in_progress: 409,
  pay_through_cycle: 409,
  zero_amount: 409,
  seller_not_connected: 412,
  unsupported_currency: 412,
  payments_disabled: 503,
};

export interface Quote {
  ok: boolean;
  kind: "order" | "invoice" | "cycle" | "shipment";
  refId: string;
  amountCents: number;
  feeCents: number;
  marginCents: number;
  takeCents: number;
  applicationFeeCents: number;
  currency: "usd";
  sellerAccountId: string;
  sellerName: string;
  sellerConnectedAccount: string | null;
  payable: boolean;
  reason: string | null;
}

export const PAYMENT_KINDS = ["order", "invoice", "cycle", "shipment"] as const;
export const isUuid = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

/** connected_accounts.status from a Stripe account. */
export function accountStatus(a: Pick<Stripe.Account, "charges_enabled" | "details_submitted" | "requirements">): string {
  if (a.requirements?.disabled_reason?.startsWith("rejected")) return "disabled";
  if (a.charges_enabled) return "active";
  return a.details_submitted ? "restricted" : "onboarding";
}
