import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFileSync } from "node:fs";
import express from "express";
import {
  CHAIN_TEST_VECTOR,
  canonicalJson,
  computeMerkleRootAndProofs,
  generateDeviceSigningIdentity,
  hashChainLeaf,
  sealEvidencePacket,
  verifyHybridRootSignature,
  verifyMerkleInclusion,
  verifySealedPacket,
} from "../packages/chain/src/index.ts";
import {
  canonicalJsonBrowser,
  hashLeafInBrowser,
  verifyHashInBrowser,
} from "../packages/chain/src/browserVerify.ts";
import {
  addMoney,
  compareMoney,
  computePayoutFromGramsAndRate,
  evaluateContainerMassBalance,
  evaluateLotGate,
  gramsToKgString,
  kgToIntegerGrams,
  mulMoneyPct,
  parseMoneyToScaled,
  subMoney,
  validateEudrPlotGeometry,
} from "../packages/domain/src/index.ts";
import { contrastRatio, WCAG_AA_CHECKLIST } from "../packages/tokens/src/index.ts";
import { buildEudrFilingPack } from "../tools/filing-pack/src/index.ts";
import { createDeskApiRouter } from "../services/desk-api/src/index.ts";
import { DEFAULT_TENANT_ID, SECONDARY_TENANT_ID } from "../services/ingest/src/store.ts";

async function withDeskServer(
  run: (baseUrl: string) => Promise<void>
): Promise<void> {
  const app = express();
  app.use(express.json({ limit: "2mb" }));
  app.use("/v1", createDeskApiRouter());
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  if (!addr || typeof addr === "string") {
    server.close();
    throw new Error("Expected ephemeral TCP port");
  }
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    await run(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
}

async function apiJson<T = Record<string, unknown>>(
  url: string,
  init: RequestInit = {}
): Promise<{ status: number; body: T }> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init.headers || {}),
    },
  });
  const body = (await res.json()) as T;
  return { status: res.status, body };
}

test("@auctum/chain canonical JSON, Merkle inclusion, tamper detection, and browser parity", async () => {
  const a = canonicalJson({ b: 2, a: 1, nested: { z: true, y: "x" } });
  const b = canonicalJson({ nested: { y: "x", z: true }, a: 1, b: 2 });
  assert.equal(a, b);
  assert.equal(a, canonicalJsonBrowser({ nested: { y: "x", z: true }, a: 1, b: 2 }));

  assert.equal(
    hashChainLeaf(CHAIN_TEST_VECTOR.leafPayload),
    CHAIN_TEST_VECTOR.expectedLeafHash
  );
  const browserLeaf = await hashLeafInBrowser(CHAIN_TEST_VECTOR.leafPayload);
  assert.equal(browserLeaf, CHAIN_TEST_VECTOR.expectedLeafHash);
  assert.equal(browserLeaf, CHAIN_TEST_VECTOR.merkleRootSingle);
  assert.equal(await verifyHashInBrowser({ a: 1, b: 2 }, (await import("node:crypto")).createHash("sha256").update(canonicalJson({ a: 1, b: 2 })).digest("hex")), true);

  const identity = generateDeviceSigningIdentity("unit-test-handset");
  const packet = sealEvidencePacket({
    tenantId: DEFAULT_TENANT_ID,
    deviceId: "11111111-1111-4111-8111-222222222222",
    kind: "intake.graded",
    sealedAt: "2026-12-14T08:30:00.000Z",
    records: [
      {
        id: "r1",
        kind: "intake.graded",
        tenantId: DEFAULT_TENANT_ID,
        sealedAt: "2026-12-14T08:30:00.000Z",
        payload: { lotId: "LOT-T1", netG: 500000 },
      },
      {
        id: "r2",
        kind: "intake.graded",
        tenantId: DEFAULT_TENANT_ID,
        sealedAt: "2026-12-14T08:30:00.000Z",
        payload: { lotId: "LOT-T2", netG: 750000 },
      },
    ],
    identity,
  });

  const ok = verifySealedPacket(packet, identity.publicKeyPem);
  assert.equal(ok.valid, true);

  const { root, proofs } = computeMerkleRootAndProofs(packet.recordHashes);
  assert.equal(root, packet.merkleRoot);
  assert.equal(verifyMerkleInclusion(packet.recordHashes[1], proofs[1], root), true);

  // Tamper record payload -> MERKLE_ROOT_MISMATCH
  const tampered = structuredClone(packet);
  (tampered.records[0].payload as Record<string, unknown>).netG = 999999;
  const tamperedCheck = verifySealedPacket(tampered, identity.publicKeyPem);
  assert.equal(tamperedCheck.valid, false);
  assert.equal(tamperedCheck.code, "MERKLE_ROOT_MISMATCH");

  // Wrong device public key -> DEVICE_KEY_MISMATCH
  const otherDevice = generateDeviceSigningIdentity("rogue-handset");
  const sigMismatch = verifyHybridRootSignature(
    packet.merkleRoot,
    packet.signature,
    otherDevice.publicKeyPem
  );
  assert.equal(sigMismatch.valid, false);
  assert.equal(sigMismatch.reasonCode, "DEVICE_KEY_MISMATCH");
});

