import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CHECKLISTS, MANUAL_STEPS, statusFor, showPartnerList } from "../src/lib/onboarding.ts";
import { landingAfterAuth } from "../src/lib/gate.ts";
import { menuItemProblem, skuFor } from "../src/lib/menuItem.ts";
import { TOOL_SLUGS } from "../supabase/functions/_shared/copartner-knowledge.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (f: string) => readFileSync(join(root, f), "utf8");
const migration = read("supabase/migrations/20261208000000_onboarding.sql");

test("checklists: persona lists are 5-8 steps, partner is short, keys unique", () => {
  for (const p of ["farmer", "roaster", "shop", "consumer"] as const) {
    const n = CHECKLISTS[p].length;
    assert.ok(n >= 5 && n <= 8, `${p} has ${n}`);
  }
  assert.ok(CHECKLISTS.partner.length <= 5);
  for (const [k, l] of Object.entries(CHECKLISTS)) assert.equal(new Set(l.map((s) => s.key)).size, l.length, k);
});

test("every fact step is computed by my_onboarding()", () => {
  for (const s of Object.values(CHECKLISTS).flat()) if ("fact" in s.source) assert.match(migration, new RegExp(`'${s.source.fact}',`), s.source.fact);
});

test("every manual step is recorded somewhere in the app and fits the table check", () => {
  const files: string[] = [];
  const walk = (d: string) => readdirSync(d).forEach((f) => { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(p)) files.push(p); });
  walk(join(root, "src"));
  const all = files.map((f) => readFileSync(f, "utf8")).join("\n");
  for (const m of new Set(MANUAL_STEPS)) {
    assert.match(m, /^[a-z_]{2,32}$/);
    assert.ok(all.includes(`markStep("${m}")`), `nothing marks ${m}`);
  }
});

test("checklist links point at real routes and tools", () => {
  const app = read("src/App.tsx");
  const tools = Object.values(TOOL_SLUGS).flat() as string[];
  for (const s of Object.values(CHECKLISTS).flat()) {
    const u = new URL(s.to, "https://x.test");
    assert.ok(app.includes(`path="${u.pathname}"`), `${s.to}: no route`);
    const tool = u.searchParams.get("tool");
    if (tool) assert.ok(tools.includes(tool), `${s.to}: no tool ${tool}`);
    assert.ok(!u.searchParams.has("tier"), `${s.to} carries ?tier=`);
  }
});

test("statusFor counts progress and completes", () => {
  assert.equal(statusFor("farmer", null).done, 0);
  const facts = Object.fromEntries(CHECKLISTS.farmer.flatMap((s) => ("fact" in s.source ? [[s.source.fact, true]] : [])));
  const part = statusFor("farmer", { facts, manual: [] });
  assert.equal(part.done, part.total - 1);
  assert.equal(part.complete, false);
  assert.equal(statusFor("farmer", { facts, manual: ["price_check"] }).complete, true);
  assert.equal(showPartnerList({ facts: {}, manual: [] }), false);
  assert.equal(showPartnerList({ facts: { partner: true }, manual: [] }), true);
});

test("post-signup landing: persona home unless a next or checkout is pending", () => {
  assert.equal(landingAfterAuth(new URLSearchParams("welcome=1")), "/app");
  assert.equal(landingAfterAuth(new URLSearchParams("next=/app/biz?tool=loyalty")), "/app/biz?tool=loyalty");
  assert.equal(landingAfterAuth(new URLSearchParams("next=https://evil.test/app")), "/app");
  assert.equal(landingAfterAuth(new URLSearchParams("plan=shop_pro")), null);
  assert.equal(landingAfterAuth(new URLSearchParams("checkout=success")), null);
});

test("menu item form validation and sku", () => {
  assert.equal(menuItemProblem({ name: "Flat white", price: 4.5 }), null);
  assert.ok(menuItemProblem({ name: "x", price: 4 }));
  assert.ok(menuItemProblem({ name: "Latte", price: 0 }));
  assert.match(skuFor("Flat white", 1_700_000_000_000), /^FLAT-WHITE-[A-Z0-9]{4}$/);
});

test("member tools never start from sample rows", () => {
  assert.match(read("src/lib/store.ts"), /useState<T\[\]>\(\[\]\)/);
  assert.ok(!read("src/components/oss/recipeData.ts").includes("FALLBACK_RECIPES"));
  assert.ok(!/stageCounts\(live \?\? EXAMPLE_SOURCE\)/.test(read("src/pages/Funnel.tsx")));
});

test("migration is idempotent and locks down menu_items writes", () => {
  assert.match(migration, /create table if not exists public\.onboarding_steps/);
  assert.match(migration, /drop policy if exists menu_items_owner_write/);
  assert.match(migration, /revoke insert, update, delete, truncate on public\.menu_items from anon/);
});

test("phones reach My circle from the More menu", () => {
  assert.match(read("src/components/AppNav.tsx"), /\["MY CIRCLE", "\/app\/circle"\]/);
});
