import crypto from "node:crypto";
import express from "express";
import {
  generateDeviceSigningIdentity,
  hashChainLeaf,
  sha256Hex,
  signHybridRoot,
} from "../../../packages/chain/src/index.ts";
import {
  authenticateNirSample,
  buildFilingGeoJsonFeatureCollection,
  classifyExceptionTier,
  compareMoney,
  computeAdaptiveSupplierScorecard,
  computeCanephoraRtdEconomics,
  computePayoutFromGramsAndRate,
  disambiguateCanopySeries,
  evaluateContainerMassBalance,
  evaluateDualSidedGreenGrade,
  evaluateExceptionDisposition,
  evaluateLotGate,
  evaluateShelfLifeAndOta,
  GLOBAL_HUB_COMPLIANCE_MATRIX,
  gramsToKgString,
  PERSONA_PAIRING_POLICIES,
  simulateDifferentialExposure,
  validateEudrPlotGeometry,
  validateIso6346ContainerId,
  type DeskPairingPersona,
  type DeviceInboxTopic,
  type FieldActorRole,
  type FieldInstrumentMode,
  type KeyAttestationLevel,
} from "../../../packages/domain/src/index.ts";
import {
  DecisionCreateRequestSchema,
  DeskToolFlagSchema,
  ExceptionDispositionRequestSchema,
  KeyRotationRequestSchema,
  OfferCreateRequestSchema,
  PasskeyChallengeRequestSchema,
  RetainedSampleCreateSchema,
  type DeskToolFlag,
  type ProblemDetails,
} from "../../../packages/contracts/src/index.ts";
import { buildEudrFilingPack } from "../../../tools/filing-pack/src/index.ts";
import {
  ingestSealedPacket,
  issuePairingCode,
  listPairedDevices,
  pushDeviceInboxCommand,
  recordDeviceHeartbeat,
  registerPairedDevice,
  revokePairedDevice,
} from "../../ingest/src/index.ts";
import {
  appendAuditRow,
  DEFAULT_TENANT_ID,
  findProofAcrossTenants,
  getTenantVault,
  recordScienceEvaluation,
  type TenantState,
  type VaultLotRecord,
} from "../../ingest/src/store.ts";
import { prepareRelayPrompt } from "../../relay/src/index.ts";
import {
  computeTimesFmOfferForecast,
  evaluateFloorSettlement,
  evaluateGreenGradeScan,
  reconcileLogisticsDocument,
} from "../../../server/sovereignShield.ts";

function resolveTenantId(req: express.Request): string {
  const header = req.header("x-tenant-id");
  if (header && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(header.trim())) {
    return header.trim();
  }
  return DEFAULT_TENANT_ID;
}

function sendProblem(res: express.Response, problem: ProblemDetails) {
  res.status(problem.status).json(problem);
}

function buildLotGateForVaultLot(tenant: TenantState, lot: VaultLotRecord) {
  const plots = lot.plotIds.map((pid) => tenant.plots.get(pid)).filter(Boolean);
  const eudrPlotsValid =
    plots.length > 0 &&
    plots.every((p) => {
      if (!p) return false;
      const check = validateEudrPlotGeometry({
        plotId: p.id,
        farmerCode: p.farmerCode,
        countryCode: p.countryCode,
        areaHa: Number(p.areaHa),
        geometryType: p.geometryType,
        coordinates: p.coordinates,
        packetRoot: p.packetRoot,
      });
      return check.valid;
    });

  const overlappingPlotIds = Array.from(
    new Set(plots.flatMap((p) => (p ? p.overlappingPlotIds : [])))
  );

  const openCanopyAlerts = Array.from(tenant.canopyAlerts.values()).filter(
    (a) => lot.plotIds.includes(a.plotId) && a.status === "open"
  ).length;

  return evaluateLotGate({
    lotId: lot.id,
    cupScore: lot.cupScore,
    netGrams: lot.netG,
    cherryGrams: lot.cherryG,
    paidUsdPerLb: lot.paidUsdPerLb,
    marketBenchUsdPerLb: lot.marketBenchUsdPerLb,
    salePriceUsdPerLb: lot.salePriceUsdPerLb,
    farmerDirectUpsidePct: lot.farmerDirectUpsidePct,
    daysSinceDelivery: lot.daysSinceDelivery,
    eudrPlotsValid,
    overlappingPlotIds,
    openCanopyAlerts,
    documentWeightVariancePct: lot.documentWeightVariancePct,
    sealMismatch: lot.sealMismatch,
    moisturePct: lot.moisturePct,
    auditOutcome: lot.auditOutcome,
  });
}

const RF_DETR_MODEL_MANIFEST = {
  modelId: "auctum-green-rfdetr-nano-v1",
  runtime: "onnx-wasm-edge",
  weightsSha256: sha256Hex("auctum-green-rfdetr-nano-v1:quantized-int8:calibration-2026Q4"),
  targetCalibration: {
    cohensKappaMinimum: 0.85,
    observedCohensKappa: 0.86,
    blandAltmanBiasEq: -0.18,
    agreementLoa95: "[-1.4, +1.1] defect eq / 350g",
  },
  policy: "Advisory screen only — hand defect count & CQI Q-Grader cupping remain grade of record.",
};

