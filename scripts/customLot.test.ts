import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { advanceRefusal, commitTotals, countdown, CUSTOM_LOT_STAGES, nextStage, qcMissing, qcStatus, recipeTargets, stageOfStep } from "../src/lib/customLot.ts";
import { FIELD_RECIPES } from "../src/lib/menuCards.generated.ts";

test("stages run committed → roast_linked, one at a time", () => {
  assert.deepEqual([...CUSTOM_LOT_STAGES], ["committed", "harvest", "fermentation", "drying_milling", "shipped", "received", "roast_linked"]);
  assert.equal(nextStage("shipped"), "received");
  assert.equal(nextStage("roast_linked"), null);
  assert.match(advanceRefusal({ from: "committed", to: "fermentation", role: "farmer", checks: [] })!, /ONE AT A TIME/);
  assert.equal(advanceRefusal({ from: "committed", to: "harvest", role: "farmer", checks: [] }), null);
});

test("farmer moves through shipped; a committed buyer receives and links the roast", () => {
  assert.match(advanceRefusal({ from: "harvest", to: "fermentation", role: "buyer", checks: [] })!, /ONLY THE FARMER/);
  assert.match(advanceRefusal({ from: "shipped", to: "received", role: "farmer", checks: [] })!, /COMMITTED BUYER/);
  assert.equal(advanceRefusal({ from: "shipped", to: "received", role: "buyer", checks: [] }), null);
  assert.match(advanceRefusal({ from: "received", to: "roast_linked", role: "buyer", checks: [] })!, /ROAST VERSION/);
  assert.equal(advanceRefusal({ from: "received", to: "roast_linked", role: "buyer", checks: [], roastVersionId: "v1" }), null);
});

test("fermentation cannot end without passing QC checks", () => {
  const base = { from: "fermentation" as const, to: "drying_milling" as const, role: "farmer" as const };
  assert.match(advanceRefusal({ ...base, checks: [] })!, /RECORD THE FERMENTATION QC/);
  assert.match(advanceRefusal({ ...base, checks: [{ stage: "fermentation", passed: true }, { stage: "fermentation", passed: false }] })!, /FAILED/);
  assert.equal(advanceRefusal({ ...base, checks: [{ stage: "fermentation", passed: true }] }), null);
  assert.equal(qcStatus([]), "none");
  assert.equal(qcStatus([{ passed: true }, { passed: false }]), "fail");
  assert.deepEqual(qcMissing({ measured: "", signer: "A", photo: null }), ["MEASURED", "SIGNER", "PHOTO"]);
  assert.deepEqual(qcMissing({ measured: "4.3", signer: "Lan", photo: "u/x.jpg" }), []);
});

test("countdown and commit totals", () => {
  const now = Date.parse("2026-10-24T00:00:00Z");
  assert.equal(countdown("2026-10-26", now).label, "T-2D 00:00:00");
  assert.equal(countdown("2026-10-23", now).past, true);
  const t = commitTotals("L", 100, [{ listing_id: "L", quantity_kg: "30" }, { listing_id: "X", quantity_kg: 50 }, { listing_id: "L", quantity_kg: 10 }]);
  assert.deepEqual(t, { committed: 40, left: 60, pct: 40 });
});

test("Fermentation Lab reads steps and targets straight from the Field Manual", () => {
  const washed = FIELD_RECIPES.find((r) => r.number === 1)!;
  assert.equal(stageOfStep(washed.steps[0]), "harvest");
  assert.equal(stageOfStep(washed.steps[5]), "fermentation");
  assert.equal(stageOfStep(washed.steps[7]), "drying_milling");
  assert.deepEqual(recipeTargets(washed)[0], { check: "Start pH", target: "5.5–6.0" });
  const yeast = FIELD_RECIPES.find((r) => r.number === 6)!;
  assert.match(recipeTargets(yeast)[0].target, /^Ale Strains: /);
  for (const r of FIELD_RECIPES) assert.ok(r.steps.length > 0);
});

test("migration is additive and ledgers every write", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261126000000_custom_lot_pipeline.sql", import.meta.url), "utf8");
  assert.ok(!/\bdrop table\b|\bdrop column\b|\btruncate\b/i.test(sql));
  for (const leaf of ["'custom_lot'", "'ferment_entry'", "'ferment_qc'"]) assert.ok(sql.includes(leaf), leaf);
  assert.match(sql, /photo_path text not null/);
  assert.match(sql, /tool:fermentation-lab/);
});
