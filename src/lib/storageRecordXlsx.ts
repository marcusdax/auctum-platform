import { describeClimateCard, extraReasons, type BayClimateAuditResult, type RackSensorReading } from "../../packages/domain/src/index.ts";
import { buildXlsx, type Cell } from "./xlsx.ts";

const PLACE = { floor: "Floor level", mid: "Middle rack", top_skylight: "Top rack, under skylight" } as const;

/** The storage record as a workbook: the answer, every reading behind it, and the limits used. */
export function storageRecordWorkbook(audit: BayClimateAuditResult, readings: RackSensorReading[], sample: boolean, when = new Date()): Uint8Array {
  const c = audit.proofCard, t = describeClimateCard(c), l = c.limits;
  const rows = [...readings].sort((a, b) => a.at.localeCompare(b.at) || a.sensorId.localeCompare(b.sensorId));
  const inside = (r: RackSensorReading) => r.tempC >= l.minC && r.tempC <= l.maxC && r.rhPct >= l.minRh && r.rhPct <= l.maxRh;
  const answer: Cell[][] = [
    ["Storage record", ""],
    ...(sample ? [["Sample data", "Every figure in this file is invented. It doesn't describe a real warehouse."]] : []),
    ["Result", t.headline], ["What we know", t.summary], ["What to do", t.next], ["What this covers", t.limits],
    ["Lot", c.lotCode], ["Bay", c.bayCode], ["Stored from (UTC)", new Date(c.stayFrom)], ["Stored to (UTC)", new Date(c.stayTo)],
    ...t.facts.map((f) => [f.label, f.value]),
    ...extraReasons(audit.blocks).map((b) => ["Reason to act", `${b.reason} ${b.remedy}`]),
    ["Rule version", c.formulaVersion],
  ];
  return buildXlsx([
    { name: "Storage record", widths: [28, 82], headerRows: 1, rows: answer },
    { name: "Readings", widths: [20, 20, 26, 16, 14, 12], headerRows: 1, rows: [
      ["Time (UTC)", "Sensor", "Position", "Temperature °C", "Humidity %", "In range"],
      ...rows.map((r, i): Cell[] => [new Date(r.at), r.sensorId, PLACE[r.rackTier], r.tempC, r.rhPct,
        { formula: `IF(AND(D${i + 2}>=Limits!$B$2,D${i + 2}<=Limits!$B$3,E${i + 2}>=Limits!$B$4,E${i + 2}<=Limits!$B$5),"Yes","No")`, value: inside(r) ? "Yes" : "No" }]),
    ] },
    { name: "Limits", widths: [46, 14], headerRows: 1, rows: [
      ["Limit", "Value"], ["Lowest temperature, °C", l.minC], ["Highest temperature, °C", l.maxC], ["Lowest humidity, %", l.minRh], ["Highest humidity, %", l.maxRh],
      ["Share of the stay that must be recorded, %", l.minCoveragePct], ["Share of recorded time that must be in range, %", l.minInsidePct],
      ["Longest time out of range allowed, minutes", l.maxStretchMinutes], ["Silence longer than this counts as missing, minutes", l.maxGapMinutes],
    ] },
  ], when);
}
