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
import ToolEmpty from "@/components/app/ToolEmpty";
import SampleData from "@/components/app/SampleData";
import { hasSample } from "@/lib/sampleData";
import GuideLink from "@/components/app/GuideLink";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { SUPABASE_URL, supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { NO_BUSINESS, useBusinessId } from "@/lib/owner";
import { BUILT_IN_FORMS, HARVEST_FORM, type FormDefinition } from "@/lib/forms";
import { toXForm } from "@/lib/xform";
import { PlotMapSvg, farmosExport } from "@/components/oss/PlotMap";
import { useTable } from "@/lib/store";
import { choicesCsv, repeatsOf, runForm, surveyCsv, type SurveyRow, type Values } from "@/lib/xlsform";
import { outboxFlush, outboxRead, outboxWrite, useOnline } from "@/lib/offline";
import { downloadText } from "@/lib/zip";
import { hash8 } from "@/components/primitives/biztools";
import { FARMER_HIEU, SEED_FARM_LOGS, type FarmLog } from "@/lib/oss-seeds";
import { Area, Btn, Cap, Err, In, Lbl, LineChart, ModeNote, Receipt, Sel, Table, fmtDate } from "@/components/oss/kit";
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
  boundary?: { type: "Polygon"; coordinates: [number, number][][] } | null;
  capture_method?: "point" | "walked_boundary" | "drawn_boundary" | null;
}

function usePlots() {
  // members see and log against their own plots only; signed out, the sample farms (preview)
  const bizId = useBusinessId(FARMER_HIEU);
  const sample = bizId === FARMER_HIEU;
  const [plots, setPlots] = useState<Plot[]>([]);
  const [live, setLive] = useState(false);
  const reload = useCallback(async () => {
    try {
      const { data, error } = await supabase.from("plots").select("*");
      if (!error && data) {
        setPlots(sample ? (data as Plot[]) : (data as Plot[]).filter((p) => p.owner_id === bizId));
        setLive(true);
      }
    } catch {
      /* offline */
    }
  }, [bizId, sample]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { plots, live, reload, setPlots };
}

/* ================================================================== */
/* ODK-style forms (getodk/collect) — library, question types, repeats   */
/* ================================================================== */

/** Kept for callers of the previous export: the built-in harvest survey. */
export const HARVEST_SURVEY: SurveyRow[] = HARVEST_FORM.survey;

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

/** A finalized submission waiting to sync (idempotent on its instance id). */
interface QueuedSubmission {
  instance: string;
  form_id: string;
  version: number;
  data: Record<string, unknown>;
  photos: { field: string; dataUrl: string }[];
  queued_at: string;
}

const OUTBOX = "odk-harvest";
const SUB_OUTBOX = "odk-submissions";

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

/** Shrink a photo to ≤ 1280 px JPEG so it fits field data plans and the 5 MB bucket limit. */
async function shrinkPhoto(file: File): Promise<string> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.8);
}

async function uploadPhoto(userId: string, instance: string, field: string, dataUrl: string): Promise<string | null> {
  const blob = await (await fetch(dataUrl)).blob();
  const path = `${userId}/${instance.replace(/[^\w-]/g, "")}/${field}.jpg`;
  const { error } = await supabase.storage.from("field-photos").upload(path, blob, { contentType: "image/jpeg", upsert: true });
  return error ? null : path;
}

async function sendSubmission(userId: string, s: QueuedSubmission): Promise<boolean> {
  const data = { ...s.data };
  for (const p of s.photos) {
    const path = await uploadPhoto(userId, s.instance, p.field, p.dataUrl);
    if (!path) return false;
    data[p.field] = path;
  }
  const { error } = await supabase.rpc("submit_form", { p_form_id: s.form_id, p_version: s.version, p_instance: s.instance, p_data: data, p_media: s.photos.map((p) => ({ field: p.field })) });
  return !error;
}

function useFormLibrary(live: boolean): FormDefinition[] {
  const [forms, setForms] = useState<FormDefinition[]>(BUILT_IN_FORMS);
  useEffect(() => {
    if (!live) return;
    void supabase
      .from("form_definitions")
      .select("form_id,version,title,survey,account_id")
      .eq("published", true)
      .then(({ data }) => {
        if (!data?.length) return;
        const best = new Map<string, FormDefinition & { mine: boolean }>();
        for (const f of data as (FormDefinition & { account_id: string | null })[]) {
          const mine = !!f.account_id;
          const cur = best.get(f.form_id);
          if (!cur || (mine && !cur.mine) || (mine === cur.mine && f.version > cur.version)) best.set(f.form_id, { ...f, mine });
        }
        setForms([...best.values()]);
      });
  }, [live]);
  return forms;
}