test("@auctum/domain deterministic decimal money, integer grams, EUDR >4ha enforcement, and gate rules", () => {
  // 0.1 + 0.2 floating point trap avoided with BigInt scaled decimal
  assert.equal(addMoney("0.1000", "0.2000"), "0.3000");
  assert.equal(subMoney("5.7000", "3.0000"), "2.7000");
  assert.equal(mulMoneyPct("1.4800", "115.0000"), "1.7020");
  assert.equal(compareMoney("3.0000", "2.9999"), 1);
  assert.equal(parseMoneyToScaled("3.0000"), 30000n);
  assert.equal(kgToIntegerGrams(18000.125), 18000125);
  assert.equal(gramsToKgString(18000125), "18000.125");

  const payout = computePayoutFromGramsAndRate(18000000, "3.0000");
  assert.equal(payout.formulaVersion, "money-v1.0");
  assert.equal(payout.netGrams, 18000000);
  assert.match(payout.totalUsd, /^\d+\.\d{4}$/);

  // EUDR Art. 9: > 4 ha Point rejected with POLYGON_REQUIRED_OVER_4HA
  const over4Point = validateEudrPlotGeometry({
    plotId: "PLOT-OVER-4",
    farmerCode: "FC-99",
    countryCode: "VN",
    areaHa: 4.5,
    geometryType: "Point",
    coordinates: [108.1124123, 12.7122456],
    packetRoot: "0".repeat(64),
  });
  assert.equal(over4Point.valid, false);
  assert.equal(over4Point.code, "POLYGON_REQUIRED_OVER_4HA");

  // EUDR Art. 9: <= 4 ha Point valid & normalized to 6 decimals
  const smallPoint = validateEudrPlotGeometry({
    plotId: "PLOT-UNDER-4",
    farmerCode: "FC-98",
    countryCode: "VN",
    areaHa: 2.25,
    geometryType: "Point",
    coordinates: [108.11241234, 12.71224567],
    packetRoot: "0".repeat(64),
  });
  assert.equal(smallPoint.valid, true);
  assert.deepEqual(smallPoint.normalizedCoordinates, [108.112412, 12.712246]);

  // Gate holds with explicit code, reason, remedy
  const blockedGate = evaluateLotGate({
    lotId: "LOT-HOLD",
    cupScore: 82.0,
    netGrams: 1000000,
    cherryGrams: 5000000,
    paidUsdPerLb: "2.4000",
    marketBenchUsdPerLb: "1.4800",
    salePriceUsdPerLb: "4.0000",
    farmerDirectUpsidePct: "72.0000",
    daysSinceDelivery: 10,
    eudrPlotsValid: true,
    overlappingPlotIds: ["PLOT-X"],
    openCanopyAlerts: 1,
    documentWeightVariancePct: 0.2,
    sealMismatch: false,
    moisturePct: 11.2,
    auditOutcome: "pass",
  });
  assert.equal(blockedGate.verdict, "hold");
  const codes = blockedGate.reasons.map((r) => r.code);
  assert.ok(codes.includes("BOUNDARY_OVERLAP"));
  assert.ok(codes.includes("FLOOR_DEFICIT"));
  assert.ok(codes.includes("NADE-2.0"));
  assert.ok(codes.includes("GAP-3"));
  assert.ok(blockedGate.decisionNeeded);

  // Container mass balance +/-0.5% check
  const passMb = evaluateContainerMassBalance({
    containerId: "C1",
    scaleGrams: 30018000,
    lotWeightsGrams: [
      { lotId: "L1", netGrams: 18000000 },
      { lotId: "L2", netGrams: 12000000 },
    ],
  });
  assert.equal(passMb.withinTolerance, true);

  const failMb = evaluateContainerMassBalance({
    containerId: "C1",
    scaleGrams: 30400000,
    lotWeightsGrams: [{ lotId: "L1", netGrams: 30000000 }],
  });
  assert.equal(failMb.withinTolerance, false);
  assert.equal(failMb.code, "CONTAINER_MASS_BALANCE_DRIFT");
});

test("@auctum/tokens meets WCAG 2.2 AA contrast ratios across all checklist pairs", () => {
  for (const item of WCAG_AA_CHECKLIST) {
    const ratio = contrastRatio(item.fg, item.bg);
    assert.ok(
      ratio >= item.minRatio,
      `Contrast pair ${item.pair} (${ratio}) fell below ${item.minRatio}`
    );
  }
});

