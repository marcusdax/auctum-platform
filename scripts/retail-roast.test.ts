/**
 * Unit checks for GS1 Digital Link (product barcodes on printed QR codes) and the Croaster roast
 * logger (run with `npm test`).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { digitalLink, gs1CheckDigit, gtin14, isGtin, parseDigitalLink } from "../src/lib/gs1.ts";
import { buildProfile, demoCurve, logCsv, parseCroaster, type Reading } from "../src/lib/croaster.ts";

test("GTIN check digits follow GS1 mod-10", () => {
  assert.equal(gs1CheckDigit("400638133393"), 1); // EAN-13 4006381333931
  assert.ok(isGtin("4006381333931"));
  assert.ok(isGtin("036000291452"), "UPC-A");
  assert.ok(isGtin("96385074"), "GTIN-8");
  assert.ok(isGtin("4006-3813-3393-1"), "spaces and dashes are ignored");
  assert.ok(!isGtin("4006381333932"), "wrong check digit");
  assert.ok(!isGtin("12345"), "wrong length");
  assert.equal(gtin14("4006381333931"), "04006381333931");
  assert.throws(() => gtin14("4006381333932"));
});

test("Digital Links round-trip GTIN and lot", () => {
  const url = digitalLink("https://auctum.coffee/", "4006381333931", "26-007");
  assert.equal(url, "https://auctum.coffee/01/04006381333931/10/26-007");
  assert.deepEqual(parseDigitalLink(new URL(url).pathname), { gtin: "04006381333931", lot: "26-007" });
  assert.deepEqual(parseDigitalLink("/01/4006381333931"), { gtin: "04006381333931", lot: null });
  assert.deepEqual(parseDigitalLink("/01/04006381333931/21/SERIAL9/10/A1"), { gtin: "04006381333931", lot: "A1" });
  assert.equal(digitalLink("https://x", "4006381333931", "LOT 26 007"), "https://x/01/04006381333931", "a lot with spaces is not a GS1 lot — left off");
  assert.equal(parseDigitalLink("/01/4006381333932/10/A"), null, "bad check digit");
  assert.equal(parseDigitalLink("/scan/26-007"), null);
});

test("Croaster messages parse in any unit; command replies are ignored", () => {
  const c = parseCroaster('{"id":1,"name":"Croaster-A1","data":{"interval":3,"timer":12,"BT":180.5,"DBT":9.2,"ET":230,"DET":0.4,"temp":"C"}}', 5);
  assert.deepEqual(c, { at: 5, bt: 180.5, et: 230, rorBt: 9.2, rorEt: 0.4, device: "Croaster-A1" });
  const f = parseCroaster('{"name":"Croaster-A1","data":{"BT":392,"ET":446,"DBT":18,"temp":"F"}}', 0)!;
  assert.equal(f.bt, 200);
  assert.equal(f.et, 230);
  assert.equal(f.rorBt, 10, "°F/min → °C/min is a ratio, not an offset");
  assert.equal(parseCroaster('{"data":{"BT":473.15,"temp":"K"}}')!.bt, 200);
  assert.equal(parseCroaster('{"id":2,"result":"ok"}'), null);
  assert.equal(parseCroaster("not json"), null);
});

test("a logged roast becomes a profile the recipe chain accepts", () => {
  const start = 1_700_000_000_000;
  const log: Reading[] = [];
  for (let t = 0; t <= 780; t += 3) {
    const { bt, ror } = demoCurve(t);
    log.push({ at: start + t * 1000, bt: Math.round(bt * 10) / 10, et: 230, rorBt: ror, rorEt: null, device: "Croaster" });
  }
  const p = buildProfile(log, { charge: start, dryEnd: start + 300_000, fcStart: start + 640_000, drop: start + 780_000 }, { title: "test", weightIn: 1000, weightOut: 850 });
  assert.equal(p.milestones.chargeTempC, 200);
  assert.ok(p.milestones.turningPoint && Math.abs(p.milestones.turningPoint.t - 90) <= 3 && p.milestones.turningPoint.temp < 100, "turning point found");
  assert.equal(p.milestones.fcStart?.t, 640);
  assert.equal(p.durationS, 780);
  assert.equal(p.dtrPct, 17.9);
  assert.equal(p.weightLossPct, 15);
  assert.ok(p.meanRoR! > 7 && p.meanRoR! < 10, `mean RoR ${p.meanRoR}`);
  // demo playback: 10× speed maps wall time back to roast time
  const fast = log.map((r) => ({ ...r, at: start + (r.at - start) / 10 }));
  const q = buildProfile(fast, { charge: start, drop: start + 78_000 }, { title: "demo", speed: 10 });
  assert.equal(q.durationS, 780);
  const early = buildProfile(log, { charge: start, drop: start + 84_000 }, { title: "cut short" });
  assert.equal(early.milestones.turningPoint, null, "no turning point while BT is still falling");
  const csv = logCsv(log.slice(0, 2), start).split("\n");
  assert.equal(csv[0], "seconds,bean_temp_c,env_temp_c,bt_ror_c_per_min,et_ror_c_per_min");
  assert.match(csv[2], /^3,/);
});
