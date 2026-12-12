/**
 * Artisan roast-profile reader (artisan-roaster-scope/artisan `.alog`).
 *
 * Artisan writes `.alog` files as a Python literal — `repr()` of a dict with
 * single-quoted strings, True/False/None, tuples and u'' prefixes. Newer
 * builds can also emit JSON. We integrate through the file format (never by
 * linking AGPL code): parse either flavour, then derive the roast milestones
 * Artisan itself computes from `timeindex`:
 *
 *   timeindex = [CHARGE, DRY END, FC START, FC END, SC START, SC END, DROP, COOL]
 *   temp1 = ET (environment), temp2 = BT (bean), timex = seconds
 *
 * When `timeindex` is missing or an event is unset (0), the `computed` block
 * Artisan writes on save (CHARGE_BT, TP_time/TP_BT, DRY_time/DRY_BT,
 * FCs_time/FCs_BT, DROP_time/DROP_BT — times in seconds from CHARGE) is used.
 */

type Py = string | number | boolean | null | Py[] | { [k: string]: Py };

/** Minimal Python-literal parser (dict/list/tuple/str/num/bool/None). */
export function parsePythonLiteral(src: string): Py {
  let i = 0;
  const ws = () => {
    for (;;) {
      while (i < src.length && /\s/.test(src[i])) i++;
      if (src[i] !== "#") return;
      while (i < src.length && src[i] !== "\n") i++; // python comment
    }
  };
  const fail = (msg: string): never => {
    throw new Error(`.alog parse error at ${i}: ${msg}`);
  };

  function value(): Py {
    ws();
    const c = src[i];
    if (c === "{") return dict();
    if (c === "[" || c === "(") return list(c === "[" ? "]" : ")");
    if (c === "'" || c === '"') return str();
    if ((c === "u" || c === "b" || c === "r") && (src[i + 1] === "'" || src[i + 1] === '"')) {
      i++;
      return str();
    }
    if (src.startsWith("True", i)) {
      i += 4;
      return true;
    }
    if (src.startsWith("False", i)) {
      i += 5;
      return false;
    }
    if (src.startsWith("None", i)) {
      i += 4;
      return null;
    }
    if (src.startsWith("nan", i) || src.startsWith("NaN", i)) {
      i += 3;
      return null;
    }
    if (src.startsWith("-inf", i) || src.startsWith("inf", i)) {
      i += src[i] === "-" ? 4 : 3;
      return null;
    }
    const m = /^-?\d+(\.\d+)?([eE][-+]?\d+)?L?/.exec(src.slice(i, i + 40));
    if (m) {
      i += m[0].length;
      return Number(m[0].replace(/L$/, ""));
    }
    return fail(`unexpected ${JSON.stringify(c)}`);
  }

  function str(): string {
    const q = src[i++];
    let out = "";
    while (i < src.length && src[i] !== q) {
      if (src[i] === "\\") {
        const n = src[i + 1];
        const map: Record<string, string> = { n: "\n", t: "\t", r: "\r", "\\": "\\", "'": "'", '"': '"' };
        if (n === "u" || n === "x") {
          const len = n === "u" ? 4 : 2;
          out += String.fromCharCode(parseInt(src.slice(i + 2, i + 2 + len), 16));
          i += 2 + len;
          continue;
        }
        out += map[n] ?? n;
        i += 2;
        continue;
      }
      out += src[i++];
    }
    if (src[i] !== q) fail("unterminated string");
    i++;
    return out;
  }

  function list(close: string): Py[] {
    i++;
    const out: Py[] = [];
    ws();
    while (src[i] !== close) {
      out.push(value());
      ws();
      if (src[i] === ",") {
        i++;
        ws();
      } else if (src[i] !== close) fail(`expected , or ${close}`);
    }
    i++;
    return out;
  }

  function dict(): { [k: string]: Py } {
    i++;
    const out: { [k: string]: Py } = {};
    ws();
    while (src[i] !== "}") {
      const k = value();
      ws();
      if (src[i] !== ":") fail("expected :");
      i++;
      out[String(k)] = value();
      ws();
      if (src[i] === ",") {
        i++;
        ws();
      } else if (src[i] !== "}") fail("expected , or }");
    }
    i++;
    return out;
  }

  const v = value();
  ws();
  if (i < src.length) fail("trailing content after the profile");
  return v;
}

export interface RoastProfile {
  title: string;
  roastDate: string | null;
  mode: "C" | "F";
  beans: string | null;
  weightIn: number | null;
  weightOut: number | null;
  weightUnit: string | null;
  roasterType: string | null;
  operator: string | null;
  /** roasting notes + cupping notes as written in Artisan */
  notes: string | null;
  /** Artisan version that wrote the file, if present */
  artisanVersion: string | null;
  /** seconds from CHARGE, bean temp °C */
  bt: { t: number; temp: number }[];
  et: { t: number; temp: number }[];
  milestones: {
    chargeTempC: number | null;
    turningPoint: { t: number; temp: number } | null;
    dryEnd: { t: number; temp: number } | null;
    fcStart: { t: number; temp: number } | null;
    drop: { t: number; temp: number } | null;
  };
  durationS: number | null;
  /** development time ratio — (DROP − FCs) / DROP, % */
  dtrPct: number | null;
  /** weight loss %, if weights present */
  weightLossPct: number | null;
  /** mean bean-temp rate of rise, °C/min, CHARGE → DROP */
  meanRoR: number | null;
}

const toC = (v: number, mode: "C" | "F") => (mode === "F" ? ((v - 32) * 5) / 9 : v);
const round1 = (v: number) => Math.round(v * 10) / 10;

