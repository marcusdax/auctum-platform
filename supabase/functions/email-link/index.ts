// email-link — the public end of every email link. All links are HMAC-signed by the
// worker, so a guessed or edited link does nothing.
//   a=v  confirm the subscription (double opt-in)      → confirmation page
//   a=u  unsubscribe (GET page, or RFC 8058 one-click POST)
//   a=o  open pixel                                     → 1×1 GIF, records opened_at
//   a=c  click (u = target)                             → 302 to the target, records clicked_at
import { admin } from "../_shared/billing.ts";
import { verify } from "../_shared/email.ts";

const GIF = Uint8Array.from(atob("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"), (c) => c.charCodeAt(0));

function page(title: string, body: string, status = 200): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>
<body style="margin:0;background:#F1F2EA;color:#17231D;font-family:Georgia,serif"><main style="max-width:520px;margin:15vh auto;padding:24px">
<p style="font:600 11px monospace;letter-spacing:.16em;color:#8C2F22">AUCTUM</p><h1 style="font-size:32px;font-weight:400">${title}</h1><p style="font-size:17px;line-height:1.6">${body}</p></main></body></html>`;
  return new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const a = url.searchParams.get("a") ?? "";
  const q = url.searchParams.get("q") ?? "";
  const s = url.searchParams.get("s") ?? "";
  const target = url.searchParams.get("u") ?? "";
  if (!["v", "u", "o", "c"].includes(a) || !q || !(await verify([a, q, target], s))) {
    return a === "o" ? new Response(GIF, { headers: { "Content-Type": "image/gif" } }) : page("This link is not valid", "It may have been copied incompletely. Nothing was changed.", 400);
  }
  const db = admin();
  const { data: row } = await db.from("email_queue").select("id, subscriber_id, from_name").eq("id", q).maybeSingle();
  if (!row) return a === "o" ? new Response(GIF, { headers: { "Content-Type": "image/gif" } }) : page("Message not found", "This email is no longer on record.", 404);

  if (a === "o") {
    await db.rpc("email_track", { p_kind: "open", p_queue: q });
    return new Response(GIF, { headers: { "Content-Type": "image/gif", "Cache-Control": "no-store" } });
  }
  if (a === "c") {
    if (!/^https?:\/\//i.test(target)) return page("This link is not valid", "Nothing was changed.", 400);
    await db.rpc("email_track", { p_kind: "click", p_queue: q });
    return new Response(null, { status: 302, headers: { Location: target } });
  }
  if (!row.subscriber_id) return page("Nothing to change", "This message is not tied to a list.", 404);
  if (a === "v") {
    const { data: status } = await db.rpc("email_subscriber_status", { p_subscriber: row.subscriber_id, p_status: "confirmed" });
    return status === "unsubscribed"
      ? page("You had unsubscribed", `You asked ${row.from_name} not to email you, so we kept it that way.`)
      : page("Subscription confirmed", `Thank you — you will now hear from ${row.from_name}.`);
  }
  // a === "u": GET shows the result page; POST is the RFC 8058 one-click unsubscribe
  await db.rpc("email_subscriber_status", { p_subscriber: row.subscriber_id, p_status: "unsubscribed" });
  if (req.method === "POST") return new Response(null, { status: 204 });
  return page("You are unsubscribed", `${row.from_name} will not email you again. It took one click, as it should.`);
});
