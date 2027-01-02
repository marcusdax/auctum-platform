/**
 * Warehouse Bay Climate, Rack Stratification & ERH Escalation Engine.
 *
 * Pure TypeScript adaptation of MASTERNEX.os climate excursion rules calibrated
 * for green coffee (SCA 10-24 C / 50-70% RH operating envelope, <20 C / <60% RH
 * quality-retention target, 75% ERH quality-ceiling trigger, >=80% RH exponential
 * mold risk, and worst-sensor-wins rack stratification detection).
 *
 * House rules: deterministic math, actionable { code, reason, remedy }, zero PII,
 * stored formulaVersion, never predicts an individual lot's cup score.
 */
import { isMoistureHeld, MOISTURE_HOLD_ABOVE_PCT, MOISTURE_QUARANTINE_FROM_PCT } from "./moistureLimit.ts";
import { STORAGE_LIMITS, summarizeStorageRecord, type DeskBlock, type StorageReading, type StorageRecord } from "./warehouseDesk.ts";

export const WAREHOUSE_CLIMATE_FORMULA_VERSION = "warehouse-climate-2027.2" as const;

export type ClimateAuditVerdict = "COMPLIANT" | "EXCURSION_REVIEW" | "QUARANTINE_REJECT" | "NOT_ENOUGH_DATA";

export interface RackSensorReading extends StorageReading {
  sensorId: string;
  bayCode: string;
  rackTier: "floor" | "low" | "mid" | "top";
}

export interface BayClimateAuditInput {
  bayCode: string;
  lotCode: string;
  packaging: "hermetic" | "jute";
  measuredMoisturePct: number | null;
  measuredErhPct: number | null;
  fromIso: string;
  toIso: string;
  readings: RackSensorReading[];
}

export interface BayClimateProofCard {
  /** v2 adds the stay dates, the recorded and missing minutes and the limits used. */
  schema: "auctum.warehouse.climate_card.v2";
  bayCode: string;
  lotCode: string;
  packaging: "hermetic" | "jute";
  verdict: ClimateAuditVerdict;
  stayFrom: string;
  stayTo: string;
  sensorCount: number;
  /** Null with fewer than two sensors: a difference that was never measured is not zero. */
  maxTempDeltaC: number | null;
  maxRhDeltaPct: number | null;
  coveredMinutes: number;
  gapMinutes: number;
  coveragePct: number;
  insidePct: number;
  longestOutsideMinutes: number;
  limits: typeof STORAGE_LIMITS;
  statement: string;
  formulaVersion: typeof WAREHOUSE_CLIMATE_FORMULA_VERSION;
}

export interface BayClimateAuditResult {
  verdict: ClimateAuditVerdict;
  storageRecord: StorageRecord;
  sensorCount: number;
  maxTempDeltaC: number;
  maxRhDeltaPct: number;
  stratificationAlert: boolean;
  blocks: DeskBlock[];
  proofCard: BayClimateProofCard;
  formulaVersion: typeof WAREHOUSE_CLIMATE_FORMULA_VERSION;
}

