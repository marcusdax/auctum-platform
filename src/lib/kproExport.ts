/**
 * Flavor Foundry Phase 7 — Kaffelogic Studio `.kpro` export (Nano 7).
 *
 * A `.kpro` is a plain text file of `key:value` lines. It is not publicly specified, so this writer was built from REAL files:
 * Kaffelogic Ltd's own core profiles (the 12 "core profiles", downloadable from community.kaffelogic.com, mirrored on public
 * GitHub) and a handful of community profiles. scripts/kpro.test.ts parses seven of them (kept as fixtures) and checks that this
 * file's key list, curve encoding and value ranges match, and that parse(build(x)) gives x back. What was checked against
 * the real files, and what was not:
 *   - CHECKED: the 54 keys and their order (profile schema 1.4), `roast_profile` and `fan_profile` as 6-number knots
 *     [position t,T; left handle t,T; right handle t,T] of a cubic Bézier chain (first left handle and last right handle are
 *     0,0), handle times between neighbouring knots, `\v` as the line break inside the description, roast_levels as a rising
 *     ladder of end temperatures, and the preheat / PID / zone defaults (copied from the official Cupping profile).
 *   - NOT CHECKED (no Kaffelogic Studio or Nano 7 on hand): how a given file roasts on a machine. The curve here is a TARGET
 *     built from the version's charge / drop / time / DTR (or its stored curve), shaped for the Nano's bean-probe, which starts near
 *     room temperature rather than at a drum charge temperature. The file says so in its description. Open it in Studio, check the
 *     curve and the fan profile for your batch size, and roast a test batch before relying on it.
 * Pure: returns text and a filename; the browser download is in the UI.
 */
import { targetCurve, type ExportCurvePoint, type ExportVersion } from "./alogExport.ts";

export interface KproPoint { t: number; T: number }
/** One knot of a Studio curve: its position and the two Bézier handles either side of it. */
export interface KproKnot { pos: KproPoint; left: KproPoint; right: KproPoint }

export interface ParsedKpro {
  /** every `key:value` line, in file order */
  fields: [string, string][];
  get(key: string): string | undefined;
  roast: KproKnot[];
  fan: KproKnot[];
}

export interface KproExport {
  text: string;
  filename: string;
  /** true when the curve is the model-built target, not a stored one */
  synthetic: boolean;
  /** knots in the roast curve */
  points: number;
  mime: string;
}

/** The 54 keys of a Kaffelogic core profile (schema 1.4), in file order. `roast_profile` and `fan_profile` come last. */
export const KPRO_KEYS = [
  "profile_short_name", "profile_designer", "profile_description", "profile_schema_version", "emulation_mode", "recommended_level",
  "expect_fc", "expect_colrchange", "preheat_power", "preheat_nominal_temperature", "preheat_min_power_offset", "preheat_min_time",
  "preheat_max_time", "preheat_check_gradient_time", "preheat_target_in_future", "preheat_mode", "preheat_end_detection_count",
  "preheat_temperature_proximity", "roast_required_power", "roast_min_desired_rate_of_rise", "roast_target_in_future",
  "roast_use_prediction_method", "roast_target_timeshift", "roast_end_by_time_ratio", "roast_PID_Kp", "roast_PID_Ki", "roast_PID_Kd",
  "roast_PID_min_i", "roast_PID_max_i", "roast_PID_iLimitApplyAtZero", "roast_PID_differentialOnError",
  "specific_heat_adj_upper_temperature_limit", "specific_heat_adj_lower_temperature_limit", "specific_heat_adj_multiplier_Kp",
  "specific_heat_adj_multiplier_Kd", "zone1_time_start", "zone1_time_end", "zone1_multiplier_Kp", "zone1_multiplier_Kd", "zone1_boost",
  "zone2_time_start", "zone2_time_end", "zone2_multiplier_Kp", "zone2_multiplier_Kd", "zone2_boost", "corner1_time_start",
  "corner1_time_end", "cooldown_hi_speed", "cooldown_lo_speed", "cooldown_lo_temperature", "roast_levels", "profile_modified",
  "roast_profile", "fan_profile",
] as const;