test("tools/filing-pack builds Sprint 0 EUDR GeoJSON and TRACES-NT DDS CSV deterministically", () => {
  const pack = buildEudrFilingPack({
    containerId: "CNT-VN-2026-001",
    iso6346: "MAEU8841209",
    operatorEori: "DK9988776655",
    referenceNumber: "EU-DDS-2026-001",
    hsCode: "0901.11.00",
    scientificName: "Coffea canephora",
    lots: [
      {
        lotId: "VN-DL-2701",
        netGrams: 18000000,
        plots: [
          {
            plotId: "VN-DL-PLOT-088",
            farmerCode: "FC-DL-088",
            countryCode: "VN",
            geometryType: "Polygon",
            coordinates: [
              [108.1124, 12.7122],
              [108.1141, 12.7122],
              [108.1141, 12.7138],
              [108.1124, 12.7138],
              [108.1124, 12.7122],
            ],
            packetRoot: "0".repeat(64),
          },
        ],
      },
    ],
  });

  assert.equal(pack.valid, true);
  assert.equal(pack.totalNetKg, "18000.000");
  assert.equal(pack.plotCount, 1);
  assert.equal(pack.geojson.type, "FeatureCollection");
  assert.match(pack.tracesCsv, /^reference_number,operator_eori,/);
  assert.match(pack.tracesCsv, /EU-DDS-2026-001,DK9988776655,0901\.11\.00/);
  assert.equal(pack.packSha256.length, 64);
});

test("infra/sql/0001_tenant_vault_rls.sql enforces RLS on every tenant_id table, numeric(14,4), bigint grams, and zero polymorphic FKs", () => {
  const sql = readFileSync("infra/sql/0001_tenant_vault_rls.sql", "utf8");
  const tableBlocks = [...sql.matchAll(/create table if not exists (\w+) \(([\s\S]*?)\);/g)];
  assert.ok(tableBlocks.length >= 16);

  for (const [, tableName, body] of tableBlocks) {
    assert.doesNotMatch(body, /_type\b.*_id\b|entity_type\b/i, `Polymorphic FK suspect in ${tableName}`);
    if (/\btenant_id\b/.test(body)) {
      assert.match(
        sql,
        new RegExp(`alter table ${tableName} enable row level security;`),
        `Missing ENABLE ROW LEVEL SECURITY on ${tableName}`
      );
      assert.match(
        sql,
        new RegExp(`create policy ${tableName}_tenant on ${tableName}`),
        `Missing RLS tenant policy on ${tableName}`
      );
    }
  }
  assert.match(sql, /paid_usd numeric\(14,4\)/);
  assert.match(sql, /net_g bigint/);
  assert.match(sql, /scale_g bigint/);
});

