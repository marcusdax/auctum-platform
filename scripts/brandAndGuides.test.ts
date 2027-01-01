import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { GUIDES, guideForDesk, guideForTier } from "../src/lib/guides.ts";
import {
  BRAND_LOCKUPS,
  BRAND_SEALS,
  CAMPAIGN_VISUALS,
  DESK_BADGES,
  OFFICIAL_STATIONERY,
} from "../src/lib/auctumBrandAssets.ts";

test("specialist desks map cleanly to Collector Guide 08, Steward Guide 09, and Warehouse Guide 10", () => {
  assert.equal(guideForTier("collector"), "collector");
  assert.equal(guideForTier("steward"), "steward");
  assert.equal(guideForTier("warehouse"), "warehouse");
  assert.equal(guideForDesk("collector", "farmer"), "collector");
  assert.equal(guideForDesk("steward", "roaster"), "steward");
  assert.equal(guideForDesk("warehouse", "roaster"), "warehouse");
  assert.equal(guideForDesk("standard", "roaster"), "roaster");
  assert.equal(GUIDES.collector.href, "/guides/collector.pdf");
  assert.equal(GUIDES.steward.href, "/guides/steward.pdf");
  assert.equal(GUIDES.warehouse.href, "/guides/warehouse.pdf");
  assert.equal(GUIDES.onePagerWarehouse.href, "/guides/one-pager-warehouse.pdf");
  assert.equal(GUIDES.collectorStewardBrochure.href, "/guides/collector-steward-brochure.pdf");
  assert.equal(GUIDES.userGuidesIndex.href, "/guides/user-guides-index.pdf");
});

test("all Brand Logo Kit SVGs, PNGs, specialist badges, letterheads, and campaign visuals exist locally", () => {
  for (const lockup of BRAND_LOCKUPS) {
    assert.ok(existsSync(`public${lockup.svgHref}`), lockup.svgHref);
    assert.ok(existsSync(`public${lockup.pngHref}`), lockup.pngHref);
    assert.match(readFileSync(`public${lockup.svgHref}`, "utf8"), /<svg\b/);
  }
  for (const seal of BRAND_SEALS) {
    assert.ok(existsSync(`public${seal.svgHref}`), seal.svgHref);
    assert.match(readFileSync(`public${seal.svgHref}`, "utf8"), /<svg\b/);
    if (seal.pngHref) assert.ok(existsSync(`public${seal.pngHref}`), seal.pngHref);
  }
  for (const badge of Object.values(DESK_BADGES)) {
    assert.ok(existsSync(`public${badge.svgHref}`), badge.svgHref);
    assert.ok(existsSync(`public${badge.pngHref}`), badge.pngHref);
    assert.ok(existsSync(`public${badge.guideHref}`), badge.guideHref);
    assert.ok(existsSync(`public${badge.onePagerHref}`), badge.onePagerHref);
  }
  for (const doc of OFFICIAL_STATIONERY) {
    assert.ok(existsSync(`public${doc.href}`), doc.href);
  }
  for (const asset of CAMPAIGN_VISUALS) {
    assert.ok(existsSync(`public${asset.src}`), asset.src);
  }
});
