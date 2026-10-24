// POST { origin? } -> { url, expiresAt } | { status } — Stripe Connect onboarding for a seller.
// Roasters and shops get their own Stripe account (Stripe-dashboard type: they own refunds, disputes and
// payouts) through an Account Link. Farmers and consumers never need one (creed): 403.
// The take rate is snapshotted when the account row is created (founding window → FOUNDING_TAKE_PCT).
// Pattern: stripe/stripe-connect-rocketrides (MIT) — Account Links with refresh/return URLs.
import { accountStatus, admin, allowedOrigin, asCaller, corsHeaders, json, paymentsStripe, userFromRequest } from "../_shared/payments.ts";
import { loadSettings } from "../_shared/settings.ts";

Deno.serve(async (req) => {
  await loadSettings();
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const user = await userFromRequest(req);
  if (!user) return json({ error: "sign_in_required" }, 401);
  let body: { origin?: string } = {};
  try {
    body = await req.json();
  } catch {
    /* origin is optional */
  }

  const db = admin();
  const { data: account } = await db.from("accounts").select("persona_tier").eq("user_id", user.id).maybeSingle();
  if (!account || account.persona_tier === "farmer" || account.persona_tier === "consumer") return json({ error: "farmers_consumers_exempt" }, 403);

  const stripe = paymentsStripe();
  if (!stripe) return json({ error: "payments_not_configured" }, 503);

  const status = async () => (await asCaller(req).rpc("connect_status")).data;
  const { data: row } = await db.from("connected_accounts").select("stripe_account_id, charges_enabled").eq("user_id", user.id).maybeSingle();

  let acct = row?.stripe_account_id as string | null | undefined;
  if (acct) {
    // returning from Stripe: sync now rather than waiting for account.updated
    const a = await stripe.accounts.retrieve(acct);
    await db.from("connected_accounts").update({
      charges_enabled: a.charges_enabled, payouts_enabled: a.payouts_enabled, details_submitted: a.details_submitted,
      status: accountStatus(a), onboarded_at: a.charges_enabled ? new Date().toISOString() : null, updated_at: new Date().toISOString(),
    }).eq("user_id", user.id);
    if (a.charges_enabled) return json({ status: await status() });
  } else {
    const a = await stripe.accounts.create(
      {
        controller: { stripe_dashboard: { type: "full" }, fees: { payer: "account" }, losses: { payments: "stripe" }, requirement_collection: "stripe" },
        email: user.email,
        metadata: { supabase_user_id: user.id },
      },
      { idempotencyKey: `connect-account-${user.id}` },
    );
    acct = a.id;
    const founding = (await db.rpc("payment_param", { p_name: "FOUNDING_WINDOW_OPEN" })).data === "true";
    const take = (await db.rpc("payment_num", { p_name: founding ? "FOUNDING_TAKE_PCT" : "MARKETPLACE_TAKE_PCT" })).data;
    const { error } = await db.from("connected_accounts").upsert(
      { user_id: user.id, stripe_account_id: acct, status: "onboarding", take_pct: take, founding_member: founding },
      { onConflict: "user_id" },
    );
    if (error) return json({ error: `could_not_store_account: ${error.message}` }, 500);
  }

  const origin = allowedOrigin(body.origin ?? req.headers.get("origin"));
  const link = await stripe.accountLinks.create({
    account: acct!,
    type: "account_onboarding",
    refresh_url: `${origin}/app/settings?section=paid&connect=refresh`,
    return_url: `${origin}/app/settings?section=paid&connect=return`,
  });
  return json({ url: link.url, expiresAt: link.expires_at });
});
