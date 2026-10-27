/**
 * Flavor Foundry Phase 3 — the roaster-requested custom lot. Pure rules (no React, no Supabase) that mirror the
 * guards in supabase/migrations/20261212000000_lot_requests.sql; scripts/lotRequests.test.ts checks the constants
 * against that file.
 *
 * Lifecycle: requested → accepted → scheduled → fermenting → qc_cupping → shipped → delivered → feedback.
 * `declined` (farmer) and `cancelled` (roaster) are terminal side-states, open only before an accept.
 * A lot that fails its cupping goes back qc_cupping → fermenting (rework) and re-enters qc_cupping as a new round.
 * NO money moves in this phase: the cupper fee and AUCTUM's share are display-only; escrow is Phase 5.
 */
export const LOT_STAGES = ["requested", "accepted", "scheduled", "fermenting", "qc_cupping", "shipped", "delivered", "feedback"] as const;
export type LotStage = (typeof LOT_STAGES)[number];
export type ClosedStage = "declined" | "cancelled";
export type AnyStage = LotStage | ClosedStage;
export type LotTier = "HOUSE" | "SEMI" | "DE NOVO";
export type LotRole = "farmer" | "roaster";

export const STAGE_LABEL: Record<AnyStage, string> = {
  requested: "REQUESTED",
  accepted: "ACCEPTED",
  scheduled: "SCHEDULED",
  fermenting: "FERMENTING",
  qc_cupping: "QC CUPPING",
  shipped: "SHIPPED",
  delivered: "DELIVERED",
  feedback: "FEEDBACK",
  declined: "DECLINED",
  cancelled: "CANCELLED",
};

/** Who moves a lot INTO each stage. `accepted` is the farmer's accept (with a slot); `feedback` is the roaster's form. */
export const STAGE_ACTOR: Record<LotStage, LotRole> = {
  requested: "roaster",
  accepted: "farmer",
  scheduled: "farmer",
  fermenting: "farmer",
  qc_cupping: "farmer",
  shipped: "farmer",
  delivered: "roaster",
  feedback: "roaster",
};

/** Minimum kg per tier (matches TIERS in foundry.ts). */
export const MOQ_KG: Record<LotTier, number> = { HOUSE: 300, SEMI: 600, "DE NOVO": 600 };
/** Example planning amounts, shown before the farmer accepts and never charged in this phase. */
export const CUPPER_FEE_USD: Record<LotTier, number> = { HOUSE: 75, SEMI: 75, "DE NOVO": 300 };
export const PLATFORM_SHARE_PCT = 20;
/** A cup score at or above this passes. */
export const PASS_SCORE = 80;
/** Distinct CUPPER_PANEL holders that must approve a De Novo lot. */
export const PANEL_MIN = 3;
export const MAX_KG = 100000;

export const stageIndex = (s: AnyStage): number => LOT_STAGES.indexOf(s as LotStage);
export const isClosed = (s: AnyStage): s is ClosedStage => s === "declined" || s === "cancelled";
export const nextStage = (s: AnyStage): LotStage | null => (isClosed(s) ? null : LOT_STAGES[stageIndex(s) + 1] ?? null);

export const requiredCredential = (tier: LotTier): "CUPPER_TIER_2" | "CUPPER_PANEL" => (tier === "DE NOVO" ? "CUPPER_PANEL" : "CUPPER_TIER_2");
export const approvalsNeeded = (tier: LotTier): number => (tier === "DE NOVO" ? PANEL_MIN : 1);
export const cupperFee = (tier: LotTier) => {
  const total = CUPPER_FEE_USD[tier];
  const platform = Math.round(total * PLATFORM_SHARE_PCT) / 100;
  return { total, platform, cupper: Number((total - platform).toFixed(2)), platformPct: PLATFORM_SHARE_PCT };
};

/** Tier of a protocol version: an unclassified (backfilled) version is treated as SEMI, the middle tier. */
export const lotTier = (t: LotTier | null | undefined): LotTier => t ?? "SEMI";

export interface CuppingResult {
  round: number;
  credential: "CUPPER_TIER_2" | "CUPPER_PANEL";
  score: number;
  approved: boolean;
}
export interface CuppingState {
  round: number;
  need: number;
  approved: number;
  failed: number;
  passed: boolean;
  open: boolean;
}
/** The gate for the current round: any failed result closes the round as failed; the lot passes once enough approve. */
export function cuppingState(tier: LotTier, round: number, results: Pick<CuppingResult, "round" | "approved">[]): CuppingState {
  const mine = results.filter((r) => r.round === round);
  const approved = mine.filter((r) => r.approved).length;
  const failed = mine.filter((r) => !r.approved).length;
  const need = approvalsNeeded(tier);
  return { round, need, approved, failed, passed: failed === 0 && approved >= need, open: failed === 0 && approved < need };
}
export const scoreApproves = (score: number): boolean => score >= PASS_SCORE;

