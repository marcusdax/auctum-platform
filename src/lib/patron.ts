/**
 * Patron: the account type for a buyer who commissions high-value Foundry lots. Pure rules (no React, no Supabase)
 * that mirror the guards in supabase/migrations/20261220000000_patron.sql; scripts/patron.test.ts checks the
 * constants against that file.
 *
 * A Patron is never a self-signup. A signed-in consumer applies, an admin approves, and the account's persona
 * becomes `patron`. A commission goes to one named roaster, or to the board for any roaster to take. The roaster of
 * record claims it, which creates the ordinary custom lot; from there the lot follows the same eight stages, the same
 * gates and the same fees as any other. There is no Patron rate and no membership fee, and funding stays off.
 */
import { CUPPER_FEE_USD, DESIGN_FEE_USD, ESCROW_FEE_PCT, LOT_STAGES, MOQ_KG, PANEL_MIN, MAX_KG, PLATFORM_SHARE_PCT, STAGE_LABEL, type AnyStage, type LotTier } from "./lotRequests.ts";

export const PATRON_SCALES = [
  ["first_lot", "A first lot"],
  ["several_lots", "Several lots"],
  ["ongoing_program", "An ongoing program"],
] as const;
export type PatronScale = (typeof PATRON_SCALES)[number][0];
export const SCALE_LABEL: Record<PatronScale, string> = { first_lot: "A first lot", several_lots: "Several lots", ongoing_program: "An ongoing program" };

export const INTENT_MIN = 40;
export const INTENT_MAX = 1500;
export const BRIEF_MIN = 20;
export const BRIEF_MAX = 1500;
export const MAX_OPEN_COMMISSIONS = 10;
export const MAX_NAMED_CUPPERS = 5;
export const RECIPE_MIN = 10;
export const RECIPE_MAX = 2000;
export const GREEN_TARGET = "Green coffee, not roasted: delivered to the patron";

export type ApplicationStatus = "pending" | "approved" | "declined" | "withdrawn";
export interface PatronApplication {
  id: string;
  organization: string;
  role_title: string | null;
  website: string | null;
  scale: PatronScale;
  intent: string;
  referral: string | null;
  status: ApplicationStatus;
  admin_note: string | null;
  decided_at: string | null;
  created_at: string;
}
export interface AdminApplication extends PatronApplication {
  user_id: string;
  email: string;
  display_name: string | null;
  persona_tier: string | null;
  is_demo: boolean | null;
}

export type CommissionVia = "team" | "board";
export type CommissionStatus = "open" | "in_production" | "withdrawn" | "declined";
export type Delivery = "roasted" | "green";
export const DELIVERY_LABEL: Record<Delivery, string> = { roasted: "Roasted by the roaster", green: "Green coffee, delivered to me" };

export interface CupResult { round: number; credential: string; score: number; approved: boolean; at: string }
export interface PatronDossier {
  id: string;
  status: CommissionStatus;
  via: CommissionVia;
  tier: LotTier;
  kg: number;
  delivery: Delivery;
  brief: string;
  createdAt: string;
  claimedAt: string | null;
  declineNote: string | null;
  roaster: string | null;
  farm: string | null;
  namedCuppers: number;
  stage: AnyStage | null;
  protocol: { name: string | null; version: number; tier: LotTier; hash: string | null } | null;
  labSlot: { startsOn: string; endsOn: string } | null;
  milestones: { stage: AnyStage; at: string }[];
  cupping: { state: { round: number; need: number; approved: number; failed: number; passed: boolean } | null; results: CupResult[] } | null;
  roastTarget: string | null;
  roastRecipe: string | null;
  recipePublishedAt: string | null;
  release: { status: string; fundingLive: boolean };
  updatedAt: string;
}
export interface RoasterCommission {
  id: string;
  kind: "board" | "addressed" | "mine";
  status: CommissionStatus;
  tier: LotTier;
  kg: number;
  delivery: Delivery;
  brief: string;
  createdAt: string;
  patron: string;
  farmNamed: { id: string; name: string } | null;
  namedCuppers: number;
  stage: AnyStage | null;
  customLotId: string | null;
  recipePublished: boolean;
  roastRecipe: string | null;
}

