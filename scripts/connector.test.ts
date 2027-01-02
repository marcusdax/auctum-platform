import assert from "node:assert/strict";
import { test } from "node:test";
import { auditBayClimateAndStratification, describeClimateCard, inspectTimes, LORAWAN_THINGS_STACK, readCsv, readCsvTable, runConnector, SENSORPUSH_CLOUD, sensorNameAllowed, storageTimelines, suggestReadingRecipe, type ConnectorRecipe } from "../packages/domain/src/index.ts";

const placements = { "th-01": { bayCode: "BAY-04", rackTier: "floor" as const } };
const ctx = { placements, nowIso: "2027-01-02T12:00:00Z" };
const codes = (r: { refused: { code: string }[] }) => r.refused.map((x) => x.code);

test("the same moment from three different platforms becomes the same reading", () => {
  const push = runConnector(LORAWAN_THINGS_STACK, { end_device_ids: { device_id: "th-01" }, received_at: "2027-01-01T06:00:00.123456789Z",
    uplink_message: { received_at: "2027-01-01T06:00:00.000000001Z", decoded_payload: { temperature: 20, humidity: 60 } } }, ctx);
  const pull = runConnector(SENSORPUSH_CLOUD, { sensors: { "th-01": [{ observed: "2027-01-01T06:00:00.000Z", temperature: 68, humidity: 60 }] } }, ctx);
  const rows = readCsv('\uFEFFSensor Name,Timestamp,"Temperature (°F)",Relative Humidity (%)\r\nth-01,2027-01-01 00:00,68,60\r\n');
  const { recipe, unsure } = suggestReadingRecipe(Object.keys(rows[0]!));
  const file = runConnector(recipe, rows, { ...ctx, utcOffset: "-06:00" });
  assert.deepEqual(unsure, []);
  const want = [{ sensorId: "th-01", bayCode: "BAY-04", rackTier: "floor", at: "2027-01-01T06:00:00.000Z", tempC: 20, rhPct: 60 }];
  for (const r of [push, pull, file]) { assert.deepEqual(r.accepted, want); assert.deepEqual(r.refused, []); }
});

test("bad rows are refused with a reason and a next step, never dropped", () => {
  const s = (o: object) => ({ observed: "2027-01-01T06:00:00Z", temperature: 68, humidity: 60, ...o });
  const r = runConnector(SENSORPUSH_CLOUD, { sensors: { "th-01": [
    s({}), s({}), s({ humidity: 61 }), s({ observed: "2027-01-01T07:00:00" }), s({ observed: "2026-02-30T07:00:00Z" }), s({ observed: "2027-01-03T07:00:00Z" }),
    s({ observed: "2027-01-01T08:00:00Z", temperature: null }), s({ observed: "2027-01-01T08:00:00Z", temperature: 400 }),
    s({ observed: "2027-01-01T08:00:00Z", humidity: 130 }), s({ observed: "2027-01-01T08:00:00Z", humidity: "n/a" })], stranger: [s({})] } }, ctx);
  assert.equal(r.accepted.length, 1);
  assert.equal(r.repeats, 1);
  assert.deepEqual(codes(r), ["CONFLICTING_REPEAT", "TIME_ZONE_MISSING", "TIME_UNREADABLE", "TIME_IN_FUTURE", "TEMP_UNREADABLE", "TEMP_IMPOSSIBLE", "HUMIDITY_IMPOSSIBLE", "HUMIDITY_UNREADABLE", "SENSOR_NOT_PLACED"]);
  assert.equal(r.rowsSeen, r.accepted.length + r.refused.length + r.repeats);
  assert.ok(r.refused.every((x) => x.reason && x.remedy));
});

test("a file without a temperature unit asks instead of guessing", () => {
  assert.deepEqual(suggestReadingRecipe(["Sensor", "Date", "Temp", "RH"]).unsure, ["tempUnit"]);
  assert.deepEqual(suggestReadingRecipe(["Dew point temp (C)", "Date"]).unsure, ["sensorId", "temp", "humidity"]);
});

