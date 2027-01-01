/**
 * Warehouse Sample Custody & Retained-Sample Weight Reconciliation Engine.
 *
 * Tracks arrival, pre-shipment, and re-verification sample draws against stored
 * lots so bag weights reconcile to the gram and every cup score traces back to a
 * witnessed sample draw with a sealed reseal photo hash.
 *
 * House rules: integer grams, zero PII (roles instead of personal names),
 * actionable { code, reason, remedy }, stored formulaVersion.
 */
import type { DeskBlock } from "./warehouseDesk.ts";

export const SAMPLE_CUSTODY_FORMULA_VERSION = "warehouse-sample-custody-2027.1" as const;

export type SamplePurpose = "arrival_qc" | "pre_shipment" | "roaster_evaluation" | "claim_reverify" | "retained_archive";

export interface SampleDrawRecord {
  sampleId: string;
  lotCode: string;
  purpose: SamplePurpose;
  gramsDrawn: number;
  bagsSampled: number;
  drawnByRole: string;
  recipientRole: string;
  drawnAtIso: string;
  resealPhotoSha256: string | null;
  sealIntact: boolean;
  cupScoreRef: string | null;
}

export interface SampleCustodySummary {
  lotCode: string;
  initialLotNetGrams: number;
  totalGramsDrawn: number;
  reconciledNetGrams: number;
  drawCount: number;
  linkedCupScoreRefs: string[];
  custodyStatus: "INTACT" | "HOLD_AUDIT";
  blocks: DeskBlock[];
  formulaVersion: typeof SAMPLE_CUSTODY_FORMULA_VERSION;
}

const SHA256_RE = /^[a-f0-9]{64}$/i;

export function reconcileSampleCustody(
  lotCode: string,
  initialLotNetGrams: number,
  draws: SampleDrawRecord[],
): SampleCustodySummary {
  if (!Number.isSafeInteger(initialLotNetGrams) || initialLotNetGrams <= 0) {
    throw new Error(`initialLotNetGrams must be a positive integer; received ${initialLotNetGrams}`);
  }
  const seen = new Set<string>();
  const blocks: DeskBlock[] = [];
  let totalGramsDrawn = 0;
  const linkedCupScoreRefs: string[] = [];

  for (const d of draws) {
    if (d.lotCode !== lotCode) {
      blocks.push({
        code: "SAMPLE_LOT_MISMATCH",
        owner: "warehouse",
        reason: `Sample ${d.sampleId} belongs to ${d.lotCode}, not ${lotCode}.`,
        remedy: "Move the sample record to its matching lot before releasing or cupping.",
      });
      continue;
    }
    if (seen.has(d.sampleId)) {
      blocks.push({
        code: "DUPLICATE_SAMPLE_ID",
        owner: "warehouse",
        reason: `Sample ID ${d.sampleId} appears more than once.`,
        remedy: "Remove the duplicate entry or issue a new sample ID.",
      });
      continue;
    }
    seen.add(d.sampleId);
    if (!Number.isSafeInteger(d.gramsDrawn) || d.gramsDrawn <= 0) {
      throw new Error(`Sample ${d.sampleId} gramsDrawn must be a positive integer.`);
    }
    if (!Number.isSafeInteger(d.bagsSampled) || d.bagsSampled <= 0) {
      throw new Error(`Sample ${d.sampleId} bagsSampled must be a positive integer.`);
    }
    totalGramsDrawn += d.gramsDrawn;

    if (!d.sealIntact) {
      blocks.push({
        code: "RETAINED_SAMPLE_SEAL_BROKEN",
        owner: "quality",
        reason: `Sample ${d.sampleId} (${d.purpose}) has a broken or damaged custody seal.`,
        remedy: "Freeze claim or quality clearance, open an incident log, and pull a dual-verified replacement sample.",
      });
    }
    if (!d.resealPhotoSha256 || !SHA256_RE.test(d.resealPhotoSha256)) {
      blocks.push({
        code: "RESEAL_PHOTO_MISSING",
        owner: "warehouse",
        reason: `Sample ${d.sampleId} has no SHA-256 photo digest proving the GrainPro/jute bag was resealed.`,
        remedy: "Photograph the resealed trier puncture/liner and attach its digest.",
      });
    }
    if (d.cupScoreRef) linkedCupScoreRefs.push(d.cupScoreRef);
  }

  const reconciledNetGrams = initialLotNetGrams - totalGramsDrawn;
  if (reconciledNetGrams < 0) {
    blocks.push({
      code: "SAMPLE_WEIGHT_EXCEEDS_LOT",
      owner: "warehouse",
      reason: `Logged sample draws (${totalGramsDrawn} g) exceed initial lot weight (${initialLotNetGrams} g).`,
      remedy: "Audit sample draw weights and recount bags on the floor.",
    });
  }

  return {
    lotCode,
    initialLotNetGrams,
    totalGramsDrawn,
    reconciledNetGrams: Math.max(0, reconciledNetGrams),
    drawCount: seen.size,
    linkedCupScoreRefs,
    custodyStatus: blocks.length === 0 ? "INTACT" : "HOLD_AUDIT",
    blocks,
    formulaVersion: SAMPLE_CUSTODY_FORMULA_VERSION,
  };
}
