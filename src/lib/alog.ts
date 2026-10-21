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
 */

type Py = string | number | boolean | null | Py[] | { [k: string]: Py };

/** Minimal Python-literal parser (dict/list/tuple/str/num/bool/None). */
export function parsePythonLiteral(src: string): Py {
  let i = 0;
  const ws = () => {
    while (i < src.length && /\s/.test(src[i])) i++;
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
    if (src.startsWith("nan", i)) {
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
  let raw: Py;
  try {
    raw = JSON.parse(text) as Py;
  } catch {
    raw = parsePythonLiteral(text.trim());
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("not an Artisan profile (expected a dict)");
  const d = raw as { [k: string]: Py };
  const timex = (d.timex as number[] | undefined) ?? [];
  const temp1 = (d.temp1 as (number | null)[] | undefined) ?? [];
  const temp2 = (d.temp2 as (number | null)[] | undefined) ?? [];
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
  const at = (idx: number | undefined) =>
    idx && idx > 0 && typeof temp2[idx] === "number"
      ? { t: round1((timex[idx] ?? 0) - t0), temp: round1(toC(temp2[idx] as number, mode)) }
      : null;

  // turning point — BT minimum within the first 3 minutes after CHARGE
  let tp: { t: number; temp: number } | null = null;
  for (const p of bt) {
    if (p.t > 180) break;
    if (!tp || p.temp < tp.temp) tp = p;
  }

  const drop = at(dropIdx);
  const fcs = at(ti[2]);
  const durationS = drop ? drop.t : bt.length ? bt[bt.length - 1].t : null;
  const chargeTempC = typeof temp2[chargeIdx] === "number" ? round1(toC(temp2[chargeIdx] as number, mode)) : null;

  const w = d.weight as [number, number, string] | undefined;
  const weightIn = w && typeof w[0] === "number" && w[0] > 0 ? w[0] : null;
  const weightOut = w && typeof w[1] === "number" && w[1] > 0 ? w[1] : null;

  return {
    title: typeof d.title === "string" && d.title ? d.title : "Untitled roast",
    roastDate: typeof d.roastdate === "string" ? d.roastdate : null,
    mode,
    beans: typeof d.beans === "string" && d.beans ? d.beans : null,
    weightIn,
    weightOut,
    weightUnit: w && typeof w[2] === "string" ? w[2] : null,
    bt,
    et,
    milestones: { chargeTempC, turningPoint: tp, dryEnd: at(ti[1]), fcStart: fcs, drop },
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
