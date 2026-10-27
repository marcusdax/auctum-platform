/**
 * Flavor Foundry Phase 9 — the opportunity board. Pure rules (no React, no Supabase) that mirror
 * supabase/migrations/20261217000000_opportunity_board.sql; scripts/opportunities.test.ts checks the constants and copy against it.
 *
 * A roaster posts an open lot opportunity; farmers see only the opportunities their ladder level allows, apply, and the roaster
 * selects ONE applicant. Selecting creates an ordinary lot request, so the existing lifecycle (accept into a slot, ferment, QC,
 * cupping gate, ship, deliver, feedback) takes over. The upfront quote (Farmer OSP, the $900 Design & Protocol Fee at 50%
 * creditable, the Independent Cupper Fee, and the 1.5% Ledger & Escrow Fee on the OSP) and the $3/lb floor are unchanged.
 * There are NO paid boosts and NO ranking: newest first, applicants in the order they applied, and a level is a filter, never a score.
 */
import { canAccept, levelIndex, levelNeededToAccept, type LadderLevel } from "./ladder.ts";
import { MAX_KG, MOQ_KG, type LotTier } from "./lotRequests.ts";

export type MinLevel = "qualified" | "proven" | "partner";
export const MIN_LEVELS: readonly MinLevel[] = ["qualified", "proven", "partner"];
export type OpportunityStatus = "open" | "filled" | "closed" | "expired";
export type ApplicationStatus = "applied" | "selected" | "declined" | "withdrawn";

/** Open opportunities one roaster may have at once (SQL: opportunity_max_open()). */
export const MAX_OPEN = 5;
/** Longest an opportunity stays open, in days (SQL: opportunity_max_days()). */
export const MAX_DAYS = 30;
export const DEFAULT_DAYS = 14;
export const NOTE_MAX = 300;
export const MESSAGE_MAX = 300;

export const MIN_LEVEL_LABEL: Record<MinLevel, string> = { qualified: "QUALIFIED AND UP", proven: "PROVEN AND UP", partner: "PARTNER ONLY" };

/** The lowest minimum a tier allows: the same level it takes to accept a request for it. */
export function floorLevel(tier: LotTier): MinLevel {
  return levelNeededToAccept(tier);
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

export function minLevelAllowed(tier: LotTier, min: MinLevel): boolean {
  return levelIndex(min) >= levelIndex(floorLevel(tier));
}

/** The minimum levels a roaster may choose for this tier. */
export function minLevelChoices(tier: LotTier): MinLevel[] {
  return MIN_LEVELS.filter((m) => minLevelAllowed(tier, m));
}

export interface PostInput {
  protocolVersionId: string | null;
  tier: LotTier;
  kg: number;
  roastTarget: string;
  minLevel: MinLevel;
  days: number;
}

export function postRefusal(i: PostInput): string | null {
  if (!i.protocolVersionId) return "Choose one of your protocol versions.";
  if (!Number.isFinite(i.kg) || i.kg <= 0) return "Enter the kilograms you want.";
  if (i.kg < MOQ_KG[i.tier]) return `The minimum for a ${i.tier} lot is ${MOQ_KG[i.tier]} kg.`;
  if (i.kg > MAX_KG) return "That is more than any one slot.";
  if (i.roastTarget.trim().length < 3) return "Describe the roast target in a few words.";
  if (!minLevelAllowed(i.tier, i.minLevel)) return `A ${i.tier} lot needs at least ${cap(floorLevel(i.tier))} level, the same as accepting a request.`;
  if (!Number.isInteger(i.days) || i.days < 1 || i.days > MAX_DAYS) return `An opportunity stays open for 1 to ${MAX_DAYS} days.`;
  return null;
}

/** Can a farmer at this level apply? The level must reach the opportunity's minimum AND the tier's accept gate. Mirrors opportunity_can_apply(). */
export function farmerCanApply(level: LadderLevel, min: MinLevel, tier: LotTier): boolean {
  return levelIndex(level) >= levelIndex(min) && canAccept(level, tier);
}

/** Farmer-side filter: what the queue shows at this level. */
export function visibleTo(level: LadderLevel, min: MinLevel): boolean {
  return levelIndex(level) >= levelIndex(min);
}

export const APPLICATION_LABEL: Record<ApplicationStatus, string> = {
  applied: "APPLIED · WAITING FOR THE ROASTER",
  selected: "SELECTED · A LOT REQUEST IS WAITING IN LOT REQUESTS",
  declined: "NOT SELECTED",
  withdrawn: "WITHDRAWN",
};

export function daysLeft(closesAt: string, now = Date.now()): number {
  return Math.max(0, Math.ceil((new Date(closesAt).getTime() - now) / 864e5));
}

/** Shown on the board so nobody thinks a post changes the money or the order. */
export const FEE_NOTE =
  "Same upfront quote as any lot: the Farmer OSP (paid first, in full, never gated), the $900 Design & Protocol Fee (50% later creditable), the Independent Cupper Fee and a 1.5% Ledger & Escrow Fee on the OSP, all against the $3/lb floor. Nothing here can be boosted, and nobody ranks higher by paying: the queue is newest first and applicants are listed in the order they applied.";
