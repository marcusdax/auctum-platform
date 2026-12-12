import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import {
  evaluateCorridorEmissionsAndDisruption,
  evaluateCustomsAndTradeReadiness,
  evaluateDemurrageAndDetention,
  evaluateTotalLandedCost,
} from "../packages/domain/src/index.ts";
import { createDeskApiRouter } from "../services/desk-api/src/index.ts";
import { DEFAULT_TENANT_ID, SECONDARY_TENANT_ID } from "../services/ingest/src/store.ts";

test("SQL migration 0004 enforces RLS on all 4 logistics tables, zero polymorphic FKs, numeric(14,4), bigint grams, and rollback", () => {
  const upSql = fs.readFileSync(
    path.resolve("infra/sql/0004_shipping_logistics_control_tower.sql"),
    "utf8"
  );
  const downSql = fs.readFileSync(
    path.resolve("infra/sql/0004_shipping_logistics_control_tower.down.sql"),
    "utf8"
  );

  const createdTables = Array.from(
    upSql.matchAll(/create\s+table\s+if\s+not\s+exists\s+([a-z0-9_]+)/gi)
  ).map((m) => m[1]);
  assert.deepEqual(createdTables, [
    "shipment_voyage",
    "demurrage_ledger_event",
    "customs_clearance_check",
    "carbon_ets_audit",
  ]);

  for (const tbl of createdTables) {
    assert.match(upSql, new RegExp(`alter\\s+table\\s+${tbl}\\s+enable\\s+row\\s+level\\s+security`, "i"));
    assert.match(upSql, new RegExp(`create\\s+policy\\s+${tbl}_tenant\\s+on\\s+${tbl}`, "i"));
    assert.match(downSql, new RegExp(`drop\\s+table\\s+if\\s+exists\\s+${tbl}`, "i"));
  }

  assert.match(upSql, /constraint\s+chk_customs_subject_xor\s+check\s*\(\(container_id is null\)\s*<>\s*\(lot_id is null\)\)/i);
  assert.match(upSql, /total_landed_cost_usd\s+numeric\(14,4\)/i);
  assert.match(upSql, /net_weight_g\s+bigint\s+not\s+null/i);
});

test("Total Landed Cost & Incoterms 2020 computes exact BigInt decimal money, flags ICC-C General Average risk, and models working capital carry", () => {
  const cleanCip = evaluateTotalLandedCost({
    shipmentCode: "CNT-VN-2026-001",
    incoterm: "CIP",
    mode: "OCEAN_FCL",
    netWeightGrams: 19_200_000,
    fobPriceUsdPerLb: "3.2500",
    mainCarriageUsd: "2850.0000",
    bunkerAndCafUsd: "420.0000",
    originThcUsd: "240.0000",
    destinationThcUsd: "360.0000",
    euEtsSurchargeUsd: "148.0000",
    insuranceClause: "ICC_A_ALL_RISK",
    dutyRegime: "EVFTA_PREF_0",
    customsBrokerageUsd: "295.0000",
    inlandDrayageUsd: "680.0000",
    warehouseHandlingUsd: "410.0000",
    transitAndDwellDays: 35,
    workingCapitalAprPct: 7.5,
  });
  assert.equal(cleanCip.dutyUsd, "0.0000");
  assert.equal(cleanCip.generalAverageRisk, false);
  assert.equal(cleanCip.reasonCode, "LANDED_COST_OPTIMAL");
  assert.match(cleanCip.totalLandedCostUsd, /^\d+\.\d{4}$/);
  assert.match(cleanCip.landedCostPerLbUsd, /^\d+\.\d{4}$/);
  assert.ok(Number(cleanCip.workingCapitalCarryUsd) > 500);

  const exposedCif = evaluateTotalLandedCost({
    shipmentCode: "CNT-VN-2026-002",
    incoterm: "CIF",
    mode: "OCEAN_FCL",
    netWeightGrams: 19_200_000,
    fobPriceUsdPerLb: "3.2500",
    mainCarriageUsd: "2850.0000",
    bunkerAndCafUsd: "420.0000",
    originThcUsd: "240.0000",
    destinationThcUsd: "360.0000",
    insuranceClause: "ICC_C_MINIMAL",
    dutyRegime: "EU_MFN_ROASTED",
    customsBrokerageUsd: "295.0000",
    inlandDrayageUsd: "680.0000",
    warehouseHandlingUsd: "410.0000",
    transitAndDwellDays: 48,
    workingCapitalAprPct: 7.5,
  });
  assert.equal(exposedCif.generalAverageRisk, true);
  assert.equal(exposedCif.reasonCode, "INSURANCE_COVERAGE_GAP_GENERAL_AVERAGE");
  assert.ok(Number(exposedCif.dutyUsd) > 10_000);
  assert.ok(Number(exposedCif.workingCapitalCarryUsd) > Number(cleanCip.workingCapitalCarryUsd));
});

