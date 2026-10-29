import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";
import { GUIDES, guideForTier } from "../src/lib/guides.ts";

test("guideForTier maps every persona to a hosted guide", () => {
  assert.equal(guideForTier("farmer"), "farmer");
  assert.equal(guideForTier("roaster"), "roaster");
  assert.equal(guideForTier("shop"), "shop");
  assert.equal(guideForTier("consumer"), "cupper");
  assert.equal(guideForTier("partner"), "partner");
});

test("every guide PDF is in public/guides and under the 25 MiB Pages limit", () => {
  for (const g of Object.values(GUIDES)) {
    const f = `public${g.href}`;
    assert.ok(existsSync(f), f);
    assert.ok(statSync(f).size < 25 * 1024 * 1024, f);
    assert.equal(readFileSync(f).subarray(0, 4).toString(), "%PDF");
  }
});

test("internal docs are never hosted", () => {
  for (const f of ["public/guides/README.pdf", "public/guides/README.md", "public/guides/index.pdf"]) assert.ok(!existsSync(f), f);
});

test("sample migration flags rows, keeps samples out of the log and the checklist", () => {
  const sql = readFileSync("supabase/migrations/20261209000000_sample_data.sql", "utf8");
  for (const t of ["recipes", "recipe_versions", "farm_logs", "crm_contacts"]) assert.match(sql, new RegExp(`alter table public\\.${t}\\s+add column if not exists is_sample`));
  assert.match(sql, /log_append[\s\S]*when \(not new\.is_sample\)/);
  assert.match(sql, /append_only[\s\S]*when \(not old\.is_sample\)/);
  assert.match(sql, /from recipes where owner_id in \(uid, pid\) and not is_sample/);
  assert.match(sql, /remove_sample_data[\s\S]*delete from crm_contacts where account_id = uid and is_sample/);
});

test("Flavor Foundry guide is hosted and the Market RFQ shows the Oct 28 Foundry prices", () => {
  assert.equal(GUIDES.foundry.href, "/guides/foundry.pdf");
  const market = readFileSync("src/pages/Market.tsx", "utf8");
  assert.match(market, /"DESIGN & PROTOCOL FEE", "\$900 PER LOT — 50% CREDITABLE TO A LATER LOT"/);
  assert.match(market, /"LEDGER & ESCROW FEE", "1\.5% OF THE FARMER OSP, ON TOP"/);
  for (const f of ["src/pages/Market.tsx", "src/pages/Pricing.tsx", "src/pages/FoundryOverview.tsx", "src/components/foundry/LotFunding.tsx"])
    assert.doesNotMatch(readFileSync(f, "utf8"), /(?<![\d.])5% (FEE|fee)|LOT PRICE PLUS A 5%|CREDITED ON EXECUTION|CREDITED TO THE LOT/, f);
  assert.doesNotMatch(market, /\$250/);
});
