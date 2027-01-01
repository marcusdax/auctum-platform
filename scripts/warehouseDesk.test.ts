import { test } from "node:test";
import assert from "node:assert/strict";
import {
  evaluateReleaseGate, marginInStorageMonths, measureReleaseClock, planConsolidationWave, quoteSplitPool,
  summarizeStorageRecord, triageTailLot, type ReleaseGateInput, type SplitPoolInput, type WaveRelease,
} from "../packages/domain/src/warehouseDesk.ts";

const lot: ReleaseGateInput = { lotId: "L1", ownerAccountId: "imp-a", releaseSignedByAccountId: "imp-a", bagsOnFloor: 40, bagsInRecord: 40, bagsRequested: 10, bagsCommittedElsewhere: 0, moisturePct: 11.2, waterActivity: 0.56, onClaimHold: false, paymentCleared: true };
const codes = (x: Partial<ReleaseGateInput>) => evaluateReleaseGate({ ...lot, ...x }).blocks.map((b) => b.code);

test("release gate: a clean lot leaves, and each fault holds it with a fix", () => {
  assert.equal(evaluateReleaseGate(lot).decision, "RELEASE");
  assert.deepEqual(codes({ releaseSignedByAccountId: null }), ["RELEASE_NOT_SIGNED"]);
  assert.deepEqual(codes({ releaseSignedByAccountId: "imp-b" }), ["RELEASE_WRONG_OWNER"]);
  assert.deepEqual(codes({ bagsOnFloor: 39 }), ["COUNT_MISMATCH"]);
  assert.deepEqual(codes({ bagsCommittedElsewhere: 31 }), ["NOT_ENOUGH_FREE_BAGS"]);
  assert.deepEqual(codes({ waterActivity: null }), ["CONDITION_NOT_MEASURED"]);
  assert.deepEqual(codes({ moisturePct: NaN }), ["CONDITION_NOT_MEASURED"]);
  assert.deepEqual(codes({ waterActivity: 0.7 }), ["CONDITION_OUT_OF_RANGE"]);
  const many = evaluateReleaseGate({ ...lot, releaseSignedByAccountId: null, bagsOnFloor: 39, onClaimHold: true, paymentCleared: false });
  assert.equal(many.blocks.length, 4, "every fault is reported at once");
  assert.ok(many.blocks.every((b) => b.reason && b.remedy && b.owner));
  assert.throws(() => evaluateReleaseGate({ ...lot, bagsRequested: 0 }));
});

test("release clock: finds the slow stage, warns before it is late, refuses impossible times", () => {
  const t = { requested: "2027-01-04T08:00:00Z", signed: "2027-01-05T14:00:00Z", picked: "2027-01-05T16:00:00Z" };
  const c = measureReleaseClock(t, "2027-01-05T21:00:00Z");
  assert.equal(c.slowestStage, "signed");
  assert.equal(c.minutesLeft, 11 * 60);
  assert.equal(c.status, "AT_RISK");
  assert.deepEqual(c.stages.map((s) => s.minutes), [1800, 120, 300]);
  assert.equal(measureReleaseClock(t, "2027-01-07T08:00:00Z").status, "LATE");
  const done = measureReleaseClock({ ...t, staged: "2027-01-05T17:00:00Z", loaded: "2027-01-05T18:00:00Z" }, "2027-02-01T00:00:00Z");
  assert.equal(done.elapsedMinutes, 34 * 60);
  assert.equal(done.status, "ON_TIME");
  assert.throws(() => measureReleaseClock({ ...t, signed: undefined }, "2027-01-05T21:00:00Z"), /earlier stage/);
  assert.throws(() => measureReleaseClock({ ...t, picked: "2027-01-04T09:00:00Z" }, "2027-01-05T21:00:00Z"), /earlier than/);
});

const split: SplitPoolInput = { parentNetGrams: 69_000, packGrams: 11_340, packsReserved: 6, lossGrams: 200, feePerPackUsd: "15.0000", setupMinutes: 12, minutesPerPack: 6, laborPerHourUsd: "32.0000", packagingPerPackUsd: "3.5000" };