test("Demurrage & Detention Guard separates terminal vs equipment clocks and escalates tiered per-diem", () => {
  const healthy = evaluateDemurrageAndDetention({
    iso6346: "MAEU8841209",
    portUnlocode: "NLRTM",
    carrierName: "Maersk AE7",
    demurrageFreeDays: 6,
    detentionFreeDays: 7,
    daysInsideTerminal: 2,
    daysOutGatedWithEquipment: 2,
    customsCleared: true,
  });
  assert.equal(healthy.riskTier, "ON_TRACK");
  assert.equal(healthy.totalAccruedUsd, "0.0000");

  const breached = evaluateDemurrageAndDetention({
    iso6346: "MAEU8841209",
    portUnlocode: "USOAK",
    carrierName: "ONE PS3",
    demurrageFreeDays: 4,
    detentionFreeDays: 5,
    daysInsideTerminal: 9, // 5 billable days (4 * 145 + 1 * 230 = 810.0000)
    daysOutGatedWithEquipment: 7, // 2 billable detention days
    chassisDailyUsd: "45.0000",
    customsCleared: false,
  });
  assert.equal(breached.riskTier, "BREACHED_ESCALATE");
  assert.equal(breached.demurrageAccruedUsd, "810.0000");
  assert.equal(breached.chassisAccruedUsd, "315.0000");
  assert.ok(Number(breached.projected7dUsd) > Number(breached.totalAccruedUsd));
  assert.equal(breached.burnSeries.length, 14);
});

test("GLEC v3 / ISO 14083 Carbon & Disruption engine orders Bio-Methanol < VLSFO < Air and flags Cape condensation risk", () => {
  const bio = evaluateCorridorEmissionsAndDisruption({
    corridorId: "VNSGN_NLRTM",
    netWeightGrams: 19_200_000,
    fuelClass: "BIO_METHANOL",
    disruptionScenario: "BASELINE_SUEZ",
  });
  const cape = evaluateCorridorEmissionsAndDisruption({
    corridorId: "VNSGN_NLRTM",
    netWeightGrams: 19_200_000,
    fuelClass: "VLSFO",
    disruptionScenario: "RED_SEA_CAPE_DIVERSION",
  });
  const air = evaluateCorridorEmissionsAndDisruption({
    corridorId: "VNSGN_AIR_EU",
    netWeightGrams: 19_200_000,
    fuelClass: "JET_A1",
    disruptionScenario: "AIR_EXPRESS",
  });

  assert.equal(bio.imoCiiGrade, "A");
  assert.ok(Number(bio.wtwKgCo2e) < Number(cape.wtwKgCo2e));
  assert.ok(Number(cape.wtwKgCo2e) < Number(air.wtwKgCo2e));
  assert.equal(cape.condensationRiskElevated, true);
  assert.equal(cape.transitDeltaDays, 13);
  assert.ok(Number(cape.euEtsSurchargeUsd) > Number(bio.euEtsSurchargeUsd));
});

