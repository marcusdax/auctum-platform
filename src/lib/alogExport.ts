/**
 * Roast-profile EXPORT to roasting machines / logging software — the write side of src/lib/alog.ts.
 *
 * Artisan (artisan-roaster-scope/artisan) is the one target enabled now: we write an `.alog` — a Python-literal dict, the
 * same shape Artisan saves and its device importers (e.g. IKAWA) build — which Artisan opens with File → Open, or loads as a
 * background reference with Roast → Background → Load, to roast against.
 *
 * What the file contains:
 *   - a stored curve (AUCTUM keeps ≤ 48 bean-temperature points per roast version) when the version has one, else
 *   - a TARGET curve built from the version's own charge / drop / time / DTR: straight segments through charge → turning point →
 *     dry end → first crack → drop on a 1-second grid. It is a plan to roast toward, not a measured roast, and the file says so.
 *   - timex (s), temp2 (bean temperature, °C), temp1 (environment temperature) as -1 placeholders — Artisan, like our reader,
 *     treats -1 as "no reading" — plus timeindex [CHARGE, DRY END, FC START, 0, 0, 0, DROP, 0] and the `computed` block.
 *
 * Kaffelogic Studio (.kpro) is live too (src/lib/kproExport.ts, built and tested against real Kaffelogic core profiles).
 * Aillio RoasTime stays COMING SOON: it has no documented, portable profile file (see docs/machine-exports.md).
 *
 * Pure: returns text and a filename; the browser download is in the UI.
 */

import { buildKpro } from "./kproExport.ts";

export interface ExportTarget {
  key: "artisan" | "kaffelogic" | "aillio";
  label: string;
  ext: string;
  enabled: boolean;
  /** one line shown under the drop-down */
  blurb: string;
}

export const EXPORT_TARGETS: ExportTarget[] = [
  { key: "artisan", label: "Artisan", ext: ".alog", enabled: true, blurb: "Opens in Artisan (File → Open) or loads as a background reference (Roast → Background → Load)." },
  { key: "kaffelogic", label: "Kaffelogic Studio", ext: ".kpro", enabled: true, blurb: "Opens in Kaffelogic Studio (File → Open) for the Nano 7. A target curve with default fan settings: check both in Studio and roast a test batch first." },
  { key: "aillio", label: "Aillio RoasTime", ext: "", enabled: false, blurb: "Coming soon — RoasTime has no documented profile file to write. Export to Artisan instead (Artisan reads Aillio Bullet logs and drives the Bullet)." },
];

export interface ExportCurvePoint { t: number; temp: number }

export interface ExportVersion {
  recipeName: string;
  version: number;
  charge_temp_c: number | null;
  drop_temp_c: number | null;
  duration_s: number | null;
  curve: ExportCurvePoint[] | null;
  notes: string | null;
  hash: string | null;
  /** development time ratio, % of the roast after first crack; defaults to 20 */
  dtr?: number | null;
  /** e.g. "Process · Natural Gesha V2" — recorded in the roasting notes */
  protocolLabel?: string | null;
}

export interface AlogExport {
  text: string;
  filename: string;
  /** true when the curve is the model-built target, not a stored one */
  synthetic: boolean;
  points: number;
  mime: string;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

interface Milestones { tpT: number; tpC: number; dryT: number; dryC: number; fcT: number; fcC: number }

/** Target curve on a 1-second grid, and the milestone times used (whole seconds). */
export function targetCurve(chargeC: number, dropC: number, durationS: number, dtrPct = 20): { curve: ExportCurvePoint[]; ms: Milestones } {
  const dur = Math.max(60, Math.round(durationS));
  const tpT = Math.round(clamp(dur * 0.1, 45, 120));
  const tpC = round1(Math.max(70, Math.min(chargeC - 40, chargeC * 0.47)));
  const dryT = Math.round(dur * 0.4);
  const dryC = round1(Math.min(150, dropC - 30));
  const fcT = clamp(Math.round(dur * (1 - dtrPct / 100)), dryT + 1, dur - 1);
  const fcC = round1(clamp(dropC - 12, dryC + 5, dropC - 1));
  const keys: [number, number][] = [[0, chargeC], [tpT, tpC], [dryT, dryC], [fcT, fcC], [dur, dropC]];
  const curve: ExportCurvePoint[] = [];
  for (let k = 0; k < keys.length - 1; k++) {
    const [t0, c0] = keys[k];
    const [t1, c1] = keys[k + 1];
    for (let t = t0; t < t1; t++) curve.push({ t, temp: round1(c0 + ((c1 - c0) * (t - t0)) / (t1 - t0)) });
  }
  curve.push({ t: dur, temp: round1(dropC) });
  return { curve, ms: { tpT, tpC, dryT, dryC, fcT, fcC } };
}

/* ------------------------------------------------------------------ Python literal writer */

export function pyLiteral(v: unknown): string {
  if (v === null || v === undefined) return "None";
  if (typeof v === "boolean") return v ? "True" : "False";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "None";
  if (typeof v === "string") {
    const body = v.replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\r?\n/g, "\\n");
    return `'${body}'`;
  }
  if (Array.isArray(v)) return `[${v.map(pyLiteral).join(", ")}]`;
  if (typeof v === "object") return `{${Object.entries(v as Record<string, unknown>).map(([k, x]) => `${pyLiteral(k)}: ${pyLiteral(x)}`).join(", ")}}`;
  return "None";
}

