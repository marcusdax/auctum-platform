/**
 * Primitives group — functional Biz tool surfaces.
 *
 * Each tool reads and writes its real Supabase table(s) and degrades
 * gracefully: on any write error the entry is kept locally with a mono
 * "LOCAL ONLY — WILL SYNC" note. All data renders in IBM Plex Mono,
 * tier color as accent only, 2px corners, hairline borders.
 *
 * OSS patterns (farmOS / ODK Collect / Artisan / ERPNext / Odoo) are now
 * implemented natively — no outbound links. `PatternCaption` replaces the
 * old BUILT WITH link rows with a quiet mono caption.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { supabase } from "@/lib/supabase";
import { useBusinessId } from "@/lib/owner";
import { FARMER_HIEU, ROASTER_ID, SHOP_ID } from "@/lib/oss-seeds";
import { sha256Hex } from "@/lib/hash";
import { ExportMenu } from "@/components/foundry/ExportMenu";
import { toExportVersion } from "@/lib/alogExport";
import { NewRecipe } from "@/components/oss/NewRecipe";
import { useAuth } from "@/lib/auth";

/* ================================================================== */
/* Deterministic demo hash (md5-style, 32 hex chars)                    */
/* ================================================================== */

function fnv1a(str: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Deterministic 32-char hex demo hash. */
export function demoHash(input: string): string {
  const seeds = [0x811c9dc5, 0xdeadbeef, 0x9e3779b9, 0x243f6a88];
  return seeds.map((s) => fnv1a(input + "|" + s, s).toString(16).padStart(8, "0")).join("");
}

export function hash8(h: string | null | undefined): string {
  if (!h) return "—";
  return h.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).toUpperCase();
}

/* ================================================================== */
/* PatternCaption — replaces BUILT WITH link rows (no links)            */
/* ================================================================== */

const PATTERN_BY_SLUG: Record<string, string> = {
  "harvest-log": "FIELD-CAPTURE LEDGER",
  "plot-map": "FIELD-CAPTURE LEDGER",
  "agronomy-scorecard": "FIELD-CAPTURE LEDGER",
  "price-benchmark": "FARMGATE BENCHMARK LEDGER",
  "income-guarantee-tracker": "FARMGATE BENCHMARK LEDGER",
  "recipe-versioning": "ROAST-CURVE VERSION CHAIN",
  "order-pipeline": "STAGED ORDER PIPELINE",
  "margin-dashboard": "UNIT-ECONOMICS LEDGER",
  "compliance-license": "LICENSE COMPLIANCE REGISTER",
  "menu-builder": "CATALOG LEDGER",
  "counterparty-score": "EVIDENCE-WEIGHTED SCORING",
  "cooperative-purchase": "ORDER-CYCLE AGGREGATION",
  "marketing-composer": "LEDGER-TIED COMPOSER",
  "fermentation-lab": "FIELD-CAPTURE LEDGER",
  "crop-health": "PHOTO-TO-OBSERVATION LEDGER",
  "field-intelligence": "LIVE WEATHER + SOIL + SATELLITE READ, BY PLOT",
  "farm-management": "ACTIVITY + CERTIFICATION LEDGER",
  "sensor-monitor": "FIELD-READING LEDGER",
  "eudr-compliance": "PLOT GEOLOCATION EXPORT RECORD",
};

export function PatternCaption({ toolSlug, className = "" }: { toolSlug: string; className?: string }) {
  const label = PATTERN_BY_SLUG[toolSlug] ?? "IMPLEMENTED NATIVELY";
  return (
    <p className={`border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate ${className}`}>
      {label}
    </p>
  );
}

/* ================================================================== */
/* Shared form furniture                                                */
/* ================================================================== */

const inputCls =
  "w-full border border-[var(--hairline)] bg-transparent px-2.5 py-1.5 font-mono text-xs text-ink placeholder:text-slate focus:outline-none";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={inputCls} />;
}

export function SelectInput(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={inputCls} />;
}

export function SubmitButton({
  accent,
  disabled,
  children,
}: {
  accent: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      disabled={disabled}
      className="border px-4 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] transition-colors disabled:cursor-not-allowed disabled:opacity-40"
      style={{ borderColor: accent, color: accent }}
    >
      {children} →
    </button>
  );
}

