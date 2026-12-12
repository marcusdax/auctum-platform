/**
 * AUCTUM Field Instrument Pairing & Bidirectional Return-Path Client SDK.
 *
 * Shared by `apps/field` (auctum-field-instrument Capacitor Android / PWA) and
 * `CollectorDesk.tsx` so field handsets parse QR/Crockford Base32 codes,
 * complete the Ed25519 + ML-DSA-87 pairing handshake, and poll 2G-efficient
 * heartbeats carrying `device_inbox` directives (`register.updated.v1`,
 * `lot.decided.v1`, `model.manifest.v1`, `booking.manifest.v1`, `device.revoked.v1`).
 */

export interface ParsedPairingInvitation {
  ok: true;
  code: string;
  tenantId: string | null;
  actorRole: string | null;
  allowedModes: string[];
  regionShard: string | null;
  expiresAt: string | null;
  expired: boolean;
}

export interface PairingParseFailure {
  ok: false;
  code: string;
  reason: string;
  remedy: string;
}

const CROCKFORD_CODE_RE = /^AUCT-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;

/**
 * Parses either an `auctum://pair?v=1...` QR URI or a manually entered
 * Crockford Base32 short code (`AUCT-XXXX-XXXX`).
 */
export function parsePairingQrUri(rawInput: string): ParsedPairingInvitation | PairingParseFailure {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      ok: false,
      code: "EMPTY_PAIRING_INPUT",
      reason: "Pairing QR URI or short code is empty.",
      remedy: "Scan the 15-minute pairing QR code or type the 14-character AUCT-XXXX-XXXX code.",
    };
  }

  const upper = trimmed.toUpperCase();
  if (CROCKFORD_CODE_RE.test(upper)) {
    return {
      ok: true,
      code: upper,
      tenantId: null,
      actorRole: null,
      allowedModes: [],
      regionShard: null,
      expiresAt: null,
      expired: false,
    };
  }

  if (!trimmed.toLowerCase().startsWith("auctum://pair")) {
    return {
      ok: false,
      code: "UNRECOGNIZED_PAIRING_FORMAT",
      reason: `Input "${trimmed.slice(0, 32)}" is neither an auctum://pair URI nor a Crockford Base32 code.`,
      remedy: "Use the official QR code or short code minted from an AUCTUM Desk Field Pairing Drawer.",
    };
  }

  try {
    const normalizedUrl = new URL(trimmed.replace(/^auctum:\/\//i, "https://auctum.local/"));
    const code = (normalizedUrl.searchParams.get("c") || "").trim().toUpperCase();
    if (!code) {
      return {
        ok: false,
        code: "MISSING_CODE_PARAM",
        reason: "Pairing QR URI is missing its single-use code parameter (c).",
        remedy: "Mint a fresh pairing QR code from the Desk.",
      };
    }
    const expiresAt = normalizedUrl.searchParams.get("exp");
    const expired = Boolean(expiresAt && Number.isFinite(Date.parse(expiresAt)) && Date.parse(expiresAt) < Date.now());
    const modesRaw = normalizedUrl.searchParams.get("m") || "";
    return {
      ok: true,
      code,
      tenantId: normalizedUrl.searchParams.get("t"),
      actorRole: normalizedUrl.searchParams.get("r"),
      allowedModes: modesRaw ? modesRaw.split(",").filter(Boolean) : [],
      regionShard: normalizedUrl.searchParams.get("s"),
      expiresAt,
      expired,
    };
  } catch {
    return {
      ok: false,
      code: "MALFORMED_PAIRING_URI",
      reason: "Could not parse the scanned auctum://pair URI.",
      remedy: "Re-scan the QR code or enter the printed AUCT-XXXX-XXXX fallback code.",
    };
  }
}

export interface PairHandsetParams {
  apiBaseUrl: string;
  tenantId?: string;
  uriOrCode: string;
  deviceId: string;
  label: string;
  publicKeyEd25519: string;
  publicKeyMlDsa?: string | null;
  keyAttestationLevel?: "strongbox" | "tee" | "keystore" | "webcrypto" | "software";
  fetchImpl?: typeof fetch;
}

export interface HandsetDeviceCertificate {
  deviceId: string;
  tenantId: string;
  actorRole: string;
  allowedModes: string[];
  regionShard: string;
  issuedAt: string;
  certSha256: string;
}

export async function pairFieldHandsetWithDesk(params: PairHandsetParams): Promise<
  | { ok: true; deviceId: string; tenantId: string; deviceCert: HandsetDeviceCertificate }
  | { ok: false; status: number; code: string; reason: string; remedy: string }
> {
  const parsed = parsePairingQrUri(params.uriOrCode);
  if (!parsed.ok) {
    return { ok: false, status: 400, code: parsed.code, reason: parsed.reason, remedy: parsed.remedy };
  }
  if (parsed.expired) {
    return {
      ok: false,
      status: 422,
      code: "PAIRING_CODE_EXPIRED",
      reason: `Pairing code ${parsed.code} expired at ${parsed.expiresAt}.`,
      remedy: "Ask your desk coordinator to mint a fresh 15-minute pairing code.",
    };
  }

  const f = params.fetchImpl ?? fetch;
  const tenantId = params.tenantId ?? parsed.tenantId ?? undefined;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (tenantId) headers["x-tenant-id"] = tenantId;

  const res = await f(`${params.apiBaseUrl.replace(/\/$/, "")}/devices/pair`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      pairingCode: parsed.code,
      deviceId: params.deviceId,
      label: params.label,
      publicKeyEd25519: params.publicKeyEd25519,
      publicKeyMlDsa: params.publicKeyMlDsa ?? null,
      keyAttestationLevel: params.keyAttestationLevel ?? "keystore",
    }),
  });
  const json = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      code: String(json.code || "PAIR_FAILED"),
      reason: String(json.detail || json.title || "Device pairing failed."),
      remedy: String(json.remedy || "Verify the pairing code and try again."),
    };
  }
  return {
    ok: true,
    deviceId: String(json.deviceId),
    tenantId: String(json.tenantId),
    deviceCert: json.deviceCert as HandsetDeviceCertificate,
  };
}

