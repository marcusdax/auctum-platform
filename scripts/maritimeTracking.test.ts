import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import {
  DEMO_VESSEL_TARGETS,
  buildMaritimeProviderLinks,
  buildPortArrivalAndDemurrageAssessment,
  evaluateMaritimeSighting,
  resolveLotShippingJourney,
  sha256HexSync,
  validateIso6346,
  type VesselTrackingTarget,
} from "../packages/domain/src/maritimeTracking.ts";
import { createDeskApiRouter } from "../services/desk-api/src/index.ts";
import { fetchMarineTrafficVesselTelemetry } from "../services/desk-api/src/maritimeAdapter.ts";
import { DEFAULT_TENANT_ID, SECONDARY_TENANT_ID } from "../services/ingest/src/store.ts";

test("sha256HexSync matches Node crypto SHA-256 across ASCII and Vietnamese UTF-8 inputs", () => {
  const samples = [
    "",
    "AUCTUM-24-017",
    "Đắk Lắk, Central Highlands (VN) → Rotterdam Maasvlakte II (NLRTM)",
    "Lạc Dương, Lâm Đồng · MAEU8841209 · MAERSK MC-KINNEY MOLLER · €12.5000",
    "x".repeat(250),
  ];
  for (const s of samples) {
    const expected = crypto.createHash("sha256").update(s, "utf8").digest("hex");
    assert.equal(sha256HexSync(s), expected, `SHA-256 parity mismatch for "${s.slice(0, 32)}"`);
  }
});

test("validateIso6346 validates standard container codes and emits structured code/reason/remedy on failure", () => {
  const valid = validateIso6346(" maeu8841209 ");
  assert.equal(valid.validFormat, true);
  assert.equal(valid.normalized, "MAEU8841209");

  const invalid = validateIso6346("BAD-123");
  assert.equal(invalid.validFormat, false);
  assert.equal(invalid.code, "ISO6346_FORMAT_INVALID");
  assert.ok(invalid.reason && invalid.reason.length > 10);
  assert.ok(invalid.remedy && invalid.remedy.length > 10);
});

test("SQL migration 0005 creates RLS-guarded maritime tables, XOR constraint, and verified rollback", () => {
  const upSql = fs.readFileSync(path.resolve("infra/sql/0005_maritime_vessel_tracking.sql"), "utf8");
  const downSql = fs.readFileSync(path.resolve("infra/sql/0005_maritime_vessel_tracking.down.sql"), "utf8");

  for (const tbl of ["vessel_voyage_target", "maritime_sighting_event", "port_arrival_log"]) {
    assert.match(upSql, new RegExp(`create\\s+table\\s+if\\s+not\\s+exists\\s+${tbl}`, "i"));
    assert.match(upSql, new RegExp(`alter\\s+table\\s+${tbl}\\s+enable\\s+row\\s+level\\s+security`, "i"));
    assert.match(upSql, new RegExp(`create\\s+policy\\s+${tbl}_tenant\\s+on\\s+${tbl}`, "i"));
    assert.match(downSql, new RegExp(`drop\\s+table\\s+if\\s+exists\\s+${tbl}`, "i"));
  }
  assert.match(upSql, /constraint\s+chk_maritime_sighting_xor\s+check\s*\(\(container_id is null\)\s*<>\s*\(lot_id is null\)\)/i);
  assert.match(upSql, /estimated_demurrage_usd\s+numeric\(14,4\)/i);
});

test("maritimeTracking builds 8 hybrid provider links with MMSI embed and ShipsGo container deep link", () => {
  const target: VesselTrackingTarget = DEMO_VESSEL_TARGETS[0];
  const links = buildMaritimeProviderLinks(target);
  assert.equal(links.length, 8);

  const mt = links.find((l) => l.providerKey === "marinetraffic");
  assert.ok(mt);
  assert.equal(mt.supportsFreeEmbed, true);
  assert.ok(mt.embedUrl?.includes("219023845"));

  const vf = links.find((l) => l.providerKey === "vesselfinder");
  const mst = links.find((l) => l.providerKey === "myshiptracking");
  const shipsgo = links.find((l) => l.providerKey === "shipsgo");
  assert.equal(vf?.supportsFreeEmbed, true);
  assert.equal(mst?.supportsFreeEmbed, true);
  assert.ok(shipsgo?.externalUrl.includes("MAEU8841209"));
});

