import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import { evaluateDualSidedGreenGrade } from "../packages/domain/src/index.ts";
import {
  parsePairingQrUri,
  pairFieldHandsetWithDesk,
  sendHandsetHeartbeat,
} from "../packages/chain/src/pairingClient.ts";
import { createDeskApiRouter } from "../services/desk-api/src/index.ts";
import { DEFAULT_TENANT_ID, SECONDARY_TENANT_ID } from "../services/ingest/src/store.ts";

test("SQL migration 0003 enforces RLS on every tenant table, zero polymorphic FKs, exact money/grams, and clean rollback", () => {
  const upSql = fs.readFileSync(
    path.resolve("infra/sql/0003_field_pairing_and_science.sql"),
    "utf8"
  );
  const downSql = fs.readFileSync(
    path.resolve("infra/sql/0003_field_pairing_and_science.down.sql"),
    "utf8"
  );

  // Extract every `create table if not exists <table>`
  const createdTables = Array.from(
    upSql.matchAll(/create\s+table\s+if\s+not\s+exists\s+([a-z0-9_]+)/gi)
  ).map((m) => m[1]);
  assert.deepEqual(createdTables, [
    "pairing_code",
    "device_inbox",
    "science_evaluation",
    "margin_stress_snapshot",
  ]);

  // Every created table must have RLS enabled + a tenant_id policy
  for (const tbl of createdTables) {
    assert.match(
      upSql,
      new RegExp(`alter\\s+table\\s+${tbl}\\s+enable\\s+row\\s+level\\s+security`, "i"),
      `Missing RLS enable for ${tbl}`
    );
    assert.match(
      upSql,
      new RegExp(`create\\s+policy\\s+${tbl}_tenant\\s+on\\s+${tbl}`, "i"),
      `Missing tenant RLS policy for ${tbl}`
    );
    assert.match(
      downSql,
      new RegExp(`drop\\s+table\\s+if\\s+exists\\s+${tbl}`, "i"),
      `Missing rollback drop table for ${tbl}`
    );
  }

  // Zero polymorphic FKs (explicit XOR check on science_evaluation)
  assert.match(upSql, /constraint\s+chk_science_subject_xor\s+check\s*\(\(lot_id is null\)\s*<>\s*\(plot_id is null\)\)/i);
  // Exact numeric(14,4) money and bigint grams
  assert.match(upSql, /unhedged_pnl_usd\s+numeric\(14,4\)/i);
  assert.match(upSql, /total_net_g\s+bigint\s+not\s+null/i);
  // Down migration drops added columns from device
  assert.match(downSql, /alter\s+table\s+device/i);
  assert.match(downSql, /drop\s+column\s+if\s+exists\s+actor_role/i);
});

test("Dual-Sided Green Grade Camera 2.0 recovers hidden Side B defects, flags calibration drift, and stays advisoryOnly", () => {
  const specialty = evaluateDualSidedGreenGrade({
    sampleCode: "VN-DL-350G-SPEC",
    sideA: { cat1Full: 0, cat2Full: 1, cbbInsectBeans: 1, partialBlackBeans: 1, brokenBeans: 1 },
    sideB: { cat1Full: 0, cat2Full: 2, cbbInsectBeans: 5, partialBlackBeans: 2, brokenBeans: 1 },
    qGraderConfirmedEq: 3.5,
    moisturePct: 11.4,
    waterActivity: 0.56,
  });

  assert.equal(specialty.advisoryOnly, true);
  assert.equal(specialty.gradeBand, "SPECIALTY_GRADE_1");
  assert.ok(specialty.hiddenDefectsRecoveredByFlip > 0, "Flip Side B should recover hidden single-side defects");
  assert.equal(specialty.calibration.withinLoa95, true);
  assert.equal(specialty.reasonCode, "DUAL_SIDED_GRADE_ADVISORY_OK");

  const drift = evaluateDualSidedGreenGrade({
    sampleCode: "VN-DL-350G-DRIFT",
    sideA: { cat1Full: 0, cat2Full: 2, cbbInsectBeans: 2, partialBlackBeans: 1, brokenBeans: 1 },
    sideB: { cat1Full: 0, cat2Full: 3, cbbInsectBeans: 5, partialBlackBeans: 2, brokenBeans: 1 },
    qGraderConfirmedEq: 0.5, // > +1.1 eq above Q-Grader hand count
    moisturePct: 11.4,
  });
  assert.equal(drift.advisoryOnly, true);
  assert.equal(drift.calibration.withinLoa95, false);
  assert.equal(drift.reasonCode, "CALIBRATION_DRIFT_REVIEW");

  const offGrade = evaluateDualSidedGreenGrade({
    sampleCode: "VN-DL-350G-HOLD",
    sideA: { cat1Full: 4, cat2Full: 14, cbbInsectBeans: 15, partialBlackBeans: 12, brokenBeans: 10 },
    sideB: { cat1Full: 5, cat2Full: 16, cbbInsectBeans: 18, partialBlackBeans: 14, brokenBeans: 10 },
    moisturePct: 11.6,
  });
  assert.equal(offGrade.advisoryOnly, true);
  assert.equal(offGrade.gradeBand, "OFF_GRADE_HOLD");
  assert.equal(offGrade.reasonCode, "EXCESSIVE_DEFECTS_HOLD");
});

