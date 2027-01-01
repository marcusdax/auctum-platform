import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateCycleCount } from "../packages/domain/src/warehouseCycleCount.ts";

test("an exact count is in tolerance with nothing to do", () => {
  const r = evaluateCycleCount({ lotId: "L", recordBags: 40, floorBags: 40, tolerancePct: 0.5, priorCorrections: 0 });
  assert.equal(r.verdict, "IN_TOLERANCE");
  assert.equal(r.varianceBags, 0);
  assert.equal(r.blocks.length, 0);
});

test("a small variance stays within tolerance but is still recorded", () => {
  const r = evaluateCycleCount({ lotId: "L", recordBags: 400, floorBags: 401, tolerancePct: 0.5, priorCorrections: 0 });
  assert.equal(r.verdict, "IN_TOLERANCE");
  assert.equal(r.variancePct, 0.3);
  assert.equal(r.blocks[0].code, "WITHIN_TOLERANCE");
});

test("a first out-of-tolerance count needs a recount, not an edit", () => {
  const r = evaluateCycleCount({ lotId: "L", recordBags: 40, floorBags: 39, tolerancePct: 0.5, priorCorrections: 0 });
  assert.equal(r.verdict, "NEEDS_RECOUNT");
  assert.equal(r.varianceBags, -1);
  assert.equal(r.variancePct, 2.5);
  assert.equal(r.blocks[0].code, "COUNT_MISMATCH");
});

test("drift after a prior correction escalates to an investigation", () => {
  const r = evaluateCycleCount({ lotId: "L", recordBags: 40, floorBags: 38, tolerancePct: 0.5, priorCorrections: 2 });
  assert.equal(r.verdict, "NEEDS_INVESTIGATION");
  assert.equal(r.blocks[0].code, "DRIFT_AFTER_CORRECTION");
});

test("rejects nonsense inputs", () => {
  assert.throws(() => evaluateCycleCount({ lotId: "L", recordBags: 0, floorBags: 0, tolerancePct: 0.5, priorCorrections: 0 }));
  assert.throws(() => evaluateCycleCount({ lotId: "L", recordBags: 40, floorBags: -1, tolerancePct: 0.5, priorCorrections: 0 }));
  assert.throws(() => evaluateCycleCount({ lotId: "L", recordBags: 40, floorBags: 40, tolerancePct: -0.1, priorCorrections: 0 }));
});
