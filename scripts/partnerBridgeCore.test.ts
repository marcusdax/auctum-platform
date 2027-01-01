import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildValueReceipt, canonicalJson, leafHash, parseX12, unitsOnHand, type ValueReceiptInput,
} from "../supabase/functions/_shared/partner-bridge.ts";

const isa = "ISA*00*          *00*          *ZZ*WAREHOUSE      *ZZ*AUCTUM         *270101*1000*U*00401*000000042*0*T*>~";
const x944 = (total = 320, q = 320) => `${isa}GS*RE*WAREHOUSE*AUCTUM*20270101*1000*42*X*004010~ST*944*0001~W17*F*20270101*WR-5521*PO-88~W07*${q}*BG**VN*LOT-7~W14*${total}~SE*5*0001~GE*1*42~IEA*1*000000042~`;
const x945 = `${isa.replace("000000042", "000000043")}ST*945*0001~W06*F*DO-90*20270104*SH-1~W12*CC*40*40*0*BG**VN*LOT-7~W03*40~SE*5*0001~IEA*1*000000043~`;

test("the Deno mirror reads 944 and 945 exactly like the workspace package", () => {
  const e = parseX12("t", x944());
  assert.equal(e.ok, true);
  if (e.ok) {
    assert.deepEqual([e.event.kind, e.event.reference, e.event.occurredOn, e.event.totalUnits], ["stock.received", "WR-5521", "2027-01-01", 320]);
  }
  const bad = parseX12("t", x944(320, 318));
  assert.equal(bad.ok ? "" : bad.block.code, "COUNT_MISMATCH");
  const ship = parseX12("t", x945);
  assert.equal(ship.ok && ship.event.kind, "stock.shipped");
});

test("replay: identical message hashes to the same leaf", async () => {
  const e = parseX12("t", x944());
  assert.equal(e.ok, true);
  if (e.ok) {
    const a = await leafHash(e.event);
    const b = await leafHash(JSON.parse(canonicalJson(e.event)));
    assert.equal(a, b, "the leaf hash is deterministic for the same canonical record");
  }
});

test("units on hand reconciles receipts against shipments", () => {
  const r = parseX12("t", x944());
  const s = parseX12("t", x945);
  if (r.ok && s.ok) {
    assert.equal(unitsOnHand([r.event, s.event], "LOT-7").onHand, 280);
    assert.equal(unitsOnHand([s.event], "LOT-7").block?.code, "SHIPPED_MORE_THAN_RECEIVED");
  }
});

const base: ValueReceiptInput = {
  receiptId: "VR-1", tenantId: "t", partnerId: "wh-1", action: "Lot released", lotId: "LOT-7", containerId: null,
  occurredAt: "2027-01-01T10:00:00.000Z", payerTotalUsd: "2940.0000",
  lines: [
    { code: "verify", label: "Lot verification, 42,000 lb", kind: "AUCTUM_FEE", amountUsd: "2100", payeeRole: "AUCTUM", feeRuleVersion: "per-lb-2027.1" },
    { code: "broker", label: "Broker fee", kind: "PASS_THROUGH", amountUsd: "840", payeeRole: "Broker" },
  ],
  evidence: [{ id: "e1", label: "Seal photo", sourceClass: "measured", sha256: "a".repeat(64) }],
  benefits: [{ label: "Release time", unit: "hours", baseline: null, observed: null, method: null }],
  referral: null,
};

test("the mirror's receipt reconciler enforces the same reconciliation rules", () => {
  const r = buildValueReceipt(base);
  assert.equal(r.status, "READY");
  assert.equal(r.totals.auctumRevenueUsd, "2100.0000");
  assert.equal(r.totals.passThroughUsd, "840.0000");
  assert.equal(buildValueReceipt({ ...base, payerTotalUsd: "2950" }).blocks[0].code, "TOTAL_MISMATCH");
  assert.equal(buildValueReceipt({ ...base, containerId: "C-1" }).blocks[0].code, "OBJECT_AMBIGUOUS");
  assert.equal(buildValueReceipt({ ...base, action: "Certified EUDR-compliant" }).blocks[0].code, "CLAIM_NOT_PERMITTED");
  assert.equal(buildValueReceipt({ ...base, action: "Released to ana@farm.co" }).blocks[0].code, "PII_IN_RECEIPT");
});