test("Desk API & Ingest HTTP workflow: pairing, idempotent packets, overlaps, filings, decisions, voice consent, canopy, green-grade, proof link, and tenant isolation", async () => {
  await withDeskServer(async (baseUrl) => {
    // 1. OpenAPI contract + Flags
    const openapi = await apiJson<{ openapi: string; paths: Record<string, unknown> }>(`${baseUrl}/v1/openapi.json`);
    assert.equal(openapi.status, 200);
    assert.equal(openapi.body.openapi, "3.1.0");
    assert.ok(openapi.body.paths["/v1/lots"]);

    // 2. Pair field device & verify idempotent packet upload + overlap detection
    const pairCodeRes = await apiJson<{ code: string }>(`${baseUrl}/v1/pairing-codes`, {
      method: "POST",
      body: JSON.stringify({ createdBy: "test-admin", ttlMinutes: 15 }),
    });
    assert.equal(pairCodeRes.status, 201);
    const deviceId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const devId = generateDeviceSigningIdentity("test-collector");
    const pairRes = await apiJson<{ ok: boolean }>(`${baseUrl}/v1/devices/pair`, {
      method: "POST",
      body: JSON.stringify({
        pairingCode: pairCodeRes.body.code,
        deviceId,
        label: "Test Collector Handset",
        publicKeyEd25519: devId.publicKeyPem,
      }),
    });
    assert.equal(pairRes.status, 201);

    // Packet intentionally overlaps VN-DL-PLOT-088 ([108.1124..108.1141, 12.7122..12.7138])
    const overlapPacket = sealEvidencePacket({
      tenantId: DEFAULT_TENANT_ID,
      deviceId,
      kind: "plot.sealed",
      sealedAt: "2026-12-14T10:00:00.000Z",
      records: [
        {
          id: "rec-overlap-test",
          kind: "plot.sealed",
          tenantId: DEFAULT_TENANT_ID,
          sealedAt: "2026-12-14T10:00:00.000Z",
          payload: {
            plotId: "VN-DL-PLOT-NEW-TEST",
            farmerCode: "FC-TEST-99",
            countryCode: "VN",
            geometryType: "Polygon",
            coordinates: [
              [108.1130, 12.7128],
              [108.1148, 12.7128],
              [108.1148, 12.7145],
              [108.1130, 12.7145],
              [108.1130, 12.7128],
            ],
          },
        },
      ],
      identity: devId,
    });

    const upload1 = await apiJson<{
      idempotentReplay: boolean;
      overlapsDetected: Array<{ plotId: string; overlappingPlotIds: string[] }>;
    }>(`${baseUrl}/v1/packets`, {
      method: "POST",
      headers: { "idempotency-key": overlapPacket.merkleRoot },
      body: JSON.stringify(overlapPacket),
    });
    assert.equal(upload1.status, 201);
    assert.equal(upload1.body.idempotentReplay, false);
    assert.equal(upload1.body.overlapsDetected[0].plotId, "VN-DL-PLOT-NEW-TEST");
    assert.ok(upload1.body.overlapsDetected[0].overlappingPlotIds.includes("VN-DL-PLOT-088"));

    // Duplicate 2G retry with identical Idempotency-Key -> 200 idempotentReplay: true
    const upload2 = await apiJson<{ idempotentReplay: boolean }>(`${baseUrl}/v1/packets`, {
      method: "POST",
      headers: { "idempotency-key": overlapPacket.merkleRoot },
      body: JSON.stringify(overlapPacket),
    });
    assert.equal(upload2.status, 200);
    assert.equal(upload2.body.idempotentReplay, true);

    // Outbox contains register.updated.v1
    const outboxRes = await apiJson<{ events: Array<{ topic: string }> }>(`${baseUrl}/v1/outbox?topic=register.updated.v1`);
    assert.equal(outboxRes.status, 200);
    assert.ok(outboxRes.body.events.length >= 1);

    // 3. Container mass balance + EUDR Filing Draft & Human-Confirmed Submit
    const cntRes = await apiJson<{ massBalance: { withinTolerance: boolean } }>(`${baseUrl}/v1/containers/CNT-VN-2026-001`);
    assert.equal(cntRes.status, 200);
    assert.equal(cntRes.body.massBalance.withinTolerance, true);

    const draftRes = await apiJson<{ filing: { id: string; status: string } }>(`${baseUrl}/v1/containers/CNT-VN-2026-001/filings`, {
      method: "POST",
      body: JSON.stringify({ operatorEori: "DK9988776655" }),
    });
    assert.equal(draftRes.status, 201);
    const filingId = draftRes.body.filing.id;

    // Submit without human confirmation -> 422
    const unconfirmedSubmit = await apiJson<{ code: string }>(`${baseUrl}/v1/filings/${filingId}/submit`, {
      method: "POST",
      body: JSON.stringify({ confirmHumanReview: false }),
    });
    assert.equal(unconfirmedSubmit.status, 422);
    assert.equal(unconfirmedSubmit.body.code, "HUMAN_CONFIRMATION_REQUIRED");

    // Submit with human confirmation -> 200 & filing.submitted.v1 in outbox
    const confirmedSubmit = await apiJson<{ filing: { status: string } }>(`${baseUrl}/v1/filings/${filingId}/submit`, {
      method: "POST",
      body: JSON.stringify({ confirmHumanReview: true }),
    });
    assert.equal(confirmedSubmit.status, 200);
    assert.equal(confirmedSubmit.body.filing.status, "submitted");

    // 4. Ship/Hold Gate Decision: VN-DL-2702 blocked on ship, VN-LD-2703 allowed
    const blockedShip = await apiJson<{ code: string }>(`${baseUrl}/v1/lots/VN-DL-2702/decisions`, {
      method: "POST",
      body: JSON.stringify({ verdict: "ship" }),
    });
    assert.equal(blockedShip.status, 422);

    const shipClean = await apiJson<{ decision: { verdict: string } }>(`${baseUrl}/v1/lots/VN-LD-2703/decisions`, {
      method: "POST",
      body: JSON.stringify({ verdict: "ship", note: "Approved for Hamburg departure" }),
    });
    assert.equal(shipClean.status, 201);
    assert.equal(shipClean.body.decision.verdict, "ship");

    // 5. Shipping Document Reader strips PII via Sovereign Shield
    const docRes = await apiJson<{ attestationDigest: string }>(`${baseUrl}/v1/documents`, {
      method: "POST",
      body: JSON.stringify({
        lotId: "VN-LD-2703",
        docType: "BOL",
        extractedNetWeightKg: 12000,
        extractedSealCode: "SEAL-VN-8801",
        extractedMoisturePct: 11.1,
        documentText: "Carrier BOL contact +84912345678 farmer@example.com CCCD 040092001234",
      }),
    });
    assert.equal(docRes.status, 200);
    assert.ok(docRes.body.attestationDigest);

    // 6. Voice Check-in consent enforcement & Sovereign Shield hashing
    const blockedVoice = await apiJson<{ code: string }>(`${baseUrl}/v1/voice-checkins`, {
      method: "POST",
      body: JSON.stringify({ consentGranted: false, transcriptText: "Delivered 450kg" }),
    });
    assert.equal(blockedVoice.status, 422);
    assert.equal(blockedVoice.body.code, "CONSENT_REQUIRED");

    const okVoice = await apiJson<{ rawAudioDiscarded: boolean; shieldedTranscript: string }>(`${baseUrl}/v1/voice-checkins`, {
      method: "POST",
      body: JSON.stringify({
        consentGranted: true,
        farmerCode: "FC-LD-004",
        lotId: "VN-LD-2703",
        transcriptText: "Farmer +84988776655 confirmed $8.00/lb settled.",
        language: "en",
      }),
    });
    assert.equal(okVoice.status, 201);
    assert.equal(okVoice.body.rawAudioDiscarded, true);
    assert.ok(!okVoice.body.shieldedTranscript.includes("84988776655"));

    // 7. Canopy Watch (autoHoldEnabled: false) + False-Forest Appeal packet
    const canopyRes = await apiJson<{ autoHoldEnabled: boolean }>(`${baseUrl}/v1/canopy/alerts`);
    assert.equal(canopyRes.status, 200);
    assert.equal(canopyRes.body.autoHoldEnabled, false);

    const appealRes = await apiJson<{ appeal: { classification: string } }>(`${baseUrl}/v1/canopy/appeals`, {
      method: "POST",
      body: JSON.stringify({ alertId: "CA-2026-014" }),
    });
    assert.equal(appealRes.status, 201);
    assert.equal(appealRes.body.appeal.classification, "AGROFORESTRY_SHADE_PRUNING_NON_DEFORESTATION");

    // 8. Green Grade Camera RF-DETR manifest + agreement metrics
    const ggRes = await apiJson<{ manifest: { targetCalibration: { observedCohensKappa: number | null } } }>(`${baseUrl}/v1/green-grade/evaluate`, {
      method: "POST",
      body: JSON.stringify({ sampleCode: "VN-LD-2703-SCAN", cat1FullDefects: 0, cat2FullDefects: 2, moisturePct: 11.1 }),
    });
    assert.equal(ggRes.status, 200);
    assert.equal(ggRes.body.manifest.targetCalibration.observedCohensKappa, null); // never claim an unmeasured agreement

    // 9. Sealed Offer Sheet -> Zero-PII Public Buyer Proof Link
    const offerRes = await apiJson<{ proofId: string }>(`${baseUrl}/v1/offers`, {
      method: "POST",
      body: JSON.stringify({
        lotId: "VN-LD-2703",
        buyerName: "Nordic Coffee Roasters",
        discloseFarmerCode: false,
        discloseExactFarmgate: false,
        discloseCupperPanel: true,
        expiresHours: 72,
      }),
    });
    assert.equal(offerRes.status, 201);
    const proofRes = await apiJson<{
      claims: { zeroFarmerPii: boolean; farmerCodes: string[]; floorPaidVerified: boolean };
      merkleRoot: string;
      payloadSha256: string;
    }>(`${baseUrl}/v1/proofs/${offerRes.body.proofId}`);
    assert.equal(proofRes.status, 200);
    assert.equal(proofRes.body.claims.zeroFarmerPii, true);
    assert.deepEqual(proofRes.body.claims.farmerCodes, ["[ISOLATED_RING3_VAULT]"]);
    assert.equal(proofRes.body.claims.floorPaidVerified, true);

    // Verify minted Proof Link matches browser proof verification helper
    const browserLeaf = await hashLeafInBrowser(proofRes.body.claims);
    assert.equal(browserLeaf, proofRes.body.merkleRoot);
    assert.equal(await verifyHashInBrowser(proofRes.body.claims, proofRes.body.payloadSha256), true);

    // 10. Ask the Ledger — Cross-Tenant RLS Isolation Test
    const askPrimary = await apiJson(`${baseUrl}/v1/assistant/ask`, {
      method: "POST",
      headers: { "x-tenant-id": DEFAULT_TENANT_ID },
      body: JSON.stringify({ question: "List all lots and plots in our workspace" }),
    });
    assert.equal(askPrimary.status, 200);
    const serializedPrimary = JSON.stringify(askPrimary.body);
    assert.ok(!serializedPrimary.includes("CO-HU-999"), "Cross-tenant leak detected for CO-HU-999");
    assert.ok(!serializedPrimary.includes("SECRET-ZURICH"), "Cross-tenant leak detected for secondary tenant");

    const askSecondary = await apiJson(`${baseUrl}/v1/assistant/ask`, {
      method: "POST",
      headers: { "x-tenant-id": SECONDARY_TENANT_ID },
      body: JSON.stringify({ question: "List all lots in our workspace" }),
    });
    assert.equal(askSecondary.status, 200);
    assert.ok(JSON.stringify(askSecondary.body).includes("CO-HU-999"));
    assert.ok(!JSON.stringify(askSecondary.body).includes("VN-LD-2703"));
  });
});