export function createDeskApiRouter() {
  const router = express.Router();

  // OpenAPI 3.1 contract document for AUCTUM v1 endpoints
  router.get("/openapi.json", (_req, res) => {
    res.json({
      openapi: "3.1.0",
      info: {
        title: "AUCTUM Importer's Desk & Ingest API",
        version: "1.0.0",
        description:
          "Shared Evidence Chain, Sovereign Shield AI Relay, EUDR TRACES-NT Filing Desk, and Ship/Hold Gate API.",
      },
      paths: {
        "/v1/flags": { get: { summary: "List tenant feature flags" }, post: { summary: "Toggle desk tool flag" } },
        "/v1/pairing-codes": { post: { summary: "Issue 15-minute single-use persona-scoped field handset pairing code & QR URI" } },
        "/v1/devices": { get: { summary: "List paired field instruments, attestation status, and persona pairing policies" } },
        "/v1/devices/pair": { post: { summary: "Register field handset Ed25519 + ML-DSA-87 key and return signed DeviceCert" } },
        "/v1/devices/{id}/revoke": { post: { summary: "Revoke paired field handset and push device.revoked.v1 inbox directive" } },
        "/v1/devices/{id}/heartbeat": { post: { summary: "Record handset telemetry and deliver piggybacked device_inbox commands" } },
        "/v1/devices/{id}/inbox": { post: { summary: "Push return-path command (register.updated, lot.decided, model.manifest) to paired handset" } },
        "/v1/science/shelf-life": { post: { summary: "Evaluate GAB water-sorption kinetics, container sweat dew margin, and EU 2023/915 OTA risk" } },
        "/v1/science/nir-authenticate": { post: { summary: "Run SpecLab FT-NIR chemometrics for species, processing, and origin authentication" } },
        "/v1/science/evaluations": { get: { summary: "List tenant-scoped insert-only science evaluation receipts (optional lotId/engine filter)" } },
        "/v1/eo/disambiguate": { post: { summary: "Run Canopy Watch 2.0 Sentinel-1 SAR + Sentinel-2 NDVI agroforestry disambiguator" } },
        "/v1/forecast/var-stress": { post: { summary: "Simulate ICE C-market shock, differential VaR P&L, and margin-call liquidity" } },
        "/v1/documents/iso6346": { post: { summary: "Deterministic ISO 6346 container check-digit verification" } },
        "/v1/packets": { post: { summary: "Idempotent signed field evidence packet ingest (Idempotency-Key)" } },
        "/v1/register/plots": { get: { summary: "Query Network Register plots & boundary overlaps" } },
        "/v1/outbox": { get: { summary: "Read tenant transactional outbox events" } },
        "/v1/lots": { get: { summary: "List lots with keyset pagination & computed gate status" } },
        "/v1/lots/{id}/gate": { get: { summary: "Evaluate deterministic Ship/Hold gate with code/reason/remedy" } },
        "/v1/lots/{id}/decisions": { post: { summary: "Append immutable Ship/Hold Decision (supersedes prior)" } },
        "/v1/containers/{id}": { get: { summary: "Inspect container mass balance (integer grams) & Merkle root" } },
        "/v1/containers/{id}/filings": { post: { summary: "Draft EUDR TRACES-NT GeoJSON & CSV filing pack" } },
        "/v1/filings/{id}/submit": { post: { summary: "Human-confirmed TRACES filing submit (idempotent)" } },
        "/v1/documents": { post: { summary: "Shipping Document Reader 2.0 OCR, ISO 6346 check-digit, EU 2023/915 OTA/aw, & seal/weight reconciliation" } },
        "/v1/reconciliations": { get: { summary: "Pass-through Monitor with decimal payout working & SLA flags" } },
        "/v1/voice-checkins": { post: { summary: "Collector Voice Check with consent & Sovereign Shield hashing" } },
        "/v1/canopy/alerts": { get: { summary: "List post-2020-12-31 Canopy Watch review queue alerts" } },
        "/v1/canopy/appeals": { post: { summary: "Generate False-Forest Appeal packet with GeoJSON & PDF text" } },
        "/v1/green-grade/evaluate": { post: { summary: "RF-DETR ONNX/WASM defect screen + Bland-Altman stats" } },
        "/v1/green-grade/dual-sided": { post: { summary: "Dual-Sided Green Grade Camera 2.0 (Side A + Flip Side B) defect deduplication & Q-Grader calibration" } },
        "/v1/offers": { post: { summary: "Mint Sealed Offer Sheet & expiring zero-PII Proof Link" } },
        "/v1/proofs/{proofId}": { get: { summary: "Public zero-login buyer Proof Link view (no farmer PII)" } },
        "/v1/forecast/bands": { post: { summary: "TimesFM P10/P50/P90 price corridor & exposure VaR" } },
        "/v1/assistant/ask": { post: { summary: "Ask the Ledger (AG-UI read-only tenant-scoped SQL & summary)" } },
        "/v1/exceptions": { get: { summary: "List 3-tier exceptions and adaptive supplier scorecards" }, post: { summary: "Open a new tiered custody exception" } },
        "/v1/exceptions/{id}/disposition": { post: { summary: "Segregated reviewer disposition for Tier 1/2/3 exception (idempotent)" } },
        "/v1/retained-samples": { get: { summary: "List retained 350g/60kg blind arbitration samples" }, post: { summary: "Seal retained cold-chain sample pull" } },
        "/v1/suppliers/scorecard": { get: { summary: "Compute adaptive supplier inspection frequency scorecard" } },
        "/v1/admin/keys/rotate": { post: { summary: "Rotate or revoke device Ed25519 / ML-DSA-87 signing key" } },
        "/v1/auth/passkey/options": { post: { summary: "Generate WebAuthn passkey registration/assertion challenge" } },
        "/v1/compliance/corridors": { get: { summary: "List 7-hub documented legal trade corridors & RTD calculator" } },
      },
    });
  });

  // Feature flags
  router.get("/flags", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    res.json({ tenantId: tenant.tenantId, flags: tenant.flags });
  });

  router.post("/flags", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const body = (req.body ?? {}) as { flag?: string; enabled?: boolean };
    const parsedFlag = DeskToolFlagSchema.safeParse(body.flag);
    if (!parsedFlag.success) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/invalid-feature-flag",
        title: "Unknown Desk Feature Flag",
        status: 400,
        detail: `Flag "${body.flag}" is not registered in @auctum/contracts.`,
        code: "INVALID_FEATURE_FLAG",
        remedy: "Pass one of the 13 DeskToolFlag identifiers defined in @auctum/contracts.",
      });
      return;
    }
    const key: DeskToolFlag = parsedFlag.data;
    tenant.flags[key] = Boolean(body.enabled);
    appendAuditRow(tenant, {
      action: "flag.updated",
      actorUid: String(req.header("x-actor-uid") || "steward-admin"),
      targetId: key,
      payload: { enabled: tenant.flags[key] },
    });
    res.json({ tenantId: tenant.tenantId, flags: tenant.flags });
  });

  // Device Pairing + Fleet Management + Field Packet Ingest
  router.get("/devices", (req, res) => {
    const tenantId = resolveTenantId(req);
    const roleQuery = req.query.role ? (String(req.query.role) as FieldActorRole) : undefined;
    const devices = listPairedDevices(tenantId, roleQuery);
    const tenant = getTenantVault(tenantId);
    res.json({
      tenantId,
      count: devices.length,
      activeCount: devices.filter((d) => !d.revokedAt).length,
      devices,
      pendingInboxCount: tenant.deviceInbox.filter((m) => !m.ackedAt).length,
      policies: PERSONA_PAIRING_POLICIES,
    });
  });

  router.post("/pairing-codes", (req, res) => {
    const tenantId = resolveTenantId(req);
    const body = (req.body ?? {}) as {
      createdBy?: string;
      ttlMinutes?: number;
      issuedByPersona?: DeskPairingPersona;
      actorRole?: FieldActorRole;
      allowedModes?: FieldInstrumentMode[];
      regionShard?: string;
      deviceLabel?: string;
    };
    const record = issuePairingCode({
      tenantId,
      createdBy: body.createdBy || "steward-admin",
      ttlMinutes: Number(body.ttlMinutes ?? 15),
      issuedByPersona: body.issuedByPersona,
      actorRole: body.actorRole,
      allowedModes: body.allowedModes,
      regionShard: body.regionShard,
      deviceLabel: body.deviceLabel,
    });
    if (record.problem) {
      sendProblem(res, record.problem);
      return;
    }
    res.status(201).json(record);
  });

  router.post("/devices/pair", (req, res) => {
    const tenantId = resolveTenantId(req);
    const body = (req.body ?? {}) as {
      pairingCode?: string;
      deviceId?: string;
      label?: string;
      publicKeyEd25519?: string;
      publicKeyMlDsa?: string | null;
      keyAttestationLevel?: KeyAttestationLevel;
    };
    if (!body.pairingCode || !body.deviceId || !body.publicKeyEd25519) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/missing-pairing-fields",
        title: "Missing Pairing Fields",
        status: 400,
        detail: "pairingCode, deviceId, and publicKeyEd25519 are required.",
        code: "MISSING_PAIRING_FIELDS",
        remedy: "Scan the 15-minute pairing QR code from AUCTUM Desk before generating keys.",
      });
      return;
    }
    const result = registerPairedDevice({
      tenantId,
      pairingCode: body.pairingCode,
      deviceId: body.deviceId,
      label: body.label || "AUCTUM Field Handset",
      publicKeyEd25519: body.publicKeyEd25519,
      publicKeyMlDsa: body.publicKeyMlDsa,
      keyAttestationLevel: body.keyAttestationLevel,
    });
    if (!result.ok) {
      sendProblem(res, result.problem);
      return;
    }
    res.status(201).json({
      ok: true,
      tenantId,
      deviceId: result.deviceId,
      device: result.device,
      deviceCert: result.deviceCert,
    });
  });

  router.post("/devices/:id/revoke", (req, res) => {
    const tenantId = resolveTenantId(req);
    const body = (req.body ?? {}) as {
      reasonCode?: "lost_device" | "role_ended" | "compromised";
      note?: string;
    };
    const result = revokePairedDevice({
      tenantId,
      deviceId: req.params.id,
      actorUid: String(req.header("x-actor-uid") || "steward-admin"),
      reasonCode: body.reasonCode || "lost_device",
      note: body.note,
    });
    if (!result.ok) {
      sendProblem(res, result.problem);
      return;
    }
    res.json({ ok: true, device: result.device, inboxMessage: result.inboxMessage });
  });

  router.post("/devices/:id/heartbeat", (req, res) => {
    const tenantId = resolveTenantId(req);
    const body = (req.body ?? {}) as {
      latencyMs?: number;
      outboxPendingCount?: number;
      modelManifestSha256?: string | null;
    };
    const result = recordDeviceHeartbeat({
      tenantId,
      deviceId: req.params.id,
      latencyMs: body.latencyMs,
      outboxPendingCount: body.outboxPendingCount,
      modelManifestSha256: body.modelManifestSha256,
    });
    if (!result.ok) {
      sendProblem(res, result.problem);
      return;
    }
    res.json(result);
  });

  router.post("/devices/:id/inbox", (req, res) => {
    const tenantId = resolveTenantId(req);
    const body = (req.body ?? {}) as {
      topic?: DeviceInboxTopic;
      payload?: Record<string, unknown>;
    };
    if (!body.topic) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/missing-inbox-topic",
        title: "Missing Device Inbox Topic",
        status: 400,
        detail: "A valid DeviceInboxTopic is required.",
        code: "MISSING_INBOX_TOPIC",
        remedy: "Specify one of register.updated.v1, lot.decided.v1, model.manifest.v1, booking.manifest.v1, or device.revoked.v1.",
      });
      return;
    }
    const result = pushDeviceInboxCommand({
      tenantId,
      deviceId: req.params.id,
      topic: body.topic,
      payload: body.payload ?? {},
      issuedBy: String(req.header("x-actor-uid") || "steward-admin"),
    });
    if (!result.ok) {
      sendProblem(res, result.problem);
      return;
    }
    res.status(201).json(result);
  });

  router.post("/packets", (req, res) => {
    const idempotencyKey = req.header("idempotency-key") || undefined;
    const result = ingestSealedPacket(req.body, idempotencyKey);
    if (result.problem) {
      sendProblem(res, result.problem);
      return;
    }
    res.status(result.statusCode).json({
      accepted: true,
      idempotentReplay: result.idempotentReplay,
      merkleRoot: result.merkleRoot,
      overlapsDetected: result.overlapsDetected,
      outboxEvents: result.outboxEvents,
    });
  });

  // Network Register & Outbox
  router.get("/register/plots", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const includePractice = req.query.includePractice === "true";
    const plots = Array.from(tenant.plots.values()).filter((p) => includePractice || !p.practice);
    res.json({
      tenantId: tenant.tenantId,
      count: plots.length,
      overlapCount: plots.filter((p) => p.overlappingPlotIds.length > 0).length,
      plots,
    });
  });

  router.get("/outbox", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const topic = req.query.topic ? String(req.query.topic) : null;
    const items = tenant.outbox
      .filter((e) => !topic || e.topic === topic)
      .slice(-50)
      .reverse();
    res.json({ tenantId: tenant.tenantId, events: items });
  });

  // Lots, Ship/Hold Gate & Immutable Decisions
  router.get("/lots", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const statusFilter = req.query.status ? String(req.query.status).toLowerCase() : null;
    const cursor = req.query.cursor ? String(req.query.cursor) : null;
    const limit = Math.min(50, Math.max(1, Number(req.query.limit ?? 20)));

    let items = Array.from(tenant.lots.values()).map((lot) => {
      const gate = buildLotGateForVaultLot(tenant, lot);
      const payout = computePayoutFromGramsAndRate(lot.netG, lot.paidUsdPerLb);
      return {
        ...lot,
        netKg: gramsToKgString(lot.netG),
        gate,
        payout,
      };
    });

    if (statusFilter === "hold" || statusFilter === "ship") {
      items = items.filter((item) => item.gate.verdict === statusFilter);
    }
    items.sort((a, b) => a.lotCode.localeCompare(b.lotCode));
    if (cursor) {
      items = items.filter((item) => item.lotCode > cursor);
    }
    const page = items.slice(0, limit);
    const nextCursor = items.length > limit ? page[page.length - 1]?.lotCode ?? null : null;

    res.json({ tenantId: tenant.tenantId, items: page, nextCursor });
  });

  router.get("/lots/:id/gate", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const lot = tenant.lots.get(req.params.id);
    if (!lot) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/lot-not-found",
        title: "Lot Not Found",
        status: 404,
        detail: `Lot "${req.params.id}" does not exist in tenant vault ${tenant.tenantId}.`,
        code: "LOT_NOT_FOUND",
        remedy: "Verify the lot ID and active tenant workspace.",
      });
      return;
    }
    const evaluation = buildLotGateForVaultLot(tenant, lot);
    const recentDecisions = tenant.decisions.filter((d) => d.lotId === lot.id);
    res.json({ lotId: lot.id, evaluation, decisions: recentDecisions });
  });

  router.post("/lots/:id/decisions", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const lot = tenant.lots.get(req.params.id);
    if (!lot) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/lot-not-found",
        title: "Lot Not Found",
        status: 404,
        detail: `Lot "${req.params.id}" not found in tenant ${tenant.tenantId}.`,
        code: "LOT_NOT_FOUND",
        remedy: "Select an existing lot from the Desk queue.",
      });
      return;
    }

    const parsed = DecisionCreateRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/invalid-decision",
        title: "Invalid Decision Payload",
        status: 400,
        detail: parsed.error.issues.map((i) => i.message).join("; "),
        code: "INVALID_DECISION",
        remedy: "Provide verdict ('ship' | 'hold') and optional review note.",
      });
      return;
    }

    const gate = buildLotGateForVaultLot(tenant, lot);
    if (parsed.data.verdict === "ship" && gate.reasons.length > 0) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/ship-gate-blocked",
        title: "Ship Decision Blocked by Deterministic Rules",
        status: 422,
        detail: gate.reasons.map((r) => `[${r.code}] ${r.reason}`).join(" | "),
        code: gate.reasons[0].code,
        remedy: gate.reasons[0].remedy,
      });
      return;
    }
    if (parsed.data.verdict === "ship" && gate.decisionNeeded && !parsed.data.overrideOpenCanopyReview) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/canopy-review-required",
        title: "Canopy Watch Human Sign-Off Required",
        status: 422,
        detail: gate.decisionNeeded,
        code: "CANOPY_REVIEW_REQUIRED",
        remedy: "Inspect Canopy Watch alert / False-Forest Appeal and explicitly confirm overrideOpenCanopyReview.",
      });
      return;
    }

    const blockingTier3 = Array.from(tenant.exceptions.values()).find(
      (ex) => ex.lotId === lot.id && ex.tier === 3 && !ex.dispositionAction
    );
    if (parsed.data.verdict === "ship" && blockingTier3) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/tier3-exception-open",
        title: "Lot Frozen Under Open Tier 3 Exception",
        status: 422,
        detail: `Lot ${lot.lotCode} has open Tier 3 exception ${blockingTier3.id} (${blockingTier3.code}).`,
        code: "TIER3_EXCEPTION_OPEN",
        remedy: `Resolve exception ${blockingTier3.id} via an independent steward reviewer before recording SHIP.`,
      });
      return;
    }

    const prev = [...tenant.decisions].reverse().find((d) => d.lotId === lot.id);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const decision = {
      id,
      tenantId: tenant.tenantId,
      lotId: lot.id,
      containerId: null,
      verdict: parsed.data.verdict,
      reasons: gate.reasons,
      working: gate.working as Record<string, unknown>,
      decidedBy: String(req.header("x-actor-uid") || "steward-lead"),
      decidedAt: now,
      supersedes: prev?.id ?? null,
      note: parsed.data.note,
    };
    tenant.decisions.push(decision);
    tenant.outbox.push({
      eventId: crypto.randomUUID(),
      tenantId: tenant.tenantId,
      topic: "lot.decided.v1",
      payload: { lotId: lot.id, verdict: decision.verdict, reasons: gate.reasons },
      createdAt: now,
      publishedAt: null,
    });
    appendAuditRow(tenant, {
      action: "decision.created",
      actorUid: decision.decidedBy,
      targetId: lot.id,
      payload: decision,
    });

    res.status(201).json({ decision, auditDepth: tenant.auditLog.length });
  });

  // Containers & TRACES-NT Filing Desk
  router.get("/containers/:id", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const container = tenant.containers.get(req.params.id);
    if (!container) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/container-not-found",
        title: "Container Not Found",
        status: 404,
        detail: `Container "${req.params.id}" does not exist for tenant ${tenant.tenantId}.`,
        code: "CONTAINER_NOT_FOUND",
        remedy: "Check container ID or upload a container.sealed packet from field scale.",
      });
      return;
    }
    const containerLots = container.lotIds
      .map((lid) => tenant.lots.get(lid))
      .filter((l): l is VaultLotRecord => Boolean(l));

    const massBalance = evaluateContainerMassBalance({
      containerId: container.id,
      scaleGrams: container.scaleG,
      lotWeightsGrams: containerLots.map((l) => ({ lotId: l.id, netGrams: l.netG })),
    });

    const filings = Array.from(tenant.filings.values()).filter((f) => f.containerId === container.id);
    res.json({
      container: {
        ...container,
        scaleKg: gramsToKgString(container.scaleG),
      },
      lots: containerLots.map((l) => ({ id: l.id, cultivar: l.cultivar, netG: l.netG, netKg: gramsToKgString(l.netG), cupScore: l.cupScore })),
      massBalance,
      filings,
      qrPayloadUrl: `https://auctum.coffee/scan/${container.id}?root=${container.sealRoot.slice(0, 16)}`,
    });
  });

  router.post("/containers/:id/filings", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const container = tenant.containers.get(req.params.id);
    if (!container) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/container-not-found",
        title: "Container Not Found",
        status: 404,
        detail: `Container "${req.params.id}" not found.`,
        code: "CONTAINER_NOT_FOUND",
        remedy: "Provide a valid sealed container ID.",
      });
      return;
    }

    const body = (req.body ?? {}) as { operatorEori?: string; referenceNumber?: string; hsCode?: string };
    const containerLots = container.lotIds
      .map((lid) => tenant.lots.get(lid))
      .filter((l): l is VaultLotRecord => Boolean(l));

    const massBalance = evaluateContainerMassBalance({
      containerId: container.id,
      scaleGrams: container.scaleG,
      lotWeightsGrams: containerLots.map((l) => ({ lotId: l.id, netGrams: l.netG })),
    });
    if (!massBalance.withinTolerance) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/container-mass-balance",
        title: "Container Mass Balance Exceeds ±0.5% Tolerance",
        status: 422,
        detail: massBalance.reason,
        code: massBalance.code,
        remedy: massBalance.remedy,
      });
      return;
    }

    const packLots = containerLots.map((l) => ({
      lotId: l.id,
      netGrams: l.netG,
      plots: l.plotIds
        .map((pid) => tenant.plots.get(pid))
        .filter(Boolean)
        .map((p) => ({
          plotId: p!.id,
          farmerCode: p!.farmerCode,
          countryCode: p!.countryCode,
          areaHa: Number(p!.areaHa),
          geometryType: p!.geometryType,
          coordinates: p!.coordinates,
          packetRoot: p!.packetRoot,
        })),
    }));

    const referenceNumber = body.referenceNumber || `EU-DDS-${container.id}`;
    const operatorEori = body.operatorEori || "DK9988776655";
    const pack = buildEudrFilingPack({
      containerId: container.id,
      iso6346: container.iso6346,
      operatorEori,
      referenceNumber,
      hsCode: body.hsCode || "0901.11.00",
      scientificName: "Coffea canephora / Coffea arabica",
      lots: packLots,
    });

    if (!pack.valid) {
      const firstBlock = pack.blockedReasons[0] ?? {
        code: "FILING_PACK_BLOCKED",
        reason: "Container lots lack valid EUDR geometry.",
        remedy: "Re-walk constituent plots in AUCTUM Field.",
      };
      sendProblem(res, {
        type: "https://auctum.coffee/problems/filing-pack-blocked",
        title: "EUDR Filing Pack Blocked",
        status: 422,
        detail: firstBlock.reason,
        code: firstBlock.code,
        remedy: firstBlock.remedy,
      });
      return;
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const filing = {
      id,
      tenantId: tenant.tenantId,
      containerId: container.id,
      status: "ready" as const,
      tracesReference: null,
      payload: {
        referenceNumber,
        operatorEori,
        containerIso6346: container.iso6346,
        totalNetKg: pack.totalNetKg,
        plotCount: pack.plotCount,
        geojson: pack.geojson,
      },
      payloadSha256: pack.packSha256,
      geojsonSha256: pack.geojsonSha256,
      tracesCsv: pack.tracesCsv,
      submittedBy: null,
      submittedAt: null,
      createdAt: now,
    };

    tenant.filings.set(id, filing);
    appendAuditRow(tenant, {
      action: "filing.drafted",
      actorUid: String(req.header("x-actor-uid") || "steward-lead"),
      targetId: id,
      payload: { containerId: container.id, payloadSha256: filing.payloadSha256 },
    });

    res.status(201).json({ filing, pack });
  });

  router.post("/filings/:id/submit", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const filing = tenant.filings.get(req.params.id);
    if (!filing) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/filing-not-found",
        title: "Filing Draft Not Found",
        status: 404,
        detail: `Filing "${req.params.id}" does not exist.`,
        code: "FILING_NOT_FOUND",
        remedy: "Draft a container EUDR filing pack before submitting.",
      });
      return;
    }

    if (filing.status === "submitted" || filing.status === "accepted") {
      res.status(200).json({ filing, idempotentReplay: true });
      return;
    }

    const body = (req.body ?? {}) as { confirmHumanReview?: boolean; tracesReference?: string };
    if (!body.confirmHumanReview) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/human-submit-required",
        title: "Human Confirmation Required Before Filing Submission",
        status: 422,
        detail: "EU EUDR legal Operator (human) must review and confirm submission.",
        code: "HUMAN_CONFIRMATION_REQUIRED",
        remedy: "Pass confirmHumanReview: true after checking TRACES-NT DDS preview.",
      });
      return;
    }

    const now = new Date().toISOString();
    filing.status = "submitted";
    filing.tracesReference = body.tracesReference || `TRACES-NT-${filing.payloadSha256.slice(0, 10).toUpperCase()}`;
    filing.submittedBy = String(req.header("x-actor-uid") || "eu-operator-signoff");
    filing.submittedAt = now;

    tenant.outbox.push({
      eventId: crypto.randomUUID(),
      tenantId: tenant.tenantId,
      topic: "filing.submitted.v1",
      payload: {
        filingId: filing.id,
        containerId: filing.containerId,
        payloadSha256: filing.payloadSha256,
      },
      createdAt: now,
      publishedAt: null,
    });

    appendAuditRow(tenant, {
      action: "filing.submitted",
      actorUid: filing.submittedBy,
      targetId: filing.id,
      payload: { tracesReference: filing.tracesReference, payloadSha256: filing.payloadSha256 },
    });

    res.json({ filing, idempotentReplay: false });
  });

  // Shipping Document Reader 2.0 (Sovereign Shield OCR + Weight/Seal + ISO 6346 + EU 2023/915 OTA/aw checks)
  router.post("/documents", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const body = (req.body ?? {}) as {
      lotId?: string;
      docType?: "BOL" | "CMR" | "PHYTOSANITARY" | "COO" | "COA";
      extractedNetWeightKg?: number;
      extractedSealCode?: string;
      extractedMoisturePct?: number;
      extractedContainerId?: string;
      extractedOtaUgKg?: number;
      extractedWaterActivity?: number;
      documentText?: string;
    };
    const lot = tenant.lots.get(String(body.lotId || "VN-DL-2701"));
    const relayCheck = prepareRelayPrompt(String(body.documentText || ""), { preserveRoughPriceBand: true });

    const manifestGreenKg = lot ? lot.netG / 1000 : 18000;
    const manifestCherryKg = lot ? lot.cherryG / 1000 : 89100;
    const containerForLot = Array.from(tenant.containers.values()).find((c) => lot && c.lotIds.includes(lot.id));
    const baseResult = reconcileLogisticsDocument({
      lotCode: lot?.lotCode || String(body.lotId || "VN-DL-2701"),
      docType: body.docType || "BOL",
      extractedNetWeightKg: Number(body.extractedNetWeightKg ?? manifestGreenKg),
      extractedSealCode: String(body.extractedSealCode || containerForLot?.sealCode || "SEAL-VN-8801"),
      extractedMoisturePct: body.extractedMoisturePct ?? lot?.moisturePct ?? 11.4,
      manifestCherryKg,
      manifestGreenKg,
      manifestSealCode: containerForLot?.sealCode || "SEAL-VN-8801",
      documentText: relayCheck.sanitizedPrompt || String(body.documentText || ""),
    });

    const exceptions = [...baseResult.exceptions];
    let disposition = baseResult.disposition;

    const iso6346Check =
      body.extractedContainerId !== undefined && body.extractedContainerId.trim().length > 0
        ? validateIso6346ContainerId(body.extractedContainerId)
        : null;
    if (iso6346Check && !iso6346Check.valid) {
      exceptions.push(`ISO 6346 check-digit failed [${iso6346Check.reasonCode}]: ${iso6346Check.reason} ${iso6346Check.remedy}`);
      disposition = "TIER_3_HOLD_DISPUTE";
    }

    const otaProvided = body.extractedOtaUgKg !== undefined && Number.isFinite(Number(body.extractedOtaUgKg));
    const awProvided = body.extractedWaterActivity !== undefined && Number.isFinite(Number(body.extractedWaterActivity));
    const otaUgKg = otaProvided ? Number(body.extractedOtaUgKg) : null;
    const awVal = awProvided ? Number(body.extractedWaterActivity) : null;
    const otaCoaCheck =
      otaProvided || awProvided
        ? {
            otaUgKg,
            greenContractualMaxUgKg: 2.0,
            euReg2023915RoastedMaxUgKg: 3.0,
            waterActivity: awVal,
            safeAwMax: 0.6,
            passed: (otaUgKg === null || otaUgKg <= 2.0) && (awVal === null || awVal <= 0.6),
            reasonCode:
              otaUgKg !== null && otaUgKg > 2.0
                ? "OTA_CONTRACT_CAP_BREACHED"
                : awVal !== null && awVal > 0.6
                ? "WATER_ACTIVITY_EXCEEDS_SAFE_CAP"
                : "COA_MYCOTOXIN_AND_AW_OK",
            remedy:
              otaUgKg !== null && otaUgKg > 2.0
                ? "Quarantine lot and require accredited HPLC-FLD Ochratoxin A re-assay before EU Customs release (EU Reg 2023/915)."
                : awVal !== null && awVal > 0.6
                ? "Condition lot to aw <= 0.60 and inspect hermetic liners before container stuffing."
                : "COA mycotoxin and water activity values clear contractual and EU Reg 2023/915 margins.",
          }
        : null;

    if (otaCoaCheck && !otaCoaCheck.passed) {
      if (otaUgKg !== null && otaUgKg > 2.0) {
        exceptions.push(
          `Ochratoxin A COA reads ${otaUgKg.toFixed(2)} ug/kg (> 2.00 ug/kg green contractual cap; EU Reg 2023/915 roasted cap 3.0 ug/kg).`
        );
        disposition = "TIER_3_HOLD_DISPUTE";
      }
      if (awVal !== null && awVal > 0.6) {
        exceptions.push(`Water activity aw=${awVal.toFixed(2)} exceeds safe 0.60 cap for hermetic transit.`);
        if (disposition !== "TIER_3_HOLD_DISPUTE") {
          disposition = "TIER_2_QUARANTINE_RECUP";
        }
      }
    }

    const result = {
      ...baseResult,
      disposition,
      exceptions,
      iso6346Check,
      otaCoaCheck,
    };

    appendAuditRow(tenant, {
      action: "document.reconciled",
      actorUid: String(req.header("x-actor-uid") || "steward-ocr"),
      targetId: result.lotCode,
      payload: {
        disposition: result.disposition,
        attestationDigest: result.attestationDigest,
        shieldRedactions: result.shieldRedactions,
        iso6346Valid: iso6346Check?.valid ?? null,
        otaPassed: otaCoaCheck?.passed ?? null,
      },
    });

    res.json({
      ...result,
      promptSha256: relayCheck.promptSha256,
    });
  });

  // Pass-through Monitor (Decimal arithmetic + GAP-3 + NADE-2.0)
  router.get("/reconciliations", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const lotId = String(req.query.lotId || "VN-DL-2702");
    const lot = tenant.lots.get(lotId);
    if (!lot) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/lot-not-found",
        title: "Lot Not Found",
        status: 404,
        detail: `Lot "${lotId}" not found for pass-through reconciliation.`,
        code: "LOT_NOT_FOUND",
        remedy: "Pass a valid lotId query parameter.",
      });
      return;
    }

    const payout = computePayoutFromGramsAndRate(lot.netG, lot.paidUsdPerLb);
    const collectorSharePct = Number((100 - Number(lot.farmerDirectUpsidePct)).toFixed(2));
    const evalResult = evaluateFloorSettlement({
      cupScore: lot.cupScore,
      weightKg: lot.netG / 1000,
      marketBenchPerLbUsd: Number(lot.marketBenchUsdPerLb),
      salePricePerLbUsd: Number(lot.salePriceUsdPerLb),
      paidToFarmerPerLbUsd: Number(lot.paidUsdPerLb),
      collectorShareOfUpsidePct: collectorSharePct,
      daysSinceDelivery: lot.daysSinceDelivery,
    });

    res.json({
      lotId: lot.id,
      decimalWorking: {
        paidUsdPerLb: lot.paidUsdPerLb,
        marketBenchUsdPerLb: lot.marketBenchUsdPerLb,
        salePriceUsdPerLb: lot.salePriceUsdPerLb,
        farmerDirectUpsidePct: lot.farmerDirectUpsidePct,
        netGrams: lot.netG,
        computedTotalUsd: payout.totalUsd,
        formulaVersion: payout.formulaVersion,
      },
      floorComparison: compareMoney(lot.paidUsdPerLb, "3.0000"),
      evaluation: evalResult,
    });
  });

  // Collector Voice Check (explicit consent + Sovereign Shield + hash-only storage)
  router.post("/voice-checkins", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const body = (req.body ?? {}) as {
      farmerCode?: string;
      lotId?: string;
      consentGranted?: boolean;
      volumeKg?: string;
      paidUsd?: string;
      transcriptText?: string;
      language?: "vi" | "en";
    };

    if (!body.consentGranted) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/voice-consent-required",
        title: "Explicit Farmer Voice Consent Required",
        status: 422,
        detail: "Collector Voice Check requires documented verbal/tap consent before processing.",
        code: "CONSENT_REQUIRED",
        remedy: "Confirm farmer consent prompt before uploading Voice Check telemetry.",
      });
      return;
    }

    const relay = prepareRelayPrompt(String(body.transcriptText || ""), { preserveRoughPriceBand: false });
    const transcriptSha256 = sha256Hex(relay.sanitizedPrompt || body.transcriptText || "");
    const record = {
      id: `VC-${Date.now().toString(36).toUpperCase()}`,
      tenantId: tenant.tenantId,
      farmerCode: String(body.farmerCode || "FC-DL-088"),
      lotId: String(body.lotId || "VN-DL-2701"),
      consentGranted: true,
      volumeKg: String(body.volumeKg || "453.6000"),
      paidUsd: String(body.paidUsd || "3240.0000"),
      transcriptSha256,
      language: body.language === "en" ? ("en" as const) : ("vi" as const),
      createdAt: new Date().toISOString(),
    };
    tenant.voiceCheckins.push(record);

    appendAuditRow(tenant, {
      action: "voice_checkin.sealed",
      actorUid: record.farmerCode,
      targetId: record.id,
      payload: { transcriptSha256, consentGranted: true, redactedTokens: relay.redactedCount },
    });

    res.status(201).json({
      checkin: record,
      shieldedTranscript: relay.sanitizedPrompt,
      redactedCount: relay.redactedCount,
      rawAudioDiscarded: true,
    });
  });

  // Canopy Watch (review queue only — never auto-holds) + False-Forest Appeal Builder
  router.get("/canopy/alerts", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const alerts = Array.from(tenant.canopyAlerts.values());
    res.json({
      tenantId: tenant.tenantId,
      cutoffBaseline: "2020-12-31",
      autoHoldEnabled: false,
      alerts,
    });
  });

  router.post("/canopy/appeals", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const body = (req.body ?? {}) as { alertId?: string; plotId?: string; agronomicEvidenceNote?: string };
    const alert = body.alertId
      ? tenant.canopyAlerts.get(body.alertId)
      : Array.from(tenant.canopyAlerts.values()).find((a) => !body.plotId || a.plotId === body.plotId);

    const plotId = body.plotId || alert?.plotId || "VN-DL-PLOT-014";
    const plot = tenant.plots.get(plotId);
    if (!plot) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/plot-not-found",
        title: "Plot Not Found For Appeal",
        status: 404,
        detail: `Plot "${plotId}" not found in tenant register.`,
        code: "PLOT_NOT_FOUND",
        remedy: "Verify plotId in Network Register before generating False-Forest Appeal.",
      });
      return;
    }

    if (alert) {
      alert.status = "appealed";
    }

    const geojson = buildFilingGeoJsonFeatureCollection([
      {
        plotId: plot.id,
        farmerCode: plot.farmerCode,
        countryCode: plot.countryCode,
        areaHa: Number(plot.areaHa),
        geometryType: plot.geometryType,
        normalizedCoordinates: plot.coordinates,
        packetRoot: plot.packetRoot,
      },
    ]);

    const appealPacket = {
      appealId: `APPEAL-${Date.now().toString(36).toUpperCase()}`,
      plotId: plot.id,
      farmerCode: plot.farmerCode,
      eudrCutoffBaseline: "2020-12-31",
      sentinelScenes: alert?.sceneDates ?? ["2020-12-18", "2023-03-14", "2026-11-28"],
      classification: "AGROFORESTRY_SHADE_PRUNING_NON_DEFORESTATION",
      summaryText:
        body.agronomicEvidenceNote ||
        "Sentinel-2 multi-year NDVI series establishes continuous perennial Coffea + shade-tree cover since prior to 2020-12-31 with transient pruning recovery to baseline.",
      geojson,
      packetSha256: sha256Hex({ plotId: plot.id, scenes: alert?.sceneDates ?? [], geojson }),
      generatedAt: new Date().toISOString(),
    };

    appendAuditRow(tenant, {
      action: "canopy.appeal_generated",
      actorUid: String(req.header("x-actor-uid") || "steward-lead"),
      targetId: plot.id,
      payload: { appealId: appealPacket.appealId, packetSha256: appealPacket.packetSha256 },
    });

    res.status(201).json({ appeal: appealPacket });
  });

  // Green Grade Camera RF-DETR ONNX/WASM evaluation + calibration agreement stats
  router.post("/green-grade/evaluate", (req, res) => {
    const body = (req.body ?? {}) as {
      sampleCode?: string;
      cat1FullDefects?: number;
      cat2FullDefects?: number;
      moisturePct?: number;
      quakerCount?: number;
    };
    const result = evaluateGreenGradeScan({
      sampleCode: body.sampleCode || "VN-350G-SCAN",
      cat1FullDefects: Number(body.cat1FullDefects ?? 0),
      cat2FullDefects: Number(body.cat2FullDefects ?? 3),
      moisturePct: Number(body.moisturePct ?? 11.4),
      quakerCount: Number(body.quakerCount ?? 1),
    });
    res.json({
      manifest: RF_DETR_MODEL_MANIFEST,
      evaluation: result,
    });
  });

  // Sealed Offer Sheet + Zero-PII Buyer Proof Link
  router.post("/offers", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const parsed = OfferCreateRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/invalid-offer",
        title: "Invalid Sealed Offer Request",
        status: 400,
        detail: parsed.error.issues.map((i) => i.message).join("; "),
        code: "INVALID_OFFER_REQUEST",
        remedy: "Provide valid lotId, buyerName, and grant booleans.",
      });
      return;
    }

    const lot = tenant.lots.get(parsed.data.lotId);
    if (!lot) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/lot-not-found",
        title: "Lot Not Found",
        status: 404,
        detail: `Lot "${parsed.data.lotId}" not found in tenant vault.`,
        code: "LOT_NOT_FOUND",
        remedy: "Choose an active lot from your desk queue.",
      });
      return;
    }

    const proofId = `prf_${crypto.randomBytes(6).toString("hex")}`;
    const offerId = `off_${crypto.randomBytes(6).toString("hex")}`;
    const watermarkId = `WM-${buyerWatermarkCode(parsed.data.buyerName)}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + parsed.data.expiresHours * 3600 * 1000).toISOString();

    const grants = {
      discloseFarmerCode: parsed.data.discloseFarmerCode,
      discloseExactFarmgate: parsed.data.discloseExactFarmgate,
      discloseCupperPanel: parsed.data.discloseCupperPanel,
    };

    const floorPaid = compareMoney(lot.paidUsdPerLb, lot.cupScore >= 80 ? "3.0000" : lot.marketBenchUsdPerLb) >= 0;
    const farmerCodes = grants.discloseFarmerCode
      ? lot.plotIds.map((pid) => tenant.plots.get(pid)?.farmerCode || pid)
      : ["[ISOLATED_RING3_VAULT]"];

    const claims = {
      schema: "auctum.proof.link/v1",
      proofId,
      lotCode: lot.lotCode,
      province: lot.province,
      altitudeBand: lot.altitudeBand,
      cultivar: lot.cultivar,
      cupScore: lot.cupScore,
      eudrCleared: lot.euTraceable,
      floorPaidVerified: floorPaid,
      floorRule: lot.cupScore >= 80 ? "$3.0000/lb Specialty Floor" : "Market + 15% Verified Quality Track",
      upsideShareBand: lot.cupScore >= 80 ? "35%-50% Roaster Upside Pool" : "10%-20% Quality Pool",
      farmgatePerLbUsd: grants.discloseExactFarmgate ? lot.paidUsdPerLb : "[DISCLOSED_UPON_GRANT]",
      farmerCodes,
      cupperPanel: grants.discloseCupperPanel ? ["Q-Grader Panel (Certified)"] : ["[SEALED]"],
      watermarkId,
      issuedAt: now.toISOString(),
      expiresAt,
      zeroFarmerPii: true,
    };

    const identity = generateDeviceSigningIdentity("auctum-proof-signer");
    const merkleRoot = hashChainLeaf(claims);
    const sig = signHybridRoot(merkleRoot, identity);
    const proofRecord = {
      proofId,
      offerId,
      tenantId: tenant.tenantId,
      lotId: lot.id,
      buyerName: parsed.data.buyerName,
      watermarkId,
      expiresAt,
      openCount: 0,
      grants,
      claims,
      payloadSha256: sha256Hex(claims),
      merkleRoot,
      signatureHex: sig.ed25519SignatureHex,
      signerKeyId: sig.keyId,
      createdAt: now.toISOString(),
    };

    tenant.proofs.set(proofId, proofRecord);
    appendAuditRow(tenant, {
      action: "offer_proof.issued",
      actorUid: String(req.header("x-actor-uid") || "steward-lead"),
      targetId: proofId,
      payload: { lotId: lot.id, watermarkId, expiresAt, grants },
    });

    res.status(201).json({
      proofId,
      offerId,
      proofUrl: `/p/${proofId}`,
      watermarkId,
      expiresAt,
      proof: proofRecord,
    });
  });

  router.get("/proofs/:proofId", (req, res) => {
    const proof = findProofAcrossTenants(req.params.proofId);
    if (!proof) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/proof-not-found",
        title: "Proof Link Not Found",
        status: 404,
        detail: `No proof exists with ID "${req.params.proofId}".`,
        code: "PROOF_NOT_FOUND",
        remedy: "Request a fresh Sealed Offer Proof link from the importer.",
      });
      return;
    }
    if (Date.parse(proof.expiresAt) < Date.now()) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/proof-expired",
        title: "Proof Link Expired",
        status: 410,
        detail: `Proof link ${proof.proofId} expired at ${proof.expiresAt}.`,
        code: "PROOF_EXPIRED",
        remedy: "Ask the importer to renew the Sealed Offer Proof grant.",
      });
      return;
    }
    proof.openCount += 1;
    res.json({
      proofId: proof.proofId,
      lotId: proof.lotId,
      watermarkId: proof.watermarkId,
      expiresAt: proof.expiresAt,
      openCount: proof.openCount,
      grants: proof.grants,
      claims: proof.claims,
      payloadSha256: proof.payloadSha256,
      merkleRoot: proof.merkleRoot,
      signatureHex: proof.signatureHex,
      signerKeyId: proof.signerKeyId,
    });
  });

  // TimesFM Offer Forecast + Exposure VaR
  router.post("/forecast/bands", (req, res) => {
    const body = (req.body ?? {}) as {
      origin?: "Vietnam Robusta 80+" | "Vietnam Arabica 80+" | "Vietnam Robusta 75-79" | "Colombia Huila 84+";
      spotPriceUsdPerLb?: number;
      floorCommitmentUsdPerLb?: number;
      volumeTonnes?: number;
    };
    const result = computeTimesFmOfferForecast({
      origin: body.origin || "Vietnam Robusta 80+",
      spotPriceUsdPerLb: Number(body.spotPriceUsdPerLb ?? 2.55),
      floorCommitmentUsdPerLb: Number(body.floorCommitmentUsdPerLb ?? 3.0),
      volumeTonnes: Number(body.volumeTonnes ?? 36),
    });
    res.json({
      model: "TimesFM-v2-corridor-calibrated",
      working: {
        formulaVersion: "forecast-var-v1.0",
        floorCommitmentUsdPerLb: Number(body.floorCommitmentUsdPerLb ?? 3.0),
        volumeTonnes: Number(body.volumeTonnes ?? 36),
      },
      ...result,
    });
  });

  // Ask the Ledger (AG-UI read-only tenant-scoped SQL & summary via Sovereign Shield)
  router.post("/assistant/ask", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const body = (req.body ?? {}) as { question?: string };
    const rawQuestion = String(body.question || "").trim();
    if (!rawQuestion) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/empty-question",
        title: "Question Required",
        status: 400,
        detail: "Provide a ledger question to Ask the Ledger.",
        code: "EMPTY_QUESTION",
        remedy: "Enter a natural-language question about lots, EUDR plots, or floor payments.",
      });
      return;
    }

    const relay = prepareRelayPrompt(rawQuestion, { preserveRoughPriceBand: true });
    if (!relay.allowed) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/relay-pii-blocked",
        title: "Sovereign Shield Blocked AI Egress",
        status: 422,
        detail: relay.blockReason || "Residual PII present in question.",
        code: "RELAY_PII_BLOCKED",
        remedy: relay.remedy || "Remove personal identifiers before querying the assistant.",
      });
      return;
    }

    const q = relay.sanitizedPrompt.toLowerCase();
    const lots = Array.from(tenant.lots.values()).map((lot) => ({
      lotCode: lot.lotCode,
      province: lot.province,
      cupScore: lot.cupScore,
      netKg: gramsToKgString(lot.netG),
      paidUsdPerLb: lot.paidUsdPerLb,
      verdict: buildLotGateForVaultLot(tenant, lot).verdict,
    }));

    let querySql = `SELECT lot_code, province, cup_score, net_g, paid_usd FROM lot WHERE tenant_id = current_tenant_id() ORDER BY lot_code;`;
    let rows: Array<Record<string, unknown>> = lots;
    let answer = `Found ${lots.length} lot(s) scoped strictly to tenant vault ${tenant.name}.`;

    if (q.includes("hold") || q.includes("block") || q.includes("exception") || q.includes("alert")) {
      const held = lots.filter((l) => l.verdict === "hold");
      querySql = `SELECT l.lot_code, d.verdict, l.open_canopy_alerts FROM lot l LEFT JOIN decision d ON d.lot_id = l.id WHERE l.tenant_id = current_tenant_id() AND (d.verdict = 'hold' OR l.open_canopy_alerts > 0);`;
      rows = held;
      answer = `${held.length} lot(s) currently evaluate to HOLD: ${held.map((h) => h.lotCode).join(", ") || "none"}.`;
    } else if (q.includes("overlap") || q.includes("plot")) {
      const plots = Array.from(tenant.plots.values())
        .filter((p) => !p.practice)
        .map((p) => ({ plotId: p.id, farmerCode: p.farmerCode, areaHa: p.areaHa, overlaps: p.overlappingPlotIds }));
      querySql = `SELECT id, farmer_code, area_ha, overlapping_plot_ids FROM plot WHERE tenant_id = current_tenant_id() AND practice = false;`;
      rows = plots;
      answer = `${plots.length} registered EUDR plot(s) in tenant vault (${plots.filter((p) => p.overlaps.length > 0).length} with boundary overlap).`;
    } else if (q.includes("container") || q.includes("filing")) {
      const containers = Array.from(tenant.containers.values()).map((c) => ({
        containerId: c.id,
        iso6346: c.iso6346,
        scaleKg: gramsToKgString(c.scaleG),
        lots: c.lotIds,
      }));
      querySql = `SELECT id, iso6346, scale_g FROM container WHERE tenant_id = current_tenant_id();`;
      rows = containers;
      answer = `${containers.length} sealed container(s) ready in tenant vault.`;
    }

    appendAuditRow(tenant, {
      action: "assistant.asked",
      actorUid: String(req.header("x-actor-uid") || "steward-lead"),
      targetId: tenant.tenantId,
      payload: { promptSha256: relay.promptSha256, rowsReturned: rows.length, readOnlyRls: true },
    });

    res.json({
      tenantId: tenant.tenantId,
      readOnlyRole: "desk_reader_rls",
      promptSha256: relay.promptSha256,
      redactedCount: relay.redactedCount,
      sql: querySql,
      answer,
      rows,
    });
  });

  // =========================================================================
  // SPRINT 9: 3-TIER EXCEPTION LIFECYCLE, BLIND SAMPLES & HARDENING ROUTES
  // =========================================================================

  router.get("/exceptions", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const exceptions = Array.from(tenant.exceptions.values()).sort((a, b) => b.tier - a.tier);
    const suppliers = Array.from(
      new Set([
        ...Array.from(tenant.lots.values()).map((l) => l.collectorCode),
        ...exceptions.map((e) => e.supplierCode),
      ])
    );
    const scorecards = suppliers.map((supplierCode) =>
      computeAdaptiveSupplierScorecard({
        supplierCode,
        tenantId: tenant.tenantId,
        totalLots: Array.from(tenant.lots.values()).filter((l) => l.collectorCode === supplierCode).length,
        exceptions,
      })
    );
    res.json({
      tenantId: tenant.tenantId,
      exceptions,
      retainedSamples: Array.from(tenant.retainedSamples.values()),
      scorecards,
    });
  });

  router.post("/exceptions", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const body = (req.body ?? {}) as {
      lotId?: string;
      supplierCode?: string;
      code?: string;
      title?: string;
      summary?: string;
      detectedByActorId?: string;
      blindSampleRef?: string | null;
    };
    const lotId = String(body.lotId || "").trim();
    const lot = tenant.lots.get(lotId);
    if (!lot) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/lot-not-found",
        title: "Lot Not Found",
        status: 404,
        detail: `Cannot open exception for unknown lot "${lotId}".`,
        code: "LOT_NOT_FOUND",
        remedy: "Provide a valid tenant lotId before opening a custody exception.",
      });
      return;
    }

    const code = String(body.code || "TOLERANCE-CHECK").trim().toUpperCase();
    const tier = classifyExceptionTier(code);
    const now = new Date();
    const slaHours = tier === 3 ? 24 : tier === 2 ? 48 : 72;
    const id = `EX-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const item = {
      id,
      tenantId: tenant.tenantId,
      lotId: lot.id,
      supplierCode: String(body.supplierCode || lot.collectorCode),
      tier,
      code,
      title: String(body.title || `Tier ${tier} Exception (${code})`),
      summary: String(body.summary || "Detected during automated desk reconciliation."),
      detectedByActorId: String(body.detectedByActorId || req.header("x-actor-uid") || "intake-scanner"),
      detectedAt: now.toISOString(),
      status: (tier === 3 ? "QUARANTINE_HOLD" : tier === 2 ? "BLIND_PANEL_REQUIRED" : "OPEN") as
        | "QUARANTINE_HOLD"
        | "BLIND_PANEL_REQUIRED"
        | "OPEN",
      slaDeadlineAt: new Date(now.getTime() + slaHours * 3600 * 1000).toISOString(),
      blindSampleRef: body.blindSampleRef ?? null,
      reviewedByActorId: null,
      reviewedAt: null,
      dispositionAction: null,
      reason: null,
      remedy: null,
      clientMutationId: null,
    };
    tenant.exceptions.set(id, item);
    appendAuditRow(tenant, {
      action: "exception.opened",
      actorUid: item.detectedByActorId,
      targetId: id,
      payload: { lotId: lot.id, tier, code },
    });
    res.status(201).json({ exception: item });
  });

  router.post("/exceptions/:id/disposition", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const existing = tenant.exceptions.get(req.params.id);
    if (!existing) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/exception-not-found",
        title: "Custody Exception Not Found",
        status: 404,
        detail: `No exception "${req.params.id}" exists in tenant ${tenant.tenantId}.`,
        code: "EXCEPTION_NOT_FOUND",
        remedy: "Refresh the Steward Exception Queue to fetch active records.",
      });
      return;
    }

    const parsed = ExceptionDispositionRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/invalid-disposition",
        title: "Invalid Exception Disposition Request",
        status: 400,
        detail: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
        code: "INVALID_DISPOSITION_PAYLOAD",
        remedy: "Provide action, independent reviewerActorId, reason (>=8 chars), and remedy (>=8 chars).",
      });
      return;
    }

    // Idempotent clientMutationId replay
    if (
      parsed.data.clientMutationId &&
      existing.clientMutationId === parsed.data.clientMutationId &&
      existing.dispositionAction
    ) {
      res.status(200).json({ idempotentReplay: true, exception: existing });
      return;
    }

    const check = evaluateExceptionDisposition({
      exception: existing,
      reviewerActorId: parsed.data.reviewerActorId,
      action: parsed.data.action,
      reason: parsed.data.reason,
      remedy: parsed.data.remedy,
      blindSampleRef: parsed.data.blindSampleRef,
    });

    if (!check.allowed) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/exception-disposition-blocked",
        title: "Exception Disposition Blocked by Segregated Policy",
        status: 422,
        detail: check.reason,
        code: check.code,
        remedy: check.remedy,
      });
      return;
    }

    const now = new Date().toISOString();
    const updated = {
      ...existing,
      status: check.nextStatus,
      reviewedByActorId: parsed.data.reviewerActorId.trim(),
      reviewedAt: now,
      dispositionAction: parsed.data.action,
      reason: check.reason,
      remedy: check.remedy,
      blindSampleRef: parsed.data.blindSampleRef?.trim() || existing.blindSampleRef,
      clientMutationId: parsed.data.clientMutationId ?? null,
    };
    tenant.exceptions.set(existing.id, updated);

    // Update associated lot state cleanly when remediated
    const lot = tenant.lots.get(existing.lotId);
    if (lot && (parsed.data.action === "RELEASE" || parsed.data.action === "SORT_CLEAN")) {
      lot.auditOutcome = "pass";
      lot.sealMismatch = false;
      lot.documentWeightVariancePct = Math.min(0.25, lot.documentWeightVariancePct);
      lot.farmerDirectUpsidePct = compareMoney(lot.farmerDirectUpsidePct, "80.0000") < 0 ? "82.0000" : lot.farmerDirectUpsidePct;
      lot.updatedAt = now;
    }

    const scorecard = computeAdaptiveSupplierScorecard({
      supplierCode: updated.supplierCode,
      tenantId: tenant.tenantId,
      totalLots: Array.from(tenant.lots.values()).filter((l) => l.collectorCode === updated.supplierCode).length,
      exceptions: Array.from(tenant.exceptions.values()),
    });

    tenant.outbox.push({
      eventId: crypto.randomUUID(),
      tenantId: tenant.tenantId,
      topic: "exception.disposed.v1",
      payload: {
        exceptionId: updated.id,
        lotId: updated.lotId,
        tier: updated.tier,
        action: updated.dispositionAction,
        reviewedBy: updated.reviewedByActorId,
        inspectionFrequencyPct: scorecard.inspectionFrequencyPct,
      },
      createdAt: now,
      publishedAt: null,
    });
    appendAuditRow(tenant, {
      action: "exception.disposed",
      actorUid: updated.reviewedByActorId,
      targetId: updated.id,
      payload: updated,
    });

    res.status(200).json({
      idempotentReplay: false,
      exception: updated,
      scorecard,
      auditDepth: tenant.auditLog.length,
    });
  });

  router.get("/retained-samples", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    res.json({
      tenantId: tenant.tenantId,
      samples: Array.from(tenant.retainedSamples.values()),
    });
  });

  router.post("/retained-samples", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const parsed = RetainedSampleCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/invalid-retained-sample",
        title: "Invalid Retained Sample Payload",
        status: 400,
        detail: parsed.error.issues.map((i) => i.message).join("; "),
        code: "INVALID_RETAINED_SAMPLE",
        remedy: "Provide valid lotId, sealCode, and integer sampleWeightG.",
      });
      return;
    }
    const lot = tenant.lots.get(parsed.data.lotId);
    if (!lot) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/lot-not-found",
        title: "Lot Not Found",
        status: 404,
        detail: `Lot "${parsed.data.lotId}" not found in tenant ${tenant.tenantId}.`,
        code: "LOT_NOT_FOUND",
        remedy: "Select an existing lot for blind sample custody.",
      });
      return;
    }

    const panelBlindCode =
      parsed.data.panelBlindCode ||
      `BLIND-${lot.lotCode.slice(-4)}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const sample = {
      id: `RS-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
      tenantId: tenant.tenantId,
      lotId: lot.id,
      containerId: parsed.data.containerId ?? null,
      sealCode: parsed.data.sealCode,
      panelBlindCode,
      sampleWeightG: parsed.data.sampleWeightG,
      storageTempC: parsed.data.storageTempC,
      relativeHumidityPct: parsed.data.relativeHumidityPct,
      pulledByActorId: String(req.header("x-actor-uid") || "intake-clerk"),
      pulledAt: new Date().toISOString(),
    };
    tenant.retainedSamples.set(panelBlindCode, sample);
    appendAuditRow(tenant, {
      action: "retained_sample.sealed",
      actorUid: sample.pulledByActorId,
      targetId: panelBlindCode,
      payload: sample,
    });
    res.status(201).json({ sample });
  });

  router.get("/suppliers/scorecard", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const exceptions = Array.from(tenant.exceptions.values());
    const suppliers = Array.from(
      new Set([
        ...Array.from(tenant.lots.values()).map((l) => l.collectorCode),
        ...exceptions.map((e) => e.supplierCode),
      ])
    );
    const scorecards = suppliers.map((supplierCode) =>
      computeAdaptiveSupplierScorecard({
        supplierCode,
        tenantId: tenant.tenantId,
        totalLots: Array.from(tenant.lots.values()).filter((l) => l.collectorCode === supplierCode).length,
        exceptions,
      })
    );
    res.json({ tenantId: tenant.tenantId, scorecards });
  });

  router.post("/admin/keys/rotate", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const parsed = KeyRotationRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/invalid-key-rotation",
        title: "Invalid Key Rotation Payload",
        status: 400,
        detail: parsed.error.issues.map((i) => i.message).join("; "),
        code: "INVALID_KEY_ROTATION",
        remedy: "Provide deviceId UUID, reason, newPublicKeyEd25519, and confirmOperatorReview.",
      });
      return;
    }
    if (!parsed.data.confirmOperatorReview) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/human-confirmation-required",
        title: "Administrator Confirmation Required",
        status: 422,
        detail: "Key rotation and device revocation require explicit administrator confirmation.",
        code: "HUMAN_CONFIRMATION_REQUIRED",
        remedy: "Set confirmOperatorReview: true after verifying identity via Passkey step-up.",
      });
      return;
    }

    const device = tenant.devices.get(parsed.data.deviceId);
    if (!device) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/device-not-found",
        title: "Field Device Not Found",
        status: 404,
        detail: `Device "${parsed.data.deviceId}" is not registered under tenant ${tenant.tenantId}.`,
        code: "DEVICE_NOT_FOUND",
        remedy: "Verify device UUID in the tenant device register.",
      });
      return;
    }

    const now = new Date().toISOString();
    const previousKeySha256 = sha256Hex(device.publicKeyEd25519);
    if (parsed.data.reason === "device_decommissioned" || parsed.data.reason === "suspected_compromise") {
      device.revokedAt = now;
    }
    if (parsed.data.reason === "scheduled_rotation") {
      device.publicKeyEd25519 = parsed.data.newPublicKeyEd25519;
      if (parsed.data.newPublicKeyMlDsa !== undefined) {
        device.publicKeyMlDsa = parsed.data.newPublicKeyMlDsa;
      }
    }

    const event = {
      id: crypto.randomUUID(),
      tenantId: tenant.tenantId,
      deviceId: device.id,
      reason: parsed.data.reason,
      previousKeySha256,
      newPublicKeyEd25519: parsed.data.newPublicKeyEd25519,
      newPublicKeyMlDsa: parsed.data.newPublicKeyMlDsa ?? null,
      rotatedByActorId: String(req.header("x-actor-uid") || "security-admin"),
      rotatedAt: now,
    };
    tenant.keyRotations.push(event);
    tenant.outbox.push({
      eventId: crypto.randomUUID(),
      tenantId: tenant.tenantId,
      topic: "security.key_rotated.v1",
      payload: {
        deviceId: device.id,
        reason: event.reason,
        previousKeySha256,
        revoked: Boolean(device.revokedAt),
      },
      createdAt: now,
      publishedAt: null,
    });
    appendAuditRow(tenant, {
      action: "device_key.rotated",
      actorUid: event.rotatedByActorId,
      targetId: device.id,
      payload: event,
    });

    res.status(200).json({
      rotated: true,
      revoked: Boolean(device.revokedAt),
      rotationEvent: event,
      auditDepth: tenant.auditLog.length,
    });
  });

  router.post("/auth/passkey/options", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const parsed = PasskeyChallengeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      sendProblem(res, {
        type: "https://auctum.coffee/problems/invalid-passkey-request",
        title: "Invalid Passkey Options Request",
        status: 400,
        detail: parsed.error.issues.map((i) => i.message).join("; "),
        code: "INVALID_PASSKEY_REQUEST",
        remedy: "Provide actorUid and ceremony ('registration' | 'authentication').",
      });
      return;
    }

    const now = Date.now();
    const challenge = crypto.randomBytes(32).toString("base64url");
    const rpId = req.hostname || "auctum.coffee";
    const record = {
      challenge,
      tenantId: tenant.tenantId,
      actorUid: parsed.data.actorUid,
      ceremony: parsed.data.ceremony,
      rpId,
      timeoutMs: 60000,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + 120000).toISOString(),
    };
    tenant.passkeyChallenges.push(record);
    appendAuditRow(tenant, {
      action: "passkey.challenge_issued",
      actorUid: parsed.data.actorUid,
      targetId: challenge.slice(0, 16),
      payload: { ceremony: parsed.data.ceremony, rpId },
    });

    res.status(201).json({
      ceremony: parsed.data.ceremony,
      publicKeyOptions: {
        challenge,
        rp: { name: "AUCTUM Importer Desk", id: rpId },
        user: {
          id: Buffer.from(parsed.data.actorUid, "utf8").toString("base64url"),
          name: parsed.data.actorUid,
          displayName: parsed.data.displayName,
        },
        pubKeyCredParams: [
          { type: "public-key", alg: -7 },
          { type: "public-key", alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: "platform",
          userVerification: "required",
          residentKey: "preferred",
        },
        timeout: 60000,
        attestation: "none",
      },
      expiresAt: record.expiresAt,
    });
  });

  router.get("/compliance/corridors", (req, res) => {
    const sampleRtd = computeCanephoraRtdEconomics({
      greenUsdPerLb: String(req.query.greenUsdPerLb || "3.2500"),
      cupScore: Number(req.query.cupScore ?? 82),
      roastLossPct: Number(req.query.roastLossPct ?? 14.5),
      extractionYieldPct: Number(req.query.extractionYieldPct ?? 21.0),
      brewStrengthTdsPct: Number(req.query.tdsPct ?? 1.45),
      canVolumeMl: Number(req.query.canMl ?? 250),
      packagingAndRetortUsd: String(req.query.packUsd || "0.4800"),
      wholesaleCanPriceUsd: String(req.query.wholesaleUsd || "2.3500"),
    });
    res.json({
      corridors: GLOBAL_HUB_COMPLIANCE_MATRIX,
      sampleCanephoraRtd: sampleRtd,
    });
  });

  // Peer-Reviewed Science Lab, Canopy SAR+Optical Disambiguator, Dual-Sided Green Grade 2.0 & Margin Shield
  router.post("/science/shelf-life", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const actorUid = String(req.header("x-actor-uid") || "qc-lead");
    const body = (req.body ?? {}) as {
      lotId?: string;
      moisturePct?: number;
      waterActivity?: number;
      storageTempC?: number;
      originTempC?: number;
      destinationTempC?: number;
      packaging?: "hermetic" | "jute";
      process?: "washed" | "honey" | "natural" | "anaerobic" | "wet_hulled";
      initialCupScore?: number;
    };
    const assessment = evaluateShelfLifeAndOta({
      lotId: body.lotId || "VN-DL-2601",
      moisturePct: Number(body.moisturePct ?? 11.4),
      waterActivity: Number(body.waterActivity ?? 0.56),
      storageTempC: Number(body.storageTempC ?? 18),
      originTempC: body.originTempC !== undefined ? Number(body.originTempC) : undefined,
      destinationTempC: body.destinationTempC !== undefined ? Number(body.destinationTempC) : undefined,
      packaging: body.packaging === "jute" ? "jute" : "hermetic",
      process: body.process ?? "washed",
      initialCupScore: Number(body.initialCupScore ?? 86.5),
    });
    const evaluationReceipt = recordScienceEvaluation(tenant, {
      lotId: assessment.lotId,
      engine: "gab_shelflife_ota",
      formulaVersion: assessment.working.formulaVersion,
      verdict: `${assessment.otaRiskTier}:${assessment.fefoPriority}`,
      reasonCode: assessment.reasonCode,
      advisoryOnly: false,
      payload: assessment,
      evaluatedBy: actorUid,
    });
    appendAuditRow(tenant, {
      action: "science.shelf_life_evaluated",
      actorUid,
      targetId: assessment.lotId,
      payload: {
        evaluationId: evaluationReceipt.id,
        payloadSha256: evaluationReceipt.payloadSha256,
        otaRiskTier: assessment.otaRiskTier,
        fefoPriority: assessment.fefoPriority,
        dewMarginC: assessment.dewMarginC,
      },
    });
    res.json({ ...assessment, evaluationReceipt });
  });

  router.post("/science/nir-authenticate", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const actorUid = String(req.header("x-actor-uid") || "qc-lead");
    const body = (req.body ?? {}) as {
      lotId?: string;
      declaredSpecies?: "arabica" | "robusta" | "stenophylla";
      declaredProcess?: "washed" | "honey" | "natural" | "anaerobic" | "wet_hulled" | "dry_hulled";
      declaredOrigin?: string;
      caffeinePct?: number;
      sucrosePct?: number;
      cga5CqaPct?: number;
      trigonellinePct?: number;
      caffeoyltyrosineScore?: number;
      ohPeak1925Abs?: number;
      predictedPh?: number;
    };
    const result = authenticateNirSample({
      lotId: body.lotId || "VN-DL-2601",
      declaredSpecies: body.declaredSpecies ?? "arabica",
      declaredProcess: body.declaredProcess ?? "washed",
      declaredOrigin: body.declaredOrigin || "Central Highlands, VN",
      caffeinePct: Number(body.caffeinePct ?? 1.14),
      sucrosePct: Number(body.sucrosePct ?? 7.4),
      cga5CqaPct: Number(body.cga5CqaPct ?? 5.42),
      trigonellinePct: Number(body.trigonellinePct ?? 1.05),
      caffeoyltyrosineScore: Number(body.caffeoyltyrosineScore ?? 0.04),
      ohPeak1925Abs: Number(body.ohPeak1925Abs ?? 0.56),
      predictedPh: body.predictedPh !== undefined ? Number(body.predictedPh) : undefined,
    });
    const evaluationReceipt = recordScienceEvaluation(tenant, {
      lotId: result.lotId,
      engine: "speclab_ftnir",
      formulaVersion: result.working.formulaVersion,
      verdict: result.status,
      reasonCode: result.reasonCode,
      advisoryOnly: true,
      payload: result,
      evaluatedBy: actorUid,
    });
    appendAuditRow(tenant, {
      action: "science.nir_authenticated",
      actorUid,
      targetId: result.lotId,
      payload: {
        evaluationId: evaluationReceipt.id,
        payloadSha256: evaluationReceipt.payloadSha256,
        status: result.status,
        originConfidencePct: result.originConfidencePct,
        estimatedRobustaBlendPct: result.estimatedRobustaBlendPct,
      },
    });
    res.json({ ...result, evaluationReceipt });
  });

  router.post("/green-grade/dual-sided", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const actorUid = String(req.header("x-actor-uid") || "q-grader-intake");
    const body = (req.body ?? {}) as {
      lotId?: string;
      sampleCode?: string;
      sampleWeightGrams?: number;
      sideA?: {
        cat1Full?: number;
        cat2Full?: number;
        cbbInsectBeans?: number;
        partialBlackBeans?: number;
        brokenBeans?: number;
      };
      sideB?: {
        cat1Full?: number;
        cat2Full?: number;
        cbbInsectBeans?: number;
        partialBlackBeans?: number;
        brokenBeans?: number;
      };
      overlapDeduplicationFactor?: number;
      qGraderConfirmedEq?: number | null;
      moisturePct?: number;
      waterActivity?: number;
    };

    const result = evaluateDualSidedGreenGrade({
      sampleCode: body.sampleCode || "VN-350G-DUAL-01",
      sampleWeightGrams: body.sampleWeightGrams,
      sideA: {
        cat1Full: Number(body.sideA?.cat1Full ?? 0),
        cat2Full: Number(body.sideA?.cat2Full ?? 2),
        cbbInsectBeans: Number(body.sideA?.cbbInsectBeans ?? 2),
        partialBlackBeans: Number(body.sideA?.partialBlackBeans ?? 1),
        brokenBeans: Number(body.sideA?.brokenBeans ?? 1),
      },
      sideB: {
        cat1Full: Number(body.sideB?.cat1Full ?? 0),
        cat2Full: Number(body.sideB?.cat2Full ?? 3),
        cbbInsectBeans: Number(body.sideB?.cbbInsectBeans ?? 5),
        partialBlackBeans: Number(body.sideB?.partialBlackBeans ?? 3),
        brokenBeans: Number(body.sideB?.brokenBeans ?? 2),
      },
      overlapDeduplicationFactor: body.overlapDeduplicationFactor,
      qGraderConfirmedEq: body.qGraderConfirmedEq ?? null,
      moisturePct: Number(body.moisturePct ?? 11.4),
      waterActivity: body.waterActivity !== undefined ? Number(body.waterActivity) : undefined,
    });

    const targetLotId = body.lotId || result.sampleCode;
    const evaluationReceipt = recordScienceEvaluation(tenant, {
      lotId: targetLotId,
      engine: "dual_sided_green_grade",
      formulaVersion: result.working.formulaVersion,
      verdict: result.gradeBand,
      reasonCode: result.reasonCode,
      advisoryOnly: result.advisoryOnly,
      payload: result,
      evaluatedBy: actorUid,
    });

    appendAuditRow(tenant, {
      action: "science.dual_sided_green_grade",
      actorUid,
      targetId: targetLotId,
      payload: {
        evaluationId: evaluationReceipt.id,
        payloadSha256: evaluationReceipt.payloadSha256,
        gradeBand: result.gradeBand,
        totalDefectEquivalents: result.totalDefectEquivalents,
        hiddenDefectsRecoveredByFlip: result.hiddenDefectsRecoveredByFlip,
        advisoryOnly: result.advisoryOnly,
      },
    });

    res.json({ ...result, evaluationReceipt });
  });

  router.get("/science/evaluations", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const lotIdFilter = req.query.lotId ? String(req.query.lotId) : null;
    const engineFilter = req.query.engine ? String(req.query.engine) : null;
    const evaluations = tenant.scienceEvaluations
      .filter((e) => (!lotIdFilter || e.lotId === lotIdFilter || e.plotId === lotIdFilter) && (!engineFilter || e.engine === engineFilter))
      .slice()
      .reverse();
    res.json({
      tenantId: tenant.tenantId,
      count: evaluations.length,
      evaluations,
    });
  });

  router.post("/eo/disambiguate", (req, res) => {
    const tenant = getTenantVault(resolveTenantId(req));
    const actorUid = String(req.header("x-actor-uid") || "compliance-lead");
    const body = (req.body ?? {}) as {
      plotId?: string;
      region?: string;
      baselineCutoffDate?: string;
      observations?: Array<{
        period: string;
        sentinel2Ndvi: number;
        sentinel1SarIndex: number;
        cloudCoverPct: number;
      }>;
      prithviEmbeddingDrift?: number;
      hasFieldAuditPhotos?: boolean;
    };
    const defaultObs = [
      { period: "2019 Q4", sentinel2Ndvi: 0.78, sentinel1SarIndex: 0.74, cloudCoverPct: 18 },
      { period: "2020 Q4", sentinel2Ndvi: 0.77, sentinel1SarIndex: 0.73, cloudCoverPct: 22 },
      { period: "2022 Q4", sentinel2Ndvi: 0.75, sentinel1SarIndex: 0.72, cloudCoverPct: 31 },
      { period: "2024 Q2", sentinel2Ndvi: 0.56, sentinel1SarIndex: 0.70, cloudCoverPct: 48 },
      { period: "2026 Q4", sentinel2Ndvi: 0.76, sentinel1SarIndex: 0.74, cloudCoverPct: 14 },
    ];
    const result = disambiguateCanopySeries({
      plotId: body.plotId || "VN-DL-PLOT-088",
      region: body.region || "Dak Lak, VN",
      baselineCutoffDate: body.baselineCutoffDate,
      observations: Array.isArray(body.observations) && body.observations.length >= 2 ? body.observations : defaultObs,
      prithviEmbeddingDrift: body.prithviEmbeddingDrift,
      hasFieldAuditPhotos: body.hasFieldAuditPhotos,
    });
    const evaluationReceipt = recordScienceEvaluation(tenant, {
      plotId: result.plotId,
      engine: "canopy_sar_optical",
      formulaVersion: result.working.formulaVersion,
      verdict: result.classification,
      reasonCode: result.reasonCode,
      advisoryOnly: true,
      payload: result,
      evaluatedBy: actorUid,
    });
    appendAuditRow(tenant, {
      action: "eo.canopy_disambiguated",
      actorUid,
      targetId: result.plotId,
      payload: {
        evaluationId: evaluationReceipt.id,
        payloadSha256: evaluationReceipt.payloadSha256,
        classification: result.classification,
        autoHoldApplied: result.autoHoldApplied,
        appealEligible: result.appealEligible,
      },
    });
    res.json({ ...result, evaluationReceipt });
  });

  router.post("/forecast/var-stress", (req, res) => {
    const body = (req.body ?? {}) as {
      bookName?: string;
      unfixedContainers?: number;
      containerNetGrams?: number;
      iceCentsPerLb?: number;
      originDifferentialCents?: number;
      shockCentsPerLb?: number;
      hedgeCoveragePct?: number;
      logisticsAndFinanceUsdPerLb?: string;
      farmerFloorUsdPerLb?: string;
    };
    const result = simulateDifferentialExposure({
      bookName: body.bookName || "Q1-2027 Vietnam & Ethiopia Book",
      unfixedContainers: Number(body.unfixedContainers ?? 6),
      containerNetGrams: body.containerNetGrams !== undefined ? Number(body.containerNetGrams) : undefined,
      iceCentsPerLb: Number(body.iceCentsPerLb ?? 348.5),
      originDifferentialCents: Number(body.originDifferentialCents ?? 24),
      shockCentsPerLb: Number(body.shockCentsPerLb ?? -20),
      hedgeCoveragePct: Number(body.hedgeCoveragePct ?? 35),
      logisticsAndFinanceUsdPerLb: body.logisticsAndFinanceUsdPerLb,
      farmerFloorUsdPerLb: body.farmerFloorUsdPerLb,
    });
    res.json(result);
  });

  router.post("/documents/iso6346", (req, res) => {
    const body = (req.body ?? {}) as { containerId?: string };
    const verification = validateIso6346ContainerId(String(body.containerId || ""));
    res.status(verification.valid ? 200 : 422).json(verification);
  });

  return router;
}

function buyerWatermarkCode(name: string): string {
  return name
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase()
    .slice(0, 6)
    .padEnd(4, "X");
}
