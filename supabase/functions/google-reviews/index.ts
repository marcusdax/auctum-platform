// google-reviews — pulls a shop's Google Business Profile reviews into Auctum.
//
//   POST {action:"connect", code, redirectUri, location}   signed-in shop: exchange the OAuth code
//        (scope business.manage, access_type=offline) for a refresh token, store it server-side
//        (google_tokens: no client can read it), then sync once.
//   POST {action:"sync"}       signed-in shop: pull now.
//   POST {action:"disconnect"} signed-in shop: forget the token.
//   POST {action:"sync_all"}   service role (pg_cron every 6 h): every connection with auto_sync.
//
// Every write goes through public.import_google_reviews (dedupes on Google's review id per account).
// Secrets: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET. Without them the function answers 503 "not
// configured" and nothing is stored. GOOGLE_OAUTH_TOKEN_URL / GOOGLE_BUSINESS_API_BASE exist only
// so a local test can point at a mock; leave them unset in production.
import { createClient } from "npm:@supabase/supabase-js@2.49.1";
import { admin, corsHeaders, json, userFromRequest } from "../_shared/billing.ts";
import { loadSettings, setting } from "../_shared/settings.ts";

const TOKEN_URL = Deno.env.get("GOOGLE_OAUTH_TOKEN_URL") ?? "https://oauth2.googleapis.com/token";
const API = (Deno.env.get("GOOGLE_BUSINESS_API_BASE") ?? "https://mybusiness.googleapis.com").replace(/\/$/, "");
const STARS: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
const LOCATION = /^accounts\/[0-9]+\/locations\/[0-9]+$/;

type Db = ReturnType<typeof admin>;

function configured() {
  const id = setting("GOOGLE_CLIENT_ID");
  const secret = setting("GOOGLE_CLIENT_SECRET");
  return id && secret ? { id, secret } : null;
}

async function token(params: Record<string, string>): Promise<Record<string, unknown>> {
  const r = await fetch(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(params) });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`google token: ${(body as { error_description?: string; error?: string }).error_description ?? (body as { error?: string }).error ?? r.status}`);
  return body as Record<string, unknown>;
}

async function syncAccount(db: Db, accountId: string): Promise<Record<string, unknown>> {
  const creds = configured()!;
  const [{ data: conn }, { data: tok }] = await Promise.all([
    db.from("google_connections").select("location_name,status").eq("account_id", accountId).maybeSingle(),
    db.from("google_tokens").select("refresh_token").eq("account_id", accountId).maybeSingle(),
  ]);
  if (!conn?.location_name || !tok?.refresh_token) throw new Error("not connected — connect Google and name the location first");
  try {
    const t = await token({ grant_type: "refresh_token", refresh_token: tok.refresh_token, client_id: creds.id, client_secret: creds.secret });
    const access = String(t.access_token ?? "");
    const reviews: Record<string, unknown>[] = [];
    let page = "";
    for (let i = 0; i < 10; i++) {
      const url = `${API}/v4/${conn.location_name}/reviews?pageSize=50${page ? `&pageToken=${encodeURIComponent(page)}` : ""}`;
      const r = await fetch(url, { headers: { Authorization: `Bearer ${access}` } });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(`google reviews: ${(body as { error?: { message?: string } }).error?.message ?? r.status}`);
      for (const x of ((body as { reviews?: Record<string, unknown>[] }).reviews ?? [])) {
        reviews.push({
          reviewId: x.reviewId,
          author: (x.reviewer as { displayName?: string } | undefined)?.displayName ?? "",
          rating: STARS[String(x.starRating)] ?? null,
          text: x.comment ?? "",
          createTime: x.createTime ?? null,
        });
      }
      page = String((body as { nextPageToken?: string }).nextPageToken ?? "");
      if (!page) break;
    }
    const { data, error } = await db.rpc("import_google_reviews", { p_account: accountId, p_reviews: reviews });
    if (error) throw new Error(error.message);
    return { fetched: reviews.length, ...(data as Record<string, unknown>) };
  } catch (e) {
    const msg = (e as Error).message.slice(0, 300);
    await db.from("google_connections").update({ status: /invalid_grant|revoked/i.test(msg) ? "revoked" : "error", last_error: msg }).eq("account_id", accountId);
    throw e;
  }
}

Deno.serve(async (req) => {
  await loadSettings();
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const body = (await req.json().catch(() => ({}))) as { action?: string; code?: string; redirectUri?: string; location?: string };
  const db = admin();
  const creds = configured();
  const bearer = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const service = !!bearer && bearer === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (body.action === "sync_all") {
    if (!service) return json({ error: "service role only" }, 403);
    if (!creds) return json({ error: "google not configured", configured: false }, 503);
    const { data } = await db.from("google_connections").select("account_id").eq("auto_sync", true).in("status", ["connected", "error"]);
    const results: Record<string, unknown>[] = [];
    for (const c of data ?? []) {
      try {
        results.push({ account: c.account_id, ...(await syncAccount(db, c.account_id)) });
      } catch (e) {
        results.push({ account: c.account_id, error: (e as Error).message });
      }
    }
    return json({ accounts: results.length, results });
  }

  const user = await userFromRequest(req);
  if (!user) return json({ error: "sign in" }, 401);
  // plan check as the caller (has_feature reads auth.uid())
  const asUser = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: `Bearer ${bearer}` } }, auth: { persistSession: false } });
  const { data: plan } = await asUser.rpc("has_feature", { feature: "tool:review-aggregation" });
  if (plan !== true) return json({ error: "review aggregation is part of Shop Pro" }, 403);
  if (!creds) return json({ error: "Google sync is not configured on this server yet (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET). Import an export file instead.", configured: false }, 503);

  if (body.action === "connect") {
    if (!body.code || !body.redirectUri) return json({ error: "code and redirectUri required" }, 400);
    if (!body.location || !LOCATION.test(body.location)) return json({ error: "location must look like accounts/123/locations/456" }, 400);
    let t: Record<string, unknown>;
    try {
      t = await token({ grant_type: "authorization_code", code: body.code, redirect_uri: body.redirectUri, client_id: creds.id, client_secret: creds.secret });
    } catch (e) {
      return json({ error: (e as Error).message }, 400);
    }
    if (!t.refresh_token) return json({ error: "Google returned no refresh token — reconnect with access_type=offline&prompt=consent" }, 400);
    await db.from("google_tokens").upsert({ account_id: user.id, refresh_token: String(t.refresh_token), scope: String(t.scope ?? ""), updated_at: new Date().toISOString() });
    await db.from("google_connections").upsert({ account_id: user.id, location_name: body.location, status: "connected", connected_at: new Date().toISOString(), last_error: null, google_email: null });
    try {
      return json({ connected: true, ...(await syncAccount(db, user.id)) });
    } catch (e) {
      return json({ connected: true, error: (e as Error).message }, 502);
    }
  }
  if (body.action === "sync") {
    try {
      return json(await syncAccount(db, user.id));
    } catch (e) {
      return json({ error: (e as Error).message }, 502);
    }
  }
  if (body.action === "disconnect") {
    await db.from("google_tokens").delete().eq("account_id", user.id);
    await db.from("google_connections").update({ status: "revoked" }).eq("account_id", user.id);
    return json({ disconnected: true });
  }
  return json({ error: "unknown action" }, 400);
});