function ConnectCollect() {
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const make = async () => {
    setErr(null);
    const { data, error } = await supabase.rpc("create_odk_token", { p_label: "ODK Collect" });
    if (error) return setErr(error.message.toUpperCase());
    setUrl(`${SUPABASE_URL}/functions/v1/odk/${(data as { token: string }).token}`);
  };
  return (
    <div className="mt-4 border border-[var(--hairline)] p-3">
      <Cap>CONNECT ODK COLLECT (ANDROID) — THE SAME FORMS, SUBMITTED STRAIGHT INTO YOUR LEDGER</Cap>
      {url ? (
        <div className="mt-2 space-y-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">IN COLLECT: SETTINGS → PROJECT → SERVER → URL (SHOWN ONCE — STORE IT ON THE PHONE NOW):</p>
          <p className="select-all break-all border border-[var(--hairline)] bg-[var(--parchment-deep)] p-2 font-mono text-[11px] text-ink">{url}</p>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">THEN "DOWNLOAD FORM" — HARVEST AND FERMENTATION APPEAR. FINALIZED FORMS SEND THEMSELVES WHEN THE PHONE HAS SIGNAL.</p>
        </div>
      ) : (
        <div className="mt-2">
          <Btn accent={FARMER} onClick={() => void make()}>
            CREATE A DEVICE LINK
          </Btn>
        </div>
      )}
      <Err msg={err} />
    </div>
  );
}