export interface RequestInput {
  kg: number;
  tier: LotTier;
  roastTarget: string;
  farmerId: string | null;
  protocolVersionId: string | null;
}
/** First reason the request form cannot be sent, or null. */
export function requestRefusal(i: RequestInput): string | null {
  if (!i.protocolVersionId) return "Choose one of your protocol versions.";
  if (!i.farmerId) return "Choose a farmer.";
  if (!Number.isFinite(i.kg) || i.kg <= 0) return "Enter the kilograms you want.";
  if (i.kg < MOQ_KG[i.tier]) return `The minimum for a ${i.tier} lot is ${MOQ_KG[i.tier]} kg.`;
  if (i.kg > MAX_KG) return "That is more than any one slot.";
  if (i.roastTarget.trim().length < 3) return "Describe the roast target in a few words.";
  return null;
}

export interface SlotLike {
  id: string;
  status: string;
  ends_on: string;
  capacity_kg: number;
  booked_kg: number;
}
/** Can the farmer book this slot for the lot? (today is an ISO date) */
export function slotRefusal(slot: SlotLike | undefined, kg: number, today: string): string | null {
  if (!slot) return "Choose one of your own lab slots.";
  if (slot.status !== "open" || slot.ends_on < today) return "That slot is not open.";
  const free = slot.capacity_kg - slot.booked_kg;
  if (free < kg) return `That slot has ${free} kg free; the lot needs ${kg} kg.`;
  return null;
}
/** Slot state after an accept books `kg` into it (a slot only becomes `booked` once it is full). */
export function slotAfterBooking(slot: Pick<SlotLike, "capacity_kg" | "booked_kg" | "status">, kg: number) {
  const booked_kg = slot.booked_kg + kg;
  return { booked_kg, status: booked_kg >= slot.capacity_kg ? "booked" : slot.status };
}

export interface MoveInput {
  from: AnyStage;
  to: AnyStage;
  role: LotRole | "other";
  tier: LotTier;
  results: Pick<CuppingResult, "round" | "approved">[];
  round: number;
}
/** Mirror of advance_lot_request: why this move is refused, or null. `accepted` and `feedback` have their own forms. */
export function moveRefusal(m: MoveInput): string | null {
  if (m.role === "other") return "Only the farmer and the roaster move this lot.";
  if (isClosed(m.from)) return `This request was ${m.from}.`;
  const rework = m.from === "qc_cupping" && m.to === "fermenting";
  if (!rework && (isClosed(m.to) || stageIndex(m.to) !== stageIndex(m.from) + 1)) return `Stages move one at a time: ${m.from} → ${m.to}.`;
  if (m.to === "accepted") return "The farmer accepts a request together with a lab slot.";
  if (m.to === "feedback") return "Send feedback with the feedback form.";
  if (m.to === "fermenting" && rework) {
    if (m.role !== "farmer") return "Only the farmer moves the lot to fermenting.";
    return cuppingState(m.tier, m.round, m.results).failed === 0 ? "Rework is for a lot that failed its cupping." : null;
  }
  if (STAGE_ACTOR[m.to as LotStage] !== m.role) return `Only the ${STAGE_ACTOR[m.to as LotStage]} moves the lot to ${m.to}.`;
  if (m.to === "shipped") {
    const s = cuppingState(m.tier, m.round, m.results);
    if (!s.passed) return `The cupping gate has not passed (${s.approved} of ${s.need} approvals).`;
  }
  return null;
}

/** The forward button is hidden (not just refused) while the cupping gate has not passed: MARK SHIPPED only appears once it has. The server check stays. */
export function advanceButtonVisible(to: AnyStage, tier: LotTier, round: number, results: Pick<CuppingResult, "round" | "approved">[]): boolean {
  return to !== "shipped" || cuppingState(tier, round, results).passed;
}

/** What the signed-in party may do next on a lot, for the buttons. */
export function nextAction(stage: AnyStage, role: LotRole): { kind: "accept" | "decline" | "cancel" | "advance" | "feedback" | "wait"; to?: LotStage }[] {
  if (stage === "requested") return role === "farmer" ? [{ kind: "accept" }, { kind: "decline" }] : [{ kind: "cancel" }];
  if (stage === "delivered") return role === "roaster" ? [{ kind: "feedback" }] : [{ kind: "wait" }];
  const to = nextStage(stage);
  if (!to || to === "feedback") return [{ kind: "wait" }];
  return STAGE_ACTOR[to] === role ? [{ kind: "advance", to }] : [{ kind: "wait" }];
}

/** Who is independent enough to cup a lot — the client-side mirror of the server's checks. */
export function independenceRefusal(c: { userId: string; business: string }, lot: { farmerId: string; roasterId: string; farmerBusiness: string; roasterBusiness: string }, attested: boolean): string | null {
  if (c.userId === lot.farmerId || c.userId === lot.roasterId) return "The farmer and the roaster cannot cup their own lot.";
  const me = c.business.trim().toLowerCase();
  if (me && (me === lot.farmerBusiness.trim().toLowerCase() || me === lot.roasterBusiness.trim().toLowerCase()))
    return "A cupper from the same business as the farmer or the roaster is not independent.";
  if (!attested) return "Confirm you are independent: not employed by, and with no financial stake in, either side.";
  return null;
}

/** Human message for a database error from the lot-request RPCs. */
export function lotRequestError(e: { message?: string; code?: string } | null | undefined): string {
  const m = e?.message ?? "";
  if (/could not find the function|schema cache|does not exist/i.test(m)) return "Custom lot requests are not switched on for this workspace yet.";
  return m || "Something went wrong. Try again.";
}
