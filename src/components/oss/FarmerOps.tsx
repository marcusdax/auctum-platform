/**
 * FARMER · field-capture & farm-records extensions
 *
 *  OdkForm   (getodk/collect): an XLSForm-defined harvest form — relevance,
 *            constraints, required fields and calculations evaluated live;
 *            submissions survive reloads in a durable outbox and flush to
 *            public.harvest_logs automatically when the device is online.
 *  FarmLogs  (farmOS): input / observation / activity / maintenance logs with
 *            done/pending status, merged with harvest logs into one timeline.
 *  PlotGeo   (farmOS + TerraTrac geodata): export plots as GeoJSON; import a
 *            GeoJSON Point or Polygon (centroid + area in ha) as a new plot.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useTable } from "@/lib/store";
import { runForm, surveyCsv, type SurveyRow, type Values } from "@/lib/xlsform";
import { CONSTANTS, MOISTURE_BAND } from "@/lib/education/policy";
import { outboxFlush, outboxRead, outboxWrite, useOnline } from "@/lib/offline";
import { downloadText } from "@/lib/zip";
import { hash8 } from "@/components/primitives/biztools";
import { FARMER_HIEU, SEED_FARM_LOGS, type FarmLog } from "@/lib/oss-seeds";
import { Area, Btn, Cap, Err, In, Lbl, ModeNote, Receipt, Sel, Table, fmtDate } from "@/components/oss/kit";
import { sha256Hex } from "@/lib/hash";

const FARMER = "var(--c-farmer)";

interface Plot {
  id: string;
  owner_id: string | null;
  name: string;
  geo_lat: number;
  geo_lng: number;
  altitude_m: number | null;
  area_ha: number | null;
  variety: string | null;
}

function usePlots() {
  const [plots, setPlots] = useState<Plot[]>([]);
  const [live, setLive] = useState(false);
  const reload = useCallback(async () => {
    try {
      const { data, error } = await supabase.from("plots").select("*");
      if (!error && data) {
        setPlots(data as Plot[]);
        setLive(true);
      }
    } catch {
      /* offline */
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { plots, live, reload, setPlots };
}

/* ================================================================== */
/* ODK-style form                                                       */
/* ================================================================== */

export const HARVEST_SURVEY: SurveyRow[] = [
  { type: "select_one", name: "plot", label: "Plot", required: true, choices: [] },
  { type: "date", name: "harvest_date", label: "Harvest date", required: true, constraint: ". <= ${today_iso}", constraint_message: "Harvest date cannot be in the future." },
  {
    type: "select_one",
    name: "stage",
    label: "What are you weighing?",
    required: true,
    choices: [
      { value: "cherry", label: "Fresh cherry" },
      { value: "parchment", label: "Wet parchment" },
      { value: "dried", label: "Dried green / dry parchment" },
    ],
  },
  { type: "decimal", name: "weight_kg", label: "Weight (kg)", required: true, constraint: ". > 0 and . <= 5000", constraint_message: "Weight must be between 0 and 5,000 kg per entry." },
  { type: "decimal", name: "brix", label: "Cherry Brix (°Bx)", relevant: "${stage} = 'cherry'", constraint: ". >= 5 and . <= 35", constraint_message: "Brix outside 5–35 — re-check the refractometer.", hint: "Ripe red cherry usually reads 18–26." },
  { type: "decimal", name: "ph", label: "Ferment pH", relevant: "${stage} != 'dried'", constraint: ". >= 2.5 and . <= 7.5", constraint_message: "pH outside 2.5–7.5 — re-calibrate the probe." },
  { type: "decimal", name: "temp_c", label: "Ferment / bed temperature (°C)", constraint: ". >= -5 and . <= 60", constraint_message: "Temperature outside −5–60 °C." },
  // the Exhibit A band and the floor come from the education policy module — one edit changes form, QC and training
  { type: "decimal", name: "moisture_pct", label: "Moisture (%)", relevant: "${stage} != 'cherry'", required: true, constraint: `if(\${stage} = 'dried', . >= ${MOISTURE_BAND.min} and . <= ${MOISTURE_BAND.max}, . >= ${MOISTURE_BAND.min} and . <= 60)`, constraint_message: `Dried coffee must read ${MOISTURE_BAND.min}–${MOISTURE_BAND.max}% before bagging (Revenue Share Exhibit A).` },
  { type: "calculate", name: "green_lb", label: "Green-equivalent lb", relevant: "${stage} = 'dried'", calculation: "round(${weight_kg} * 2.20462, 1)" },
  { type: "calculate", name: "floor_usd", label: `Floor value @ $${CONSTANTS.floorPerLb}/lb`, relevant: "${stage} = 'dried'", calculation: `round(\${green_lb} * ${CONSTANTS.floorPerLb}, 2)` },
  { type: "text", name: "note", label: "Note", constraint: "string-length(.) <= 280", constraint_message: "Keep notes to 280 characters." },
];

