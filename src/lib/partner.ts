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
export const REFERRAL_DISCLOSURE = "Referral link — if someone subscribes to a paid AUCTUM plan through it, you receive AUCTUM plan credit and they get a first-month discount. Tell people when you share it.";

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

export interface PartnerTerms {
  reward_mode: "one_month_plan" | "fixed";
  reward_credit_cents: number | null;
  reward_cap_cents: number | null;
  max_credited_per_year: number | null;
  qualify_after_paid_invoices: number;
  referee_discount_pct: number | null;
  referee_discount_months: number;
}

/** Approved program terms (2026-10-24). Mirrors the seed row in the migration; the database row is authoritative. */
export const DEFAULT_TERMS: PartnerTerms = {
  reward_mode: "one_month_plan",
  reward_credit_cents: null,
  reward_cap_cents: 39_900,
  max_credited_per_year: 12,
  qualify_after_paid_invoices: 2,
  referee_discount_pct: 15,
  referee_discount_months: 1,
};

/** Credit for one qualified referral — mirrors public.partner_reward_cents(). null = nothing credited. */
export function rewardCents(t: PartnerTerms, planCents: number, quantity: number, creditedThisYear: number): number | null {
  if (t.max_credited_per_year != null && creditedThisYear >= t.max_credited_per_year) return null;
  if (t.reward_mode === "fixed") return t.reward_credit_cents && t.reward_credit_cents > 0 ? t.reward_credit_cents : null;
  if (!(planCents > 0)) return null;
  const amt = planCents * Math.max(1, Math.floor(quantity || 1));
  return t.reward_cap_cents != null ? Math.min(amt, t.reward_cap_cents) : amt;
}

const ordinal = (n: number) => (n === 1 ? "first" : n === 2 ? "second" : n === 3 ? "third" : `${n}th`);

/** Reward copy — states exactly the configured terms; never names a rate the settings don't hold. */
export function rewardLabel(t: PartnerTerms | null | undefined, fmt: (c: number) => string): string {
  if (!t) return "Reward terms loading…";
  const base =
    t.reward_mode === "fixed"
      ? t.reward_credit_cents ? `${fmt(t.reward_credit_cents)} AUCTUM plan credit` : null
      : "AUCTUM plan credit equal to one month of the referred account's plan (per-location shop plans count each location)";
  if (!base) return "Reward amount not yet announced — referrals are tracked now and credited once the program terms are set.";
  const parts = [`${base}, credited after their ${ordinal(t.qualify_after_paid_invoices)} paid invoice`];
  if (t.reward_cap_cents) parts.push(`capped at ${fmt(t.reward_cap_cents)} per referral`);
  if (t.max_credited_per_year) parts.push(`up to ${t.max_credited_per_year} credited referrals per calendar year`);
  let out = parts.join("; ") + ".";
  if (t.referee_discount_pct)
    out += ` The account you refer gets ${t.referee_discount_pct}% off its ${t.referee_discount_months > 1 ? `first ${t.referee_discount_months} months` : "first month"}.`;
  return out;
}

export interface PartnerSummary { code: string | null; pending: number; qualified: number; credit_cents: number; credited_this_year: number; terms: PartnerTerms | null }
