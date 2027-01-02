import { test } from "node:test";
import assert from "node:assert/strict";
import { auditBayClimateAndStratification, describeClimateCard, plainDuration, storageTimelines, type RackSensorReading } from "../packages/domain/src/index.ts";
import { buildXlsx } from "../src/lib/xlsx.ts";

const FROM = "2027-01-01T00:00:00Z", TO = "2027-01-02T00:00:00Z";
const hours = (id: string, tempC: number, rhPct: number, skip: number[] = [], rackTier: RackSensorReading["rackTier"] = "floor") =>
  Array.from({ length: 24 }, (_, h) => h).filter((h) => !skip.includes(h)).map((h) => ({ at: new Date(Date.parse(FROM) + h * 3600e3).toISOString(), tempC, rhPct, sensorId: id, bayCode: "BAY-04", rackTier }));
const audit = (readings: RackSensorReading[], o = {}) => auditBayClimateAndStratification({ bayCode: "BAY-04", lotCode: "LOT-1", packaging: "hermetic", measuredMoisturePct: 11.3, measuredErhPct: 56, fromIso: FROM, toIso: TO, readings, ...o });

test("a silent sensor is explained in hours and never called good storage", () => {
  const a = audit(hours("A", 18, 58, [8, 9, 10, 11, 12, 13, 14, 15, 16, 17])), t = describeClimateCard(a.proofCard);
  assert.equal(t.headline, "We can't confirm how this coffee was stored");
  assert.match(t.summary, /only 15 hours of the 24 hours/);
  assert.match(t.summary, /at least 95%/);
  assert.match(t.summary, /During the recorded time, the air stayed within/);
  assert.equal(t.facts.find((f) => f.label === "Time missing")!.value, "9 hours");
  assert.match(t.facts.find((f) => f.label === "Difference across the bay")!.value, /Unknown, because there is only one sensor/);
  assert.equal(a.proofCard.maxTempDeltaC, null, "a difference nobody measured is not zero");
  assert.deepEqual(storageTimelines(hours("A", 18, 58, [8, 9, 10, 11, 12, 13, 14, 15, 16, 17]), a.proofCard)[0].segments, [{ kind: "in", minutes: 540 }, { kind: "missing", minutes: 540 }, { kind: "in", minutes: 360 }]);
});

test("every verdict has its own words, no codes reach the reader, and no claim exceeds the data", () => {
  const all = [
    audit([...hours("A", 17, 57), ...hours("B", 19, 59, [], "top_skylight")]),
    audit([...hours("A", 16, 56), ...hours("B", 25.5, 69, [], "top_skylight")]),
    audit([...hours("A", 18, 82)], { measuredMoisturePct: 13.2 }),
    audit([]),
    audit(hours("A", 30, 58, [8, 9, 10, 11, 12, 13, 14]), { measuredErhPct: 76 }),
  ];
  const texts = all.map((a) => describeClimateCard(a.proofCard));
  assert.deepEqual(all.map((a) => a.verdict), ["COMPLIANT", "EXCURSION_REVIEW", "QUARANTINE_REJECT", "NOT_ENOUGH_DATA", "EXCURSION_REVIEW"]);
  for (const [i, t] of texts.entries()) {
    const words = JSON.stringify(t) + all[i].blocks.map((b) => b.reason + b.remedy).join(" ");
    assert.doesNotMatch(words, /[A-Z]{3,}_[A-Z]|undefined|NaN|null|LoRa|ERH|certif|guarantee/);
  }
  assert.match(texts[1].summary, /At the worst sensor, the air was outside/, "one bad sensor is not described as the whole bay");
  assert.match(texts[3].summary, /^No sensor recorded any/);
  assert.match(texts[4].summary, /We need at least 95%/, "low coverage is still said when another rule set the verdict");
});

test("durations read naturally", () => {
  assert.deepEqual([0, 1, 59, 60, 90, 900, 2880, 2940, 43_200].map(plainDuration), ["0 minutes", "1 minute", "59 minutes", "1 hour", "1 hour 30 minutes", "15 hours", "2 days", "2 days 1 hour", "30 days"]);
});

test("the Excel writer keeps text as text and refuses bad sheet names", () => {
  const xml = new TextDecoder().decode(buildXlsx([{ name: "A", widths: [10], rows: [["=HYPERLINK(\"x\")", 4.5, "a<b&c\u0001"]] }]));
  assert.ok(xml.includes('t="inlineStr"><is><t xml:space="preserve">=HYPERLINK(&quot;x&quot;)'));
  assert.ok(!xml.includes("<f>") && xml.includes("<v>4.5</v>") && xml.includes("a&lt;b&amp;c<"));
  assert.throws(() => buildXlsx([{ name: "a/b", widths: [], rows: [] }]));
  assert.throws(() => buildXlsx([{ name: "A", widths: [], rows: [] }, { name: "a", widths: [], rows: [] }]));
});
