/**
 * Flavor Foundry Phase 5 — funding a lot and releasing the farmer's money in milestones.
 *
 * THE WHOLE FEATURE IS SWITCHED OFF BY DEFAULT and runs in Stripe TEST MODE ONLY: no live charge exists in this
 * code, in the migration or in the Edge function. It needs legal and Stripe sign-off before anything live is
 * written (docs/guides: "Funding a lot"). This file is the pure rulebook; the SQL (`lot_funding_quote_calc`) mirrors it
 * and scripts/lotFunding.test.ts holds the two together. Every amount is whole US cents; nothing here calls a network.
 *
 * Rules (locked by Marcus, Oct 2026; Foundry prices lowered 2026-10-28, mirroring lot_request_quote in lotRequests.ts):
 *  - the lot price is the roaster-set Farmer OSP, paid to the farm IN FULL; the farmer pays nothing, ever
 *  - the roaster pays a 1.5% Ledger & Escrow Fee ON TOP of the OSP (it replaced the old 5% lot fee)
 *  - the roaster pays a $900 Design & Protocol Fee per lot; 50% of it ($450) is creditable against the Design & Protocol
 *    Fee of a LATER lot, never the lot it was paid on. A credit only ever reduces AUCTUM's fee, never the farm's price
 *  - the cupper fee ($75 single, $300 panel) is paid by the roaster; AUCTUM keeps 20% of it
 *  - the lot price must be at least the True Price Floor ($3.00/lb, $6.62/kg) x the lot's weight
 *  - the post-sale Value Share (lotRequests.ts valueShare) is display only and is never charged here
 *  - the lot price is held by AUCTUM and released to the farmer 30/20/40/10 at the Phase 4 milestones
 *  - a cup-score bonus is earned at feedback and is topped up by the roaster then (ladder decided by Marcus 2026-10-26)
 *  - large lots may be funded by bank transfer instead of card
 */

export const FUNDING_RULES = {
  /** the roaster-paid Ledger & Escrow Fee on top of the Farmer OSP, in basis points (1.5%) */
  feeBps: 150,
  /** the Design & Protocol Fee, charged on every lot */
  designFeeCents: 90_000,
  /** the share of a paid Design & Protocol Fee that is creditable against a LATER lot's Design & Protocol Fee */
  designFeeCreditablePct: 50,
  /** AUCTUM's share of the cupper fee */
  cupperPlatformPct: 20,
  /** True Price Floor, US cents per pound (docs: $3.00/lb) */
  floorCentsPerLb: 300,
  /** pounds per kilogram in millionths (2.204623) so the check stays in integers */
  lbPerKgMicro: 2_204_623,
  /** bank transfer is offered at or above this total charge ($10,000); decided by Marcus 2026-10-26 */
  bankTransferMinCents: 1_000_000,
  /** milestone split of the lot price (Phase 4 plan); the last one takes the rounding remainder */
  milestones: [
    { milestone: "deposit", pct: 30, triggerStage: "accepted" },
    { milestone: "fermentation", pct: 20, triggerStage: "fermenting" },
    { milestone: "delivery", pct: 40, triggerStage: "delivered" },
    { milestone: "feedback", pct: 10, triggerStage: "feedback" },
  ],
  /** cup-score bonus ladder, % of the lot price, earned at feedback. decided by Marcus 2026-10-26. */
  bonusLadder: [
    { minScore: 86, pct: 5 },
    { minScore: 80, pct: 3 },
    { minScore: 75, pct: 1 },
  ],
} as const;

export type FundingMethod = "card" | "bank_transfer";
export type FundingStatus =
  | "awaiting_payment" | "awaiting_transfer" | "funded" | "releasing" | "completed"
  | "disputed" | "refund_requested" | "refunded" | "cancelled";
export type ReleaseStatus = "no_payee" | "needs_provider_account" | "manual_review";
export type MilestoneId = (typeof FUNDING_RULES.milestones)[number]["milestone"] | "cup_bonus";

/** round(a / b) half up, integers only */
const divRound = (a: number, b: number) => Math.floor((a + Math.floor(b / 2)) / b);
const ceilDiv = (a: number, b: number) => Math.floor((a + b - 1) / b);

export const kgTenths = (kg: number) => Math.round(kg * 10);

export interface QuoteInput {
  pricePerKgCents: number;
  kg: number;
  /** the cupper fee in whole cents (7500 or 30000) */
  cupperFeeCents: number;
  cupperPlatformPct?: number;
  /** Design & Protocol Fee credit available to this roaster from an EARLIER lot (0 when none); capped at 50% of $900 */
  designCreditAvailableCents?: number;
}

export interface MilestoneAmount { milestone: MilestoneId; pct: number; triggerStage: string; amountCents: number }

