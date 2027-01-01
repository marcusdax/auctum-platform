import { useMemo, useState } from "react";
import {
  auditBayClimateAndStratification,
  type RackSensorReading,
} from "../../../packages/domain/src/index.ts";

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
    label: "Compliant Bay (2 Sensors · GrainPro)",
    packaging: "hermetic",
    moisturePct: 11.4,
    erhPct: 58.0,
    readings: [
      ...buildSeries("LORA-B04-FLOOR", "floor", 17.5, 57),
      ...buildSeries("LORA-B04-TOP", "top_skylight", 19.2, 59),
    ],
  },
  stratified: {
    label: "Hot Skylight Pocket (Worst-Sensor Wins)",
    packaging: "jute",
    moisturePct: 12.6,
    erhPct: 75.8,
    readings: [
      ...buildSeries("LORA-B04-FLOOR", "floor", 16.0, 56),
      ...buildSeries("LORA-B04-TOP", "top_skylight", 25.5, 69),
    ],
  },
  mold_risk: {
    label: "80% RH Moisture Ingress (Quarantine)",
    packaging: "jute",
    moisturePct: 13.2,
    erhPct: 79.0,
    readings: [
      ...buildSeries("LORA-B04-FLOOR", "floor", 18.2, 82),
      ...buildSeries("LORA-B04-TOP", "top_skylight", 19.0, 65),
    ],
  },
  dark_sensors: {
    label: "Gateway Offline 10 Hours (NOT_ENOUGH_DATA)",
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

  const btnMinH = floorMode ? "min-h-[52px]" : "min-h-[40px]";

  return (
    <div className="space-y-4">
      <div className="border border-[var(--hairline)] bg-burlap-card p-4">
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
          MULTI-SENSOR RACK STRATIFICATION &amp; STORAGE RECORD
        </p>
        <p className="mt-1 text-xs leading-relaxed text-slate">
          Evaluates every LoRaWAN / BLE sensor in the bay under worst-sensor-wins rules so a cool aisle sensor never
          hides a hot skylight rack. Silence is always reported as <strong>NOT_ENOUGH_DATA</strong>. Storage records
          verify bay air and packaging barrier only; they never predict a lot&apos;s cup score.
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          {(Object.keys(SCENARIOS) as ScenarioId[]).map((id) => {
            const active = id === scenarioId;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setScenarioId(id)}
                className={`${btnMinH} cursor-pointer border px-3 font-mono text-[11px] uppercase tracking-[0.1em] ${
                  active
                    ? "border-[var(--ink)] bg-[var(--ink)] text-parchment"
                    : "border-[var(--hairline)] bg-fabric-parchment text-ink hover:border-ink"
                }`}
              >
                {SCENARIOS[id].label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Verdict Summary */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div
          className={`border p-4 ${
            audit.verdict === "COMPLIANT"
              ? "border-[var(--ink)] bg-burlap-card"
              : "border-[var(--oxblood)] bg-fabric-parchment"
          }`}
        >
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">AUDIT VERDICT</p>
          <p className="mt-1 font-display text-2xl text-ink">{audit.verdict}</p>
          <p className="mt-0.5 font-mono text-[10px] text-slate">Storage record: {audit.storageRecord.verdict}</p>
        </div>
        <div className="border border-[var(--hairline)] bg-burlap-card p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">SENSOR COVERAGE</p>
          <p className="mt-1 font-display text-2xl tabular-nums text-ink">{audit.storageRecord.coveragePct}%</p>
          <p className="mt-0.5 font-mono text-[10px] text-slate">
            {audit.sensorCount} sensor(s) · {audit.storageRecord.gapMinutes}m dark gap
          </p>
        </div>
        <div className="border border-[var(--hairline)] bg-burlap-card p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">INSIDE ENVELOPE</p>
          <p className="mt-1 font-display text-2xl tabular-nums text-ink">{audit.storageRecord.insidePct}%</p>
          <p className="mt-0.5 font-mono text-[10px] text-slate">10 to 24 C · 50 to 70% RH</p>
        </div>
        <div className="border border-[var(--hairline)] bg-burlap-card p-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">RACK DELTA (FLOOR vs TOP)</p>
          <p className="mt-1 font-display text-2xl tabular-nums text-ink">
            {audit.maxTempDeltaC} C / {audit.maxRhDeltaPct}%
          </p>
          <p className="mt-0.5 font-mono text-[10px] text-slate">
            {audit.stratificationAlert ? "Stratification alert active" : "Within uniform band"}
          </p>
        </div>
      </div>

      {/* Actionable Blocks */}
      {audit.blocks.length > 0 && (
        <div className="space-y-2">
          {audit.blocks.map((b) => (
            <div key={b.code} className="border border-[var(--oxblood)] bg-fabric-parchment p-4 text-xs">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
                {b.code} · OWNER: {b.owner.toUpperCase()}
              </p>
              <p className="mt-1 text-ink">{b.reason}</p>
              <p className="mt-1 text-slate">
                <strong>Remedy:</strong> {b.remedy}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Zero-PII Bay Climate Proof Card */}
      <div className="border border-[var(--hairline)] bg-burlap-card p-4">
        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
          ZERO-PII BAY CLIMATE PROOF CARD ({audit.proofCard.schema})
        </p>
        <p className="mt-1 text-xs text-ink">{audit.proofCard.statement}</p>
        <pre className="mt-3 overflow-x-auto border border-[var(--hairline)] bg-fabric-parchment p-3 font-mono text-[11px] text-slate">
          {JSON.stringify(audit.proofCard, null, 2)}
        </pre>
      </div>
    </div>
  );
}
