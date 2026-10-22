// email-worker — delivers queued mail (opt-in confirmations, campaigns, automation
// steps, receipts, notifications). Run every minute by pg_cron + pg_net
// (public.schedule_email_worker()), and poked by the app right after a send.
// Idempotent: rows are claimed with SKIP LOCKED; a failed send retries 3 times.
import { admin, corsHeaders, json } from "../_shared/billing.ts";
import { compose, deliver, provider } from "../_shared/email.ts";
import { loadSettings } from "../_shared/settings.ts";

function roleOf(req: Request): string | null {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload.role ?? null;
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  await loadSettings();
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  // the gateway has verified the JWT; only signed-in members and the scheduler may run the worker
  const role = roleOf(req);
  if (role !== "service_role" && role !== "authenticated") return json({ error: "forbidden" }, 403);

  // no provider configured: leave the queue untouched rather than mark mail "sent" that never left
  if (!provider()) {
    return json({ error: "email is not configured on this server yet (EMAIL_PROVIDER + RESEND_API_KEY or POSTMARK_SERVER_TOKEN) — messages stay queued", configured: false }, 503);
  }

  const db = admin();
  const { data: rows, error } = await db.rpc("email_claim_batch", { p_limit: 50 });
  if (error) return json({ error: error.message }, 500);

  let sent = 0, failed = 0;
  for (const q of rows ?? []) {
    try {
      const body = await compose(q);
      const r = await deliver(q, body);
      await db.from("email_queue").update({ rendered_html: body.html }).eq("id", q.id);
      await db.rpc("email_mark", { p_id: q.id, p_ok: true, p_provider: r.provider, p_message_id: r.id, p_error: null });
      sent++;
    } catch (e) {
      await db.rpc("email_mark", { p_id: q.id, p_ok: false, p_provider: provider(), p_message_id: null, p_error: String(e).slice(0, 500) });
      failed++;
    }
  }
  return json({ processed: (rows ?? []).length, sent, failed, provider: provider() });
});