test("pairingClient parses Crockford codes and QR URIs and rejects expired invitations", () => {
  const shortCode = parsePairingQrUri("auct-9k7m-4p2w");
  assert.equal(shortCode.ok, true);
  if (shortCode.ok) {
    assert.equal(shortCode.code, "AUCT-9K7M-4P2W");
    assert.equal(shortCode.expired, false);
  }

  const expiredUri = parsePairingQrUri(
    "auctum://pair?v=1&t=11111111-1111-4111-8111-111111111111&c=AUCT-9K7M-4P2W&r=collector&m=PLOT_WALK,HARVEST&exp=2020-01-01T00:00:00.000Z"
  );
  assert.equal(expiredUri.ok, true);
  if (expiredUri.ok) {
    assert.equal(expiredUri.expired, true);
    assert.deepEqual(expiredUri.allowedModes, ["PLOT_WALK", "HARVEST"]);
  }

  const invalid = parsePairingQrUri("https://evil.example/not-auctum");
  assert.equal(invalid.ok, false);
  if (!invalid.ok) {
    assert.equal(invalid.code, "UNRECOGNIZED_PAIRING_FORMAT");
  }
});

test("End-to-end HTTP: pairingClient SDK, Paper Desk 2.0 ISO/OTA checks, Dual-Sided Grade & tenant-isolated Science Evaluations", async () => {
  const app = express();
  app.use(express.json());
  app.use("/v1", createDeskApiRouter());

  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const baseUrl = `http://127.0.0.1:${address.port}/v1`;

  try {
    // 1. Mint QR URI from Desk, pair with pairingClient SDK, push inbox command, poll heartbeat, then revoke
    const codeRes = await fetch(`${baseUrl}/pairing-codes`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-tenant-id": DEFAULT_TENANT_ID },
      body: JSON.stringify({
        createdBy: "steward-sprint-test",
        issuedByPersona: "steward_admin",
        actorRole: "qc",
        allowedModes: ["INTAKE_QC", "CUPPING_LAB"],
        regionShard: "vn-central-highlands",
        deviceLabel: "SDK Test Handset",
      }),
    });
    assert.equal(codeRes.status, 201);
    const codeJson = (await codeRes.json()) as { qrUri: string };
    assert.ok(codeJson.qrUri.startsWith("auctum://pair?"));

    const deviceId = crypto.randomUUID();
    const pairResult = await pairFieldHandsetWithDesk({
      apiBaseUrl: baseUrl,
      uriOrCode: codeJson.qrUri,
      deviceId,
      label: "SDK Test Handset",
      publicKeyEd25519: "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAsdkTestEd25519KeySlot\n-----END PUBLIC KEY-----",
      keyAttestationLevel: "strongbox",
    });
    assert.equal(pairResult.ok, true);
    if (pairResult.ok) {
      assert.equal(pairResult.deviceCert.actorRole, "qc");
      assert.deepEqual(pairResult.deviceCert.allowedModes, ["INTAKE_QC", "CUPPING_LAB"]);
    }

    const pushRes = await fetch(`${baseUrl}/devices/${deviceId}/inbox`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-tenant-id": DEFAULT_TENANT_ID },
      body: JSON.stringify({
        topic: "model.manifest.v1",
        payload: { modelId: "auctum-green-rfdetr-nano-int8-v2" },
      }),
    });
    assert.equal(pushRes.status, 201);

    const hb1 = await sendHandsetHeartbeat({
      apiBaseUrl: baseUrl,
      tenantId: DEFAULT_TENANT_ID,
      deviceId,
      latencyMs: 64,
      outboxPendingCount: 2,
    });
    assert.equal(hb1.ok, true);
    if (hb1.ok) {
      assert.equal(hb1.revoked, false);
      assert.equal(hb1.pendingInbox.length, 1);
      assert.equal(hb1.pendingInbox[0].topic, "model.manifest.v1");
    }

    const revokeRes = await fetch(`${baseUrl}/devices/${deviceId}/revoke`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-tenant-id": DEFAULT_TENANT_ID },
      body: JSON.stringify({ reason: "Lost in transit" }),
    });
    assert.equal(revokeRes.status, 200);

    const hb2 = await sendHandsetHeartbeat({
      apiBaseUrl: baseUrl,
      tenantId: DEFAULT_TENANT_ID,
      deviceId,
      latencyMs: 52,
    });
    assert.equal(hb2.ok, true);
    if (hb2.ok) {
      assert.equal(hb2.revoked, true);
      assert.ok(hb2.pendingInbox.some((m) => m.topic === "device.revoked.v1"));
    }

    // 2. Paper Desk 2.0 POST /v1/documents — bad ISO 6346 & OTA > 2.0 trigger TIER_3_HOLD_DISPUTE; valid passes
    const badDocRes = await fetch(`${baseUrl}/documents`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-tenant-id": DEFAULT_TENANT_ID },
      body: JSON.stringify({
        lotId: "VN-DL-2701",
        docType: "COA",
        extractedNetWeightKg: 18000,
        extractedSealCode: "SEAL-VN-8801",
        extractedMoisturePct: 11.2,
        extractedContainerId: "MSKU9070329", // wrong check digit (expected 3)
        extractedOtaUgKg: 2.8,               // breaches 2.0 ug/kg green contractual cap
        extractedWaterActivity: 0.64,        // exceeds 0.60 safe cap
      }),
    });
    assert.equal(badDocRes.status, 200);
    const badDoc = (await badDocRes.json()) as {
      disposition: string;
      exceptions: string[];
      iso6346Check: { valid: boolean; reasonCode: string };
      otaCoaCheck: { passed: boolean; reasonCode: string };
    };
    assert.equal(badDoc.disposition, "TIER_3_HOLD_DISPUTE");
    assert.equal(badDoc.iso6346Check.valid, false);
    assert.equal(badDoc.otaCoaCheck.passed, false);
    assert.equal(badDoc.otaCoaCheck.reasonCode, "OTA_CONTRACT_CAP_BREACHED");
    assert.ok(badDoc.exceptions.length >= 3);

    const cleanDocRes = await fetch(`${baseUrl}/documents`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-tenant-id": DEFAULT_TENANT_ID },
      body: JSON.stringify({
        lotId: "VN-DL-2701",
        docType: "COA",
        extractedNetWeightKg: 18000,
        extractedSealCode: "SEAL-VN-8801",
        extractedMoisturePct: 11.2,
        extractedContainerId: "MSKU9070323",
        extractedOtaUgKg: 1.1,
        extractedWaterActivity: 0.56,
      }),
    });
    assert.equal(cleanDocRes.status, 200);
    const cleanDoc = (await cleanDocRes.json()) as {
      disposition: string;
      iso6346Check: { valid: boolean };
      otaCoaCheck: { passed: boolean };
    };
    assert.equal(cleanDoc.disposition, "TIER_0_RELEASE");
    assert.equal(cleanDoc.iso6346Check.valid, true);
    assert.equal(cleanDoc.otaCoaCheck.passed, true);

    // 3. Dual-Sided Green Grade HTTP + Insert-Only Science Evaluation Ledger & Tenant Isolation
    const dualRes = await fetch(`${baseUrl}/green-grade/dual-sided`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-tenant-id": DEFAULT_TENANT_ID },
      body: JSON.stringify({
        lotId: "VN-DL-2701",
        sampleCode: "VN-DL-2701-350G",
        sideA: { cat1Full: 0, cat2Full: 2, cbbInsectBeans: 2, partialBlackBeans: 1, brokenBeans: 1 },
        sideB: { cat1Full: 0, cat2Full: 3, cbbInsectBeans: 6, partialBlackBeans: 3, brokenBeans: 2 },
        moisturePct: 11.4,
      }),
    });
    assert.equal(dualRes.status, 200);
    const dualJson = (await dualRes.json()) as {
      advisoryOnly: boolean;
      hiddenDefectsRecoveredByFlip: number;
      evaluationReceipt: { id: string; engine: string; payloadSha256: string; lotId: string; plotId: string | null };
    };
    assert.equal(dualJson.advisoryOnly, true);
    assert.ok(dualJson.hiddenDefectsRecoveredByFlip > 0);
    assert.equal(dualJson.evaluationReceipt.engine, "dual_sided_green_grade");
    assert.equal(dualJson.evaluationReceipt.lotId, "VN-DL-2701");
    assert.equal(dualJson.evaluationReceipt.plotId, null);
    assert.equal(dualJson.evaluationReceipt.payloadSha256.length, 64);

    // Verify GET /v1/science/evaluations returns it for default tenant and NEVER leaks to secondary tenant
    const evalsDefault = (await (
      await fetch(`${baseUrl}/science/evaluations?lotId=VN-DL-2701`, {
        headers: { "x-tenant-id": DEFAULT_TENANT_ID },
      })
    ).json()) as { count: number; evaluations: Array<{ id: string }> };
    assert.ok(evalsDefault.count >= 1);
    assert.ok(evalsDefault.evaluations.some((e) => e.id === dualJson.evaluationReceipt.id));

    const evalsSecondary = (await (
      await fetch(`${baseUrl}/science/evaluations`, {
        headers: { "x-tenant-id": SECONDARY_TENANT_ID },
      })
    ).json()) as { count: number; evaluations: Array<{ id: string }> };
    assert.equal(evalsSecondary.count, 0);
    assert.ok(!evalsSecondary.evaluations.some((e) => e.id === dualJson.evaluationReceipt.id));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