interface QueuedHarvest {
  plot_id: string;
  owner_id: string | null;
  harvest_date: string;
  weight_kg: number;
  moisture_pct: number | null;
  brix: number | null;
  ph: number | null;
  temp_c: number | null;
  note: string | null;
  hash: string;
  queued_at: string;
}

const OUTBOX = "odk-harvest";

async function sendHarvest(h: QueuedHarvest): Promise<boolean> {
  try {
    const { error } = await supabase.from("harvest_logs").insert({
      plot_id: h.plot_id,
      owner_id: h.owner_id,
      harvest_date: h.harvest_date,
      weight_kg: h.weight_kg,
      moisture_pct: h.moisture_pct,
      brix: h.brix,
      ph: h.ph,
      temp_c: h.temp_c,
      note: h.note,
      synced: true,
      hash: h.hash,
    });
    return !error;
  } catch {
    return false;
  }
}

export function OdkForm() {
  const { plots } = usePlots();
  const online = useOnline();
  const today = new Date().toISOString().slice(0, 10);
  const [input, setInput] = useState<Values>({ harvest_date: today, stage: "cherry" });
  const [queue, setQueue] = useState<QueuedHarvest[]>(() => outboxRead<QueuedHarvest>(OUTBOX));
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const survey = useMemo(() => HARVEST_SURVEY.map((r) => (r.name === "plot" ? { ...r, choices: plots.map((p) => ({ value: p.id, label: `${p.name}${p.variety ? ` · ${p.variety}` : ""}` })) } : r)), [plots]);
  const form = useMemo(() => runForm(survey, { ...input, today_iso: today }), [survey, input, today]);

  const flush = useCallback(async () => {
    const r = await outboxFlush<QueuedHarvest>(OUTBOX, sendHarvest);
    setQueue(outboxRead<QueuedHarvest>(OUTBOX));
    if (r.sent) setMsg(`${r.sent} QUEUED SUBMISSION${r.sent === 1 ? "" : "S"} SYNCED${r.left ? ` · ${r.left} STILL WAITING` : ""}`);
  }, []);

  // ODK Collect behaviour: finalized forms auto-send when connectivity returns
  useEffect(() => {
    if (online && outboxRead(OUTBOX).length) void flush();
  }, [online, flush]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    setErr(null);
    setMsg(null);
    if (!form.valid) return setErr("FIX THE HIGHLIGHTED FIELDS — THE FORM WILL NOT FINALIZE WITH ERRORS.");
    const v = form.values;
    const n = (k: string) => (v[k] === "" || v[k] === undefined ? null : Number(v[k]));
    const plot = plots.find((p) => p.id === v.plot);
    const payload = {
      plot_id: v.plot,
      owner_id: plot?.owner_id ?? null,
      harvest_date: v.harvest_date,
      weight_kg: Number(v.weight_kg),
      moisture_pct: n("moisture_pct"),
      brix: n("brix"),
      ph: n("ph"),
      temp_c: n("temp_c"),
      note: [v.stage ? `stage=${v.stage}` : "", v.floor_usd ? `floor=$${v.floor_usd}` : "", v.note ?? ""].filter(Boolean).join(" · ") || null,
    };
    const item: QueuedHarvest = { ...payload, hash: await sha256Hex(JSON.stringify(payload)), queued_at: new Date().toISOString() };
    const ok = online ? await sendHarvest(item) : false;
    if (!ok) {
      const q = [...outboxRead<QueuedHarvest>(OUTBOX), item];
      outboxWrite(OUTBOX, q);
      setQueue(q);
      setMsg(`FINALIZED OFFLINE — QUEUED ON THIS DEVICE (${hash8(item.hash)}) · SENDS WHEN ONLINE`);
    } else {
      setMsg(`SUBMITTED TO THE LEDGER — ${hash8(item.hash)}`);
    }
    setInput({ harvest_date: v.harvest_date, stage: v.stage, plot: v.plot });
    setTouched(false);
  };

  const set = (k: string, val: string) => setInput((i) => ({ ...i, [k]: val }));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Cap>XLSFORM-DEFINED FIELD FORM — RELEVANCE · CONSTRAINTS · CALCULATIONS</Cap>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em]" style={{ color: online ? "var(--status-verified)" : "var(--status-review)" }}>
          {online ? "ONLINE" : "OFFLINE — SUBMISSIONS QUEUE ON DEVICE"} · {queue.length} IN OUTBOX
        </span>
      </div>
      <form onSubmit={submit} className="mt-3 grid gap-3 border border-[var(--hairline)] p-4 sm:grid-cols-2">
        {form.fields
          .filter((f) => f.relevant)
          .map(({ row, value, error }) => {
            const showErr = touched && error;
            if (row.type === "calculate")
              return (
                <div key={row.name} className="border border-dashed border-[var(--hairline)] p-2">
                  <Cap>{row.label} (CALCULATED)</Cap>
                  <p className="mt-1 font-mono text-sm text-ink">{value || "—"}</p>
                </div>
              );
            return (
              <div key={row.name} className={row.type === "text" ? "sm:col-span-2" : undefined}>
                <Lbl label={`${row.label}${row.required ? " *" : ""}`}>
                  {row.type === "select_one" ? (
                    <Sel value={value} onChange={(e) => set(row.name, e.target.value)}>
                      <option value="">— choose —</option>
                      {row.choices?.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </Sel>
                  ) : row.type === "text" ? (
                    <Area rows={2} value={value} onChange={(e) => set(row.name, e.target.value)} />
                  ) : (
                    <In type={row.type === "date" ? "date" : "number"} step={row.type === "decimal" ? "any" : undefined} value={value} onChange={(e) => set(row.name, e.target.value)} />
                  )}
                </Lbl>
                {row.hint && !showErr && <p className="mt-0.5 font-mono text-[9px] text-slate">{row.hint}</p>}
                {showErr && <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-oxblood">{error}</p>}
              </div>
            );
          })}
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Btn type="submit" accent={FARMER} solid>
            FINALIZE & SEND
          </Btn>
          {queue.length > 0 && (
            <Btn accent={FARMER} onClick={() => void flush()} disabled={!online}>
              SEND OUTBOX ({queue.length})
            </Btn>
          )}
          <Btn accent={FARMER} onClick={() => downloadText("harvest-form-survey.csv", surveyCsv(HARVEST_SURVEY), "text/csv")}>
            DOWNLOAD XLSFORM SURVEY SHEET
          </Btn>
        </div>
      </form>
      <Receipt msg={msg} accent={FARMER} />
      <Err msg={err} />
      {plots.length === 0 && <Cap className="mt-2">NO PLOTS LOADED — CONNECT ONCE TO CACHE YOUR PLOT LIST.</Cap>}
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        PATTERN — ODK COLLECT XLSFORM SEMANTICS + FINALIZE / AUTO-SEND OUTBOX (APACHE-2.0) · REIMPLEMENTED FOR THE BROWSER
      </p>
    </div>
  );
}

