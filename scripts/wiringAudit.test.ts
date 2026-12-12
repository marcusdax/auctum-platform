/**
 * Permanent platform wiring & API-key parity audit tests.
 * Prevents drift between data.ts, tool registries, plans.ts, billing_plans SQL,
 * Settings.tsx KEY_GROUPS, platform-check, and Vault integration_key_names().
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

test("every tool slug in data.ts resolves to a wired component in the tool registries", () => {
  const data = read("src/components/primitives/data.ts");
  const slugs = [...new Set([...data.matchAll(/slug:\s*"([^"]+)"/g)].map((m) => m[1]))];
  const registries = [
    "src/components/primitives/farmertools.tsx",
    "src/components/primitives/roastertools.tsx",
    "src/components/primitives/shoptools.tsx",
    "src/components/primitives/misctools.tsx",
    "src/components/business/tools.tsx",
    "src/pages/Biz.tsx",
  ]
    .map(read)
    .join("\n");

  const missing = slugs.filter((s) => !registries.includes(`"${s}"`) && !registries.includes(`${s}:`));
  assert.deepEqual(missing, [], `Unwired tool slugs: ${missing.join(", ")}`);
});

test("every key in Settings.tsx KEY_GROUPS and platform-check NAMES is allowlisted in Vault integration_key_names()", () => {
  const settings = read("src/pages/Settings.tsx");
  const check = read("supabase/functions/platform-check/index.ts");
  const mig = read("supabase/migrations/20261238000000_settings_keys_and_plan_sync.sql");

  const keyGroupBlock = settings.slice(settings.indexOf("const KEY_GROUPS"), settings.indexOf("function PlatformSection"));
  const uiKeys = [...new Set([...keyGroupBlock.matchAll(/name:\s*"([A-Z0-9_]+)"/g)].map((m) => m[1]))];

  const checkBlock = check.slice(check.indexOf("const NAMES"), check.indexOf("Deno.serve"));
  const checkKeys = [...new Set([...checkBlock.matchAll(/"([A-Z0-9_]+)"/g)].map((m) => m[1]))];

  for (const k of new Set([...uiKeys, ...checkKeys])) {
    assert.ok(mig.includes(`'${k}'`), `${k} must be allowlisted in integration_key_names()`);
  }
});

test("kdense-proxy reads Vault settings via _shared/settings.ts and supports Gemini, Anthropic, MCP, and TRACES-NT", () => {
  const proxy = read("supabase/functions/kdense-proxy/index.ts");
  assert.ok(proxy.includes('from "../_shared/settings.ts"'));
  assert.ok(proxy.includes("await loadSettings()"));
  assert.ok(proxy.includes('setting("GEMINI_API_KEY")'));
  assert.ok(proxy.includes('setting("ANTHROPIC_API_KEY")'));
  assert.ok(proxy.includes('setting("KDENSE_AGUI_ENDPOINT")'));
  assert.ok(proxy.includes('setting("MASTERNEX_MCP_ENDPOINT")'));
  assert.ok(proxy.includes("body.traces_dds"));
});

test("copartner-fallback honors GEMINI_API_KEY and GEMINI_MODEL directly", () => {
  const fb = read("supabase/functions/_shared/copartner-fallback.ts");
  assert.ok(fb.includes('setting("GEMINI_API_KEY")'));
  assert.ok(fb.includes('setting("GEMINI_MODEL")'));
});

test("billing_plans sync migration covers all 11 new Phase 1-4 tools", () => {
  const mig = read("supabase/migrations/20261238000000_settings_keys_and_plan_sync.sql");
  for (const slug of [
    "lot-provenance-share",
    "eudr-supplier-check",
    "eudr-dds-import",
    "blend-eudr-validator",
    "procurement-advisor",
    "roast-cost-calculator",
    "market-intelligence",
    "eudr-transparency-badge",
    "procurement-eudr-status",
    "ai-menu-copy",
    "customer-insights",
  ]) {
    assert.ok(mig.includes(`'tool:${slug}'`), `tool:${slug} must be synced in billing_plans migration`);
  }
});
