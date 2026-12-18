// field-sync: the AUCTUM Field app's door into the platform (Phase 1 · Connect).
//
//   POST …/field-sync/pair        { pairingCode, deviceId, label, publicKeyEd25519?, keyAttestationLevel, appVersion }
//                                 → { deviceId, deviceToken, actorRole, allowedModes, regionShard }  (token shown once)
//   POST …/field-sync/heartbeat   { latencyMs?, outboxPendingCount?, appVersion? }  → { revoked, serverTime, inbox[] }
//   POST …/field-sync/packets     { packets: [...] } (≤ 25) → per packet: accepted | replayed | rejected
//   POST …/field-sync/inbox/ack   { ids: [...] }
//
// Handsets authenticate with the x-auctum-device-token header (only its SHA-256 is stored), not a
// Supabase JWT, so this function runs with verify_jwt = false. The request logic lives in
// _shared/field-sync-handler.ts and is tested against a real Postgres (scripts/fieldSyncE2e.test.ts);
// this file only adapts it to supabase-js.
import { admin } from "../_shared/billing.ts";
import { type FieldDb, type FieldDevice, handleFieldSync } from "../_shared/field-sync-handler.ts";

function supabaseFieldDb(): FieldDb {
  const db = admin();
  return {
    async pairDevice(a) {
      const { data, error } = await db.rpc("field_pair_device", {
        p_code: a.code,
        p_device: a.deviceId,
        p_label: a.label,
        p_token_sha256: a.tokenSha256,
        p_public_key: a.publicKey,
        p_attestation: a.attestation,
        p_app_version: a.appVersion,
      });
      if (error) throw error;
      return data as Record<string, unknown>;
    },
    async deviceForToken(tokenSha256) {
      const { data, error } = await db.rpc("field_device_for_token", { p_token_sha256: tokenSha256 });
      if (error) return null;
      const row = (Array.isArray(data) ? data[0] : data) as FieldDevice | null;
      return row?.id ? row : null;
    },
    async recordHeartbeat(deviceId, f) {
      await db
        .from("field_devices")
        .update({
          last_heartbeat_at: new Date().toISOString(),
          last_sync_latency_ms: f.latencyMs,
          outbox_pending_count: f.outboxPendingCount,
          ...(f.appVersion ? { app_version: f.appVersion } : {}),
        })
        .eq("id", deviceId);
    },
    async pendingInbox(deviceId) {
      const { data } = await db
        .from("field_device_inbox")
        .select("id,topic,payload,payload_sha256,created_at")
        .eq("device_id", deviceId)
        .is("acked_at", null)
        .order("created_at")
        .limit(50);
      return data ?? [];
    },
    async ackInbox(deviceId, ids) {
      await db.from("field_device_inbox").update({ acked_at: new Date().toISOString() }).eq("device_id", deviceId).in("id", ids).is("acked_at", null);
    },
    async insertPacket(row) {
      const { error } = await db.from("field_packets").insert(row);
      if (!error) return "inserted";
      return error.code === "23505" ? "duplicate" : "error";
    },
    async priorPacketHash(deviceId, key) {
      const { data } = await db.from("field_packets").select("payload_sha256").eq("device_id", deviceId).eq("idempotency_key", key).maybeSingle();
      return (data?.payload_sha256 as string | undefined) ?? null;
    },
  };
}

Deno.serve((req) => handleFieldSync(req, supabaseFieldDb()));
