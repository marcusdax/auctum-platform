// Stripe -> Postgres sync. Configure the endpoint in Stripe with these events:
//   checkout.session.completed, customer.subscription.created|updated|deleted, price.created|updated, invoice.paid
// Deployed with verify_jwt = false (Stripe signs requests; we verify the signature instead).
import Stripe from "npm:stripe@17.7.0";
import { admin, json } from "../_shared/billing.ts";
import { loadSettings, setting } from "../_shared/settings.ts";

const cryptoProvider = Stripe.createSubtleCryptoProvider();
// Signature verification needs no API key; a placeholder keeps the SDK happy when billing is off.
const verifier = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") ?? "sk_unconfigured", { apiVersion: "2025-02-24.acacia" });

const ts = (s: number | null | undefined) => (s ? new Date(s * 1000).toISOString() : null);

async function planCodeFor(priceId: string | null, ...hints: (string | null | undefined)[]): Promise<string | null> {
  const db = admin();
  if (priceId) {
    const { data } = await db.from("billing_plans").select("code").eq("stripe_price_id", priceId).maybeSingle();
    if (data?.code) return data.code as string;
  }
  for (const h of hints) {
    if (!h) continue;
    const { data } = await db.from("billing_plans").select("code").eq("code", h).maybeSingle();
    if (data?.code) return data.code as string;
  }
  return null;
}

async function userForCustomer(customerId: string, metaUser?: string | null): Promise<string | null> {
  const db = admin();
  const { data } = await db.from("billing_customers").select("user_id").eq("stripe_customer_id", customerId).maybeSingle();
  if (data?.user_id) return data.user_id as string;
  if (metaUser) {
    await db.from("billing_customers").upsert({ user_id: metaUser, stripe_customer_id: customerId }, { onConflict: "user_id" });
    return metaUser;
  }
  return null;
}

// Circles phase 1 fraud hook: record a hash of the paying card's Stripe fingerprint (never the raw value) so a card
// reused across referred accounts holds the referral for admin review. Best effort; never blocks the invoice mirror.
async function recordCardFingerprint(inv: Stripe.Invoice, userId: string) {
  try {
    const key = Deno.env.get("STRIPE_SECRET_KEY");
    const anyInv = inv as unknown as { payment_intent?: string | { id: string } | null };
    const piId = typeof anyInv.payment_intent === "string" ? anyInv.payment_intent : anyInv.payment_intent?.id;
    if (!key || !piId) return;
    const stripe = new Stripe(key, { apiVersion: "2025-02-24.acacia" });
    const pi = await stripe.paymentIntents.retrieve(piId, { expand: ["latest_charge"] });
    const charge = pi.latest_charge as Stripe.Charge | null;
    const fp = charge && typeof charge !== "string" ? charge.payment_method_details?.card?.fingerprint : null;
    if (!fp) return;
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`auctum-circles:${fp}`));
    const hash = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
    await admin().rpc("circle_record_fingerprint", { p_user: userId, p_kind: "card", p_hash: hash });
  } catch (_e) {
    // fingerprinting is advisory; admins can still review referrals by hand
  }
}

async function syncSubscription(sub: Stripe.Subscription) {
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  const userId = await userForCustomer(customerId, sub.metadata?.supabase_user_id);
  if (!userId) throw new Error(`no user for customer ${customerId}`);
  const item = sub.items?.data?.[0];
  const price = item?.price;
  const planCode = await planCodeFor(price?.id ?? null, price?.metadata?.plan_code, sub.metadata?.plan_code);
  // API versions >= 2025-03 moved period bounds onto the item; support both shapes
  const anyItem = item as unknown as { current_period_start?: number; current_period_end?: number } | undefined;
  const anySub = sub as unknown as { current_period_start?: number; current_period_end?: number };
  const { error } = await admin()
    .from("billing_subscriptions")
    .upsert({
      id: sub.id,
      user_id: userId,
      plan_code: planCode,
      stripe_price_id: price?.id ?? null,
      status: sub.status,
      quantity: item?.quantity ?? 1,
      cancel_at_period_end: sub.cancel_at_period_end,
      current_period_start: ts(anyItem?.current_period_start ?? anySub.current_period_start),
      current_period_end: ts(anyItem?.current_period_end ?? anySub.current_period_end),
      canceled_at: ts(sub.canceled_at),
      ended_at: ts(sub.ended_at),
      trial_end: ts(sub.trial_end),
      metadata: sub.metadata ?? {},
      updated_at: new Date().toISOString(),
    });
  if (error) throw new Error(`subscription upsert failed: ${error.message}`);
}

Deno.serve(async (req) => {
  await loadSettings();
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const secret = setting("STRIPE_WEBHOOK_SECRET");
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
  // idempotency: Stripe retries; process each event id once
  const { error: dupError } = await db.from("billing_events").insert({ id: event.id, type: event.type });
  if (dupError) {
    if (dupError.code === "23505") return json({ received: true, duplicate: true });
    return json({ error: dupError.message }, 500);
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const s = event.data.object as Stripe.Checkout.Session;
        if (s.mode === "subscription" && s.customer && s.client_reference_id) {
          const customerId = typeof s.customer === "string" ? s.customer : s.customer.id;
          await db.from("billing_customers").upsert({ user_id: s.client_reference_id, stripe_customer_id: customerId }, { onConflict: "user_id" });
          if (s.subscription && typeof s.subscription !== "string") await syncSubscription(s.subscription);
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await syncSubscription(event.data.object as Stripe.Subscription);
        break;
      case "invoice.paid": {
        // paid-invoice mirror: the partner program qualifies a referral on the referred account's 2nd paid invoice
        const inv = event.data.object as Stripe.Invoice;
        if (!inv.id || !inv.customer) break;
        const customerId = typeof inv.customer === "string" ? inv.customer : inv.customer.id;
        const userId = await userForCustomer(customerId);
        if (!userId) break;
        const line = inv.lines?.data?.[0] as unknown as { price?: { id?: string; metadata?: Record<string, string> }; quantity?: number } | undefined;
        const anyInv = inv as unknown as { subscription?: string | { id: string } | null };
        const subId = typeof anyInv.subscription === "string" ? anyInv.subscription : anyInv.subscription?.id ?? null;
        const planCode = await planCodeFor(line?.price?.id ?? null, line?.price?.metadata?.plan_code);
        await recordCardFingerprint(inv, userId); // before the mirror insert, so qualification sees any hold
        const { error } = await db.from("billing_invoices").upsert(
          { id: inv.id, user_id: userId, subscription_id: subId, plan_code: planCode, quantity: line?.quantity ?? 1, amount_paid_cents: inv.amount_paid ?? 0, paid_at: ts(inv.status_transitions?.paid_at) ?? new Date().toISOString() },
          { onConflict: "id", ignoreDuplicates: true },
        );
        if (error) throw new Error(`invoice upsert failed: ${error.message}`);
        break;
      }
      case "price.created":
      case "price.updated": {
        const p = event.data.object as Stripe.Price;
        const code = p.metadata?.plan_code;
        if (code && p.active && p.recurring) {
          await db.from("billing_plans").update({ stripe_price_id: p.id, updated_at: new Date().toISOString() }).eq("code", code);
        }
        break;
      }
      default:
        break; // other events are acknowledged and ignored
    }
  } catch (e) {
    // let Stripe retry: forget the event id so the retry is processed
    await db.from("billing_events").delete().eq("id", event.id);
    return json({ error: (e as Error).message }, 500);
  }
  return json({ received: true });
});
