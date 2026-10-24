/**
 * AUCTUM platform referrals (Sales Funnel Phase 2). Pure helpers; the database owns attribution and credit
 * (supabase/migrations/20261128000000_partner_program.sql). The shop customer-referral program keeps `?ref=`;
 * platform partner links use `?via=` so the two never collide.
 */
export const PARTNER_PARAM = "via";
export const PARTNER_STORAGE_KEY = "auctum.via";
/** Keep a captured code this long before dropping it (attribution window for an unclaimed click). */
export const PARTNER_WINDOW_DAYS = 30;

/** Shown beside every partner/referral link (disclosure). */
export const REFERRAL_DISCLOSURE = "Referral link — if someone subscribes to a paid AUCTUM plan through it, you may receive AUCTUM plan credit. Tell people when you share it.";

export function normalizeCode(raw: string | null | undefined): string | null {
  const c = (raw ?? "").trim().toUpperCase();
  return /^[A-Z0-9]{6,12}$/.test(c) ? c : null;
}

export function partnerLink(origin: string, code: string, path = "/"): string {
  const u = new URL(path, origin);
  u.searchParams.set(PARTNER_PARAM, code);
  return u.toString();
}

export interface StoredCode { code: string; at: number; path: string }

/** Read `?via=` from a URL; returns what to store, or null. First click wins over later ones within the window. */
export function captureFromUrl(href: string, existing: StoredCode | null, now: number): StoredCode | null {
  const u = new URL(href);
  const code = normalizeCode(u.searchParams.get(PARTNER_PARAM));
  if (existing && fresh(existing, now)) return null;
  return code ? { code, at: now, path: u.pathname } : null;
}

export function fresh(s: StoredCode, now: number): boolean {
  return now - s.at <= PARTNER_WINDOW_DAYS * 86_400_000;
}

/** Reward copy — never names a rate unless the program setting holds one. */
export function rewardLabel(rewardCents: number | null | undefined, fmt: (c: number) => string): string {
  return rewardCents && rewardCents > 0
    ? `${fmt(rewardCents)} plan credit per referred member's first paid plan`
    : "Reward amount not yet announced — referrals are tracked now and credited once the program terms are set.";
}

export interface PartnerSummary { code: string | null; pending: number; qualified: number; credit_cents: number; reward_credit_cents: number | null }
