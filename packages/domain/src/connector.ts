/**
 * One connector engine, many recipes.
 *
 * A recipe is data: where the rows are, which field holds what, and which unit it is in.
 * Adding a platform means adding a recipe, not writing code. The engine checks every row the
 * same way, whatever it came from. A row that fails is returned with a reason and a next step.
 * It is never dropped silently and never guessed at. This file has no network and no storage.
 */
import { type DeskBlock } from "./warehouseDesk.ts";
import { type RackSensorReading } from "./warehouseClimate.ts";

export const CONNECTOR_ENGINE_VERSION = "connector-engine-2027.2" as const;
/** Most rows one call will read. A longer history is sent in parts. */
export const CONNECTOR_MAX_ROWS = 50_000;

export type ConnectorTarget = "bay_reading" | "stock_line";
export type FieldUnit = "C" | "F" | "pct" | "kg" | "lb" | "g";
export interface FieldRule {
  /** Places to look, in order. Dots step into objects. The first one that holds a value wins. */
  from: string[];
  unit?: FieldUnit;
  /** Used for every row when the file has no such column, as when one file comes from one sensor. */
  fixed?: string;
}
export interface ConnectorRecipe {
  id: string;
  label: string;
  version: string;
  target: ConnectorTarget;
  arrives: "file" | "push" | "pull";
  /** Path to the rows. Empty means the whole message is one row, or already a list. */
  rowsAt?: string;
  /** Set when rows sit under an object keyed by this field, such as a sensor's id. */
  keyedBy?: string;
  fields: Record<string, FieldRule>;
  /** False until the format has been checked against the vendor's own document or a real message. */
  confirmed: boolean;
  source: string;
}
/** Where a sensor is mounted. A person sets this once. Nothing in a sensor's message is trusted to say it. */
export interface SensorPlacement { bayCode: string; rackTier: RackSensorReading["rackTier"] }
export interface StockLine { lotCode: string; bags: number; weightGrams: number }
export interface ConnectorContext {
  placements?: Record<string, SensorPlacement>;
  /** Used only for times written without a zone, such as "-06:00". Ignored when timeZone is set. */
  utcOffset?: string;
  /** A named zone such as "America/Chicago", so a file that crosses a clock change is still right. */
  timeZone?: string;
  /** How to read 3/4/2027. Left out, such a date is refused rather than guessed. */
  dateOrder?: "mdy" | "dmy";
  /** The time now. A reading more than 10 minutes ahead of it is refused. */
  nowIso: string;
}
export interface RefusedRow extends Omit<DeskBlock, "owner"> { row: number }
export interface ConnectorRun<T> {
  recipeId: string;
  recipeVersion: string;
  engineVersion: typeof CONNECTOR_ENGINE_VERSION;
  rowsSeen: number;
  accepted: T[];
  refused: RefusedRow[];
  repeats: number;
}

const own = (o: unknown, k: string): unknown =>
  o !== null && typeof o === "object" && Object.prototype.hasOwnProperty.call(o, k) ? (o as Record<string, unknown>)[k] : undefined;
function at(row: unknown, path: string): unknown {
  // A whole key wins first, so a spreadsheet column named "Temp. (F)" still works.
  const whole = own(row, path);
  return whole !== undefined ? whole : path.split(".").reduce<unknown>((v, k) => own(v, k), row);
}
function pick(row: unknown, rule: FieldRule | undefined): unknown {
  for (const p of rule?.from ?? []) {
    const v = at(row, p);
    if (v !== undefined && v !== null && v !== "") return v;
  }
  return rule?.fixed || undefined;
}
function num(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string" || !/^\s*-?\d+(\.\d+)?\s*$/.test(v)) return null;
  return Number(v);
}
const round2 = (n: number) => Math.round(n * 100) / 100;

const zones = new Map<string, { f: Intl.DateTimeFormat; byHour: Map<number, number> }>();
/** Milliseconds the zone is ahead of UTC at an instant. Throws RangeError for a zone that doesn't exist. */
function zoneOffset(t: number, timeZone: string): number {
  let z = zones.get(timeZone);
  if (!z) {
    z = { f: new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }), byHour: new Map() };
    zones.set(timeZone, z);
  }
  // Clock changes fall on a quarter hour everywhere, so one lookup serves the whole quarter.
  const slot = Math.floor(t / 900_000);
  const known = z.byHour.get(slot);
  if (known !== undefined) return known;
  const p = Object.fromEntries(z.f.formatToParts(slot * 900_000).map((x) => [x.type, Number(x.value)]));
  const off = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!) - slot * 900_000;
  z.byHour.set(slot, off);
  return off;
}
/** A wall clock time in a named zone as UTC. A time the clocks skip has no answer. One they repeat has two. */
export function zonedToUtc(wall: number, timeZone: string): number[] {
  const offs = [...new Set([zoneOffset(wall - 86_400_000, timeZone), zoneOffset(wall + 86_400_000, timeZone)])];
  return offs.map((o) => wall - o).filter((t) => t + zoneOffset(t, timeZone) === wall).sort((a, b) => a - b);
}