/** The Nano's bean probe starts near room temperature; real core profiles start at 18-26 °C. */
export const KPRO_START_C = 25;
/** Real core profiles run their fan between about 13,200 and 15,400 rpm. These are the defaults the writer uses (Cupping profile). */
export const KPRO_FAN_START_RPM = 14700;
export const KPRO_FAN_END_RPM = 13200;
const SCHEMA = "1.4";
const MAX_KNOTS = 10;

const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
const num = (n: number) => String(r4(n));
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/* ------------------------------------------------------------------ curves */

/** `t,T,lt,lT,rt,rT,...` -> knots. Throws unless the list is a whole number of knots. */
export function parseKproCurve(s: string): KproKnot[] {
  const n = s.split(",").map((x) => Number(x.trim()));
  if (n.length === 0 || n.length % 6 !== 0 || n.some((x) => !Number.isFinite(x))) throw new Error("a .kpro curve is a list of 6-number knots");
  const out: KproKnot[] = [];
  for (let i = 0; i < n.length; i += 6) out.push({ pos: { t: n[i], T: n[i + 1] }, left: { t: n[i + 2], T: n[i + 3] }, right: { t: n[i + 4], T: n[i + 5] } });
  return out;
}

/** knots -> text. The first knot's left handle and the last knot's right handle are written as 0,0, as Studio does. */
export function formatKproCurve(knots: KproKnot[]): string {
  const out: string[] = [];
  knots.forEach((k, i) => {
    const first = i === 0, last = i === knots.length - 1;
    out.push(num(k.pos.t), num(k.pos.T), first ? "0" : num(k.left.t), first ? "0.0" : num(k.left.T), last ? "0" : num(k.right.t), last ? "0.0" : num(k.right.T));
  });
  return out.join(",");
}

/** A rising curve through the given (t,T) points as a chain of cubic Bézier segments: handles at a third of each gap, slopes from a
 *  monotone (Fritsch–Carlson) fit so the curve never overshoots a knot. Times must be strictly increasing. */
export function smoothKnots(pts: KproPoint[]): KproKnot[] {
  const n = pts.length;
  if (n < 2) throw new Error("a curve needs at least two points");
  const h = pts.slice(1).map((p, i) => p.t - pts[i].t);
  if (h.some((x) => !(x > 0))) throw new Error("curve times must be strictly increasing");
  const d = pts.slice(1).map((p, i) => (p.T - pts[i].T) / h[i]);
  const m: number[] = new Array(n);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
  }
  return pts.map((p, i) => ({
    pos: { t: r4(p.t), T: r4(p.T) },
    left: i === 0 ? { t: 0, T: 0 } : { t: r4(p.t - h[i - 1] / 3), T: r4(p.T - (m[i] * h[i - 1]) / 3) },
    right: i === n - 1 ? { t: 0, T: 0 } : { t: r4(p.t + h[i] / 3), T: r4(p.T + (m[i] * h[i]) / 3) },
  }));
}

/** The fan plan: a gentle slide from the start rpm to the end rpm over the roast, in the same knot encoding. */
export function defaultFanKnots(durationS: number): KproKnot[] {
  const d = Math.max(60, Math.round(durationS));
  return smoothKnots([{ t: 0, T: KPRO_FAN_START_RPM }, { t: d * 0.5, T: (KPRO_FAN_START_RPM + KPRO_FAN_END_RPM) / 2 }, { t: d, T: KPRO_FAN_END_RPM }]);
}

/** Temperature on a knot chain at time t (the Bézier x-axis is solved by bisection). */
export function kproTempAt(knots: KproKnot[], t: number): number {
  if (knots.length === 0) return 0;
  if (t <= knots[0].pos.t) return knots[0].pos.T;
  for (let i = 0; i < knots.length - 1; i++) {
    const a = knots[i], b = knots[i + 1];
    if (t > b.pos.t) continue;
    const bez = (p0: number, p1: number, p2: number, p3: number, u: number) => { const s = 1 - u; return s * s * s * p0 + 3 * u * s * s * p1 + 3 * u * u * s * p2 + u * u * u * p3; };
    let lo = 0, hi = 1;
    for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (bez(a.pos.t, a.right.t, b.left.t, b.pos.t, mid) < t) lo = mid; else hi = mid; }
    return bez(a.pos.T, a.right.T, b.left.T, b.pos.T, (lo + hi) / 2);
  }
  return knots[knots.length - 1].pos.T;
}

