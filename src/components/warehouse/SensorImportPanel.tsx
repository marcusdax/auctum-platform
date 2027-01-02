import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  auditBayClimateAndStratification,
  CONNECTOR_ENGINE_VERSION,
  inspectTimes,
  offsetInColumnName,
  readCsvTable,
  runConnector,
  sensorNameAllowed,
  suggestReadingRecipe,
  zonedToUtc,
  type BayClimateAuditResult,
  type ConnectorRecipe,
  type RackSensorReading,
} from "../../../packages/domain/src/index.ts";
import {
  bayHistory, keepStorageRecord, myWarehouses, readSensorFile, recentImports, saveReadings, undoImport,
  type Placements, type RackLevel, type SavedImport, type Warehouse,
} from "@/lib/sensorImport";
import StorageRecordCard from "./StorageRecordCard";
import { FILE_NOTE, type RecordNote } from "./storageRecordNotes";

interface Loaded { name: string; sha256: string; columns: string[]; rows: Record<string, string>[] }
interface Mapping { sensor: string; fixedName: string; at: string; temp: string; unit: "" | "C" | "F"; humidity: string; order: "" | "mdy" | "dmy" }
interface Shown { audit: BayClimateAuditResult; readings: RackSensorReading[]; note: RecordNote | null; timeZone: string; basis: unknown[]; stay: { lot: string; bay: string; fromIso: string; toIso: string } }

const LEVELS: [RackLevel, string][] = [["floor", "Floor"], ["low", "Low rack"], ["mid", "Middle rack"], ["top", "Top rack"]];
const BAY = /^[A-Z0-9][A-Z0-9._/-]{0,39}$/;
const count = (n: number, one: string) => `${n.toLocaleString("en-US")} ${one}${n === 1 ? "" : "s"}`;
const words = (e: unknown, otherwise: string) => (e instanceof Error && e.message ? e.message : otherwise);

function allZones(): string[] {
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const list = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone") ?? [];
  return [...new Set([here, "UTC", ...list])];
}

