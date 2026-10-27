/** Artisan .alog export: round-trips through the existing importer (readAlog); machine list (run with `npm test`). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePythonLiteral, readAlog } from "../src/lib/alog.ts";
import { EXPORT_TARGETS, alogFilename, buildAlog, canExport, exportFor, pyLiteral, targetCurve, type ExportVersion } from "../src/lib/alogExport.ts";

const base: ExportVersion = { recipeName: "Natural Gesha — Lot 7", version: 3, charge_temp_c: 205, drop_temp_c: 208, duration_s: 600, curve: null, notes: "It's a test\nsecond line", hash: "0xdeadbeefcafe0011", dtr: 20 };

test("round trip: target curve → .alog → readAlog gives back charge, drop, time and DTR", () => {
  const out = buildAlog(base);
  assert.equal(out.synthetic, true);
  const p = readAlog(out.text);
  assert.equal(p.title, "Natural Gesha — Lot 7 V3");
  assert.equal(p.mode, "C");
  assert.equal(p.milestones.chargeTempC, 205);
  assert.equal(p.milestones.drop?.temp, 208);
  assert.equal(p.durationS, 600);
  assert.equal(p.dtrPct, 20);
  assert.equal(p.milestones.fcStart?.t, 480);
  assert.equal(p.milestones.dryEnd?.t, 240);
  assert.equal(p.milestones.turningPoint?.t, 60);
  assert.ok(p.milestones.turningPoint!.temp < 205 / 2);
  assert.equal(p.bt.length, 601);
  assert.equal(p.bt[0].t, 0);
  assert.equal(p.bt[p.bt.length - 1].t, 600);
  assert.equal(p.et.length, 0, "environment temperature is not invented (-1 = no reading)");
  assert.match(p.notes ?? "", /TARGET/);
  assert.match(p.notes ?? "", /It's a test\nsecond line/);
});

test("round trip holds across the dial ranges", () => {
  for (const [charge, drop, duration, dtr] of [[160, 190, 360, 10], [240, 235, 900, 30], [200, 208, 600, 20], [180, 195, 480, 12.5], [220, 225, 735, 27]] as const) {
    const p = readAlog(buildAlog({ ...base, charge_temp_c: charge, drop_temp_c: drop, duration_s: duration, dtr }).text);
    assert.equal(p.milestones.chargeTempC, charge);
    assert.equal(p.milestones.drop?.temp, drop);
    assert.equal(p.durationS, duration);
    assert.ok(Math.abs((p.dtrPct ?? 0) - dtr) <= 0.5, `dtr ${dtr} → ${p.dtrPct}`);
    const ts = p.bt.map((x) => x.t);
    assert.deepEqual(ts, [...ts].sort((a, b) => a - b));
    assert.ok(p.bt.every((x) => x.temp > 0 && x.temp <= Math.max(charge, drop)));
  }
});

test("target curve is ordered, ends at drop, and DTR is clamped when the roast is very short", () => {
  const { curve, ms } = targetCurve(200, 208, 360, 30);
  assert.ok(ms.tpT < ms.dryT && ms.dryT < ms.fcT && ms.fcT < 360);
  assert.equal(curve[0].temp, 200);
  assert.equal(curve[curve.length - 1].temp, 208);
});

test("a stored curve is exported as stored, with no invented milestones", () => {
  const curve = [{ t: 0, temp: 200 }, { t: 90, temp: 96.5 }, { t: 300, temp: 150 }, { t: 480, temp: 196 }, { t: 600, temp: 208 }];
  const out = buildAlog({ ...base, curve });
  assert.equal(out.synthetic, false);
  assert.equal(out.points, 5);
  const p = readAlog(out.text);
  assert.deepEqual(p.bt, curve);
  assert.equal(p.durationS, 600);
  assert.equal(p.milestones.fcStart, null);
  assert.equal(p.dtrPct, null);
  assert.doesNotMatch(p.notes ?? "", /TARGET/);
});

test("a stored curve that starts after t=0 is shifted to start at CHARGE", () => {
  const p = readAlog(buildAlog({ ...base, curve: [{ t: 10, temp: 200 }, { t: 310, temp: 150 }, { t: 610, temp: 208 }] }).text);
  assert.deepEqual(p.bt.map((x) => x.t), [0, 300, 600]);
});

test("file is a Python literal that parses back, with the keys Artisan's importers write", () => {
  const out = buildAlog(base);
  const d = parsePythonLiteral(out.text) as Record<string, unknown>;
  for (const k of ["mode", "title", "timex", "temp1", "temp2", "timeindex", "computed", "roastingnotes"]) assert.ok(k in d, k);
  assert.equal((d.timeindex as number[]).length, 8);
  assert.equal((d.timeindex as number[])[0], 0);
  assert.equal((d.timeindex as number[])[6], (d.timex as number[]).length - 1);
  assert.equal((d.temp1 as number[]).length, (d.timex as number[]).length);
  assert.ok(!out.text.includes("\n"), "single line, like Artisan's repr()");
  assert.ok(out.text.startsWith("{'mode': 'C'"));
  assert.ok(!/\bnull\b|\btrue\b|\bfalse\b/.test(out.text), "python literals, not JSON");
});

test("pyLiteral escapes quotes, backslashes and newlines and maps null/boolean/NaN", () => {
  const v = { a: "it's \\ ok\nnext", b: true, c: false, d: null, e: [1, 2.5, -1], f: Number.NaN };
  const back = parsePythonLiteral(pyLiteral(v)) as Record<string, unknown>;
  assert.deepEqual(back, { a: "it's \\ ok\nnext", b: true, c: false, d: null, e: [1, 2.5, -1], f: null });
});

test("filename is a safe slug with version and hash prefix", () => {
  assert.equal(alogFilename(base), "natural-gesha-lot-7-v3-deadbeef.alog");
  assert.equal(alogFilename({ recipeName: "///", version: 1, hash: null }), "roast-v1.alog");
});

test("export needs a curve or charge + drop + time", () => {
  assert.ok(canExport(base));
  assert.ok(!canExport({ ...base, duration_s: null }));
  assert.throws(() => buildAlog({ ...base, charge_temp_c: null }), /no curve/);
});

test("machine list: Artisan and Kaffelogic enabled; Aillio listed as coming soon and refuses to export", () => {
  assert.deepEqual(EXPORT_TARGETS.map((t) => [t.key, t.enabled]), [["artisan", true], ["kaffelogic", true], ["aillio", false]]);
  assert.equal(exportFor("artisan", base).filename.endsWith(".alog"), true);
  assert.equal(exportFor("kaffelogic", base).filename.endsWith(".kpro"), true);
  assert.throws(() => exportFor("aillio", base), /coming soon/);
});

test("toExportVersion picks DTR from a Foundry payload (v1 or v2) and falls back to 20", async () => {
  const { toExportVersion } = await import("../src/lib/alogExport.ts");
  const row = { version: 2, charge_temp_c: 200, drop_temp_c: 210, duration_s: 540, curve: [], notes: null, hash: "0xabc" };
  assert.equal(toExportVersion({ ...row, foundry: { v: 2, dials: { dtr: 15 } } }, "R").dtr, 15);
  assert.equal(toExportVersion({ ...row, foundry: { v: 1, dials: { dtr: 12.5, hours: 72 } } }, "R").dtr, 12.5);
  assert.equal(toExportVersion({ ...row, foundry: null }, "R").dtr, null);
  const p = readAlog(buildAlog(toExportVersion({ ...row, foundry: { v: 2, dials: { dtr: 15 } } }, "R", "Process · R V1")).text);
  assert.ok(Math.abs((p.dtrPct ?? 0) - 15) <= 0.5);
  assert.match(p.notes ?? "", /Fermentation protocol: Process · R V1/);
  const noDtr = readAlog(buildAlog(toExportVersion({ ...row, foundry: null }, "R")).text);
  assert.ok(Math.abs((noDtr.dtrPct ?? 0) - 20) <= 0.5);
});