export interface FundingQuote {
  pricePerKgCents: number;
  kg: number;
  lotPriceCents: number;
  floorCents: number;
  floorOk: boolean;
  /** the 1.5% Ledger & Escrow Fee */
  feeCents: number;
  /** the $900 Design & Protocol Fee for this lot, before any credit */
  designFeeCents: number;
  cupperFeeCents: number;
  cupperPlatformCents: number;
  cupperNetCents: number;
  designCreditCents: number;
  /** what the roaster is charged: lot price + escrow fee + design fee + cupper fee - design credit (from an earlier lot) */
  totalChargeCents: number;
  bankTransferAllowed: boolean;
  milestones: MilestoneAmount[];
}

/** True Price Floor for a lot: floor x weight, rounded UP to the cent so a lot is never under it by rounding. */
export function floorTotalCents(kg: number): number {
  const num = FUNDING_RULES.floorCentsPerLb * FUNDING_RULES.lbPerKgMicro * kgTenths(kg);
  return ceilDiv(num, 10 * 1_000_000);
}
export const floorPerKgCents = () => ceilDiv(FUNDING_RULES.floorCentsPerLb * FUNDING_RULES.lbPerKgMicro, 1_000_000);

export function lotPriceCents(pricePerKgCents: number, kg: number): number {
  return divRound(Math.round(pricePerKgCents) * kgTenths(kg), 10);
}
export const designCreditMaxCents = () => divRound(FUNDING_RULES.designFeeCents * FUNDING_RULES.designFeeCreditablePct, 100);
export const feeOn = (cents: number) => divRound(cents * FUNDING_RULES.feeBps, 10_000);

/** 30/20/40/10 of the lot price; the last milestone takes the remainder so the four always add up exactly. */
export function milestoneAmounts(lotPrice: number): MilestoneAmount[] {
  let used = 0;
  return FUNDING_RULES.milestones.map((m, i, all) => {
    const amountCents = i === all.length - 1 ? lotPrice - used : Math.floor((lotPrice * m.pct) / 100);
    used += amountCents;
    return { milestone: m.milestone, pct: m.pct, triggerStage: m.triggerStage, amountCents };
  });
}

export function quoteFunding(i: QuoteInput): FundingQuote {
  const lotPrice = lotPriceCents(i.pricePerKgCents, i.kg);
  const floor = floorTotalCents(i.kg);
  const platformPct = i.cupperPlatformPct ?? FUNDING_RULES.cupperPlatformPct;
  const cupperPlatform = divRound(i.cupperFeeCents * platformPct, 100);
  const credit = Math.min(Math.max(0, i.designCreditAvailableCents ?? 0), designCreditMaxCents());
  const fee = feeOn(lotPrice);
  const design = FUNDING_RULES.designFeeCents;
  const total = lotPrice + fee + design + i.cupperFeeCents - credit;
  return {
    pricePerKgCents: Math.round(i.pricePerKgCents), kg: i.kg, lotPriceCents: lotPrice, floorCents: floor, floorOk: lotPrice >= floor,
    feeCents: fee, designFeeCents: design, cupperFeeCents: i.cupperFeeCents, cupperPlatformCents: cupperPlatform, cupperNetCents: i.cupperFeeCents - cupperPlatform,
    designCreditCents: credit, totalChargeCents: total, bankTransferAllowed: total >= FUNDING_RULES.bankTransferMinCents,
    milestones: milestoneAmounts(lotPrice),
  };
}

/** Why a quote cannot be turned into a funding, or null. The server enforces the same checks. */
export function quoteRefusal(q: FundingQuote, method: FundingMethod): string | null {
  if (!(q.pricePerKgCents > 0)) return "Enter a price per kg.";
  if (!q.floorOk) return `Below the True Price Floor: a ${q.kg} kg lot must be at least ${usd(q.floorCents)} (${usd(floorPerKgCents())}/kg).`;
  if (method === "bank_transfer" && !q.bankTransferAllowed) return `Bank transfer is for large lots: ${usd(FUNDING_RULES.bankTransferMinCents)} or more.`;
  return null;
}

/** Cup-score bonus as a % of the lot price (decided 2026-10-26). */
export function bonusPct(score: number | null | undefined): number {
  if (score == null || !Number.isFinite(score)) return 0;
  return FUNDING_RULES.bonusLadder.find((b) => score >= b.minScore)?.pct ?? 0;
}
/** The bonus the roaster tops up at feedback, with the same 1.5% Ledger & Escrow Fee on top. Farmer receives bonusCents. */
export function bonusFor(lotPrice: number, score: number | null | undefined) {
  const bonusCents = divRound(lotPrice * bonusPct(score), 100);
  const feeCents = feeOn(bonusCents);
  return { bonusCents, feeCents, topUpCents: bonusCents + feeCents };
}

/* ---------------------------------------------------------------- escrow ledger (double entry) */

export type Bucket =
  | "external_stripe" | "external_refund" | "design_fee_held" | "escrow_farmer" | "release_queue"
  | "platform_fee" | "cupper_held" | "platform_cupper_share";
export interface LedgerLine { kind: string; debit: Bucket; credit: Bucket; amountCents: number; key: string }

