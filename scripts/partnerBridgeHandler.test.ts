import { test } from "node:test";
import assert from "node:assert/strict";
import { handlePartnerBridge } from "../supabase/functions/partner-bridge/handler.ts";
import { verifyInclusion } from "../supabase/functions/_shared/merkle.ts";
import { fromHex } from "../supabase/functions/_shared/merkle.ts";

const P = "00000000-0000-4000-8000-0000000000a1", Q = "00000000-0000-4000-8000-0000000000b2";
const uuid = (n: number) => `00000000-0000-4000-9000-${String(n).padStart(12, "0")}`;
type Row = Record<string, unknown>;

/** A small stand-in for the Data API, including its 1,000-row limit and the unique keys. */
function world(members: Row[]) {
  const t: Record<string, Row[]> = { bridge_partner_members: members, bridge_partner_events: [], value_receipts: [] };
  const db = { from(name: string) {
    let rows = [...t[name]], added: Row | null = null, error: { code: string } | null = null, lo = 0, hi = 999;
    const q = {
      select: () => q, order: () => q,
      eq(k: string, v: unknown) { rows = rows.filter((r) => r[k] === v); return q; },
      range(a: number, b: number) { lo = a; hi = Math.min(b, a + 999); return q; },
      insert(r: Row) {
        const key = name === "value_receipts" ? "leaf_hash" : "control_number";
        if (t[name].some((x) => x[key] === r[key] && x.partner_id === r.partner_id)) error = { code: "23505" };
        else { added = { id: uuid(t[name].length), ...r }; t[name].push(added); }
        return q;
      },
      maybeSingle: async () => ({ data: rows[0] ?? null, error }),
      single: async () => ({ data: added, error }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows.slice(lo, hi + 1), error }).then(ok),
    };
    return q;
  } };
  const call = async (method: string, path: string, o: { as?: string; body?: unknown; key?: string; raw?: string } = {}) => {
    const r = await handlePartnerBridge(new Request(`https://x/functions/v1/partner-bridge${path}`, {
      method, headers: { ...(o.as ? { Authorization: `Bearer ${o.as}` } : {}), ...(o.key ? { "Idempotency-Key": o.key } : {}) },
      body: o.raw ?? (o.body === undefined ? undefined : JSON.stringify(o.body)),
    }), { db, userId: async (q) => q.headers.get("Authorization")!.slice(7), serviceKey: "svc", headers: {} });
    const text = await r.text();
    return { status: r.status, text, json: (() => { try { return JSON.parse(text); } catch { return null; } })() };
  };
  return { t, call };
}
const team = [{ user_id: "view", partner_id: P, role: "viewer" }, { user_id: "op", partner_id: P, role: "operator" }];
const ev = (o: Row = {}) => ({ kind: "stock.shipped", reference: "DO-90", occurredOn: "2027-01-04", items: [{ productId: "LOT-7", units: 5, uom: "BG" }], totalUnits: 5, ...o });
const receipt = (n = 1) => ({
  receiptId: `VR-${n}`, action: "Lot checked", lotId: "LOT-7", containerId: null, occurredAt: "2027-01-01T00:00:00Z", payerTotalUsd: "250",
  lines: [{ code: "f", label: "Evidence fee", kind: "AUCTUM_FEE", amountUsd: "250", payeeRole: "AUCTUM", feeRuleVersion: "container-2027.1" }],
  evidence: [{ id: "e", label: "Count sheet", sourceClass: "measured", sha256: "a".repeat(64) }], benefits: [], referral: null,
});

test("a viewer cannot send events and no member can write a receipt", async () => {
  const w = world(team);
  assert.equal((await w.call("POST", "/events", { as: "view", key: "a", body: ev() })).json.code, "ROLE_CANNOT_WRITE");
  for (const as of ["view", "op"]) assert.equal((await w.call("POST", "/receipts", { as, body: receipt() })).json.code, "RECEIPT_ISSUED_BY_AUCTUM");
  assert.equal(w.t.value_receipts.length + w.t.bridge_partner_events.length, 0);
  assert.equal((await w.call("POST", "/events", { as: "op", key: "a", body: ev() })).status, 201);
  assert.equal((await w.call("POST", "/events", { key: "a", body: ev() })).status, 401);
  assert.equal((await w.call("POST", "/events", { as: "stranger", key: "a", body: ev() })).status, 403);
  assert.equal((await w.call("POST", `/events?partner=${Q}`, { as: "op", key: "z", body: ev() })).status, 403);
});

