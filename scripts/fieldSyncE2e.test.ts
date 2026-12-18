// End to end: desk issues a code → handset pairs → sends signed packets → heartbeat delivers a
// desk directive → revoke locks the handset. Runs the real request handler against a real Postgres
// with the field_devices migration applied. Needs FIELD_SYNC_PG_URL (a throwaway database with
// Supabase's auth.users, auth.uid() and extensions.pgcrypto stubbed); skipped otherwise.
import { test } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { base64UrlEncode, canonicalJson, sha256Hex } from "../supabase/functions/_shared/field-sync-core.ts";
import { type FieldDb, handleFieldSync } from "../supabase/functions/_shared/field-sync-handler.ts";

const url = process.env.FIELD_SYNC_PG_URL;
const OWNER = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";

function pgFieldDb(pool: pg.Pool): FieldDb {
  return {
    async pairDevice(a) {
      const r = await pool.query("select public.field_pair_device($1,$2,$3,$4,$5,$6,$7) j", [a.code, a.deviceId, a.label, a.tokenSha256, a.publicKey, a.attestation, a.appVersion]);
      return r.rows[0].j;
    },
    async deviceForToken(h) {
      const r = await pool.query("select * from public.field_device_for_token($1)", [h]);
      return r.rows[0]?.id ? r.rows[0] : null;
    },
    async recordHeartbeat(id, f) {
      await pool.query("update field_devices set last_heartbeat_at=now(), last_sync_latency_ms=$2, outbox_pending_count=$3, app_version=coalesce($4, app_version) where id=$1", [id, f.latencyMs, f.outboxPendingCount, f.appVersion]);
    },
    async pendingInbox(id) {
      return (await pool.query("select id,topic,payload,payload_sha256,created_at from field_device_inbox where device_id=$1 and acked_at is null order by created_at limit 50", [id])).rows;
    },
    async ackInbox(id, ids) {
      await pool.query("update field_device_inbox set acked_at=now() where device_id=$1 and id = any($2::uuid[]) and acked_at is null", [id, ids]);
    },
    async insertPacket(row) {
      try {
        await pool.query(
          "insert into field_packets (account_id,device_id,idempotency_key,kind,payload,payload_sha256,signature_ed25519,signature_verified,merkle_root,captured_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
          [row.account_id, row.device_id, row.idempotency_key, row.kind, JSON.stringify(row.payload), row.payload_sha256, row.signature_ed25519, row.signature_verified, row.merkle_root, row.captured_at],
        );
        return "inserted";
      } catch (e) {
        return (e as { code?: string }).code === "23505" ? "duplicate" : "error";
      }
    },
    async priorPacketHash(id, key) {
      return (await pool.query("select payload_sha256 from field_packets where device_id=$1 and idempotency_key=$2", [id, key])).rows[0]?.payload_sha256 ?? null;
    },
  };
}