/* ------------------------------------------------------------------ parse */

/** Parse a `.kpro` (also reads the CRLF files some Windows downloads carry). */
export function parseKpro(text: string): ParsedKpro {
  const fields: [string, string][] = [];
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const i = raw.indexOf(":");
    if (i > 0) fields.push([raw.slice(0, i), raw.slice(i + 1)]);
  }
  const map = new Map(fields);
  const rp = map.get("roast_profile"), fp = map.get("fan_profile");
  if (rp === undefined || fp === undefined) throw new Error("not a .kpro: roast_profile or fan_profile is missing");
  return { fields, get: (k) => map.get(k), roast: parseKproCurve(rp), fan: parseKproCurve(fp) };
}

/* ------------------------------------------------------------------ build */

interface KeyPoints { pts: KproPoint[]; synthetic: boolean; fcT?: number; fcC?: number; dryC?: number; durationS: number; dropC: number }

/** Key points of the target curve: start at room temperature, then the milestones (or the stored curve after its turning point). */
export function kproKeyPoints(v: ExportVersion): KeyPoints {
  const stored = (v.curve?.length ?? 0) >= 2 ? [...v.curve!].sort((a, b) => a.t - b.t) : null;
  if (stored) {
    const t0 = stored[0].t;
    const pts0: ExportCurvePoint[] = stored.map((p) => ({ t: p.t - t0, temp: p.temp }));
    const half = Math.max(1, Math.floor(pts0.length / 2));
    let tp = 0;
    for (let i = 1; i < half; i++) if (pts0[i].temp < pts0[tp].temp) tp = i;
    const after = pts0.slice(tp);
    const want = Math.min(MAX_KNOTS - 1, after.length);
    const picked: ExportCurvePoint[] = [];
    for (let k = 0; k < want; k++) picked.push(after[Math.round((k * (after.length - 1)) / Math.max(1, want - 1))]);
    const pts: KproPoint[] = [{ t: 0, T: KPRO_START_C }];
    let last = KPRO_START_C;
    for (const p of picked) {
      if (p.t <= pts[pts.length - 1].t) continue;
      last = Math.max(last, p.temp); // a roast only rises on the Nano's bean probe
      pts.push({ t: p.t, T: last });
    }
    const end = pts[pts.length - 1];
    if (pts.length < 2 || end.t <= 0) throw new Error("this version's stored curve is too short to export");
    return { pts, synthetic: false, durationS: end.t, dropC: end.T };
  }
  const { ms } = targetCurve(v.charge_temp_c!, v.drop_temp_c!, v.duration_s!, v.dtr ?? 20);
  const dur = Math.max(60, Math.round(v.duration_s!));
  const pts: KproPoint[] = [{ t: 0, T: KPRO_START_C }, { t: ms.tpT, T: ms.tpC }, { t: ms.dryT, T: ms.dryC }, { t: ms.fcT, T: ms.fcC }, { t: dur, T: v.drop_temp_c! }];
  return { pts, synthetic: true, fcT: ms.fcT, fcC: ms.fcC, dryC: ms.dryC, durationS: dur, dropC: v.drop_temp_c! };
}

/** Roast levels: seven rising end temperatures centred on the drop, as in community profiles built around one end point. */
export function kproRoastLevels(dropC: number): number[] {
  return [-6, -4, -2, 0, 2, 4, 6].map((d) => Math.round((dropC + d) * 10) / 10);
}

const clean = (s: string) => s.replace(/[\r\n\t\v]+/g, " ").replace(/\s+/g, " ").trim();
const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "roast";
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

export function kproFilename(v: Pick<ExportVersion, "recipeName" | "version" | "hash">): string {
  const h = (v.hash ?? "").replace(/^0x/, "").slice(0, 8);
  return `${slug(v.recipeName)}-v${v.version}${h ? `-${h}` : ""}.kpro`;
}

