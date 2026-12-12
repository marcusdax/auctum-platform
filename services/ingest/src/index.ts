import crypto from "node:crypto";
import { verifySealedPacket, sha256Hex, type SealedPacket } from "../../../packages/chain/src/index.ts";
import {
  findPlotOverlaps,
  validateEudrPlotGeometry,
  type Wgs84Coord,
} from "../../../packages/domain/src/index.ts";
import {
  PacketUploadRequestSchema,
  type ProblemDetails,
} from "../../../packages/contracts/src/index.ts";
import {
  appendAuditRow,
  getTenantVault,
  type VaultOutboxEvent,
} from "./store.ts";

export function issuePairingCode(input: {
  tenantId: string;
  createdBy: string;
  ttlMinutes?: number;
}) {
  const tenant = getTenantVault(input.tenantId);
  const ttlMs = (input.ttlMinutes ?? 15) * 60 * 1000;
  const code = `AUCTUM-PAIR-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();
  const record = {
    code,
    tenantId: tenant.tenantId,
    createdBy: input.createdBy,
    expiresAt,
    usedAt: null,
  };
  tenant.pairingCodes.set(code, record);
  appendAuditRow(tenant, {
    action: "pairing_code.issued",
    actorUid: input.createdBy,
    targetId: code,
    payload: { expiresAt },
  });
  return record;
}

export function registerPairedDevice(input: {
  tenantId: string;
  pairingCode: string;
  deviceId: string;
  label: string;
  publicKeyEd25519: string;
  publicKeyMlDsa?: string | null;
}): { ok: true; deviceId: string } | { ok: false; problem: ProblemDetails } {
  const tenant = getTenantVault(input.tenantId);
  const pair = tenant.pairingCodes.get(input.pairingCode);
  if (!pair) {
    return {
      ok: false,
      problem: {
        type: "https://auctum.coffee/problems/invalid-pairing-code",
        title: "Invalid Pairing Code",
        status: 422,
        detail: `Pairing code "${input.pairingCode}" does not exist for this tenant.`,
        code: "INVALID_PAIRING_CODE",
        remedy: "Request a new 15-minute pairing code from an AUCTUM Desk administrator.",
      },
    };
  }
  if (pair.usedAt) {
    return {
      ok: false,
      problem: {
        type: "https://auctum.coffee/problems/pairing-code-used",
        title: "Pairing Code Already Redeemed",
        status: 422,
        detail: `Pairing code "${input.pairingCode}" was already redeemed at ${pair.usedAt}.`,
        code: "PAIRING_CODE_USED",
        remedy: "Issue a fresh single-use pairing code from the admin panel.",
      },
    };
  }
  if (Date.parse(pair.expiresAt) < Date.now()) {
    return {
      ok: false,
      problem: {
        type: "https://auctum.coffee/problems/pairing-code-expired",
        title: "Pairing Code Expired",
        status: 422,
        detail: `Pairing code "${input.pairingCode}" expired after its 15-minute window.`,
        code: "PAIRING_CODE_EXPIRED",
        remedy: "Generate a new pairing code and re-scan immediately.",
      },
    };
  }

  pair.usedAt = new Date().toISOString();
  tenant.devices.set(input.deviceId, {
    id: input.deviceId,
    tenantId: tenant.tenantId,
    label: input.label,
    publicKeyEd25519: input.publicKeyEd25519,
    publicKeyMlDsa: input.publicKeyMlDsa ?? null,
    pairedAt: pair.usedAt,
    revokedAt: null,
  });
  appendAuditRow(tenant, {
    action: "device.paired",
    actorUid: input.deviceId,
    targetId: input.deviceId,
    payload: { label: input.label },
  });
  return { ok: true, deviceId: input.deviceId };
}

export interface IngestResult {
  statusCode: 200 | 201 | 422;
  idempotentReplay: boolean;
  merkleRoot: string;
  outboxEvents: VaultOutboxEvent[];
  overlapsDetected: Array<{ plotId: string; overlappingPlotIds: string[] }>;
  problem?: ProblemDetails;
}

/**
 * Verifies sealed packet hashes, device signature, and Network Register plot overlaps.
 * Idempotent on Idempotency-Key === merkleRoot so retries on 2G never duplicate records.
 */
export function ingestSealedPacket(
  rawBody: unknown,
  idempotencyKeyHeader?: string
): IngestResult {
  const parsed = PacketUploadRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return {
      statusCode: 422,
      idempotentReplay: false,
      merkleRoot: typeof (rawBody as Record<string, unknown>)?.merkleRoot === "string"
        ? String((rawBody as Record<string, unknown>).merkleRoot)
        : "0".repeat(64),
      outboxEvents: [],
      overlapsDetected: [],
      problem: {
        type: "https://auctum.coffee/problems/invalid-packet-schema",
        title: "Invalid Packet Contract",
        status: 422,
        detail: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
        code: "INVALID_PACKET_SCHEMA",
        remedy: "Ensure the field app exports a v1.0.0 sealed packet with valid Merkle root and device signature.",
      },
    };
  }

  const packet = parsed.data as unknown as SealedPacket;
  const tenant = getTenantVault(packet.tenantId);

  if (idempotencyKeyHeader && idempotencyKeyHeader !== packet.merkleRoot) {
    return {
      statusCode: 422,
      idempotentReplay: false,
      merkleRoot: packet.merkleRoot,
      outboxEvents: [],
      overlapsDetected: [],
      problem: {
        type: "https://auctum.coffee/problems/idempotency-key-mismatch",
        title: "Idempotency-Key Mismatch",
        status: 422,
        detail: "HTTP Idempotency-Key header must match the packet merkleRoot.",
        code: "IDEMPOTENCY_KEY_MISMATCH",
        remedy: "Set Idempotency-Key header equal to packet.merkleRoot when retrying upload.",
      },
    };
  }

  // Idempotency return if packet already recorded
  const existing = tenant.packets.get(packet.merkleRoot);
  if (existing) {
    if (existing.status === "accepted") {
      return {
        statusCode: 200,
        idempotentReplay: true,
        merkleRoot: packet.merkleRoot,
        outboxEvents: [],
        overlapsDetected: [],
      };
    }
    return {
      statusCode: 422,
      idempotentReplay: true,
      merkleRoot: packet.merkleRoot,
      outboxEvents: [],
      overlapsDetected: [],
      problem: {
        type: "https://auctum.coffee/problems/packet-rejected",
        title: "Packet Previously Rejected",
        status: 422,
        detail: existing.rejectReason || "Packet failed verification.",
        code: existing.rejectCode || "PACKET_REJECTED",
        remedy: existing.rejectRemedy || "Re-seal packet with valid device signature.",
      },
    };
  }

  // Device registration & revocation check
  const device = tenant.devices.get(packet.deviceId);
  if (!device) {
    const reason = `Device ${packet.deviceId} is not paired to tenant ${tenant.tenantId}.`;
    const remedy = "Pair this handset with an active admin pairing code before uploading packets.";
    tenant.packets.set(packet.merkleRoot, {
      packet,
      status: "rejected",
      rejectCode: "UNPAIRED_DEVICE",
      rejectReason: reason,
      rejectRemedy: remedy,
      receivedAt: new Date().toISOString(),
    });
    return {
      statusCode: 422,
      idempotentReplay: false,
      merkleRoot: packet.merkleRoot,
      outboxEvents: [],
      overlapsDetected: [],
      problem: {
        type: "https://auctum.coffee/problems/unpaired-device",
        title: "Unpaired Field Device",
        status: 422,
        detail: reason,
        code: "UNPAIRED_DEVICE",
        remedy,
      },
    };
  }
  if (device.revokedAt) {
    const reason = `Device ${packet.deviceId} key was revoked at ${device.revokedAt}.`;
    const remedy = "Re-pair device under an administrator pairing code to obtain a new Keystore key.";
    tenant.packets.set(packet.merkleRoot, {
      packet,
      status: "rejected",
      rejectCode: "REVOKED_DEVICE",
      rejectReason: reason,
      rejectRemedy: remedy,
      receivedAt: new Date().toISOString(),
    });
    return {
      statusCode: 422,
      idempotentReplay: false,
      merkleRoot: packet.merkleRoot,
      outboxEvents: [],
      overlapsDetected: [],
      problem: {
        type: "https://auctum.coffee/problems/revoked-device",
        title: "Revoked Device Key",
        status: 422,
        detail: reason,
        code: "REVOKED_DEVICE",
        remedy,
      },
    };
  }

  // Cryptographic verification using shared @auctum/chain code
  const verify = verifySealedPacket(packet, device.publicKeyEd25519);
  if (!verify.valid) {
    tenant.packets.set(packet.merkleRoot, {
      packet,
      status: "rejected",
      rejectCode: verify.code,
      rejectReason: verify.reason,
      rejectRemedy: verify.remedy,
      receivedAt: new Date().toISOString(),
    });
    return {
      statusCode: 422,
      idempotentReplay: false,
      merkleRoot: packet.merkleRoot,
      outboxEvents: [],
      overlapsDetected: [],
      problem: {
        type: "https://auctum.coffee/problems/packet-verification-failed",
        title: "Sealed Packet Verification Failed",
        status: 422,
        detail: verify.reason,
        code: verify.code,
        remedy: verify.remedy,
      },
    };
  }

  const now = new Date().toISOString();
  tenant.packets.set(packet.merkleRoot, {
    packet,
    status: "accepted",
    receivedAt: now,
  });

  const outboxEvents: VaultOutboxEvent[] = [];
  const overlapsDetected: Array<{ plotId: string; overlappingPlotIds: string[] }> = [];

  // Process records into tenant vault + transactional outbox events
  for (const rec of packet.records) {
    const payload = (rec.payload ?? {}) as Record<string, unknown>;
    if (packet.kind === "plot.sealed") {
      const plotId = String(payload.plotId || rec.id);
      const farmerCode = String(payload.farmerCode || "FC-UNASSIGNED");
      const countryCode = String(payload.countryCode || "VN").slice(0, 2).toUpperCase();
      const geometryType = payload.geometryType === "Point" ? "Point" : "Polygon";
      const coordinates = payload.coordinates as Wgs84Coord | Wgs84Coord[];
      const geomCheck = validateEudrPlotGeometry({
        plotId,
        farmerCode,
        countryCode,
        geometryType,
        coordinates,
        areaHa: payload.areaHa !== undefined ? Number(payload.areaHa) : undefined,
        packetRoot: packet.merkleRoot,
      });

      const registeredList = Array.from(tenant.plots.values()).map((p) => ({
        plotId: p.id,
        bbox: p.bbox,
      }));
      const overlaps = findPlotOverlaps(geomCheck.bbox, registeredList, plotId);
      if (overlaps.length > 0) {
        overlapsDetected.push({ plotId, overlappingPlotIds: overlaps });
        // Update neighbor plot overlap references too so both phones see the conflict
        for (const otherId of overlaps) {
          const other = tenant.plots.get(otherId);
          if (other && !other.overlappingPlotIds.includes(plotId)) {
            other.overlappingPlotIds = [...other.overlappingPlotIds, plotId];
          }
        }
      }

      const geometrySha256 = sha256Hex(geomCheck.normalizedCoordinates);
      tenant.plots.set(plotId, {
        id: plotId,
        tenantId: tenant.tenantId,
        farmerCode,
        countryCode,
        areaHa: geomCheck.areaHa.toFixed(4),
        geometryType: geomCheck.geometryRequired,
        coordinates: geomCheck.normalizedCoordinates,
        bbox: geomCheck.bbox,
        geometrySha256,
        packetRoot: packet.merkleRoot,
        overlappingPlotIds: overlaps,
        practice: Boolean(payload.practice),
      });

      const plotEvt: VaultOutboxEvent = {
        eventId: crypto.randomUUID(),
        tenantId: tenant.tenantId,
        topic: "plot.sealed.v1",
        payload: {
          plotId,
          farmerCode,
          areaHa: geomCheck.areaHa.toFixed(4),
          geometrySha256,
          root: packet.merkleRoot,
          overlappingPlotIds: overlaps,
        },
        createdAt: now,
        publishedAt: null,
      };
      tenant.outbox.push(plotEvt);
      outboxEvents.push(plotEvt);

      if (overlaps.length > 0) {
        const regEvt: VaultOutboxEvent = {
          eventId: crypto.randomUUID(),
          tenantId: tenant.tenantId,
          topic: "register.updated.v1",
          payload: {
            plotId,
            overlappingPlotIds: overlaps,
            action: "OVERLAP_FLAGGED",
          },
          createdAt: now,
          publishedAt: null,
        };
        tenant.outbox.push(regEvt);
        outboxEvents.push(regEvt);
      }
    } else if (packet.kind === "intake.graded") {
      const lotId = String(payload.lotId || rec.id);
      const netG = Math.max(1, Math.trunc(Number(payload.netG || 1000000)));
      const cupScore = Number(payload.cupScore ?? 82.0);
      const existingLot = tenant.lots.get(lotId);
      tenant.lots.set(lotId, {
        id: lotId,
        tenantId: tenant.tenantId,
        lotCode: lotId,
        province: String(payload.province || existingLot?.province || "Đắk Lắk, Central Highlands"),
        altitudeBand: String(payload.altitudeBand || existingLot?.altitudeBand || "800-1,000 m"),
        cultivar: String(payload.cultivar || existingLot?.cultivar || "Fine Robusta"),
        netG,
        cherryG: Math.trunc(Number(payload.cherryG ?? netG * 5)),
        grade: String(payload.grade || `CQI ${cupScore.toFixed(2)}`),
        cupScore,
        moisturePct: Number(payload.moisturePct ?? existingLot?.moisturePct ?? 11.4),
        paidUsdPerLb: String(payload.paidUsdPerLb || existingLot?.paidUsdPerLb || "3.2000"),
        marketBenchUsdPerLb: String(payload.marketBenchUsdPerLb || existingLot?.marketBenchUsdPerLb || "1.4800"),
        salePriceUsdPerLb: String(payload.salePriceUsdPerLb || existingLot?.salePriceUsdPerLb || "4.4000"),
        farmerDirectUpsidePct: String(payload.farmerDirectUpsidePct || existingLot?.farmerDirectUpsidePct || "85.0000"),
        daysSinceDelivery: Number(payload.daysSinceDelivery ?? existingLot?.daysSinceDelivery ?? 3),
        auditOutcome: existingLot?.auditOutcome ?? "pass",
        documentWeightVariancePct: existingLot?.documentWeightVariancePct ?? 0.1,
        sealMismatch: existingLot?.sealMismatch ?? false,
        openCanopyAlerts: existingLot?.openCanopyAlerts ?? 0,
        plotIds: Array.isArray(payload.plotIds) ? payload.plotIds.map(String) : existingLot?.plotIds ?? ["VN-DL-PLOT-088"],
        intakeRoot: packet.merkleRoot,
        euTraceable: Boolean(payload.euTraceable ?? true),
        collectorCode: String(payload.collectorCode || existingLot?.collectorCode || "COL-01"),
        updatedAt: now,
      });

      const evt: VaultOutboxEvent = {
        eventId: crypto.randomUUID(),
        tenantId: tenant.tenantId,
        topic: "intake.graded.v1",
        payload: {
          lotId,
          netG,
          grade: String(payload.grade || `CQI ${cupScore.toFixed(2)}`),
          defects: payload.defects ?? { cat1: 0, cat2: 2 },
          plotIds: Array.isArray(payload.plotIds) ? payload.plotIds.map(String) : ["VN-DL-PLOT-088"],
          root: packet.merkleRoot,
        },
        createdAt: now,
        publishedAt: null,
      };
      tenant.outbox.push(evt);
      outboxEvents.push(evt);
    } else if (packet.kind === "payment.attested") {
      const lotId = String(payload.lotId || "VN-DL-2701");
      const lot = tenant.lots.get(lotId);
      if (lot) {
        lot.paidUsdPerLb = String(payload.paidUsd || lot.paidUsdPerLb);
        lot.farmerDirectUpsidePct = String(payload.sharePct || lot.farmerDirectUpsidePct);
        lot.updatedAt = now;
      }
      const evt: VaultOutboxEvent = {
        eventId: crypto.randomUUID(),
        tenantId: tenant.tenantId,
        topic: "payment.attested.v1",
        payload: {
          lotId,
          farmerCode: String(payload.farmerCode || "FC-DL-088"),
          paidUsd: String(payload.paidUsd || "3.2000"),
          floorUsd: String(payload.floorUsd || "3.0000"),
          sharePct: String(payload.sharePct || "85.0000"),
          root: packet.merkleRoot,
        },
        createdAt: now,
        publishedAt: null,
      };
      tenant.outbox.push(evt);
      outboxEvents.push(evt);
    } else if (packet.kind === "audit.sealed") {
      const lotId = String(payload.lotId || "VN-DL-2701");
      const outcome = (payload.outcome === "fail" || payload.outcome === "conditional" ? payload.outcome : "pass") as
        | "pass"
        | "conditional"
        | "fail";
      const lot = tenant.lots.get(lotId);
      if (lot) {
        lot.auditOutcome = outcome;
        lot.updatedAt = now;
      }
      const evt: VaultOutboxEvent = {
        eventId: crypto.randomUUID(),
        tenantId: tenant.tenantId,
        topic: "audit.sealed.v1",
        payload: {
          visitId: String(payload.visitId || rec.id),
          lotId,
          outcome,
          findings: Array.isArray(payload.findings) ? payload.findings.map(String) : [],
          root: packet.merkleRoot,
        },
        createdAt: now,
        publishedAt: null,
      };
      tenant.outbox.push(evt);
      outboxEvents.push(evt);
    } else if (packet.kind === "container.sealed") {
      const containerId = String(payload.containerId || rec.id);
      const iso6346 = String(payload.iso6346 || "MAEU0000001");
      const scaleG = Math.max(1, Math.trunc(Number(payload.scaleG || 18000000)));
      const lotIds = Array.isArray(payload.lotIds) ? payload.lotIds.map(String) : ["VN-DL-2701"];
      tenant.containers.set(containerId, {
        id: containerId,
        tenantId: tenant.tenantId,
        iso6346,
        sealCode: String(payload.sealCode || "SEAL-VN-NEW"),
        scaleG,
        lotIds,
        sealRoot: packet.merkleRoot,
        sealedAt: now,
      });
      const evt: VaultOutboxEvent = {
        eventId: crypto.randomUUID(),
        tenantId: tenant.tenantId,
        topic: "container.sealed.v1",
        payload: {
          containerId,
          iso6346,
          scaleG,
          lotIds,
          root: packet.merkleRoot,
        },
        createdAt: now,
        publishedAt: null,
      };
      tenant.outbox.push(evt);
      outboxEvents.push(evt);
    }
  }

  return {
    statusCode: 201,
    idempotentReplay: false,
    merkleRoot: packet.merkleRoot,
    outboxEvents,
    overlapsDetected,
  };
}
