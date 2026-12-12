import crypto from "node:crypto";
import { verifySealedPacket, sha256Hex, type SealedPacket } from "../../../packages/chain/src/index.ts";
import {
  assertPersonaCanPairRole,
  buildPairingQrUri,
  FIELD_ROLE_DEFAULT_MODES,
  findPlotOverlaps,
  generateCrockfordPairingCode,
  validateEudrPlotGeometry,
  type DeskPairingPersona,
  type DeviceInboxTopic,
  type FieldActorRole,
  type FieldInstrumentMode,
  type KeyAttestationLevel,
  type Wgs84Coord,
} from "../../../packages/domain/src/index.ts";
import {
  PacketUploadRequestSchema,
  type ProblemDetails,
} from "../../../packages/contracts/src/index.ts";
import {
  appendAuditRow,
  getTenantVault,
  type DeviceInboxMessage,
  type PairingCodeRecord,
  type TenantDeviceRecord,
  type VaultOutboxEvent,
} from "./store.ts";

export function issuePairingCode(input: {
  tenantId: string;
  createdBy: string;
  ttlMinutes?: number;
  issuedByPersona?: DeskPairingPersona;
  actorRole?: FieldActorRole;
  allowedModes?: FieldInstrumentMode[];
  regionShard?: string;
  deviceLabel?: string;
}): PairingCodeRecord & { problem?: ProblemDetails } {
  const tenant = getTenantVault(input.tenantId);
  const persona: DeskPairingPersona = input.issuedByPersona ?? "steward_admin";
  const actorRole: FieldActorRole = input.actorRole ?? "collector";
  const check = assertPersonaCanPairRole(persona, actorRole);
  if (!check.ok) {
    return {
      code: "",
      tenantId: tenant.tenantId,
      createdBy: input.createdBy,
      issuedByPersona: persona,
      actorRole,
      expiresAt: new Date().toISOString(),
      usedAt: null,
      problem: {
        type: "https://auctum.coffee/problems/pairing-scope-forbidden",
        title: "Field Pairing Role Not Permitted For Persona",
        status: 403,
        detail: check.reason,
        code: "PAIRING_SCOPE_FORBIDDEN",
        remedy: check.remedy,
      },
    };
  }

  const ttlMs = Math.max(1, Math.min(60, input.ttlMinutes ?? 15)) * 60 * 1000;
  const shortCode = generateCrockfordPairingCode();
  const code = shortCode;
  const allowedModes =
    input.allowedModes && input.allowedModes.length > 0
      ? input.allowedModes
      : FIELD_ROLE_DEFAULT_MODES[actorRole];
  const regionShard = input.regionShard || "vn-central-highlands";
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();
  const qrUri = buildPairingQrUri({
    tenantId: tenant.tenantId,
    code,
    actorRole,
    allowedModes,
    regionShard,
    expiresAt,
  });

  const record: PairingCodeRecord = {
    code,
    shortCode,
    qrUri,
    tenantId: tenant.tenantId,
    createdBy: input.createdBy,
    issuedByPersona: persona,
    actorRole,
    allowedModes,
    regionShard,
    deviceLabel: input.deviceLabel || `${actorRole.toUpperCase()}-HANDSET`,
    expiresAt,
    usedAt: null,
    consumedByDeviceId: null,
  };
  tenant.pairingCodes.set(code, record);
  appendAuditRow(tenant, {
    action: "pairing_code.issued",
    actorUid: input.createdBy,
    targetId: code,
    payload: { persona, actorRole, allowedModes, regionShard, expiresAt },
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
  keyAttestationLevel?: KeyAttestationLevel;
}):
  | {
      ok: true;
      deviceId: string;
      device: TenantDeviceRecord;
      deviceCert: {
        deviceId: string;
        tenantId: string;
        actorRole: FieldActorRole;
        allowedModes: FieldInstrumentMode[];
        regionShard: string;
        issuedAt: string;
        certSha256: string;
      };
    }
  | { ok: false; problem: ProblemDetails } {
  const tenant = getTenantVault(input.tenantId);
  const normalizedCode = input.pairingCode.trim().toUpperCase();
  const pair = tenant.pairingCodes.get(normalizedCode) ?? tenant.pairingCodes.get(input.pairingCode);
  if (!pair) {
    return {
      ok: false,
      problem: {
        type: "https://auctum.coffee/problems/invalid-pairing-code",
        title: "Invalid Pairing Code",
        status: 422,
        detail: `Pairing code "${input.pairingCode}" does not exist for this tenant.`,
        code: "INVALID_PAIRING_CODE",
        remedy: "Request a new 15-minute pairing code from an authorized AUCTUM Desk lead.",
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
        remedy: "Issue a fresh single-use pairing code from the Field Pairing Drawer.",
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

  const actorRole: FieldActorRole = pair.actorRole ?? "collector";
  const allowedModes: FieldInstrumentMode[] =
    pair.allowedModes && pair.allowedModes.length > 0
      ? pair.allowedModes
      : FIELD_ROLE_DEFAULT_MODES[actorRole];
  const regionShard = pair.regionShard ?? "vn-central-highlands";

  pair.usedAt = new Date().toISOString();
  pair.consumedByDeviceId = input.deviceId;

  const device: TenantDeviceRecord = {
    id: input.deviceId,
    tenantId: tenant.tenantId,
    label: input.label || pair.deviceLabel || "AUCTUM Field Handset",
    publicKeyEd25519: input.publicKeyEd25519,
    publicKeyMlDsa: input.publicKeyMlDsa ?? null,
    pairedAt: pair.usedAt,
    revokedAt: null,
    actorRole,
    allowedModes,
    regionShard,
    keyAttestationLevel: input.keyAttestationLevel ?? (input.publicKeyMlDsa ? "strongbox" : "keystore"),
    lastHeartbeatAt: pair.usedAt,
    lastSyncLatencyMs: 92,
    outboxPendingCount: 0,
    modelManifestSha256: null,
  };
  tenant.devices.set(input.deviceId, device);

  const certBody = {
    deviceId: device.id,
    tenantId: tenant.tenantId,
    actorRole,
    allowedModes,
    regionShard,
    issuedAt: pair.usedAt,
  };
  const deviceCert = { ...certBody, certSha256: sha256Hex(certBody) };

  appendAuditRow(tenant, {
    action: "device.paired",
    actorUid: input.deviceId,
    targetId: input.deviceId,
    payload: {
      label: device.label,
      actorRole,
      allowedModes,
      regionShard,
      attestation: device.keyAttestationLevel,
    },
  });
  return { ok: true, deviceId: input.deviceId, device, deviceCert };
}

export function listPairedDevices(tenantId: string, roleFilter?: FieldActorRole): TenantDeviceRecord[] {
  const tenant = getTenantVault(tenantId);
  const all = Array.from(tenant.devices.values());
  if (!roleFilter) return all;
  return all.filter((d) => (d.actorRole ?? "collector") === roleFilter);
}

export function pushDeviceInboxCommand(input: {
  tenantId: string;
  deviceId: string;
  topic: DeviceInboxTopic;
  payload: Record<string, unknown>;
  issuedBy: string;
}): { ok: true; message: DeviceInboxMessage } | { ok: false; problem: ProblemDetails } {
  const tenant = getTenantVault(input.tenantId);
  const device = tenant.devices.get(input.deviceId);
  if (!device) {
    return {
      ok: false,
      problem: {
        type: "https://auctum.coffee/problems/device-not-found",
        title: "Field Device Not Found",
        status: 404,
        detail: `Device "${input.deviceId}" is not registered under tenant ${tenant.tenantId}.`,
        code: "DEVICE_NOT_FOUND",
        remedy: "Verify the device ID in the Paired Field Fleet table before pushing a return-path command.",
      },
    };
  }
  const message: DeviceInboxMessage = {
    id: crypto.randomUUID(),
    tenantId: tenant.tenantId,
    deviceId: device.id,
    topic: input.topic,
    payload: input.payload,
    payloadSha256: sha256Hex(input.payload),
    issuedBy: input.issuedBy,
    createdAt: new Date().toISOString(),
    ackedAt: null,
  };
  tenant.deviceInbox.push(message);
  appendAuditRow(tenant, {
    action: "device.inbox_pushed",
    actorUid: input.issuedBy,
    targetId: device.id,
    payload: { topic: input.topic, messageId: message.id, payloadSha256: message.payloadSha256 },
  });
  return { ok: true, message };
}

export function recordDeviceHeartbeat(input: {
  tenantId: string;
  deviceId: string;
  latencyMs?: number;
  outboxPendingCount?: number;
  modelManifestSha256?: string | null;
}):
  | {
      ok: true;
      device: TenantDeviceRecord;
      revoked: boolean;
      pendingInbox: DeviceInboxMessage[];
      serverTime: string;
    }
  | { ok: false; problem: ProblemDetails } {
  const tenant = getTenantVault(input.tenantId);
  const device = tenant.devices.get(input.deviceId);
  if (!device) {
    return {
      ok: false,
      problem: {
        type: "https://auctum.coffee/problems/unpaired-device",
        title: "Unpaired Field Device",
        status: 404,
        detail: `Device "${input.deviceId}" is not paired to tenant ${tenant.tenantId}.`,
        code: "UNPAIRED_DEVICE",
        remedy: "Scan a fresh pairing QR code from an authorized Desk persona before syncing.",
      },
    };
  }
  const now = new Date().toISOString();
  device.lastHeartbeatAt = now;
  if (typeof input.latencyMs === "number") device.lastSyncLatencyMs = input.latencyMs;
  if (typeof input.outboxPendingCount === "number") device.outboxPendingCount = input.outboxPendingCount;
  if (input.modelManifestSha256 !== undefined) device.modelManifestSha256 = input.modelManifestSha256;

  const pendingInbox = tenant.deviceInbox.filter((m) => m.deviceId === device.id && !m.ackedAt);
  for (const msg of pendingInbox) {
    msg.ackedAt = now;
  }
  return {
    ok: true,
    device,
    revoked: Boolean(device.revokedAt),
    pendingInbox,
    serverTime: now,
  };
}

export function revokePairedDevice(input: {
  tenantId: string;
  deviceId: string;
  actorUid: string;
  reasonCode: "lost_device" | "role_ended" | "compromised";
  note?: string;
}): { ok: true; device: TenantDeviceRecord; inboxMessage: DeviceInboxMessage } | { ok: false; problem: ProblemDetails } {
  const tenant = getTenantVault(input.tenantId);
  const device = tenant.devices.get(input.deviceId);
  if (!device) {
    return {
      ok: false,
      problem: {
        type: "https://auctum.coffee/problems/device-not-found",
        title: "Field Device Not Found",
        status: 404,
        detail: `Device "${input.deviceId}" does not exist for tenant ${tenant.tenantId}.`,
        code: "DEVICE_NOT_FOUND",
        remedy: "Refresh the Paired Field Fleet list and verify the device ID.",
      },
    };
  }
  const now = new Date().toISOString();
  device.revokedAt = now;
  const pushed = pushDeviceInboxCommand({
    tenantId: tenant.tenantId,
    deviceId: device.id,
    topic: "device.revoked.v1",
    payload: { reasonCode: input.reasonCode, note: input.note ?? "", revokedAt: now },
    issuedBy: input.actorUid,
  });
  appendAuditRow(tenant, {
    action: "device.revoked",
    actorUid: input.actorUid,
    targetId: device.id,
    payload: { reasonCode: input.reasonCode, note: input.note ?? "", revokedAt: now },
  });
  return {
    ok: true,
    device,
    inboxMessage: pushed.ok ? pushed.message : ({} as DeviceInboxMessage),
  };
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