/** Turns "2027-01-05T08:00" from a date box into UTC in the chosen zone. */
function stayTime(value: string, timeZone: string): string | null {
  const wall = Date.parse(`${value}:00Z`);
  const at = Number.isFinite(wall) ? zonedToUtc(wall, timeZone) : [];
  return at.length ? new Date(at[0]!).toISOString() : null;
}
/** The reverse, for filling the date boxes. */
function boxTime(iso: string, timeZone: string): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** A warehouse loads its own sensor file: choose, confirm the columns, place the sensors, check, save. */
export default function SensorImportPanel({ floorMode }: { floorMode: boolean }) {
  const [warehouses, setWarehouses] = useState<Warehouse[] | null>(null);
  const [profile, setProfile] = useState("");
  /** The fingerprint of the record on screen, once it is kept. */
  const [kept, setKept] = useState<string | null>(null);
  const [imports, setImports] = useState<SavedImport[]>([]);
  const [file, setFile] = useState<Loaded | null>(null);
  const [map, setMap] = useState<Mapping | null>(null);
  const [timeZone, setTimeZone] = useState(() => allZones()[0]!);
  const [places, setPlaces] = useState<Placements>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [undoing, setUndoing] = useState<string | null>(null);
  const [stay, setStay] = useState({ lot: "", bay: "", from: "", to: "", packaging: "", moisture: "" });
  const [shown, setShown] = useState<Shown | null>(null);
  const zones = useMemo(() => allZones(), []);

  const refresh = useCallback(async (id: string) => {
    const list = await recentImports(id);
    setImports(list);
    return list;
  }, []);

  useEffect(() => {
    let on = true;
    myWarehouses().then((rows) => { if (on) { setWarehouses(rows); setProfile(rows[0]?.id ?? ""); } }).catch(() => on && setWarehouses([]));
    return () => { on = false; };
  }, []);
  useEffect(() => {
    if (!profile) return;
    let on = true;
    recentImports(profile).then((l) => on && setImports(l)).catch((e: unknown) => on && setError(words(e, "Your saved imports could not be loaded.")));
    return () => { on = false; };
  }, [profile]);

  const approved = Boolean(profile);
  const size = floorMode ? "min-h-[56px]" : "min-h-[44px]";
  const field = `mt-1 w-full border border-[var(--hairline)] bg-fabric-parchment px-3 text-base text-ink ${size}`;
  const primary = `cursor-pointer border border-[var(--ink)] bg-[var(--ink)] px-5 text-sm font-semibold text-parchment disabled:cursor-not-allowed disabled:opacity-40 ${size}`;
  const quiet = `cursor-pointer border border-[var(--ink)] bg-fabric-parchment px-4 text-sm text-ink disabled:opacity-40 ${size}`;

  const choose = async (f: File | undefined) => {
    if (!f) return;
    setError(null); setDone(null); setShown(null); setFile(null); setMap(null); setBusy("Reading the file");
    try {
      const { text, sha256 } = await readSensorFile(f);
      const { columns, rows } = readCsvTable(text);
      if (columns.length < 2 || rows.length === 0) throw new Error("No readings were found in this file. Export the readings as CSV from your sensor's app.");
      const { fields } = suggestReadingRecipe(columns).recipe;
      const at = fields.at?.from[0] ?? "";
      const temp = fields.temp?.from[0] ?? columns.find((c) => /^(?!.*dew).*temp/i.test(c)) ?? "";
      setMap({
        sensor: fields.sensorId?.from[0] ?? "", fixedName: "", at, temp, unit: (fields.temp?.unit as "C" | "F" | undefined) ?? "", humidity: fields.humidity?.from[0] ?? "",
        order: inspectTimes(rows.map((r) => r[at] ?? "")).dateOrder ?? "",
      });
      setPlaces(Object.assign({}, ...[...imports].reverse().filter((i) => !i.undone).map((i) => i.placements)) as Placements);
      setFile({ name: f.name, sha256, columns, rows });
    } catch (e) { setError(words(e, "This file could not be read.")); }
    finally { setBusy(null); }
  };

  const timeColumn = map?.at ?? "";
  const times = useMemo(() => (file && timeColumn ? inspectTimes(file.rows.map((r) => r[timeColumn] ?? "")) : null), [file, timeColumn]);
  const columnOffset = timeColumn ? offsetInColumnName(timeColumn) : undefined;
  const settle = (at: string) => file && setMap((m) => m && { ...m, at, order: inspectTimes(file.rows.map((r) => r[at] ?? "")).dateOrder ?? "" });

  const missing = !map ? [] : [
    !map.sensor && !sensorNameAllowed(map.fixedName.trim()) && "the sensor", !map.at && "the time column", !map.temp && "the temperature column",
    map.temp && !map.unit && "°C or °F", !map.humidity && "the humidity column", times?.slashed && !map.order && "the date order",
  ].filter((x): x is string => Boolean(x));

  const recipe = useMemo((): (ConnectorRecipe & { target: "bay_reading" }) | null => (!map ? null : {
    id: "file", label: "Uploaded file", version: "1", target: "bay_reading", arrives: "file", confirmed: true, source: "Columns confirmed by the person who uploaded the file",
    fields: {
      sensorId: map.sensor ? { from: [map.sensor] } : { from: [], fixed: map.fixedName.trim() },
      at: { from: [map.at] }, temp: { from: [map.temp], unit: map.unit || "C" }, humidity: { from: [map.humidity], unit: "pct" },
    },
  }), [map]);

  // Checked with every sensor in a stand-in place, so problems in the file show before anyone types a bay.
  const incomplete = missing.length > 0;
  const check = useMemo(() => {
    if (!file || !map || !recipe || incomplete) return null;
    const names = map.sensor ? [...new Set(file.rows.map((r) => (r[map.sensor] ?? "").trim()))].filter(sensorNameAllowed) : [map.fixedName.trim()];
    const run = runConnector(recipe, file.rows, {
      placements: Object.fromEntries(names.map((n) => [n, { bayCode: "-", rackTier: "floor" as const }])), nowIso: new Date().toISOString(),
      ...(columnOffset ? { utcOffset: columnOffset } : { timeZone }), ...(map.order ? { dateOrder: map.order } : {}),
    });
    const sensors = new Map<string, { n: number; from: string; to: string; cold: number; hot: number; dry: number; damp: number }>();
    for (const r of run.accepted) {
      const s = sensors.get(r.sensorId);
      if (!s) sensors.set(r.sensorId, { n: 1, from: r.at, to: r.at, cold: r.tempC, hot: r.tempC, dry: r.rhPct, damp: r.rhPct });
      else {
        s.n++; if (r.at < s.from) s.from = r.at; if (r.at > s.to) s.to = r.at;
        s.cold = Math.min(s.cold, r.tempC); s.hot = Math.max(s.hot, r.tempC); s.dry = Math.min(s.dry, r.rhPct); s.damp = Math.max(s.damp, r.rhPct);
      }
    }
    const why = new Map<string, { n: number; first: number; reason: string; remedy: string }>();
    for (const b of run.refused) { const w = why.get(b.code); if (w) w.n++; else why.set(b.code, { n: 1, first: b.row, reason: b.reason, remedy: b.remedy }); }
    return { run, sensors: [...sensors.entries()], why: [...why.entries()] };
  }, [file, map, recipe, timeZone, columnOffset, incomplete]);

  const sensorNames = check?.sensors.map(([n]) => n) ?? [];
  const placed = (n: string) => Object.hasOwn(places, n) && BAY.test(places[n]![0]) && LEVELS.some(([l]) => l === places[n]![1]);
  const unplaced = sensorNames.filter((n) => !placed(n));
  const place = (n: string, bay: string, level: RackLevel | "") => setPlaces((p) => ({ ...p, [n]: [bay.toUpperCase().replace(/\s+/g, "-"), level as RackLevel] }));
  const at = (n: string): [string, string] => (Object.hasOwn(places, n) ? places[n]! : ["", ""]);
  const day = (iso: string) => new Date(iso).toLocaleString("en-US", { timeZone, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

  const fillStay = (first: string, last: string, bay: string) => setStay((s) => ({ ...s, bay, from: boxTime(first, timeZone), to: boxTime(last, timeZone) }));
  const inPlace = (): RackSensorReading[] => (check?.run.accepted ?? []).map((r) => ({ ...r, bayCode: places[r.sensorId]![0], rackTier: places[r.sensorId]![1] }));

  const save = async () => {
    if (!file || !check || !recipe) return;
    setBusy("Saving"); setError(null); setDone(null);
    try {
      const { run } = check;
      const r = await saveReadings({
        profile, sha256: file.sha256, engineVersion: CONNECTOR_ENGINE_VERSION, recipe: { fields: recipe.fields, timeZone: columnOffset ?? timeZone, dateOrder: map?.order || null },
        placements: Object.fromEntries(sensorNames.map((n) => [n, places[n]!])), readings: run.accepted, seen: run.rowsSeen, refused: run.refused.length, repeated: run.repeats,
      });
      setDone([
        r.saved ? `Saved ${count(r.saved, "reading")}.` : "Nothing new to save.",
        r.repeated ? `${count(r.repeated, "reading")} ${r.repeated === 1 ? "was" : "were"} already saved.` : "",
        r.clashed ? `${count(r.clashed, "reading")} disagreed with one already saved for the same moment, so the first one was kept.` : "",
      ].filter(Boolean).join(" "));
      const span = check.sensors.map(([, s]) => s);
      fillStay(span.map((s) => s.from).sort()[0]!, span.map((s) => s.to).sort().at(-1)!, places[sensorNames[0]!]![0]);
      setFile(null); setMap(null);
      await refresh(profile).catch(() => undefined);
    } catch (e) { setError(words(e, "The readings could not be saved.")); }
    finally { setBusy(null); }
  };

  const keep = async () => {
    if (!shown) return;
    setBusy("Keeping the record"); setError(null);
    try {
      const body = JSON.stringify({ stay: shown.stay, timeZone: shown.timeZone, readings: shown.readings.length, card: shown.audit.proofCard, blocks: shown.audit.blocks });
      setKept(await keepStorageRecord({ profile, ...shown.stay, body, engineVersion: CONNECTOR_ENGINE_VERSION }));
    } catch (e) { setError(words(e, "The record could not be kept.")); }
    finally { setBusy(null); }
  };

  const undo = async (id: string) => {
    setBusy("Undoing"); setError(null); setDone(null);
    try { await undoImport(id); setDone("Import undone. Its readings no longer count in any storage record."); setShown(null); await refresh(profile); }
    catch (e) { setError(words(e, "The import could not be undone.")); }
    finally { setBusy(null); setUndoing(null); }
  };

  const fromSaved = approved && !file;
  const canRecord = fromSaved ? imports.some((i) => !i.undone) : Boolean(!approved && check && check.run.accepted.length && !unplaced.length);
  const bays = fromSaved ? [...new Set(imports.filter((i) => !i.undone).flatMap((i) => Object.values(i.placements).map((p) => p[0])))] : [...new Set(sensorNames.filter(placed).map((n) => places[n]![0]))];

  const record = async () => {
    setError(null); setShown(null);
    const from = stayTime(stay.from, timeZone), to = stayTime(stay.to, timeZone), moisture = stay.moisture.trim() === "" ? null : Number(stay.moisture);
    if (!from || !to || to <= from) { setError("The stay must end after it starts."); return; }
    if (moisture !== null && !(moisture > 0 && moisture < 100)) { setError("Enter the coffee's moisture as a percentage, such as 11.4, or leave it empty."); return; }
    setBusy("Making the record");
    try {
      const readings = (fromSaved ? await bayHistory(profile, stay.bay, from, to) : inPlace().filter((r) => r.bayCode === stay.bay && r.at >= from && r.at < to));
      const audit = auditBayClimateAndStratification({
        bayCode: stay.bay, lotCode: stay.lot.trim(), packaging: stay.packaging === "jute" ? "jute" : "hermetic",
        measuredMoisturePct: moisture, measuredErhPct: null, fromIso: from, toIso: to, readings,
      });
      setShown({ audit, readings, note: fromSaved ? null : FILE_NOTE, timeZone, basis: [check, places], stay: { lot: stay.lot.trim().toUpperCase(), bay: stay.bay, fromIso: from, toIso: to } });
      setKept(null);
    } catch (e) { setError(words(e, "The record could not be made.")); }
    finally { setBusy(null); }
  };

  const column = (label: string, value: string, set: (v: string) => void, none = "Choose a column") => (
    <label className="block text-sm text-ink">{label}
      <select value={value} onChange={(e) => set(e.target.value)} className={field}><option value="">{none}</option>{file!.columns.map((c) => <option key={c} value={c}>{c}</option>)}</select>
    </label>
  );

  return (
    <section aria-labelledby="sensor-import-title" className="space-y-6 border border-[var(--hairline)] bg-burlap-card p-5 text-ink md:p-7">
      <div>
        <h3 id="sensor-import-title" className="font-display text-2xl leading-tight">Use your own sensor file</h3>
        <p className="mt-2 max-w-[68ch] text-base">Export the readings from your sensor&apos;s app as CSV and choose the file here. Any brand works, as long as the file has a time, a temperature and a humidity.</p>
        {warehouses !== null && !approved && (
          <p className="mt-2 max-w-[68ch] text-sm text-slate">You can check a file and make a record without an account. The file stays on this device. To save readings, <Link to="/account" className="underline">sign in</Link> with an approved warehouse account.</p>
        )}
      </div>

      {(warehouses?.length ?? 0) > 1 && (
        <label className="block max-w-md text-sm">Warehouse
          <select value={profile} onChange={(e) => { setImports([]); setShown(null); setProfile(e.target.value); }} className={field}>{warehouses!.map((w) => <option key={w.id} value={w.id}>{w.facility_name}</option>)}</select>
        </label>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <label className={`inline-flex items-center focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--ink)] ${file ? quiet : primary}`}>
          {file ? "Choose another file" : "Choose a file"}
          <input type="file" accept=".csv,.txt,.tsv,text/csv,text/plain" className="sr-only" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {file && <span className="text-sm text-slate [overflow-wrap:anywhere]">{file.name}, {count(file.rows.length, "row")}</span>}
        <span role="status" className="text-sm text-slate">{busy ? `${busy}…` : ""}</span>
      </div>

      {error && <p role="alert" className="max-w-[68ch] text-base text-oxblood">{error}</p>}
      {done && <p role="status" className="max-w-[68ch] text-base text-[#27693B]">{done}</p>}

      {file && map && (
        <fieldset className="border-t border-[var(--hairline)] pt-5">
          <legend className="sr-only">What each column holds</legend>
          <h4 className="font-display text-xl">Check the columns</h4>
          <p className="mt-1 text-sm text-slate">{missing.length ? `Still needed: ${missing.join(", ")}.` : "We filled these in from the file. Change any that look wrong."}</p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {column("Sensor", map.sensor, (v) => setMap({ ...map, sensor: v }), "The whole file is one sensor")}
            {!map.sensor && (
              <label className="block text-sm text-ink">Name of that sensor
                <input value={map.fixedName} maxLength={80} placeholder="Bay 4 top" onChange={(e) => setMap({ ...map, fixedName: e.target.value })} className={field} />
                {map.fixedName.trim() !== "" && !sensorNameAllowed(map.fixedName.trim()) && <span className="mt-1 block text-oxblood">Use letters, numbers, spaces or dashes, with no phone number or email.</span>}
              </label>
            )}
            {column("Time", map.at, settle)}
            {times?.slashed && (
              <label className="block text-sm text-ink">In this file, 3/4/2027 means
                <select value={map.order} onChange={(e) => setMap({ ...map, order: e.target.value as Mapping["order"] })} className={field}><option value="">Choose one</option><option value="mdy">March 4, 2027</option><option value="dmy">April 3, 2027</option></select>
              </label>
            )}
            {column("Temperature", map.temp, (v) => setMap({ ...map, temp: v }))}
            <label className="block text-sm text-ink">Temperature is in
              <select value={map.unit} onChange={(e) => setMap({ ...map, unit: e.target.value as Mapping["unit"] })} className={field}><option value="">Choose one</option><option value="F">Fahrenheit (°F)</option><option value="C">Celsius (°C)</option></select>
            </label>
            {column("Humidity", map.humidity, (v) => setMap({ ...map, humidity: v }))}
            {columnOffset && times?.needsZone && <p className="self-end pb-3 text-sm text-slate">The time column says its zone is UTC{columnOffset === "+00:00" ? "" : columnOffset}, so we used that.</p>}
          </div>
        </fieldset>
      )}

      {(file || canRecord) && (
        <label className="block max-w-md text-sm text-ink">Warehouse time zone
          <select value={timeZone} onChange={(e) => { setTimeZone(e.target.value); setShown(null); }} className={field}>{zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, " ")}</option>)}</select>
        </label>
      )}

      {check && (
        <div className="border-t border-[var(--hairline)] pt-5">
          <h4 aria-live="polite" className="font-display text-xl">{count(check.run.accepted.length, "reading")} ready{check.run.refused.length > 0 ? `, ${check.run.refused.length.toLocaleString("en-US")} left out` : ""}</h4>
          {check.run.repeats > 0 && <p className="mt-1 text-sm text-slate">{count(check.run.repeats, "repeated row")} counted once.</p>}
          {check.why.length > 0 && (
            <ul className="mt-3 max-w-[72ch] space-y-3 text-base">
              {check.why.map(([code, w]) => <li key={code}><strong className="font-semibold">{w.first === 0 ? w.reason : `${count(w.n, "row")}, first at row ${w.first.toLocaleString("en-US")} of the readings. ${w.reason}`}</strong> {w.remedy}</li>)}
            </ul>
          )}
          {check.sensors.length > 0 && (
            <>
              <p className="mt-4 text-base">Say where each sensor is. Check that the temperatures look right for your building.</p>
              <ul className="mt-2 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
                {check.sensors.map(([name, s]) => (
                  <li key={name} className="grid gap-x-5 gap-y-2 py-4 md:grid-cols-[1fr_10rem_11rem] md:items-end">
                    <div className="min-w-0 text-sm">
                      <p className="text-base font-semibold [overflow-wrap:anywhere]">{name}</p>
                      <p className="text-slate">{count(s.n, "reading")}, {day(s.from)} to {day(s.to)}</p>
                      <p className="text-slate">{s.cold.toFixed(1)} to {s.hot.toFixed(1)} °C ({(s.cold * 1.8 + 32).toFixed(0)} to {(s.hot * 1.8 + 32).toFixed(0)} °F), {s.dry.toFixed(0)} to {s.damp.toFixed(0)}% humidity</p>
                    </div>
                    <label className="block text-sm">Bay<input aria-label={`Bay for ${name}`} value={at(name)[0]} maxLength={40} placeholder="BAY-04" onChange={(e) => place(name, e.target.value, at(name)[1] as RackLevel | "")} className={`${field} font-mono`} /></label>
                    <label className="block text-sm">Height<select aria-label={`Height for ${name}`} value={at(name)[1]} onChange={(e) => place(name, at(name)[0], e.target.value as RackLevel | "")} className={field}><option value="">Choose one</option>{LEVELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
                  </li>
                ))}
              </ul>
            </>
          )}
          {approved && check.sensors.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button type="button" disabled={unplaced.length > 0 || busy !== null} onClick={() => void save()} className={primary}>Save {count(check.run.accepted.length, "reading")}</button>
              {unplaced.length > 0 && <span className="text-sm text-slate">{count(unplaced.length, "sensor")} still {unplaced.length === 1 ? "needs" : "need"} a bay and height.</span>}
            </div>
          )}
        </div>
      )}

      {canRecord && (
        <form className="border-t border-[var(--hairline)] pt-5" onSubmit={(e) => { e.preventDefault(); void record(); }}>
          <h4 className="font-display text-xl">Make a storage record for a lot</h4>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block text-sm">Lot code<input required value={stay.lot} maxLength={80} onChange={(e) => setStay({ ...stay, lot: e.target.value })} className={`${field} font-mono`} /></label>
            <label className="block text-sm">Bay<select required value={bays.includes(stay.bay) ? stay.bay : ""} onChange={(e) => setStay({ ...stay, bay: e.target.value })} className={field}><option value="">Choose one</option>{bays.map((b) => <option key={b}>{b}</option>)}</select></label>
            <label className="block text-sm">Packaging<select required value={stay.packaging} onChange={(e) => setStay({ ...stay, packaging: e.target.value })} className={field}><option value="">Choose one</option><option value="hermetic">Airtight liner</option><option value="jute">Jute bag, no liner</option></select></label>
            <label className="block text-sm">Arrived in the bay<input required type="datetime-local" value={stay.from} onChange={(e) => setStay({ ...stay, from: e.target.value })} className={field} /></label>
            <label className="block text-sm">Left the bay<input required type="datetime-local" value={stay.to} onChange={(e) => setStay({ ...stay, to: e.target.value })} className={field} /></label>
            <label className="block text-sm">Coffee moisture, % (if measured)<input inputMode="decimal" value={stay.moisture} onChange={(e) => setStay({ ...stay, moisture: e.target.value })} className={field} /></label>
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="submit" disabled={busy !== null || !bays.includes(stay.bay)} className={fromSaved || !approved ? primary : quiet}>Make the record</button>
            {!fromSaved && check && <button type="button" className={quiet} onClick={() => { const s = check.sensors.map(([, x]) => x); fillStay(s.map((x) => x.from).sort()[0]!, s.map((x) => x.to).sort().at(-1)!, stay.bay || bays[0]!); }}>Use the file&apos;s dates</button>}
          </div>
        </form>
      )}

      {/* A record made before the columns or places changed no longer matches the file, so it goes away. */}
      {shown && shown.basis[0] === check && shown.basis[1] === places && <StorageRecordCard audit={shown.audit} readings={shown.readings} note={shown.note} timeZone={shown.timeZone} floorMode={floorMode} />}

      {/* Only a record made from saved readings can be kept: a file on this device proves nothing later. */}
      {approved && shown && shown.note === null && shown.basis[0] === check && shown.basis[1] === places && (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={primary} disabled={busy !== null || kept !== null} onClick={() => void keep()}>{kept ? "Record kept" : "Keep this record for 5 years"}</button>
          <p role="status" className="text-sm text-slate">
            {kept ? `Kept with fingerprint ${kept.slice(0, 12)}.` : "Readings are kept for at least 2 years, and hourly lows and highs for 5. Keeping the record starts both clocks when the lot leaves. Anything on hold for a dispute stays until the hold ends."}
          </p>
        </div>
      )}

      {approved && imports.length > 0 && (
        <div className="border-t border-[var(--hairline)] pt-5">
          <h4 className="font-display text-xl">Saved imports</h4>
          <ul className="mt-2 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)] text-sm">
            {imports.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className={i.undone ? "text-slate line-through" : ""}>{day(i.created_at)}: {count(i.rows_saved, "reading")} from {day(i.first_reading_at)} to {day(i.last_reading_at)}</span>
                {i.undone ? <span className="text-slate">Undone</span> : undoing === i.id ? (
                  <span className="flex flex-wrap items-center gap-2">Take these readings out of every record?
                    <button type="button" disabled={busy !== null} className={quiet} onClick={() => void undo(i.id)}>Yes, undo</button>
                    <button type="button" className={quiet} onClick={() => setUndoing(null)}>Keep</button>
                  </span>
                ) : <button type="button" className={quiet} onClick={() => setUndoing(i.id)}>Undo</button>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
