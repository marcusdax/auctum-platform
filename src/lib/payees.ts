/**
 * Flavor Foundry Phase 4 — payees and payout records. Pure rules (no React, no Supabase) that mirror the guards in
 * supabase/migrations/20261213000000_payees.sql; scripts/payees.test.ts checks the constants against that file.
 *
 * NO money moves in this phase. A payee is who a farmer wants to be paid as; a payout record is a milestone of a custom
 * lot with a percentage and a status. Moving money (escrow, transfers, fees) is Phase 5 and needs provider accounts
 * and legal sign-off first.
 */
export const COLLECTOR_ATTESTATION = "COLLECTOR_PASSTHROUGH_ATTESTED";

export const PAYEE_KINDS = ["self", "coop", "exporter"] as const;
export type PayeeKind = (typeof PAYEE_KINDS)[number];
export const KIND_LABEL: Record<PayeeKind, string> = { self: "Me", coop: "My co-op", exporter: "My exporter" };
export const KIND_HELP: Record<PayeeKind, string> = {
  self: "Paid straight to you.",
  coop: "A co-op or collector is paid and passes your share through to you.",
  exporter: "An exporter is paid and passes your share through to you.",
};
export const isCollector = (k: PayeeKind): boolean => k !== "self";

export const RAIL_IDS = ["payoneer", "wise", "manual"] as const;
export type RailId = (typeof RAIL_IDS)[number];
export const DEFAULT_RAIL: RailId = "payoneer";

export const PAYEE_STATUSES = ["draft", "needs_provider_account", "pending_review", "ready", "suspended"] as const;
export type PayeeStatus = (typeof PAYEE_STATUSES)[number];
export const STATUS_LABEL: Record<PayeeStatus, string> = {
  draft: "DRAFT",
  needs_provider_account: "WAITING FOR PAYOUT PROVIDER",
  pending_review: "PENDING REVIEW",
  ready: "READY",
  suspended: "SUSPENDED",
};

/** The status a save lands in: never `ready` or `suspended` from the client. */
export const statusAfterSave = (rail: RailId): PayeeStatus => (rail === "manual" ? "pending_review" : "needs_provider_account");

export interface Payee {
  id: string;
  kind: PayeeKind;
  displayName: string;
  legalName: string | null;
  country: string;
  rail: RailId;
  status: PayeeStatus;
  isDefault: boolean;
  attested: boolean;
  attestedAt: string | null;
  holderName: string | null;
  bankName: string | null;
  last4: string | null;
  currency: string | null;
  manualNote: string | null;
}

export interface PayeeInput {
  id: string | null;
  kind: PayeeKind;
  displayName: string;
  legalName: string;
  country: string;
  rail: RailId;
  attest: boolean;
  holderName: string;
  bankName: string;
  last4: string;
  currency: string;
  manualNote: string;
  makeDefault: boolean;
}

export const emptyPayeeInput = (): PayeeInput => ({
  id: null, kind: "self", displayName: "", legalName: "", country: "", rail: DEFAULT_RAIL, attest: false,
  holderName: "", bankName: "", last4: "", currency: "", manualNote: "", makeDefault: false,
});

/** A run of eight or more digits (spaces and hyphens ignored) looks like a full account or card number. */
export const looksLikeAccountNumber = (s: string): boolean => /[0-9]{8}/.test(s.replace(/[ -]/g, ""));

/** First reason the payee form cannot be saved, or null. */
export function payeeRefusal(i: PayeeInput): string | null {
  if (i.displayName.trim().length < 2) return "Give this payee a name you will recognise.";
  if (!/^[A-Za-z]{2}$/.test(i.country.trim())) return "Enter the two-letter country code, for example CO or ET.";
  if (isCollector(i.kind) && !i.attest) return "A co-op or exporter must confirm it passes your money through to you.";
  if (i.last4.trim() !== "" && !/^[0-9A-Za-z]{2,4}$/.test(i.last4.trim())) return "Enter only the last four characters of the account.";
  if (i.currency.trim() !== "" && !/^[A-Za-z]{3}$/.test(i.currency.trim())) return "Use a three-letter currency code, for example USD.";
  for (const t of [i.displayName, i.legalName, i.holderName, i.bankName, i.manualNote]) {
    if (looksLikeAccountNumber(t)) return "Do not type a full account number. Your payout provider collects it on its own secure form.";
  }
  return null;
}

/* ---------------------------------------------------------------- payout records */

export type PayoutMilestone = "deposit" | "fermentation" | "delivery" | "feedback" | "cup_bonus";
export type PayoutStatus = "planned" | "reached" | "reached_no_payee";
/** The proposed split. It is a plan for display and for Phase 5; confirm it before any money moves. */
export const PAYOUT_MILESTONES: { milestone: PayoutMilestone; label: string; pct: number; triggerStage: "accepted" | "fermenting" | "delivered" | "feedback" }[] = [
  { milestone: "deposit", label: "Deposit when you accept", pct: 30, triggerStage: "accepted" },
  { milestone: "fermentation", label: "When fermentation starts", pct: 20, triggerStage: "fermenting" },
  { milestone: "delivery", label: "When the roaster has the coffee", pct: 40, triggerStage: "delivered" },
  { milestone: "feedback", label: "When the roaster sends feedback", pct: 10, triggerStage: "feedback" },
  { milestone: "cup_bonus", label: "Cup-score bonus (amount to be agreed)", pct: 0, triggerStage: "feedback" },
];
export const PAYOUT_STATUS_LABEL: Record<PayoutStatus, string> = {
  planned: "PLANNED",
  reached: "REACHED · NOTHING PAID YET",
  reached_no_payee: "REACHED · ADD A READY PAYEE",
};
export const payoutPctTotal = (): number => PAYOUT_MILESTONES.reduce((n, m) => n + m.pct, 0);

export interface LotPayoutPlan {
  lotId: string;
  stage: string;
  payeeReady: boolean;
  milestones: { milestone: PayoutMilestone; pct: number; triggerStage: string; status: PayoutStatus; payeeId?: string }[];
}

/** Friendly text for an RPC error from the payee functions. */
export function payeeError(e: { message?: string; code?: string } | null | undefined): string {
  const m = e?.message ?? "";
  if (/permission denied|not your/i.test(m)) return "That payee or lot is not yours.";
  if (/COLLECTOR_PASSTHROUGH_ATTESTED/.test(m)) return "A co-op or exporter must confirm it passes your money through to you.";
  if (/full account number/i.test(m)) return "Do not type a full account number. Your payout provider collects it on its own secure form.";
  if (/function .* does not exist|schema cache|could not find the function/i.test(m)) return "Payee setup is not switched on for this project yet.";
  if (/check constraint/i.test(m)) return "One of the fields is not in the expected format.";
  return m || "Something went wrong. Try again.";
}
