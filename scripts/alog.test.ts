/** Artisan .alog parser + Flavor Foundry Menu card data (run with `npm test`). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parsePythonLiteral, readAlog, sampleCurve } from "../src/lib/alog.ts";
import { FIELD_RECIPES, MENU_ARCHETYPES } from "../src/lib/menuCards.generated.ts";
import { routeCodes } from "../src/lib/menuCards.ts";

const fixture = readFileSync(new URL("./fixtures/sample-roast.alog", import.meta.url), "utf8");

test("python literal: quotes, u-prefix, True/False/None, tuples, trailing commas, comments, nan", () => {
  const v = parsePythonLiteral(`# artisan\n{'a': u'it\\'s', "b": True, 'c': False, 'd': None, 'e': (1, 2.5e1,), 'f': nan, 'g': -3}`) as Record<string, unknown>;
  assert.deepEqual(v, { a: "it's", b: true, c: false, d: null, e: [1, 25], f: null, g: -3 });
  assert.throws(() => parsePythonLiteral("{'a': 1"), /parse error/);
  assert.throws(() => parsePythonLiteral("{'a': 1} junk"), /trailing/);
});

test("fixture .alog maps title, beans, weights, roaster, notes and events (computed fallback)", () => {
  const p = readAlog(fixture);
  assert.equal(p.title, "Fixture — Test Roast");
  assert.equal(p.beans, "Fixture Bean, Washed");
  assert.equal(p.roastDate, "2026-10-24");
  assert.equal(p.roasterType, "Fixture Roaster 1kg");
  assert.equal(p.operator, "QA");
  assert.equal(p.notes, "It's a fixture");
  assert.equal(p.artisanVersion, "3.0.2");
  assert.equal(p.weightIn, 1000);
  assert.equal(p.weightOut, 850);
  assert.equal(p.weightLossPct, 15);
  const m = p.milestones;
  assert.equal(m.chargeTempC, 200);
  assert.deepEqual(m.turningPoint, { t: 60, temp: 95 });
  assert.deepEqual(m.dryEnd, { t: 240, temp: 155 }); // timeindex[1] = 0 → computed DRY_time
  assert.deepEqual(m.fcStart, { t: 480, temp: 199 }); // timeindex[2] = 0 → computed FCs_time
  assert.deepEqual(m.drop, { t: 600, temp: 208 }); // timeindex[6] = 10
  assert.equal(p.durationS, 600);
  assert.equal(p.dtrPct, 20);
  assert.equal(p.bt.length, 11);
  assert.equal(p.et.length, 10, "-1 placeholder ET sample dropped");
});

test("JSON flavour parses identically; °F converted", () => {
  const asJson = JSON.stringify({ mode: "F", title: "J", timex: [0, 60, 120], temp1: [400, 390, 410], temp2: [392, 212, 302], timeindex: [0, 0, 0, 0, 0, 0, 2, 0] });
  const p = readAlog(asJson);
  assert.equal(p.mode, "F");
  assert.equal(p.milestones.chargeTempC, 200);
  assert.deepEqual(p.milestones.drop, { t: 120, temp: 150 });
});

test("no timeindex: DROP from computed, else last sample", () => {
  const p = readAlog("{'timex': [0, 30, 60], 'temp2': [180, 100, 150], 'computed': {'DROP_time': 60.0, 'DROP_BT': 150.0}}");
  assert.deepEqual(p.milestones.drop, { t: 60, temp: 150 });
  assert.equal(readAlog("{'timex': [0, 30], 'temp2': [180, 100]}").durationS, 30);
});

test("rejects non-profiles with a clear message", () => {
  assert.throws(() => readAlog(""), /empty/);
  assert.throws(() => readAlog("[1, 2]"), /expected a dict/);
  assert.throws(() => readAlog("{'title': 'x'}"), /timex/);
});

test("bundled sample .alog still reads and the curve samples down", () => {
  const p = readAlog(readFileSync(new URL("../public/samples/r23-cold-front-honey-sample.alog", import.meta.url), "utf8"));
  assert.ok(p.milestones.fcStart && p.milestones.drop);
  assert.equal(sampleCurve(p.bt, 48).length, 48);
});

test("menu cards: all 56 Part III archetypes + 9 field-manual recipes, unique codes, routes reference process codes", () => {
  assert.equal(MENU_ARCHETYPES.length, 56);
  assert.equal(new Set(MENU_ARCHETYPES.map((a) => a.code)).size, 56);
  assert.equal(FIELD_RECIPES.length, 9);
  for (const a of MENU_ARCHETYPES) {
    assert.match(a.code, /^A-\d{4}$/);
    assert.ok(a.targetCup && a.primaryRoute && a.bandText, a.code);
    assert.ok(routeCodes(a.primaryRoute).length > 0, a.code);
  }
  assert.equal(MENU_ARCHETYPES.find((a) => a.code === "A-0904")!.band, null, "relative band is not coerced to a number");
});