test("a stock file uses the same engine and ends in whole grams", () => {
  const recipe = { id: "wms", label: "Warehouse stock", version: "1", target: "stock_line", arrives: "file", confirmed: false, source: "test",
    fields: { lotCode: { from: ["Lot"] }, bags: { from: ["Bags"] }, weight: { from: ["Net lb"], unit: "lb" } } } satisfies ConnectorRecipe;
  const r = runConnector(recipe, readCsv("Lot;Bags;Net lb\nLOT-1;10;1322.77\n;4;5\nLOT-2;1.5;9\nLOT-3;2;-4\n"), ctx);
  assert.deepEqual(r.accepted, [{ lotCode: "LOT-1", bags: 10, weightGrams: 599998 }]);
  assert.deepEqual(codes(r), ["LOT_MISSING", "BAGS_UNREADABLE", "WEIGHT_UNREADABLE"]);
});

test("wrong platform, empty file and inherited names fail closed", () => {
  assert.deepEqual(codes(runConnector(SENSORPUSH_CLOUD, { nope: 1 }, ctx)), ["NO_ROWS"]);
  assert.deepEqual(codes(runConnector(SENSORPUSH_CLOUD, null, ctx)), ["NO_ROWS"]);
  assert.deepEqual(codes(runConnector(SENSORPUSH_CLOUD, { sensors: { constructor: [{ observed: "2027-01-01T06:00:00Z", temperature: 68, humidity: 60 }] } }, ctx)), ["SENSOR_NOT_PLACED"]);
});

test("imported readings flow straight into the storage record", () => {
  const samples = Array.from({ length: 25 }, (_, h) => ({ observed: new Date(Date.parse("2027-01-01T00:00:00Z") + h * 3600_000).toISOString(), temperature: 68, humidity: 60 }));
  const { accepted } = runConnector(SENSORPUSH_CLOUD, { sensors: { "th-01": samples } }, { ...ctx, nowIso: "2027-01-02T00:00:00Z" });
  const audit = auditBayClimateAndStratification({ bayCode: "BAY-04", lotCode: "LOT-1", packaging: "hermetic", measuredMoisturePct: 11, measuredErhPct: 55, fromIso: "2027-01-01T00:00:00Z", toIso: "2027-01-02T00:00:00Z", readings: accepted });
  assert.equal(audit.verdict, "COMPLIANT");
  assert.ok(describeClimateCard(audit.proofCard).headline);
});

const reading = (at: string, o = {}) => runConnector({ ...SENSORPUSH_CLOUD, rowsAt: undefined, keyedBy: undefined }, [{ sensorId: "th-01", observed: at, temperature: 68, humidity: 60 }], { placements, nowIso: "2028-01-01T00:00:00Z", ...o });

test("times follow the warehouse's own clock through both clock changes", () => {
  const tz = { timeZone: "America/Chicago" };
  assert.equal(reading("2027-01-15 08:00", tz).accepted[0]!.at, "2027-01-15T14:00:00.000Z");
  assert.equal(reading("2027-07-15 08:00", tz).accepted[0]!.at, "2027-07-15T13:00:00.000Z");
  assert.deepEqual(codes(reading("2027-03-14 02:30", tz)), ["TIME_NEVER_HAPPENED"]);
  assert.deepEqual(codes(reading("2027-11-07 01:30", tz)), ["TIME_HAPPENS_TWICE"]);
  assert.equal(reading("2027-11-07 00:59", tz).accepted[0]!.at, "2027-11-07T05:59:00.000Z");
  assert.equal(reading("2027-11-07 02:00", tz).accepted[0]!.at, "2027-11-07T08:00:00.000Z");
  assert.equal(reading("2027-07-15T08:00:00Z", tz).accepted[0]!.at, "2027-07-15T08:00:00.000Z", "a zone in the file wins");
});