/** Parse an `.alog` (Python literal or JSON) into a normalised roast profile. */
export function readAlog(text: string): RoastProfile {
  const src = text.replace(/^\uFEFF/, "").trim();
  if (!src) throw new Error("file is empty");
  let raw: Py;
  try {
    raw = JSON.parse(src) as Py;
  } catch {
    raw = parsePythonLiteral(src);
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("not an Artisan profile (expected a dict)");
  const d = raw as { [k: string]: Py };
  const nums = (v: Py | undefined) => (Array.isArray(v) ? v.map((x) => (typeof x === "number" && Number.isFinite(x) ? x : null)) : []);
  const timex = nums(d.timex).map((t) => t ?? 0);
  const temp1 = nums(d.temp1);
  const temp2 = nums(d.temp2);
  if (!timex.length || !temp2.length) throw new Error("profile has no timex / temp2 (bean temperature) series");
  const mode: "C" | "F" = d.mode === "F" ? "F" : "C";
  const ti = ((d.timeindex as number[] | undefined) ?? []).map((v) => Number(v) || 0);
  const chargeIdx = ti[0] ?? 0;
  const dropIdx = ti[6] && ti[6] > 0 ? ti[6] : timex.length - 1;
  const t0 = timex[chargeIdx] ?? 0;

  const series = (temps: (number | null)[]) =>
    timex
      .map((t, idx) => ({ idx, t: round1(t - t0), v: temps[idx] }))
      .filter((p) => p.idx >= chargeIdx && p.idx <= dropIdx && typeof p.v === "number" && (p.v as number) > -1)
      .map((p) => ({ t: p.t, temp: round1(toC(p.v as number, mode)) }));

  const bt = series(temp2);
  const et = series(temp1);
  const comp = d.computed && typeof d.computed === "object" && !Array.isArray(d.computed) ? (d.computed as { [k: string]: Py }) : {};
  const cnum = (k: string) => (typeof comp[k] === "number" && Number.isFinite(comp[k] as number) && (comp[k] as number) > 0 ? (comp[k] as number) : null);
  const at = (idx: number | undefined) =>
    idx && idx > 0 && typeof temp2[idx] === "number"
      ? { t: round1((timex[idx] ?? 0) - t0), temp: round1(toC(temp2[idx] as number, mode)) }
      : null;
  /** event from timeindex, else from Artisan's computed block (`<EV>_time` s from CHARGE, `<EV>_BT`). */
  const ev = (idx: number | undefined, key: string) => {
    const fromIdx = at(idx);
    if (fromIdx) return fromIdx;
    const t = cnum(`${key}_time`);
    const temp = cnum(`${key}_BT`);
    return t != null && temp != null ? { t: round1(t), temp: round1(toC(temp, mode)) } : null;
  };

  // turning point — BT minimum within the first 3 minutes after CHARGE
  let tp: { t: number; temp: number } | null = null;
  for (const p of bt) {
    if (p.t > 180) break;
    if (!tp || p.temp < tp.temp) tp = p;
  }

  const hasDropIdx = !!(ti[6] && ti[6] > 0);
  const drop = hasDropIdx ? at(dropIdx) : ev(undefined, "DROP") ?? at(dropIdx);
  const fcs = ev(ti[2], "FCs");
  const durationS = drop ? drop.t : bt.length ? bt[bt.length - 1].t : null;
  const chargeTempC =
    typeof temp2[chargeIdx] === "number" && (temp2[chargeIdx] as number) > -1
      ? round1(toC(temp2[chargeIdx] as number, mode))
      : cnum("CHARGE_BT") != null
        ? round1(toC(cnum("CHARGE_BT")!, mode))
        : null;
  const compTp = cnum("TP_time") != null && cnum("TP_BT") != null ? { t: round1(cnum("TP_time")!), temp: round1(toC(cnum("TP_BT")!, mode)) } : null;
  if (compTp) tp = compTp;

  const w = Array.isArray(d.weight) ? (d.weight as [number, number, string]) : undefined;
  const str = (v: Py | undefined) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const notes = [str(d.roastingnotes), str(d.cuppingnotes) && `Cupping: ${str(d.cuppingnotes)}`].filter(Boolean).join("\n") || null;
  const weightIn = w && typeof w[0] === "number" && w[0] > 0 ? w[0] : null;
  const weightOut = w && typeof w[1] === "number" && w[1] > 0 ? w[1] : null;

  return {
    title: typeof d.title === "string" && d.title ? d.title : "Untitled roast",
    roastDate: str(d.roastisodate) ?? str(d.roastdate),
    mode,
    beans: typeof d.beans === "string" && d.beans ? d.beans : null,
    weightIn,
    weightOut,
    weightUnit: w && typeof w[2] === "string" ? w[2] : null,
    roasterType: str(d.roastertype),
    operator: str(d.operator),
    notes,
    artisanVersion: str(d.version),
    bt,
    et,
    milestones: { chargeTempC, turningPoint: tp, dryEnd: ev(ti[1], "DRY"), fcStart: fcs, drop },
    durationS,
    dtrPct: fcs && drop && drop.t > 0 ? round1(((drop.t - fcs.t) / drop.t) * 100) : null,
    weightLossPct: weightIn && weightOut ? round1(((weightIn - weightOut) / weightIn) * 100) : null,
    meanRoR: tp && drop && drop.t > tp.t ? round1(((drop.temp - tp.temp) / (drop.t - tp.t)) * 60) : null,
  };
}

/** Down-sample a curve to ≤ n points for storage (keeps first & last). */
export function sampleCurve(curve: { t: number; temp: number }[], n = 40): { t: number; temp: number }[] {
  if (curve.length <= n) return curve;
  const step = (curve.length - 1) / (n - 1);
  return Array.from({ length: n }, (_, k) => curve[Math.round(k * step)]);
}