test("split pool: real box sizes fill, the tail is stated, and cost is counted", () => {
  const q = quoteSplitPool(split); // six 25 lb boxes
  assert.equal(q.ready, true);
  assert.equal(q.tailGrams, 760);
  assert.equal(q.packsPossible * 11_340 + q.tailGrams + q.lossGrams, 69_000, "every gram is accounted for");
  assert.deepEqual([q.feesUsd, q.laborUsd, q.packagingUsd, q.marginUsd, q.breakEvenFeeUsd], ["90.0000", "25.6000", "21.0000", "43.4000", "7.7700"]);
  assert.equal(quoteSplitPool({ ...split, packGrams: 22_680, packsReserved: 3 }).ready, true);
  assert.equal(quoteSplitPool({ ...split, packsReserved: 5 }).ready, false);
  const low = quoteSplitPool({ ...split, feePerPackUsd: "5.0000" });
  assert.equal(low.blocks[0].code, "SPLIT_BELOW_COST");
  assert.match(low.blocks[0].remedy, /\$7\.77/);
  assert.equal(quoteSplitPool({ ...split, feePerPackUsd: low.breakEvenFeeUsd! }).blocks.length, 0, "the break-even fee really breaks even");
  assert.equal(quoteSplitPool({ ...split, packsReserved: 7 }).blocks[0].code, "POOL_OVERSOLD");
  assert.equal(quoteSplitPool({ ...split, packGrams: 70_000, packsReserved: 0 }).blocks[0].code, "PACK_TOO_LARGE");
  assert.equal(quoteSplitPool({ ...split, packsReserved: 0 }).laborUsd, "0.0000");
  assert.throws(() => quoteSplitPool({ ...split, feePerPackUsd: "-1.0000" }));
  assert.equal(marginInStorageMonths("43.4000", "1.4500"), 29.9);
});

test("consolidation: saves pallets, never mixes without consent, loses no bag", () => {
  const r = (releaseId: string, ownerAccountId: string, destination: string, bags: number, sharingAllowed = true): WaveRelease => ({ releaseId, ownerAccountId, destination, bags, gramsPerBag: 69_000, sharingAllowed });
  const wave = [r("R1", "a", "Portland", 4), r("R2", "b", "portland ", 3), r("R3", "c", "Portland", 3, false), r("R4", "a", "Denver", 2), r("R5", "d", "Portland", 23)];
  const p = planConsolidationWave(wave);
  assert.equal(p.pallets.reduce((s, x) => s + x.bags, 0), 35);
  assert.ok(p.pallets.every((x) => x.bags <= 10 && x.grams <= 900_000));
  const owners = (id: string) => p.pallets.filter((x) => x.items.some((i) => i.releaseId === id)).map((x) => new Set(x.items.map((i) => i.ownerAccountId)).size);
  assert.deepEqual(owners("R3"), [1], "no consent, no sharing");
  assert.equal(p.palletsAlone, 7);
  assert.equal(p.palletsSaved, p.palletsAlone - p.pallets.length);
  assert.equal(p.palletsSaved, 2);
  assert.deepEqual(planConsolidationWave([...wave].reverse()), p, "order of entry does not change the plan");
  assert.throws(() => planConsolidationWave([wave[0], wave[0]]), /twice/);
  assert.equal(planConsolidationWave([{ ...wave[0], gramsPerBag: 950_000 }]).blocks[0].code, "BAG_TOO_HEAVY");
});

test("tail lot: states the cost of waiting and suggests one next step", () => {
  const base = { lotId: "T", bags: 3, gramsPerBag: 69_000, daysStored: 73, askPerLbUsd: "5.0000", storagePerBagMonthUsd: "1.4500", carryPctPerMonth: "1.5000" };
  const t = triageTailLot(base);
  assert.equal(t.valueUsd, "2281.7844");
  assert.equal(t.monthlyCostUsd, "38.5768");
  assert.equal(t.costToDateUsd, "92.5843");
  assert.equal(t.action, "OFFER_AS_SPLITS");
  assert.equal(triageTailLot({ ...base, bags: 7 }).action, "ADD_TO_WAVE");
  assert.equal(triageTailLot({ ...base, daysStored: 200 }).action, "REVIEW_PRICE");
  assert.equal(triageTailLot({ ...base, bags: 60 }).action, "HOLD");
});