/** Run a desk call as a signed-in user (RLS applies). */
async function asUser<T>(pool: pg.Pool, uid: string, sql: string, params: unknown[] = []): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query("set local role authenticated");
    await c.query("select set_config('request.jwt.claim.sub', $1, true)", [uid]);
    const r = await c.query(sql, params);
    await c.query("commit");
    return r.rows[0]?.j as T;
  } finally {
    c.release();
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- loose JSON replies in a test
type Reply = { [k: string]: any };
const call = (db: FieldDb, route: string, body: unknown, token?: string) =>
  handleFieldSync(
    new Request(`https://x.supabase.co/functions/v1/field-sync${route}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(token ? { "x-auctum-device-token": token } : {}) },
      body: JSON.stringify(body),
    }),
    db,
  ).then(async (r) => ({ status: r.status, json: (await r.json()) as Reply }));

test("field pairing and sync, end to end against Postgres", { skip: !url && "set FIELD_SYNC_PG_URL to run" }, async () => {
  const pool = new pg.Pool({ connectionString: url });
  const db = pgFieldDb(pool);
  try {
    const issued = await asUser<Reply>(pool, OWNER, "select public.issue_field_pairing_code('collector','collector','vn-central-highlands','DL-HANDSET-019') j");
    assert.equal(issued.ok, true);

    // Handset key pair, as the field app makes it.
    const kp = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const pub = base64UrlEncode(new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey)));
    const deviceId = crypto.randomUUID();

    const paired = await call(db, "/pair", { pairingCode: issued.qrUri, deviceId, label: "Phone 1", publicKeyEd25519: pub, keyAttestationLevel: "keystore", appVersion: "0.8.0" });
    assert.equal(paired.status, 201, JSON.stringify(paired.json));
    assert.deepEqual(paired.json.allowedModes, ["PLOT_WALK", "HARVEST", "INTAKE_QC"]);
    const token = paired.json.deviceToken as string;

    const again = await call(db, "/pair", { pairingCode: issued.code, deviceId: crypto.randomUUID(), label: "Phone 2" });
    assert.equal(again.json.code, "PAIRING_CODE_USED");

    assert.equal((await call(db, "/heartbeat", {})).json.code, "DEVICE_TOKEN_MISSING");
    assert.equal((await call(db, "/heartbeat", {}, "A".repeat(43))).json.code, "DEVICE_TOKEN_UNKNOWN");

    const payload = { plotId: "PLOT-261218-AB12", areaHa: 1.24, farmerRef: "FR-0042" };
    const payloadSha256 = await sha256Hex(canonicalJson(payload));
    const signature = base64UrlEncode(new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, kp.privateKey, new TextEncoder().encode(payloadSha256))));
    const plot = { idempotencyKey: "PLOT-261218-AB12", kind: "plot_walk", capturedAt: new Date().toISOString(), payload, payloadSha256, signatureEd25519: signature };

    const sent = await call(db, "/packets", { packets: [plot, { ...plot, idempotencyKey: "FORGED-0001", signatureEd25519: base64UrlEncode(new Uint8Array(64)) }] }, token);
    assert.deepEqual(sent.json.results.map((r: Reply) => [r.status, r.code ?? null, r.signatureVerified ?? null]), [["accepted", null, true], ["rejected", "SIGNATURE_MISMATCH", null]]);

    const replay = await call(db, "/packets", { packets: [plot] }, token);
    assert.equal(replay.json.results[0].status, "replayed");

    const changed = { ...payload, areaHa: 9.9 };
    const conflict = await call(db, "/packets", { packets: [{ ...plot, payload: changed, payloadSha256: await sha256Hex(canonicalJson(changed)), signatureEd25519: null }] }, token);
    assert.equal(conflict.json.results[0].code, "IDEMPOTENCY_CONFLICT");

    // Desk sends a directive; the handset gets it on heartbeat and acknowledges it.
    const devices = (await asUser<Reply>(pool, OWNER, "select public.my_field_fleet() j")).devices;
    assert.equal(devices[0].packetCount, 1);
    assert.equal((await asUser<Reply>(pool, OTHER, "select public.my_field_fleet() j")).devices.length, 0, "other accounts see nothing");
    await asUser(pool, OWNER, "select public.push_field_device_inbox($1,'register.updated.v1','{\"v\":2}') j", [deviceId]);
    const hb = await call(db, "/heartbeat", { latencyMs: 812, outboxPendingCount: 3, appVersion: "0.8.0" }, token);
    assert.equal(hb.json.inbox.length, 1);
    assert.equal(hb.json.inbox[0].topic, "register.updated.v1");
    await call(db, "/inbox/ack", { ids: [hb.json.inbox[0].id] }, token);
    assert.equal((await call(db, "/heartbeat", {}, token)).json.inbox.length, 0);

    // Revoke: the handset is locked out; what it already sent stays.
    await asUser(pool, OWNER, "select public.revoke_field_device($1,'lost_device') j", [deviceId]);
    const locked = await call(db, "/packets", { packets: [{ ...plot, idempotencyKey: "PLOT-261218-ZZ99" }] }, token);
    assert.equal(locked.status, 403);
    assert.equal(locked.json.code, "DEVICE_REVOKED");
    assert.ok(locked.json.reason && locked.json.remedy);
    assert.equal((await pool.query("select count(*)::int n from field_packets where device_id=$1", [deviceId])).rows[0].n, 1);
  } finally {
    await pool.end();
  }
});
