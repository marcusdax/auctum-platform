/**
 * Flavor Foundry Phase 4 — the payout rail abstraction. Payoneer is the default, Wise the secondary, and a manual
 * fallback (AUCTUM staff pay by hand after review) always works.
 *
 * THESE ARE STUBS. No provider API is called, no key exists and nothing here can move money: every `createPayout`
 * refuses with `needs_provider_account`. Going live (Phase 5) needs, per rail: a provider business account, API
 * credentials stored in Vault (never in the browser or the repo), the provider's payee onboarding or hosted form,
 * webhooks for payout status, and legal sign-off. The adapter interface below is what that work plugs into.
 */
import type { RailId } from "./payees";

export type RailRefusalCode = "needs_provider_account" | "not_live" | "unsupported_country";
export type RailResult<T> = { ok: true; value: T } | { ok: false; code: RailRefusalCode; message: string };

export interface PayoutRequest {
  payeeId: string;
  lotId: string;
  milestone: string;
  /** whole cents, already net of AUCTUM's fee; Phase 5 computes it, Phase 4 never does */
  amountCents: number;
  currency: string;
  idempotencyKey: string;
}
export interface PayoutReceipt {
  providerPayoutId: string;
  status: "submitted" | "paid" | "failed";
}
export interface OnboardingLink {
  url: string;
  expiresAt: string;
}

export interface PayoutRail {
  id: RailId;
  label: string;
  role: "default" | "secondary" | "fallback";
  /** always false until Phase 5 */
  live: boolean;
  /** shown to staff and in docs: exactly what is missing before this rail can go live */
  needs: string;
  supportsCountry(country: string): boolean;
  /** the provider's hosted onboarding for a payee (the provider, not AUCTUM, collects full bank details) */
  startOnboarding(payeeId: string): Promise<RailResult<OnboardingLink>>;
  createPayout(req: PayoutRequest): Promise<RailResult<PayoutReceipt>>;
}

/**
 * Countries a rail will not serve. Empty on purpose: the list is a provider and legal fact (sanctions, coverage) that
 * Marcus and counsel fill in from the provider's published coverage once accounts exist.
 */
export const BLOCKED_COUNTRIES: Record<RailId, readonly string[]> = { payoneer: [], wise: [], manual: [] };

const refuse = (id: RailId, needs: string, live = false) => {
  const message = live ? "Payouts are not switched on yet." : `Needs a provider account: ${needs}`;
  return { ok: false as const, code: (live ? "not_live" : "needs_provider_account") as RailRefusalCode, message: `${id}: ${message}` };
};

function stub(id: RailId, label: string, role: PayoutRail["role"], needs: string): PayoutRail {
  return {
    id, label, role, live: false, needs,
    supportsCountry: (c) => !BLOCKED_COUNTRIES[id].includes(c.trim().toUpperCase()),
    startOnboarding: async () => refuse(id, needs),
    createPayout: async () => refuse(id, needs),
  };
}

export const RAILS: Record<RailId, PayoutRail> = {
  payoneer: stub("payoneer", "Payoneer", "default", "a Payoneer business account with the Mass Payouts API, API credentials in Vault, a payee onboarding flow and a payout-status webhook"),
  wise: stub("wise", "Wise", "secondary", "a Wise Business account with API access, a personal-token or OAuth client in Vault, recipient creation and a transfer-status webhook"),
  manual: {
    ...stub("manual", "Manual payout", "fallback", "no provider; an AUCTUM admin reviews the payee, then pays by hand outside the app"),
    // the manual rail needs no provider account; Phase 5 adds an admin payout ledger for it
    startOnboarding: async () => ({ ok: false, code: "not_live", message: "manual: an AUCTUM admin reviews this payee. Nothing to connect." }),
    createPayout: async () => refuse("manual", "", true),
  },
};

export const DEFAULT_RAIL_ID: RailId = "payoneer";
/** Fallback order when a rail cannot serve a country. */
export const RAIL_ORDER: readonly RailId[] = ["payoneer", "wise", "manual"];

export const railList = (): PayoutRail[] => RAIL_ORDER.map((id) => RAILS[id]);
export const getRail = (id: RailId): PayoutRail => RAILS[id];

/** The first rail in the fallback order, starting at the preferred one, that serves the country. Manual always does. */
export function pickRail(country: string, preferred: RailId = DEFAULT_RAIL_ID): PayoutRail {
  const order = [preferred, ...RAIL_ORDER.filter((r) => r !== preferred)];
  for (const id of order) if (RAILS[id].supportsCountry(country)) return RAILS[id];
  return RAILS.manual;
}