const SLASHED = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})[ ,T]+(\d{1,2}):(\d\d)(?::(\d\d)(?:\.\d+)?)?\s*([AaPp])?\.?[Mm]?\.?$/;
const ISO = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[T ]+(\d{1,2}):(\d\d)(?::(\d\d)(?:\.(\d+))?)?\s*(Z|UTC|[+-]\d\d:?\d\d)?$/;

function isoTime(v: unknown, ctx: ConnectorContext): { iso: string } | { code: string } {
  if (typeof v !== "string") return { code: "TIME_UNREADABLE" };
  const text = v.trim();
  let y: number, mo: number, d: number, h: number, mi: number, sec: number, ms = 0, zone: string | undefined;
  const iso = ISO.exec(text), sl = iso ? null : SLASHED.exec(text);
  if (iso) {
    [y, mo, d, h, mi, sec] = [Number(iso[1]), Number(iso[2]), Number(iso[3]), Number(iso[4]), Number(iso[5]), Number(iso[6] ?? 0)];
    ms = Number((iso[7] ?? "0").slice(0, 3).padEnd(3, "0")); zone = iso[8] === "UTC" ? "Z" : iso[8];
  } else if (sl) {
    if (!ctx.dateOrder) return { code: "DATE_ORDER_UNKNOWN" };
    const a = Number(sl[1]), b = Number(sl[2]);
    [mo, d] = ctx.dateOrder === "mdy" ? [a, b] : [b, a];
    y = Number(sl[3]); if (y < 100) y += 2000;
    h = Number(sl[4]); mi = Number(sl[5]); sec = Number(sl[6] ?? 0);
    if (sl[7]) {
      if (h < 1 || h > 12) return { code: "TIME_UNREADABLE" };
      h = (h % 12) + (/p/i.test(sl[7]) ? 12 : 0);
    }
  } else return { code: "TIME_UNREADABLE" };
  const wall = Date.UTC(y, mo - 1, d, h, mi, sec, ms), back = new Date(wall);
  // February 30 or 25:00 would otherwise roll over without a word.
  if (!Number.isFinite(wall) || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d || h > 23 || mi > 59 || sec > 59) return { code: "TIME_UNREADABLE" };
  if (!zone && ctx.timeZone) {
    const at = zonedToUtc(wall, ctx.timeZone);
    if (at.length !== 1) return { code: at.length ? "TIME_HAPPENS_TWICE" : "TIME_NEVER_HAPPENED" };
    return { iso: new Date(at[0]!).toISOString() };
  }
  const z = zone ?? ctx.utcOffset;
  if (!z) return { code: "TIME_ZONE_MISSING" };
  const m = /^([+-])(\d\d):?(\d\d)$/.exec(z);
  if (z !== "Z" && !m) return { code: "TIME_ZONE_MISSING" };
  const off = m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) * 60_000 : 0;
  return { iso: new Date(wall - off).toISOString() };
}

/** Some loggers put the zone in the column's name, such as "Date Time, GMT-06:00". */
export function offsetInColumnName(name: string): string | undefined {
  const m = /\b(?:GMT|UTC)\s*([+-]\d{1,2})?(?::?(\d\d))?/i.exec(name);
  if (!m) return undefined;
  return m[1] ? `${m[1][0]}${m[1].slice(1).padStart(2, "0")}:${m[2] ?? "00"}` : "+00:00";
}

/** What a column of times tells us: whether a zone or a date order still has to be chosen by a person. */
export function inspectTimes(values: string[]): { needsZone: boolean; slashed: boolean; dateOrder?: "mdy" | "dmy" } {
  let needsZone = false, slashed = false, first = 0, second = 0;
  for (const v of values) {
    const iso = ISO.exec(v.trim()), sl = iso ? null : SLASHED.exec(v.trim());
    if (iso ? !iso[8] : sl) needsZone = true;
    if (sl) { slashed = true; first = Math.max(first, Number(sl[1])); second = Math.max(second, Number(sl[2])); }
  }
  const dateOrder = !slashed || (first > 12) === (second > 12) ? undefined : second > 12 ? "mdy" as const : "dmy" as const;
  return { needsZone, slashed, ...(dateOrder ? { dateOrder } : {}) };
}