export interface HandsetHeartbeatResult {
  ok: true;
  revoked: boolean;
  serverTime: string;
  pendingInbox: Array<{
    id: string;
    topic: string;
    payload: Record<string, unknown>;
    payloadSha256: string;
    issuedBy: string;
    createdAt: string;
  }>;
}

export async function sendHandsetHeartbeat(params: {
  apiBaseUrl: string;
  tenantId?: string;
  deviceId: string;
  latencyMs?: number;
  outboxPendingCount?: number;
  modelManifestSha256?: string | null;
  fetchImpl?: typeof fetch;
}): Promise<HandsetHeartbeatResult | { ok: false; status: number; code: string; reason: string; remedy: string }> {
  const f = params.fetchImpl ?? fetch;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (params.tenantId) headers["x-tenant-id"] = params.tenantId;

  const res = await f(
    `${params.apiBaseUrl.replace(/\/$/, "")}/devices/${encodeURIComponent(params.deviceId)}/heartbeat`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        latencyMs: params.latencyMs,
        outboxPendingCount: params.outboxPendingCount,
        modelManifestSha256: params.modelManifestSha256,
      }),
    }
  );
  const json = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      code: String(json.code || "HEARTBEAT_FAILED"),
      reason: String(json.detail || "Heartbeat rejected."),
      remedy: String(json.remedy || "Re-pair device with an active pairing code."),
    };
  }
  return {
    ok: true,
    revoked: Boolean(json.revoked),
    serverTime: String(json.serverTime || new Date().toISOString()),
    pendingInbox: Array.isArray(json.pendingInbox)
      ? (json.pendingInbox as HandsetHeartbeatResult["pendingInbox"])
      : [],
  };
}
