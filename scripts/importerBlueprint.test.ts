import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import express from "express";
import {
  authenticateNirSample,
  disambiguateCanopySeries,
  evaluateShelfLifeAndOta,
  simulateDifferentialExposure,
  validateIso6346ContainerId,
} from "../packages/domain/src/index.ts";
import {
  issuePairingCode,
  listPairedDevices,
  pushDeviceInboxCommand,
  recordDeviceHeartbeat,
  registerPairedDevice,
  revokePairedDevice,
} from "../services/ingest/src/index.ts";
import { createDeskApiRouter } from "../services/desk-api/src/index.ts";

test("ShelfLife & Sweat Guard distinguishes safe hermetic lots from critical OTA / mold lots", () => {
  const safe = evaluateShelfLifeAndOta({
    lotId: "LOT-SAFE-1",
    moisturePct: 11.4,
    waterActivity: 0.56,
    storageTempC: 16,
    packaging: "hermetic",
    process: "washed",
    initialCupScore: 87.0,
  });
  assert.equal(safe.otaRiskTier, "SAFE");
  assert.equal(safe.fefoPriority, "STANDARD");
  assert.equal(safe.gatePass, true);
  assert.equal(safe.trajectory.length, 13);
  assert.ok(safe.predictedCupScore6m > 85.5);

  const critical = evaluateShelfLifeAndOta({
    lotId: "LOT-CRIT-1",
    moisturePct: 13.4,
    waterActivity: 0.74,
    storageTempC: 28,
    packaging: "jute",
    process: "natural",
    initialCupScore: 84.0,
  });
  assert.equal(critical.otaRiskTier, "CRITICAL");
  assert.equal(critical.fefoPriority, "HOLD_LAB_ASSAY");
  assert.equal(critical.gatePass, false);
  assert.equal(critical.reasonCode, "OTA_AND_MOLD_CRITICAL");
  assert.ok(critical.remedy.includes("Ochratoxin A"));
});

test("SpecLab FT-NIR authenticates pure washed Arabica and flags undeclared Robusta admixture", () => {
  const pure = authenticateNirSample({
    lotId: "LOT-ARABICA-1",
    declaredSpecies: "arabica",
    declaredProcess: "washed",
    declaredOrigin: "Yirgacheffe, ET",
    caffeinePct: 1.12,
    sucrosePct: 7.8,
    cga5CqaPct: 5.4,
    trigonellinePct: 1.08,
    caffeoyltyrosineScore: 0.03,
    ohPeak1925Abs: 0.55,
  });
  assert.equal(pure.status, "AUTH_VERIFIED");
  assert.equal(pure.inferredSpecies, "arabica");
  assert.equal(pure.spectrum.length, 33);

  const adulterated = authenticateNirSample({
    lotId: "LOT-ADULT-1",
    declaredSpecies: "arabica",
    declaredProcess: "washed",
    declaredOrigin: "Central Highlands, VN",
    caffeinePct: 2.15,
    sucrosePct: 4.1,
    cga5CqaPct: 6.1,
    trigonellinePct: 0.72,
    caffeoyltyrosineScore: 0.78,
    ohPeak1925Abs: 0.58,
  });
  assert.equal(adulterated.status, "ADULTERATION_ALERT");
  assert.equal(adulterated.reasonCode, "SPECIES_ADULTERATION_SUSPECTED");
  assert.ok(adulterated.estimatedRobustaBlendPct >= 50);
});

