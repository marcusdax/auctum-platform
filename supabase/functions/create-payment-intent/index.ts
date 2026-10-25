// POST { kind, ref, idempotencyKey } -> { paymentId, clientSecret, amountCents, applicationFeeCents, currency,
//   sellerName, stripeAccount, publishableKey } — a card payment from buyer to seller.
// Amounts and fees come verbatim from SQL payment_quote (run as the buyer); this function never computes money.
// The PaymentIntent is a DIRECT charge on the seller's connected account with Auctum's application fee.
// Retry-safe: the same (buyer, idempotencyKey) returns the same payment; an open payment for the same
// invoice/order/cycle is reused, so a buyer can never hold two live charges for one bill.
// Pattern: stripe-samples/accept-a-payment (MIT) — PaymentIntent + Payment Element.
import type Stripe from "npm:stripe@17.7.0";
import { PAYMENT_KINDS, QUOTE_STATUS, admin, asCaller, corsHeaders, isUuid, json, paymentsStripe, userFromRequest, type Quote } from "../_shared/payments.ts";
import { loadSettings, setting } from "../_shared/settings.ts";

const refColumn = { order: "order_id", invoice: "invoice_id", cycle: "cycle_id", shipment: "shipment_id" } as const;

Deno.serve(async (req) => {
  await loadSettings();
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const user = await userFromRequest(req);
  if (!user) return json({ error: "sign_in_required" }, 401);
  let body: { kind?: string; ref?: string; idempotencyKey?: string };
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid_request" }, 400);
  }
  const kind = body.kind as Quote["kind"];
  const key = typeof body.idempotencyKey === "string" ? body.idempotencyKey.trim() : "";
  if (!PAYMENT_KINDS.includes(kind) || !isUuid(body.ref) || key.length < 8 || key.length > 100) return json({ error: "invalid_request" }, 400);

  const stripe = paymentsStripe();
  const publishableKey = setting("STRIPE_PUBLISHABLE_KEY");
  if (!stripe || !publishableKey) return json({ error: "payments_not_configured" }, 503);

  const db = admin();
  const session = async (p: { id: string; stripe_account_id: string; amount_cents: number; application_fee_cents: number }, quote: Quote, secret?: string | null) =>
    json({
      paymentId: p.id,
      clientSecret: secret ?? (await stripe.paymentIntents.retrieve(p.id, {}, { stripeAccount: p.stripe_account_id })).client_secret,
      amountCents: p.amount_cents,
      applicationFeeCents: p.application_fee_cents,
      currency: "usd",
      sellerName: quote.sellerName,
      stripeAccount: p.stripe_account_id,
      publishableKey,
    });

  const { data: q, error: qErr } = await asCaller(req).rpc("payment_quote", { p_kind: kind, p_ref: body.ref });
  if (qErr) return json({ error: qErr.message }, 500);
  const quote = q as Quote;

  // the same click retried (network drop) → the payment it already made, whatever the quote says now
  const { data: same } = await db.from("payments").select("*").eq("payer_account_id", user.id).eq("idempotency_key", key).maybeSingle();
  if (same) return session(same, quote);

  if (!quote.ok) return json({ error: quote.reason ?? "not_found" }, QUOTE_STATUS[quote.reason ?? "not_found"] ?? 400);

  // an open payment for this bill: reuse it if the amount still matches, otherwise cancel it
  const { data: open } = await db.from("payments").select("*").eq("payer_account_id", user.id).eq(refColumn[kind], body.ref).eq("status", "requires_payment");
  for (const p of open ?? []) {
    if (p.amount_cents === quote.amountCents && p.application_fee_cents === quote.applicationFeeCents && p.stripe_account_id === quote.sellerConnectedAccount) return session(p, quote);
    await stripe.paymentIntents.cancel(p.id, {}, { stripeAccount: p.stripe_account_id }).catch(() => undefined);
    await db.from("payments").update({ status: "canceled" }).eq("id", p.id).eq("status", "requires_payment");
  }

  const acct = quote.sellerConnectedAccount!;
  let pi: Stripe.PaymentIntent;
  try {
    pi = await stripe.paymentIntents.create(
      {
        amount: quote.amountCents,
        currency: "usd",
        ...(quote.applicationFeeCents > 0 ? { application_fee_amount: quote.applicationFeeCents } : {}), // circle shipping is pass-through (fee 0)
        automatic_payment_methods: { enabled: true },
        description: `Auctum ${kind} ${body.ref}`,
        metadata: { supabase_payment_kind: kind, ref_id: body.ref!, payer: user.id, seller: quote.sellerAccountId },
      },
      { stripeAccount: acct, idempotencyKey: `pi-${user.id}-${key}` },
    );
  } catch (e) {
    return json({ error: `stripe_error: ${(e as Error).message}` }, 502);
  }

  const row = {
    id: pi.id,
    kind,
    [refColumn[kind]]: body.ref,
    sales_order_id: null as string | null,
    payer_account_id: user.id,
    seller_account_id: quote.sellerAccountId,
    stripe_account_id: acct,
    amount_cents: quote.amountCents,
    fee_cents: quote.feeCents,
    margin_cents: quote.marginCents,
    take_cents: quote.takeCents,
    application_fee_cents: quote.applicationFeeCents,
    idempotency_key: key,
    metadata: { quote },
  };
  if (kind === "invoice") row.sales_order_id = (await db.from("invoices").select("order_id").eq("id", body.ref).maybeSingle()).data?.order_id ?? null;
  const { error } = await db.from("payments").insert(row);
  if (error) {
    if (error.code === "23505") {
      const { data: raced } = await db.from("payments").select("*").eq("payer_account_id", user.id).eq("idempotency_key", key).maybeSingle();
      if (raced) return session(raced, quote);
    }
    return json({ error: `could_not_store_payment: ${error.message}` }, 500);
  }
  return session(row, quote, pi.client_secret);
});
