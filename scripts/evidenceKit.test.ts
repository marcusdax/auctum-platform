import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { canonicalJson as chainJson, generateDeviceSigningIdentity, hashChainLeaf, sealEvidencePacket, verifySealedPacket } from "../packages/chain/src/index.ts";
import * as web from "../src/lib/merkle.ts";
import {
  BridgeInbox, buildValueReceipt, canonicalJson, evaluatePlotDispute, evaluateTrustStack, inclusionProof, leafHash, merkleRoot,
  parseX12, sha256Hex, toEpcisEvent, toReceiptCredential, unitsOnHand, verifyInclusion, type PartnerEvent, type ValueReceiptInput,
} from "../packages/evidence/src/index.ts";
import { signCredential, verifyCredential } from "../packages/evidence/src/sign.ts";

const H = (s: string) => sha256Hex(s);
const record = (n: number, netG: number) => ({ id: `r${n}`, kind: "intake.graded", tenantId: "t", sealedAt: "2026-12-14T08:30:00.000Z", payload: { lotId: `LOT-${n}`, netG } });

test("REGRESSION: a signed packet cannot be inflated by repeating its last record", () => {
  const identity = generateDeviceSigningIdentity();
  const packet = sealEvidencePacket({ tenantId: "t", deviceId: "d", kind: "intake.graded", sealedAt: "2026-12-14T08:30:00.000Z", records: [record(1, 500000), record(2, 750000), record(3, 600000)], identity });
  assert.equal(verifySealedPacket(packet, identity.publicKeyPem).valid, true);
  const inflated = structuredClone(packet);
  inflated.records.push(structuredClone(inflated.records[2]));
  const check = verifySealedPacket(inflated, identity.publicKeyPem);
  assert.equal(check.valid, false);
  assert.equal(check.code, "DUPLICATE_RECORD");
});

test("sha256 and canonical JSON match node:crypto and packages/chain", () => {
  for (const n of [0, 1, 55, 56, 63, 64, 65, 119, 120, 1000]) {
    const s = "é".repeat(n) + "x".repeat(n % 7);
    assert.equal(sha256Hex(s), crypto.createHash("sha256").update(s).digest("hex"), `length ${n}`);
  }
  const v = { b: [1, { z: null, a: "ü" }], a: undefined, c: "3.0000" };
  assert.equal(canonicalJson(v), chainJson(v));
  assert.equal(leafHash(v), hashChainLeaf(v));
  assert.throws(() => canonicalJson({ usd: 3.1 }), /decimal string/);
});

test("Merkle root, proofs and verifier match the public RFC 6962 log for sizes 1 to 33", async () => {
  for (let n = 1; n <= 33; n++) {
    const leaves = Array.from({ length: n }, (_, i) => leafHash(`leaf-${i}`));
    const bytes = leaves.map(web.fromHex);
    const root = merkleRoot(leaves);
    assert.equal(root, web.toHex(await web.rootOf(bytes)));
    for (let i = 0; i < n; i++) {
      const proof = inclusionProof(leaves, i);
      assert.deepEqual(proof, (await web.inclusionProof(bytes, i)).map(web.toHex));
      assert.equal(verifyInclusion(leaves[i], i, n, proof, root), true);
      assert.equal(verifyInclusion(leafHash("forged"), i, n, proof, root), false);
      if (n > 1) assert.equal(verifyInclusion(leaves[i], (i + 1) % n, n, proof, root), false);
    }
  }
  const abc = ["a", "b", "c"].map(leafHash);
  assert.notEqual(merkleRoot(abc), merkleRoot([...abc, abc[2]]));
});

const base: ValueReceiptInput = {
  receiptId: "VR-1", tenantId: "t", partnerId: "wh-1", action: "Lot released", lotId: "LOT-7", containerId: null, occurredAt: "2027-01-01T10:00:00.000Z",
  payerTotalUsd: "2940.0000",
  lines: [
    { code: "verify", label: "Lot verification, 42,000 lb", kind: "AUCTUM_FEE", amountUsd: "2100", payeeRole: "AUCTUM", feeRuleVersion: "per-lb-2027.1" },
    { code: "broker", label: "Broker fee", kind: "PASS_THROUGH", amountUsd: "840", payeeRole: "Broker" },
  ],
  evidence: [{ id: "e1", label: "Seal photo", sourceClass: "measured", sha256: H("seal") }],
  benefits: [{ label: "Release time", unit: "hours", baseline: null, observed: null, method: null }],
  referral: null,
};
const codes = (i: ValueReceiptInput) => buildValueReceipt(i).blocks.map((b) => b.code);

