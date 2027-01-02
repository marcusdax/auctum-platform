/**
 * Turns a bay climate card into words a warehouse, importer or roaster can read at a glance.
 * Every sentence comes from a field on the card. It adds no claim the numbers don't support.
 */
import type { BayClimateProofCard, RackSensorReading } from "./warehouseClimate.ts";
import type { DeskBlock } from "./warehouseDesk.ts";

export interface ClimateCardText {
  tone: "good" | "look" | "stop" | "unknown";
  headline: string;
  summary: string;
  facts: { label: string; value: string }[];
  next: string;
  limits: string;
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** 900 minutes becomes "15 hours"; 2,940 minutes becomes "2 days 1 hour". */
export function plainDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return plural(m, "minute");
  if (m < 2880) {
    const h = Math.floor(m / 60), rest = m % 60;
    return rest ? `${plural(h, "hour")} ${plural(rest, "minute")}` : plural(h, "hour");
  }
  const h = Math.round(m / 60), d = Math.floor(h / 24), rest = h % 24;
  return rest ? `${plural(d, "day")} ${plural(rest, "hour")}` : plural(d, "day");
}

export function describeClimateCard(c: BayClimateProofCard): ClimateCardText {
  const { limits: l } = c;
  const range = `${l.minC} to ${l.maxC} °C and ${l.minRh} to ${l.maxRh}% humidity`;
  const stay = plainDuration(c.coveredMinutes + c.gapMinutes), seen = plainDuration(c.coveredMinutes);
  const sensors = c.sensorCount === 1 ? "The sensor" : "The sensors";
  const enough = c.coveragePct >= l.minCoveragePct;
  const none = c.coveredMinutes === 0;

  const headline = {
    COMPLIANT: "The storage air stayed in range",
    EXCURSION_REVIEW: "This lot needs a closer look",
    QUARANTINE_REJECT: "Hold this lot until it is checked",
    NOT_ENOUGH_DATA: "We can't confirm how this coffee was stored",
  }[c.verdict];

  const coverage = none
    ? `No sensor recorded any of the ${stay} that ${c.lotCode} spent in ${c.bayCode}.`
    : enough
      ? `${sensors} recorded ${c.gapMinutes === 0 ? `all ${stay}` : `${seen} of the ${stay}`} that ${c.lotCode} spent in ${c.bayCode}.`
      : `${sensors} recorded only ${seen} of the ${stay} that ${c.lotCode} spent in ${c.bayCode}. We need at least ${l.minCoveragePct}% of the stay before we say how it was stored.`;
  const air = none ? "" : c.insidePct === 100
    ? ` ${enough ? "The air" : "During the recorded time, the air"} stayed within ${range} throughout.`
    : c.sensorCount > 1
      ? ` At the worst sensor, the air was ${c.insidePct === 0 ? `outside ${range} the whole time` : `within ${range} for ${c.insidePct}% of the time`}${enough ? "" : " it was recording"}.`
      : ` ${enough ? "The air" : "During the recorded time, the air"} was ${c.insidePct === 0 ? `outside ${range} throughout` : `within ${range} for ${c.insidePct}% of the time`}.`;

  const facts = [
    { label: "Time recorded", value: none ? "None" : `${seen} of ${stay} (${c.coveragePct}%)` },
    { label: "Time missing", value: c.gapMinutes === 0 ? "None" : plainDuration(c.gapMinutes) },
    ...(none ? [] : [{ label: "Longest time out of range", value: c.longestOutsideMinutes === 0 ? (enough ? "None" : "None while recording") : plainDuration(c.longestOutsideMinutes) }]),
    {
      label: "Difference across the bay",
      value: c.maxTempDeltaC === null || c.maxRhDeltaPct === null
        ? c.sensorCount === 1 ? "Unknown, because there is only one sensor" : "Unknown"
        : `${c.maxTempDeltaC} °C and ${c.maxRhDeltaPct} points of humidity between ${c.sensorCount} sensors`,
    },
    { label: "Packaging", value: `${c.packaging === "hermetic" ? "Airtight liner" : "Jute bag, no liner"}, as entered by the warehouse` },
  ];

  const next = {
    COMPLIANT: "Nothing to do. Save this record with the lot.",
    EXCURSION_REVIEW: "Read the reasons listed with this record, and check the coffee before you release it.",
    QUARANTINE_REJECT: "Keep the lot off the dock, take a fresh sample, and wait for the quality team to clear it.",
    NOT_ENOUGH_DATA: "If the sensor kept its own log, import the missing hours and run this again. If not, reconnect it and check the coffee's moisture before release.",
  }[c.verdict];

  return {
    tone: ({ COMPLIANT: "good", EXCURSION_REVIEW: "look", QUARANTINE_REJECT: "stop", NOT_ENOUGH_DATA: "unknown" } as const)[c.verdict],
    headline, summary: coverage + air, facts, next,
    limits: "This record is about the air in the bay. It doesn't check the liner, measure the coffee or predict a cup score.",
  };
}

export interface TimelineSegment { kind: "in" | "out" | "missing"; minutes: number }
export interface SensorTimeline { sensorId: string; rackTier: RackSensorReading["rackTier"]; segments: TimelineSegment[] }

/** When each sensor was in range, out of range or silent. Uses the same silence rule as the verdict. */
export function storageTimelines(readings: RackSensorReading[], c: BayClimateProofCard): SensorTimeline[] {
  const { limits: l } = c, from = Date.parse(c.stayFrom), to = Date.parse(c.stayTo);
  const sensors = new Map<string, RackSensorReading[]>();
  for (const r of readings) {
    const list = sensors.get(r.sensorId);
    if (list) list.push(r); else sensors.set(r.sensorId, [r]);
  }
  return [...sensors.entries()].map(([sensorId, list]) => {
    const rs = list.map((r) => ({ ...r, t: Date.parse(r.at) })).filter((r) => r.t >= from && r.t < to).sort((a, b) => a.t - b.t);
    const segments: TimelineSegment[] = [];
    const add = (kind: TimelineSegment["kind"], ms: number) => {
      if (ms <= 0) return;
      const last = segments[segments.length - 1];
      if (last?.kind === kind) last.minutes += ms / 60000; else segments.push({ kind, minutes: ms / 60000 });
    };
    let at = from;
    rs.forEach((r, i) => {
      add("missing", r.t - at);
      const next = rs[i + 1]?.t ?? to;
      const good = r.tempC >= l.minC && r.tempC <= l.maxC && r.rhPct >= l.minRh && r.rhPct <= l.maxRh;
      const end = Math.min(next, r.t + l.maxGapMinutes * 60000);
      add(!Number.isFinite(r.tempC) || !Number.isFinite(r.rhPct) ? "missing" : good ? "in" : "out", end - r.t);
      at = end;
    });
    add("missing", to - at);
    return { sensorId, rackTier: list[0].rackTier, segments };
  });
}

/** Reasons the summary doesn't already give. */
export const extraReasons = (blocks: DeskBlock[]) => blocks.filter((b) => b.code !== "SENSOR_COVERAGE_INCOMPLETE" && b.code !== "CLIMATE_ENVELOPE_EXCURSION");
