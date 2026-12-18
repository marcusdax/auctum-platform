// Phase 1 · Connect: field-sync core logic and the field_devices migration.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  base64UrlEncode,
  canonicalJson,
  checkPacket,
  extractPairingCode,
  newDeviceToken,
  parsePairRequest,
  sha256Hex,
  verifyPacketSignature,
} from "../supabase/functions/_shared/field-sync-core.ts";

// Shared vector: the field app's platformSync test asserts the same hash for the same object.
const VECTOR = { b: [3, { z: 1, a: "é" }], a: null, n: 1.5, s: "PLOT-261218-AB12" };
const VECTOR_CANON = '{"a":null,"b":[3,{"a":"é","z":1}],"n":1.5,"s":"PLOT-261218-AB12"}';

test("canonical JSON sorts keys at every level and is stable", async () => {
  assert.equal(canonicalJson(VECTOR), VECTOR_CANON);
  assert.equal(await sha256Hex(canonicalJson(VECTOR)), await sha256Hex(VECTOR_CANON));
  assert.equal(canonicalJson({ x: undefined, y: 1 }), '{"y":1}');
  assert.throws(() => canonicalJson({ n: Number.NaN }));
});

test("pairing code accepted typed or from a scanned QR, nothing else", () => {
  assert.equal(extractPairingCode(" auct-7kq2-m9xd "), "AUCT-7KQ2-M9XD");
  assert.equal(extractPairingCode("auctum://pair?v=1&c=AUCT-7KQ2-M9XD&r=collector"), "AUCT-7KQ2-M9XD");
  assert.equal(extractPairingCode("AUCT-7KQ2-M9XI"), null); // I is not Crockford
  assert.equal(extractPairingCode("https://evil.example/pair?c=AUCT-7KQ2-M9XD"), null);
});

test("pair request: bad device id and bad key are refused with code, reason, remedy", () => {
  const base = { pairingCode: "AUCT-7KQ2-M9XD", deviceId: "3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b", label: "Phone", keyAttestationLevel: "keystore" };
  const ok = parsePairRequest(base);
  assert.equal(ok.ok, true);
  for (const bad of [{ ...base, deviceId: "nope" }, { ...base, publicKeyEd25519: "short" }, { ...base, pairingCode: "1234" }]) {
    const r = parsePairRequest(bad);
    assert.equal(r.ok, false);
    if (!r.ok) assert.ok(r.blocked.code && r.blocked.reason && r.blocked.remedy);
  }
  const r = parsePairRequest({ ...base, keyAttestationLevel: "root-of-trust-9000" });
  assert.equal(r.ok && r.value.keyAttestationLevel, "software");
});

async function packet(over: Record<string, unknown> = {}) {
  const payload = { plotId: "PLOT-261218-AB12", areaHa: 1.2 };
  return { idempotencyKey: "PLOT-261218-AB12", kind: "plot_walk", capturedAt: new Date().toISOString(), payload, payloadSha256: await sha256Hex(canonicalJson(payload)), ...over };
}

test("packets: valid accepted; tampered, wrong mode, future time and oversize refused", async () => {
  const modes = ["PLOT_WALK", "HARVEST"];
  assert.equal((await checkPacket(await packet(), modes)).ok, true);

  const tampered = await checkPacket({ ...(await packet()), payload: { plotId: "PLOT-261218-AB12", areaHa: 9 } }, modes);
  assert.equal(!tampered.ok && tampered.blocked.code, "PAYLOAD_HASH_MISMATCH");

  const qc = await checkPacket(await packet({ kind: "intake_qc" }), modes);
  assert.equal(!qc.ok && qc.blocked.code, "MODE_NOT_ALLOWED");

  const future = await checkPacket(await packet({ capturedAt: new Date(Date.now() + 3_600_000).toISOString() }), modes);
  assert.equal(!future.ok && future.blocked.code, "CAPTURED_AT_INVALID");

  const big = { blob: "x".repeat(300 * 1024) };
  const huge = await checkPacket({ ...(await packet()), payload: big, payloadSha256: await sha256Hex(canonicalJson(big)) }, modes);
  assert.equal(!huge.ok && huge.blocked.code, "PAYLOAD_TOO_LARGE");

  const memo = await checkPacket(await packet({ kind: "audio_memo" }), []);
  assert.equal(memo.ok, true, "audio memos need no special mode");
});