test("Customs & UCP 600 Readiness Gate flags US ISF 10+2 24h breach and Sea Waybill L/C mismatch while staying advisoryOnly", () => {
  const usHold = evaluateCustomsAndTradeReadiness({
    shipmentCode: "CNT-US-01",
    jurisdiction: "US",
    hsCode: "0901.11.00",
    blType: "SEAWAY_BILL",
    paymentTerm: "LETTER_OF_CREDIT_UCP600",
    hoursUntilVesselLading: 12,
    advanceManifestFiled: false,
    eudrTracesDdsReference: null,
    phytosanitaryPresent: true,
    originCertificatePresent: true,
    sanctionsScreened: true,
    ucp600DocWeightMatch: true,
    ucp600PortNamesMatch: true,
  });
  assert.equal(usHold.advisoryOnly, true);
  assert.equal(usHold.verdict, "COMPLIANCE_HOLD");
  assert.ok(usHold.blockingCount >= 2);
  assert.ok(usHold.checklist.some((c) => c.regimeCode === "ISF_10_2" && c.status === "HOLD"));
  assert.ok(usHold.checklist.some((c) => c.regimeCode === "UCP_600_LC" && c.status === "HOLD"));
});

test("End-to-end HTTP: /v1/logistics/* endpoints, Google Maps Prohibited Territory Gate (VN -> 422), and tenant isolation", async () => {
  const app = express();
  app.use(express.json());
  app.use("/v1", createDeskApiRouter());

  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const baseUrl = `http://127.0.0.1:${address.port}/v1`;

  try {
    // 1. Prohibited Territory Gate MUST reject Vietnam (VN) with 422 PROHIBITED_TERRITORY_USE_MAPLIBRE
    const vnRes = await fetch(`${baseUrl}/logistics/destination-route`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-tenant-id": DEFAULT_TENANT_ID },
      body: JSON.stringify({
        countryCode: "VN",
        portUnlocode: "VNSGN",
        originLat: 10.7578,
        originLng: 106.7942,
        destLat: 12.7122,
        destLng: 108.1124,
      }),
    });
    assert.equal(vnRes.status, 422);
    const vnJson = (await vnRes.json()) as { code: string; remedy: string };
    assert.equal(vnJson.code, "PROHIBITED_TERRITORY_USE_MAPLIBRE");
    assert.match(vnJson.remedy, /MapLibre/i);

    // 2. Permitted EEA destination drayage (Rotterdam -> Amsterdam) succeeds cleanly with attribution & ToS metadata
    const nlRes = await fetch(`${baseUrl}/logistics/destination-route`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-tenant-id": DEFAULT_TENANT_ID },
      body: JSON.stringify({
        countryCode: "NL",
        portUnlocode: "NLRTM",
        originLat: 51.9556,
        originLng: 4.0279,
        destLat: 52.3874,
        destLng: 4.8994,
        destinationLabel: "Amsterdam Roastery Vault",
      }),
    });
    assert.equal(nlRes.status, 200);
    const nlJson = (await nlRes.json()) as {
      attributionId: string;
      maxLatLngCacheDays: number;
      aiTrainingProhibited: boolean;
      distanceKm: number;
      evaluationReceipt: { id: string; payloadSha256: string };
    };
    assert.equal(nlJson.attributionId, "gmp_git_agentskills_v1");
    assert.equal(nlJson.maxLatLngCacheDays, 30);
    assert.equal(nlJson.aiTrainingProhibited, true);
    assert.ok(nlJson.distanceKm > 50);

    // 3. Landed Cost + Customs + Carbon HTTP receipts stay tenant-isolated
    const lcRes = await fetch(`${baseUrl}/logistics/landed-cost`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-tenant-id": DEFAULT_TENANT_ID },
      body: JSON.stringify({ shipmentCode: "CNT-VN-2026-001", incoterm: "CIP" }),
    });
    assert.equal(lcRes.status, 200);
    const lcJson = (await lcRes.json()) as { evaluationReceipt: { id: string } };

    const defaultEvals = (await (
      await fetch(`${baseUrl}/logistics/evaluations`, { headers: { "x-tenant-id": DEFAULT_TENANT_ID } })
    ).json()) as { count: number; evaluations: Array<{ id: string }> };
    assert.ok(defaultEvals.count >= 2);
    assert.ok(defaultEvals.evaluations.some((e) => e.id === lcJson.evaluationReceipt.id));

    const secondaryEvals = (await (
      await fetch(`${baseUrl}/logistics/evaluations`, { headers: { "x-tenant-id": SECONDARY_TENANT_ID } })
    ).json()) as { count: number };
    assert.equal(secondaryEvals.count, 0);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
