// platform-check — for platform admins: which integration keys the server functions actually use,
// and from where (a function secret set with `supabase secrets set`, or the Settings page / Vault).
// Never returns a value.
import { admin, corsHeaders, json, userFromRequest } from "../_shared/billing.ts";
import { loadSettings, setting } from "../_shared/settings.ts";

const NAMES = [
  "GEMINI_API_KEY", "GEMINI_MODEL",
  "ANTHROPIC_API_KEY", "COPARTNER_DAILY_LIMIT",
  "FALLBACK_AI_API_KEY", "FALLBACK_AI_PROVIDER", "FALLBACK_AI_MODEL",
  "KDENSE_AGUI_ENDPOINT", "KDENSE_API_KEY",
  "MASTERNEX_MCP_ENDPOINT", "MASTERNEX_API_KEY",
  "TRACES_NT_ENDPOINT", "TRACES_NT_API_KEY",
  "EMAIL_PROVIDER", "RESEND_API_KEY", "POSTMARK_SERVER_TOKEN", "EMAIL_FROM",
  "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET",
  "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "SITE_URL",
  "CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_STREAM_TOKEN",
  "SUNRA_KEY",
  "SENTINEL_HUB_CLIENT_ID", "SENTINEL_HUB_CLIENT_SECRET",
  "GFW_API_KEY",
];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const user = await userFromRequest(req);
  if (!user) return json({ error: "sign in" }, 401);
  const { data: row } = await admin().from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (!row) return json({ error: "platform admins only" }, 403);
  await loadSettings();
  const keys = Object.fromEntries(NAMES.map((n) => [n, Deno.env.get(n) ? "function secret" : setting(n) ? "settings" : null]));
  const email = setting("EMAIL_PROVIDER") === "log" ? "log (development — nothing is delivered)" : setting("RESEND_API_KEY") || setting("POSTMARK_SERVER_TOKEN") ? "ready" : "not configured — emails wait in the queue";
  const hasGemini = Boolean(setting("GEMINI_API_KEY"));
  const hasClaude = Boolean(setting("ANTHROPIC_API_KEY"));
  const hasFallback = Boolean(setting("FALLBACK_AI_API_KEY"));
  const hasKdense = Boolean(setting("KDENSE_AGUI_ENDPOINT"));
  return json({
    keys,
    services: {
      gemini: hasGemini ? "ready" : "off",
      copartner: hasClaude ? "ready" : hasGemini ? "ready (gemini)" : hasFallback ? "backup model only" : "off",
      kdense: hasKdense ? "ready" : hasGemini ? "ready (gemini)" : hasClaude || hasFallback ? "ready (fallback ai)" : "off",
      masternex: setting("MASTERNEX_MCP_ENDPOINT") ? "ready" : "local fallback",
      traces_nt: setting("TRACES_NT_ENDPOINT") && setting("TRACES_NT_API_KEY") ? "ready" : "sandbox",
      email,
      stripe: setting("STRIPE_SECRET_KEY") && setting("STRIPE_WEBHOOK_SECRET") ? "ready" : setting("STRIPE_SECRET_KEY") ? "webhook secret missing" : "off",
      google_reviews: setting("GOOGLE_CLIENT_ID") && setting("GOOGLE_CLIENT_SECRET") ? "ready" : "off",
      video: setting("CLOUDFLARE_ACCOUNT_ID") && setting("CLOUDFLARE_STREAM_TOKEN") ? "ready" : "off",
      aiBackgrounds: setting("SUNRA_KEY") ? "ready" : "off",
      satellite_ndvi: setting("SENTINEL_HUB_CLIENT_ID") && setting("SENTINEL_HUB_CLIENT_SECRET") ? "ready" : "off",
      forest_screen: setting("GFW_API_KEY") ? "ready" : "off",
    },
  });
});
