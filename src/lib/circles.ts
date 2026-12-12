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

/* ---------------------------------------------------------------- phase 2 · house box */
export const BOX_PICKUP_WINDOW_DAYS = 14;
export const BOX_ONTIME_TARGET_PCT = 90;
export const BOX_SHIP_FEE_MAX_CENTS = 2500;
export const BOX_MAX_ITEMS = 4;
export const PICKUP_CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;
export const PICKUP_QR_PREFIX = "AUCTUM-BOX:";

export type ShipmentStatus = "pickup_ready" | "picked_up" | "ship_requested" | "ship_paid" | "shipped" | "delivered" | "missed" | "canceled";
export const SHIPMENT_LABEL: Record<ShipmentStatus, string> = {
  pickup_ready: "Ready for pickup",
  picked_up: "Picked up",
  ship_requested: "Shipping requested, pay to confirm",
  ship_paid: "Shipping paid, packing",
  shipped: "Shipped",
  delivered: "Delivered",
  missed: "Missed",
  canceled: "Canceled",
};

/** First day of the month, as YYYY-MM-DD (the box's month key). */
export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

/** Pickup due date: opens + window days, as YYYY-MM-DD. */
export function pickupDueOn(opensOn: string, windowDays = BOX_PICKUP_WINDOW_DAYS): string {
  const d = new Date(`${opensOn}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + windowDays);
  return d.toISOString().slice(0, 10);
}

/** What staff type or scan: accepts "abc 234", "AUCTUM-BOX:ABC234" etc. Mirrors box_confirm_pickup. */
export function normalizePickupCode(raw: string | null | undefined): string {
  const up = (raw ?? "").trim().toUpperCase().replace(/^AUCTUM-BOX:/, "");
  return up.replace(/[^A-Z0-9]/g, "");
}
export const isPickupCode = (code: string) => PICKUP_CODE_RE.test(code);
export const pickupQrPayload = (code: string) => `${PICKUP_QR_PREFIX}${code}`;

export interface SlotForStats { method: "pickup" | "ship"; status: ShipmentStatus; picked_up_at: string | null; pickup_due_on: string }
export interface OntimeStats { eligible: number; on_time: number; late: number; missed: number; pct: number | null }

/** On-time pickup rate. Mirrors SQL box_ontime_stats: pickup slots that are collected or past due. */
export function ontimeStats(slots: SlotForStats[], today: string): OntimeStats {
  const s = slots.filter((x) => x.method === "pickup" && x.status !== "canceled" && (x.picked_up_at != null || x.pickup_due_on < today));
  const onTime = s.filter((x) => x.picked_up_at != null && x.picked_up_at.slice(0, 10) <= x.pickup_due_on).length;
  const late = s.filter((x) => x.picked_up_at != null && x.picked_up_at.slice(0, 10) > x.pickup_due_on).length;
  return { eligible: s.length, on_time: onTime, late, missed: s.length - onTime - late, pct: s.length ? Math.round((1000 * onTime) / s.length) / 10 : null };
}
export const meetsOntimeTarget = (pct: number | null, target = BOX_ONTIME_TARGET_PCT) => pct != null && pct >= target;

export interface ShipTo { name: string; line1: string; line2?: string; city: string; region?: string; postal: string; country?: string }
/** Same minimum as box_request_shipping. */
export function shipToProblem(a: Partial<ShipTo>): string | null {
  if ((a.name ?? "").trim().length < 2 || (a.line1 ?? "").trim().length < 3 || (a.city ?? "").trim().length < 2 || (a.postal ?? "").trim().length < 3) {
    return "Add a name, street, city and postal code.";
  }
  return null;
}

export interface BoxItem { source: "product" | "menu_item" | "recipe" | "custom"; ref_id?: string | null; name: string; grams?: number }
export function boxItemsProblem(items: BoxItem[]): string | null {
  if (items.length < 1 || items.length > BOX_MAX_ITEMS) return `A box holds 1 to ${BOX_MAX_ITEMS} coffees.`;
  if (items.some((i) => i.name.trim().length < 2 || i.name.trim().length > 80)) return "Each coffee needs a name.";
  return null;
}
export function shipFeeProblem(cents: number | null, max = BOX_SHIP_FEE_MAX_CENTS): string | null {
  if (cents == null) return null;
  if (!Number.isInteger(cents) || cents < 100) return "Shipping fee must be at least $1.";
  if (cents > max) return `Shipping fee is capped at ${(max / 100).toFixed(2)} USD.`;
  return null;
}
