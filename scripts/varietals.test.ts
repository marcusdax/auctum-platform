/**
 * Zero-PII tests for the Phase 4 varietal surfaces. The heatmap + ribbon
 * components are scanned statically to ensure they never reference a
 * banned PII field on a Lot.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = process.cwd();
const HEATMAP = readFileSync(
  path.join(ROOT, "src/components/map/VarietalHeatmap.tsx"),
  "utf8"
);
const RIBBON = readFileSync(
  path.join(ROOT, "src/components/map/CuppingRibbon.tsx"),
  "utf8"
);
const EUDR = readFileSync(
  path.join(ROOT, "src/components/map/EudrRegionAggregate.tsx"),
  "utf8"
);
const PAGE = readFileSync(path.join(ROOT, "src/pages/VarietalsPage.tsx"), "utf8");

const BANNED = [
  ".producer",
  ".displayName",
  ".phone",
  ".walletAddress",
  ".wallet_address",
  ".farmLat",
  ".farmLng",
  "farm_lat",
  "farm_lng",
];

test("VarietalHeatmap references no PII field", () => {
  for (const b of BANNED) {
    assert.ok(!HEATMAP.includes(b), `VarietalHeatmap.tsx references PII field "${b}"`);
  }
});

test("CuppingRibbon references no PII field", () => {
  for (const b of BANNED) {
    assert.ok(!RIBBON.includes(b), `CuppingRibbon.tsx references PII field "${b}"`);
  }
});

test("VarietalsPage references no PII field", () => {
  for (const b of BANNED) {
    assert.ok(!PAGE.includes(b), `VarietalsPage.tsx references PII field "${b}"`);
  }
});

test("EudrRegionAggregate references no PII field and renders no per-plot coordinates", () => {
  for (const b of BANNED) {
    assert.ok(!EUDR.includes(b), `EudrRegionAggregate.tsx references PII field "${b}"`);
  }
  assert.ok(
    !/coordinates\s*:\s*\[/.test(EUDR),
    "EudrRegionAggregate.tsx must not include any hand-written coordinate array"
  );
  assert.ok(
    !/farmerCode/.test(EUDR),
    "EudrRegionAggregate.tsx must not surface any farmerCode"
  );
});

test("Varietal surfaces read the public columns we expect", () => {
  assert.ok(HEATMAP.includes("lot.region") && HEATMAP.includes("lot.species"), "heatmap must group by region + species");
  assert.ok(RIBBON.includes("cup_score"), "ribbon must show cup_score");
  assert.ok(PAGE.includes("FALLBACK_LOTS"), "page must hand FALLBACK_LOTS down");
});
