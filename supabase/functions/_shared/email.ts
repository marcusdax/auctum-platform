// Email delivery helpers (Deno) — listmonk-style sending for the email-worker and
// email-link functions. Providers: Resend, Postmark, or "log" (development: nothing
// leaves the machine, the rendered message is stored on the queue row).
import { setting } from "./settings.ts";

export type Provider = "resend" | "postmark" | "log";

/** The configured provider, or null when none is: "log" only when chosen explicitly (EMAIL_PROVIDER=log). */
export function provider(): Provider | null {
  const p = (setting("EMAIL_PROVIDER") ?? "").toLowerCase();
  if (p === "resend" && setting("RESEND_API_KEY")) return "resend";
  if (p === "postmark" && setting("POSTMARK_SERVER_TOKEN")) return "postmark";
  if (p === "log") return "log";
  if (!p && setting("RESEND_API_KEY")) return "resend";
  return null;
}

/** Public base URL of the functions (links in emails must be reachable from an inbox). */
export function linkBase(): string {
  return (Deno.env.get("EMAIL_LINK_BASE") ?? `${Deno.env.get("SUPABASE_URL")}/functions/v1`).replace(/\/$/, "");
}

async function hmacKey(): Promise<CryptoKey> {
  let secret = Deno.env.get("EMAIL_LINK_SECRET");
  if (!secret) {
    // development fallback: a key derived from the service role key, never the key itself
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`email-link:${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`));
    secret = btoa(String.fromCharCode(...new Uint8Array(d)));
  }
  return crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

const b64url = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export async function sign(parts: string[]): Promise<string> {
  return b64url(await crypto.subtle.sign("HMAC", await hmacKey(), new TextEncoder().encode(parts.join("|"))));
}

export async function verify(parts: string[], sig: string): Promise<boolean> {
  const expected = await sign(parts);
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

/** A signed link: a = v (confirm) | u (unsubscribe) | o (open pixel) | c (click). */
export async function link(a: "v" | "u" | "o" | "c", queueId: string, url = ""): Promise<string> {
  const s = await sign([a, queueId, url]);
  const qs = new URLSearchParams({ a, q: queueId, s });
  if (url) qs.set("u", url);
  return `${linkBase()}/email-link?${qs}`;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const URL_RE = /\bhttps?:\/\/[^\s<>"')]+/g;

export interface QueueRow {
  id: string;
  kind: string;
  to_email: string;
  to_name: string;
  from_name: string;
  subject: string;
  body: string;
  reply_to?: string | null;
}

/** Plain-text body → HTML with tracked links, confirm button, open pixel and unsubscribe footer. */
export async function compose(q: QueueRow): Promise<{ html: string; text: string; unsubscribe: string }> {
  const unsubscribe = await link("u", q.id);
  const confirm = q.kind === "optin" ? await link("v", q.id) : "";
  const tracked = new Map<string, string>();
  for (const u of new Set(q.body.match(URL_RE) ?? [])) tracked.set(u, await link("c", q.id, u));

  let html = esc(q.body);
  for (const [u, t] of tracked) html = html.split(esc(u)).join(`<a href="${esc(t)}">${esc(u)}</a>`);
  html = html.replace("[[CONFIRM]]", confirm ? `<p><a href="${esc(confirm)}" style="display:inline-block;border:1px solid #17231D;padding:10px 18px;color:#17231D;text-decoration:none;font-family:monospace;letter-spacing:.12em">CONFIRM SUBSCRIPTION</a></p>` : "");
  html = html.replace(/\n/g, "<br>");
  // transactional mail (receipts, notifications) is not marketing: no tracking pixel, no list footer
  const transactional = q.kind === "receipt" || q.kind === "notification";
  const footer = q.kind === "optin"
    ? `You received this because this address was added to ${esc(q.from_name)}'s list on AUCTUM. Not you? Ignore it — nothing more will be sent.`
    : transactional
      ? `Sent by ${esc(q.from_name)} through AUCTUM because you asked for it.`
      : `You get this because you subscribed to ${esc(q.from_name)} on AUCTUM. <a href="${esc(unsubscribe)}">Unsubscribe</a> in one click.`;
  const pixel = q.kind === "optin" || transactional ? "" : `<img src="${esc(await link("o", q.id))}" width="1" height="1" alt="" style="display:block;border:0">`;
  html = `<!doctype html><html><body style="margin:0;background:#F1F2EA"><div style="max-width:600px;margin:0 auto;padding:32px;font-family:Georgia,serif;font-size:16px;line-height:1.6;color:#17231D">${html}<hr style="border:0;border-top:1px solid #c9cbbf;margin:32px 0 12px"><p style="font-family:monospace;font-size:11px;color:#5B6A5F">${footer}</p><p style="font-family:monospace;font-size:11px;letter-spacing:.14em;color:#17231D">AUCTUM.COFFEE</p>${pixel}</div></body></html>`;

  const text = q.body.replace("[[CONFIRM]]", confirm ? `Confirm: ${confirm}` : "") +
    (q.kind === "optin" ? "" : `\n\n—\nUnsubscribe: ${unsubscribe}`) + "\n\nAUCTUM.COFFEE";
  return { html, text, unsubscribe };
}

/** Send one message. Returns the provider's message id, or throws with its error. */
export async function deliver(q: QueueRow, body: { html: string; text: string; unsubscribe: string }): Promise<{ provider: Provider; id: string }> {
  const p = provider();
  const fromAddr = setting("EMAIL_FROM") ?? "mail@auctum.local";
  const from = `${q.from_name.replace(/[<>"]/g, "")} via AUCTUM.COFFEE <${fromAddr}>`;
  const to = q.to_name ? `${q.to_name.replace(/[<>"]/g, "")} <${q.to_email}>` : q.to_email;
  const headers: Record<string, string> = q.kind === "optin" || q.kind === "receipt" || q.kind === "notification" ? {} : { "List-Unsubscribe": `<${body.unsubscribe}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };

  if (p === "resend") {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${setting("RESEND_API_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject: q.subject, html: body.html, text: body.text, headers, ...(q.reply_to ? { reply_to: q.reply_to } : {}) }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`resend ${r.status}: ${j.message ?? JSON.stringify(j)}`);
    return { provider: p, id: j.id };
  }
  if (p === "postmark") {
    const r = await fetch("https://api.postmarkapp.com/email", {
      method: "POST",
      headers: { "X-Postmark-Server-Token": setting("POSTMARK_SERVER_TOKEN")!, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        From: from, To: to, Subject: q.subject, HtmlBody: body.html, TextBody: body.text, MessageStream: "outbound", ...(q.reply_to ? { ReplyTo: q.reply_to } : {}),
        Headers: Object.entries(headers).map(([Name, Value]) => ({ Name, Value })),
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ErrorCode) throw new Error(`postmark ${r.status}: ${j.Message ?? JSON.stringify(j)}`);
    return { provider: p, id: j.MessageID };
  }
  if (p === "log") return { provider: "log", id: `log-${crypto.randomUUID()}` };
  throw new Error("no email provider configured");
}
