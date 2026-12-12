/** Kaffelogic .kpro export, checked against REAL Kaffelogic core profiles (scripts/fixtures/kpro). Run with `npm test`. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { KPRO_FAN_END_RPM, KPRO_FAN_START_RPM, KPRO_KEYS, buildKpro, defaultFanKnots, formatKproCurve, kproFilename, kproTempAt, parseKpro, parseKproCurve, smoothKnots } from "../src/lib/kproExport.ts";
import type { ExportVersion } from "../src/lib/alogExport.ts";

const dir = new URL("./fixtures/kpro/", import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith(".kpro"));
const real = files.map((f) => ({ f, text: readFileSync(new URL(f, dir), "utf8") }));
const base: ExportVersion = { recipeName: "Natural Gesha — Lot 7", version: 3, charge_temp_c: 205, drop_temp_c: 208, duration_s: 600, curve: null, notes: "A note: with a colon\nsecond line", hash: "0xdeadbeefcafe0011", dtr: 20, protocolLabel: "Process · Natural Gesha V2" };
const NOW = new Date(Date.UTC(2026, 9, 27, 12, 5, 9));

test("fixtures are real Kaffelogic files", () => {
  assert.ok(files.length >= 7);
  for (const r of real) assert.match(r.text, /^profile_short_name:/);
  assert.ok(real.every((r) => /Kaffelogic/.test(r.text.split("\n")[1])), "all fixtures are Kaffelogic Ltd core profiles");
});

test("every real file has the writer's 54 keys in the writer's order (schema 1.6 adds the five zone3 keys after zone2) and ends with the two curves", () => {
  const zone3 = ["zone3_time_start", "zone3_time_end", "zone3_multiplier_Kp", "zone3_multiplier_Kd", "zone3_boost"];
  const v16 = [...KPRO_KEYS.slice(0, KPRO_KEYS.indexOf("zone2_boost") + 1), ...zone3, ...KPRO_KEYS.slice(KPRO_KEYS.indexOf("zone2_boost") + 1)];
  assert.ok(real.some((r) => /profile_schema_version:1\.4/.test(r.text)) && real.some((r) => /profile_schema_version:1\.6/.test(r.text)));
  for (const r of real) {
    const p = parseKpro(r.text);
    assert.deepEqual(p.fields.map(([k]) => k), p.get("profile_schema_version") === "1.6" ? v16 : [...KPRO_KEYS], r.f);
    assert.equal(p.fields[p.fields.length - 2][0], "roast_profile");
    assert.equal(p.fields[p.fields.length - 1][0], "fan_profile");
  }
});

test("real curves are whole 6-number knots: left handle of the first and right handle of the last are 0,0; handles sit between neighbours", () => {
  for (const r of real) {
    const p = parseKpro(r.text);
    for (const curve of [p.roast, p.fan]) {
      assert.ok(curve.length >= 2, r.f);
      assert.deepEqual(curve[0].left, { t: 0, T: 0 }, r.f);
      assert.deepEqual(curve[curve.length - 1].right, { t: 0, T: 0 }, r.f);
      for (let i = 0; i < curve.length - 1; i++) {
        const a = curve[i], b = curve[i + 1];
        assert.ok(b.pos.t > a.pos.t, `${r.f}: times rise`);
        assert.ok(a.right.t >= a.pos.t - 1e-6 && a.right.t <= b.pos.t + 1e-6, `${r.f}: right handle ${i}`);
        assert.ok(b.left.t >= a.pos.t - 1e-6 && b.left.t <= b.pos.t + 1e-6, `${r.f}: left handle ${i + 1}`);
      }
    }
  }
});

test("real curves round trip through parse → format → parse", () => {
  for (const r of real) {
    const p = parseKpro(r.text);
    for (const [name, curve] of [["roast_profile", p.roast], ["fan_profile", p.fan]] as const) {
      const again = parseKproCurve(formatKproCurve(curve));
      assert.equal(again.length, curve.length, `${r.f} ${name}`);
      for (let i = 0; i < curve.length; i++) {
        assert.ok(Math.abs(again[i].pos.t - curve[i].pos.t) < 1e-3 && Math.abs(again[i].pos.T - curve[i].pos.T) < 1e-3, `${r.f} ${name} knot ${i}`);
      }
    }
  }
});

test("value ranges in real files bound what the writer emits (fan rpm, start temperature, levels rising, schema)", () => {
  const fans: number[] = [];
  for (const r of real) {
    const p = parseKpro(r.text);
    p.fan.forEach((k) => fans.push(k.pos.T));
    assert.ok(p.roast[0].pos.T >= 15 && p.roast[0].pos.T <= 30, `${r.f} starts near room temperature`);
    const lv = p.get("roast_levels")!.split(",").map(Number);
    assert.deepEqual(lv, [...lv].sort((a, b) => a - b), `${r.f} levels rise`);
    assert.match(p.get("profile_schema_version")!, /^1\.[46]$/);
  }
  assert.ok(KPRO_FAN_START_RPM >= Math.min(...fans) && KPRO_FAN_START_RPM <= Math.max(...fans));
  assert.ok(KPRO_FAN_END_RPM >= Math.min(...fans) && KPRO_FAN_END_RPM <= Math.max(...fans));
});

test("a built file has the real key list, parses back, and its curve hits charge-free start, FC, drop and time", () => {
  const out = buildKpro(base, NOW);
  assert.equal(out.synthetic, true);
  assert.match(out.filename, /^natural-gesha-lot-7-v3-deadbeef\.kpro$/);
  const p = parseKpro(out.text);
  assert.deepEqual(p.fields.map(([k]) => k), [...KPRO_KEYS]);
  assert.equal(p.get("profile_schema_version"), "1.4");
  assert.equal(p.get("profile_modified"), "27/10/2026 12:05:09 UTC");
  assert.equal(p.roast.length, 5);
  assert.deepEqual(p.roast[0].pos, { t: 0, T: 25 });
  const end = p.roast[p.roast.length - 1].pos;
  assert.deepEqual(end, { t: 600, T: 208 });
  assert.equal(p.get("expect_fc"), (Number(p.get("expect_fc"))).toFixed(1));
  assert.ok(Math.abs(kproTempAt(p.roast, 480) - Number(p.get("expect_fc"))) < 0.2, "the curve passes through the first-crack milestone");
  assert.ok(p.get("profile_description")!.includes("\\v"), "line breaks are the two characters backslash-v, as in real files");
  assert.ok(!/[\r\v]/.test(p.get("profile_description")!));
  assert.match(p.get("profile_description")!, /TARGET curve/);
  assert.match(p.get("profile_description")!, /Natural Gesha V2/);
  const lv = p.get("roast_levels")!.split(",").map(Number);
  assert.equal(lv.length, 7);
  assert.equal(lv[3], 208);
  assert.deepEqual(lv, [...lv].sort((a, b) => a - b));
  // every line is key:value and the only colons are the first on each line, bar the description
  for (const [k, v] of p.fields) if (k !== "profile_description") assert.ok(!v.includes(":") || k === "profile_modified", k);
});

test("a built curve is monotone and its Bézier handles stay between neighbours (like the real files)", () => {
  for (const [c, d, t] of [[160, 190, 360], [240, 235, 900], [200, 208, 600], [180, 195, 480]] as const) {
    const p = parseKpro(buildKpro({ ...base, charge_temp_c: c, drop_temp_c: d, duration_s: t }, NOW).text);
    let prev = -1;
    for (let s = 0; s <= t; s += 5) { const T = kproTempAt(p.roast, s); assert.ok(T >= prev - 0.01, `monotone at ${s}s (${c}/${d}/${t})`); prev = T; }
    for (let i = 0; i < p.roast.length - 1; i++) {
      const a = p.roast[i], b = p.roast[i + 1];
      assert.ok(a.right.t > a.pos.t && a.right.t < b.pos.t && b.left.t > a.pos.t && b.left.t < b.pos.t);
    }
    assert.ok(Math.abs(kproTempAt(p.roast, t) - d) < 0.01);
  }
});

test("a stored curve is rebased to start at room temperature, after the turning point, and never falls", () => {
  const curve = [[0, 205], [30, 150], [60, 100], [90, 95], [120, 110], [200, 140], [300, 170], [420, 190], [540, 204], [600, 209]].map(([t, temp]) => ({ t: t + 1000, temp }));
  const out = buildKpro({ ...base, curve }, NOW);
  assert.equal(out.synthetic, false);
  const p = parseKpro(out.text);
  assert.deepEqual(p.roast[0].pos, { t: 0, T: 25 });
  assert.ok(p.roast.length <= 10);
  for (let i = 1; i < p.roast.length; i++) assert.ok(p.roast[i].pos.t > p.roast[i - 1].pos.t && p.roast[i].pos.T >= p.roast[i - 1].pos.T);
  assert.deepEqual(p.roast[p.roast.length - 1].pos, { t: 600, T: 209 });
  assert.match(p.get("profile_description")!, /rebased/);
  assert.equal(p.get("expect_fc"), "0.0");
});

test("the fan plan slides from 14,700 to 13,200 rpm", () => {
  const f = defaultFanKnots(600);
  assert.equal(f[0].pos.T, KPRO_FAN_START_RPM);
  assert.equal(f[f.length - 1].pos.T, KPRO_FAN_END_RPM);
  assert.ok(Math.abs(kproTempAt(f, 300) - 13950) < 1);
});

test("smoothKnots never overshoots and refuses bad input", () => {
  const k = smoothKnots([{ t: 0, T: 25 }, { t: 100, T: 120 }, { t: 200, T: 121 }, { t: 400, T: 210 }]);
  for (let s = 0; s <= 400; s += 4) { const T = kproTempAt(k, s); assert.ok(T >= 24.9 && T <= 210.1); }
  assert.throws(() => smoothKnots([{ t: 0, T: 1 }]), /at least two/);
  assert.throws(() => smoothKnots([{ t: 5, T: 1 }, { t: 5, T: 2 }]), /strictly increasing/);
  assert.throws(() => parseKproCurve("1,2,3"), /6-number knots/);
  assert.throws(() => parseKpro("profile_short_name:x\n"), /not a .kpro/);
});

test("nothing to build from is refused; filename is safe", () => {
  assert.throws(() => buildKpro({ ...base, charge_temp_c: null }), /no curve/);
  assert.equal(kproFilename({ recipeName: "A/B: C?", version: 1, hash: null }), "a-b-c-v1.kpro");
});
