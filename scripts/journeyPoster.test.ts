/**
 * JourneyPoster — zero-PII static guards.
 *
 * House Rule #7: no individual farmer name, phone, ID, wallet, or raw farm
 * GPS may reach any published journey surface. The poster renderer
 * (src/components/marketing/JourneyPoster.tsx) is pure — it takes only a
 * pre-resolved journey plus a whitelisted meta object. These tests enforce
 * that contract statically: the renderer must not reference a `producer`
 * field, a farmer `displayName`, a phone, a wallet, or raw farm GPS, and
 * the Marketing Studio Pro tab that feeds it must whitelist only the
 * region / species / process / altitude / harvest / cup-score columns of
 * the lot record, never the `producer` string (which in fallback data
 * bundles a farmer's personal name).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { STUDIO_TABS } from "../src/lib/marketingEngine.ts";

const ROOT = process.cwd();
const POSTER_SRC = readFileSync(
  path.join(ROOT, "src/components/marketing/JourneyPoster.tsx"),
  "utf8"
);
const TAB_SRC = readFileSync(
  path.join(ROOT, "src/components/oss/JourneyPosterTab.tsx"),
  "utf8"
);
const SHARE_SRC = readFileSync(path.join(ROOT, "src/pages/ShareLotPage.tsx"), "utf8");

const PII_FIELDS = [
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

test("JourneyPoster renderer references no PII field of a lot", () => {
  for (const banned of PII_FIELDS) {
    assert.ok(
      !POSTER_SRC.includes(banned),
      `JourneyPoster.tsx references PII field "${banned}" — House Rule #7`
    );
  }
});

test("JourneyPosterTab whitelists only safe lot columns into the poster meta", () => {
  for (const banned of PII_FIELDS) {
    assert.ok(
      !TAB_SRC.includes(banned),
      `JourneyPosterTab.tsx references PII field "${banned}" — House Rule #7`
    );
  }
  // Positive check: the tab must still wire region and harvest into meta.
  assert.ok(TAB_SRC.includes("lot?.region"), "JourneyPosterTab lost its region binding");
  assert.ok(TAB_SRC.includes("lot?.harvest_window"), "JourneyPosterTab lost its harvest_window binding");
});

test("ShareLotPage renders no PII field of a lot", () => {
  for (const banned of PII_FIELDS) {
    assert.ok(
      !SHARE_SRC.includes(banned),
      `ShareLotPage.tsx references PII field "${banned}" — House Rule #7`
    );
  }
});

test("STUDIO_TABS includes the Journey Poster module", () => {
  assert.ok(
    STUDIO_TABS.some((t) => t.id === "journey" && t.label === "Journey Poster"),
    "STUDIO_TABS missing the Journey Poster entry"
  );
});

test("JourneyPoster exposes xmlns so the exported SVG opens as a standalone file", () => {
  assert.ok(
    POSTER_SRC.includes('xmlns="http://www.w3.org/2000/svg"'),
    "Poster must set xmlns on the root SVG for serializeToString() exports"
  );
});