export interface ApplicationInput { organization: string; scale: string; intent: string }
export function applicationRefusal(i: ApplicationInput): string | null {
  if (i.organization.trim().length < 2) return "Tell us who is commissioning.";
  if (!PATRON_SCALES.some(([k]) => k === i.scale)) return "Choose the scale you have in mind.";
  if (i.intent.trim().length < INTENT_MIN) return `Describe the commission in a few sentences (at least ${INTENT_MIN} characters).`;
  if (i.intent.trim().length > INTENT_MAX) return `Keep the description under ${INTENT_MAX} characters.`;
  return null;
}

export interface CommissionInput {
  via: CommissionVia | "";
  roaster: string;
  tier: LotTier | "";
  kg: number;
  delivery: Delivery | "";
  brief: string;
  cuppers: string[];
  openCount: number;
}
export function commissionRefusal(i: CommissionInput): string | null {
  if (i.via !== "team" && i.via !== "board") return "Choose a roaster, or the board.";
  if (i.via === "team" && !i.roaster) return "Choose a roaster.";
  if (!i.tier) return "Choose a tier.";
  if (!Number.isFinite(i.kg) || i.kg <= 0) return "Enter the kilograms you want.";
  if (i.kg < MOQ_KG[i.tier]) return `The minimum for a ${i.tier} lot is ${MOQ_KG[i.tier]} kg.`;
  if (i.kg > MAX_KG) return "That is more than any one slot.";
  if (!i.delivery) return "Choose roasted or green.";
  if (i.brief.trim().length < BRIEF_MIN) return `Describe the commission in a few sentences (at least ${BRIEF_MIN} characters).`;
  if (i.cuppers.length > MAX_NAMED_CUPPERS) return `Name at most ${MAX_NAMED_CUPPERS} cuppers.`;
  if (i.tier === "DE NOVO" && i.cuppers.length > 0 && i.cuppers.length < PANEL_MIN) return `A De Novo lot needs a panel of ${PANEL_MIN}: name ${PANEL_MIN} or more cuppers, or leave the team to AUCTUM.`;
  if (i.openCount >= MAX_OPEN_COMMISSIONS) return `You have ${MAX_OPEN_COMMISSIONS} commissions waiting for a roaster. Withdraw one first.`;
  return null;
}

/** The milestone strip: every stage with the time it was reached, or null if it has not been. Stage and time only; no notes cross to the Patron. */
export function timeline(d: Pick<PatronDossier, "stage" | "milestones">): { stage: (typeof LOT_STAGES)[number]; label: string; at: string | null; current: boolean }[] {
  const last = new Map<string, string>();
  for (const m of d.milestones) last.set(m.stage, m.at);
  return LOT_STAGES.map((s) => ({ stage: s, label: STAGE_LABEL[s], at: last.get(s) ?? null, current: d.stage === s }));
}

export const COMMISSION_STATUS_LABEL: Record<CommissionStatus, string> = {
  open: "WAITING FOR A ROASTER",
  in_production: "IN PRODUCTION",
  withdrawn: "WITHDRAWN",
  declined: "DECLINED",
};

/** Who pays what when a Patron commissions (decided by Marcus): the PATRON pays AUCTUM's fees and the cupper fee, not the roaster of record. Mirrors patron_commission_quotes (payer = 'patron') in 20261228000000_patron_quotes.sql. */
export const WHO_PAYS: [string, string][] = [
  ["The Patron", `No rate and no membership fee. The Patron pays the commission quote: the Farmer OSP (paid to the farmer first, in full), a ${ESCROW_FEE_PCT}% Ledger & Escrow Fee on the OSP, the $${DESIGN_FEE_USD} Design & Protocol Fee (no credit on a Patron commission), the cupper fee ($${CUPPER_FEE_USD.SEMI}, or $${CUPPER_FEE_USD["DE NOVO"]} for a De Novo panel), and the roaster's own commission fee.`],
  ["The roaster of record", "Pays no AUCTUM fee on a Patron commission. It sets and quotes its own commission fee, and AUCTUM takes nothing from it."],
  ["AUCTUM", `Keeps the Ledger & Escrow Fee, the Design & Protocol Fee and ${PLATFORM_SHARE_PCT}% of the cupper fee. Funding is coming soon, so nothing is charged yet.`],
];

export function patronError(e: { message?: string; code?: string } | null | undefined): string {
  const m = e?.message ?? "";
  if (/could not find the function|schema cache|does not exist/i.test(m)) return "Patron access is not switched on for this workspace yet.";
  if (/violates row-level security|permission denied/i.test(m)) return "Your account cannot do that.";
  return m || "Something went wrong. Try again.";
}