/* ================================================================== */
/* farmOS logs                                                          */
/* ================================================================== */

interface HarvestRow {
  id: string;
  plot_id: string | null;
  owner_id: string | null;
  harvest_date: string;
  weight_kg: number;
  note: string | null;
}

export function FarmLogs() {
  const logs = useTable<FarmLog>("farm_logs", SEED_FARM_LOGS, { column: "timestamp" });
  const { plots } = usePlots();
  const [harvests, setHarvests] = useState<HarvestRow[]>([]);
  const [filter, setFilter] = useState<"all" | FarmLog["log_type"] | "harvest">("all");
  const [f, setF] = useState({ log_type: "observation" as FarmLog["log_type"], name: "", plot_id: "", quantity: "", unit: "", status: "done" as FarmLog["status"], timestamp: new Date().toISOString().slice(0, 10), notes: "" });
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const { data } = await supabase.from("harvest_logs").select("id,plot_id,owner_id,harvest_date,weight_kg,note");
        if (data) setHarvests(data as HarvestRow[]);
      } catch {
        /* offline */
      }
    })();
  }, []);

  const timeline = useMemo(() => {
    const items = [
      ...logs.rows.map((l) => ({ id: l.id, type: l.log_type as string, name: l.name, when: l.timestamp, qty: l.quantity != null ? `${l.quantity} ${l.unit ?? ""}` : "—", status: l.status, plot: l.plot_id, log: l })),
      ...harvests.map((h) => ({ id: h.id, type: "harvest", name: h.note ?? "Harvest", when: h.harvest_date, qty: `${h.weight_kg} kg`, status: "done" as const, plot: h.plot_id, log: null })),
    ];
    return items.filter((i) => filter === "all" || i.type === filter).sort((a, b) => b.when.localeCompare(a.when));
  }, [logs.rows, harvests, filter]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!f.name.trim() || !f.timestamp) return setErr("A NAME AND A DATE ARE REQUIRED.");
    if (f.quantity !== "" && Number.isNaN(Number(f.quantity))) return setErr("QUANTITY MUST BE A NUMBER.");
    await logs.insert({ plot_id: f.plot_id || null, owner_id: plots.find((p) => p.id === f.plot_id)?.owner_id ?? FARMER_HIEU, log_type: f.log_type, name: f.name.trim(), quantity: f.quantity === "" ? null : Number(f.quantity), unit: f.unit.trim() || null, status: f.status, timestamp: new Date(f.timestamp).toISOString(), notes: f.notes.trim() || null });
    setF({ ...f, name: "", quantity: "", unit: "", notes: "" });
  };

  const plotName = (id: string | null) => plots.find((p) => p.id === id)?.name ?? "FARM-WIDE";

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Cap>FARM RECORDS — EVERY LOG TYPE, ONE TIMELINE</Cap>
        <ModeNote mode={logs.mode} table="farm_logs" />
      </div>
      <div className="mt-3 flex flex-wrap gap-1">
        {(["all", "harvest", "input", "observation", "activity", "maintenance"] as const).map((t) => (
          <Btn key={t} accent={FARMER} solid={filter === t} onClick={() => setFilter(t)}>
            {t}
          </Btn>
        ))}
      </div>
      <div className="mt-3">
        <Table
          head={["DATE", "TYPE", "LOG", "PLOT", "QTY", "STATUS"]}
          rows={timeline.map((i) => [
            fmtDate(i.when),
            i.type.toUpperCase(),
            i.name,
            plotName(i.plot),
            i.qty,
            i.log && i.status === "pending" ? (
              <Btn key="d" accent={FARMER} onClick={() => void logs.update(i.log!.id, { status: "done" })}>
                MARK DONE
              </Btn>
            ) : (
              <span key="s" style={{ color: i.status === "done" ? "var(--status-verified)" : "var(--status-review)" }}>{i.status.toUpperCase()}</span>
            ),
          ])}
        />
      </div>
      <form onSubmit={add} className="mt-4 grid gap-2 border border-[var(--hairline)] p-4 sm:grid-cols-4">
        <Lbl label="TYPE">
          <Sel value={f.log_type} onChange={(e) => setF({ ...f, log_type: e.target.value as FarmLog["log_type"] })}>
            <option value="input">INPUT</option>
            <option value="observation">OBSERVATION</option>
            <option value="activity">ACTIVITY</option>
            <option value="maintenance">MAINTENANCE</option>
          </Sel>
        </Lbl>
        <div className="sm:col-span-2">
          <Lbl label="LOG NAME">
            <In value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Shade-tree pruning, rows 1–6" />
          </Lbl>
        </div>
        <Lbl label="PLOT">
          <Sel value={f.plot_id} onChange={(e) => setF({ ...f, plot_id: e.target.value })}>
            <option value="">FARM-WIDE</option>
            {plots.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Sel>
        </Lbl>
        <Lbl label="QUANTITY">
          <In value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} />
        </Lbl>
        <Lbl label="UNIT">
          <In value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} placeholder="kg, t, %" />
        </Lbl>
        <Lbl label="DATE">
          <In type="date" value={f.timestamp} onChange={(e) => setF({ ...f, timestamp: e.target.value })} />
        </Lbl>
        <Lbl label="STATUS">
          <Sel value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as FarmLog["status"] })}>
            <option value="done">DONE</option>
            <option value="pending">PENDING (PLANNED)</option>
          </Sel>
        </Lbl>
        <div className="sm:col-span-4">
          <Lbl label="NOTES">
            <In value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
          </Lbl>
        </div>
        <div className="flex items-center gap-3 sm:col-span-4">
          <Btn type="submit" accent={FARMER}>
            RECORD LOG
          </Btn>
          <Err msg={err} />
        </div>
      </form>
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        PATTERN — FARMOS LOG MODEL (TYPE · TIMESTAMP · QUANTITY · STATUS · ASSET) · REIMPLEMENTED; GPL CODE NOT EMBEDDED
      </p>
    </div>
  );
}