test("receipt reconciles to the cent and separates AUCTUM revenue from pass-through", () => {
  const r = buildValueReceipt(base);
  assert.equal(r.status, "READY");
  assert.equal(r.totals.auctumRevenueUsd, "2100.0000");
  assert.equal(r.totals.passThroughUsd, "840.0000");
  assert.equal(r.totals.auctumShareOfTotalPct, "71.4286");
  assert.equal(r.benefits[0].display, "Not measured yet");
  assert.equal(r.leafHash, leafHash(base));
});

test("receipt blocks hidden money, hidden referrals, unsupported claims and personal data", () => {
  assert.deepEqual(codes({ ...base, payerTotalUsd: "2950" }), ["TOTAL_MISMATCH"]);
  assert.deepEqual(codes({ ...base, containerId: "C-1" }), ["OBJECT_AMBIGUOUS"]);
  assert.deepEqual(codes({ ...base, evidence: [] }), ["EVIDENCE_MISSING"]);
  assert.deepEqual(codes({ ...base, referral: { beneficiaryRole: "broker", lineCode: "broker", shownToPayer: false } }), ["UNDISCLOSED_COMPENSATION"]);
  assert.deepEqual(codes({ ...base, referral: { beneficiaryRole: "warehouse", lineCode: "nope", shownToPayer: true } }), ["REFERRAL_LINE_MISSING"]);
  assert.deepEqual(codes({ ...base, action: "Certified EUDR-compliant" }), ["CLAIM_NOT_PERMITTED"]);
  assert.deepEqual(codes({ ...base, action: "Released to ana@farm.co" }), ["PII_IN_RECEIPT"]);
  assert.deepEqual(codes({ ...base, action: "Plot 12.66721, 108.03775" }), ["PII_IN_RECEIPT"]);
  assert.deepEqual(codes({ ...base, lines: [{ ...base.lines[0], feeRuleVersion: undefined }, base.lines[1]] }), ["FEE_RULE_MISSING"]);
  for (const b of buildValueReceipt({ ...base, payerTotalUsd: "1" }).blocks) assert.ok(b.code && b.reason && b.remedy);
  assert.equal(buildValueReceipt({ ...base, payerTotalUsd: "1" }).leafHash, null);
});

test("a waived fee is shown and never added to revenue", () => {
  const r = buildValueReceipt({ ...base, payerTotalUsd: "840", lines: [{ ...base.lines[0], kind: "WAIVED_FEE" }, base.lines[1]] });
  assert.equal(r.status, "READY");
  assert.equal(r.totals.auctumRevenueUsd, "0.0000");
  assert.equal(r.totals.waivedUsd, "2100.0000");
});

test("trust stack counts only independent acceptance", () => {
  const a = (layer: "identity" | "custody" | "quality" | "evidence", by: string | null, expiresAt: string | null = null) => ({ layer, claim: "c", subjectPartyId: "farm", acceptedByPartyId: by, evidenceSha256: H(layer), expiresAt });
  const r = evaluateTrustStack([a("identity", "auctum"), a("evidence", "farm"), a("custody", "warehouse"), a("quality", "lab", "2026-01-01T00:00:00Z")], "2027-01-01T00:00:00Z");
  assert.equal(r.accepted, 1);
  assert.deepEqual(r.layers.map((l) => l.state), ["self_vouched", "self_vouched", "accepted", "expired", "empty", "empty"]);
  assert.ok(r.next?.remedy);
});

