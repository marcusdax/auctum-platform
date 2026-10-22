// POST { origin? } -> { url } — Stripe Customer Portal (change plan, payment method, cancel, invoices).
import { admin, allowedOrigin, corsHeaders, json, stripeOrNull, userFromRequest } from "../_shared/billing.ts";
import { loadSettings } from "../_shared/settings.ts";

Deno.serve(async (req) => {
  await loadSettings();
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const user = await userFromRequest(req);
  if (!user) return json({ error: "sign_in_required" }, 401);

  const stripe = stripeOrNull();
  if (!stripe) return json({ error: "billing_not_configured" }, 503);

  const { data } = await admin().from("billing_customers").select("stripe_customer_id").eq("user_id", user.id).maybeSingle();
  if (!data?.stripe_customer_id) return json({ error: "no_billing_account" }, 404);

  let origin: string | null = null;
  try {
    origin = ((await req.json()) as { origin?: string }).origin ?? null;
  } catch {
    /* body optional */
  }
  const session = await stripe.billingPortal.sessions.create({
    customer: data.stripe_customer_id,
    return_url: `${allowedOrigin(origin ?? req.headers.get("origin"))}/account`,
  });
  return json({ url: session.url });
});