export function OdkForm() {
  const { plots } = usePlots();
  const bizId = useBusinessId(FARMER_HIEU);
  const online = useOnline();
  const { user } = useAuth();
  const live = !!user;
  const forms = useFormLibrary(live);
  const [formId, setFormId] = useState("harvest");
  const def = forms.find((f) => f.form_id === formId) ?? forms[0];
  const today = new Date().toISOString().slice(0, 10);
  const blank = (): Values => ({ harvest_date: today, started: today, stage: "cherry" });
  const [input, setInput] = useState<Values>(blank);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [queue, setQueue] = useState<number>(() => outboxRead<QueuedHarvest>(OUTBOX).length + outboxRead<QueuedSubmission>(SUB_OUTBOX).length);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [gpsBusy, setGpsBusy] = useState<string | null>(null);

  const survey = useMemo(
    () => def.survey.map((r) => (r.name === "plot" ? { ...r, choices: plots.map((p) => ({ value: p.id, label: `${p.name}${p.variety ? ` · ${p.variety}` : ""}` })) } : r)),
    [def, plots]
  );
  const form = useMemo(() => runForm(survey, { ...input, today_iso: today }), [survey, input, today]);

  const flush = useCallback(async () => {
    const a = await outboxFlush<QueuedHarvest>(OUTBOX, sendHarvest);
    const b = user ? await outboxFlush<QueuedSubmission>(SUB_OUTBOX, (s) => sendSubmission(user.id, s)) : { sent: 0, left: outboxRead(SUB_OUTBOX).length };
    setQueue(a.left + b.left);
    const sent = a.sent + b.sent;
    if (sent) setMsg(`${sent} QUEUED SUBMISSION${sent === 1 ? "" : "S"} SYNCED${a.left + b.left ? ` · ${a.left + b.left} STILL WAITING` : ""}`);
  }, [user]);

  // ODK Collect behaviour: finalized forms auto-send when connectivity returns
  useEffect(() => {
    if (online && (outboxRead(OUTBOX).length || outboxRead(SUB_OUTBOX).length)) void flush();
  }, [online, flush]);

  const set = (k: string, val: string) => setInput((i) => ({ ...i, [k]: val }));

  const captureGps = (key: string) => {
    if (!("geolocation" in navigator)) return setErr("THIS DEVICE HAS NO GPS / LOCATION ACCESS.");
    setGpsBusy(key);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        set(key, `${p.coords.latitude.toFixed(6)} ${p.coords.longitude.toFixed(6)} ${Math.round(p.coords.altitude ?? 0)} ${Math.round(p.coords.accuracy)}`);
        setGpsBusy(null);
      },
      () => {
        setErr("LOCATION REFUSED OR UNAVAILABLE — TYPE \"LAT LON\" BY HAND IF YOU HAVE THEM.");
        setGpsBusy(null);
      },
      { enableHighAccuracy: true, timeout: 20000 }
    );
  };

  const onPhoto = async (key: string, file: File | undefined) => {
    if (!file) return;
    try {
      const url = await shrinkPhoto(file);
      setPhotos((p) => ({ ...p, [key]: url }));
      set(key, file.name);
    } catch {
      setErr("COULD NOT READ THAT IMAGE.");
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    setErr(null);
    setMsg(null);
    if (!form.valid) return setErr("FIX THE HIGHLIGHTED FIELDS — THE FORM WILL NOT FINALIZE WITH ERRORS.");
    const v = form.values;
    if (live) {
      // the whole instance (repeats as arrays) goes to form_submissions; the server derives harvest/fermentation rows
      const reps = repeatsOf(survey, v);
      const data: Record<string, unknown> = {};
      for (const r of survey) if (!["begin_repeat", "end_repeat"].includes(r.type) && !reps[r.name]) data[r.name] = v[r.name] ?? "";
      for (const [g, rows] of Object.entries(reps)) {
        data[g] = rows;
        const inner = survey.slice(survey.findIndex((r) => r.name === g) + 1, survey.findIndex((r) => r.type === "end_repeat" && survey.indexOf(r) > survey.findIndex((x) => x.name === g)));
        for (const r of inner) delete data[r.name];
      }
      const item: QueuedSubmission = { instance: `uuid:${crypto.randomUUID()}`, form_id: def.form_id, version: def.version, data, photos: Object.entries(photos).map(([field, dataUrl]) => ({ field, dataUrl })), queued_at: new Date().toISOString() };
      const ok = online ? await sendSubmission(user!.id, item) : false;
      if (!ok) {
        outboxWrite(SUB_OUTBOX, [...outboxRead<QueuedSubmission>(SUB_OUTBOX), item]);
        setQueue((n) => n + 1);
        setMsg(`FINALIZED OFFLINE — QUEUED ON THIS DEVICE (${item.instance.slice(5, 13)}) · SENDS WHEN ONLINE`);
      } else setMsg(`SUBMITTED — ${def.title.toUpperCase()} V${def.version} · ${item.instance.slice(5, 13)}`);
      setInput({ ...blank(), plot: v.plot ?? "" });
      setPhotos({});
      setTouched(false);
      return;
    }
    // signed-out demo: the harvest form writes a harvest log directly (as before)
    if (def.form_id !== "harvest") return setErr("SIGN IN TO SUBMIT THIS FORM — DEMO MODE ONLY KEEPS HARVESTS.");
    const n = (k: string) => (v[k] === "" || v[k] === undefined ? null : Number(v[k]));
    const plot = plots.find((p) => p.id === v.plot);
    const payload = {
      plot_id: v.plot,
      owner_id: plot?.owner_id ?? bizId,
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
      outboxWrite(OUTBOX, [...outboxRead<QueuedHarvest>(OUTBOX), item]);
      setQueue((q) => q + 1);
      setMsg(`FINALIZED OFFLINE — QUEUED ON THIS DEVICE (${hash8(item.hash)}) · SENDS WHEN ONLINE`);
    } else setMsg(`SUBMITTED TO THE LEDGER — ${hash8(item.hash)}`);
    setInput({ ...blank(), plot: v.plot ?? "" });
    setTouched(false);
  };

  const fieldInput = (f: (typeof form.fields)[number]) => {
    const { row, value, key } = f;
    if (row.type === "select_one")
      return (
        <Sel value={value} onChange={(e) => set(key, e.target.value)}>
          <option value="">— choose —</option>
          {row.choices?.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </Sel>
      );
    if (row.type === "select_multiple") {
      const picked = new Set(value.split(/\s+/).filter(Boolean));
      return (
        <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1">
          {row.choices?.map((c) => (
            <label key={c.value} className="flex items-center gap-1 font-mono text-[11px] text-ink">
              <input
                type="checkbox"
                checked={picked.has(c.value)}
                onChange={(e) => {
                  const n = new Set(picked);
                  if (e.target.checked) n.add(c.value);
                  else n.delete(c.value);
                  set(key, [...n].join(" "));
                }}
              />
              {c.label}
            </label>
          ))}
        </div>
      );
    }
    if (row.type === "geopoint")
      return (
        <span className="flex gap-2">
          <In value={value} onChange={(e) => set(key, e.target.value)} placeholder="lat lon" />
          <Btn accent={FARMER} onClick={() => captureGps(key)} disabled={gpsBusy === key}>
            {gpsBusy === key ? "LOCATING…" : "USE GPS"}
          </Btn>
        </span>
      );
    if (row.type === "image")
      return (
        <span className="flex items-center gap-2">
          <input type="file" accept="image/*" capture="environment" onChange={(e) => void onPhoto(key, e.target.files?.[0])} className="font-mono text-[10px]" />
          {photos[key] && <img src={photos[key]} alt="" className="h-10 w-10 object-cover" />}
        </span>
      );
    if (row.type === "text") return <Area rows={2} value={value} onChange={(e) => set(key, e.target.value)} />;
    return <In type={row.type === "date" ? "date" : "number"} step={row.type === "decimal" ? "any" : undefined} value={value} onChange={(e) => set(key, e.target.value)} />;
  };

  // group repeat instances for display
  const blocks: ReactNode[] = [];
  const shown = form.fields.filter((f) => f.relevant && f.row.type !== "end_repeat");
  for (let i = 0; i < shown.length; i++) {
    const f = shown[i];
    if (f.row.type === "begin_repeat") {
      const g = f.row.name;
      const count = Number(f.value);
      const inner = shown.filter((x) => x.group === g);
      blocks.push(
        <fieldset key={`rep-${g}`} className="border border-dashed border-[var(--hairline)] p-3 sm:col-span-2">
          <legend className="px-1 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">{f.row.label} · {count}</legend>
          {Array.from({ length: count }, (_, n) => (
            <div key={n} className="mb-2 grid gap-2 border-b border-[var(--hairline)] pb-2 sm:grid-cols-3">
              {inner.filter((x) => x.instance === n).map((x) => (
                <div key={x.key}>
                  <Lbl label={`${x.row.label}${x.row.required ? " *" : ""}`}>{fieldInput(x)}</Lbl>
                  {touched && x.error && <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-oxblood">{x.error}</p>}
                </div>
              ))}
              <div className="flex items-end">
                <Btn
                  accent="var(--oxblood)"
                  onClick={() =>
                    setInput((iv) => {
                      // drop instance n and shift the later ones down
                      const next: Values = {};
                      for (const [k2, val] of Object.entries(iv)) {
                        const m = k2.match(new RegExp(`^${g}\\[(\\d+)\\]\\.(.+)$`));
                        if (!m) next[k2] = val;
                        else if (Number(m[1]) < n) next[k2] = val;
                        else if (Number(m[1]) > n) next[`${g}[${Number(m[1]) - 1}].${m[2]}`] = val;
                      }
                      next[`${g}#count`] = String(count - 1);
                      return next;
                    })
                  }
                >
                  REMOVE
                </Btn>
              </div>
            </div>
          ))}
          <Btn accent={FARMER} onClick={() => set(`${g}#count`, String(count + 1))}>
            ADD ANOTHER
          </Btn>
        </fieldset>
      );
      continue;
    }
    if (f.group) continue;
    const showErr = touched && f.error;
    if (f.row.type === "calculate") {
      blocks.push(
        <div key={f.key} className="border border-dashed border-[var(--hairline)] p-2">
          <Cap>{f.row.label} (CALCULATED)</Cap>
          <p className="mt-1 font-mono text-sm text-ink">{f.value || "—"}</p>
        </div>
      );
      continue;
    }
    blocks.push(
      <div key={f.key} className={f.row.type === "text" || f.row.type === "select_multiple" ? "sm:col-span-2" : undefined}>
        <Lbl label={`${f.row.label}${f.row.required ? " *" : ""}`}>{fieldInput(f)}</Lbl>
        {f.row.hint && !showErr && <p className="mt-0.5 font-mono text-[9px] text-slate">{f.row.hint}</p>}
        {showErr && <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-oxblood">{f.error}</p>}
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <Cap>FORM</Cap>
          <Sel aria-label="Form" value={def.form_id} onChange={(e) => { setFormId(e.target.value); setInput(blank()); setPhotos({}); setTouched(false); }} className="w-auto">
            {forms.map((f) => (
              <option key={f.form_id} value={f.form_id}>
                {f.title} · v{f.version}
              </option>
            ))}
          </Sel>
        </span>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em]" style={{ color: online ? "var(--status-verified)" : "var(--status-review)" }}>
          {online ? "ONLINE" : "OFFLINE — SUBMISSIONS QUEUE ON DEVICE"} · {queue} IN OUTBOX
        </span>
      </div>
      <form onSubmit={submit} className="mt-3 grid gap-3 border border-[var(--hairline)] p-4 sm:grid-cols-2">
        {blocks}
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Btn type="submit" accent={FARMER} solid>
            FINALIZE & SEND
          </Btn>
          {queue > 0 && (
            <Btn accent={FARMER} onClick={() => void flush()} disabled={!online}>
              SEND OUTBOX ({queue})
            </Btn>
          )}
          <Btn accent={FARMER} onClick={() => downloadText(`${def.form_id}-v${def.version}-survey.csv`, surveyCsv(def.survey), "text/csv")}>
            XLSFORM SURVEY CSV
          </Btn>
          <Btn accent={FARMER} onClick={() => downloadText(`${def.form_id}-v${def.version}-choices.csv`, choicesCsv(survey), "text/csv")}>
            CHOICES CSV
          </Btn>
          <Btn accent={FARMER} onClick={() => downloadText(`${def.form_id}.xml`, toXForm(def.form_id, def.version, def.title, survey), "text/xml")}>
            ODK XFORM (.XML)
          </Btn>
        </div>
      </form>
      <Receipt msg={msg} accent={FARMER} />
      <Err msg={err} />
      {plots.length === 0 && <Cap className="mt-2">NO PLOTS LOADED — CONNECT ONCE TO CACHE YOUR PLOT LIST.</Cap>}
      {live && <ConnectCollect />}
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        WORKS WITH THE ODK COLLECT APP · GPS · PHOTO · MULTI-SELECT · REPEATS · FINALIZE / AUTO-SEND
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
  const bizId = useBusinessId(FARMER_HIEU);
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
    if (!bizId) return setErr(NO_BUSINESS);
    await logs.insert({ plot_id: f.plot_id || null, owner_id: bizId, log_type: f.log_type, name: f.name.trim(), quantity: f.quantity === "" ? null : Number(f.quantity), unit: f.unit.trim() || null, status: f.status, timestamp: new Date(f.timestamp).toISOString(), notes: f.notes.trim() || null });
    setF({ ...f, name: "", quantity: "", unit: "", notes: "" });
  };

  const plotName = (id: string | null) => plots.find((p) => p.id === id)?.name ?? "FARM-WIDE";

  return (
    <div>
      {(!logs.loaded || logs.rows.length === 0) && <ToolEmpty loading={!logs.loaded} what="Your field log — picking, fermentation and drying readings, each one hash-chained to your lot." action="Add your first log entry" extra={<GuideLink guide="farmer" />} />}
      {logs.loaded && (logs.rows.length === 0 || hasSample(logs.rows as { is_sample?: boolean }[])) && <SampleData set="farm" present={hasSample(logs.rows as { is_sample?: boolean }[])} onChange={() => void logs.reload()} />}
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
      <FermentationSeries />
      <p className="mt-6 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        EVERY RECORD: TYPE · TIME · QUANTITY · STATUS · PLOT
      </p>
    </div>
  );
}

/** farmOS fermentation series submitted through the fermentation form (temperature and pH over hours). */
function FermentationSeries() {
  const { user } = useAuth();
  const [rows, setRows] = useState<{ submission_id: string; method: string | null; started: string | null; hour: number; temp_c: number | null; ph: number | null }[]>([]);
  useEffect(() => {
    if (!user) return;
    void supabase.from("fermentation_readings").select("submission_id,method,started,hour,temp_c,ph").order("hour").then(({ data }) => setRows((data as typeof rows) ?? []));
  }, [user]);
  if (!rows.length) return null;
  const runs = [...new Set(rows.map((r) => r.submission_id))].slice(-3);
  return (
    <div className="mt-5">
      <Cap>FERMENTATION SERIES — FROM THE FERMENTATION FORM (TEMPERATURE °C · PH ×10)</Cap>
      {runs.map((id) => {
        const rs = rows.filter((r) => r.submission_id === id);
        return (
          <div key={id} className="mt-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{rs[0].method?.replace("_", " ")} · STARTED {rs[0].started} · {rs.length} READINGS</p>
            <LineChart
              height={140}
              series={[
                { label: "TEMP °C", color: FARMER, points: rs.filter((r) => r.temp_c != null).map((r) => ({ t: r.hour * 3600, temp: Number(r.temp_c) })) },
                { label: "PH ×10", color: "var(--sage)", dashed: true, points: rs.filter((r) => r.ph != null).map((r) => ({ t: r.hour * 3600, temp: Number(r.ph) * 10 })) },
              ]}
            />
          </div>
        );
      })}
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

/* ================================================================== */
/* Mark your plot — guided walk, farmer-facing, no map or file needed  */
/* ================================================================== */

/** One of three plain states for a plot card — never a form, never a field list. */
function plotStatus(p: Plot): { label: string; hint: string; accent: "ready" | "help" } {
  if (p.boundary) return { label: "Ready", hint: "The edges of this plot are marked.", accent: "ready" };
  return { label: "Needs your help", hint: "Walk the edge of this plot to finish marking it.", accent: "help" };
}

export function PlotStatusList() {
  const { plots } = usePlots();
  if (!plots.length) return null;
  return (
    <ul className="mt-3 space-y-2">
      {plots.map((p) => {
        const s = plotStatus(p);
        return (
          <li key={p.id} className="flex items-center justify-between gap-3 border border-[var(--hairline)] p-3">
            <div>
              <p className="font-medium">{p.name}</p>
              <p className="mt-0.5 text-sm text-slate">{s.hint}</p>
            </div>
            <span
              className="shrink-0 rounded-full px-2.5 py-1 font-mono text-[9px] font-semibold uppercase tracking-[0.14em]"
              style={s.accent === "ready" ? { background: "var(--c-farmer)", color: "white" } : { background: "var(--parchment-deep)", color: "var(--oxblood)", border: "1px solid var(--oxblood)" }}
            >
              {s.label.toUpperCase()}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

type WalkStep = "idle" | "name" | "walking" | "review";

/** 5 m minimum spacing between kept trail points so a slow walk doesn't flood the ring with near-duplicate corners. */
const MIN_STEP_M = 5;
const metersBetween = (a: Pos, b: Pos) => {
  const dLat = (b[1] - a[1]) * 111_320;
  const dLng = (b[0] - a[0]) * 111_320 * Math.cos((b[1] * Math.PI) / 180);
  return Math.hypot(dLat, dLng);
};

export function PlotWalk() {
  const { reload } = usePlots();
  const bizId = useBusinessId(FARMER_HIEU);
  const online = useOnline();
  const [step, setStep] = useState<WalkStep>("idle");
  const [name, setName] = useState("");
  const [trail, setTrail] = useState<Pos[]>([]);
  const [watchId, setWatchId] = useState<number | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const stopWatch = () => {
    if (watchId != null) navigator.geolocation.clearWatch(watchId);
    setWatchId(null);
  };

  const startWalk = () => {
    setErr(null);
    if (!name.trim()) return setErr("NAME THIS PLOT FIRST.");
    if (!("geolocation" in navigator)) return setErr("THIS PHONE CANNOT SHARE ITS LOCATION — ASK SOMEONE TO HELP YOU MARK THIS PLOT.");
    setTrail([]);
    setStep("walking");
    const id = navigator.geolocation.watchPosition(
      (p) => {
        setAccuracy(Math.round(p.coords.accuracy));
        const next: Pos = [Number(p.coords.longitude.toFixed(6)), Number(p.coords.latitude.toFixed(6))];
        setTrail((prev) => {
          const last = prev[prev.length - 1];
          if (last && metersBetween(last, next) < MIN_STEP_M) return prev;
          return [...prev, next];
        });
      },
      () => {
        setErr("YOUR PHONE DIDN'T SHARE ITS LOCATION — CHECK LOCATION PERMISSION AND TRY AGAIN.");
        stopWatch();
        setStep("name");
      },
      { enableHighAccuracy: true, maximumAge: 2000 }
    );
    setWatchId(id);
  };

  const finishWalk = () => {
    stopWatch();
    if (trail.length < 4) {
      setErr("KEEP WALKING — MARK AT LEAST 4 POINTS AROUND THE EDGE BEFORE YOU FINISH.");
      return;
    }
    setStep("review");
  };

  const cancelWalk = () => {
    stopWatch();
    setTrail([]);
    setErr(null);
    setStep("idle");
  };

  const startOver = () => {
    setTrail([]);
    setErr(null);
    setStep("name");
  };

  const stats = trail.length >= 4 ? polygonStats(trail) : null;

  const save = async () => {
    if (!stats) return;
    if (!bizId) return setErr(NO_BUSINESS);
    const closed = [...trail, trail[0]].map(([x, y]) => [Math.round(x * 1e6) / 1e6, Math.round(y * 1e6) / 1e6] as Pos);
    const record = {
      owner_id: bizId,
      name: name.trim(),
      geo_lat: Math.round(stats.lat * 1e6) / 1e6,
      geo_lng: Math.round(stats.lng * 1e6) / 1e6,
      area_ha: Math.round(stats.ha * 100) / 100,
      boundary: { type: "Polygon" as const, coordinates: [closed] },
      capture_method: "walked_boundary" as const,
    };
    const done = (savedMsg: string) => {
      setMsg(savedMsg);
      setStep("idle");
      setName("");
      setTrail([]);
    };
    if (online) {
      const { error } = await supabase.from("plots").insert(record);
      if (!error) {
        await reload();
        return done(`${name.trim()} is marked — about ${record.area_ha} hectares.`.toUpperCase());
      }
    }
    const queued = outboxRead<typeof record & { queued_at: string }>("plot-walks");
    outboxWrite("plot-walks", [...queued, { ...record, queued_at: new Date().toISOString() }]);
    done("SAVED ON THIS PHONE — IT WILL UPLOAD WHEN YOU'RE BACK ONLINE.");
  };

  return (
    <div>
      <Cap>MARK YOUR PLOT</Cap>
      <PlotStatusList />
      {step === "idle" && (
        <div className="mt-4">
          <Btn accent={FARMER} solid onClick={() => setStep("name")}>
            ADD A NEW PLOT
          </Btn>
        </div>
      )}
      {step === "name" && (
        <div className="mt-4 border border-[var(--hairline)] p-4">
          <Lbl label="WHAT DO YOU CALL THIS PLOT?">
            <In value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Back field, Near the creek" />
          </Lbl>
          <p className="mt-3 text-sm text-slate">Walk all the way around the edge of the plot with your phone. We'll mark the shape as you go.</p>
          <div className="mt-3 flex gap-2">
            <Btn accent={FARMER} solid onClick={startWalk}>
              START WALKING
            </Btn>
            <Btn onClick={cancelWalk}>CANCEL</Btn>
          </div>
        </div>
      )}
      {step === "walking" && (
        <div className="mt-4 border border-[var(--hairline)] p-4">
          <p className="font-medium">Walking the edge of {name || "this plot"}…</p>
          <p className="mt-1 text-sm text-slate">
            {trail.length} point{trail.length === 1 ? "" : "s"} marked so far
            {accuracy != null ? ` · phone accuracy about ${accuracy} m` : ""}.
          </p>
          <p className="mt-1 text-sm text-slate">Keep your phone with you and walk the full edge, then come back and tap finish.</p>
          <div className="mt-3 flex gap-2">
            <Btn accent={FARMER} solid onClick={finishWalk}>
              FINISH — I'M BACK WHERE I STARTED
            </Btn>
            <Btn onClick={cancelWalk}>CANCEL</Btn>
          </div>
        </div>
      )}
      {step === "review" && stats && (
        <div className="mt-4 border border-[var(--hairline)] p-4">
          <p className="font-medium">{name} is about {Math.round(stats.ha * 100) / 100} hectares.</p>
          <p className="mt-1 text-sm text-slate">Does that look right for this plot?</p>
          <div className="mt-3 flex gap-2">
            <Btn accent={FARMER} solid onClick={() => void save()}>
              YES — SAVE THIS PLOT
            </Btn>
            <Btn onClick={startOver}>START OVER</Btn>
          </div>
        </div>
      )}
      <Receipt msg={msg} accent={FARMER} />
      <Err msg={err} />
    </div>
  );
}

export function PlotGeo() {
  const { plots, live, reload } = usePlots();
  const bizId = useBusinessId(FARMER_HIEU);
  const [raw, setRaw] = useState("");
  const [meta, setMeta] = useState({ name: "", variety: "", altitude: "" });
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const exportGeo = () => {
    const fc = {
      type: "FeatureCollection",
      features: plots.map((p) => ({
        type: "Feature",
        // the mapped boundary when there is one (farmOS land asset / EUDR geolocation), else the centre point
        geometry: p.boundary ?? { type: "Point", coordinates: [Number(p.geo_lng), Number(p.geo_lat)] },
        properties: { id: p.id, name: p.name, variety: p.variety, altitude_m: p.altitude_m, area_ha: p.area_ha, owner_id: p.owner_id },
      })),
    };
    downloadText(`auctum-plots-${new Date().toISOString().slice(0, 10)}.geojson`, JSON.stringify(fc, null, 2), "application/geo+json");
    setMsg(`${plots.length} PLOTS EXPORTED AS GEOJSON (RFC 7946, WGS 84) · ${plots.filter((p) => p.boundary).length} WITH BOUNDARIES`);
  };

  const exportFarmos = async () => {
    const { data: logs } = await supabase.from("farm_logs").select("id,log_type,name,timestamp,status,notes,quantity,unit,plot_id");
    downloadText(`auctum-farmos-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(farmosExport(plots, (logs as Parameters<typeof farmosExport>[1]) ?? []), null, 2), "application/vnd.api+json");
    setMsg(`FARMOS JSON:API EXPORT — ${plots.length} LAND ASSETS + ${(logs ?? []).length} LOGS`);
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
    let boundary: Plot["boundary"] = null;
    if (geom.type === "Point") {
      [lng, lat] = geom.coordinates as Pos;
    } else if (geom.type === "Polygon") {
      const ring = (geom.coordinates as Pos[][])[0];
      if (!ring || ring.length < 4) return setErr("POLYGON NEEDS A CLOSED RING OF ≥ 4 POSITIONS.");
      const s = polygonStats(ring);
      lat = s.lat;
      lng = s.lng;
      ha = Math.round(s.ha * 100) / 100;
      // keep the polygon itself (closed ring, 6 decimals ≈ 0.1 m)
      const closed = ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring : [...ring, ring[0]];
      boundary = { type: "Polygon", coordinates: [closed.map(([x, y]) => [Math.round(x * 1e6) / 1e6, Math.round(y * 1e6) / 1e6] as [number, number])] };
    } else return setErr(`UNSUPPORTED GEOMETRY ${geom.type.toUpperCase()} — USE POINT OR POLYGON.`);
    if (!(lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180)) return setErr("COORDINATES OUT OF RANGE — GEOJSON IS [LONGITUDE, LATITUDE].");
    if (!meta.name.trim()) return setErr("NAME THE PLOT.");
    if (!bizId) return setErr(NO_BUSINESS);
    try {
      const { error } = await supabase.from("plots").insert({ owner_id: bizId, name: meta.name.trim(), geo_lat: Math.round(lat * 1e6) / 1e6, geo_lng: Math.round(lng * 1e6) / 1e6, altitude_m: meta.altitude === "" ? null : Number(meta.altitude), area_ha: ha, variety: meta.variety.trim() || null, boundary });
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
        <PlotMapSvg plots={plots} />
      </div>
      <div className="mt-3">
        <Table head={["PLOT", "LAT", "LNG", "ALT", "HA", "BOUNDARY", "VARIETY"]} rows={plots.map((p) => [p.name, Number(p.geo_lat).toFixed(5), Number(p.geo_lng).toFixed(5), p.altitude_m ?? "—", p.area_ha ?? "—", p.boundary ? `${p.boundary.coordinates[0].length - 1} VERTICES` : "POINT ONLY", p.variety ?? "—"])} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Btn accent={FARMER} onClick={exportGeo} disabled={!plots.length}>
          EXPORT GEOJSON
        </Btn>
        <Btn accent={FARMER} onClick={() => void exportFarmos()} disabled={!plots.length}>
          EXPORT FOR FARMOS (JSON:API)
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
        PLOT BOUNDARIES AS GEOJSON (RFC 7946) — READY FOR EUDR DUE DILIGENCE
      </p>
    </div>
  );
}
