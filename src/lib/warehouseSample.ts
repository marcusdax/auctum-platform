/** Invented releases shown on the public Warehouse Desk. They must pass the same rules as real ones. */
import type { ReleaseEvent } from "../../packages/domain/src/index.ts";

export const SAMPLE_NOW_ISO = "2027-01-05T18:00:00.000Z";
export const SAMPLE_SLI_EVENTS: ReleaseEvent[] = [
  {
    releaseId: "DO-4101",
    times: { requested: "2027-01-04T08:00:00.000Z", signed: "2027-01-04T10:00:00.000Z", picked: "2027-01-04T20:00:00.000Z", staged: "2027-01-05T02:00:00.000Z", loaded: "2027-01-05T06:00:00.000Z" },
    blocks: [],
  },
  {
    releaseId: "DO-4102",
    times: { requested: "2027-01-04T12:00:00.000Z", signed: "2027-01-04T14:00:00.000Z", picked: "2027-01-05T00:00:00.000Z", staged: "2027-01-05T07:00:00.000Z", loaded: "2027-01-05T11:00:00.000Z" },
    blocks: [],
  },
  {
    releaseId: "DO-4103",
    times: { requested: "2027-01-04T02:00:00.000Z", signed: "2027-01-04T06:00:00.000Z" },
    blocks: [],
  },
  {
    releaseId: "DO-4104",
    times: { requested: "2027-01-03T10:00:00.000Z" },
    blocks: [
      {
        code: "MISSING_QC_ATTESTATION",
        owner: "quality",
        reason: "Awaiting cupping and water-activity attestation before release.",
        remedy: "Complete lab attestation in Tab 03.",
      },
    ],
  },
  {
    releaseId: "DO-4105",
    times: { requested: "2027-01-04T16:00:00.000Z" },
    blocks: [
      {
        code: "UNSIGNED_RELEASE",
        owner: "importer",
        reason: "Importer release authorization has not been signed.",
        remedy: "Request digital signature in the Release Portal.",
      },
    ],
  },
];
