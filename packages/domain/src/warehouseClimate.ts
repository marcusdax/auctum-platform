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
import { summarizeStorageRecord, type DeskBlock, type StorageReading, type StorageRecord } from "./warehouseDesk.ts";

export const WAREHOUSE_CLIMATE_FORMULA_VERSION = "warehouse-climate-2027.1" as const;

export type ClimateAuditVerdict = "COMPLIANT" | "EXCURSION_REVIEW" | "QUARANTINE_REJECT" | "NOT_ENOUGH_DATA";

export interface RackSensorReading extends StorageReading {
  sensorId: string;
  bayCode: string;
  rackTier: "floor" | "mid" | "top_skylight";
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
  schema: "auctum.warehouse.climate_card.v1";
  bayCode: string;
  lotCode: string;
  packaging: "hermetic" | "jute";
  verdict: ClimateAuditVerdict;
  sensorCount: number;
  maxTempDeltaC: number;
  maxRhDeltaPct: number;
  coveragePct: number;
  insidePct: number;
  longestOutsideMinutes: number;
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

  if (input.measuredMoisturePct !== null && input.measuredMoisturePct >= 13.0) {
    blocks.push({
      code: "MOISTURE_ESCALATION_CEILING",
      owner: "quality",
      reason: `Measured moisture ${input.measuredMoisturePct.toFixed(1)}% reached the 13.0% escalation ceiling.`,
      remedy: "Quarantine lot from AVAILABLE, pull a retained lab sample, and hold all releases until cleared.",
    });
  }

  if (input.measuredErhPct !== null && input.measuredErhPct >= 75.0) {
    blocks.push({
      code: "ERH_QUALITY_CEILING_TRIGGER",
      owner: "quality",
      reason: `Measured equilibrium relative humidity (${input.measuredErhPct.toFixed(1)}%) crossed the 75% quality-ceiling trigger.`,
      remedy: "Initiate Tier-1 quality review and verify whether the lot is in hermetic barrier liners or open jute.",
    });
  }

  if (peakRh >= 80.0) {
    blocks.push({
      code: "MOLD_RISK_RH_80",
      owner: "warehouse",
      reason: `Rack sensor peaked at ${peakRh.toFixed(1)}% RH, crossing the 80% exponential mold-risk threshold.`,
      remedy: "Inspect bay for water ingress or condensation immediately, inspect jute bags for damp pockets, and relocate pallets.",
    });
  }

  if (stratificationAlert) {
    blocks.push({
      code: "RACK_STRATIFICATION_POCKET",
      owner: "warehouse",
      reason: `Rack sensors across bay ${input.bayCode} diverged by ${maxTempDeltaC} C and ${maxRhDeltaPct}% RH (moisture migration risk).`,
      remedy: "Move high-value or jute-only lots off top skylight and bare concrete floor positions and run bay dehumidification.",
    });
  }

  if (storageRecord.verdict === "NOT_ENOUGH_DATA") {
    blocks.push({
      code: "SENSOR_COVERAGE_INCOMPLETE",
      owner: "warehouse",
      reason: storageRecord.statement,
      remedy: "Restore LoRaWAN/BLE gateway logging to reach >=95% stay coverage before issuing a storage proof.",
    });
  } else if (storageRecord.verdict === "OUT_OF_RANGE") {
    blocks.push({
      code: "CLIMATE_ENVELOPE_EXCURSION",
      owner: "warehouse",
      reason: storageRecord.statement,
      remedy: "Log corrective ventilation/HVAC action and notify affected importers before releasing aged lots.",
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
    schema: "auctum.warehouse.climate_card.v1",
    bayCode: input.bayCode,
    lotCode: input.lotCode,
    packaging: input.packaging,
    verdict,
    sensorCount,
    maxTempDeltaC,
    maxRhDeltaPct,
    coveragePct: storageRecord.coveragePct,
    insidePct: storageRecord.insidePct,
    longestOutsideMinutes: storageRecord.longestOutsideMinutes,
    statement: `${storageRecord.statement} Storage records verify bay air and packaging barrier only; they do not predict cup score.`,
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