test("Canopy Watch 2.0 separates shade-pruning false positives from structural clearing without auto-holding", () => {
  const fp = disambiguateCanopySeries({
    plotId: "PLT-FP-01",
    region: "Dak Lak, VN",
    hasFieldAuditPhotos: true,
    observations: [
      { period: "2019 Q4", sentinel2Ndvi: 0.78, sentinel1SarIndex: 0.74, cloudCoverPct: 14 },
      { period: "2020 Q4", sentinel2Ndvi: 0.77, sentinel1SarIndex: 0.73, cloudCoverPct: 18 },
      { period: "2024 Q2", sentinel2Ndvi: 0.55, sentinel1SarIndex: 0.70, cloudCoverPct: 45 },
      { period: "2026 Q4", sentinel2Ndvi: 0.76, sentinel1SarIndex: 0.74, cloudCoverPct: 12 },
    ],
  });
  assert.equal(fp.classification, "AGROFORESTRY_FALSE_POSITIVE");
  assert.equal(fp.autoHoldApplied, false);
  assert.equal(fp.appealEligible, true);

  const clearing = disambiguateCanopySeries({
    plotId: "PLT-CLR-02",
    region: "Gia Lai, VN",
    observations: [
      { period: "2019 Q4", sentinel2Ndvi: 0.80, sentinel1SarIndex: 0.76, cloudCoverPct: 15 },
      { period: "2020 Q4", sentinel2Ndvi: 0.79, sentinel1SarIndex: 0.75, cloudCoverPct: 20 },
      { period: "2023 Q2", sentinel2Ndvi: 0.34, sentinel1SarIndex: 0.32, cloudCoverPct: 22 },
      { period: "2026 Q4", sentinel2Ndvi: 0.36, sentinel1SarIndex: 0.33, cloudCoverPct: 14 },
    ],
  });
  assert.equal(clearing.classification, "STRUCTURAL_CLEARING_REVIEW");
  assert.equal(clearing.autoHoldApplied, false);
  assert.ok(clearing.decisionNeeded);
});

test("Margin Shield verifies ISO 6346 container check digits and computes exact numeric(14,4) VaR stress", () => {
  // Valid ISO 6346 container ID: CSQU3054383 (ISO 6346 official standard example)
  const valid = validateIso6346ContainerId("CSQU3054383");
  assert.equal(valid.valid, true);
  assert.equal(valid.expectedCheckDigit, 3);

  const tampered = validateIso6346ContainerId("CSQU3054389");
  assert.equal(tampered.valid, false);
  assert.equal(tampered.reasonCode, "ISO6346_CHECK_DIGIT_MISMATCH");
  assert.equal(tampered.expectedCheckDigit, 3);

  const stress = simulateDifferentialExposure({
    bookName: "Q1-2027 Book",
    unfixedContainers: 6,
    iceCentsPerLb: 348.5,
    originDifferentialCents: 24,
    shockCentsPerLb: -25,
    hedgeCoveragePct: 20,
  });
  assert.match(stress.unhedgedPnlUsd, /^-\d+\.\d{4}$/);
  assert.match(stress.estimatedMarginCallUsd, /^\d+\.\d{4}$/);
  assert.equal(stress.riskStatus, "ACTION_REQUIRED");
});

