/**
 * Persona-Scoped Cryptographic Field Instrument Pairing Policy & Protocol.
 *
 * Wires `auctum-field-instrument` (Capacitor Android / PWA) into every relevant
 * user persona's desk with strict least-privilege RBAC, Crockford Base32 short codes,
 * signed `auctum://pair?v=1...` QR URIs, and bidirectional `device_inbox` return-path commands.
 * Uses WebCrypto `globalThis.crypto.getRandomValues` so packages/domain stays browser + Node isomorphic.
 */

export type DeskPairingPersona =
  | "steward_admin"
  | "compliance"
  | "qc"
  | "ops"
  | "finance"
  | "collector"
  | "roaster"
  | "farmer";

export type FieldActorRole = "collector" | "auditor" | "qc" | "logistics" | "finance";

export type FieldInstrumentMode =
  | "PLOT_WALK"
  | "HARVEST"
  | "ORIGIN_AUDIT"
  | "INTAKE_QC"
  | "SPECLAB_NIR"
  | "PAYMENT_ATTEST"
  | "CONTAINER_STUFF";

export type DeviceInboxTopic =
  | "register.updated.v1"
  | "lot.decided.v1"
  | "model.manifest.v1"
  | "booking.manifest.v1"
  | "device.revoked.v1";

export type KeyAttestationLevel = "strongbox" | "tee" | "keystore" | "webcrypto" | "software";

export interface PersonaPairingPolicy {
  persona: DeskPairingPersona;
  label: string;
  description: string;
  allowedFieldRoles: FieldActorRole[];
  canRevokeAny: boolean;
  allowedReturnTopics: DeviceInboxTopic[];
}

export const FIELD_ROLE_DEFAULT_MODES: Record<FieldActorRole, FieldInstrumentMode[]> = {
  collector: ["PLOT_WALK", "HARVEST", "INTAKE_QC"], // buying-station weigh-in and grading
  auditor: ["ORIGIN_AUDIT", "PLOT_WALK"],
  qc: ["INTAKE_QC", "SPECLAB_NIR"],
  logistics: ["CONTAINER_STUFF"],
  finance: ["PAYMENT_ATTEST"],
};

export const PERSONA_PAIRING_POLICIES: Record<DeskPairingPersona, PersonaPairingPolicy> = {
  steward_admin: {
    persona: "steward_admin",
    label: "Importer Desk Admin (Full Fleet)",
    description: "Issues pairing codes for all field roles, manages key rotation, and revokes lost handsets.",
    allowedFieldRoles: ["collector", "auditor", "qc", "logistics", "finance"],
    canRevokeAny: true,
    allowedReturnTopics: [
      "register.updated.v1",
      "lot.decided.v1",
      "model.manifest.v1",
      "booking.manifest.v1",
      "device.revoked.v1",
    ],
  },
  compliance: {
    persona: "compliance",
    label: "EUDR & Compliance Lead",
    description: "Pairs Origin Collectors & Auditors; pushes plot overlap alerts and Hold/Remedy directives.",
    allowedFieldRoles: ["collector", "auditor"],
    canRevokeAny: false,
    allowedReturnTopics: ["register.updated.v1", "lot.decided.v1"],
  },
  qc: {
    persona: "qc",
    label: "Q-Grader / QC Lab Lead",
    description: "Pairs Warehouse/Mill QC Stations; pushes signed RF-DETR ONNX manifests and re-sample holds.",
    allowedFieldRoles: ["qc"],
    canRevokeAny: false,
    allowedReturnTopics: ["model.manifest.v1", "lot.decided.v1"],
  },
  ops: {
    persona: "ops",
    label: "Logistics & Port Ops",
    description: "Pairs Container Stuffing Supervisors; pushes expected ISO 6346 booking manifests.",
    allowedFieldRoles: ["logistics"],
    canRevokeAny: false,
    allowedReturnTopics: ["booking.manifest.v1", "lot.decided.v1"],
  },
  finance: {
    persona: "finance",
    label: "Trade Finance & Settlement",
    description: "Pairs Field Payment Attestors for $3.00/lb floor & 80/20 pass-through reconciliation.",
    allowedFieldRoles: ["finance"],
    canRevokeAny: false,
    allowedReturnTopics: ["lot.decided.v1"],
  },
  collector: {
    persona: "collector",
    label: "Origin Collector & Wet Mill Desk",
    description: "Pairs village collector handsets for Plot Walk, Harvest Log, and Intake QC.",
    allowedFieldRoles: ["collector", "qc"],
    canRevokeAny: false,
    allowedReturnTopics: ["register.updated.v1", "model.manifest.v1"],
  },
  roaster: {
    persona: "roaster",
    label: "Roaster QC & Production Desk",
    description: "Pairs roastery intake QC & SpecLab NIR handsets for arrival sample verification.",
    allowedFieldRoles: ["qc"],
    canRevokeAny: false,
    allowedReturnTopics: ["model.manifest.v1", "lot.decided.v1"],
  },
  farmer: {
    persona: "farmer",
    label: "Farmer & Cooperative Producer Desk",
    description: "Pairs producer-owned handset for consented Plot Walk and Harvest Log capture.",
    allowedFieldRoles: ["collector"],
    canRevokeAny: false,
    allowedReturnTopics: ["register.updated.v1"],
  },
};

// Crockford Base32 alphabet (omits visually ambiguous I, L, O, U)
const CROCKFORD_B32 = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function generateCrockfordPairingCode(): string {
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < 8; i++) {
    out += CROCKFORD_B32[bytes[i] % CROCKFORD_B32.length];
  }
  return `AUCT-${out.slice(0, 4)}-${out.slice(4, 8)}`;
}

export function buildPairingQrUri(params: {
  tenantId: string;
  code: string;
  actorRole: FieldActorRole;
  allowedModes: FieldInstrumentMode[];
  regionShard: string;
  expiresAt: string;
}): string {
  const q = new URLSearchParams({
    v: "1",
    t: params.tenantId,
    c: params.code,
    r: params.actorRole,
    m: params.allowedModes.join(","),
    s: params.regionShard,
    exp: params.expiresAt,
  });
  return `auctum://pair?${q.toString()}`;
}

export function assertPersonaCanPairRole(
  persona: DeskPairingPersona,
  actorRole: FieldActorRole
): { ok: true; policy: PersonaPairingPolicy } | { ok: false; reason: string; remedy: string } {
  const policy = PERSONA_PAIRING_POLICIES[persona];
  if (!policy) {
    return {
      ok: false,
      reason: `Unknown desk persona "${persona}".`,
      remedy: "Use a registered desk persona (steward_admin, compliance, qc, ops, finance, collector, roaster, farmer).",
    };
  }
  if (!policy.allowedFieldRoles.includes(actorRole)) {
    return {
      ok: false,
      reason: `Desk persona "${policy.label}" is not permitted to pair field role "${actorRole}". Allowed: ${policy.allowedFieldRoles.join(", ")}.`,
      remedy: `Switch to an authorized persona or ask an Importer Desk Admin to issue a "${actorRole}" pairing code.`,
    };
  }
  return { ok: true, policy };
}
