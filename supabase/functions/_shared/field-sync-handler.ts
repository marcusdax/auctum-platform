// Request handling for the field-sync Edge Function, with the database passed in so the same code
// runs on Supabase (supabase-js adapter in field-sync/index.ts) and in tests (pg adapter against a
// real Postgres with the migration applied). No imports beyond the pure core.
import {
  type Blocked,
  checkPacket,
  MAX_PACKETS_PER_CALL,
  newDeviceToken,
  parsePairRequest,
  readDeviceToken,
  sha256Hex,
  verifyPacketSignature,
} from "./field-sync-core.ts";

export type FieldDevice = {
  id: string;
  account_id: string;
  actor_role: string;
  allowed_modes: string[];
  public_key_ed25519: string | null;
  revoked_at: string | null;
};

export type PacketRow = {
  account_id: string;
  device_id: string;
  idempotency_key: string;
  kind: string;
  payload: unknown;
  payload_sha256: string;
  signature_ed25519: string | null;
  signature_verified: boolean;
  merkle_root: string | null;
  captured_at: string;
};

export interface FieldDb {
  /** field_pair_device(...) result object. */
  pairDevice(args: {
    code: string;
    deviceId: string;
    label: string;
    tokenSha256: string;
    publicKey: string | null;
    attestation: string;
    appVersion: string | null;
  }): Promise<Record<string, unknown>>;
  deviceForToken(tokenSha256: string): Promise<FieldDevice | null>;
  recordHeartbeat(deviceId: string, fields: { latencyMs: number | null; outboxPendingCount: number; appVersion: string | null }): Promise<void>;
  pendingInbox(deviceId: string): Promise<Array<{ id: string; topic: string; payload: unknown; payload_sha256: string; created_at: string }>>;
  ackInbox(deviceId: string, ids: string[]): Promise<void>;
  /** "inserted", "duplicate" (unique key already taken), or "error". */
  insertPacket(row: PacketRow): Promise<"inserted" | "duplicate" | "error">;
  priorPacketHash(deviceId: string, idempotencyKey: string): Promise<string | null>;
}

export const fieldSyncCors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, x-auctum-device-token, x-client-info, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...fieldSyncCors, "Content-Type": "application/json" } });
const refuse = (status: number, b: Blocked, extra: Record<string, unknown> = {}) => reply({ ok: false, ...b, ...extra }, status);

async function deviceFromRequest(db: FieldDb, req: Request): Promise<{ device: FieldDevice } | { response: Response }> {
  const token = readDeviceToken(req);
  if (!token) {
    return { response: refuse(401, { code: "DEVICE_TOKEN_MISSING", reason: "This handset is not paired.", remedy: "Pair it from Connect to AUCTUM with a code from the desk." }) };
  }
  const device = await db.deviceForToken(await sha256Hex(token));
  if (!device?.id) {
    return { response: refuse(401, { code: "DEVICE_TOKEN_UNKNOWN", reason: "The platform does not recognise this handset.", remedy: "Unpair in the app and pair again with a new code." }) };
  }
  if (device.revoked_at) {
    return { response: refuse(403, { code: "DEVICE_REVOKED", reason: "The desk revoked this handset.", remedy: "Records stay on the phone. Ask the desk for a new pairing code." }, { revoked: true }) };
  }
  return { device };
}