const WHY: Record<string, { reason: string; remedy: string }> = {
  SENSOR_MISSING: { reason: "The row doesn't say which sensor it came from.", remedy: "Choose the column or field that holds the sensor's name or number." },
  SENSOR_NAME_NOT_ALLOWED: { reason: "The sensor's name has characters we don't store, or looks like a phone number or email.", remedy: "Rename the sensor with letters, numbers, spaces or dashes, then export again." },
  SENSOR_NOT_PLACED: { reason: "Nobody has said where this sensor is mounted.", remedy: "Set the sensor's bay and rack level once, then run the import again." },
  TIME_UNREADABLE: { reason: "The time can't be read.", remedy: "Check the time column. Times like 2027-01-31 14:05 or 1/31/2027 2:05 PM work." },
  TIME_ZONE_MISSING: { reason: "The time has no time zone, so it could be hours off.", remedy: "Choose the warehouse's time zone for this file." },
  DATE_ORDER_UNKNOWN: { reason: "A date like 3/4/2027 can mean March 4 or April 3.", remedy: "Choose which comes first in this file, the month or the day." },
  TIME_HAPPENS_TWICE: { reason: "The clocks went back, so this hour happened twice and we can't tell which one it is.", remedy: "Nothing to do for one missing hour. To keep it, export the file in UTC." },
  TIME_NEVER_HAPPENED: { reason: "The clocks went forward, so this time never happened.", remedy: "Check the time zone chosen for this file." },
  TIME_IN_FUTURE: { reason: "The reading is dated in the future.", remedy: "Check the sensor's clock and the time zone chosen for this file." },
  TEMP_UNREADABLE: { reason: "The temperature is missing or isn't a number.", remedy: "Choose the temperature column, and check the sensor is working." },
  TEMP_IMPOSSIBLE: { reason: "The temperature is outside what a warehouse sensor can report.", remedy: "Check whether the file is in °F or °C, then check the sensor." },
  HUMIDITY_UNREADABLE: { reason: "The humidity is missing or isn't a number.", remedy: "Choose the humidity column. A temperature-only sensor can't prove storage." },
  HUMIDITY_IMPOSSIBLE: { reason: "Humidity must be between 0 and 100%.", remedy: "Check the humidity column, then check the sensor." },
  CONFLICTING_REPEAT: { reason: "The same sensor sent two different readings for the same moment.", remedy: "The first one was kept. Check whether two sensors share a name." },
  LOT_MISSING: { reason: "The row has no lot number.", remedy: "Choose the column that holds the lot number." },
  BAGS_UNREADABLE: { reason: "The bag count isn't a whole number.", remedy: "Correct the bag count in the source system and export again." },
  WEIGHT_UNREADABLE: { reason: "The weight is missing, negative or isn't a number.", remedy: "Choose the weight column and its unit." },
  TOO_MANY_ROWS: { reason: `One import can hold ${CONNECTOR_MAX_ROWS.toLocaleString("en-US")} rows.`, remedy: "Split the file by month and import each part." },
  NO_ROWS: { reason: "No rows were found where this recipe looks.", remedy: "Check that the right platform is chosen for this file or message." },
};
/** The same rule the database applies. It keeps names, phone numbers and emails out of sensor names. */
export const sensorNameAllowed = (s: string) => /^[A-Za-z0-9][A-Za-z0-9 /:._#()+-]{0,79}$/.test(s) && !/[0-9]{3}[ .-][0-9]{3}[ .-][0-9]{4}/.test(s);
const GRAMS = { kg: 1000, lb: 453.59237, g: 1 } as const;

function rowsOf(recipe: ConnectorRecipe, payload: unknown): unknown[] {
  const box = recipe.rowsAt ? at(payload, recipe.rowsAt) : payload;
  if (recipe.keyedBy) {
    if (box === null || typeof box !== "object" || Array.isArray(box)) return [];
    return Object.entries(box).flatMap(([key, list]) =>
      Array.isArray(list) ? list.map((r) => ({ ...(r as object), [recipe.keyedBy as string]: key })) : []);
  }
  if (Array.isArray(box)) return box;
  return box !== null && typeof box === "object" ? [box] : [];
}

export function runConnector(recipe: ConnectorRecipe & { target: "bay_reading" }, payload: unknown, ctx: ConnectorContext): ConnectorRun<RackSensorReading>;
export function runConnector(recipe: ConnectorRecipe & { target: "stock_line" }, payload: unknown, ctx: ConnectorContext): ConnectorRun<StockLine>;
export function runConnector(recipe: ConnectorRecipe, payload: unknown, ctx: ConnectorContext): ConnectorRun<RackSensorReading> | ConnectorRun<StockLine> {
  const rows = rowsOf(recipe, payload);
  const readings: RackSensorReading[] = [];
  const stock: StockLine[] = [];
  const refused: RefusedRow[] = [];
  let repeats = 0;
  const refuse = (row: number, code: string) => { refused.push({ row, code, ...WHY[code]! }); };
  const seen = new Map<string, string>();

  const readOne = (row: unknown, n: number) => {
    const text = (f: string) => { const v = pick(row, recipe.fields[f]); return v === undefined || typeof v === "object" ? "" : String(v).trim(); };
    const number = (f: string) => num(pick(row, recipe.fields[f]));

    if (recipe.target === "stock_line") {
      const lotCode = text("lotCode");
      const bags = number("bags");
      const weight = number("weight");
      if (!lotCode) return refuse(n, "LOT_MISSING");
      if (bags === null || !Number.isInteger(bags) || bags < 0) return refuse(n, "BAGS_UNREADABLE");
      const perUnit = GRAMS[recipe.fields.weight?.unit as keyof typeof GRAMS];
      if (weight === null || weight < 0 || !perUnit) return refuse(n, "WEIGHT_UNREADABLE");
      stock.push({ lotCode, bags, weightGrams: Math.round(weight * perUnit) });
      return;
    }

    const sensorId = text("sensorId");
    if (!sensorId) return refuse(n, "SENSOR_MISSING");
    if (!sensorNameAllowed(sensorId)) return refuse(n, "SENSOR_NAME_NOT_ALLOWED");
    const place = own(ctx.placements, sensorId) as SensorPlacement | undefined;
    if (!place) return refuse(n, "SENSOR_NOT_PLACED");
    const when = isoTime(pick(row, recipe.fields.at), ctx);
    if ("code" in when) return refuse(n, when.code);
    if (Date.parse(when.iso) > Date.parse(ctx.nowIso) + 600_000) return refuse(n, "TIME_IN_FUTURE");
    const t = number("temp");
    if (t === null) return refuse(n, "TEMP_UNREADABLE");
    const tempC = round2(recipe.fields.temp?.unit === "F" ? ((t - 32) * 5) / 9 : t);
    if (tempC < -40 || tempC > 60) return refuse(n, "TEMP_IMPOSSIBLE");
    const rh = number("humidity");
    if (rh === null) return refuse(n, "HUMIDITY_UNREADABLE");
    if (rh < 0 || rh > 100) return refuse(n, "HUMIDITY_IMPOSSIBLE");

    const key = JSON.stringify([sensorId, when.iso]);
    const value = `${tempC}|${round2(rh)}`;
    const before = seen.get(key);
    if (before === value) { repeats += 1; return; }
    if (before !== undefined) return refuse(n, "CONFLICTING_REPEAT");
    seen.set(key, value);
    readings.push({ sensorId, bayCode: place.bayCode, rackTier: place.rackTier, at: when.iso, tempC, rhPct: round2(rh) });
  };

  if (rows.length === 0) refuse(0, "NO_ROWS");
  else if (rows.length > CONNECTOR_MAX_ROWS) refuse(0, "TOO_MANY_ROWS");
  else rows.forEach((row, i) => readOne(row, i + 1));

  const base = { recipeId: recipe.id, recipeVersion: recipe.version, engineVersion: CONNECTOR_ENGINE_VERSION, rowsSeen: rows.length, refused, repeats };
  return recipe.target === "stock_line" ? { ...base, accepted: stock } : { ...base, accepted: readings };
}

function csvLines(text: string): string[][] {
  const body = text.replace(/^\uFEFF/, "");
  const top = body.split(/\r?\n/, 30);
  const most = (c: string) => Math.max(...top.map((l) => l.split(c).length));
  const sep = [",", ";", "\t"].sort((a, b) => most(b) - most(a))[0]!;
  const lines: string[][] = [];
  let cell = "", line: string[] = [], quoted = false;
  for (let i = 0; i < body.length; i++) {
    const c = body[i]!;
    if (quoted) {
      if (c === '"' && body[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"' && cell.trim() === "") { quoted = true; cell = ""; }
    else if (c === sep) { line.push(cell); cell = ""; }
    else if (c === "\n") { line.push(cell.replace(/\r$/, "")); lines.push(line); cell = ""; line = []; }
    else cell += c;
  }
  if (cell || line.length) { line.push(cell.replace(/\r$/, "")); lines.push(line); }
  return lines.filter((l) => l.some((x) => x.trim()));
}

/**
 * Reads CSV with quotes, commas, semicolons or tabs. Every cell stays text. Loggers often write a title
 * above the column names, so the first of the top 30 lines that names a time and a temperature is the header.
 */
export function readCsvTable(text: string): { columns: string[]; rows: Record<string, string>[] } {
  const lines = csvLines(text);
  const named = lines.slice(0, 30).findIndex((l) => { const u = suggestReadingRecipe(l.map((x) => x.trim())).unsure; return !u.includes("at") && !u.includes("temp"); });
  const start = Math.max(0, named);
  const used = new Map<string, number>();
  const columns = (lines[start] ?? []).map((h, i) => {
    const name = h.trim() || `Column ${i + 1}`, n = (used.get(name) ?? 0) + 1;
    used.set(name, n);
    return n === 1 ? name : `${name} (${n})`;
  });
  return { columns, rows: lines.slice(start + 1).map((l) => Object.fromEntries(columns.map((c, i) => [c, l[i] ?? ""]))) };
}
export const readCsv = (text: string): Record<string, string>[] => readCsvTable(text).rows;

/**
 * Suggests a recipe for a file AUCTUM has never seen, from its column names alone. A person confirms it.
 * A temperature with no unit in its name is left out: °F read as °C would fail or pass a lot wrongly.
 */
export function suggestReadingRecipe(columns: string[]): { recipe: ConnectorRecipe & { target: "bay_reading" }; unsure: string[] } {
  const find = (...res: RegExp[]) => { for (const r of res) { const c = columns.find((x) => r.test(x)); if (c) return c; } return undefined; };
  const temp = find(/^(?!.*dew).*temp/i);
  const unit = temp && /(°\s*f|\(f\)|fahrenheit|[_ ,]f$)/i.test(temp) ? "F" as const : temp && /(°\s*c|\(c\)|celsius|[_ ,]c$)/i.test(temp) ? "C" as const : undefined;
  const map: Record<string, string | undefined> = {
    sensorId: find(/^sensor([ _-]*(id|name|serial).*)?$/i, /^device([ _-]*(id|name|serial).*)?$/i, /^(logger|serial)[ _-]*(id|name|number|no\.?|#)?$/i),
    at: find(/date.*time|timestamp|observed|recorded/i, /time/i, /date/i),
    temp: unit ? temp : undefined,
    humidity: find(/humid|(^|[^a-z])rh([^a-z]|$)/i),
  };
  const fields: Record<string, FieldRule> = {};
  for (const [k, c] of Object.entries(map)) if (c) fields[k] = k === "temp" && unit ? { from: [c], unit } : { from: [c] };
  return {
    recipe: { id: "suggested-file", label: "Suggested from your file", version: "draft", target: "bay_reading", arrives: "file", fields, confirmed: false, source: "Column names in the uploaded file" },
    unsure: Object.entries(map).filter(([, c]) => !c).map(([k]) => (k === "temp" && temp ? "tempUnit" : k)),
  };
}

type ReadingRecipe = ConnectorRecipe & { target: "bay_reading" };
/** The unit comes from each sensor's own decoder. This recipe is for decoders that report °C. */
export const LORAWAN_THINGS_STACK: ReadingRecipe = {
  id: "lorawan-things-stack", label: "LoRaWAN sensors through The Things Stack", version: "1", target: "bay_reading", arrives: "push",
  fields: {
    sensorId: { from: ["end_device_ids.device_id"] },
    at: { from: ["uplink_message.received_at", "received_at"] },
    temp: { from: ["uplink_message.decoded_payload.air.temperature", "uplink_message.decoded_payload.temperature"], unit: "C" },
    humidity: { from: ["uplink_message.decoded_payload.air.relativeHumidity", "uplink_message.decoded_payload.humidity"], unit: "pct" },
  },
  confirmed: true, source: "https://thethingsindustries.com/docs/integrations/data-formats",
};
/** When a reply says `truncated`, ask again from its `last_time`. At most one request a minute. */
export const SENSORPUSH_CLOUD: ReadingRecipe = {
  id: "sensorpush-cloud", label: "SensorPush through its gateway", version: "1", target: "bay_reading", arrives: "pull",
  rowsAt: "sensors", keyedBy: "sensorId",
  fields: {
    sensorId: { from: ["sensorId"] }, at: { from: ["observed"] },
    temp: { from: ["temperature"], unit: "F" }, humidity: { from: ["humidity"], unit: "pct" },
  },
  confirmed: true, source: "https://api.sensorpush.com/api/v1/support/swagger/swagger-v1.json",
};
export const CONNECTOR_RECIPES = [LORAWAN_THINGS_STACK, SENSORPUSH_CLOUD] as const;
