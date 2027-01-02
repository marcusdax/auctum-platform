import { useMemo, useState } from "react";
import {
  auditBayClimateAndStratification,
  type RackSensorReading,
} from "../../../packages/domain/src/index.ts";
import StorageRecordCard from "./StorageRecordCard";
import { SAMPLE_NOTE } from "./storageRecordNotes";

type ScenarioId = "compliant" | "stratified" | "mold_risk" | "dark_sensors";

const FROM = "2027-01-01T00:00:00Z";
const TO = "2027-01-02T00:00:00Z";

function buildSeries(
  sensorId: string,
  rackTier: RackSensorReading["rackTier"],
  tempC: number,
  rhPct: number,
  skipHours: number[] = [],
): RackSensorReading[] {
  return Array.from({ length: 24 }, (_, h) => h)
    .filter((h) => !skipHours.includes(h))
    .map((h) => ({
      at: new Date(Date.parse(FROM) + h * 3600e3).toISOString(),
      tempC,
      rhPct,
      sensorId,
      bayCode: "BAY-04",
      rackTier,
    }));
}

const SCENARIOS: Record<
  ScenarioId,
  {
    label: string;
    packaging: "hermetic" | "jute";
    moisturePct: number;
    erhPct: number;
    readings: RackSensorReading[];
  }
> = {
  compliant: {
    label: "Good storage",
    packaging: "hermetic",
    moisturePct: 11.4,
    erhPct: 58.0,
    readings: [
      ...buildSeries("LORA-B04-FLOOR", "floor", 17.5, 57),
      ...buildSeries("LORA-B04-TOP", "top", 19.2, 59),
    ],
  },
  stratified: {
    label: "Warm top rack",
    packaging: "jute",
    moisturePct: 12.6,
    erhPct: 75.8,
    readings: [
      ...buildSeries("LORA-B04-FLOOR", "floor", 16.0, 56),
      ...buildSeries("LORA-B04-TOP", "top", 25.5, 69),
    ],
  },
  mold_risk: {
    label: "Damp bay",
    packaging: "jute",
    moisturePct: 13.2,
    erhPct: 79.0,
    readings: [
      ...buildSeries("LORA-B04-FLOOR", "floor", 18.2, 82),
      ...buildSeries("LORA-B04-TOP", "top", 19.0, 65),
    ],
  },
  dark_sensors: {
    label: "Sensor went silent",
    packaging: "hermetic",
    moisturePct: 11.3,
    erhPct: 56.0,
    readings: buildSeries("LORA-B04-FLOOR", "floor", 18.0, 58, [8, 9, 10, 11, 12, 13, 14, 15, 16, 17]),
  },
};

export default function StorageRecordPanel({ floorMode }: { floorMode: boolean }) {
  const [scenarioId, setScenarioId] = useState<ScenarioId>("compliant");
  const scenario = SCENARIOS[scenarioId];

  const audit = useMemo(
    () =>
      auditBayClimateAndStratification({
        bayCode: "BAY-04",
        lotCode: "LOT-ETH-5521",
        packaging: scenario.packaging,
        measuredMoisturePct: scenario.moisturePct,
        measuredErhPct: scenario.erhPct,
        fromIso: FROM,
        toIso: TO,
        readings: scenario.readings,
      }),
    [scenario],
  );

  const control = `cursor-pointer border px-4 text-sm ${floorMode ? "min-h-[56px]" : "min-h-[44px]"}`;

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Sample storage records" className="flex flex-wrap gap-2">
        {(Object.keys(SCENARIOS) as ScenarioId[]).map((id) => (
          <button
            key={id} type="button" aria-pressed={id === scenarioId} onClick={() => setScenarioId(id)}
            className={`${control} ${id === scenarioId ? "border-[var(--ink)] bg-[var(--ink)] text-parchment" : "border-[var(--hairline)] bg-fabric-parchment text-ink hover:border-ink"}`}
          >
            {SCENARIOS[id].label}
          </button>
        ))}
      </div>

      <StorageRecordCard audit={audit} readings={scenario.readings} note={SAMPLE_NOTE} floorMode={floorMode} />
    </div>
  );
}