export async function handleFieldSync(req: Request, db: FieldDb): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: fieldSyncCors });
  if (req.method !== "POST") return refuse(405, { code: "METHOD_NOT_ALLOWED", reason: "Only POST is accepted.", remedy: "Use the AUCTUM Field app." });

  const route = new URL(req.url).pathname.replace(/^.*\/field-sync/, "") || "/";
  let body: unknown;
  try {
    const text = await req.text();
    if (text.length > 4 * 1024 * 1024) throw new Error("too large");
    body = text ? JSON.parse(text) : {};
  } catch {
    return refuse(400, { code: "BODY_INVALID", reason: "The request could not be read.", remedy: "Try again; if it keeps failing, update the app." });
  }

  if (route === "/pair") {
    const parsed = parsePairRequest(body);
    if (!parsed.ok) return refuse(400, parsed.blocked);
    const p = parsed.value;
    const token = newDeviceToken();
    let r: Record<string, unknown>;
    try {
      r = await db.pairDevice({
        code: p.pairingCode,
        deviceId: p.deviceId,
        label: p.label,
        tokenSha256: await sha256Hex(token),
        publicKey: p.publicKeyEd25519,
        attestation: p.keyAttestationLevel,
        appVersion: p.appVersion,
      });
    } catch {
      return refuse(500, { code: "PAIR_FAILED", reason: "The platform could not pair this handset.", remedy: "Try again in a minute." });
    }
    if (!r?.ok) return refuse(Number(r?.status ?? 400), { code: String(r.code), reason: String(r.reason), remedy: String(r.remedy) });
    return reply(
      { ok: true, deviceId: r.deviceId, deviceToken: token, actorRole: r.actorRole, allowedModes: r.allowedModes, regionShard: r.regionShard, label: r.label, pairedAt: r.pairedAt },
      201,
    );
  }

  const auth = await deviceFromRequest(db, req);
  if ("response" in auth) return auth.response;
  const device = auth.device;
  const b = (body ?? {}) as Record<string, unknown>;

  if (route === "/heartbeat") {
    const latency = Number(b.latencyMs);
    const pending = Number(b.outboxPendingCount);
    await db.recordHeartbeat(device.id, {
      latencyMs: Number.isFinite(latency) ? Math.min(600000, Math.max(0, Math.round(latency))) : null,
      outboxPendingCount: Number.isFinite(pending) ? Math.min(100000, Math.max(0, Math.round(pending))) : 0,
      appVersion: typeof b.appVersion === "string" ? b.appVersion.slice(0, 40) : null,
    });
    const inbox = await db.pendingInbox(device.id);
    return reply({
      ok: true,
      revoked: false,
      serverTime: new Date().toISOString(),
      actorRole: device.actor_role,
      allowedModes: device.allowed_modes,
      inbox: inbox.map((m) => ({ id: m.id, topic: m.topic, payload: m.payload, payloadSha256: m.payload_sha256, createdAt: m.created_at })),
    });
  }

  if (route === "/inbox/ack") {
    const ids = Array.isArray(b.ids) ? b.ids.filter((x): x is string => typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x)).slice(0, 50) : [];
    if (ids.length) await db.ackInbox(device.id, ids);
    return reply({ ok: true, acked: ids.length });
  }

  if (route === "/packets") {
    const packets = Array.isArray(b.packets) ? b.packets : [];
    if (!packets.length || packets.length > MAX_PACKETS_PER_CALL) {
      return refuse(400, { code: "PACKET_BATCH_SIZE", reason: `Send between 1 and ${MAX_PACKETS_PER_CALL} records at a time.`, remedy: "The app sends in batches automatically; update it if you see this." });
    }
    const results: Array<Record<string, unknown>> = [];
    for (const raw of packets) {
      const check = await checkPacket(raw, device.allowed_modes);
      if (!check.ok) {
        results.push({ idempotencyKey: check.idempotencyKey, status: "rejected", ...check.blocked });
        continue;
      }
      const pk = check.packet;
      let verified = false;
      if (pk.signatureEd25519) {
        if (!device.public_key_ed25519 || !(await verifyPacketSignature(device.public_key_ed25519, pk.payloadSha256, pk.signatureEd25519))) {
          results.push({
            idempotencyKey: pk.idempotencyKey,
            status: "rejected",
            code: "SIGNATURE_MISMATCH",
            reason: "The record's signature does not match this handset's key.",
            remedy: "Keep the record on the phone; unpair and pair again if the key changed.",
          });
          continue;
        }
        verified = true;
      }
      const outcome = await db.insertPacket({
        account_id: device.account_id,
        device_id: device.id,
        idempotency_key: pk.idempotencyKey,
        kind: pk.kind,
        payload: pk.payload,
        payload_sha256: pk.payloadSha256,
        signature_ed25519: pk.signatureEd25519,
        signature_verified: verified,
        merkle_root: pk.merkleRoot,
        captured_at: pk.capturedAt,
      });
      if (outcome === "inserted") {
        results.push({ idempotencyKey: pk.idempotencyKey, status: "accepted", signatureVerified: verified });
      } else if (outcome === "duplicate") {
        // Same key again: a replay is fine only when the content is identical.
        const prior = await db.priorPacketHash(device.id, pk.idempotencyKey);
        results.push(
          prior === pk.payloadSha256
            ? { idempotencyKey: pk.idempotencyKey, status: "replayed" }
            : {
                idempotencyKey: pk.idempotencyKey,
                status: "rejected",
                code: "IDEMPOTENCY_CONFLICT",
                reason: "A different record was already sent with this id.",
                remedy: "Records are never overwritten; save the change as a new correction record.",
              },
        );
      } else {
        results.push({ idempotencyKey: pk.idempotencyKey, status: "rejected", code: "STORE_FAILED", reason: "The platform could not store the record.", remedy: "It stays on the phone; the app will retry." });
      }
    }
    return reply({ ok: true, results });
  }

  return refuse(404, { code: "ROUTE_UNKNOWN", reason: "Unknown field-sync route.", remedy: "Update the AUCTUM Field app." });
}
