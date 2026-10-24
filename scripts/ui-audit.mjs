// UI audit: crawls the built app as a visitor and as each persona, and reports every dead link,
// broken deep link, unwired button, crashing tab, 404 page, console error and failing API call.
//
//   node scripts/ui-audit.mjs <BASE_URL> [logins.json] [out-dir]
//
// BASE_URL is a running build (e.g. vite preview against the local Supabase stack). logins.json
// maps persona → { email, password } for signed-in passes (local test accounts only). Uses the
// system Chrome through playwright-core (no browser download). Writes ui-audit.json and
// ui-audit.md to out-dir (default: the current directory) and exits 1 when anything is broken.
import { chromium } from "playwright-core";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";

// accessibility: axe-core (Deque, MPL-2.0) on each distinct page; serious and critical WCAG 2 A/AA only
const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const A11Y = process.env.AUDIT_A11Y !== "0";
const a11yDone = new Set();

const [BASE = "http://127.0.0.1:5181", LOGINS, OUT = "."] = process.argv.slice(2);
const root = new URL("..", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const logins = LOGINS && existsSync(LOGINS) ? JSON.parse(readFileSync(LOGINS, "utf8")) : {};
const PERSONAS = (process.env.AUDIT_PERSONAS ?? "farmer,roaster,shop,consumer").split(",").filter(Boolean);
const MAX_PAGES = Number(process.env.AUDIT_MAX_PAGES ?? 260);
const CONCURRENCY = Number(process.env.AUDIT_CONCURRENCY ?? 4);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// ------------------------------------------------------------------ what should exist
const TOOLS = [...read("src/components/primitives/data.ts").matchAll(/\{ slug: "([a-z-]+)", name: "([^"]+)",[^}]*ownerTier: "(farmer|roaster|shop)"/g)]
  .map(([, s, name, tier]) => ({ slug: s, name, tier }));
const tuples = (file, name) => { const src = read(file); const body = src.slice(src.indexOf(`const ${name}`), src.indexOf("];", src.indexOf(`const ${name}`))); return [...body.matchAll(/\["([a-z-]+)", "[^"]+"\]/g)].map((m) => m[1]); };
const MARKET_TABS = tuples("src/pages/Market.tsx", "TABS");
const SETTINGS_SECTIONS = tuples("src/pages/Settings.tsx", "SECTIONS");
const ROUTES = [...read("src/App.tsx").matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]).filter((p) => p !== "*");
const routeOk = (pathname) => ROUTES.some((r) => new RegExp(`^${r.replace(/:[a-z]+/g, "[^/]+")}$`).test(pathname));

const seeds = (p) => {
  const s = ["/", "/doors", "/trust", "/pricing", "/stack", "/account", `/app?tier=${p}`, `/app/feed?tier=${p}`, `/app/feed?tab=spaces&tier=${p}`,
    `/app/feed?tab=ledger&tier=${p}`, `/app/biz?tier=${p}`, `/app/market?tier=${p}`, `/app/learn?tier=${p}`, `/app/settings?tier=${p}`,
    "/p/vuong-family", "/scan/LOT-24-017"];
  for (const t of TOOLS.filter((t) => t.tier === p)) s.push(`/app/biz?tier=${p}&tool=${t.slug}`);
  for (const k of MARKET_TABS) s.push(`/app/market?tier=${p}&tab=${k}`);
  for (const k of SETTINGS_SECTIONS) s.push(`/app/settings?tier=${p}&section=${k}`);
  return s;
};

// ------------------------------------------------------------------ findings
const findings = [];
const add = (kind, persona, page, detail, extra = {}) => findings.push({ kind, persona, page, detail, ...extra });
const external = new Map();

// runs inside the page: links, unwired buttons, hash targets, selected tabs
function inspect() {
  const props = (el) => { const k = Object.keys(el).find((x) => x.startsWith("__reactProps$")); return k ? el[k] : null; };
  const visible = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"; };
  const label = (el) => (el.getAttribute("aria-label") || el.innerText || el.title || el.getAttribute("name") || el.tagName).trim().replace(/\s+/g, " ").slice(0, 80);
  const handled = (el) => {
    for (let n = el, depth = 0; n && depth < 4; n = n.parentElement, depth++) {
      const p = props(n);
      if (p && (p.onClick || p.onPointerUp || p.onPointerDown || p.onMouseDown || p.onKeyDown || p.onTouchEnd)) return true;
      if (depth > 0 && n.tagName === "A") return true;
    }
    return false;
  };
  const links = [...document.querySelectorAll("a[href]")].filter(visible).map((a) => ({ href: a.getAttribute("href"), abs: a.href, text: label(a), target: a.target }));
  const dead = [];
  for (const b of document.querySelectorAll('button, [role="button"], [role="tab"], [role="menuitem"]')) {
    if (!visible(b) || b.disabled || b.getAttribute("aria-disabled") === "true") continue;
    if (handled(b)) continue;
    const form = b.closest("form");
    if (b.tagName === "BUTTON" && (b.type === "submit" || !b.getAttribute("type")) && form) {
      const fp = props(form);
      if (fp?.onSubmit || form.getAttribute("action")) continue;
    }
    if (b.closest("label")) continue; // a label-wrapped control toggles its input
    if (b.closest(".maplibregl-ctrl")) continue; // map controls: MapLibre wires native listeners, not React props
    dead.push(label(b));
  }
  const hashes = links.filter((l) => l.href?.startsWith("#") || (l.abs.includes("#") && l.abs.split("#")[0] === location.href.split("#")[0]))
    .map((l) => l.abs.split("#")[1]).filter(Boolean).filter((h) => !document.getElementById(decodeURIComponent(h)));
  const tabs = [...document.querySelectorAll('[role="tablist"]')].map((tl) => ({
    labels: [...tl.querySelectorAll('[role="tab"]')].map((t) => t.innerText.trim()),
    selected: tl.querySelector('[role="tab"][aria-selected="true"]')?.innerText.trim() ?? null,
  }));
  const text = document.body.innerText;
  return { links, dead, hashes, tabs, notFound: /Page not found\./.test(text), blank: (document.getElementById("root")?.innerText ?? "").trim().length < 30, text };
}

async function signIn(context, persona) {
  const page = await context.newPage();
  await page.goto(`${BASE}/account`, { waitUntil: "networkidle" });
  await page.fill('input[type="email"]', logins[persona].email);
  await page.fill('input[type="password"]', logins[persona].password);
  await page.click('button[type="submit"]');
  await page.waitForTimeout(2500);
  const ok = await page.evaluate(() => !document.querySelector('input[type="password"]'));
  await page.close();
  return ok;
}

async function crawl(browser, persona, signedIn) {
  const who = signedIn ? persona : `visitor(${persona} view)`;
  // AUDIT_MOBILE=1 crawls as an Android phone (bottom navigation, mobile layouts)
  const context = await browser.newContext(process.env.AUDIT_MOBILE === "1"
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36" }
    : { viewport: { width: 1280, height: 900 } });
  if (signedIn && !(await signIn(context, persona))) { add("sign-in failed", who, "/account", "could not sign in"); await context.close(); return; }
  const queue = [...new Set(seeds(persona))];
  const seen = new Set();
  const norm = (u) => { const x = new URL(u, BASE); x.hash = ""; [...x.searchParams.keys()].forEach(() => {}); x.searchParams.sort(); return x.pathname + (x.search || ""); };
  let visited = 0;

  async function visit(path) {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message.slice(0, 200)}`));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(`console: ${m.text().slice(0, 200)}`); }); // failed loads are reported with their URL below
    page.on("requestfailed", (r) => {
      const u = r.url();
      if (u.includes("host.docker.internal") || r.failure()?.errorText === "net::ERR_ABORTED") return; // local test-mock media; cancelled requests
      add("request failed", who, path, `${r.failure()?.errorText} ${u.replace(BASE, "").slice(0, 140)}`);
    });
    page.on("response", (r) => {
      const u = r.url();
      if (r.status() >= 400 && !u.includes("/auth/v1/user") && !u.includes("favicon")) {
        add("http error", who, path, `${r.status()} ${r.request().method()} ${u.replace(BASE, "").replace(/https?:\/\/127\.0\.0\.1:54321/, "[supabase]").slice(0, 160)}`);
      }
    });
    try {
      // live pages poll and embed players, so "network idle" may never come: wait for load, then up to 6 s of quiet
      await page.goto(BASE + path, { waitUntil: "load", timeout: 30000 });
      await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => undefined);
      await page.waitForTimeout(700);
      const info = await page.evaluate(inspect);
      if (info.notFound) add("404 page", who, path, "Page not found");
      if (info.blank) add("blank page", who, path, "nothing rendered");
      for (const d of info.dead) add("unwired button", who, path, d);
      for (const h of info.hashes) add("missing anchor", who, path, `#${h}`);
      const u = new URL(BASE + path);
      // deep links must open what they name
      const tool = u.searchParams.get("tool");
      if (tool) {
        const t = TOOLS.find((x) => x.slug === tool);
        if (!t) add("unknown tool", who, path, tool);
        else if (u.searchParams.get("tier") === t.tier && !info.text.toLowerCase().includes(t.name.toLowerCase())) add("deep link opened nothing", who, path, `tool ${tool}`);
        const tab = u.searchParams.get("tab");
        if (tab && t && u.searchParams.get("tier") === t.tier) {
          const all = info.tabs.flatMap((x) => x.labels.map(slug));
          if (!all.includes(tab)) add("unknown tab", who, path, `tab ${tab} (tabs: ${all.join(", ")})`);
          else if (!info.tabs.some((x) => x.selected && slug(x.selected) === tab)) add("deep link opened wrong tab", who, path, `tab ${tab}`);
        }
        // every sub-tab of the open tool gets its own deep link
        if (t && !tab) for (const tl of info.tabs) for (const l of tl.labels) queue.push(`${path}&tab=${slug(l)}`);
      }
      if (u.pathname === "/app/market" && u.searchParams.get("tab") && !info.tabs.some((x) => x.selected)) add("deep link opened nothing", who, path, "market tab");
      if (A11Y) {
        const key = `${persona}|${u.pathname}|${u.searchParams.get("tool") ?? ""}|${u.searchParams.get("tab") ?? ""}`;
        if (!a11yDone.has(key)) {
          a11yDone.add(key);
          await page.addScriptTag({ path: AXE });
          const v = await page.evaluate(async () => {
            const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] }, resultTypes: ["violations"] });
            return r.violations.filter((x) => x.impact === "serious" || x.impact === "critical")
              .map((x) => ({ id: x.id, impact: x.impact, help: x.help, nodes: x.nodes.length, sample: x.nodes[0]?.target?.join(" ")?.slice(0, 80) }));
          }).catch(() => []);
          for (const x of v) add("accessibility", who, path, `${x.impact} · ${x.id}: ${x.help}`, { sample: x.sample, nodes: x.nodes });
        }
      }
      // links
      for (const l of info.links) {
        if (!l.href || l.href.startsWith("mailto:") || l.href.startsWith("tel:") || l.href.startsWith("blob:") || l.href.startsWith("data:")) continue;
        const abs = new URL(l.abs);
        if (abs.origin === new URL(BASE).origin) {
          if (!routeOk(abs.pathname) && !/\.(md|pdf|png|jpg|svg|json|alog|csv|xml|webmanifest|zip|txt)$/.test(abs.pathname)) add("dead link", who, path, `${l.text} → ${abs.pathname}${abs.search}`);
          else queue.push(abs.pathname + abs.search);
        } else if (/^https?:/.test(abs.protocol)) {
          if (!external.has(abs.href)) external.set(abs.href, { from: path, text: l.text });
        }
      }
      // click every tab; none may crash or blank the page
      const tabCount = await page.locator('[role="tab"]').count();
      for (let i = 0; i < Math.min(tabCount, 30); i++) {
        const tabEl = page.locator('[role="tab"]').nth(i);
        if (!(await tabEl.isVisible().catch(() => false))) continue;
        const name = (await tabEl.innerText().catch(() => "?")).trim().slice(0, 40);
        const before = errors.length;
        await tabEl.click({ timeout: 3000 }).catch(() => undefined);
        await page.waitForTimeout(350);
        const after = await page.evaluate(() => ({ blank: (document.getElementById("root")?.innerText ?? "").trim().length < 30, nf: /Page not found\./.test(document.body.innerText) }));
        if (after.blank || after.nf) add("tab breaks page", who, path, name);
        for (const e of errors.slice(before)) if (e.startsWith("pageerror")) add("tab crashes", who, path, `${name}: ${e}`);
      }
      for (const e of errors) add(e.startsWith("pageerror") ? "page crash" : "console error", who, path, e);
    } catch (e) {
      add("navigation failed", who, path, String(e.message).slice(0, 200));
    } finally {
      await page.close();
    }
  }

  let active = 0;
  const workers = Array.from({ length: CONCURRENCY }, async () => {
    for (;;) {
      const next = queue.shift();
      if (next === undefined) {
        if (active === 0) break; // nobody is still finding new links
        await new Promise((r) => setTimeout(r, 200));
        continue;
      }
      const key = norm(next);
      if (seen.has(key) || visited >= MAX_PAGES) continue;
      // dynamic pages: a few samples are enough
      if (/^\/(p|scan)\//.test(key) && [...seen].filter((k) => k.startsWith(key.slice(0, 3))).length >= 4) continue;
      if (/[?&](next|ref|invite|post|mention|plan|mode|checkout)=/.test(key) && [...seen].some((k) => k.split("?")[0] === key.split("?")[0] && /next|ref|invite|post|mention|plan|mode|checkout/.test(k))) continue;
      seen.add(key);
      visited++;
      active++;
      await visit(key).finally(() => active--);
    }
  });
  await Promise.all(workers);
  console.log(`${who}: ${visited} pages`);
  await context.close();
}

