import assert from "node:assert/strict";
import test from "node:test";
import { auditBayClimateAndStratification, isMoistureHeld, moistureHoldPoint } from "../packages/domain/src/index.ts";

test("coffee above 12.5% is held, and 12.5% itself is not", () => {
  assert.equal(isMoistureHeld(12.5), false);
  assert.equal(isMoistureHeld(12.6), true);
});

test("a contract limit works only from 11% to 13%, and 13% is always held", () => {
  assert.equal(isMoistureHeld(12.8, 13), false);
  assert.equal(isMoistureHeld(13, 13), true);
  assert.equal(isMoistureHeld(11.6, 11.5), true);
  for (const bad of [10.9, 13.1, NaN, Infinity]) assert.throws(() => moistureHoldPoint(bad), /MOISTURE_LIMIT_OUT_OF_RANGE/);
});

test("the storage record holds between 12.5% and 13% and quarantines from 13%", () => {
  const from = "2026-11-01T00:00:00Z";
  const readings = Array.from({ length: 25 }, (_, h) => ({ sensorId: "S", rackTier: "floor" as const, bayCode: "B", at: new Date(Date.parse(from) + h * 36e5).toISOString(), tempC: 18, rhPct: 58 }));
  const run = (m: number) => auditBayClimateAndStratification({ bayCode: "B", lotCode: "L", packaging: "hermetic", measuredMoisturePct: m, measuredErhPct: null, fromIso: from, toIso: "2026-11-02T00:00:00Z", readings });
  assert.equal(run(12.5).blocks.length, 0);
  assert.ok(run(12.7).blocks.some((b) => b.code === "MOISTURE_ABOVE_HOLD_POINT"));
  assert.notEqual(run(12.7).verdict, run(12.5).verdict);
  assert.notEqual(run(12.7).verdict, "QUARANTINE_REJECT");
  assert.equal(run(13).verdict, "QUARANTINE_REJECT");
});
