// Shared helpers for the billing Edge Functions (Deno).
import Stripe from "npm:stripe@17.7.0";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.49.1";
import { setting } from "./settings.ts";

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

/** Stripe client, or null when the operator has not configured billing yet. */
export function stripeOrNull(): Stripe | null {
  const key = setting("STRIPE_SECRET_KEY");
  if (!key) return null;
  return new Stripe(key, { apiVersion: "2025-02-24.acacia", httpClient: Stripe.createFetchHttpClient() });
}

/** Service-role client — bypasses RLS; only ever used server-side. */
export function admin(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** The signed-in user behind the request's JWT, or null. */
export async function userFromRequest(req: Request) {
  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data, error } = await admin().auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

/** Only redirect back to origins the operator allows (SITE_URL, comma-separated). */
export function allowedOrigin(requested: string | null): string {
  const allow = (setting("SITE_URL") ?? "http://localhost:8088").split(",").map((s) => s.trim().replace(/\/$/, ""));
  const r = (requested ?? "").replace(/\/$/, "");
  return allow.includes(r) ? r : allow[0];
}

/** Find or create the Stripe customer for a user. */
export async function ensureCustomer(stripe: Stripe, userId: string, email: string | undefined): Promise<string> {
  const db = admin();
  const { data } = await db.from("billing_customers").select("stripe_customer_id").eq("user_id", userId).maybeSingle();
  if (data?.stripe_customer_id) return data.stripe_customer_id as string;
  const customer = await stripe.customers.create({ email, metadata: { supabase_user_id: userId } });
  const { error } = await db.from("billing_customers").insert({ user_id: userId, stripe_customer_id: customer.id });
  if (error) throw new Error(`could not store customer: ${error.message}`);
  return customer.id;
}