const slug = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "roast";

export function alogFilename(v: Pick<ExportVersion, "recipeName" | "version" | "hash">): string {
  const h = (v.hash ?? "").replace(/^0x/, "").slice(0, 8);
  return `${slug(v.recipeName)}-v${v.version}${h ? `-${h}` : ""}.alog`;
}

/** Whether a version has enough to export (a stored curve, or charge + drop + time). */
export function canExport(v: Pick<ExportVersion, "charge_temp_c" | "drop_temp_c" | "duration_s" | "curve">): boolean {
  return (v.curve?.length ?? 0) >= 2 || (v.charge_temp_c != null && v.drop_temp_c != null && v.duration_s != null && v.duration_s > 0);
}

export function buildAlog(v: ExportVersion): AlogExport {
  if (!canExport(v)) throw new Error("this version has no curve and no charge / drop / time to build one from");
  const stored = (v.curve?.length ?? 0) >= 2 ? v.curve! : null;
  let timex: number[];
  let bt: number[];
  const computed: Record<string, number> = {};
  let timeindex: number[];
  if (stored) {
    const t0 = stored[0].t;
    timex = stored.map((p) => round1(p.t - t0));
    bt = stored.map((p) => round1(p.temp));
    timeindex = [0, 0, 0, 0, 0, 0, stored.length - 1, 0];
    computed.CHARGE_BT = bt[0];
    computed.DROP_time = timex[timex.length - 1];
    computed.DROP_BT = bt[bt.length - 1];
  } else {
    const { curve, ms } = targetCurve(v.charge_temp_c!, v.drop_temp_c!, v.duration_s!, v.dtr ?? 20);
    timex = curve.map((p) => p.t);
    bt = curve.map((p) => p.temp);
    timeindex = [0, ms.dryT, ms.fcT, 0, 0, 0, curve.length - 1, 0];
    Object.assign(computed, {
      CHARGE_BT: bt[0], TP_time: ms.tpT, TP_BT: ms.tpC, DRY_time: ms.dryT, DRY_BT: ms.dryC,
      FCs_time: ms.fcT, FCs_BT: ms.fcC, DROP_time: timex[timex.length - 1], DROP_BT: bt[bt.length - 1],
    });
  }
  const hash8 = (v.hash ?? "").replace(/^0x/, "").slice(0, 8);
  const note = [
    `AUCTUM Flavor Foundry export — ${v.recipeName} V${v.version}${hash8 ? ` (${hash8})` : ""}`,
    v.protocolLabel ? `Fermentation protocol: ${v.protocolLabel}` : null,
    stored ? "Curve: bean temperature as stored with this roast version." : "Curve: TARGET — straight segments through the version's charge, drop, time and DTR. A plan to roast toward, not a measured roast.",
    v.notes ?? null,
  ].filter(Boolean).join("\n");
  const profile = {
    mode: "C",
    title: `${v.recipeName} V${v.version}`,
    roastingnotes: note,
    timex,
    temp1: timex.map(() => -1),
    temp2: bt,
    timeindex,
    computed,
  };
  return { text: pyLiteral(profile), filename: alogFilename(v), synthetic: !stored, points: timex.length, mime: "application/octet-stream" };
}

/** Dispatch by drop-down key. Targets that are not enabled throw, so a stale UI state cannot produce a bogus file. */
export function exportFor(target: ExportTarget["key"], v: ExportVersion): AlogExport {
  const t = EXPORT_TARGETS.find((x) => x.key === target);
  if (!t?.enabled) throw new Error(`${t?.label ?? target} export is coming soon. Export to Artisan instead.`);
  if (target === "kaffelogic") return buildKpro(v);
  return buildAlog(v);
}

/** ExportVersion from a recipe_versions row (any shape: Foundry v1/v2, Artisan import, hand-entered). DTR comes from the Foundry roast dials when present. */
export function toExportVersion(
  row: { version: number; charge_temp_c: number | null; drop_temp_c: number | null; duration_s: number | null; curve: ExportCurvePoint[] | null; notes: string | null; hash: string | null; foundry?: unknown },
  recipeName: string,
  protocolLabel?: string | null,
): ExportVersion {
  const f = row.foundry as { dials?: Record<string, unknown> } | null | undefined;
  const dtr = f && typeof f === "object" && f.dials && typeof f.dials.dtr === "number" ? f.dials.dtr : null;
  return { recipeName, version: row.version, charge_temp_c: row.charge_temp_c, drop_temp_c: row.drop_temp_c, duration_s: row.duration_s, curve: row.curve, notes: row.notes, hash: row.hash, dtr, protocolLabel: protocolLabel ?? null };
}
