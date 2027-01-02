import assert from "node:assert/strict";
import { test } from "node:test";
import { auditBayClimateAndStratification, describeClimateCard, LORAWAN_THINGS_STACK, readCsv, runConnector, SENSORPUSH_CLOUD, suggestReadingRecipe, type ConnectorRecipe } from "../packages/domain/src/index.ts";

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
