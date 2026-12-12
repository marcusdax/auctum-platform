// Flavor Foundry Phase 5 — POST { fundingId } -> { clientSecret, amountCents, publishableKey, mode: "test" }
// STRIPE TEST MODE ONLY, SWITCHED OFF BY DEFAULT. NOT DEPLOYED: it ships in the repo so legal and Stripe can review it.
//
// What it does: creates ONE PaymentIntent on the PLATFORM account (no Connect, no destination): AUCTUM holds the funds. The
// farmer's money is later released by separate, milestone-by-milestone payouts through the Phase 4 rails — never by a Stripe
// transfer made here. The amount comes verbatim from the lot_funding row that start_lot_funding wrote (the quote), never from
// the request. The card path is a card PaymentIntent; the bank-transfer path (large lots) is designed in SQL and docs but returns 501 here until a Stripe Customer flow is built.
//
// Refuses unless ALL hold: the LOT_FUNDING_ENABLED switch is on; the caller is the roaster on that funding; the Stripe secret
// key is a TEST key (sk_test_ / rk_test_). A live key is refused outright — this function has no live path.
// The webhook that settles the funding (calls the service-role RPC settle_lot_funding) is NOT built yet; see docs/ops-manual.md.
import { admin, corsHeaders, json, userFromRequest } from "../_shared/payments.ts";
import { paymentsStripe, asCaller } from "../_shared/payments.ts";
import { loadSettings, setting } from "../_shared/settings.ts";

/** Same rule as src/lib/lotFunding.ts stripeKeyRefusal (a test asserts they agree). */
export function stripeKeyRefusal(key: string | undefined | null): string | null {
  if (!key) return "No Stripe key is set.";
  if (key.startsWith("sk_live_") || key.startsWith("rk_live_")) return "Live Stripe keys are refused: funding is test mode only until legal + Stripe sign-off.";
  if (!key.startsWith("sk_test_") && !key.startsWith("rk_test_")) return "Not a Stripe test key.";
  return null;
}

Deno.serve(async (req) => {
  await loadSettings();
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const user = await userFromRequest(req);
  if (!user) return json({ error: "sign_in_required" }, 401);
  if (setting("LOT_FUNDING_ENABLED") !== "true") return json({ error: "lot_funding_off", message: "Lot funding is not switched on. It needs legal and Stripe sign-off first." }, 503);
  const refusal = stripeKeyRefusal(setting("STRIPE_SECRET_KEY"));
  if (refusal) return json({ error: "test_mode_only", message: refusal }, 503);

  let body: { fundingId?: string };
  try { body = await req.json(); } catch { return json({ error: "invalid_request" }, 400); }
  const id = body.fundingId;
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "invalid_request" }, 400);

  const db = admin();
  const { data: f } = await db.from("lot_funding").select("id, roaster_account_id, status, method, total_charge_cents, mode, stripe_payment_intent").eq("id", id).maybeSingle();
  if (!f || f.roaster_account_id !== user.id) return json({ error: "not_found" }, 404);
  if (f.mode !== "test") return json({ error: "test_mode_only" }, 503);
  if (f.status !== "awaiting_payment" && f.status !== "awaiting_transfer") return json({ error: "not_awaiting_payment" }, 409);
  // the caller's own view must also load (RLS-style proof they are a party)
  const { error: viewErr } = await asCaller(req).rpc("lot_funding_view", { p_lot: (await db.from("lot_funding").select("custom_lot_id").eq("id", id).single()).data?.custom_lot_id });
  if (viewErr) return json({ error: "not_found" }, 404);

  // Bank transfer (large lots) needs a Stripe Customer with a customer_balance funding instruction. Not built; legal/Stripe to confirm first.
  if (f.method === "bank_transfer") return json({ error: "bank_transfer_not_built", message: "Bank-transfer funding is designed but not built yet." }, 501);

  const stripe = paymentsStripe();
  const publishableKey = setting("STRIPE_PUBLISHABLE_KEY");
  if (!stripe || !publishableKey || !publishableKey.startsWith("pk_test_")) return json({ error: "payments_not_configured" }, 503);

  const intent = await stripe.paymentIntents.create(
    {
      amount: f.total_charge_cents,
      currency: "usd",
      transfer_group: `lot_${f.id}`,
      metadata: { lot_funding_id: f.id, mode: "test" },
      automatic_payment_methods: { enabled: true },
    },
    { idempotencyKey: `lot-funding-${f.id}` },
  );
  await db.from("lot_funding").update({ stripe_payment_intent: intent.id, stripe_transfer_group: `lot_${f.id}` }).eq("id", f.id);
  return json({ clientSecret: intent.client_secret, amountCents: f.total_charge_cents, publishableKey, mode: "test" });
});