test("slashed dates are read only once the order is known", () => {
  const z = { utcOffset: "-06:00" };
  assert.deepEqual(codes(reading("3/4/2027 2:05 PM", z)), ["DATE_ORDER_UNKNOWN"]);
  assert.equal(reading("3/4/2027 2:05 PM", { ...z, dateOrder: "mdy" }).accepted[0]!.at, "2027-03-04T20:05:00.000Z");
  assert.equal(reading("3/4/2027 14:05", { ...z, dateOrder: "dmy" }).accepted[0]!.at, "2027-04-03T20:05:00.000Z");
  assert.equal(reading("01/31/27 12:05:00 AM", { ...z, dateOrder: "mdy" }).accepted[0]!.at, "2027-01-31T06:05:00.000Z");
  for (const bad of ["13/13/2027 1:00 PM", "1/31/2027 13:05 PM", "2/30/2027 1:00 PM", "1/31/2027", "yesterday"]) assert.deepEqual(codes(reading(bad, { ...z, dateOrder: "mdy" })), ["TIME_UNREADABLE"], bad);
  assert.deepEqual(inspectTimes(["3/4/2027 1:00 PM", "3/24/2027 1:00 PM"]), { needsZone: true, slashed: true, dateOrder: "mdy" });
  assert.deepEqual(inspectTimes(["3/4/2027 1:00 PM"]), { needsZone: true, slashed: true });
  assert.deepEqual(inspectTimes(["2027-01-01T00:00:00Z"]), { needsZone: false, slashed: false });
});

test("a logger file with a title, no sensor column and repeated names still works", () => {
  const { columns, rows } = readCsvTable('"Plot Title: Bay 4, top"\r\n"#","Date Time, GMT-06:00","Temp, °F","RH, %","RH, %"\r\n1,01/01/27 12:00:00 AM,68,60,61\r\n');
  assert.deepEqual(columns, ["#", "Date Time, GMT-06:00", "Temp, °F", "RH, %", "RH, % (2)"]);
  const { recipe, unsure } = suggestReadingRecipe(columns);
  assert.deepEqual(unsure, ["sensorId"]);
  recipe.fields.sensorId = { from: [], fixed: "th-01" };
  const r = runConnector(recipe, rows, { ...ctx, utcOffset: "-06:00", dateOrder: "mdy" });
  assert.deepEqual(r.accepted, [{ sensorId: "th-01", bayCode: "BAY-04", rackTier: "floor", at: "2027-01-01T06:00:00.000Z", tempC: 20, rhPct: 60 }]);
});

test("names, emails and phone numbers can't be stored as a sensor name", () => {
  for (const s of ["ana@farm.com", "510-555-0199", "Bob's office", "<b>x</b>", "x".repeat(81)]) assert.equal(sensorNameAllowed(s), false, s);
  for (const s of ["TH-01", "Bay 4 top (north)", "70B3D57ED005"]) assert.equal(sensorNameAllowed(s), true, s);
});

test("a full year of readings is judged in seconds, not minutes", () => {
  const rows = Array.from({ length: 50_000 }, (_, i) => ({ sensorId: "th-01", observed: new Date(Date.parse("2026-01-01T00:00:00Z") + i * 600_000).toISOString().slice(0, 19).replace("T", " "), temperature: 68, humidity: 60 }));
  const t = performance.now();
  const r = runConnector({ ...SENSORPUSH_CLOUD, rowsAt: undefined, keyedBy: undefined }, rows, { placements, nowIso: "2027-06-01T00:00:00Z", timeZone: "America/Chicago" });
  const a = auditBayClimateAndStratification({ bayCode: "BAY-04", lotCode: "L", packaging: "jute", measuredMoisturePct: null, measuredErhPct: null, fromIso: r.accepted[0]!.at, toIso: r.accepted.at(-1)!.at, readings: r.accepted });
  storageTimelines(r.accepted, a.proofCard);
  assert.ok(r.accepted.length > 49_900 && a.verdict === "COMPLIANT");
  assert.ok(performance.now() - t < 8000, `${performance.now() - t} ms`);
});
