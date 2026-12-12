import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("the Flavor Foundry overview is routed, in the top nav and in the footer", () => {
  assert.match(read("../src/App.tsx"), /path="\/foundry"/);
  assert.match(read("../src/components/MarketingNav.tsx"), /to: "\/foundry", label: "FLAVOR FOUNDRY"/);
  assert.match(read("../src/components/Footer.tsx"), /\/foundry/);
});

test("the overview reads its numbers from the shared libraries, not literals", () => {
  const src = read("../src/pages/FoundryOverview.tsx");
  for (const sym of ["FUNDING_RULES", "CUPPER_FEE_USD", "PLATFORM_SHARE_PCT", "MOQ_KG", "ROYALTY_SURCHARGE_BPS"]) assert.ok(src.includes(sym), sym);
  assert.match(src, /coming soon/i);
  assert.match(src, /Nano 7/);
});

test("no screen says buyers never pay fees without scoping it to marketplace trade", () => {
  for (const f of ["../src/pages/Pricing.tsx", "../src/components/payments/PaymentSheet.tsx"]) {
    const s = read(f);
    for (const m of s.matchAll(/[^.\n]*never pay[^.\n]*/gi)) assert.match(m[0], /marketplace|farmers/i, `${f}: ${m[0]}`);
  }
});

test("the Market Foundry panel uses the real minimums (kg), not the old 300/600/900 lb", () => {
  const s = read("../src/pages/Market.tsx");
  assert.ok(!s.includes("900 LB"));
  assert.match(s, /TIERS\.HOUSE\.moqKg/);
});

test("signed-out visitors do not start on Cherry Bulk or Vietnamese", () => {
  assert.match(read("../src/pages/Market.tsx"), /hasStoredSession\(window\.localStorage\)/);
  assert.match(read("../src/pages/Learn.tsx"), /tier === "farmer" && user \? "vi"/);
});
