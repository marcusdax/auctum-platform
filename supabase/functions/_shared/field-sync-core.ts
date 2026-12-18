// Pure logic for the field-sync Edge Function (pairing, heartbeats, packets).
// No imports: runs in Deno (the function) and Node (scripts/fieldSync.test.ts).
// The field app (marcusdax/auctum-field-instrument, src/auctum/platformSync.ts) uses the same
// canonical JSON and hashing, so a payload hashed on the phone hashes the same here.

export interface Blocked {
  code: string;
  reason: string;
  remedy: string;
}

export const PACKET_KINDS = ["plot_walk", "harvest_log", "intake_qc", "audio_memo", "tool_action"] as const;
export type PacketKind = (typeof PACKET_KINDS)[number];

/** Which device mode a packet kind needs. null = any paired device may send it. */
export const KIND_REQUIRES_MODE: Record<PacketKind, string | null> = {
  plot_walk: "PLOT_WALK",
  harvest_log: "HARVEST",
  intake_qc: "INTAKE_QC",
  audio_memo: null,
  tool_action: null,
};

export const MAX_PACKETS_PER_CALL = 25;
export const MAX_PACKET_BYTES = 256 * 1024;

/** JSON with object keys sorted at every level, no whitespace. Arrays keep their order. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    if (typeof value === "number" && !Number.isFinite(value)) throw new Error("non-finite number");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? "null" : canonicalJson(v))).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
}

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");

export async function sha256Hex(text: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

export function base64UrlEncode(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function base64UrlDecode(text: string): Uint8Array<ArrayBuffer> {
  const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((text.length + 3) % 4));
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** 32 random bytes; the phone keeps the token, the database keeps only its SHA-256. */
export function newDeviceToken(): string {
  return base64UrlEncode(crypto.getRandomValues(new Uint8Array(32)));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PAIR_CODE = /^AUCT-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;
const ATTEST = ["strongbox", "tee", "keystore", "webcrypto", "software"];

export interface PairRequest {
  pairingCode: string;
  deviceId: string;
  label: string;
  publicKeyEd25519: string | null;
  keyAttestationLevel: string;
  appVersion: string | null;
}

/** Accepts a typed code (AUCT-XXXX-XXXX) or a scanned auctum://pair URI. */
export function extractPairingCode(input: string): string | null {
  const t = String(input ?? "").trim();
  const direct = t.toUpperCase();
  if (PAIR_CODE.test(direct)) return direct;
  const m = t.match(/^auctum:\/\/pair\?(.*)$/i);
  if (!m) return null;
  const code = new URLSearchParams(m[1]).get("c")?.trim().toUpperCase() ?? "";
  return PAIR_CODE.test(code) ? code : null;
}

export function parsePairRequest(body: unknown): { ok: true; value: PairRequest } | { ok: false; blocked: Blocked } {
  const b = (body ?? {}) as Record<string, unknown>;
  const code = extractPairingCode(String(b.pairingCode ?? ""));
  if (!code) {
    return { ok: false, blocked: { code: "PAIRING_CODE_FORMAT", reason: "That is not a pairing code.", remedy: "Type the code exactly as shown on the desk, like AUCT-7KQ2-M9XD, or scan its QR code." } };
  }
  const deviceId = String(b.deviceId ?? "");
  if (!UUID.test(deviceId)) {
    return { ok: false, blocked: { code: "DEVICE_ID_INVALID", reason: "The handset sent an invalid device id.", remedy: "Update the AUCTUM Field app and try again." } };
  }
  const pk = b.publicKeyEd25519 == null || b.publicKeyEd25519 === "" ? null : String(b.publicKeyEd25519);
  if (pk !== null && !/^[A-Za-z0-9_-]{43}$/.test(pk)) {
    return { ok: false, blocked: { code: "PUBLIC_KEY_INVALID", reason: "The handset's signing key is not a valid Ed25519 key.", remedy: "Update the AUCTUM Field app and try again." } };
  }
  const attest = ATTEST.includes(String(b.keyAttestationLevel)) ? String(b.keyAttestationLevel) : "software";
  const label = String(b.label ?? "").trim().slice(0, 80);
  const appVersion = b.appVersion == null ? null : String(b.appVersion).slice(0, 40);
  return { ok: true, value: { pairingCode: code, deviceId: deviceId.toLowerCase(), label, publicKeyEd25519: pk, keyAttestationLevel: attest, appVersion } };
}

export interface IncomingPacket {
  idempotencyKey: string;
  kind: PacketKind;
  capturedAt: string;
  payload: unknown;
  payloadSha256: string;
  signatureEd25519: string | null;
  merkleRoot: string | null;
}

export type PacketCheck = { ok: true; packet: IncomingPacket } | { ok: false; idempotencyKey: string | null; blocked: Blocked };

/** Validate one packet: shape, size, mode permission and that the hash matches the payload. */
export async function checkPacket(raw: unknown, allowedModes: string[], now = Date.now()): Promise<PacketCheck> {
  const p = (raw ?? {}) as Record<string, unknown>;
  const key = typeof p.idempotencyKey === "string" ? p.idempotencyKey : null;
  const fail = (code: string, reason: string, remedy: string): PacketCheck => ({ ok: false, idempotencyKey: key, blocked: { code, reason, remedy } });

  if (!key || !/^[A-Za-z0-9_.:-]{4,96}$/.test(key)) return fail("PACKET_KEY_INVALID", "The packet has no valid id.", "Update the AUCTUM Field app; the record stays on the phone.");
  if (!PACKET_KINDS.includes(p.kind as PacketKind)) return fail("PACKET_KIND_UNKNOWN", "The platform does not accept this kind of record yet.", "Keep the record on the phone and update the app.");
  const kind = p.kind as PacketKind;
  const mode = KIND_REQUIRES_MODE[kind];
  if (mode && !allowedModes.includes(mode)) {
    return fail("MODE_NOT_ALLOWED", `This handset was not paired for ${mode.replace("_", " ").toLowerCase()} records.`, "Ask the desk for a pairing code with the right role, or send this record from a handset that has it.");
  }
  const captured = Date.parse(String(p.capturedAt ?? ""));
  if (!Number.isFinite(captured) || captured > now + 10 * 60_000 || captured < Date.UTC(2020, 0, 1)) {
    return fail("CAPTURED_AT_INVALID", "The record's capture time is missing or in the future.", "Check the phone's date and time, then sync again.");
  }
  let canon: string;
  try {
    canon = canonicalJson(p.payload);
  } catch {
    return fail("PAYLOAD_INVALID", "The record could not be read.", "Keep the record on the phone and update the app.");
  }
  if (new TextEncoder().encode(canon).length > MAX_PACKET_BYTES) {
    return fail("PAYLOAD_TOO_LARGE", "The record is larger than 256 KB.", "Send photos separately; keep the record itself small.");
  }
  const claimed = String(p.payloadSha256 ?? "").toLowerCase();
  if ((await sha256Hex(canon)) !== claimed) {
    return fail("PAYLOAD_HASH_MISMATCH", "The record changed between the phone and the platform.", "Sync again on a better connection; the phone keeps the original.");
  }
  const sig = p.signatureEd25519 == null || p.signatureEd25519 === "" ? null : String(p.signatureEd25519);
  if (sig !== null && !/^[A-Za-z0-9_-]{86}$/.test(sig)) return fail("SIGNATURE_INVALID", "The record's signature is malformed.", "Update the AUCTUM Field app.");
  const merkle = p.merkleRoot == null || p.merkleRoot === "" ? null : String(p.merkleRoot).toLowerCase();
  if (merkle !== null && !/^[0-9a-f]{64}$/.test(merkle)) return fail("MERKLE_ROOT_INVALID", "The record's seal is malformed.", "Update the AUCTUM Field app.");

  return {
    ok: true,
    packet: { idempotencyKey: key, kind, capturedAt: new Date(captured).toISOString(), payload: p.payload, payloadSha256: claimed, signatureEd25519: sig, merkleRoot: merkle },
  };
}

/** Verify an Ed25519 signature over the ASCII payload hash. Returns false on any error. */
export async function verifyPacketSignature(publicKeyB64Url: string, payloadSha256: string, signatureB64Url: string): Promise<boolean> {
  try {
    const key = await crypto.subtle.importKey("raw", base64UrlDecode(publicKeyB64Url), { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "Ed25519" }, key, base64UrlDecode(signatureB64Url), new TextEncoder().encode(payloadSha256));
  } catch {
    return false;
  }
}

export function readDeviceToken(req: Request): string | null {
  const t = req.headers.get("x-auctum-device-token") ?? "";
  return /^[A-Za-z0-9_-]{43}$/.test(t) ? t : null;
}