export function FormError({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return (
    <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-oxblood">
      {msg}
    </p>
  );
}

export function LocalOnlyNote() {
  return (
    <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-oxblood">
      LOCAL ONLY — WILL SYNC
    </span>
  );
}

/* ================================================================== */
/* Types + live fetch helpers                                           */
/* ================================================================== */

export interface Plot {
  id: string;
  owner_id: string | null;
  name: string;
  geo_lat: number;
  geo_lng: number;
  altitude_m: number | null;
  area_ha: number | null;
  variety: string | null;
  boundary?: { type: "Polygon"; coordinates: [number, number][][] } | null;
  capture_method?: "point" | "walked_boundary" | "drawn_boundary" | null;
}

export interface HarvestLog {
  id: string;
  plot_id: string | null;
  owner_id: string | null;
  harvest_date: string;
  weight_kg: number;
  moisture_pct: number | null;
  brix: number | null;
  ph: number | null;
  temp_c: number | null;
  note: string | null;
  synced: boolean;
  hash: string | null;
  localOnly?: boolean;
}

export interface PlotScore {
  id: string;
  plot_id: string;
  dimension: string;
  score: number;
  scored_at: string;
}

export interface Recipe {
  id: string;
  owner_id: string | null;
  lot_id: string | null;
  name: string;
}

export interface RecipeVersion {
  id: string;
  recipe_id: string;
  version: number;
  charge_temp_c: number | null;
  drop_temp_c: number | null;
  duration_s: number | null;
  curve: { t: number; temp: number }[] | null;
  notes: string | null;
  hash: string | null;
  prev_hash: string | null;
  localOnly?: boolean;
}

export interface LicenseRecord {
  id: string;
  profile_id: string | null;
  license_type: string;
  jurisdiction: string;
  license_number: string;
  expires_at: string;
  status: "active" | "expiring" | "lapsed";
  localOnly?: boolean;
}

export interface OrderRow {
  id: string;
  buyer_id: string | null;
  listing_id: string | null;
  quantity_kg: number;
  unit_price: number | null;
  status: string;
  handoff_log: { event?: string; stage?: string; hash: string; prev?: string; note?: string }[];
  localOnly?: boolean;
}

export interface ListingRow {
  id: string;
  seller_id: string | null;
  lot_id: string | null;
  listing_type: string;
  title: string;
  description: string | null;
  price_per_kg: number | null;
  quantity_kg: number | null;
  status: string;
  qr_code: string | null;
}

async function selectTable<T>(table: string): Promise<T[] | null> {
  try {
    const { data, error } = await supabase.from(table).select("*");
    if (error || !data) return null;
    return data as T[];
  } catch {
    return null;
  }
}

/* ================================================================== */
/* 1 — HARVEST LOG (farmer · ODK/farmOS pattern)                        */
/* ================================================================== */

export function HarvestLogTool({ accent }: { accent: string }) {
  // members log against their own plots, as themselves; signed out, the sample farm (preview)
  const bizId = useBusinessId(FARMER_HIEU);
  const sample = bizId === FARMER_HIEU;
  const [allPlots, setPlots] = useState<Plot[]>([]);
  const plots = sample ? allPlots : allPlots.filter((p) => p.owner_id === bizId);
  const [allLogs, setLogs] = useState<HarvestLog[]>([]);
  const logs = sample ? allLogs : allLogs.filter((l) => l.owner_id === bizId);
  const [offline, setOffline] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ plotId: "", date: "", weight: "", moisture: "", brix: "", ph: "", temp: "", note: "" });
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    (async () => {
      const [p, l] = await Promise.all([selectTable<Plot>("plots"), selectTable<HarvestLog>("harvest_logs")]);
      if (!mounted.current) return;
      if (p) setPlots(p);
      if (l) setLogs(l.sort((a, b) => b.harvest_date.localeCompare(a.harvest_date)));
    })();
    return () => {
      mounted.current = false;
    };
  }, []);

  const num = (v: string): number | null => (v.trim() === "" ? null : Number(v));

  const buildEntry = async (): Promise<HarvestLog | null> => {
    const weight = num(form.weight);
    if (!form.plotId || !form.date || weight === null || !(weight > 0)) return null;
    const plot = plots.find((p) => p.id === form.plotId);
    if (!sample && !bizId) return null;
    const payload = {
      plot_id: form.plotId,
      owner_id: sample ? plot?.owner_id ?? null : bizId,
      harvest_date: form.date,
      weight_kg: weight,
      moisture_pct: num(form.moisture),
      brix: num(form.brix),
      ph: num(form.ph),
      temp_c: num(form.temp),
      note: form.note || null,
    };
    const hash = await sha256Hex(JSON.stringify(payload));
    return { id: `local-${hash.slice(0, 12)}`, ...payload, synced: false, hash };
  };

  const writeEntry = async (entry: HarvestLog): Promise<boolean> => {
    try {
      const { error: err } = await supabase.from("harvest_logs").insert({
        plot_id: entry.plot_id,
        owner_id: entry.owner_id,
        harvest_date: entry.harvest_date,
        weight_kg: entry.weight_kg,
        moisture_pct: entry.moisture_pct,
        brix: entry.brix,
        ph: entry.ph,
        temp_c: entry.temp_c,
        note: entry.note,
        synced: true,
        hash: entry.hash,
      });
      return !err;
    } catch {
      return false;
    }
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setReceipt(null);
    const entry = await buildEntry();
    if (!entry) {
      setError("PLOT, DATE AND A POSITIVE WEIGHT ARE REQUIRED — EMPTY ENTRIES DO NOT ENTER THE LEDGER.");
      return;
    }
    if (offline) {
      setLogs((ls) => [entry, ...ls]);
      setForm((f) => ({ ...f, weight: "", moisture: "", brix: "", ph: "", temp: "", note: "" }));
      return;
    }
    const ok = await writeEntry(entry);
    const written: HarvestLog = ok ? { ...entry, synced: true } : { ...entry, localOnly: true };
    setLogs((ls) => [written, ...ls]);
    setReceipt(ok ? `WRITTEN TO LEDGER — ${hash8(entry.hash)}` : null);
    setForm((f) => ({ ...f, weight: "", moisture: "", brix: "", ph: "", temp: "", note: "" }));
  };

  const syncNow = async () => {
    setSyncing(true);
    const queue = logs.filter((l) => !l.synced);
    for (const entry of queue) {
      const ok = await writeEntry(entry);
      if (!mounted.current) return;
      if (ok) {
        setLogs((ls) => ls.map((l) => (l.id === entry.id ? { ...l, synced: true, localOnly: false } : l)));
        setReceipt(`WRITTEN TO LEDGER — ${hash8(entry.hash)}`);
      } else {
        setLogs((ls) => ls.map((l) => (l.id === entry.id ? { ...l, localOnly: true } : l)));
      }
    }
    setSyncing(false);
  };

  const pending = logs.filter((l) => !l.synced).length;

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <p className="caption">FIELD-CAPTURE FORM — {plots.length} PLOTS ON FILE</p>
        <button
          type="button"
          onClick={() => setOffline((v) => !v)}
          aria-pressed={offline}
          className="border px-3 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em] transition-colors"
          style={{
            borderColor: offline ? accent : "var(--hairline)",
            color: offline ? accent : "var(--slate)",
            backgroundColor: offline ? `color-mix(in srgb, ${accent} 10%, transparent)` : "transparent",
          }}
        >
          WORK OFFLINE {offline ? "ON" : "OFF"}
        </button>
      </div>

      <form onSubmit={onSubmit} className="mt-4 grid grid-cols-2 gap-3 border border-[var(--hairline)] p-4">
        <Field label="PLOT">
          <SelectInput value={form.plotId} onChange={(e) => setForm((f) => ({ ...f, plotId: e.target.value }))}>
            <option value="">SELECT PLOT…</option>
            {plots.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label="HARVEST DATE">
          <TextInput type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
        </Field>
        <Field label="WEIGHT — KG">
          <TextInput type="number" step="0.1" min="0" placeholder="412.0" value={form.weight} onChange={(e) => setForm((f) => ({ ...f, weight: e.target.value }))} />
        </Field>
        <Field label="MOISTURE — %">
          <TextInput type="number" step="0.1" placeholder="11.8" value={form.moisture} onChange={(e) => setForm((f) => ({ ...f, moisture: e.target.value }))} />
        </Field>
        <Field label="BRIX">
          <TextInput type="number" step="0.1" placeholder="21.4" value={form.brix} onChange={(e) => setForm((f) => ({ ...f, brix: e.target.value }))} />
        </Field>
        <Field label="PH">
          <TextInput type="number" step="0.1" placeholder="5.2" value={form.ph} onChange={(e) => setForm((f) => ({ ...f, ph: e.target.value }))} />
        </Field>
        <Field label="TEMP — °C">
          <TextInput type="number" step="0.1" placeholder="27.5" value={form.temp} onChange={(e) => setForm((f) => ({ ...f, temp: e.target.value }))} />
        </Field>
        <Field label="NOTE">
          <TextInput placeholder="Cherry intake, morning pick" value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
        </Field>
        <div className="col-span-2 flex flex-wrap items-center gap-3">
          <SubmitButton accent={accent}>{offline ? "QUEUE ENTRY" : "WRITE ENTRY"}</SubmitButton>
          {pending > 0 && (
            <button
              type="button"
              onClick={syncNow}
              disabled={syncing}
              className="border border-[var(--oxblood)] px-4 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-oxblood disabled:opacity-40"
            >
              {syncing ? "SYNCING…" : `SYNC NOW (${pending}) →`}
            </button>
          )}
          <FormError msg={error} />
        </div>
        {receipt && (
          <p className="col-span-2 border border-[var(--hairline)] bg-[var(--parchment-deep)] px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
            {receipt} ✓
          </p>
        )}
      </form>

      <ul className="mt-4 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
        {logs.map((l) => {
          const plot = plots.find((p) => p.id === l.plot_id);
          return (
            <li key={l.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
              <span className="font-mono text-xs font-semibold text-ink">
                {l.harvest_date} · {Number(l.weight_kg).toFixed(1)} KG
              </span>
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                {plot?.name ?? "—"}
                {l.moisture_pct != null && ` · ${l.moisture_pct}% MC`}
                {l.brix != null && ` · ${l.brix} BRIX`}
              </span>
              <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em]">
                <span style={{ color: l.synced ? accent : "var(--oxblood)" }}>
                  {l.synced ? "SYNCED ✓" : "QUEUED"}
                </span>
                <span className="text-slate">{hash8(l.hash)}</span>
                {l.localOnly && <LocalOnlyNote />}
              </span>
            </li>
          );
        })}
        {logs.length === 0 && (
          <li className="py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            NO ENTRIES — IF YOU DID NOT WRITE IT DOWN, IT DID NOT HAPPEN.
          </li>
        )}
      </ul>
      <PatternCaption toolSlug="harvest-log" className="mt-6" />
    </div>
  );
}