test("Ed25519 signature over the payload hash verifies, and fails for another key", async () => {
  const kp = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const other = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
  const pub = base64UrlEncode(new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey)));
  const otherPub = base64UrlEncode(new Uint8Array(await crypto.subtle.exportKey("raw", other.publicKey)));
  const p = await packet();
  const sig = base64UrlEncode(new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, kp.privateKey, new TextEncoder().encode(p.payloadSha256))));
  assert.equal(pub.length, 43);
  assert.equal(sig.length, 86);
  assert.equal(await verifyPacketSignature(pub, p.payloadSha256, sig), true);
  assert.equal(await verifyPacketSignature(otherPub, p.payloadSha256, sig), false);
  assert.equal(await verifyPacketSignature(pub, "0".repeat(64), sig), false);
});

test("device tokens are 32 random bytes, URL-safe", () => {
  const a = newDeviceToken();
  assert.match(a, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(a, newDeviceToken());
});

const sql = readFileSync("supabase/migrations/20261242000000_field_devices.sql", "utf8");

test("migration: RLS on every field table, insert-only packets, tokens never readable", () => {
  for (const t of ["field_pairing_codes", "field_devices", "field_packets", "field_device_inbox"]) {
    assert.match(sql, new RegExp(`'${t}'`), `${t} gets RLS`);
    assert.match(sql, new RegExp(`create policy ${t}_own on public\\.${t} for select to authenticated using \\(account_id = auth\\.uid\\(\\)\\)`));
  }
  assert.match(sql, /before update or delete on public\.field_packets/);
  const deviceGrant = sql.match(/grant select \(([^)]*)\)\s+on public\.field_devices/);
  assert.ok(deviceGrant && !deviceGrant[1].includes("token_sha256"), "token hash is not granted to users");
  const codeGrant = sql.match(/grant select \(([^)]*)\)\s+on public\.field_pairing_codes/);
  assert.ok(codeGrant && !codeGrant[1].includes("code_sha256"), "code hash is not granted to users");
  assert.match(sql, /field_pair_device\(text, uuid, text, text, text, text, text\), public\.field_device_for_token\(text\)\s+from public, anon, authenticated/);
  assert.ok(readFileSync("supabase/rollbacks/20261242000000_field_devices.down.sql", "utf8").includes("drop table if exists public.field_packets"));
});

test("migration persona policy matches packages/domain pairing policy", async () => {
  const { PERSONA_PAIRING_POLICIES } = await import("../packages/domain/src/pairing.ts");
  for (const [persona, policy] of Object.entries(PERSONA_PAIRING_POLICIES)) {
    const line = sql.match(new RegExp(`when '${persona}' then array\\[([^\\]]*)\\]`));
    assert.ok(line, persona);
    const roles = line[1].split(",").map((s) => s.trim().replace(/'/g, "")).sort();
    assert.deepEqual(roles, [...policy.allowedFieldRoles].sort(), persona);
  }
});

test("migration role modes match packages/domain default modes", async () => {
  const { FIELD_ROLE_DEFAULT_MODES } = await import("../packages/domain/src/pairing.ts");
  const fn = sql.slice(sql.indexOf("function public.field_role_modes"));
  for (const [role, modes] of Object.entries(FIELD_ROLE_DEFAULT_MODES)) {
    const line = fn.match(new RegExp(`when '${role}' then array\\[([^\\]]*)\\]`));
    assert.ok(line, role);
    assert.deepEqual(line[1].split(",").map((s) => s.trim().replace(/'/g, "")), modes, role);
  }
});