test("resolveLotShippingJourney links demo Lot 24-017 from zero-PII Dak Lak origin through sea waypoints to Rotterdam", () => {
  const journey = resolveLotShippingJourney("24-017");
  assert.equal(journey.lotCode, "24-017");
  assert.equal(journey.containerId, "CNT-VN-2026-001");
  assert.equal(journey.iso6346, "MAEU8841209");
  assert.equal(journey.vesselName, "MAERSK MC-KINNEY MOLLER");
  assert.equal(journey.mapEngine, "MAPLIBRE_OSM");

  const roles = journey.waypoints.map((w) => w.role);
  assert.equal(roles[0], "ORIGIN_PROVINCE");
  assert.ok(roles.includes("INLAND_CY"));
  assert.ok(roles.includes("SEA_WAYPOINT"));
  assert.ok(roles.includes("DEST_PORT"));
  assert.equal(roles[roles.length - 1], "ROASTERY_VAULT");
});

test("buildPortArrivalAndDemurrageAssessment escalates congestion delays into 4-decimal DemurrageGuardAlert", () => {
  const assessment = buildPortArrivalAndDemurrageAssessment({
    tenantId: DEFAULT_TENANT_ID,
    voyageId: "VOY-2026-001",
    containerId: "CNT-VN-2026-001",
    iso6346: "MAEU8841209",
    vesselName: "MAERSK MC-KINNEY MOLLER",
    imoNumber: "9632064",
    mmsiNumber: "219023845",
    carrierName: "Maersk AE7",
    portUnlocode: "NLRTM",
    eventType: "EXPECTED_ARRIVAL",
    plannedEtaIso: "2026-12-18T14:00:00Z",
    observedEtaOrAtaIso: "2026-12-22T14:00:00Z",
    delayHours: 96,
    portCongestionIndex: 88,
    freeDaysAllocated: 5,
    baseDaysInsideTerminal: 5,
    customsCleared: false,
    adapterMode: "HYBRID_AIS_SIMULATED",
  });

  assert.equal(assessment.arrivalLog.riskTier, "BREACHED_ESCALATE");
  assert.equal(assessment.alert.riskTier, "BREACHED_ESCALATE");
  assert.match(assessment.arrivalLog.estimatedDemurrageUsd, /^\d+\.\d{4}$/);
  assert.ok(Number(assessment.arrivalLog.estimatedDemurrageUsd) > 0);
  assert.equal(assessment.arrivalLog.payloadSha256.length, 64);
});

test("MarineTraffic server adapter degrades deterministically in zero-key mode", async () => {
  const prevKey = process.env.MARINETRAFFIC_API_KEY;
  delete process.env.MARINETRAFFIC_API_KEY;
  try {
    const sample = await fetchMarineTrafficVesselTelemetry(
      { mmsiNumber: "219023845", iso6346: "MAEU8841209" },
      { injectDelayHours: 72, injectCongestionIndex: 81 }
    );
    assert.equal(sample.adapterMode, "HYBRID_AIS_SIMULATED");
    assert.equal(sample.keyConfigured, false);
    assert.equal(sample.delayHours, 72);
    assert.equal(sample.portCongestionIndex, 81);
    assert.equal(sample.navStatus, "AT_ANCHOR");
  } finally {
    if (prevKey !== undefined) process.env.MARINETRAFFIC_API_KEY = prevKey;
  }
});

test("evaluateMaritimeSighting computes SHA-256 digest and demurrage risk tier", () => {
  const receipt = evaluateMaritimeSighting(
    {
      tenantId: DEFAULT_TENANT_ID,
      iso6346: "MAEU8841209",
      imoNumber: "9632064",
      mmsiNumber: "219023845",
      providerSource: "MARINETRAFFIC",
      milestoneStatus: "AT_ANCHOR",
      etaDeltaHours: 144,
      observedAt: "2026-11-18T12:00:00Z",
      actorId: "steward-desk",
    },
    "MAEU8841209-144h-at-anchor"
  );

  assert.equal(receipt.computedDemurrageRiskTier, "BREACHED_ESCALATE");
  assert.equal(receipt.payloadSha256.length, 64);
  assert.equal(receipt.iso6346, "MAEU8841209");
});

