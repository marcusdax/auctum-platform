import { block, type Block } from "./blocks.ts";

/**
 * Plot dispute: a farmer's answer to a satellite flag.
 * Forest maps often read shade-grown coffee as forest, so a flag alone never decides
 * a plot and neither does this function. It decides only whether a case is ready for
 * a human reviewer and what is missing.
 */
export interface PlotDisputeInput {
  plotCode: string;
  flaggedBy: { datasetId: string; datasetVersion: string }[];
  farmerConsentSha256: string | null;
  boundarySha256: string | null;
  groundPhotos: { sha256: string; takenOn: string; insideBoundary: boolean }[];
  /** Evidence the coffee was there on or before the EUDR cut-off date. */
  historicEvidence: { sha256: string; datedOn: string; kind: string }[];
  independentWitnessPartyId: string | null;
}
export const EUDR_CUTOFF = "2020-12-31";

export function evaluatePlotDispute(i: PlotDisputeInput): { status: "NOT_FLAGGED" | "NEEDS_EVIDENCE" | "READY_FOR_HUMAN_REVIEW"; missing: Block[]; formulaVersion: "plot-dispute-v1.0" } {
  const formulaVersion = "plot-dispute-v1.0" as const;
  if (i.flaggedBy.length === 0) return { status: "NOT_FLAGGED", missing: [], formulaVersion };
  const missing: Block[] = [];
  if (!i.farmerConsentSha256) missing.push(block("CONSENT_MISSING", "The farmer has not agreed to share this plot's evidence.", "Record consent in the farmer's language first."));
  if (!i.boundarySha256) missing.push(block("BOUNDARY_MISSING", "There is no walked boundary for the plot.", "Walk the plot edge with the field app."));
  if (i.groundPhotos.filter((p) => p.insideBoundary).length < 3) missing.push(block("PHOTOS_MISSING", "Fewer than three photos were taken inside the boundary.", "Take photos at three separate points inside the plot."));
  if (!i.historicEvidence.some((h) => h.datedOn <= EUDR_CUTOFF)) missing.push(block("HISTORY_MISSING", `Nothing shows coffee on this plot on or before ${EUDR_CUTOFF}.`, "Add a land record, cooperative register, older photo or dated satellite image."));
  if (!i.independentWitnessPartyId) missing.push(block("WITNESS_MISSING", "No independent party has visited or vouched for the plot.", "Ask the cooperative, commune office or an auditor to attest."));
  return { status: missing.length ? "NEEDS_EVIDENCE" : "READY_FOR_HUMAN_REVIEW", missing, formulaVersion };
}