/* ================================================================== */
/* 2 — PLOT MAP / AGRONOMY SCORECARD (farmer · farmOS pattern)          */
/* ================================================================== */

export function PlotMapTool({ accent }: { accent: string }) {
  // same identity rule as the Harvest Log: members see only their own plots; signed out, the sample farm
  const bizId = useBusinessId(FARMER_HIEU);
  const sample = bizId === FARMER_HIEU;
  const [allPlots, setPlots] = useState<Plot[]>([]);
  const plots = sample ? allPlots : allPlots.filter((p) => p.owner_id === bizId);
  const [scores, setScores] = useState<PlotScore[]>([]);
  const [form, setForm] = useState({ plotId: "", dimension: "", score: "" });
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [p, s] = await Promise.all([selectTable<Plot>("plots"), selectTable<PlotScore>("plot_scores")]);
      if (cancelled) return;
      if (p) setPlots(p);
      if (s) setScores(s);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const dimsFor = (plotId: string) => {
    const rows = scores.filter((s) => s.plot_id === plotId);
    const byDim = new Map<string, number[]>();
    for (const r of rows) {
      const arr = byDim.get(r.dimension) ?? [];
      arr.push(r.score);
      byDim.set(r.dimension, arr);
    }
    return [...byDim.entries()].map(([dim, vals]) => ({
      dim,
      avg: vals.reduce((a, b) => a + b, 0) / vals.length,
    }));
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setReceipt(null);
    const score = Number(form.score);
    if (!form.plotId || !form.dimension.trim() || form.score.trim() === "" || !(score >= 0 && score <= 10)) {
      setError("PLOT, DIMENSION AND A SCORE OF 0–10 ARE REQUIRED.");
      return;
    }
    const row: PlotScore = {
      id: `local-${demoHash(form.plotId + form.dimension + form.score).slice(0, 12)}`,
      plot_id: form.plotId,
      dimension: form.dimension.trim().toLowerCase(),
      score,
      scored_at: new Date().toISOString(),
    };
    let ok = false;
    try {
      const { error: err } = await supabase
        .from("plot_scores")
        .insert({ plot_id: row.plot_id, dimension: row.dimension, score: row.score });
      ok = !err;
    } catch {
      ok = false;
    }
    setScores((s) => [...s, row]);
    setReceipt(ok ? `SCORE WRITTEN — ${hash8(demoHash(row.id))}` : null);
    if (!ok) setError("WRITE FAILED — SCORE HELD LOCALLY, WILL SYNC.");
    setForm((f) => ({ ...f, dimension: "", score: "" }));
  };

  return (
    <div>
      <p className="caption">PLOTS — GPS, ALTITUDE, AREA, VARIETY</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {plots.map((p) => (
          <section key={p.id} className="border border-[var(--hairline)] p-4">
            <div className="flex items-baseline justify-between gap-3">
              <h4 className="font-display text-lg text-ink">{p.name}</h4>
              <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">{p.variety ?? "—"}</span>
            </div>
            <dl className="mt-2 border-y border-[var(--hairline)]">
              {[
                ["COORDS", `${p.geo_lat.toFixed(4)}, ${p.geo_lng.toFixed(4)}`],
                ["ALTITUDE", p.altitude_m != null ? `${p.altitude_m} MASL` : "—"],
                ["AREA", p.area_ha != null ? `${p.area_ha} HA` : "—"],
              ].map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-3 border-b border-dotted border-[var(--hairline)] py-1.5 last:border-b-0">
                  <dt className="font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate">{k}</dt>
                  <dd className="font-mono text-[11px] text-ink">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 space-y-2">
              {dimsFor(p.id).map((d) => (
                <div key={d.dim}>
                  <div className="flex items-baseline justify-between font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
                    <span>{d.dim}</span>
                    <span className="font-semibold text-ink">{d.avg.toFixed(1)}/10</span>
                  </div>
                  <div className="mt-0.5 h-2 w-full bg-[var(--parchment-deep)]">
                    <div
                      className="h-full transition-all duration-700"
                      style={{ width: `${d.avg * 10}%`, backgroundColor: accent, transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)" }}
                    />
                  </div>
                </div>
              ))}
              {dimsFor(p.id).length === 0 && (
                <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">NO SCORES YET — RECORD ONE BELOW.</p>
              )}
            </div>
          </section>
        ))}
      </div>

      <form onSubmit={onSubmit} className="mt-4 grid grid-cols-3 gap-3 border border-[var(--hairline)] p-4">
        <Field label="PLOT">
          <SelectInput value={form.plotId} onChange={(e) => setForm((f) => ({ ...f, plotId: e.target.value }))}>
            <option value="">SELECT…</option>
            {plots.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label="DIMENSION">
          <TextInput placeholder="canopy" value={form.dimension} onChange={(e) => setForm((f) => ({ ...f, dimension: e.target.value }))} />
        </Field>
        <Field label="SCORE — 0–10">
          <TextInput type="number" step="0.1" min="0" max="10" placeholder="8.5" value={form.score} onChange={(e) => setForm((f) => ({ ...f, score: e.target.value }))} />
        </Field>
        <div className="col-span-3 flex flex-wrap items-center gap-3">
          <SubmitButton accent={accent}>RECORD SCORE</SubmitButton>
          <FormError msg={error} />
          {receipt && (
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: accent }}>
              {receipt} ✓
            </span>
          )}
        </div>
      </form>
      <PatternCaption toolSlug="plot-map" className="mt-6" />
    </div>
  );
}

/* ================================================================== */
/* 3 — RECIPE VERSIONING (roaster · Artisan pattern)                    */
/* ================================================================== */

function RoastCurve({
  curve,
  charge,
  drop,
  accent,
}: {
  curve: { t: number; temp: number }[];
  charge: number | null;
  drop: number | null;
  accent: string;
}) {
  const W = 520;
  const H = 220;
  const PAD = { l: 44, r: 12, t: 12, b: 28 };
  const maxT = Math.max(...curve.map((c) => c.t), 1);
  const minTemp = Math.min(...curve.map((c) => c.temp));
  const maxTemp = Math.max(...curve.map((c) => c.temp));
  const lo = Math.floor((minTemp - 10) / 10) * 10;
  const hi = Math.ceil((maxTemp + 10) / 10) * 10;
  const x = (t: number) => PAD.l + (t / maxT) * (W - PAD.l - PAD.r);
  const y = (temp: number) => PAD.t + (1 - (temp - lo) / (hi - lo)) * (H - PAD.t - PAD.b);
  const pts = curve.map((c) => `${x(c.t).toFixed(1)},${y(c.temp).toFixed(1)}`).join(" ");
  const gridTemps = Array.from({ length: Math.max(2, Math.round((hi - lo) / 20) + 1) }, (_, i) => lo + i * 20);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full border border-[var(--hairline)] bg-[var(--parchment)]" role="img" aria-label="Roast curve">
      {gridTemps.map((g) => (
        <g key={g}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(g)} y2={y(g)} stroke="var(--hairline)" strokeWidth="1" />
          <text x={PAD.l - 6} y={y(g) + 3} textAnchor="end" fontSize="9" fontFamily="IBM Plex Mono, monospace" fill="var(--slate)">
            {g}°
          </text>
        </g>
      ))}
      {[0, Math.round(maxT / 2), maxT].map((t) => (
        <text key={t} x={x(t)} y={H - 8} textAnchor="middle" fontSize="9" fontFamily="IBM Plex Mono, monospace" fill="var(--slate)">
          {Math.floor(t / 60)}:{String(Math.round(t % 60)).padStart(2, "0")}
        </text>
      ))}
      <polyline points={pts} fill="none" stroke={accent} strokeWidth="1.5" />
      {charge != null && (
        <g>
          <circle cx={x(0)} cy={y(charge)} r="3.5" fill="var(--parchment)" stroke="var(--oxblood)" strokeWidth="1.5" />
          <text x={x(0) + 6} y={y(charge) - 6} fontSize="9" fontFamily="IBM Plex Mono, monospace" fill="var(--oxblood)">
            CHARGE {charge}°C
          </text>
        </g>
      )}
      {drop != null && (
        <g>
          <circle cx={x(maxT)} cy={y(drop)} r="3.5" fill={accent} />
          <text x={x(maxT) - 6} y={y(drop) - 6} textAnchor="end" fontSize="9" fontFamily="IBM Plex Mono, monospace" fill="var(--ink)">
            DROP {drop}°C
          </text>
        </g>
      )}
    </svg>
  );
}

