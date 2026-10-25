/**
 * Cupper Pro Shop Circles, Phase 1. Pure helpers; the database owns membership, attribution and credit
 * (supabase/migrations/20261130000000_circles_phase1.sql). Circles are run by a shop location or a roaster org
 * under the same rules. Circle links are /c/:slug (no query param, so they never collide with ?ref= or ?via=).
 */
export type CircleOwnerType = "shop_location" | "roaster_org";
export type CircleRole = "cupper" | "observer";

export const CIRCLE_TERMS_VERSION = "2026-10-25";
export const SWITCH_COOLDOWN_DAYS = 90;
export const CIRCLE_REWARD_CENTS = 1900;
export const CIRCLE_QUALIFY_AFTER_INVOICES = 2;
export const CIRCLE_REFEREE_DISCOUNT_PCT = 15;
const DAY = 86_400_000;

/** Shown and accepted at join (approved safeguard: disclose the 90-day switch rule and refund terms). */
export const CIRCLE_JOIN_DISCLOSURE =
  `You can belong to one home circle at a time and switch to another circle once every ${SWITCH_COOLDOWN_DAYS} days. ` +
  "Joining is free. Cupper Pro is $19/month, billed by AUCTUM; you can cancel any time from your account and keep access " +
  "until the end of the paid month (no partial-month refunds). If you joined through a circle link, the circle's shop or " +
  `roaster earns AUCTUM plan credit when you subscribe, and you get ${CIRCLE_REFEREE_DISCOUNT_PCT}% off your first month.`;

/** Shown beside the owner's shareable link. */
export const CIRCLE_SHARE_DISCLOSURE =
  `Circle link: when someone joins through it and pays for their ${CIRCLE_QUALIFY_AFTER_INVOICES === 2 ? "second" : `${CIRCLE_QUALIFY_AFTER_INVOICES}th`} ` +
  "month of Cupper Pro, you receive $19 AUCTUM plan credit applied to your bill, and they get 15% off their first month. Tell people when you share it.";

export function normalizeSlug(raw: string | null | undefined): string | null {
  const s = (raw ?? "").trim().toLowerCase();
  return /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(s) ? s : null;
}

export function slugFromName(name: string): string {
  return name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/g, "");
}

export function circleLink(origin: string, slug: string): string {
  return new URL(`/c/${slug}`, origin).toString();
}

export function ownerTypeFor(persona: string | null | undefined): CircleOwnerType | null {
  return persona === "shop" ? "shop_location" : persona === "roaster" ? "roaster_org" : null;
}

/** Mirrors public.circle_role(): only certified cuppers submit official scores. */
export function roleFor(certified: boolean): CircleRole {
  return certified ? "cupper" : "observer";
}

export const ROLE_LABEL: Record<CircleRole, string> = {
  cupper: "Certified cupper · official scores",
  observer: "Observer · taster notes (not official scores)",
};

/** Mirrors circle_join's cooldown: the next switch is allowed this many days after the latest join. */
export function nextSwitchAt(lastJoinedAt: number | null, cooldownDays = SWITCH_COOLDOWN_DAYS): number | null {
  return lastJoinedAt == null ? null : lastJoinedAt + cooldownDays * DAY;
}

export function canSwitch(lastJoinedAt: number | null, now: number, cooldownDays = SWITCH_COOLDOWN_DAYS): boolean {
  const n = nextSwitchAt(lastJoinedAt, cooldownDays);
  return n == null || now >= n;
}

export interface ReferralInput {
  status: "pending" | "qualified" | "void";
  review: "clear" | "held" | "released" | "void";
  paidInvoices: number;
}

/** Mirrors the circle branch of public.partner_qualify(): $19 fixed, no yearly cap, held while flagged. */
export function circleCredit(r: ReferralInput): { cents: number; status: "credited" | "held" } | null {
  if (r.status === "void" || r.review === "void") return null;
  if (r.paidInvoices < CIRCLE_QUALIFY_AFTER_INVOICES) return null;
  return { cents: CIRCLE_REWARD_CENTS, status: r.review === "held" ? "held" : "credited" };
}

/** Bill-only at launch: credit offsets the owner's AUCTUM bill and never exceeds it; cash payouts arrive in phase 4. */
export function applyCreditToBill(creditCents: number, billCents: number): { applied: number; carried: number } {
  const c = Math.max(0, Math.floor(creditCents));
  const b = Math.max(0, Math.floor(billCents));
  const applied = Math.min(c, b);
  return { applied, carried: c - applied };
}

export const FLAG_LABEL: Record<string, string> = {
  staff_self_referral: "Circle staff referred themselves",
  duplicate_card: "Card already used by another referred member",
  duplicate_household: "Household already referred",
};
