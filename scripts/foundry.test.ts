/** Flavor Foundry dial model (run with `npm test`). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { ALL_DIALS, ROYALTY_SURCHARGE_BPS, PROCESS_DIALS, TIERS, clampToDial, defaultValues, formatDial, fromRecipeVersion, predict, quote, royaltySplit, rfqLink, toRecipeFields } from "../src/lib/foundry.ts";

test("nine process dials with house defaults inside range", () => {
  assert.equal(PROCESS_DIALS.length, 9);
  for (const d of ALL_DIALS) assert.ok(d.default >= d.min && d.default <= d.max, d.key);
});

test("clamp snaps to step and range", () => {
  const t = PROCESS_DIALS.find((d) => d.key === "temp")!;
  assert.equal(clampToDial(t, 99), 28);
  assert.equal(clampToDial(t, 21.3), 21.5);
  assert.equal(clampToDial(t, Number.NaN), t.default);
  assert.equal(formatDial(t, 21.5), "21.5 °C");
  assert.equal(formatDial(PROCESS_DIALS.find((d) => d.key === "hours")!, 72), "72H");
  assert.equal(formatDial(PROCESS_DIALS.find((d) => d.key === "oxygen")!, 3), "ANAEROBIC");
});

test("prediction is bounded and responds to the dials", () => {
  const base = predict(defaultValues());
  for (const v of Object.values(base.intensity)) assert.ok(v >= 0 && v <= 15);
  assert.ok(base.band[0] < base.band[1]);
  const dark = predict({ ...defaultValues(), drop: 230, dtr: 28 });
  assert.ok(dark.intensity["S-08"] > base.intensity["S-08"], "darker roast → more chocolate/nut");
  const lactic = predict({ ...defaultValues(), inoculum: 2 });
  assert.ok(lactic.intensity["S-09"] > base.intensity["S-09"], "lactic strain → creamy/lactic");
  assert.equal(predict({ ...defaultValues(), inoculum: 3 }).tier, "DE NOVO", "koji is a research route");
});

test("quote follows tier minimums and scales with size", () => {
  const a = quote("accent", 300, "HOUSE");
  assert.equal(a.moqKg, TIERS.HOUSE.moqKg);
  assert.equal(a.belowMoq, false);
  assert.ok(quote("accent", 100, "SEMI").belowMoq);
  assert.ok(quote("parallel", 600, "SEMI").total > quote("accent", 600, "SEMI").total);
});

test("royalty: author keeps 100%, buyer pays 15% on top, disclosed", () => {
  const s = royaltySplit(540);
  assert.equal(s.author, 540);
  assert.equal(s.platformFee, 81);
  assert.equal(s.buyerPays, 621);
  assert.equal(ROYALTY_SURCHARGE_BPS, 1500);
  assert.deepEqual(royaltySplit(0), { author: 0, platformFee: 0, buyerPays: 0 });
  const q = quote("accent", 600, "SEMI");
  assert.equal(q.royaltyFee, royaltySplit(q.royalty).platformFee);
  const without = Math.round(600 * (q.basePerKg + q.upliftPerKg) + q.designFee + q.cupperFee + q.escrowFee + q.royalty + q.ipPackage + q.verification);
  assert.equal(q.total, without + q.royaltyFee, "the fee is part of the buyer's total, on top of the royalty");
});

test("recipe-version round trip", () => {
  const vals = { ...defaultValues(), temp: 18, oxygen: 4, charge: 210, drop: 212 };
  const f = toRecipeFields(vals, "sequential", 650);
  assert.equal(f.charge_temp_c, 210);
  const back = fromRecipeVersion({ charge_temp_c: f.charge_temp_c, drop_temp_c: f.drop_temp_c, duration_s: f.duration_s, foundry: JSON.parse(JSON.stringify(f.foundry)) });
  assert.deepEqual(back.values, vals);
  assert.equal(back.mode, "sequential");
  assert.equal(back.kg, 650);
  const plain = fromRecipeVersion({ charge_temp_c: 199, drop_temp_c: 207.5, duration_s: 640, foundry: null });
  assert.equal(plain.values.drop, 207.5);
  assert.equal(plain.mode, "accent");
});

test("RFQ deep link carries the spec", () => {
  const u = new URL(rfqLink("R-23 Foundry lot", defaultValues(), "accent", 300), "https://x");
  assert.equal(u.searchParams.get("tool"), "order-pipeline");
  assert.equal(u.searchParams.get("tab"), "rfq");
  assert.equal(u.searchParams.get("rfq_qty"), "300");
  assert.match(u.searchParams.get("rfq_spec")!, /Fruit ripeness at pick/);
});

test("community compositions: share pricing, fill, commit bounds, RFQ link", async () => {
  const f = await import("../src/lib/foundry.ts");
  const c = f.SEED_COMPOSITIONS[0];
  const p50 = f.sharePrice(c, 50), p25 = f.sharePrice(c, 25);
  assert.ok(p50 > 12.57 && p25 > p50);
  assert.equal(f.fillPct({ committedKg: 150, targetKg: 300 }), 50);
  assert.deepEqual(f.canCommit({ committedKg: 250, targetKg: 300 }, 50, 1), { kg: 50, ok: true, remaining: 50 });
  assert.equal(f.canCommit({ committedKg: 275, targetKg: 300 }, 50, 1).ok, false);
  const n = f.compositionFromProfile("Test", f.defaultValues(), "accent");
  assert.equal(n.targetKg, f.TIERS[n.tier].moqKg);
  assert.match(f.shareRfqLink(c, 50), /tool=order-pipeline.*rfq_qty=50/);
});