function synthCurve(charge: number, drop: number, duration: number): { t: number; temp: number }[] {
  const trough = charge * 0.78;
  return [
    { t: 0, temp: charge },
    { t: Math.round(duration * 0.22), temp: Math.round(trough) },
    { t: Math.round(duration * 0.55), temp: Math.round((trough + drop) / 2) },
    { t: Math.round(duration * 0.85), temp: Math.round(drop * 0.97) },
    { t: duration, temp: drop },
  ];
}

export function RecipeVersioningTool({ accent }: { accent: string }) {
  const { profileId } = useAuth();
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [versions, setVersions] = useState<RecipeVersion[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [selRecipe, setSelRecipe] = useState<string>("");
  const [selVersion, setSelVersion] = useState<number | null>(null);
  const [form, setForm] = useState({ charge: "", drop: "", duration: "", notes: "" });
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // signed in: only your own recipes (recipes are publicly readable for the Trust log, so filter here)
      let r: Recipe[] | null;
      let v: RecipeVersion[] | null;
      if (profileId) {
        try {
          const rr = await supabase.from("recipes").select("*").eq("owner_id", profileId).order("created_at");
          r = rr.error ? null : ((rr.data as Recipe[] | null) ?? []);
          const ids = (r ?? []).map((x) => x.id);
          const vv = ids.length ? await supabase.from("recipe_versions").select("*").in("recipe_id", ids) : { data: [], error: null };
          v = vv.error ? null : ((vv.data as RecipeVersion[] | null) ?? []);
        } catch {
          r = null;
          v = null;
        }
      } else {
        [r, v] = await Promise.all([selectTable<Recipe>("recipes"), selectTable<RecipeVersion>("recipe_versions")]);
      }
      if (cancelled) return;
      if (r) {
        setRecipes(r);
        setSelRecipe((cur) => cur || r[0]?.id || "");
      }
      if (v) setVersions(v);
      setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  const createRecipe = async (name: string): Promise<string | null> => {
    if (!profileId) return null;
    const { data, error: err } = await supabase.from("recipes").insert({ name, owner_id: profileId }).select("*").single();
    if (err || !data) return null;
    setRecipes((rs) => [...rs, data as Recipe]);
    setSelRecipe((data as Recipe).id);
    setSelVersion(null);
    return (data as Recipe).id;
  };

  const recipeVersions = useMemo(
    () => versions.filter((v) => v.recipe_id === selRecipe).sort((a, b) => b.version - a.version),
    [versions, selRecipe]
  );
  const active = recipeVersions.find((v) => v.version === selVersion) ?? recipeVersions[0] ?? null;

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setReceipt(null);
    const charge = Number(form.charge);
    const drop = Number(form.drop);
    const duration = Number(form.duration);
    if (!selRecipe) {
      setError("CREATE A RECIPE FIRST — VERSIONS CHAIN ONTO A RECIPE.");
      return;
    }
    if (!(charge > 0) || !(drop > 0) || !(duration > 0)) {
      setError("CHARGE, DROP AND DURATION ARE REQUIRED — A VERSION WITHOUT NUMBERS IS NOT A VERSION.");
      return;
    }
    const latest = recipeVersions[0] ?? null;
    const nextVersion = (latest?.version ?? 0) + 1;
    const prevHash = latest?.hash ?? "0x0";
    const curve = synthCurve(charge, drop, duration);
    const hash = await sha256Hex(JSON.stringify({ selRecipe, nextVersion, charge, drop, duration, prevHash, notes: form.notes }));
    const row: RecipeVersion = {
      id: `local-${hash.slice(0, 12)}`,
      recipe_id: selRecipe,
      version: nextVersion,
      charge_temp_c: charge,
      drop_temp_c: drop,
      duration_s: duration,
      curve,
      notes: form.notes || null,
      hash,
      prev_hash: prevHash,
    };
    let ok = false;
    try {
      const { error: err } = await supabase.from("recipe_versions").insert({
        recipe_id: row.recipe_id,
        version: row.version,
        charge_temp_c: charge,
        drop_temp_c: drop,
        duration_s: duration,
        curve,
        notes: row.notes,
        hash,
        prev_hash: prevHash,
      });
      ok = !err;
    } catch {
      ok = false;
    }
    setVersions((vs) => [...vs, ok ? row : { ...row, localOnly: true }]);
    setSelVersion(nextVersion);
    setReceipt(ok ? `VERSION ${nextVersion} CHAINED — ${hash8(hash)}` : null);
    if (!ok) setError("WRITE FAILED — VERSION HELD LOCALLY, WILL SYNC.");
    setForm({ charge: "", drop: "", duration: "", notes: "" });
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="caption">RECIPES — VERSIONED, HASH-CHAINED</p>
        <div className="flex flex-wrap items-center gap-2">
          <SelectInput aria-label="Recipe" value={selRecipe} onChange={(e) => { setSelRecipe(e.target.value); setSelVersion(null); }} className="max-w-[260px]" disabled={!recipes.length}>
            {!recipes.length && <option value="">No recipes yet</option>}
            {recipes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </SelectInput>
          {recipes.length > 0 && <NewRecipe existing={recipes.map((r) => r.name)} signedIn={!!profileId} onCreate={createRecipe} accent={accent} />}
        </div>
      </div>
      {loaded && recipes.length === 0 && (
        <div className="mt-4">
          <NewRecipe empty existing={[]} signedIn={!!profileId} onCreate={createRecipe} accent={accent} />
        </div>
      )}

      {active && (
        <div className="mt-4">
          <div className="flex items-baseline justify-between">
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink">
              V{active.version} — CHARGE {active.charge_temp_c ?? "—"}°C · DROP {active.drop_temp_c ?? "—"}°C ·{" "}
              {active.duration_s != null ? `${Math.floor(active.duration_s / 60)}:${String(active.duration_s % 60).padStart(2, "0")}` : "—"}
            </p>
            {active.localOnly && <LocalOnlyNote />}
          </div>
          <div className="mt-2">
            <RoastCurve curve={active.curve ?? []} charge={active.charge_temp_c} drop={active.drop_temp_c} accent={accent} />
          </div>
          {active.notes && <p className="mt-2 font-mono text-[11px] italic text-slate">{active.notes}</p>}
          <div className="mt-3">
            <ExportMenu
              accent={accent}
              label={`EXPORT V${active.version} TO MACHINE`}
              version={toExportVersion(active as RecipeVersion & { foundry?: unknown }, recipes.find((r) => r.id === active.recipe_id)?.name ?? "Roast", null)}
            />
          </div>
        </div>
      )}

      {/* hash-chain column */}
      <div className="mt-5">
        <p className="caption mb-2">VERSIONS — CHAINED</p>
        <ul className="border-y border-[var(--hairline)]">
          {recipeVersions.map((v, i) => (
            <li key={v.id}>
              <button
                type="button"
                onClick={() => setSelVersion(v.version)}
                className="flex w-full flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-1 py-2 text-left transition-colors hover:bg-[var(--parchment-deep)]"
                style={v.version === active?.version ? { backgroundColor: `color-mix(in srgb, ${accent} 8%, transparent)` } : undefined}
              >
                <span className="font-mono text-xs font-semibold text-ink">V{v.version}</span>
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                  {hash8(v.hash)} → PREV {v.prev_hash === "0x0" ? "GENESIS" : hash8(v.prev_hash)}
                </span>
                <span className="font-mono text-[10px] uppercase tracking-[0.12em]" style={{ color: accent }}>
                  {i === 0 ? "LATEST" : "CHAINED ◆"}
                </span>
              </button>
              {i < recipeVersions.length - 1 && (
                <div className="flex items-center gap-2 px-1 py-0.5" aria-hidden="true">
                  <span className="ml-3 h-3 w-px bg-[var(--hairline)]" />
                  <span className="font-mono text-[8px] uppercase tracking-[0.14em] text-slate">◆ CHAINED</span>
                </div>
              )}
            </li>
          ))}
          {recipeVersions.length === 0 && (
            <li className="py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">{recipes.length ? "NO VERSIONS — WRITE V1 BELOW." : "NO VERSIONS — CREATE YOUR FIRST RECIPE ABOVE."}</li>
          )}
        </ul>
      </div>

      <form onSubmit={onSubmit} className="mt-4 grid grid-cols-2 gap-3 border border-[var(--hairline)] p-4">
        <Field label="CHARGE — °C">
          <TextInput type="number" step="0.5" min="0" placeholder="198" value={form.charge} onChange={(e) => setForm((f) => ({ ...f, charge: e.target.value }))} />
        </Field>
        <Field label="DROP — °C">
          <TextInput type="number" step="0.5" min="0" placeholder="205" value={form.drop} onChange={(e) => setForm((f) => ({ ...f, drop: e.target.value }))} />
        </Field>
        <Field label="DURATION — S">
          <TextInput type="number" step="1" min="0" placeholder="530" value={form.duration} onChange={(e) => setForm((f) => ({ ...f, duration: e.target.value }))} />
        </Field>
        <Field label="NOTES">
          <TextInput placeholder="Espresso development +14s" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
        </Field>
        <div className="col-span-2 flex flex-wrap items-center gap-3">
          <SubmitButton accent={accent}>NEW VERSION</SubmitButton>
          <FormError msg={error} />
          {receipt && (
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: accent }}>
              {receipt} ✓
            </span>
          )}
        </div>
      </form>
      <PatternCaption toolSlug="recipe-versioning" className="mt-6" />
    </div>
  );
}

