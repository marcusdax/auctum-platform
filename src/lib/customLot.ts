/**
 * Custom-lot pipeline (state model). A custom experimental lot — a community composition or a
 * co-op pool — moves one stage at a time; the server (advance_custom_lot) enforces the same rules,
 * this module mirrors them so the UI can explain a refusal before the round trip.
 */
import type { FieldRecipe } from "./menuCards.ts";

export const CUSTOM_LOT_STAGES = ["committed", "harvest", "fermentation", "drying_milling", "shipped", "received", "roast_linked"] as const;
export type CustomLotStage = (typeof CUSTOM_LOT_STAGES)[number];

export const STAGE_LABEL: Record<CustomLotStage, string> = {
  committed: "ORDERED / COMMITTED",
  harvest: "HARVEST",
  fermentation: "FERMENTATION",
  drying_milling: "DRYING / MILLING",
  shipped: "SHIPPED",
  received: "RECEIVED BY ROASTER",
  roast_linked: "ROAST VERSION LINKED",
};

/** Who may set a stage: the farmer through shipped; a committed buyer for receipt and the roast link. */
export const STAGE_ACTOR: Record<CustomLotStage, "farmer" | "buyer"> = {
  committed: "farmer",
  harvest: "farmer",
  fermentation: "farmer",
  drying_milling: "farmer",
  shipped: "farmer",
  received: "buyer",
  roast_linked: "buyer",
};

/** Lab stages a Fermentation Lab entry or QC check can belong to. */
export type LabStage = "harvest" | "fermentation" | "drying_milling";

export interface CustomLot {
  id: string;
  farmer_account_id: string;
  listing_id: string | null;
  source: "composition" | "coop_pool";
  composition_ref: string | null;
  title: string;
  recipe_number: number | null;
  harvest_date: string | null;
  ready_date: string | null;
  kg_available: number | null;
  stage: CustomLotStage;
  roast_version_id: string | null;
  created_at: string;
  example?: boolean;
}

export interface QcCheck {
  id: string;
  custom_lot_id: string | null;
  stage: LabStage;
  check_label: string;
  target: string;
  measured: string;
  passed: boolean;
  signer: string;
  photo_path: string;
  created_at: string;
}

export const stageIndex = (s: string) => CUSTOM_LOT_STAGES.indexOf(s as CustomLotStage);
export const nextStage = (s: CustomLotStage): CustomLotStage | null => CUSTOM_LOT_STAGES[stageIndex(s) + 1] ?? null;

export interface AdvanceInput {
  from: CustomLotStage;
  to: CustomLotStage;
  role: "farmer" | "buyer" | "other";
  checks: Pick<QcCheck, "stage" | "passed">[];
  roastVersionId?: string | null;
}

/** null when the move is allowed, else the reason (same wording as the server). */
export function advanceRefusal({ from, to, role, checks, roastVersionId }: AdvanceInput): string | null {
  if (stageIndex(to) !== stageIndex(from) + 1) return `STAGES MOVE ONE AT A TIME: ${STAGE_LABEL[from]} → ${STAGE_LABEL[to]}`;
  if (STAGE_ACTOR[to] === "buyer" && role !== "buyer") return `ONLY A COMMITTED BUYER CAN MARK ${STAGE_LABEL[to]}`;
  if (STAGE_ACTOR[to] === "farmer" && role !== "farmer") return `ONLY THE FARMER MOVES THE LOT TO ${STAGE_LABEL[to]}`;
  if (to === "drying_milling") {
    if (!checks.some((c) => c.stage === "fermentation")) return "RECORD THE FERMENTATION QC CHECKS BEFORE DRYING";
    if (checks.some((c) => !c.passed)) return "A QC CHECK FAILED — RE-CHECK AND SIGN A PASSING RECORD BEFORE MOVING ON";
  }
  if (to === "roast_linked" && !roastVersionId) return "LINK AN EXISTING ROAST VERSION";
  return null;
}

/** Ledger verification state for a lot's QC record. */
export function qcStatus(checks: Pick<QcCheck, "passed">[]): "none" | "pass" | "fail" {
  if (checks.length === 0) return "none";
  return checks.every((c) => c.passed) ? "pass" : "fail";
}

/** QC check is complete only with a measured value, a signer and a photo. */
export function qcMissing(c: { measured: string; signer: string; photo: string | null }): string[] {
  const out: string[] = [];
  if (!c.measured.trim()) out.push("MEASURED");
  if (c.signer.trim().length < 2) out.push("SIGNER");
  if (!c.photo) out.push("PHOTO");
  return out;
}

export interface Countdown {
  past: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  label: string;
}

/** Live countdown to the end of a calendar date (UTC). */
export function countdown(date: string, now: number = Date.now()): Countdown {
  const end = new Date(`${date}T00:00:00Z`).getTime();
  let ms = end - now;
  const past = ms <= 0;
  ms = Math.abs(ms);
  const days = Math.floor(ms / 86_400_000);
  const hours = Math.floor((ms % 86_400_000) / 3_600_000);
  const minutes = Math.floor((ms % 3_600_000) / 60_000);
  const seconds = Math.floor((ms % 60_000) / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const body = `${days}D ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  return { past, days, hours, minutes, seconds, label: past ? `${body} AGO` : `T-${body}` };
}

/** kg committed against a group-sell listing, and what is left of the kg available. */
export function commitTotals(listingId: string | null, kgAvailable: number | null, commits: { listing_id: string; quantity_kg: number | string }[]) {
  const committed = listingId ? commits.filter((c) => c.listing_id === listingId).reduce((a, c) => a + Number(c.quantity_kg), 0) : 0;
  const left = kgAvailable != null ? Math.max(kgAvailable - committed, 0) : null;
  const pct = kgAvailable ? Math.min((committed / kgAvailable) * 100, 100) : 0;
  return { committed, left, pct };
}

/** Which lab stage a Field Manual step belongs to, read from the step's own words (no invented timings). */
export function stageOfStep(step: string): LabStage {
  const s = step.toLowerCase();
  if (/\b(dry|drying|raised bed|patio|mill|hull|moisture|rest)\b/.test(s)) return "drying_milling";
  if (/\b(pick|picked|harvest|sort|floaters?|flotation|depulp)/.test(s) && !/\b(ferment|tank|inocul|yeast|seal)\b/.test(s)) return "harvest";
  return "fermentation";
}

/** Target rows from a Field Manual recipe, as "label: value" strings for the QC "target" column. */
export function recipeTargets(r: FieldRecipe): { check: string; target: string }[] {
  if (!r.targets) return [];
  const head = r.targets.header;
  return r.targets.rows.map((row) => ({
    check: row[0] ?? "",
    target: row.length <= 2 ? (row[1] ?? "") : row.slice(1).map((v, i) => `${head[i + 1] ?? ""}: ${v}`).join(" · "),
  }));
}

/** Clearly-marked example lots for an empty pipeline (never written to the database). */
export const EXAMPLE_CUSTOM_LOTS: CustomLot[] = [
  {
    id: "example-cl-1",
    farmer_account_id: "example",
    listing_id: null,
    source: "coop_pool",
    composition_ref: null,
    title: "EXAMPLE — co-op pool, Field Manual process 1",
    recipe_number: 1,
    harvest_date: null,
    ready_date: null,
    kg_available: null,
    stage: "fermentation",
    roast_version_id: null,
    created_at: "2026-10-24T00:00:00Z",
    example: true,
  },
];