test("bad stock events are refused with a reason and nothing is saved", async () => {
  const w = world(team);
  const line = (o: Row) => ({ items: [{ productId: "LOT-7", units: 5, uom: "BG", ...o }] });
  const cases: [Row, string][] = [
    [ev({ totalUnits: 500 }), "COUNT_MISMATCH"],
    [ev({ ...line({ units: -5 }), totalUnits: -5 }), "UNITS_INVALID"],
    [ev({ ...line({ units: 0 }), totalUnits: 0 }), "UNITS_INVALID"],
    [ev(line({ units: "5" })), "UNITS_INVALID"],
    [ev({ ...line({ units: 2.5 }), totalUnits: 2.5 }), "UNITS_INVALID"],
    [ev(line({ productId: "ana@farm.com" })), "PII_IN_EVENT"],
    [ev({ reference: "call 510-555-0199" }), "PII_IN_EVENT"],
    [ev({ occurredOn: "2027-02-30" }), "EVENT_FIELD_INVALID"],
    [ev({ items: [null] }), "EVENT_FIELD_INVALID"],
    [ev(line({ uom: undefined })), "EVENT_FIELD_INVALID"],
  ];
  for (const [body, code] of cases) {
    const r = await w.call("POST", "/events", { as: "op", key: code, body });
    assert.equal(r.status, 422); assert.equal(r.json.code, code); assert.ok(r.json.reason && r.json.remedy);
  }
  assert.equal((await w.call("POST", "/events", { as: "op", body: ev() })).json.code, "IDEMPOTENCY_KEY_MISSING");
  assert.equal((await w.call("POST", "/events", { as: "op", key: "k", raw: "{" })).json.code, "BAD_JSON");
  assert.equal((await w.call("POST", "/events", { as: "op", key: "k", raw: "null" })).json.code, "INVALID_KIND");
  assert.equal(w.t.bridge_partner_events.length, 0);
  assert.equal((await w.call("POST", "/events", { as: "op", key: "long", body: ev({ reference: "00034012345678901234" }) })).status, 201, "a shipping code is not a phone number");
});

test("a retry counts once and a changed message under the same key is refused", async () => {
  const w = world(team);
  assert.equal((await w.call("POST", "/events", { as: "op", key: "a", body: ev() })).json.outcome, "ACCEPTED");
  assert.equal((await w.call("POST", "/events", { as: "op", key: "a", body: ev() })).json.outcome, "DUPLICATE");
  const c = await w.call("POST", "/events", { as: "op", key: "a", body: ev({ reference: "DO-91" }) });
  assert.equal(c.status, 409); assert.equal(c.json.code, "CONFLICTING_REPLAY");
  assert.equal(w.t.bridge_partner_events.length, 1);
});

test("AUCTUM issues receipts, each partner sees only its own, and the share is right", async () => {
  const w = world([...team, { user_id: "other", partner_id: Q, role: "admin" }]);
  const made = await w.call("POST", `/receipts?partner=${P}`, { as: "svc", body: { ...receipt(), partnerId: "someone-else" } });
  assert.equal(made.status, 201); assert.equal(made.json.inputs.partnerId, P);
  assert.equal((await w.call("POST", `/receipts?partner=${P}`, { as: "svc", body: { lines: 4 } })).json.code, "RECEIPT_INPUT_INVALID");
  assert.equal((await w.call("GET", `/receipts/${made.json.id}`, { as: "view" })).status, 200);
  assert.equal((await w.call("GET", `/receipts/${made.json.id}`, { as: "other" })).status, 404);
  const vc = await w.call("GET", `/receipts/${made.json.id}?format=credential`, { as: "view" });
  assert.equal(vc.json.credentialSubject.totals.auctumShareOfTotalPct, "100.0000");
});

test("proofs and exports still work past 1,000 receipts", async () => {
  const w = world(team);
  for (let i = 0; i < 1003; i++) await w.call("POST", `/receipts?partner=${P}`, { as: "svc", body: receipt(i) });
  const r = await w.call("GET", `/receipts/${uuid(1002)}/proof`);
  assert.equal(r.status, 200); assert.equal(r.json.treeSize, 1003);
  assert.equal(await verifyInclusion(fromHex(r.json.leaf), r.json.index, r.json.treeSize, r.json.proof.map(fromHex), fromHex(r.json.root)), true);
  assert.equal((await w.call("GET", "/export", { as: "view" })).text.trim().split("\n").length, 1003);
  assert.equal((await w.call("GET", "/receipts/not-an-id/proof")).status, 404);
});
