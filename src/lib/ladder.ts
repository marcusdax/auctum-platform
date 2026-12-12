/**
 * Flavor Foundry Phase 8 — the credential ladder. Pure rules (no React, no Supabase) that mirror
 * supabase/migrations/20261216000000_credential_ladder.sql; scripts/ladder.test.ts checks the constants against that file.
 *
 *   Listed     a farmer account (nothing to prove yet)
 *   Qualified  a current Fermentation Operator credential (Track G)      -> may accept a roaster's lot request
 *   Proven     Qualified + 3 clean lots                                  -> may accept a De Novo lot request
 *   Partner    Proven + one clean lot that cupped 86+ with an independent cupper
 *
 * A clean lot reached delivered or feedback with no failed cupping round, no dispute and no refund.
 * The level is a badge and a gate on two actions. It never changes a price, a fee or the order of anything.
 */
export const LADDER_LEVELS = ["listed", "qualified", "proven", "partner"] as const;
export type LadderLevel = (typeof LADDER_LEVELS)[number];

/** Clean lots needed for Proven (SQL: ladder_proven_lots()). */
export const PROVEN_LOTS = 3;
/** Independent cupping score that makes a clean lot a Partner lot (SQL: ladder_partner_score()). */
export const PARTNER_SCORE = 86;
/** Partner lots needed for Partner (SQL: ladder_partner_lots()). */
export const PARTNER_LOTS = 1;

export const LEVEL_LABEL: Record<LadderLevel, string> = {
  listed: "LISTED",
  qualified: "QUALIFIED",
  proven: "PROVEN",
  partner: "PARTNER",
};

export const LEVEL_MEANS: Record<LadderLevel, string> = {
  listed: "A farmer account. Finish Track G (Fermentation Processing) to become Qualified.",
  qualified: "Holds a current Fermentation Operator credential. May accept a roaster's lot request.",
  proven: `${PROVEN_LOTS} clean lots on record. May accept a De Novo lot request.`,
  partner: `Proven, plus a clean lot that an independent cupper scored ${PARTNER_SCORE} or higher.`,
};

export interface LadderRecord {
  lotsRun: number;
  cleanLots: number;
  partnerLots: number;
  failedLots: number;
  disputedLots: number;
  bestScore: number | null;
  provenNeed: number;
  partnerScore: number;
  partnerNeed: number;
}
export interface LadderCredentials {
  fermentOperator: string;
  buyerLiterate: string;
}
export interface MyLadder {
  persona: string | null;
  level: LadderLevel | null;
  next: string | null;
  record: LadderRecord;
  credentials: LadderCredentials;
}
/** profile_ladder(): public, so only a level and a clean-lot count for a farmer, the Buyer Literate mark for a roaster. */
export type ProfileLadder =
  | { persona: "farmer"; level: LadderLevel; cleanLots: number }
  | { persona: "roaster"; buyerLiterate: boolean };
export interface AcceptCheck {
  allowed: boolean;
  level: LadderLevel;
  need?: "qualified" | "proven";
  reason?: string;
}
export interface QcState {
  checks: number;
  failing: number;
}

export function levelIndex(l: LadderLevel): number {
  return LADDER_LEVELS.indexOf(l);
}

/** The level a farmer holds, from the facts. Mirrors ladder_level(). */
export function levelFor(f: { fermentOperatorCurrent: boolean; cleanLots: number; partnerLots: number }): LadderLevel {
  if (!f.fermentOperatorCurrent) return "listed";
  if (f.cleanLots >= PROVEN_LOTS) return f.partnerLots >= PARTNER_LOTS ? "partner" : "proven";
  return "qualified";
}

/** The level a lot tier needs before a farmer can accept a request for it. Mirrors ladder_accept_check(). */
export function levelNeededToAccept(tier: string): "qualified" | "proven" {
  return tier === "DE NOVO" ? "proven" : "qualified";
}

export function canAccept(level: LadderLevel, tier: string): boolean {
  return levelIndex(level) >= levelIndex(levelNeededToAccept(tier));
}

/** A request lot may enter cupping once it has a signed fermentation QC check and none of them is left failing. Mirrors advance_lot_request(). */
export function qcRefusal(qc: QcState | null | undefined): string | null {
  if (!qc) return null;
  if (qc.checks === 0) return "Sign at least one fermentation QC check for this lot in the Fermentation Lab before it goes to cupping.";
  if (qc.failing > 0) return "A fermentation QC check on this lot failed. Re-check it and sign a passing record before cupping.";
  return null;
}

export function ladderProgress(level: LadderLevel, cleanLots: number): { label: string; have: number; need: number } | null {
  if (level === "qualified") return { label: "clean lots to Proven", have: Math.min(cleanLots, PROVEN_LOTS), need: PROVEN_LOTS };
  if (level === "proven") return { label: `lot cupped ${PARTNER_SCORE}+ to Partner`, have: 0, need: PARTNER_LOTS };
  return null;
}
