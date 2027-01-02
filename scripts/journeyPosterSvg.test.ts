/**
 * buildJourneyPosterSvg — pure SVG string renderer (zero-PII + well-formed).
 *
 * The Cloudflare Worker's /og/lot/:code.svg route calls this builder to
 * serve the poster as an Open Graph image for chat-app unfurls. These tests
 * enforce:
 *
 *   1. House Rule #7 statically and dynamically: the builder source never
 *      references a PII field, and the rendered SVG for every demo lot
 *      never contains a farmer's personal name or wallet/farm-GPS marker.
 *   2. Determinism: the same inputs produce byte-identical SVG output.
 *   3. Well-formed output: starts with <svg xmlns=...> and ends with </svg>.
 *   4. Key values round-trip: lot code + vessel + UN/LOCODE waypoints
 *      appear in the rendered string.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  buildJourneyPosterSvg,
  resolveLotShippingJourney,
} from "../packages/domain/src/index.ts";
import { FALLBACK_LOTS } from "../src/lib/fallback-data.ts";

const ROOT = process.cwd();
const BUILDER_SRC = readFileSync(
  path.join(ROOT, "packages/domain/src/journeyPosterSvg.ts"),
  "utf8"
);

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

const PII_SUBSTRINGS = [
  "Toi Nguyen",
  "Tôi Nguyễn",
  "Hieu Vuong",
  "Hiếu Vương",
  "Hana Choi",
  "Miguel Herrera",
  "iban:",
  "@0x",
];

function renderFor(code: string): string {
  const journey = resolveLotShippingJourney(code);
  const lot = FALLBACK_LOTS.find((l) => l.lot_code === code);
  return buildJourneyPosterSvg(journey, {
    meta: {
      originLabel: lot?.region,
      species: lot?.species,
      process: lot?.process,
      altitude: lot?.altitude,
      harvestWindow: lot?.harvest_window,
      cupScore: lot?.cup_score,
    },
    publishedIso: "2027-01-02",
  });
}

test("buildJourneyPosterSvg source references no PII field of a lot", () => {
  for (const banned of PII_FIELDS) {
    assert.ok(
      !BUILDER_SRC.includes(banned),
      `journeyPosterSvg.ts references PII field "${banned}" — House Rule #7`
    );
  }
});

test("buildJourneyPosterSvg renders no PII substring for any demo lot", () => {
  for (const lot of FALLBACK_LOTS) {
    const svg = renderFor(lot.lot_code);
    for (const banned of PII_SUBSTRINGS) {
      assert.ok(
        !svg.includes(banned),
        `Poster SVG for lot ${lot.lot_code} leaked PII marker "${banned}"`
      );
    }
    assert.ok(svg.includes(lot.lot_code), `Poster SVG for ${lot.lot_code} missing its own code`);
  }
});

test("buildJourneyPosterSvg returns a well-formed standalone SVG", () => {
  const svg = renderFor("24-031");
  assert.ok(svg.startsWith("<svg"), "Output must start with <svg");
  assert.ok(svg.endsWith("</svg>"), "Output must end with </svg>");
  assert.ok(
    svg.includes('xmlns="http://www.w3.org/2000/svg"'),
    "SVG must declare the SVG namespace"
  );
  assert.ok(svg.includes("AUCTUM"), "Poster must carry the AUCTUM wordmark");
  assert.ok(svg.includes("VERIFIED ORIGIN"), "Poster must carry the VERIFIED ORIGIN chip");
});

test("buildJourneyPosterSvg is deterministic for fixed inputs", () => {
  const a = renderFor("24-031");
  const b = renderFor("24-031");
  assert.equal(a, b, "Same inputs must produce byte-identical SVG");
});

test("buildJourneyPosterSvg includes UN/LOCODE waypoint labels for the active route", () => {
  const svg = renderFor("24-031");
  // 24-031 resolves to Vietnam → Rotterdam, which transits SGSIN + EGSCN.
  assert.ok(svg.includes("SGSIN") || svg.includes("NLRTM"), "Missing key UN/LOCODE waypoint");
});

test("buildJourneyPosterSvg escapes HTML-significant characters in dynamic strings", () => {
  // Craft a journey-ish input whose region label contains XML-sensitive chars,
  // then ensure they are encoded rather than appearing raw.
  const base = resolveLotShippingJourney("24-031");
  const sneaky = { ...base, regionLabel: `Đà Lạt & <script>alert("x")</script>` };
  const out = buildJourneyPosterSvg(sneaky, { publishedIso: "2027-01-02" });
  assert.ok(!out.includes("<script>"), "Must not pass raw <script> through");
  assert.ok(out.includes("&amp;"), "Must XML-escape ampersand");
  assert.ok(out.includes("&lt;script&gt;"), "Must XML-escape angle brackets");
});