/** Studio's modified stamp: DD/MM/YYYY HH:MM:SS UTC. */
export function kproStamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} UTC`;
}

export function canExportKpro(v: Pick<ExportVersion, "charge_temp_c" | "drop_temp_c" | "duration_s" | "curve">): boolean {
  return (v.curve?.length ?? 0) >= 2 || (v.charge_temp_c != null && v.drop_temp_c != null && v.duration_s != null && v.duration_s > 0);
}

export function buildKpro(v: ExportVersion, now: Date = new Date()): KproExport {
  if (!canExportKpro(v)) throw new Error("this version has no curve and no charge / drop / time to build one from");
  const kp = kproKeyPoints(v);
  const roast = smoothKnots(kp.pts);
  const fan = defaultFanKnots(kp.durationS);
  const hash8 = (v.hash ?? "").replace(/^0x/, "").slice(0, 8);
  const lines = [
    `AUCTUM Flavor Foundry export: ${clean(v.recipeName)} V${v.version}${hash8 ? ` (${hash8})` : ""}`,
    v.protocolLabel ? `Fermentation protocol: ${clean(v.protocolLabel)}` : "",
    kp.synthetic
      ? `TARGET curve built from charge ${v.charge_temp_c} C, drop ${v.drop_temp_c} C, ${mmss(kp.durationS)}, DTR ${v.dtr ?? 20}%. A plan to roast toward, not a measured roast.`
      : "Curve: bean temperature stored with this roast version, rebased to start at room temperature.",
    "Check the curve and the fan profile for your batch size in Kaffelogic Studio and roast a test batch first. Fan values are the Cupping profile defaults.",
    v.notes ? clean(v.notes) : "",
  ].filter(Boolean);
  const name = clean(`${v.recipeName} V${v.version}`).replace(/:/g, "-").slice(0, 40);
  const value: Record<string, string> = {
    profile_short_name: name,
    profile_designer: "AUCTUM Flavor Foundry",
    profile_description: lines.join("\\v").replace(/:/g, " -"),
    profile_schema_version: SCHEMA,
    emulation_mode: "0.0",
    recommended_level: "4.0",
    expect_fc: kp.fcC != null ? kp.fcC.toFixed(1) : "0.0",
    expect_colrchange: kp.dryC != null ? kp.dryC.toFixed(1) : "0.0",
    preheat_power: "1050",
    preheat_nominal_temperature: "240",
    preheat_min_power_offset: "10",
    preheat_min_time: "20.0",
    preheat_max_time: "45.0",
    preheat_check_gradient_time: "30.0",
    preheat_target_in_future: "15.0",
    preheat_mode: "5",
    preheat_end_detection_count: "5",
    preheat_temperature_proximity: "8.5",
    roast_required_power: "1200",
    roast_min_desired_rate_of_rise: "2.8",
    roast_target_in_future: "25.0",
    roast_use_prediction_method: "1",
    roast_target_timeshift: "1.0",
    roast_end_by_time_ratio: "1",
    roast_PID_Kp: "0.7172",
    roast_PID_Ki: "0",
    roast_PID_Kd: "3.55",
    roast_PID_min_i: "0",
    roast_PID_max_i: "0",
    roast_PID_iLimitApplyAtZero: "1",
    roast_PID_differentialOnError: "1",
    specific_heat_adj_upper_temperature_limit: "180",
    specific_heat_adj_lower_temperature_limit: "80",
    specific_heat_adj_multiplier_Kp: "2.1",
    specific_heat_adj_multiplier_Kd: "4",
    zone1_time_start: "0.0",
    zone1_time_end: "0.0",
    zone1_multiplier_Kp: "1",
    zone1_multiplier_Kd: "1",
    zone1_boost: "0",
    zone2_time_start: "0.0",
    zone2_time_end: "0.0",
    zone2_multiplier_Kp: "1",
    zone2_multiplier_Kd: "1",
    zone2_boost: "0",
    corner1_time_start: "0.0",
    corner1_time_end: "0.0",
    cooldown_hi_speed: "17000",
    cooldown_lo_speed: "15000",
    cooldown_lo_temperature: "100",
    roast_levels: kproRoastLevels(clamp(kp.dropC, 100, 240)).join(","),
    profile_modified: kproStamp(now),
    roast_profile: formatKproCurve(roast),
    fan_profile: formatKproCurve(fan),
  };
  const text = KPRO_KEYS.map((k) => `${k}:${value[k]}`).join("\n") + "\n";
  return { text, filename: kproFilename(v), synthetic: kp.synthetic, points: roast.length, mime: "text/plain" };
}
