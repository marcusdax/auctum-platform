// review-widget — an embeddable review badge for a shop's own website.
//
//   GET /review-widget?profile=<uuid>              HTML for an <iframe> (light/dark, no scripts)
//   GET /review-widget?profile=<uuid>&format=json  the same data as JSON (CORS *)
//   GET /review-widget?profile=<uuid>&format=js    a script that inserts the iframe after itself
//
// Public, cached 5 minutes. Data comes from public.review_widget (average, count by source, latest).
// Imported Google reviews are labelled "Google"; the widget emits no AggregateRating markup.
import { admin } from "../_shared/billing.ts";
import { loadSettings, setting } from "../_shared/settings.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const stars = (n: number) => "★★★★★".slice(0, Math.round(n)) + "☆☆☆☆☆".slice(0, 5 - Math.round(n));
const head = (type: string) => ({ "Content-Type": type, "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=300" });

interface Widget { profile: { name: string; location: string | null } | null; count: number; average: number | null; bySource: Record<string, number>; latest: { rating: number; body: string; source: string; at: string }[] }

function html(w: Widget, link: string): string {
  const items = w.latest.map((r) => `<li><span class="s">${stars(r.rating)}</span> <span class="src">${r.source === "google" ? "GOOGLE" : "AUCTUM"} · ${esc(r.at.slice(0, 10))}</span><p>${esc(r.body)}</p></li>`).join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<style>:root{--bg:#F1F2EA;--ink:#17231D;--mute:#5B6A5F;--line:rgba(23,35,29,.2);--acc:#8C2F22}@media (prefers-color-scheme:dark){:root{--bg:#141B17;--ink:#E9EBE2;--mute:#A3ADA5;--line:rgba(233,235,226,.2);--acc:#E07A66}}
body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.45 Georgia,serif}main{padding:14px 16px}h1{font-size:17px;margin:0}.k{font:600 10px/1.4 ui-monospace,monospace;letter-spacing:.14em;color:var(--mute);text-transform:uppercase}
.big{font-size:28px;color:var(--acc)}ul{list-style:none;margin:10px 0 0;padding:0}li{border-top:1px solid var(--line);padding:8px 0}li p{margin:2px 0 0}.s{color:var(--acc)}.src{font:10px ui-monospace,monospace;color:var(--mute)}a{color:var(--mute)}</style></head>
<body><main><p class="k">REVIEWS</p><h1>${esc(w.profile?.name ?? "This shop")}</h1>
<p><span class="big">${w.average ?? "—"}</span> <span class="s">${w.average ? stars(Number(w.average)) : ""}</span> <span class="k">${w.count} REVIEWS${w.bySource.google ? ` · ${w.bySource.google} FROM GOOGLE` : ""}</span></p>
<ul>${items || '<li class="k">NO REVIEWS YET</li>'}</ul><p class="k"><a href="${esc(link)}" target="_blank" rel="noopener">VERIFIED ON AUCTUM →</a></p></main></body></html>`;
}

Deno.serve(async (req) => {
  await loadSettings();
  const url = new URL(req.url);
  if (req.method === "OPTIONS") return new Response("ok", { headers: { ...head("text/plain"), "Access-Control-Allow-Methods": "GET, OPTIONS" } });
  if (req.method !== "GET") return new Response("GET only", { status: 405 });
  const profile = url.searchParams.get("profile") ?? "";
  if (!UUID.test(profile)) return new Response("profile=<uuid> required", { status: 400, headers: head("text/plain") });
  const format = url.searchParams.get("format") ?? "html";
  const limit = Math.min(20, Math.max(1, Number(url.searchParams.get("limit") ?? 5) || 5));
  const self = `${url.origin}${url.pathname}`;

  if (format === "js") {
    const src = `${self}?profile=${profile}&limit=${limit}`;
    const js = `(function(){var s=document.currentScript;var f=document.createElement("iframe");f.src=${JSON.stringify(src)};f.title="Reviews";f.loading="lazy";f.style.cssText="width:100%;max-width:420px;height:360px;border:1px solid rgba(23,35,29,.2)";s.parentNode.insertBefore(f,s.nextSibling);})();`;
    return new Response(js, { headers: head("text/javascript; charset=utf-8") });
  }

  const { data, error } = await admin().rpc("review_widget", { p_profile: profile, p_limit: limit });
  if (error) return new Response("unavailable", { status: 502, headers: head("text/plain") });
  const w = data as Widget;
  if (format === "json") return new Response(JSON.stringify(w), { headers: head("application/json") });
  const site = (setting("SITE_URL") ?? "http://localhost:8088").split(",")[0].trim().replace(/\/$/, "");
  return new Response(html(w, `${site}/app/feed`), { headers: { ...head("text/html; charset=utf-8"), "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors *" } });
});