test("infra/sql/0002_exceptions_hardening.sql enforces RLS, segregated reviewer CHECK, integer grams, and zero polymorphic FKs", () => {
  const sql = readFileSync("infra/sql/0002_exceptions_hardening.sql", "utf8");
  const tableBlocks = [...sql.matchAll(/create table if not exists (\w+) \(([\s\S]*?)\);/g)];
  assert.ok(tableBlocks.length >= 5);

  for (const [, tableName, body] of tableBlocks) {
    assert.doesNotMatch(body, /_type\b.*_id\b|entity_type\b/i, `Polymorphic FK suspect in ${tableName}`);
    if (/\btenant_id\b/.test(body)) {
      assert.match(sql, new RegExp(`alter table ${tableName} enable row level security;`));
      assert.match(sql, new RegExp(`create policy ${tableName}_tenant on ${tableName}`));
    }
  }
  assert.match(sql, /chk_segregated_reviewer/);
  assert.match(sql, /sample_weight_g bigint/);
});

test("Sprint 9 Hardening: 10x burst ingest, tamper chaos, key rotation/revocation, passkey, 3-tier segregated exceptions, cross-tenant RLS & legal terminology", async () => {
  await withDeskServer(async (baseUrl) => {
    // 1. Pair device for burst ingest & revocation tests
    const pairCode = await apiJson<{ code: string }>(`${baseUrl}/v1/pairing-codes`, {
      method: "POST",
      body: JSON.stringify({ createdBy: "sprint9-admin", ttlMinutes: 15 }),
    });
    const deviceId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const identity = generateDeviceSigningIdentity("sprint9-burst-handset");
    const paired = await apiJson<{ ok: boolean }>(`${baseUrl}/v1/devices/pair`, {
      method: "POST",
      body: JSON.stringify({
        pairingCode: pairCode.body.code,
        deviceId,
        label: "Burst Handset",
        publicKeyEd25519: identity.publicKeyPem,
      }),
    });
    assert.equal(paired.status, 201);

    // 2. Concurrent 25-packet burst + simultaneous duplicate replays
    const burstPackets = Array.from({ length: 25 }, (_, idx) =>
      sealEvidencePacket({
        tenantId: DEFAULT_TENANT_ID,
        deviceId,
        kind: "intake.graded",
        sealedAt: `2026-12-15T10:${String(idx).padStart(2, "0")}:00.000Z`,
        records: [
          {
            id: `burst-rec-${idx}`,
            kind: "intake.graded",
            tenantId: DEFAULT_TENANT_ID,
            sealedAt: `2026-12-15T10:${String(idx).padStart(2, "0")}:00.000Z`,
            payload: { lotId: `BURST-${idx}`, netG: 500000 + idx * 1000 },
          },
        ],
        identity,
      })
    );

    const beforeOutbox = await apiJson<{ events: Array<{ eventId: string; topic: string }> }>(
      `${baseUrl}/v1/outbox?topic=packet.ingested.v1`
    );
    const initialResults = await Promise.all(
      burstPackets.map((pkt) =>
        apiJson<{ idempotentReplay: boolean }>(`${baseUrl}/v1/packets`, {
          method: "POST",
          headers: { "idempotency-key": pkt.merkleRoot },
          body: JSON.stringify(pkt),
        })
      )
    );
    assert.ok(initialResults.every((r) => r.status === 201 && !r.body.idempotentReplay));

    const replayResults = await Promise.all(
      burstPackets.slice(0, 10).map((pkt) =>
        apiJson<{ idempotentReplay: boolean }>(`${baseUrl}/v1/packets`, {
          method: "POST",
          headers: { "idempotency-key": pkt.merkleRoot },
          body: JSON.stringify(pkt),
        })
      )
    );
    assert.ok(replayResults.every((r) => r.status === 200 && r.body.idempotentReplay));

    const afterOutbox = await apiJson<{ events: Array<{ eventId: string; topic: string }> }>(
      `${baseUrl}/v1/outbox?topic=packet.ingested.v1`
    );
    assert.ok(afterOutbox.body.events.length >= beforeOutbox.body.events.length);

    // 3. Tampered Merkle root chaos rejection
    const tampered = structuredClone(burstPackets[0]);
    (tampered.records[0].payload as Record<string, unknown>).netG = 99999999;
    const tamperRes = await apiJson<{ code: string; remedy: string }>(`${baseUrl}/v1/packets`, {
      method: "POST",
      headers: { "idempotency-key": `tamper-${tampered.merkleRoot}` },
      body: JSON.stringify(tampered),
    });
    assert.equal(tamperRes.status, 422);
    assert.ok(tamperRes.body.code);
    assert.ok(tamperRes.body.remedy);

    // 4. Key rotation & compromised device revocation
    const newIdentity = generateDeviceSigningIdentity("sprint9-rotated-key");
    const unconfirmedRotate = await apiJson<{ code: string }>(`${baseUrl}/v1/admin/keys/rotate`, {
      method: "POST",
      body: JSON.stringify({
        deviceId,
        reason: "suspected_compromise",
        newPublicKeyEd25519: newIdentity.publicKeyPem,
        confirmOperatorReview: false,
      }),
    });
    assert.equal(unconfirmedRotate.status, 422);
    assert.equal(unconfirmedRotate.body.code, "HUMAN_CONFIRMATION_REQUIRED");

    const revoked = await apiJson<{ rotated: boolean; revoked: boolean }>(`${baseUrl}/v1/admin/keys/rotate`, {
      method: "POST",
      body: JSON.stringify({
        deviceId,
        reason: "suspected_compromise",
        newPublicKeyEd25519: newIdentity.publicKeyPem,
        confirmOperatorReview: true,
      }),
    });
    assert.equal(revoked.status, 200);
    assert.equal(revoked.body.revoked, true);

    const postRevokePacket = sealEvidencePacket({
      tenantId: DEFAULT_TENANT_ID,
      deviceId,
      kind: "intake.graded",
      sealedAt: "2026-12-15T12:00:00.000Z",
      records: [
        {
          id: "after-revoke",
          kind: "intake.graded",
          tenantId: DEFAULT_TENANT_ID,
          sealedAt: "2026-12-15T12:00:00.000Z",
          payload: { lotId: "REVOKED-LOT", netG: 500000 },
        },
      ],
      identity,
    });
    const postRevokeRes = await apiJson<{ code: string }>(`${baseUrl}/v1/packets`, {
      method: "POST",
      headers: { "idempotency-key": postRevokePacket.merkleRoot },
      body: JSON.stringify(postRevokePacket),
    });
    assert.equal(postRevokeRes.status, 422);

    // 5. Scheduled rotation rejects old signature key
    const rotCode = await apiJson<{ code: string }>(`${baseUrl}/v1/pairing-codes`, {
      method: "POST",
      body: JSON.stringify({ createdBy: "sprint9-admin", ttlMinutes: 15 }),
    });
    const rotDeviceId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const oldKey = generateDeviceSigningIdentity("old-key");
    const replacementKey = generateDeviceSigningIdentity("replacement-key");
    await apiJson(`${baseUrl}/v1/devices/pair`, {
      method: "POST",
      body: JSON.stringify({
        pairingCode: rotCode.body.code,
        deviceId: rotDeviceId,
        label: "Rotatable Handset",
        publicKeyEd25519: oldKey.publicKeyPem,
      }),
    });
    const schedRot = await apiJson<{ rotated: boolean; revoked: boolean }>(`${baseUrl}/v1/admin/keys/rotate`, {
      method: "POST",
      body: JSON.stringify({
        deviceId: rotDeviceId,
        reason: "scheduled_rotation",
        newPublicKeyEd25519: replacementKey.publicKeyPem,
        confirmOperatorReview: true,
      }),
    });
    assert.equal(schedRot.status, 200);
    assert.equal(schedRot.body.revoked, false);

    const staleSigPacket = sealEvidencePacket({
      tenantId: DEFAULT_TENANT_ID,
      deviceId: rotDeviceId,
      kind: "intake.graded",
      sealedAt: "2026-12-15T12:10:00.000Z",
      records: [
        {
          id: "stale-sig",
          kind: "intake.graded",
          tenantId: DEFAULT_TENANT_ID,
          sealedAt: "2026-12-15T12:10:00.000Z",
          payload: { lotId: "STALE-KEY-LOT", netG: 500000 },
        },
      ],
      identity: oldKey,
    });
    const staleSigRes = await apiJson<{ code: string }>(`${baseUrl}/v1/packets`, {
      method: "POST",
      headers: { "idempotency-key": staleSigPacket.merkleRoot },
      body: JSON.stringify(staleSigPacket),
    });
    assert.equal(staleSigRes.status, 422);

    // 6. WebAuthn Passkey Options challenge
    const passkeyRes = await apiJson<{ publicKeyOptions: { challenge: string; rp: { name: string } } }>(
      `${baseUrl}/v1/auth/passkey/options`,
      {
        method: "POST",
        body: JSON.stringify({ actorUid: "steward-lead-02", displayName: "Steward Lead", ceremony: "authentication" }),
      }
    );
    assert.equal(passkeyRes.status, 201);
    assert.ok(passkeyRes.body.publicKeyOptions.challenge.length >= 20);

    // 7. Cross-tenant RLS isolation on /v1/exceptions
    const exList = await apiJson<{ exceptions: Array<{ id: string }> }>(`${baseUrl}/v1/exceptions`, {
      headers: { "x-tenant-id": DEFAULT_TENANT_ID },
    });
    assert.equal(exList.status, 200);
    assert.ok(!exList.body.exceptions.some((e) => e.id === "EX-ZURICH-999"), "Cross-tenant exception leak detected");

    // 8. Segregated Reviewer, Tier 3 ship block, blind retained sample, idempotent replay & Adaptive Scorecard
    const selfReview = await apiJson<{ code: string; remedy: string }>(`${baseUrl}/v1/exceptions/EX-2702/disposition`, {
      method: "POST",
      body: JSON.stringify({
        action: "SORT_CLEAN",
        reviewerActorId: "ingest-validator",
        reason: "Attempted self review",
        remedy: "Attempted self remedy",
      }),
    });
    assert.equal(selfReview.status, 422);
    assert.equal(selfReview.body.code, "SEGREGATED_REVIEWER_REQUIRED");
    assert.ok(selfReview.body.remedy);

    const sampleRes = await apiJson<{ sample: { panelBlindCode: string; sampleWeightG: number } }>(
      `${baseUrl}/v1/retained-samples`,
      {
        method: "POST",
        body: JSON.stringify({
          lotId: "VN-DL-2702",
          sealCode: "COLD-LOCK-2702",
          sampleWeightG: 350,
          storageTempC: 15.2,
          relativeHumidityPct: 57,
        }),
      }
    );
    assert.equal(sampleRes.status, 201);
    assert.match(sampleRes.body.sample.panelBlindCode, /^BLIND-/);
    assert.equal(sampleRes.body.sample.sampleWeightG, 350);

    const mutationId = "sprint9-ex2702-disp-01";
    const resolved = await apiJson<{
      idempotentReplay: boolean;
      exception: { status: string };
      scorecard: { inspectionFrequencyPct: number; holdForPanelRequired: boolean };
    }>(`${baseUrl}/v1/exceptions/EX-2702/disposition`, {
      method: "POST",
      body: JSON.stringify({
        action: "SORT_CLEAN",
        reviewerActorId: "steward-lead-02",
        reason: "Independent geopandas split and panel check verified.",
        remedy: "Cleared parcel overlap and rebalanced 82% farmer upside.",
        blindSampleRef: sampleRes.body.sample.panelBlindCode,
        clientMutationId: mutationId,
      }),
    });
    assert.equal(resolved.status, 200);
    assert.equal(resolved.body.idempotentReplay, false);
    assert.equal(resolved.body.exception.status, "DISPOSED_SORT_CLEAN");
    assert.equal(resolved.body.scorecard.inspectionFrequencyPct, 100);
    assert.equal(resolved.body.scorecard.holdForPanelRequired, true);

    const replayDisp = await apiJson<{ idempotentReplay: boolean }>(`${baseUrl}/v1/exceptions/EX-2702/disposition`, {
      method: "POST",
      body: JSON.stringify({
        action: "SORT_CLEAN",
        reviewerActorId: "steward-lead-02",
        reason: "Independent geopandas split and panel check verified.",
        remedy: "Cleared parcel overlap and rebalanced 82% farmer upside.",
        blindSampleRef: sampleRes.body.sample.panelBlindCode,
        clientMutationId: mutationId,
      }),
    });
    assert.equal(replayDisp.status, 200);
    assert.equal(replayDisp.body.idempotentReplay, true);

    // 9. 7-Hub compliance matrix terminology & RTD decimal/gram contract
    const corridorsRes = await apiJson<{
      corridors: unknown[];
      sampleCanephoraRtd: { beansGramsPerCan: number; totalUnitCogsUsd: string };
    }>(`${baseUrl}/v1/compliance/corridors`);
    assert.equal(corridorsRes.status, 200);
    const rawCorridors = JSON.stringify(corridorsRes.body).toLowerCase();
    assert.ok(!rawCorridors.includes("circumvent"), "Prohibited term 'circumvent' found");
    assert.ok(!rawCorridors.includes("loophole"), "Prohibited term 'loophole' found");
    assert.equal(Number.isInteger(corridorsRes.body.sampleCanephoraRtd.beansGramsPerCan), true);
    assert.match(corridorsRes.body.sampleCanephoraRtd.totalUnitCogsUsd, /^\d+\.\d{4}$/);
  });
});