const isa = "ISA*00*          *00*          *ZZ*WAREHOUSE      *ZZ*AUCTUM         *270101*1000*U*00401*000000042*0*T*>~";
const x944 = (total = 320, q = 320) => `${isa}GS*RE*WAREHOUSE*AUCTUM*20270101*1000*42*X*004010~ST*944*0001~W17*F*20270101*WR-5521*PO-88~W07*${q}*BG**VN*LOT-7~W14*${total}~SE*5*0001~GE*1*42~IEA*1*000000042~`;
const x945 = `${isa.replace("000000042", "000000043")}ST*945*0001~W06*F*DO-90*20270104*SH-1~W12*CC*40*40*0*BG**VN*LOT-7~W03*40~SE*5*0001~IEA*1*000000043~`;
const ev = (s: string): PartnerEvent => { const r = parseX12("t", s); assert.ok(r.ok, r.ok ? "" : r.block.reason); return r.event; };

test("bridge reads 944 and 945, holds miscounts and reconciles stock", () => {
  assert.equal(isa.length, 106);
  const e = ev(x944());
  assert.deepEqual([e.kind, e.reference, e.occurredOn, e.totalUnits, e.controlNumber], ["stock.received", "WR-5521", "2027-01-01", 320, "000000042/0001"]);
  const bad = parseX12("t", x944(320, 318));
  assert.equal(bad.ok ? "" : bad.block.code, "COUNT_MISMATCH");
  assert.equal(unitsOnHand([e, ev(x945)], "LOT-7").onHand, 280);
  assert.equal(unitsOnHand([ev(x945)], "LOT-7").block?.code, "SHIPPED_MORE_THAN_RECEIVED");
  for (const junk of ["", "ISA*", x944().replace("ST*944", "ST*850"), x944().replace("W14*320", "W14*x")]) assert.equal(parseX12("t", junk).ok, false);
});

test("bridge inbox: replays are harmless, changed replays are refused, tenants stay apart", () => {
  const inbox = new BridgeInbox();
  const e = ev(x944());
  assert.equal(inbox.accept(e).outcome, "ACCEPTED");
  assert.equal(inbox.accept(structuredClone(e)).outcome, "DUPLICATE");
  const r = inbox.accept({ ...e, totalUnits: 999 });
  assert.equal(r.outcome === "REJECTED" && r.block.code, "CONFLICTING_REPLAY");
  assert.equal(inbox.accept({ ...e, tenantId: "t2", totalUnits: 999 }).outcome, "ACCEPTED");
});

test("exports: EPCIS shape, and a signed credential that fails when edited", () => {
  const doc = toEpcisEvent(ev(x944()), { eventTime: "2027-01-01T10:00:00.000Z", offset: "-08:00", locationUri: "urn:x:site", productUri: (id) => `urn:x:${id}` });
  assert.equal(doc.epcisBody.eventList[0].bizStep, "receiving");
  const k = generateDeviceSigningIdentity();
  const vc = signCredential(toReceiptCredential(buildValueReceipt(base), "did:web:auctum.coffee"), { privateKeyPem: k.privateKeyPem, verificationMethod: "did:web:auctum.coffee#k1", created: "2027-01-01T10:00:00Z" });
  assert.equal(verifyCredential(vc, k.publicKeyPem), true);
  assert.equal(verifyCredential({ ...vc, credentialSubject: { ...vc.credentialSubject, action: "x" } }, k.publicKeyPem), false);
  assert.equal(verifyCredential(vc, generateDeviceSigningIdentity("other").publicKeyPem), false);
  assert.throws(() => toReceiptCredential(buildValueReceipt({ ...base, evidence: [] }), "x"), /blocked/);
});

test("plot dispute never clears a plot by itself", () => {
  const i = { plotCode: "P1", flaggedBy: [{ datasetId: "map-a", datasetVersion: "3" }], farmerConsentSha256: null, boundarySha256: null, groundPhotos: [], historicEvidence: [], independentWitnessPartyId: null };
  assert.equal(evaluatePlotDispute(i).missing.length, 5);
  const photo = { sha256: H("p"), takenOn: "2027-01-01", insideBoundary: true };
  const full = evaluatePlotDispute({ ...i, farmerConsentSha256: H("c"), boundarySha256: H("b"), groundPhotos: [photo, photo, photo], historicEvidence: [{ sha256: H("h"), datedOn: "2019-05-01", kind: "land record" }], independentWitnessPartyId: "coop" });
  assert.equal(full.status, "READY_FOR_HUMAN_REVIEW");
  assert.equal(evaluatePlotDispute({ ...i, flaggedBy: [] }).status, "NOT_FLAGGED");
});