/**
 * The entries that record a settled charge. Cash in = total charge; every cent lands in exactly one bucket. The whole
 * Farmer OSP goes to escrow in cash; an earlier lot's design credit only pays part of AUCTUM's Design & Protocol Fee.
 */
export function settleLines(q: FundingQuote): LedgerLine[] {
  const lines: LedgerLine[] = [
    { kind: "funding_in", debit: "external_stripe", credit: "escrow_farmer", amountCents: q.lotPriceCents, key: "escrow" },
    { kind: "design_fee", debit: "external_stripe", credit: "platform_fee", amountCents: q.designFeeCents - q.designCreditCents, key: "design_fee" },
    { kind: "design_credit", debit: "design_fee_held", credit: "platform_fee", amountCents: q.designCreditCents, key: "design" },
    { kind: "platform_fee", debit: "external_stripe", credit: "platform_fee", amountCents: q.feeCents, key: "fee" },
    { kind: "cupper_fee", debit: "external_stripe", credit: "cupper_held", amountCents: q.cupperNetCents, key: "cupper" },
    { kind: "cupper_platform_share", debit: "external_stripe", credit: "platform_cupper_share", amountCents: q.cupperPlatformCents, key: "cupper_share" },
  ];
  return lines.filter((l) => l.amountCents > 0);
}

export function balances(lines: readonly LedgerLine[]): Record<Bucket, number> {
  const b = { external_stripe: 0, external_refund: 0, design_fee_held: 0, escrow_farmer: 0, release_queue: 0, platform_fee: 0, cupper_held: 0, platform_cupper_share: 0 } as Record<Bucket, number>;
  for (const l of lines) { b[l.credit] += l.amountCents; b[l.debit] -= l.amountCents; }
  return b;
}

/**
 * A refund of the unreleased escrow, in cash. The 1.5% Ledger & Escrow Fee is returned in proportion. The Design &
 * Protocol Fee and the cupper fee are NOT refunded (both were services); a design credit used on the lot is restored as credit.
 */
export function refundSplit(q: Pick<FundingQuote, "lotPriceCents" | "feeCents">, escrowRemainingCents: number) {
  const refundEscrow = Math.min(Math.max(0, escrowRemainingCents), q.lotPriceCents);
  const feeBack = q.lotPriceCents > 0 ? divRound(q.feeCents * refundEscrow, q.lotPriceCents) : 0;
  return { refundEscrowCents: refundEscrow, feeBackCents: feeBack, cashRefundCents: refundEscrow + feeBack };
}

/* ---------------------------------------------------------------- state rules */

/** Statuses from which the next step is allowed. Mirrors the SQL; the server is the authority. */
export const FUNDING_TRANSITIONS: Record<FundingStatus, readonly FundingStatus[]> = {
  awaiting_payment: ["funded", "cancelled"],
  awaiting_transfer: ["funded", "cancelled"],
  funded: ["releasing", "completed", "disputed", "refund_requested"],
  releasing: ["completed", "disputed"],
  completed: [],
  disputed: ["funded", "releasing", "refunded"],
  refund_requested: ["funded", "refunded"],
  refunded: [],
  cancelled: [],
};
export const canMove = (from: FundingStatus, to: FundingStatus) => FUNDING_TRANSITIONS[from].includes(to);

export const STATUS_LABEL: Record<FundingStatus, string> = {
  awaiting_payment: "Awaiting card payment (test)", awaiting_transfer: "Awaiting bank transfer (test)", funded: "Funded — held by AUCTUM",
  releasing: "Releasing in milestones", completed: "All milestones released", disputed: "In dispute — releases paused",
  refund_requested: "Refund requested", refunded: "Refunded", cancelled: "Canceled",
};
export const RELEASE_LABEL: Record<ReleaseStatus, string> = {
  no_payee: "Waiting for the farmer's payout details",
  needs_provider_account: "Ready — waiting for the payout provider (not live)",
  manual_review: "Ready — AUCTUM staff pays by hand after review",
};

/* ---------------------------------------------------------------- the gate: off by default, test mode only */

export interface FundingGate {
  enabled: boolean;
  /** always "test" — there is no live mode in this build */
  mode: "test";
  live: false;
  legalSignoff: boolean;
  stripeSignoff: boolean;
}
export const GATE_OFF: FundingGate = { enabled: false, mode: "test", live: false, legalSignoff: false, stripeSignoff: false };
export const SIGNOFF_NOTE = "Test mode only. Funding is coming soon.";

/** Stripe keys: only a test secret key may be used. Anything else is refused. Used by the Edge function too. */
export function stripeKeyRefusal(key: string | undefined | null): string | null {
  if (!key) return "No Stripe key is set.";
  if (key.startsWith("sk_live_") || key.startsWith("rk_live_")) return "Live Stripe keys are refused: funding is test mode only until funding opens.";
  if (!key.startsWith("sk_test_") && !key.startsWith("rk_test_")) return "Not a Stripe test key.";
  return null;
}

export function usd(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  return `${sign}$${Math.floor(abs / 100).toLocaleString("en-US")}.${String(abs % 100).padStart(2, "0")}`;
}
