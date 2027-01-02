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

export const CONNECTOR_ENGINE_VERSION = "connector-engine-2027.1" as const;
/** Most rows one call will read. A longer history is sent in parts. */
export const CONNECTOR_MAX_ROWS = 50_000;

export type ConnectorTarget = "bay_reading" | "stock_line";
export type FieldUnit = "C" | "F" | "pct" | "kg" | "lb" | "g";
export interface FieldRule {
  /** Places to look, in order. Dots step into objects. The first one that holds a value wins. */
  from: string[];
  unit?: FieldUnit;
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
  /** Used only for times written without a zone, such as "-06:00". */
  utcOffset?: string;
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
  return undefined;
}
function num(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string" || !/^\s*-?\d+(\.\d+)?\s*$/.test(v)) return null;
  return Number(v);
}
const round2 = (n: number) => Math.round(n * 100) / 100;

function isoTime(v: unknown, offset?: string): { iso: string } | { code: string } {
  if (typeof v !== "string") return { code: "TIME_UNREADABLE" };
  const m = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)(?::(\d\d)(?:\.(\d+))?)?\s*(Z|[+-]\d\d:?\d\d)?$/.exec(v.trim());
  if (!m) return { code: "TIME_UNREADABLE" };
  const zone = m[8] ?? offset;
  if (!zone) return { code: "TIME_ZONE_MISSING" };
  const z = zone === "Z" || zone.includes(":") ? zone : `${zone.slice(0, 3)}:${zone.slice(3)}`;
  const mo = Number(m[2]);
  const real = new Date(Date.UTC(Number(m[1]), mo - 1, Number(m[3])));
  const t = Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? "00"}.${(m[7] ?? "0").slice(0, 3).padEnd(3, "0")}${z}`);
  // February 30 would otherwise roll over to March without a word.
  if (real.getUTCMonth() !== mo - 1 || !Number.isFinite(t)) return { code: "TIME_UNREADABLE" };
  return { iso: new Date(t).toISOString() };
}

const WHY: Record<string, { reason: string; remedy: string }> = {
  SENSOR_MISSING: { reason: "The row doesn't say which sensor it came from.", remedy: "Choose the column or field that holds the sensor's name or number." },
  SENSOR_NOT_PLACED: { reason: "Nobody has said where this sensor is mounted.", remedy: "Set the sensor's bay and rack level once, then run the import again." },
  TIME_UNREADABLE: { reason: "The time can't be read.", remedy: "Export the file with times like 2027-01-31 14:05." },
  TIME_ZONE_MISSING: { reason: "The time has no time zone, so it could be hours off.", remedy: "Choose the warehouse's time zone for this file." },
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
    const place = own(ctx.placements, sensorId) as SensorPlacement | undefined;
    if (!place) return refuse(n, "SENSOR_NOT_PLACED");
    const when = isoTime(pick(row, recipe.fields.at), ctx.utcOffset);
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

/** Reads CSV with quotes, commas, semicolons or tabs, and blank lines. Every cell stays text. */
export function readCsv(text: string): Record<string, string>[] {
  const body = text.replace(/^\uFEFF/, "");
  const first = body.split(/\r?\n/, 1)[0] ?? "";
  const sep = [",", ";", "\t"].sort((a, b) => first.split(b).length - first.split(a).length)[0]!;
  const lines: string[][] = [];
  let cell = "", line: string[] = [], quoted = false;
  for (let i = 0; i < body.length; i++) {
    const c = body[i]!;
    if (quoted) {
      if (c === '"' && body[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { line.push(cell); cell = ""; }
    else if (c === "\n") { line.push(cell.replace(/\r$/, "")); lines.push(line); cell = ""; line = []; }
    else cell += c;
  }
  if (cell || line.length) { line.push(cell.replace(/\r$/, "")); lines.push(line); }
  const [head, ...rest] = lines.filter((l) => l.some((x) => x.trim()));
  return rest.map((l) => Object.fromEntries((head ?? []).map((h, i) => [h.trim(), l[i] ?? ""])));
}

/**
 * Suggests a recipe for a file AUCTUM has never seen, from its column names alone. A person confirms it.
 * A temperature with no unit in its name is left out: °F read as °C would fail or pass a lot wrongly.
 */
export function suggestReadingRecipe(columns: string[]): { recipe: ConnectorRecipe & { target: "bay_reading" }; unsure: string[] } {
  const find = (...res: RegExp[]) => { for (const r of res) { const c = columns.find((x) => r.test(x)); if (c) return c; } return undefined; };
  const temp = find(/^(?!.*dew).*temp/i);
  const unit = temp && /(°\s*f|\(f\)|fahrenheit|_f$)/i.test(temp) ? "F" as const : temp && /(°\s*c|\(c\)|celsius|_c$)/i.test(temp) ? "C" as const : undefined;
  const map: Record<string, string | undefined> = {
    sensorId: find(/sensor.*(id|name|serial)/i, /^device/i, /^sensor/i, /serial/i),
    at: find(/time|date|observed|recorded/i),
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
