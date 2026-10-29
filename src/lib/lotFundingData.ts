/** Phase 5 data access: every call is a security-definer RPC from 20261214000000_lot_funding.sql. Nothing talks to Stripe from the browser. */
import { supabase } from "@/lib/supabase";
import type { FundingGate, FundingMethod, FundingQuote, FundingStatus, MilestoneId } from "@/lib/lotFunding";

export interface FundingMilestoneView {
  milestone: MilestoneId; pct: number; triggerStage: string; amountCents: number;
  /** "held" until the milestone is reached, then a release status */
  status: "held" | "no_payee" | "needs_provider_account" | "manual_review"; released: boolean;
}
export interface FundingView {
  id: string; status: FundingStatus; method: FundingMethod; mode: "test"; kg: number; lotPriceCents: number;
  bonusStatus: "pending" | "waived" | "due" | "paid"; bonusCents: number; fundedAt: string | null; disputeReason: string | null;
  heldCents: number; queuedCents: number; milestones: FundingMilestoneView[];
  // roaster and staff only
  pricePerKgCents?: number; floorCents?: number; feeCents?: number; designFeeCents?: number; cupperFeeCents?: number; cupperPlatformCents?: number;
  designCreditCents?: number; totalChargeCents?: number; bonusFeeCents?: number; refundedCents?: number; refundReason?: string | null;
  // staff only
  stripePaymentIntent?: string | null; ledger?: { kind: string; key: string; debit: string; credit: string; amountCents: number; at: string }[];
  viewer: "farmer" | "roaster" | "admin";
}
export interface FundingOverview { gate: FundingGate; funding: FundingView | null; designCreditAvailableCents?: number | null }

export function fundingError(e: { message?: string } | null): string {
  const m = e?.message ?? "Something went wrong.";
  if (/could not find the function|does not exist|schema cache/i.test(m)) return "Funding is coming soon and is not switched on yet.";
  return m;
}
async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(fundingError(error));
  return data as T;
}

export const fundingOverview = (lot: string) => rpc<FundingOverview>("lot_funding_view", { p_lot: lot });
export const quoteLotFunding = (lot: string, pricePerKgCents: number) => rpc<FundingQuote>("quote_lot_funding", { p_lot: lot, p_price_per_kg_cents: pricePerKgCents });
export const startLotFunding = (lot: string, pricePerKgCents: number, method: FundingMethod) =>
  rpc<{ fundingId: string }>("start_lot_funding", { p_lot: lot, p_price_per_kg_cents: pricePerKgCents, p_method: method });
export const cancelLotFunding = (id: string) => rpc<void>("cancel_lot_funding", { p_funding: id });
export const processLotReleases = (lot: string) => rpc<void>("process_lot_releases", { p_lot: lot });
export const openLotDispute = (id: string, reason: string) => rpc<void>("open_lot_dispute", { p_funding: id, p_reason: reason });
export const requestLotRefund = (id: string, reason: string) => rpc<void>("request_lot_refund", { p_funding: id, p_reason: reason });
// staff (a platform admin who is a party to the lot): the test-mode simulator and the dispute and refund decisions
export const testSettleLotFunding = (id: string, kind: "initial" | "bonus") => rpc<void>("admin_test_settle_lot_funding", { p_funding: id, p_kind: kind });
export const resolveLotDispute = (id: string, outcome: "resume" | "partial_refund" | "refund", refundCents = 0) =>
  rpc<void>("admin_resolve_lot_dispute", { p_funding: id, p_outcome: outcome, p_refund_cents: refundCents });
export const decideLotRefund = (id: string, approve: boolean) => rpc<void>("admin_decide_lot_refund", { p_funding: id, p_approve: approve });