test("storage record: silence is a gap, never proof", () => {
  const from = "2027-01-01T00:00:00Z", to = "2027-01-03T00:00:00Z";
  const hourly = (bad: number[] = [], skip: number[] = []) => Array.from({ length: 48 }, (_, h) => h).filter((h) => !skip.includes(h))
    .map((h) => ({ at: new Date(Date.parse(from) + h * 3600e3).toISOString(), tempC: bad.includes(h) ? 29 : 18, rhPct: 60 }));
  assert.equal(summarizeStorageRecord(hourly(), from, to).verdict, "PROVEN");
  const hot = summarizeStorageRecord(hourly([10, 11, 12]), from, to);
  assert.equal(hot.verdict, "OUT_OF_RANGE");
  assert.equal(hot.longestOutsideMinutes, 180);
  // A long stay can hide a bad weekend inside 95%, so one long stretch fails on its own.
  const month = Array.from({ length: 720 }, (_, h) => ({ at: new Date(Date.parse(from) + h * 3600e3).toISOString(), tempC: h >= 100 && h < 115 ? 29 : 18, rhPct: 60 }));
  const spell = summarizeStorageRecord(month, from, "2027-01-31T00:00:00Z");
  assert.ok(spell.insidePct > 95);
  assert.equal(spell.verdict, "OUT_OF_RANGE");
  const dark = summarizeStorageRecord(hourly([], Array.from({ length: 12 }, (_, k) => k + 20)), from, to);
  assert.equal(dark.verdict, "NOT_ENOUGH_DATA");
  assert.equal(dark.gapMinutes, 11 * 60);
  assert.equal(summarizeStorageRecord([], from, to).verdict, "NOT_ENOUGH_DATA");
  assert.equal(summarizeStorageRecord(hourly().map((r) => ({ ...r, tempC: NaN })), from, to).coveredMinutes, 0);
});

test("review findings stay fixed: the gate fails closed, the clock needs real times, a hot sensor is never hidden", () => {
  assert.throws(() => evaluateReleaseGate({ ...lot, moisturePct: 25, maxMoisturePct: NaN }));
  assert.throws(() => evaluateReleaseGate({ ...lot, waterActivity: 0.95, maxWaterActivity: NaN }));
  assert.throws(() => evaluateReleaseGate({ ...lot, ownerAccountId: "", releaseSignedByAccountId: "" }));
  assert.deepEqual(codes({ moisturePct: -5, waterActivity: -1 }), ["CONDITION_NOT_MEASURED"]);
  assert.deepEqual(codes({ moisturePct: 0, waterActivity: 0 }), ["CONDITION_NOT_MEASURED"]);
  assert.deepEqual(codes({ onClaimHold: undefined as never, paymentCleared: undefined as never }), ["CLAIM_HOLD", "PAYMENT_NOT_CLEARED"]);
  const now = "2027-01-05T00:00:00Z";
  assert.throws(() => measureReleaseClock({ requested: "2027-01-04T08:00:00" }, now), /time zone/);
  assert.throws(() => measureReleaseClock({ requested: "2026-02-30T08:00:00Z" }, now), /calendar/);
  assert.throws(() => measureReleaseClock({ requested: "2027-01-04T08:00:00Z", signed: "2027-01-06T08:00:00Z" }, now), /future/);
  const from = "2027-01-01T00:00:00Z", to = "2027-01-02T00:00:00Z";
  const s = (tempC: number, sensorId?: string, shift = 0) => Array.from({ length: 24 }, (_, h) => ({ at: new Date(Date.parse(from) + h * 3600e3 + shift).toISOString(), tempC, rhPct: 60, sensorId }));
  for (const rs of [[...s(40), ...s(18)], [...s(18), ...s(40)], [...s(40, "a"), ...s(18, "b", 60e3)]]) assert.equal(summarizeStorageRecord(rs, from, to).verdict, "OUT_OF_RANGE");
  assert.equal(summarizeStorageRecord([...s(18, "a"), ...s(19, "b")], from, to).verdict, "PROVEN");
});