/* ================================================================== */
/* Plot GeoJSON                                                         */
/* ================================================================== */

type Pos = [number, number];

/** Polygon centroid + area (ha) on a local equirectangular projection — accurate for farm-sized plots. */
export function polygonStats(ring: Pos[]): { lat: number; lng: number; ha: number } {
  const pts = ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring;
  const lat0 = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const lng0 = pts.reduce((a, p) => a + p[0], 0) / pts.length;
  const R = 6371008.8;
  const xy = pts.map(([lng, lat]) => [((lng - lng0) * Math.PI) / 180 * R * Math.cos((lat0 * Math.PI) / 180), ((lat - lat0) * Math.PI) / 180 * R]);
  let a = 0;
  for (let i = 0; i < xy.length; i++) {
    const [x1, y1] = xy[i];
    const [x2, y2] = xy[(i + 1) % xy.length];
    a += x1 * y2 - x2 * y1;
  }
  return { lat: lat0, lng: lng0, ha: Math.abs(a) / 2 / 10_000 };
}

export function PlotGeo() {
  const { plots, live, reload } = usePlots();
  const [raw, setRaw] = useState("");
  const [meta, setMeta] = useState({ name: "", variety: "", altitude: "" });
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const exportGeo = () => {
    const fc = {
      type: "FeatureCollection",
      features: plots.map((p) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [Number(p.geo_lng), Number(p.geo_lat)] },
        properties: { id: p.id, name: p.name, variety: p.variety, altitude_m: p.altitude_m, area_ha: p.area_ha, owner_id: p.owner_id },
      })),
    };
    downloadText(`auctum-plots-${new Date().toISOString().slice(0, 10)}.geojson`, JSON.stringify(fc, null, 2), "application/geo+json");
    setMsg(`${plots.length} PLOTS EXPORTED AS GEOJSON (RFC 7946, WGS 84)`);
  };

  const importGeo = async () => {
    setErr(null);
    setMsg(null);
    let geom: { type: string; coordinates: unknown };
    try {
      const j = JSON.parse(raw) as { type: string; geometry?: typeof geom; features?: { geometry: typeof geom }[]; coordinates?: unknown };
      geom = (j.type === "FeatureCollection" ? j.features?.[0]?.geometry : j.type === "Feature" ? j.geometry : (j as typeof geom)) as typeof geom;
      if (!geom) throw new Error("no geometry");
    } catch {
      return setErr("NOT VALID GEOJSON — PASTE A FEATURE, FEATURECOLLECTION, POINT OR POLYGON.");
    }
    let lat: number;
    let lng: number;
    let ha: number | null = null;
    if (geom.type === "Point") {
      [lng, lat] = geom.coordinates as Pos;
    } else if (geom.type === "Polygon") {
      const ring = (geom.coordinates as Pos[][])[0];
      if (!ring || ring.length < 4) return setErr("POLYGON NEEDS A CLOSED RING OF ≥ 4 POSITIONS.");
      const s = polygonStats(ring);
      lat = s.lat;
      lng = s.lng;
      ha = Math.round(s.ha * 100) / 100;
    } else return setErr(`UNSUPPORTED GEOMETRY ${geom.type.toUpperCase()} — USE POINT OR POLYGON.`);
    if (!(lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180)) return setErr("COORDINATES OUT OF RANGE — GEOJSON IS [LONGITUDE, LATITUDE].");
    if (!meta.name.trim()) return setErr("NAME THE PLOT.");
    try {
      const { error } = await supabase.from("plots").insert({ owner_id: FARMER_HIEU, name: meta.name.trim(), geo_lat: Math.round(lat * 1e6) / 1e6, geo_lng: Math.round(lng * 1e6) / 1e6, altitude_m: meta.altitude === "" ? null : Number(meta.altitude), area_ha: ha, variety: meta.variety.trim() || null });
      if (error) throw error;
      await reload();
      setMsg(`PLOT ${meta.name.toUpperCase()} ADDED — ${lat.toFixed(5)}, ${lng.toFixed(5)}${ha != null ? ` · ${ha} HA` : ""}`);
      setRaw("");
      setMeta({ name: "", variety: "", altitude: "" });
    } catch {
      setErr("WRITE FAILED — PLOT NOT SAVED. CHECK CONNECTION AND RETRY.");
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Cap>PLOT GEODATA — GEOJSON IN, GEOJSON OUT</Cap>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">{live ? "LIVE — public.plots" : "OFFLINE"}</span>
      </div>
      <div className="mt-3">
        <Table head={["PLOT", "LAT", "LNG", "ALT", "HA", "VARIETY"]} rows={plots.map((p) => [p.name, Number(p.geo_lat).toFixed(5), Number(p.geo_lng).toFixed(5), p.altitude_m ?? "—", p.area_ha ?? "—", p.variety ?? "—"])} />
      </div>
      <div className="mt-3">
        <Btn accent={FARMER} onClick={exportGeo} disabled={!plots.length}>
          EXPORT GEOJSON
        </Btn>
      </div>
      <div className="mt-4 border border-[var(--hairline)] p-4">
        <Cap>IMPORT A PLOT — PASTE GEOJSON FROM A GPS APP (POINT OR POLYGON)</Cap>
        <Area rows={4} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder='{"type":"Polygon","coordinates":[[[108.4371,12.0412],[108.4389,12.0412],[108.4389,12.0428],[108.4371,12.0428],[108.4371,12.0412]]]}' className="mt-2" />
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <In placeholder="Plot name" value={meta.name} onChange={(e) => setMeta({ ...meta, name: e.target.value })} />
          <In placeholder="Variety" value={meta.variety} onChange={(e) => setMeta({ ...meta, variety: e.target.value })} />
          <In type="number" placeholder="Altitude m" value={meta.altitude} onChange={(e) => setMeta({ ...meta, altitude: e.target.value })} />
        </div>
        <div className="mt-2">
          <Btn accent={FARMER} solid onClick={() => void importGeo()} disabled={!raw.trim()}>
            ADD PLOT
          </Btn>
        </div>
      </div>
      <Receipt msg={msg} accent={FARMER} />
      <Err msg={err} />
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        PATTERN — FARMOS LAND ASSETS + TERRATRAC GEOJSON CAPTURE · RFC 7946
      </p>
    </div>
  );
}
