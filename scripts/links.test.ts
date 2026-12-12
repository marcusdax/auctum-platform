/**
 * Deep links written as text — in the Copartner's knowledge, the free assistant's page buttons,
 * docs and source strings — must point at real routes, tools, tool tabs and sections.
 * (Rendered links are crawled by scripts/ui-audit.mjs.)
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { PLATFORM_CORE, KNOWLEDGE_CHUNKS, TOOL_SLUGS } from "../supabase/functions/_shared/copartner-knowledge.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p: string) => readFileSync(join(root, p), "utf8");
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const ROUTES = [...read("src/App.tsx").matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]).filter((p) => p !== "*");
const routeOk = (p: string) => ROUTES.some((r) => new RegExp(`^${r.replace(/:[a-z]+/g, "[^/]+")}$`).test(p));
const tuples = (file: string, name: string) => {
  const src = read(file);
  const at = src.indexOf(`const ${name}`);
  return [...src.slice(at, src.indexOf("];", at)).matchAll(/\["([a-z-]+)", "[^"]+"\]/g)].map((m) => m[1]);
};
const MARKET_TABS = tuples("src/pages/Market.tsx", "TABS");
const SETTINGS = tuples("src/pages/Settings.tsx", "SECTIONS");
const FEED_TABS = ["commons", "spaces", "ledger"];
// sub-tabs per tool, from the extension map (the same parse the knowledge generator uses)
const TABS: Record<string, string[]> = {};
for (const chunk of read("src/components/oss/extensions.tsx").split(/\n {2}"(?=[a-z-]+":)/).slice(1)) {
  TABS[chunk.slice(0, chunk.indexOf('"'))] = [...chunk.matchAll(/\["([A-Z0-9 &·/'()-]+)",/g)].map((m) => slug(m[1]));
}

function check(link: string): string | null {
  if (link.includes("${") || link.includes("<")) return null; // templates are checked where they are filled
  const u = new URL(link, "https://auctum.coffee");
  if (!routeOk(u.pathname)) return `no route ${u.pathname}`;
  const tier = u.searchParams.get("tier");
  if (tier && !["farmer", "roaster", "shop", "consumer"].includes(tier)) return `bad tier ${tier}`;
  const tool = u.searchParams.get("tool");
  const tab = u.searchParams.get("tab");
  if (u.pathname === "/app/biz" && tool) {
    // Phase 1: the persona comes from the account, so in-app links carry no ?tier=;
    // the tool must still exist for the tier named (or for some persona).
    if (tier ? !(TOOL_SLUGS[tier] ?? []).includes(tool) : !Object.values(TOOL_SLUGS).some((l) => l.includes(tool))) return `${tool} is not a ${tier ?? "known"} tool`;
    if (tab && !(TABS[tool] ?? []).includes(tab)) return `${tool} has no tab ${tab}`;
  }
  if (u.pathname === "/app/market" && tab && !MARKET_TABS.includes(tab)) return `market has no tab ${tab}`;
  if (u.pathname === "/app/feed" && tab && !FEED_TABS.includes(tab)) return `feed has no tab ${tab}`;
  if (u.pathname === "/app/settings" && u.searchParams.get("section") && !SETTINGS.includes(u.searchParams.get("section")!)) return `settings has no section ${u.searchParams.get("section")}`;
  return null;
}

const LINK = /(?<![\w/])\/(?:app\/[a-z]+|app|account|trust|pricing|doors|stack|scan\/[\w-]+|p\/[\w-]+)(?:\?[^\s`'")\]|<>,]*)?/g;

function files(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(join(root, dir))) {
    const p = join(dir, f);
    if (statSync(join(root, p)).isDirectory()) files(p, out);
    else if (/\.(tsx?|md)$/.test(f)) out.push(p);
  }
  return out;
}

test("the Copartner's knowledge and the free assistant only offer real pages, tools and tabs", () => {
  const text = [PLATFORM_CORE, ...KNOWLEDGE_CHUNKS.map((c) => c.x), read("worker/index.ts")].join("\n");
  const bad = [...new Set(text.match(LINK) ?? [])].map((l) => [l, check(l.replace(/[.;:]+$/, ""))]).filter(([, e]) => e);
  assert.deepEqual(bad, [], JSON.stringify(bad, null, 2));
});

test("links written in source strings and docs resolve", () => {
  const sources = [...files("src"), ...files("docs"), "README.md"];
  const bad: string[] = [];
  for (const f of sources) {
    for (const l of new Set(read(f).match(LINK) ?? [])) {
      const e = check(l.replace(/[.;:]+$/, ""));
      if (e) bad.push(`${f}: ${l} — ${e}`);
    }
  }
  assert.deepEqual(bad, [], bad.join("\n"));
});
