// POST { plan_code, origin?, locations? } -> { url } — Stripe Checkout for a subscription plan.
// Shop plans are priced per location (quantity, adjustable in Checkout). Founding plans close at seat_limit.
import { admin, allowedOrigin, corsHeaders, ensureCustomer, json, stripeOrNull, userFromRequest } from "../_shared/billing.ts";
import { loadSettings } from "../_shared/settings.ts";

Deno.serve(async (req) => {
  await loadSettings();
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const user = await userFromRequest(req);
  if (!user) return json({ error: "sign_in_required" }, 401);

  let body: { plan_code?: string; origin?: string; locations?: number };
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  const db = admin();
  const { data: plan } = await db.from("billing_plans").select("code, persona_tier, amount_cents, stripe_price_id, active, seat_limit").eq("code", body.plan_code ?? "").maybeSingle();
  if (!plan || !plan.active) return json({ error: "unknown_plan" }, 400);
  if (plan.amount_cents === 0) return json({ error: "free_plan_needs_no_checkout" }, 400);

  const stripe = stripeOrNull();
  if (!stripe || !plan.stripe_price_id) return json({ error: "billing_not_configured" }, 503);

  // one live subscription per persona tier: upgrades/downgrades go through the portal
  const { data: existing } = await db
    .from("billing_subscriptions")
    .select("id, plan_code, status, billing_plans!inner(persona_tier)")
    .eq("user_id", user.id)
    .in("status", ["active", "trialing", "past_due"])
    .eq("billing_plans.persona_tier", plan.persona_tier);
  if (existing && existing.length) return json({ error: "already_subscribed", plan_code: existing[0].plan_code }, 409);

  // founding seats are limited: count every subscription that has held the plan
  if (plan.seat_limit) {
    const { count } = await db.from("billing_subscriptions").select("id", { count: "exact", head: true }).eq("plan_code", plan.code);
    if ((count ?? 0) >= plan.seat_limit) return json({ error: "founding_full" }, 409);
  }

  // the catalog is the price truth: never charge a Stripe price whose amount differs from it
  const price = await stripe.prices.retrieve(plan.stripe_price_id);
  if (!price.active || price.unit_amount !== plan.amount_cents || price.currency !== "usd") return json({ error: "price_mismatch" }, 503);
  const perLocation = plan.persona_tier === "shop";
  const locations = perLocation ? Math.max(1, Math.min(Math.floor(Number(body.locations) || 1), 99)) : 1;

  const customer = await ensureCustomer(stripe, user.id, user.email);
  const origin = allowedOrigin(body.origin ?? req.headers.get("origin"));
  // partner program: a referred account (pending referral, no discount yet) gets the referee discount on its first
  // month via a once-duration coupon. Stripe Checkout cannot combine `discounts` with promotion codes.
  let coupon: string | null = null;
  let discountPct: number | null = null;
  const { data: ref } = await db.from("partner_referrals").select("id, referee_discount_at").eq("referee_user_id", user.id).eq("status", "pending").maybeSingle();
  if (ref && !ref.referee_discount_at) {
    const { data: terms } = await db.from("partner_program_settings").select("referee_discount_pct, referee_discount_months, stripe_coupon_id").eq("id", true).maybeSingle();
    if (terms?.referee_discount_pct) {
      discountPct = terms.referee_discount_pct as number;
      coupon = (terms.stripe_coupon_id as string | null) ?? null;
      if (!coupon) {
        const months = (terms.referee_discount_months as number) ?? 1;
        const c = await stripe.coupons.create({
          percent_off: discountPct,
          ...(months > 1 ? { duration: "repeating" as const, duration_in_months: months } : { duration: "once" as const }),
          name: `AUCTUM referral ${discountPct}% off`,
          metadata: { source: "partner_program" },
        });
        coupon = c.id;
        await db.from("partner_program_settings").update({ stripe_coupon_id: coupon }).eq("id", true);
      }
    }
  }

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer,
    client_reference_id: user.id,
    line_items: [{ price: plan.stripe_price_id, quantity: locations, ...(perLocation ? { adjustable_quantity: { enabled: true, minimum: 1, maximum: 99 } } : {}) }],
    ...(coupon ? { discounts: [{ coupon }] } : { allow_promotion_codes: true }),
    subscription_data: { metadata: { supabase_user_id: user.id, plan_code: plan.code } },
    success_url: `${origin}/account?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/account?checkout=cancelled`,
  });
  if (coupon && discountPct) await db.rpc("partner_record_discount", { p_user: user.id, p_pct: discountPct, p_coupon: coupon });
  return json({ url: session.url });
});