test("Persona-scoped Field Pairing enforces RBAC, single-use redemption, inbox return path, and revocation", () => {
  const tenantId = crypto.randomUUID();

  // 1. RBAC rejection: QC persona must NOT be allowed to pair logistics stuffing supervisor
  const forbidden = issuePairingCode({
    tenantId,
    createdBy: "qc-user",
    issuedByPersona: "qc",
    actorRole: "logistics",
  });
  assert.ok(forbidden.problem);
  assert.equal(forbidden.problem?.status, 403);
  assert.equal(forbidden.problem?.code, "PAIRING_SCOPE_FORBIDDEN");

  // 2. Authorized persona mints Crockford Base32 code + QR URI
  const minted = issuePairingCode({
    tenantId,
    createdBy: "compliance-lead",
    issuedByPersona: "compliance",
    actorRole: "auditor",
    regionShard: "vn-central-highlands",
    deviceLabel: "DL-AUD-077",
  });
  assert.equal(minted.problem, undefined);
  assert.match(minted.code, /^AUCT-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
  assert.ok(minted.qrUri?.startsWith("auctum://pair?v=1"));

  // 3. Handset pairs once and receives signed DeviceCert
  const deviceId = crypto.randomUUID();
  const paired = registerPairedDevice({
    tenantId,
    pairingCode: minted.code,
    deviceId,
    label: "DL-AUD-077",
    publicKeyEd25519: "-----BEGIN PUBLIC KEY-----\nTESTKEY1234567890\n-----END PUBLIC KEY-----",
    publicKeyMlDsa: "mldsa87:testkey",
    keyAttestationLevel: "strongbox",
  });
  assert.equal(paired.ok, true);
  if (paired.ok) {
    assert.equal(paired.device.actorRole, "auditor");
    assert.equal(paired.device.keyAttestationLevel, "strongbox");
    assert.equal(paired.deviceCert.certSha256.length, 64);
  }

  // 4. Replay of single-use code is rejected
  const replay = registerPairedDevice({
    tenantId,
    pairingCode: minted.code,
    deviceId: crypto.randomUUID(),
    label: "CLONE",
    publicKeyEd25519: "-----BEGIN PUBLIC KEY-----\nCLONE1234567890\n-----END PUBLIC KEY-----",
  });
  assert.equal(replay.ok, false);
  if (!replay.ok) assert.equal(replay.problem.code, "PAIRING_CODE_USED");

  // 5. Return-path command queued & delivered on heartbeat
  const pushed = pushDeviceInboxCommand({
    tenantId,
    deviceId,
    topic: "register.updated.v1",
    payload: { overlapPlotId: "VN-DL-PLOT-088" },
    issuedBy: "compliance-lead",
  });
  assert.equal(pushed.ok, true);

  const hb = recordDeviceHeartbeat({ tenantId, deviceId, latencyMs: 112, outboxPendingCount: 1 });
  assert.equal(hb.ok, true);
  if (hb.ok) {
    assert.equal(hb.revoked, false);
    assert.equal(hb.pendingInbox.length, 1);
    assert.equal(hb.pendingInbox[0].topic, "register.updated.v1");
  }

  // 6. Revocation locks device & queues device.revoked.v1
  const rev = revokePairedDevice({
    tenantId,
    deviceId,
    actorUid: "steward-admin",
    reasonCode: "lost_device",
  });
  assert.equal(rev.ok, true);
  const fleet = listPairedDevices(tenantId);
  assert.equal(fleet.length, 1);
  assert.ok(fleet[0].revokedAt);
});

test("Desk API router serves new /v1/devices, /v1/science/*, /v1/eo/disambiguate, /v1/forecast/var-stress, and /v1/documents/iso6346 routes", async () => {
  const app = express();
  app.use(express.json());
  app.use("/v1", createDeskApiRouter());

  const server = app.listen(0);
  try {
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const base = `http://127.0.0.1:${address.port}/v1`;

    const devRes = await fetch(`${base}/devices`);
    assert.equal(devRes.status, 200);
    const devJson = await devRes.json();
    assert.ok(Array.isArray(devJson.devices) && devJson.devices.length >= 1);

    const shelfRes = await fetch(`${base}/science/shelf-life`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ moisturePct: 11.3, waterActivity: 0.55, storageTempC: 15, packaging: "hermetic" }),
    });
    assert.equal(shelfRes.status, 200);
    const shelfJson = await shelfRes.json();
    assert.equal(shelfJson.otaRiskTier, "SAFE");

    const nirRes = await fetch(`${base}/science/nir-authenticate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ declaredSpecies: "arabica", caffeinePct: 1.1, sucrosePct: 7.6, caffeoyltyrosineScore: 0.02 }),
    });
    assert.equal(nirRes.status, 200);
    const nirJson = await nirRes.json();
    assert.equal(nirJson.status, "AUTH_VERIFIED");

    const eoRes = await fetch(`${base}/eo/disambiguate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plotId: "VN-DL-PLOT-088", hasFieldAuditPhotos: true }),
    });
    assert.equal(eoRes.status, 200);
    const eoJson = await eoRes.json();
    assert.equal(eoJson.classification, "AGROFORESTRY_FALSE_POSITIVE");

    const isoBadRes = await fetch(`${base}/documents/iso6346`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ containerId: "CSQU3054389" }),
    });
    assert.equal(isoBadRes.status, 422);

    const varRes = await fetch(`${base}/forecast/var-stress`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ unfixedContainers: 4, shockCentsPerLb: -15, hedgeCoveragePct: 50 }),
    });
    assert.equal(varRes.status, 200);
    const varJson = await varRes.json();
    assert.ok(varJson.unhedgedPnlUsd.startsWith("-"));
  } finally {
    server.close();
  }
});
