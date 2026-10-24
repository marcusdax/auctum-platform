// Stripe Connect webhook for the payments rail. Register as a CONNECT endpoint (events from connected
// accounts) with: payment_intent.succeeded, payment_intent.processing, payment_intent.payment_failed,
// charge.refunded, charge.dispute.created, charge.dispute.closed, account.updated, payout.paid, payout.failed.
// Deployed with verify_jwt = false; the Stripe signature (STRIPE_CONNECT_WEBHOOK_SECRET) is verified instead.
// Idempotency follows stripe-webhook's billing_events pattern verbatim, on payment_events.
// Sellers' own (non-Auctum) payments on their accounts arrive here too and are acknowledged and ignored:
// only PaymentIntents carrying our metadata are handled.
import Stripe from "npm:stripe@17.7.0";
import { accountStatus, admin, json, paymentsStripe } from "../_shared/payments.ts";
import { loadSettings, setting } from "../_shared/settings.ts";

const cryptoProvider = Stripe.createSubtleCryptoProvider();
const verifier = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "sk_unconfigured", { apiVersion: "2025-02-24.acacia" });

const piId = (x: string | Stripe.PaymentIntent | null) => (typeof x === "string" ? x : x?.id ?? null);

async function rpc(name: string, args: Record<string, unknown>) {
  const { data, error } = await admin().rpc(name, args);
  if (error) throw new Error(`${name}: ${error.message}`);
  return data;
}

Deno.serve(async (req) => {
  await loadSettings();
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const secret = setting("STRIPE_CONNECT_WEBHOOK_SECRET");
  const signature = req.headers.get("Stripe-Signature");
  if (!secret || !signature) return json({ error: "webhook_not_configured_or_unsigned" }, 400);

  const body = await req.text();
  let event: Stripe.Event;
  try {
    event = await verifier.webhooks.constructEventAsync(body, signature, secret, undefined, cryptoProvider);
  } catch (e) {
    return json({ error: `signature_verification_failed: ${(e as Error).message}` }, 400);
  }

  const db = admin();
  const { error: dupError } = await db.from("payment_events").insert({ id: event.id, type: event.type, livemode: event.livemode });
  if (dupError) {
    if (dupError.code === "23505") return json({ received: true, duplicate: true });
    return json({ error: dupError.message }, 500);
  }

  try {
    switch (event.type) {
      case "payment_intent.succeeded":
      case "payment_intent.processing":
      case "payment_intent.payment_failed": {
        const pi = event.data.object as Stripe.PaymentIntent;
        if (!pi.metadata?.supabase_payment_kind) break; // not an Auctum payment
        if (event.type === "payment_intent.succeeded") await rpc("settle_payment", { p_payment_id: pi.id });
        else if (event.type === "payment_intent.processing")
          await db.from("payments").update({ status: "processing" }).eq("id", pi.id).eq("status", "requires_payment");
        else await rpc("fail_payment", { p_payment_id: pi.id, p_error: pi.last_payment_error?.message ?? "payment failed" });
        break;
      }
      case "charge.refunded": {
        const ch = event.data.object as Stripe.Charge;
        const id = piId(ch.payment_intent as string | Stripe.PaymentIntent | null);
        if (!id) break;
        const r = (await rpc("refund_payment", { p_payment_id: id, p_amount_refunded_cents: ch.amount_refunded })) as { reversalCents: number };
        // hand Auctum's take back with the refund, so the fee ledger and the money agree
        const fee = typeof ch.application_fee === "string" ? ch.application_fee : ch.application_fee?.id;
        if (r?.reversalCents > 0 && fee) {
          const stripe = paymentsStripe();
          if (!stripe) throw new Error("STRIPE_SECRET_KEY missing — cannot refund the application fee");
          await stripe.applicationFees.createRefund(fee, { amount: r.reversalCents }, { idempotencyKey: `fee-refund-${event.id}` });
        }
        break;
      }
      case "charge.dispute.created":
      case "charge.dispute.closed": {
        const d = event.data.object as Stripe.Dispute;
        const id = piId(d.payment_intent as string | Stripe.PaymentIntent | null);
        if (!id) break;
        const outcome = event.type === "charge.dispute.created" ? "open" : d.status === "won" ? "won" : d.status === "lost" ? "lost" : null;
        if (outcome) await rpc("dispute_payment", { p_payment_id: id, p_outcome: outcome });
        break;
      }
      case "account.updated": {
        const a = event.data.object as Stripe.Account;
        await db.from("connected_accounts").update({
          charges_enabled: a.charges_enabled, payouts_enabled: a.payouts_enabled, details_submitted: a.details_submitted,
          status: accountStatus(a), updated_at: new Date().toISOString(),
          ...(a.charges_enabled ? { onboarded_at: new Date().toISOString() } : {}),
        }).eq("stripe_account_id", a.id);
        break;
      }
      case "payout.paid":
      case "payout.failed": {
        const p = event.data.object as Stripe.Payout;
        if (!event.account) break;
        await rpc("sync_payout", {
          p_account: event.account, p_id: p.id, p_amount: p.amount, p_currency: p.currency, p_status: p.status,
          p_arrival: p.arrival_date ? new Date(p.arrival_date * 1000).toISOString().slice(0, 10) : null, p_failure: p.failure_message ?? null,
        });
        break;
      }
      default:
        break;
    }
  } catch (e) {
    await db.from("payment_events").delete().eq("id", event.id);
    return json({ error: (e as Error).message }, 500);
  }
  return json({ received: true });
});
