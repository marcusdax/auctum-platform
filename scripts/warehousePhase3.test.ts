import { test } from "node:test";
import assert from "node:assert/strict";
import { coupleReleaseToDemurrage } from "../packages/domain/src/warehouseReleaseClock.ts";
import { evaluateReleaseSli, type ReleaseEvent } from "../packages/domain/src/warehouseReleaseSli.ts";
import { signExpiringProofLink, verifyExpiringProofLink } from "../packages/domain/src/expiringProofLink.ts";

const demurrage = {
  iso6346: "MSKU9070323", portUnlocode: "USOAK", carrierName: "Maersk",
  demurrageFreeDays: 4, detentionFreeDays: 5, daysInsideTerminal: 6, daysOutGatedWithEquipment: 0, customsCleared: false,
};

test("A1: a late release inside billable demurrage is coupled into one alarm", () => {
  const times = { requested: "2027-01-04T08:00:00Z", signed: "2027-01-06T10:00:00Z" };
  const c = coupleReleaseToDemurrage(times, "2027-01-07T08:00:00Z", demurrage);
  assert.equal(c.release.status, "LATE");
  assert.equal(c.demurrage.riskTier, "BREACHED_ESCALATE");
  assert.equal(c.coupling.code, "DEMURRAGE_COUPLED");
});

test("A1: an on-time release with healthy free-time is not coupled", () => {
  const times = { requested: "2027-01-04T08:00:00Z", signed: "2027-01-04T10:00:00Z", picked: "2027-01-04T11:00:00Z" };
  const c = coupleReleaseToDemurrage(times, "2027-01-04T14:00:00Z", { ...demurrage, daysInsideTerminal: 1, customsCleared: true });
  assert.equal(c.release.status, "ON_TIME");
  assert.equal(c.coupling.code, "NO_COUPLING");
});

const ev = (releaseId: string, requested: string, blocks: ReleaseEvent["blocks"] = []): ReleaseEvent => ({ releaseId, blocks, times: { requested } });

test("A2: release SLI separates held releases and attributes late ones by owner", () => {
  const now = "2027-01-05T00:00:00Z";
  const events: ReleaseEvent[] = [
    ev("R1", "2027-01-04T20:00:00Z"), // 4h in, releasable, ON_TIME
    ev("R2", "2027-01-02T00:00:00Z"), // 72h in, releasable, LATE (slowest stage = signed -> importer)
    ev("R3", "2027-01-04T20:00:00Z", [{ code: "CLAIM_HOLD", reason: "open claim", remedy: "close it", owner: "quality" }]), // held
    ev("R4", "2027-01-02T00:00:00Z", [{ code: "PAYMENT_NOT_CLEARED", reason: "unpaid", remedy: "wait", owner: "buyer" }]), // held
  ];
  const s = evaluateReleaseSli(events, now);
  assert.equal(s.total, 4);
  assert.equal(s.held, 2);
  assert.equal(s.onTime, 1);
  assert.equal(s.late, 1);
  assert.equal(s.attainmentPct, 50); // 1 of 2 releasable releases
  assert.equal(s.byOwner.importer.late, 1);
  assert.equal(s.byOwner.quality.held, 1);
  assert.equal(s.byOwner.buyer.held, 1);
});

test("A3: a proof link verifies, rejects a forgery, and expires", async () => {
  const now = 1_700_000_000;
  const link = await signExpiringProofLink("wh-secret", "WR-5521", now + 3600);
  assert.equal((await verifyExpiringProofLink("wh-secret", link, now)).valid, true);
  assert.equal((await verifyExpiringProofLink("other-secret", link, now)).valid, false);
  assert.equal((await verifyExpiringProofLink("wh-secret", { ...link, subject: "WR-9999" }, now)).valid, false);
  const expired = await verifyExpiringProofLink("wh-secret", link, now + 7200);
  assert.equal(expired.valid, false);
  if (!expired.valid) assert.equal(expired.code, "EXPIRED");
});