const browser = await chromium.launch({ channel: process.env.AUDIT_BROWSER ?? "chrome", headless: true });
try {
  await crawl(browser, "farmer", false);
  for (const p of PERSONAS) if (logins[p]) await crawl(browser, p, true);
} finally {
  await browser.close();
}

// external links: each checked once
const ext = [...external.entries()];
await Promise.all(ext.map(async ([href, meta]) => {
  try {
    let r = await fetch(href, { method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(15000) });
    if (r.status === 405 || r.status === 403) r = await fetch(href, { method: "GET", redirect: "follow", signal: AbortSignal.timeout(15000) });
    if (r.status >= 400 && r.status !== 429) add("broken external link", "all", meta.from, `${r.status} ${href} (${meta.text})`);
  } catch (e) {
    add("broken external link", "all", meta.from, `unreachable ${href} (${meta.text}): ${String(e.message).slice(0, 80)}`);
  }
}));

// de-duplicate: the same finding on many pages is one problem
const groups = new Map();
for (const f of findings) {
  const k = `${f.kind}|${f.detail.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, "<id>")}`;
  const g = groups.get(k) ?? { kind: f.kind, detail: f.detail, pages: new Set(), personas: new Set() };
  g.pages.add(f.page);
  g.personas.add(f.persona);
  groups.set(k, g);
}
const list = [...groups.values()].map((g) => ({ kind: g.kind, detail: g.detail, personas: [...g.personas], pages: [...g.pages].slice(0, 8), count: g.pages.size }))
  .sort((a, b) => a.kind.localeCompare(b.kind) || b.count - a.count);
writeFileSync(join(OUT, "ui-audit.json"), JSON.stringify({ base: BASE, at: new Date().toISOString(), externalChecked: ext.length, findings: list }, null, 2));
const md = ["# UI audit", "", `${BASE} · ${new Date().toISOString()} · ${list.length} distinct findings · ${ext.length} external links checked`, ""];
for (const kind of [...new Set(list.map((x) => x.kind))]) {
  md.push(`## ${kind}`, "");
  for (const x of list.filter((y) => y.kind === kind)) md.push(`- ${x.detail} — ${x.count} page(s), e.g. ${x.pages[0]} [${x.personas.join(", ")}]`);
  md.push("");
}
writeFileSync(join(OUT, "ui-audit.md"), md.join("\n"));
console.log(`${list.length} distinct findings → ${join(OUT, "ui-audit.md")}`);
process.exit(list.length ? 1 : 0);