export function auditBayClimateAndStratification(input: BayClimateAuditInput): BayClimateAuditResult {
  const storageRecord = summarizeStorageRecord(input.readings, input.fromIso, input.toIso);
  const bySensor = new Map<string, RackSensorReading[]>();
  for (const r of input.readings) {
    if (!Number.isFinite(r.tempC) || !Number.isFinite(r.rhPct)) continue;
    const list = bySensor.get(r.sensorId) ?? [];
    list.push(r);
    bySensor.set(r.sensorId, list);
  }

  let minTemp = Infinity;
  let maxTemp = -Infinity;
  let minRh = Infinity;
  let maxRh = -Infinity;
  let peakRh = -Infinity;

  for (const list of bySensor.values()) {
    const avgT = list.reduce((s, x) => s + x.tempC, 0) / list.length;
    const avgRh = list.reduce((s, x) => s + x.rhPct, 0) / list.length;
    if (avgT < minTemp) minTemp = avgT;
    if (avgT > maxTemp) maxTemp = avgT;
    if (avgRh < minRh) minRh = avgRh;
    if (avgRh > maxRh) maxRh = avgRh;
    for (const x of list) {
      if (x.rhPct > peakRh) peakRh = x.rhPct;
    }
  }

  const sensorCount = bySensor.size;
  const maxTempDeltaC = sensorCount >= 2 ? Number((maxTemp - minTemp).toFixed(1)) : 0;
  const maxRhDeltaPct = sensorCount >= 2 ? Number((maxRh - minRh).toFixed(1)) : 0;
  const stratificationAlert = maxTempDeltaC >= 4.0 || maxRhDeltaPct >= 10.0;

  const blocks: DeskBlock[] = [];

  if (input.measuredMoisturePct !== null && input.measuredMoisturePct >= MOISTURE_QUARANTINE_FROM_PCT) {
    blocks.push({
      code: "MOISTURE_ESCALATION_CEILING",
      owner: "quality",
      reason: `Measured moisture ${input.measuredMoisturePct.toFixed(1)}% is at or above the 13.0% limit.`,
      remedy: "Hold every release, test a fresh sample, and wait for the quality team to clear the lot.",
    });
  } else if (input.measuredMoisturePct !== null && isMoistureHeld(input.measuredMoisturePct)) {
    blocks.push({
      code: "MOISTURE_ABOVE_HOLD_POINT",
      owner: "quality",
      reason: `Measured moisture ${input.measuredMoisturePct.toFixed(1)}% is above the ${MOISTURE_HOLD_ABOVE_PCT}% hold point.`,
      remedy: "Hold the lot, test a fresh sample, and release it once the moisture is back in range.",
    });
  }

  if (input.measuredErhPct !== null && input.measuredErhPct >= 75.0) {
    blocks.push({
      code: "ERH_QUALITY_CEILING_TRIGGER",
      owner: "quality",
      reason: `The coffee's own humidity reading is ${input.measuredErhPct.toFixed(1)}%, at or above the 75% limit for a quality check.`,
      remedy: "Ask the quality team to check the lot, and confirm whether it is in airtight liners or open jute.",
    });
  }

  if (peakRh >= 80.0) {
    blocks.push({
      code: "MOLD_RISK_RH_80",
      owner: "warehouse",
      reason: `A rack sensor reached ${peakRh.toFixed(1)}% humidity. Mold risk rises quickly from 80%.`,
      remedy: "Look for leaks or condensation now, feel the bags for damp spots, and move the pallets.",
    });
  }

  if (stratificationAlert) {
    blocks.push({
      code: "RACK_STRATIFICATION_POCKET",
      owner: "warehouse",
      reason: `Sensors in ${input.bayCode} differ by ${maxTempDeltaC} °C and ${maxRhDeltaPct} points of humidity, so moisture can move between racks.`,
      remedy: "Move jute-bagged and high-value lots away from the skylight and the bare floor, and run the dehumidifier.",
    });
  }

  if (storageRecord.verdict === "NOT_ENOUGH_DATA") {
    blocks.push({
      code: "SENSOR_COVERAGE_INCOMPLETE",
      owner: "warehouse",
      reason: storageRecord.statement,
      remedy: "Reconnect the sensor, or import its own log, until at least 95% of the stay is recorded.",
    });
  } else if (storageRecord.verdict === "OUT_OF_RANGE") {
    blocks.push({
      code: "CLIMATE_ENVELOPE_EXCURSION",
      owner: "warehouse",
      reason: storageRecord.statement,
      remedy: "Write down what was done to fix the air, and tell the lot's owner before release.",
    });
  }

  let verdict: ClimateAuditVerdict = "COMPLIANT";
  if (
    blocks.some((b) =>
      ["MOISTURE_ESCALATION_CEILING", "MOLD_RISK_RH_80"].includes(b.code),
    )
  ) {
    verdict = "QUARANTINE_REJECT";
  } else if (storageRecord.verdict === "NOT_ENOUGH_DATA" && blocks.every((b) => b.code === "SENSOR_COVERAGE_INCOMPLETE")) {
    verdict = "NOT_ENOUGH_DATA";
  } else if (blocks.length > 0) {
    verdict = "EXCURSION_REVIEW";
  }

  const proofCard: BayClimateProofCard = {
    schema: "auctum.warehouse.climate_card.v2",
    bayCode: input.bayCode,
    lotCode: input.lotCode,
    packaging: input.packaging,
    verdict,
    stayFrom: input.fromIso,
    stayTo: input.toIso,
    sensorCount,
    maxTempDeltaC: sensorCount >= 2 ? maxTempDeltaC : null,
    maxRhDeltaPct: sensorCount >= 2 ? maxRhDeltaPct : null,
    coveredMinutes: storageRecord.coveredMinutes,
    gapMinutes: storageRecord.gapMinutes,
    coveragePct: storageRecord.coveragePct,
    insidePct: storageRecord.insidePct,
    longestOutsideMinutes: storageRecord.longestOutsideMinutes,
    limits: STORAGE_LIMITS,
    statement: `${storageRecord.statement} Storage records describe the bay air only; they do not predict cup score.`,
    formulaVersion: WAREHOUSE_CLIMATE_FORMULA_VERSION,
  };

  return {
    verdict,
    storageRecord,
    sensorCount,
    maxTempDeltaC,
    maxRhDeltaPct,
    stratificationAlert,
    blocks,
    proofCard,
    formulaVersion: WAREHOUSE_CLIMATE_FORMULA_VERSION,
  };
}