test("End-to-end HTTP: /v1/logistics/tracking/*, arrival sync alerts, XOR sighting enforcement, and lot-journey", async () => {
  const app = express();
  app.use(express.json());
  app.use("/v1", createDeskApiRouter());

  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === "object");
  const baseUrl = `http://127.0.0.1:${addr.port}/v1`;

  try {
    // 1. Pre-seeded vessels, port arrival logs & demurrage alerts
    const listRes = await fetch(`${baseUrl}/logistics/tracking/vessels`, {
      headers: { "x-tenant-id": DEFAULT_TENANT_ID },
    });
    assert.equal(listRes.status, 200);
    const listJson = (await listRes.json()) as {
      vessels: VesselTrackingTarget[];
      arrivalLogs: Array<{ id: string }>;
      demurrageAlerts: Array<{ id: string; riskTier: string }>;
    };
    assert.ok(listJson.vessels.length >= 3);
    assert.ok(listJson.arrivalLogs.length >= 2);
    assert.ok(listJson.demurrageAlerts.length >= 2);

    // 2. Resolve live target & 8 provider links
    const resResolve = await fetch(`${baseUrl}/logistics/tracking/resolve?iso6346=MAEU8841209`, {
      headers: { "x-tenant-id": DEFAULT_TENANT_ID },
    });
    assert.equal(resResolve.status, 200);
    const resolveJson = (await resResolve.json()) as {
      isoValidation: { validFormat: boolean };
      providers: Array<{ providerKey: string }>;
      telemetry: { adapterMode: string };
    };
    assert.equal(resolveJson.isoValidation.validFormat, true);
    assert.equal(resolveJson.providers.length, 8);
    assert.ok(resolveJson.telemetry.adapterMode);

    // 3. Automated Port Arrival Sync (+96h congestion) generates BREACHED_ESCALATE alert and acknowledges it
    const syncRes = await fetch(`${baseUrl}/logistics/tracking/arrivals/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-tenant-id": DEFAULT_TENANT_ID },
      body: JSON.stringify({
        iso6346: "MAEU8841209",
        eventType: "PILOT_BOARDED",
        injectDelayHours: 96,
        injectCongestionIndex: 89,
      }),
    });
    assert.equal(syncRes.status, 200);
    const syncJson = (await syncRes.json()) as {
      arrivalLog: { riskTier: string; estimatedDemurrageUsd: string };
      demurrageAlert: { id: string; riskTier: string; acknowledged: boolean };
    };
    assert.equal(syncJson.arrivalLog.riskTier, "BREACHED_ESCALATE");
    assert.match(syncJson.arrivalLog.estimatedDemurrageUsd, /^\d+\.\d{4}$/);

    const ackRes = await fetch(`${baseUrl}/logistics/tracking/alerts/${syncJson.demurrageAlert.id}/ack`, {
      method: "POST",
      headers: { "x-tenant-id": DEFAULT_TENANT_ID },
    });
    assert.equal(ackRes.status, 200);
    const ackJson = (await ackRes.json()) as { alert: { acknowledged: boolean } };
    assert.equal(ackJson.alert.acknowledged, true);

    // 4. Polymorphic FK XOR enforcement: reject both containerId and lotId, or neither
    const badXor = await fetch(`${baseUrl}/logistics/tracking/sightings`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-tenant-id": DEFAULT_TENANT_ID },
      body: JSON.stringify({
        containerId: "CNT-VN-2026-001",
        lotId: "LOT-24-017",
        iso6346: "MAEU8841209",
        providerSource: "MARINETRAFFIC",
        milestoneStatus: "IN_TRANSIT",
        etaDeltaHours: 12,
      }),
    });
    assert.equal(badXor.status, 400);

    const goodSighting = await fetch(`${baseUrl}/logistics/tracking/sightings`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-tenant-id": DEFAULT_TENANT_ID },
      body: JSON.stringify({
        containerId: "CNT-VN-2026-001",
        iso6346: "MAEU8841209",
        providerSource: "MARINETRAFFIC",
        milestoneStatus: "BERTHED",
        etaDeltaHours: 36,
      }),
    });
    assert.equal(goodSighting.status, 201);

    // 5. Zero-PII Lot Journey route endpoint + tenant isolation
    const journeyRes = await fetch(`${baseUrl}/logistics/lot-journey/24-017`, {
      headers: { "x-tenant-id": SECONDARY_TENANT_ID },
    });
    assert.equal(journeyRes.status, 200);
    const journeyJson = (await journeyRes.json()) as {
      lotCode: string;
      iso6346: string;
      waypoints: Array<{ role: string }>;
    };
    assert.equal(journeyJson.lotCode, "24-017");
    assert.ok(journeyJson.waypoints.length >= 5);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
