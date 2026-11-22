/**
 * Phase 1 EUDR + EU AI Act Art. 12 + K-Dense / MASTERNEX integration invariants.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  blocksEudrExport,
  computeProvenanceHash,
  evaluateBlendExport,
  validatePlotCoordinates,
} from "../src/lib/eudr.ts";
import { FARMER_TOOLS, planByCode } from "../src/lib/plans.ts";

test("EUDR blend gate blocks export whenever any component is pending, missing, rejected, or unchecked", () => {
  assert.equal(blocksEudrExport("valid"), false);
  assert.equal(blocksEudrExport("expiring"), false);
  assert.equal(blocksEudrExport("pending_check"), true);
  assert.equal(blocksEudrExport("missing"), true);
  assert.equal(blocksEudrExport("rejected"), true);
  assert.equal(blocksEudrExport("unchecked"), true);

  assert.deepEqual(evaluateBlendExport(["valid", "expiring"]), {
    cleared: true,
    blockedCount: 0,
    expiringCount: 1,
  });
  assert.deepEqual(evaluateBlendExport(["valid", "pending_check", "missing"]), {
    cleared: false,
    blockedCount: 2,
    expiringCount: 0,
  });
  assert.equal(evaluateBlendExport([]).cleared, false);
});

test("WGS84 / GeoJSON plot coordinate validator accepts valid points and closed polygons, rejects bad input", () => {
  const ptArr = validatePlotCoordinates('[{"lat": 8.123, "lon": 38.456}]');
  assert.equal(ptArr.valid, true);
  assert.equal(ptArr.format, "point-array");
  assert.equal(ptArr.vertexCount, 1);

  const geoPoly = validatePlotCoordinates(
    JSON.stringify({
      type: "Polygon",
      coordinates: [[[38.4, 8.1], [38.5, 8.1], [38.5, 8.2], [38.4, 8.1]]],
    }),
  );
  assert.equal(geoPoly.valid, true);
  assert.equal(geoPoly.format, "geojson");
  assert.equal(geoPoly.closedRing, true);
  assert.equal(geoPoly.vertexCount, 4);

  assert.equal(validatePlotCoordinates('[{"lat": 95, "lon": 38}]').valid, false);
  assert.equal(validatePlotCoordinates("not-json").valid, false);
  assert.equal(validatePlotCoordinates("[]").valid, false);
});

test("lot provenance chain hashing is deterministic and sensitive to prev_hash", async () => {
  const h1 = await computeProvenanceHash("lot-1", "harvested", "2026-11-21T00:00:00Z", null);
  const h1Again = await computeProvenanceHash("lot-1", "harvested", "2026-11-21T00:00:00Z", null);
  const h2 = await computeProvenanceHash("lot-1", "processed", "2026-11-22T00:00:00Z", h1);
  assert.equal(h1, h1Again);
  assert.notEqual(h1, h2);
  assert.ok(h1.length >= 16);
});

test("farmer-facing LotProvenanceShare.tsx uses zero regulatory jargon", () => {
  const src = readFileSync(new URL("../src/components/biz/LotProvenanceShare.tsx", import.meta.url), "utf8")
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("import "))
    .join("\n");
  for (const forbidden of [/\bEUDR\b/i, /\bDDS\b/, /\bpolygon\b/i, /Art\.\s*9/i, /TRACES-NT/i]) {
    assert.equal(forbidden.test(src), false, `LotProvenanceShare.tsx must not contain ${forbidden}`);
  }
});

test("new farmer and roaster EUDR tools are registered across data.ts, tool maps, and plans.ts", () => {
  const dataSrc = readFileSync(new URL("../src/components/primitives/data.ts", import.meta.url), "utf8");
  const farmerSrc = readFileSync(new URL("../src/components/primitives/farmertools.tsx", import.meta.url), "utf8");
  const roasterSrc = readFileSync(new URL("../src/components/primitives/roastertools.tsx", import.meta.url), "utf8");

  assert.ok(dataSrc.includes('"lot-provenance-share"'));
  assert.ok(farmerSrc.includes('"lot-provenance-share": LotProvenanceShareTool'));
  assert.ok(FARMER_TOOLS.includes("tool:lot-provenance-share"));

  const roasterPro = planByCode("roaster_pro")!;
  for (const slug of ["eudr-supplier-check", "eudr-dds-import", "blend-eudr-validator"]) {
    assert.ok(dataSrc.includes(`"${slug}"`), `${slug} in data.ts`);
    assert.ok(roasterSrc.includes(`"${slug}"`), `${slug} in roastertools.tsx`);
    assert.ok(roasterPro.features.includes(`tool:${slug}`), `${slug} in roaster_pro plan`);
  }
});

test("SQL migration 20261237000000_eudr_ai_act_tables enforces RLS, RISK_REVIEWER gate, and append-only audit receipts", () => {
  const sql = readFileSync(
    new URL("../supabase/migrations/20261237000000_eudr_ai_act_tables.sql", import.meta.url),
    "utf8",
  );
  assert.ok(sql.includes("enable row level security"));
  assert.ok(sql.includes("ladder_cred_ok(v_uid, 'RISK_REVIEWER')"));
  assert.ok(sql.includes("EUDR_DDS_SUBMITTER"));
  assert.ok(sql.includes("public.edu_credential_types"));
  assert.equal(/references\s+orgs\s*\(/i.test(sql), false, "must use account_id / tenant_stamp, not nonexistent orgs table");
  assert.equal(/for update.*on public\.ai_audit_receipts/i.test(sql), false, "ai_audit_receipts must remain append-only");
});