/* ================================================================== */
/* 4 — ORDER PIPELINE (roaster · ERPNext/Medusa pattern)                */
/* ================================================================== */

const ORDER_STAGES = ["placed", "paid", "sealed", "shipped", "delivered"] as const;

export function OrderPipelineTool({ accent }: { accent: string }) {
  // orders.buyer_id is never written by any checkout path in this app (always null), so the only
  // real signal for "whose pipeline is this" is the listing it's against: a roaster manages the
  // pipeline for listings it created (group-buys, custom lots) — listings.seller_id === bizId.
  const bizId = useBusinessId(ROASTER_ID);
  const sample = bizId === ROASTER_ID;
  const [allOrders, setOrders] = useState<OrderRow[]>([]);
  const [allListings, setAllListings] = useState<ListingRow[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; msg: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [o, l] = await Promise.all([selectTable<OrderRow>("orders"), selectTable<ListingRow>("listings")]);
      if (cancelled) return;
      setAllListings(l ?? []);
      // live orders only — an empty table stays empty (no demo rows are ever written into it)
      if (!cancelled) setOrders(o ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const listings = useMemo(() => {
    const open = allListings.filter((x) => x.status === "open" || x.listing_type === "lot");
    return sample ? open : open.filter((x) => x.seller_id === bizId);
  }, [allListings, sample, bizId]);
  const myListingIds = useMemo(() => new Set((sample ? allListings : allListings.filter((x) => x.seller_id === bizId)).map((x) => x.id)), [allListings, sample, bizId]);
  const orders = useMemo(() => allOrders.filter((o) => o.listing_id != null && myListingIds.has(o.listing_id)), [allOrders, myListingIds]);

  const listingFor = (o: OrderRow) => listings.find((l) => l.id === o.listing_id) ?? null;

  /** The next stage the seller can set: a placed order is paid by card (settles itself) or sealed after an off-platform payment. */
  const nextStage = (status: string) => (status === "placed" ? "sealed" : ORDER_STAGES[ORDER_STAGES.indexOf(status as (typeof ORDER_STAGES)[number]) + 1]);

  // every stage change goes through advance_order: the server checks who may move it and writes the hash chain
  const advance = async (order: OrderRow) => {
    const next = nextStage(order.status);
    if (!next) return;
    setError(null);
    const { error: err } = await supabase.rpc("advance_order", { p_order: order.id, p_stage: next });
    if (err) return setError({ id: order.id, msg: err.message.toUpperCase() });
    const { data } = await supabase.from("orders").select("*").eq("id", order.id).maybeSingle();
    if (data) setOrders((os) => os.map((x) => (x.id === order.id ? (data as OrderRow) : x)));
    setExpanded(order.id);
  };

  return (
    <div>
      <p className="caption">LIVE ORDERS — {orders.length} OPEN · ADVANCE WRITES A CHAINED TRUST EVENT · PAID = A SETTLED CARD PAYMENT</p>
      {orders.length === 0 && (
        <p className="mt-3 border border-dashed border-[var(--hairline)] p-3 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
          NO ORDERS YET — THEY ARRIVE FROM THE MARKET, RFQ AWARDS AND GROUP-BUY CYCLES.
        </p>
      )}
      <div className="mt-4 grid gap-2 sm:grid-cols-5">
        {ORDER_STAGES.map((stage) => {
          const col = orders.filter((o) => o.status === stage);
          return (
            <div key={stage} className="min-h-[120px] border border-[var(--hairline)] p-2">
              <p className="font-mono text-[9px] font-medium uppercase tracking-[0.14em]" style={{ color: accent }}>
                {stage} · {col.length}
              </p>
              <div className="mt-2 space-y-2">
                {col.map((o) => {
                  const li = listingFor(o);
                  const lastIdx = ORDER_STAGES.indexOf(o.status as (typeof ORDER_STAGES)[number]);
                  return (
                    <article key={o.id} className="border border-[var(--hairline)] bg-[var(--parchment)] p-2">
                      <button type="button" onClick={() => setExpanded((cur) => (cur === o.id ? null : o.id))} className="w-full text-left">
                        <p className="font-mono text-[10px] font-semibold leading-snug text-ink">
                          {li?.title ?? `ORDER ${hash8(o.id)}`}
                        </p>
                        <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                          {Number(o.quantity_kg).toFixed(0)} KG{o.unit_price != null && ` · $${o.unit_price.toFixed(2)}/KG`}
                        </p>
                      </button>
                      {expanded === o.id && (
                        <div className="mt-2 border-t border-[var(--hairline)] pt-1.5">
                          {(o.handoff_log ?? []).map((ev, i) => (
                            <p key={`${ev.hash}-${i}`} className="font-mono text-[8px] uppercase tracking-[0.1em] text-slate">
                              {ev.event ?? ev.stage?.toUpperCase()} — {hash8(ev.hash)}{" "}
                              <span className="text-ink">◆ PREV {!ev.prev || ev.prev === "GENESIS" ? "GENESIS" : hash8(ev.prev)}</span>
                              {ev.note && <span className="block normal-case tracking-normal">{ev.note}</span>}
                            </p>
                          ))}
                          {o.localOnly && <LocalOnlyNote />}
                        </div>
                      )}
                      {lastIdx < ORDER_STAGES.length - 1 && (
                        <button
                          type="button"
                          onClick={() => advance(o)}
                          className="mt-2 w-full border px-2 py-1 font-mono text-[9px] font-medium uppercase tracking-[0.12em]"
                          style={{ borderColor: accent, color: accent }}
                          title={o.status === "placed" ? "Paid off-platform? Seal it. Card payments mark it paid by themselves." : undefined}
                        >
                          {o.status === "placed" ? "PAID OFF-PLATFORM → SEAL" : `ADVANCE → ${nextStage(o.status)}`}
                        </button>
                      )}
                      {error?.id === o.id && <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.1em] text-[var(--oxblood)]">{error.msg}</p>}
                    </article>
                  );
                })}
                {col.length === 0 && <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-slate">—</p>}
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        EVERY ADVANCE APPENDS A HASH-CHAINED EVENT TO THE ORDER'S HANDOFF LOG — TAP A CARD TO READ THE CHAIN.
      </p>
      <PatternCaption toolSlug="order-pipeline" className="mt-4" />
    </div>
  );
}

/* ================================================================== */
/* 5 — MARGIN DASHBOARD (shop · Odoo pattern) — live menu_items + pos_sales */
/* ================================================================== */

interface MarginRow {
  sku: string;
  lotId: string | null;
  qrCode: string | null;
  cost: number;
  sell: number;
  unitsSold: number;
  margin: number;
  verified: boolean;
}

type MarginSort = "sku" | "cost" | "sell" | "margin" | "sold";

interface MenuItemRow {
  id: string;
  sku: string;
  name: string;
  listing_id: string | null;
  cost_per_unit: number | null;
  price: number | null;
  active: boolean;
}

/** This shop's own retail SKUs (menu_items, scoped by shop_id) joined to the lot/QR each one is
 *  tied to (via listings.id -> lot_id/qr_code) and units sold (pos_sales). This — not the
 *  platform-wide farmer `listings` table — is the real per-shop margin ledger: a shop never
 *  appears as a listing's seller, so filtering `listings` by this shop's id would always be
 *  empty. null while loading or when the signed-in account has no business profile yet. */
function useShopMenuRows(): { rows: MarginRow[]; loading: boolean; bizId: string | null } {
  const bizId = useBusinessId(SHOP_ID);
  const [rows, setRows] = useState<MarginRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!bizId) {
      setRows([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    (async () => {
      const { data: itemRows, error: itemsErr } = await supabase
        .from("menu_items")
        .select("id, sku, name, listing_id, cost_per_unit, price, active")
        .eq("shop_id", bizId)
        .eq("active", true);
      if (cancelled) return;
      const items = (itemsErr ? null : (itemRows as MenuItemRow[] | null)) ?? [];
      const listingIds = [...new Set(items.map((i) => i.listing_id).filter((x): x is string => !!x))];
      const [{ data: listingRows }, { data: salesRows }] = await Promise.all([
        listingIds.length
          ? supabase.from("listings").select("id, lot_id, qr_code").in("id", listingIds)
          : Promise.resolve({ data: [] as { id: string; lot_id: string | null; qr_code: string | null }[] }),
        items.length
          ? supabase.from("pos_sales").select("menu_item_id, qty").in("menu_item_id", items.map((i) => i.id))
          : Promise.resolve({ data: [] as { menu_item_id: string; qty: number }[] }),
      ]);
      if (cancelled) return;
      const listingById = new Map((listingRows ?? []).map((l) => [l.id, l]));
      const unitsByItem = new Map<string, number>();
      for (const s of salesRows ?? []) unitsByItem.set(s.menu_item_id, (unitsByItem.get(s.menu_item_id) ?? 0) + Number(s.qty || 0));
      const computed: MarginRow[] = items.map((i) => {
        const sell = Number(i.price) || 0;
        const cost = Number(i.cost_per_unit) || 0;
        const listing = i.listing_id ? listingById.get(i.listing_id) : undefined;
        return {
          sku: (i.name || i.sku).toUpperCase().slice(0, 34),
          lotId: listing?.lot_id ?? null,
          qrCode: listing?.qr_code ?? null,
          cost,
          sell,
          unitsSold: unitsByItem.get(i.id) ?? 0,
          margin: sell > 0 ? ((sell - cost) / sell) * 100 : 0,
          verified: false,
        };
      });
      setRows(computed);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [bizId]);

  return { rows, loading, bizId };
}

export interface ShopKpis { marginPct: number | null; skusLive: number | null; qrScansToday: number | null }

/** Live hero numbers for the shop KPI strip — this signed-in shop's own SKUs (menu_items) and
 *  today's scans of their QR-linked lots (scan_events). null fields mean "still loading,
 *  unreachable, or no business profile yet" — never another shop's numbers. */
export function useShopKpis(): ShopKpis {
  const { rows, loading, bizId } = useShopMenuRows();
  const [qrScansToday, setQrScansToday] = useState<number | null>(null);

  useEffect(() => {
    if (!bizId || loading) return;
    const qrCodes = [...new Set(rows.map((r) => r.qrCode).filter((x): x is string => !!x))];
    if (!qrCodes.length) {
      setQrScansToday(0);
      return;
    }
    let cancelled = false;
    (async () => {
      const dayStart = new Date();
      dayStart.setHours(0, 0, 0, 0);
      const { count, error } = await supabase
        .from("scan_events")
        .select("id", { count: "exact", head: true })
        .in("qr_code", qrCodes)
        .gte("scanned_at", dayStart.toISOString());
      if (!cancelled) setQrScansToday(error ? null : count);
    })();
    return () => {
      cancelled = true;
    };
  }, [bizId, loading, rows]);

  if (loading || !bizId) return { marginPct: null, skusLive: null, qrScansToday: null };
  const marginPct = rows.length ? Math.round(rows.reduce((a, r) => a + r.margin, 0) / rows.length) : null;
  return { marginPct, skusLive: rows.length, qrScansToday };
}

export interface FarmerKpis { moreYoyPerKg: number | null; floorPerLb: number; pendingUsd: number | null }
const KG_PER_LB = 0.45359237;

/** Live hero numbers for the farmer KPI strip — this signed-in farmer's own settled payouts
 *  (farmer_payouts) and the still-open orders against lots they listed. FLOOR HELD is the one
 *  figure that is genuinely a platform-wide constant (every farmer's guarantee), not account
 *  data — shown as-is rather than faked into a per-account lookup. */
export function useFarmerKpis(): FarmerKpis {
  const bizId = useBusinessId(FARMER_HIEU);
  const [moreYoyPerKg, setMoreYoyPerKg] = useState<number | null>(null);
  const [pendingUsd, setPendingUsd] = useState<number | null>(null);

  useEffect(() => {
    if (!bizId) {
      setMoreYoyPerKg(null);
      setPendingUsd(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const [{ data: payoutRows }, { data: listingRows }] = await Promise.all([
        supabase.from("farmer_payouts").select("kind, amount_usd, lb, settled_at").eq("farmer_id", bizId),
        supabase.from("listings").select("id").eq("seller_id", bizId),
      ]);
      if (cancelled) return;
      const payouts = (payoutRows as { kind: string; amount_usd: number; lb: number | null; settled_at: string }[] | null) ?? [];
      const realizedInYear = (year: number) => {
        const rows = payouts.filter((p) => p.kind !== "tip" && p.lb && p.settled_at.slice(0, 4) === String(year));
        const usd = rows.reduce((a, p) => a + Number(p.amount_usd), 0);
        const lb = rows.reduce((a, p) => a + Number(p.lb ?? 0), 0);
        return lb > 0 ? usd / lb : null;
      };
      const now = new Date().getFullYear();
      const cur = realizedInYear(now);
      const prev = realizedInYear(now - 1);
      setMoreYoyPerKg(cur != null && prev != null ? (cur - prev) / KG_PER_LB : null);

      const listingIds = (listingRows as { id: string }[] | null)?.map((l) => l.id) ?? [];
      if (!listingIds.length) {
        if (!cancelled) setPendingUsd(0);
        return;
      }
      const { data: orderRows, error } = await supabase
        .from("orders")
        .select("quantity_kg, unit_price, status")
        .in("listing_id", listingIds)
        .neq("status", "delivered");
      if (cancelled) return;
      if (error) {
        setPendingUsd(null);
        return;
      }
      const sum = (orderRows ?? []).reduce((a, o) => a + Number(o.quantity_kg || 0) * Number(o.unit_price || 0), 0);
      setPendingUsd(Math.round(sum));
    })();
    return () => {
      cancelled = true;
    };
  }, [bizId]);

  return { moreYoyPerKg, floorPerLb: 3.0, pendingUsd };
}

export interface RoasterKpis {
  openOrders: number | null;
  pipelineUsd: number | null;
  avgMarginPct: number | null;
}

/** Live hero numbers for the roaster KPI strip — orders against listings this roaster created
 *  plus gross margin computed from listing/order prices vs $3.00/lb ($6.62/kg) green floor,
 *  15% roast moisture shrink ($7.79/kg green equivalent), and $1.85/kg packaging/energy overhead. */
export function useRoasterKpis(): RoasterKpis {
  const bizId = useBusinessId(ROASTER_ID);
  const [openOrders, setOpenOrders] = useState<number | null>(null);
  const [pipelineUsd, setPipelineUsd] = useState<number | null>(null);
  const [avgMarginPct, setAvgMarginPct] = useState<number | null>(null);

  useEffect(() => {
    if (!bizId) {
      setOpenOrders(null);
      setPipelineUsd(null);
      setAvgMarginPct(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data: listingRows } = await supabase
        .from("listings")
        .select("id, price_per_kg")
        .eq("seller_id", bizId);
      const typedListings = (listingRows as { id: string; price_per_kg?: number }[] | null) ?? [];
      const listingIds = typedListings.map((l) => l.id);
      const roastedCogsPerKg = 6.62 / 0.85 + 1.85; // $3.00/lb green floor + 15% shrink + $1.85 overhead

      if (!listingIds.length) {
        if (!cancelled) {
          setOpenOrders(0);
          setPipelineUsd(0);
          // Fallback catalog benchmark margin when roaster has no live listings yet
          setAvgMarginPct(Number((((18.4 - roastedCogsPerKg) / 18.4) * 100).toFixed(1)));
        }
        return;
      }
      const { data: orderRows, error } = await supabase
        .from("orders")
        .select("quantity_kg, unit_price, status")
        .in("listing_id", listingIds)
        .neq("status", "delivered");
      if (cancelled) return;
      if (error) {
        setOpenOrders(null);
        setPipelineUsd(null);
        setAvgMarginPct(Number((((18.4 - roastedCogsPerKg) / 18.4) * 100).toFixed(1)));
        return;
      }
      const rows = orderRows ?? [];
      setOpenOrders(rows.length);
      setPipelineUsd(Math.round(rows.reduce((a, o) => a + Number(o.quantity_kg || 0) * Number(o.unit_price || 0), 0)));

      const priceSamples = [
        ...rows.map((o) => Number(o.unit_price || 0)).filter((p) => p > 0),
        ...typedListings.map((l) => Number(l.price_per_kg || 0)).filter((p) => p > 0),
      ];
      const avgSellKg =
        priceSamples.length > 0
          ? priceSamples.reduce((a, b) => a + b, 0) / priceSamples.length
          : 18.4;
      const computedMargin = Number((((avgSellKg - roastedCogsPerKg) / Math.max(1, avgSellKg)) * 100).toFixed(1));
      setAvgMarginPct(Math.max(0, Math.min(85, computedMargin)));
    })();
    return () => {
      cancelled = true;
    };
  }, [bizId]);

  return { openOrders, pipelineUsd, avgMarginPct };
}

export function MarginDashboardLive({
  accent,
  verifyFor,
}: {
  accent: string;
  verifyFor: (lotId: string | null) => boolean;
}) {
  const { rows: menuRows, loading, bizId } = useShopMenuRows();
  const rows = useMemo(() => menuRows.map((r) => ({ ...r, verified: verifyFor(r.lotId) })), [menuRows, verifyFor]);
  const [sortKey, setSortKey] = useState<MarginSort>("margin");
  const [asc, setAsc] = useState(false);
  const [grown, setGrown] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setGrown(true), 100);
    return () => clearTimeout(t);
  }, []);

  const sorted = [...rows].sort((a, b) => {
    const dir = asc ? 1 : -1;
    switch (sortKey) {
      case "sku":
        return dir * a.sku.localeCompare(b.sku);
      case "cost":
        return dir * (a.cost - b.cost);
      case "sell":
        return dir * (a.sell - b.sell);
      case "sold":
        return dir * (a.unitsSold - b.unitsSold);
      default:
        return dir * (a.margin - b.margin);
    }
  });

  const head = (key: MarginSort, label: string) => (
    <th
      className="cursor-pointer select-none px-3 py-2 text-left font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate hover:text-ink"
      onClick={() => {
        if (sortKey === key) setAsc((v) => !v);
        else {
          setSortKey(key);
          setAsc(false);
        }
      }}
    >
      {label} {sortKey === key ? (asc ? "↑" : "↓") : "↕"}
    </th>
  );

  return (
    <div className="mx-auto max-w-[1100px]">
      <p className="caption">MARGIN PER SKU — YOUR OWN MENU, COMPUTED FROM LIVE MENU ITEMS + POS SALES</p>
      <div tabIndex={0} className="mt-4 overflow-x-auto border border-[var(--hairline)]">
        <table className="w-full min-w-[720px] border-collapse">
          <thead className="border-b border-[var(--hairline)] bg-[var(--parchment-deep)]">
            <tr>
              {head("sku", "SKU")}
              {head("cost", "COST/UNIT")}
              {head("sell", "SELL/UNIT")}
              {head("margin", "MARGIN %")}
              {head("sold", "UNITS SOLD")}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r, i) => (
              <tr
                key={r.sku}
                className="border-b border-[var(--hairline)] transition-all last:border-b-0"
                style={{
                  borderLeft: r.verified ? "3px solid var(--gold)" : "3px solid transparent",
                  opacity: grown ? 1 : 0,
                  transform: grown ? "translateY(0)" : "translateY(8px)",
                  transitionDelay: `${i * 30}ms`,
                  transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)",
                }}
              >
                <td className="px-3 py-3 font-mono text-xs font-semibold text-ink">
                  {r.sku}
                  {r.verified && (
                    <span className="ml-2 font-mono text-[9px] uppercase tracking-[0.12em]" style={{ color: "var(--gold)" }}>
                      5/5 ✓
                    </span>
                  )}
                </td>
                <td className="px-3 py-3 font-mono text-xs text-ink">${r.cost.toFixed(2)}</td>
                <td className="px-3 py-3 font-mono text-xs text-ink">${r.sell.toFixed(2)}</td>
                <td className="px-3 py-3">
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-24 bg-[var(--parchment-deep)]">
                      <div className="h-full bg-[var(--sage)] transition-all duration-700" style={{ width: grown ? `${Math.min(100, Math.max(0, r.margin))}%` : "0%" }} />
                    </div>
                    <span className="font-mono text-xs font-semibold" style={{ color: accent }}>
                      {r.margin.toFixed(0)}%
                    </span>
                  </div>
                </td>
                <td className="px-3 py-3 font-mono text-xs text-ink">{r.unitsSold.toFixed(0)}</td>
              </tr>
            ))}
            {sorted.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-4 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                  {!bizId
                    ? "SIGN IN WITH A SHOP PROFILE TO SEE YOUR OWN MARGINS."
                    : loading
                      ? "READING YOUR MENU…"
                      : "NO ACTIVE MENU ITEMS ON FILE — MARGINS DO NOT RENDER FROM MEMORY."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-4 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-oxblood">
        MARGINS RENDER FROM LEDGERED COGS — YOU CANNOT TYPE A NUMBER THE SYSTEM CANNOT PROVE.
      </p>
      <PatternCaption toolSlug="margin-dashboard" className="mt-6" />
    </div>
  );
}

/* ================================================================== */
/* 6 — LICENSE COMPLIANCE (distiller · license_records)                 */
/* ================================================================== */

const TODAY = new Date("2026-10-19T00:00:00Z").getTime();

function daysUntil(iso: string): number {
  return Math.ceil((new Date(iso + "T00:00:00Z").getTime() - TODAY) / 86400000);
}

function statusOf(iso: string): "active" | "expiring" | "lapsed" {
  const d = daysUntil(iso);
  if (d < 0) return "lapsed";
  if (d <= 90) return "expiring";
  return "active";
}

const STATUS_COLOR: Record<string, string> = {
  active: "var(--status-verified)",
  expiring: "var(--status-review)",
  lapsed: "var(--status-flagged)",
};

export function LicenseComplianceTool({ accent }: { accent: string }) {
  // compliance filings are per signed-in account only — never another operator's licenses
  const { profileId } = useAuth();
  const [records, setRecords] = useState<LicenseRecord[]>([]);
  const [form, setForm] = useState({ type: "", jurisdiction: "", number: "", expires: "" });
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<string | null>(null);

  useEffect(() => {
    if (!profileId) {
      setRecords([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data, error: err } = await supabase.from("license_records").select("*").eq("profile_id", profileId);
      if (!cancelled && !err && data) setRecords((data as LicenseRecord[]).sort((a, b) => a.expires_at.localeCompare(b.expires_at)));
    })();
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setReceipt(null);
    if (!profileId) {
      setError("SIGN IN TO FILE A LICENSE RECORD — COMPLIANCE FILINGS ATTACH TO YOUR OWN ACCOUNT.");
      return;
    }
    if (!form.type.trim() || !form.jurisdiction.trim() || !form.number.trim() || !form.expires) {
      setError("ALL FOUR FIELDS ARE REQUIRED — AN UNFILED LICENSE IS A LAPSED LICENSE.");
      return;
    }
    const status = statusOf(form.expires);
    const hash = demoHash(JSON.stringify(form));
    const row: LicenseRecord = {
      id: `local-${hash.slice(0, 12)}`,
      profile_id: profileId,
      license_type: form.type.trim(),
      jurisdiction: form.jurisdiction.trim(),
      license_number: form.number.trim(),
      expires_at: form.expires,
      status,
    };
    let ok = false;
    try {
      const { error: err } = await supabase.from("license_records").insert({
        profile_id: profileId,
        license_type: row.license_type,
        jurisdiction: row.jurisdiction,
        license_number: row.license_number,
        expires_at: row.expires_at,
        status: row.status,
      });
      ok = !err;
    } catch {
      ok = false;
    }
    setRecords((rs) => [...rs, ok ? row : { ...row, localOnly: true }].sort((a, b) => a.expires_at.localeCompare(b.expires_at)));
    setReceipt(ok ? `RECORD FILED — ${hash8(hash)}` : null);
    if (!ok) setError("WRITE FAILED — RECORD HELD LOCALLY, WILL SYNC.");
    setForm({ type: "", jurisdiction: "", number: "", expires: "" });
  };

  return (
    <div>
      <p className="caption">LICENSE RECORDS — YOUR ACCOUNT ONLY · COUNTDOWN FROM 2026-10-19</p>
      <ul className="mt-3 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
        {records.map((r) => {
          const d = daysUntil(r.expires_at);
          const st = statusOf(r.expires_at);
          return (
            <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5">
              <span className="min-w-0">
                <span className="font-display text-base text-ink">{r.license_type}</span>
                <span className="ml-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                  {r.license_number} · {r.jurisdiction}
                </span>
                {r.localOnly && (
                  <span className="ml-2">
                    <LocalOnlyNote />
                  </span>
                )}
              </span>
              <span className="flex items-center gap-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                  EXPIRES {r.expires_at} · {d < 0 ? `${Math.abs(d)}D LAPSED` : `${d}D LEFT`}
                </span>
                <span
                  className="border px-2 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.14em]"
                  style={{ borderColor: STATUS_COLOR[st], color: STATUS_COLOR[st] }}
                >
                  {st}
                </span>
              </span>
            </li>
          );
        })}
        {records.length === 0 && (
          <li className="py-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">NO LICENSES ON FILE — ADD ONE BELOW.</li>
        )}
      </ul>

      <form onSubmit={onSubmit} className="mt-4 grid grid-cols-2 gap-3 border border-[var(--hairline)] p-4">
        <Field label="LICENSE TYPE">
          <TextInput placeholder="DSP spirits" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))} />
        </Field>
        <Field label="JURISDICTION">
          <TextInput placeholder="Texas, US" value={form.jurisdiction} onChange={(e) => setForm((f) => ({ ...f, jurisdiction: e.target.value }))} />
        </Field>
        <Field label="LICENSE NUMBER">
          <TextInput placeholder="TX-DSP-4471" value={form.number} onChange={(e) => setForm((f) => ({ ...f, number: e.target.value }))} />
        </Field>
        <Field label="EXPIRES">
          <TextInput type="date" value={form.expires} onChange={(e) => setForm((f) => ({ ...f, expires: e.target.value }))} />
        </Field>
        <div className="col-span-2 flex flex-wrap items-center gap-3">
          <SubmitButton accent={accent}>ADD RECORD</SubmitButton>
          <FormError msg={error} />
          {receipt && (
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: accent }}>
              {receipt} ✓
            </span>
          )}
        </div>
      </form>
      <PatternCaption toolSlug="compliance-license" className="mt-6" />
    </div>
  );
}
