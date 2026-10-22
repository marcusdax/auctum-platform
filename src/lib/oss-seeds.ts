/**
 * Seed rows for the OSS-pattern tables (supabase/migrations/20261020_oss_patterns.sql).
 *
 * Single source of truth: the migration's INSERTs are generated from this file
 * (scripts/gen-migration-seeds.mjs), and the hybrid store seeds its local
 * mirror from the same rows — so LOCAL and LIVE start identical.
 *
 * These are demonstration records for the seeded tenants (The Ledger Café,
 * Meridian Roast Works, the four seeded farms). They are labelled as such in
 * the UI; none of them is presented as market evidence.
 */

export const SHOP_ID = "38dca6a2-3f37-45ba-8b1b-25204000a844"; // The Ledger Café
export const ROASTER_ID = "60571efd-373b-44df-8997-3862b0508a36"; // Meridian Roast Works
export const FARMER_TOI = "f116c86c-2894-4cb9-804e-4f4d5f0ee604";
export const FARMER_HIEU = "8eea27dd-ed2f-477b-b674-0ee89897835b";
export const FARMER_HANA = "efe7a064-35ea-41d4-9bae-1c1aa0e8a356";
export const FARMER_MIGUEL = "c1827f0e-8cde-4a61-ad63-6d4fa705c32a";

export const MENU = {
  ESP: "55fb8610-01a0-456e-9a22-6c911453138b",
  FLT: "c5f68faa-4ece-48ae-aec1-227ff258abaa",
  POU: "3189e07a-bd9d-4226-ab87-1a76d86613ea",
  BAG7: "85fbbf59-a242-48ba-ab51-3dfac916cbbe",
  BAG21: "10f06967-2d4c-4781-955b-f0a4782e7f96",
} as const;

export const LISTING = {
  ROBUSTA: "0b0c29cc-de8f-4f99-ba4f-47af9f38b279",
  JAVA: "67f71687-99ad-4213-9898-edc35b597005",
  LIBERICA_GB: "2358a49f-5ce4-4758-b343-57652552928b",
  CHERRY: "5413a392-2611-49ac-a215-917d38fc5486",
  FOUNDRY: "259e669c-f755-419c-9844-27cd167b4d3b",
} as const;

export const LOT = {
  ROBUSTA: "9011aaf1-c859-48cc-880c-0b04d31b294b",
  JAVA: "368caa63-f24f-46dd-8431-f06d23e2d4ad",
  LIBERICA: "19605ade-aae9-46b1-b619-f51d5f7ef86c",
  LUNA: "10e3a60e-bb93-4324-8f72-5868e81b6c8e",
} as const;

/** Deterministic seed UUID: a0000000-0000-4000-8000-<table nibble><n>. */
const sid = (t: number, n: number) => `a0000000-0000-4000-8000-${t.toString(16).padStart(4, "0")}${n.toString(16).padStart(8, "0")}`;

/* ---------- Odoo / OSPOS — sales lines (menu-mix source) ---------- */
export interface PosSale { id: string; shop_id: string; menu_item_id: string; qty: number; unit_price: number; sold_at: string; ticket: string | null }
const WEEKS = ["2026-09-28T17:00:00Z", "2026-10-05T17:00:00Z", "2026-10-12T17:00:00Z", "2026-10-19T17:00:00Z"];
const WEEKLY: [string, number, number[]][] = [
  [MENU.ESP, 4.5, [62, 58, 66, 61]],
  [MENU.FLT, 5.5, [88, 92, 85, 90]],
  [MENU.POU, 7.0, [21, 19, 24, 22]],
  [MENU.BAG7, 24.0, [9, 11, 8, 10]],
  [MENU.BAG21, 22.0, [4, 3, 5, 4]],
];
export const SEED_POS_SALES: PosSale[] = WEEKLY.flatMap(([item, price, qs], i) =>
  qs.map((qty, w) => ({ id: sid(1, i * 10 + w), shop_id: SHOP_ID, menu_item_id: item, qty, unit_price: price, sold_at: WEEKS[w], ticket: `SEED-W${w + 1}` }))
);

/* ---------- recipe costing (plate/cup costing) ---------- */
export interface RecipeLine { id: string; menu_item_id: string; ingredient: string; qty: number; unit: string; unit_cost: number }
const rl = (n: number, item: string, ingredient: string, qty: number, unit: string, unit_cost: number): RecipeLine => ({ id: sid(2, n), menu_item_id: item, ingredient, qty, unit, unit_cost });
export const SEED_RECIPE_LINES: RecipeLine[] = [
  rl(1, MENU.ESP, "Roasted coffee · LOT 26-014 Robusta", 18, "g", 0.04),
  rl(2, MENU.ESP, "Cup 8oz + lid", 1, "ea", 0.14),
  rl(3, MENU.ESP, "Filtered water + wear", 1, "ea", 0.03),
  rl(4, MENU.FLT, "Roasted coffee · LOT 26-014 Robusta", 18, "g", 0.04),
  rl(5, MENU.FLT, "Whole milk", 150, "ml", 0.0018),
  rl(6, MENU.FLT, "Cup 8oz + lid", 1, "ea", 0.14),
  rl(7, MENU.POU, "Roasted coffee · LOT 26-007 Java Arabica", 20, "g", 0.085),
  rl(8, MENU.POU, "Paper filter", 1, "ea", 0.09),
  rl(9, MENU.POU, "Cup 12oz + lid", 1, "ea", 0.14),
  rl(10, MENU.BAG7, "Roasted coffee · LOT 26-007 Java Arabica", 250, "g", 0.036),
  rl(11, MENU.BAG7, "Valve bag", 1, "ea", 0.55),
  rl(12, MENU.BAG7, "QR story label", 1, "ea", 0.15),
  rl(13, MENU.BAG21, "Roasted coffee · LOT 26-021 Liberica", 250, "g", 0.03),
  rl(14, MENU.BAG21, "Valve bag", 1, "ea", 0.55),
  rl(15, MENU.BAG21, "QR story label", 1, "ea", 0.15),
];

/* ---------- Odoo stock moves ---------- */
export interface InventoryMove { id: string; shop_id: string; sku: string; label: string; kind: "receive" | "sale" | "adjust" | "waste"; qty: number; unit: string; note: string | null; created_at: string }
const im = (n: number, sku: string, label: string, kind: InventoryMove["kind"], qty: number, unit: string, note: string | null, at: string): InventoryMove => ({ id: sid(3, n), shop_id: SHOP_ID, sku, label, kind, qty, unit, note, created_at: at });
export const SEED_INVENTORY_MOVES: InventoryMove[] = [
  im(1, "RC-26-014", "Roasted · LOT 26-014 Robusta", "receive", 12, "kg", "PO from Meridian Roast Works", "2026-10-01T15:00:00Z"),
  im(2, "RC-26-014", "Roasted · LOT 26-014 Robusta", "sale", -9.5, "kg", "Weeks 40–42 bar usage", "2026-10-15T23:00:00Z"),
  im(3, "RC-26-007", "Roasted · LOT 26-007 Java Arabica", "receive", 6, "kg", "PO from Meridian Roast Works", "2026-10-01T15:00:00Z"),
  im(4, "RC-26-007", "Roasted · LOT 26-007 Java Arabica", "sale", -3.2, "kg", "Pour-over usage", "2026-10-15T23:00:00Z"),
  im(5, "BAG-007", "Java Arabica 250g Retail Bag", "receive", 48, "ea", "Packed in-house", "2026-10-02T15:00:00Z"),
  im(6, "BAG-007", "Java Arabica 250g Retail Bag", "sale", -38, "ea", "Retail shelf", "2026-10-19T23:00:00Z"),
  im(7, "BAG-021", "96B Liberica 250g Retail Bag", "receive", 24, "ea", "Packed in-house", "2026-10-02T15:00:00Z"),
  im(8, "BAG-021", "96B Liberica 250g Retail Bag", "sale", -16, "ea", "Retail shelf", "2026-10-19T23:00:00Z"),
  im(9, "MILK-WH", "Whole milk", "receive", 60, "l", "Dairy delivery", "2026-10-13T12:00:00Z"),
  im(10, "MILK-WH", "Whole milk", "waste", -2, "l", "Expired — logged at close", "2026-10-18T23:00:00Z"),
];

/* ---------- listmonk — subscribers / campaigns ---------- */
export interface Subscriber { id: string; shop_id: string; email: string; name: string; status: "unconfirmed" | "confirmed" | "unsubscribed"; attribs: Record<string, string | number>; created_at: string; account_id?: string | null; confirm_sent_at?: string | null; confirmed_at?: string | null }
const sub = (n: number, name: string, email: string, status: Subscriber["status"], attribs: Subscriber["attribs"], at: string): Subscriber => ({ id: sid(4, n), shop_id: SHOP_ID, email, name, status, attribs, created_at: at });
export const SEED_SUBSCRIBERS: Subscriber[] = [
  sub(1, "Amara Okafor", "amara@example.com", "confirmed", { favorite: "Lạc Dương Pour-Over", visits: 14, spend: 212.5, last_visit: "2026-10-18" }, "2026-08-02T10:00:00Z"),
  sub(2, "Jonas Berg", "jonas@example.com", "confirmed", { favorite: "Cold-Front Flat White", visits: 9, spend: 96.0, last_visit: "2026-10-11" }, "2026-08-20T10:00:00Z"),
  sub(3, "Priya Nair", "priya@example.com", "confirmed", { favorite: "Cold-Front Robusta Espresso", visits: 4, spend: 31.5, last_visit: "2026-09-21" }, "2026-09-01T10:00:00Z"),
  sub(4, "Diego Ramos", "diego@example.com", "unconfirmed", { favorite: "Java Arabica 250g", visits: 1, spend: 24.0, last_visit: "2026-10-19" }, "2026-10-19T10:00:00Z"),
  sub(5, "Mei Tanaka", "mei@example.com", "confirmed", { favorite: "96B Liberica 250g", visits: 5, spend: 88.0, last_visit: "2026-07-30" }, "2026-06-14T10:00:00Z"),
  sub(6, "Sam Whitfield", "sam@example.com", "unsubscribed", { favorite: "Cold-Front Flat White", visits: 6, spend: 33.0, last_visit: "2026-08-04" }, "2026-05-10T10:00:00Z"),
];

export interface Campaign { id: string; shop_id: string; name: string; subject: string; body: string; segment: string; status: "draft" | "scheduled" | "sent"; send_at: string | null; sent_count: number; created_at: string }
export const SEED_CAMPAIGNS: Campaign[] = [
  {
    id: sid(5, 1), shop_id: SHOP_ID, name: "Lot arrival — 26-007", subject: "New on the bar: LOT 26-007 from Lạc Dương",
    body: "Hi {{ .Subscriber.name }},\n\nLOT 26-007 from the Vương family landed this week — washed, 36h fermentation, cup score 86. You usually take the {{ .Subscriber.attribs.favorite }}; this one pours at $7.00.\n\nScan the bag for the full receipt.\n\n— The Ledger Café",
    segment: "confirmed", status: "sent", send_at: "2026-10-14T14:00:00Z", sent_count: 4, created_at: "2026-10-13T10:00:00Z",
  },
  {
    id: sid(5, 2), shop_id: SHOP_ID, name: "Win-back — 30 days quiet", subject: "Your seat at the bar is still here",
    body: "Hi {{ .Subscriber.name }},\n\nIt has been a while since your last {{ .Subscriber.attribs.favorite }}. Show this email for a stamp on your card.\n\n— The Ledger Café",
    segment: "rfm:at_risk", status: "draft", send_at: null, sent_count: 0, created_at: "2026-10-19T10:00:00Z",
  },
];

export interface CampaignDelivery { id: string; campaign_id: string; subscriber_id: string; status: "queued" | "exported" | "sent" | "failed" | "suppressed"; opened_at: string | null; clicked_at: string | null; created_at: string; sent_at?: string | null }
export const SEED_DELIVERIES: CampaignDelivery[] = [1, 2, 3, 5].map((s, i) => ({
  id: sid(6, i + 1), campaign_id: sid(5, 1), subscriber_id: sid(4, s), status: "exported", opened_at: i < 3 ? "2026-10-14T18:00:00Z" : null, clicked_at: i < 1 ? "2026-10-14T18:05:00Z" : null, created_at: "2026-10-14T14:00:00Z",
}));

/* ---------- email queue + automation runs (server-side, no seeds) ---------- */
export interface EmailQueueRow { id: string; kind: "optin" | "campaign" | "automation" | "receipt" | "notification"; to_email: string; to_name: string; subject: string; status: "queued" | "sending" | "sent" | "failed" | "suppressed"; attempts: number; last_error: string | null; provider: string | null; campaign_id: string | null; subscriber_id: string | null; sent_at: string | null; opened_at: string | null; clicked_at: string | null; created_at: string }
export interface AutomationRun { id: string; automation_id: string; subscriber_id: string; step: number; status: "active" | "waiting" | "done" | "exited"; due_at: string; log: Array<Record<string, unknown>>; created_at: string }
export interface ContactPoints { id: string; subscriber_id: string; points: number; updated_at: string }

/* ---------- Mautic — automations + point rules ---------- */
export type AutoNode =
  | { kind: "send"; campaign_id: string }
  | { kind: "wait"; days: number }
  | { kind: "condition"; field: "visits" | "spend" | "points" | "opened"; op: ">=" | "<"; value: number }
  | { kind: "points"; delta: number };
export interface Automation { id: string; shop_id: string; name: string; trigger: "subscribed" | "first_visit" | "lapsed_30d" | "first_order" | "order_shipped"; nodes: AutoNode[]; active: boolean; created_at: string }
export const SEED_AUTOMATIONS: Automation[] = [
  {
    id: sid(7, 1), shop_id: SHOP_ID, name: "Welcome → regular", trigger: "subscribed", active: true, created_at: "2026-10-01T10:00:00Z",
    nodes: [{ kind: "wait", days: 3 }, { kind: "condition", field: "visits", op: ">=", value: 2 }, { kind: "points", delta: 10 }, { kind: "send", campaign_id: sid(5, 1) }],
  },
  {
    id: sid(7, 2), shop_id: SHOP_ID, name: "30-day win-back", trigger: "lapsed_30d", active: false, created_at: "2026-10-19T10:00:00Z",
    nodes: [{ kind: "send", campaign_id: sid(5, 2) }, { kind: "wait", days: 7 }, { kind: "condition", field: "opened", op: ">=", value: 1 }, { kind: "points", delta: 5 }],
  },
];

export interface ScoreRule { id: string; shop_id: string; event: string; points: number }
export const SEED_SCORE_RULES: ScoreRule[] = [
  ["visit", 2], ["purchase", 5], ["email_open", 1], ["email_click", 3], ["review", 10], ["referral_converted", 15],
].map(([event, points], i) => ({ id: sid(8, i + 1), shop_id: SHOP_ID, event: event as string, points: points as number }));

/* ---------- Twenty / Krayin — CRM ---------- */
export type CrmStage = "lead" | "first_visit" | "regular" | "customer" | "advocate" | "wholesale_lead";
export interface CrmContact { id: string; shop_id: string; name: string; phone: string | null; email: string | null; stage: CrmStage; last_activity_at: string; created_at: string; attribs?: Record<string, unknown>; company?: string | null; account_id?: string | null }
const cc = (n: number, name: string, phone: string | null, email: string | null, stage: CrmStage, last: string): CrmContact => ({ id: sid(9, n), shop_id: SHOP_ID, name, phone, email, stage, last_activity_at: last, created_at: "2026-08-01T10:00:00Z" });
export const SEED_CRM_CONTACTS: CrmContact[] = [
  cc(1, "Amara Okafor", "+44 7700 900111", "amara@example.com", "advocate", "2026-10-18T09:10:00Z"),
  cc(2, "Jonas Berg", "+47 400 00 222", "jonas@example.com", "regular", "2026-10-11T08:40:00Z"),
  cc(3, "Priya Nair", "+1 718 555 0133", "priya@example.com", "regular", "2026-09-21T16:00:00Z"),
  cc(4, "Diego Ramos", "+1 718 555 0144", "diego@example.com", "first_visit", "2026-10-19T12:30:00Z"),
  cc(5, "Halcyon Office Pantry", "+1 212 555 0155", "ops@example.com", "wholesale_lead", "2026-10-02T15:00:00Z"),
];
export interface CrmActivity { id: string; contact_id: string; kind: "note" | "visit" | "email" | "task"; body: string; created_at: string }
export const SEED_CRM_ACTIVITIES: CrmActivity[] = [
  { id: sid(10, 1), contact_id: sid(9, 1), kind: "visit", body: "Pour-over, asked about LOT 26-007 altitude.", created_at: "2026-10-18T09:10:00Z" },
  { id: sid(10, 2), contact_id: sid(9, 1), kind: "note", body: "Left a 5★ review; candidate for the cupping night.", created_at: "2026-10-18T09:20:00Z" },
  { id: sid(10, 3), contact_id: sid(9, 5), kind: "task", body: "Send wholesale price list for 6 kg/month.", created_at: "2026-10-02T15:00:00Z" },
  { id: sid(10, 4), contact_id: sid(9, 4), kind: "visit", body: "First visit — bought a Java Arabica bag.", created_at: "2026-10-19T12:30:00Z" },
];
/** Krayin-style per-stage rotting window (days without activity → flag). */
export const STAGE_ROTTING_DAYS: Record<CrmStage, number> = { lead: 3, first_visit: 14, regular: 21, customer: 30, advocate: 30, wholesale_lead: 10 };

/* ---------- punch cards (phone identity + one-time nonce) ---------- */
export interface LoyaltyCard { id: string; shop_id: string; phone: string; holder: string; stamps: number; reward_threshold: number; rewards_issued: number; created_at: string }
export const SEED_LOYALTY_CARDS: LoyaltyCard[] = [
  { id: sid(11, 1), shop_id: SHOP_ID, phone: "+1 718 555 0133", holder: "Priya Nair", stamps: 7, reward_threshold: 9, rewards_issued: 1, created_at: "2026-09-01T10:00:00Z" },
  { id: sid(11, 2), shop_id: SHOP_ID, phone: "+47 400 00 222", holder: "Jonas Berg", stamps: 3, reward_threshold: 9, rewards_issued: 0, created_at: "2026-08-20T10:00:00Z" },
];
export interface StampEvent { id: string; card_id: string; delta: number; staff: string; nonce: string; created_at: string }
export const SEED_STAMP_EVENTS: StampEvent[] = [
  { id: sid(12, 1), card_id: sid(11, 1), delta: 1, staff: "bar-1", nonce: "seed-n1", created_at: "2026-09-21T16:00:00Z" },
  { id: sid(12, 2), card_id: sid(11, 2), delta: 1, staff: "bar-1", nonce: "seed-n2", created_at: "2026-10-11T08:40:00Z" },
];

/* ---------- refref — referrals ---------- */
export interface ReferralCode { id: string; shop_id: string; referrer_name: string; referrer_phone: string; code: string; created_at: string }
export const SEED_REFERRAL_CODES: ReferralCode[] = [
  { id: sid(13, 1), shop_id: SHOP_ID, referrer_name: "Amara Okafor", referrer_phone: "+44 7700 900111", code: "LEDGER-AMARA", created_at: "2026-09-10T10:00:00Z" },
];
export interface ReferralEvent { id: string; code_id: string; referee_name: string; referee_phone: string; converted_at: string | null; reward_issued: boolean; created_at: string; source?: "staff" | "link"; landing_path?: string | null }
export const SEED_REFERRAL_EVENTS: ReferralEvent[] = [
  { id: sid(14, 1), code_id: sid(13, 1), referee_name: "Diego Ramos", referee_phone: "+1 718 555 0144", converted_at: "2026-10-19T12:30:00Z", reward_issued: true, created_at: "2026-10-19T12:00:00Z" },
];

/* ---------- HumHub — spaces ---------- */
export interface Space { id: string; slug: string; name: string; owner_profile_id: string; persona_scope: "all" | "trade" | "farmer"; description: string; created_at: string }
export const SEED_SPACES: Space[] = [
  { id: sid(15, 1), slug: "vuong-family-farm", name: "Vương Family Farm", owner_profile_id: FARMER_HIEU, persona_scope: "all", description: "Harvest notes, drying-bed photos and lot releases from Lạc Dương (1,360–1,520 masl).", created_at: "2026-08-01T10:00:00Z" },
  { id: sid(15, 2), slug: "dak-lak-robusta-circle", name: "Đắk Lắk Fine Robusta Circle", owner_profile_id: FARMER_TOI, persona_scope: "trade", description: "Producers and roasters working Fine Robusta — protocols, cup scores, cherry pools.", created_at: "2026-08-05T10:00:00Z" },
  { id: sid(15, 3), slug: "meridian-roast-works", name: "Meridian Roast Works", owner_profile_id: ROASTER_ID, persona_scope: "all", description: "Roast-curve releases, cupping-table results and wholesale availability.", created_at: "2026-08-10T10:00:00Z" },
  { id: sid(15, 4), slug: "producer-knowledge-bank", name: "Producer Knowledge Bank", owner_profile_id: FARMER_HANA, persona_scope: "farmer", description: "Farmer-only: drying, moisture, fermentation logs. Vietnamese-first.", created_at: "2026-08-12T10:00:00Z" },
];
export interface SpaceMember { id: string; space_id: string; member_label: string; role: "owner" | "member"; created_at: string }
export const SEED_SPACE_MEMBERS: SpaceMember[] = [
  { id: sid(16, 1), space_id: sid(15, 1), member_label: "Hiếu Vương", role: "owner", created_at: "2026-08-01T10:00:00Z" },
  { id: sid(16, 2), space_id: sid(15, 1), member_label: "Meridian Roast Works", role: "member", created_at: "2026-08-03T10:00:00Z" },
  { id: sid(16, 3), space_id: sid(15, 1), member_label: "Amara Okafor", role: "member", created_at: "2026-09-03T10:00:00Z" },
  { id: sid(16, 4), space_id: sid(15, 2), member_label: "Tôi Nguyễn", role: "owner", created_at: "2026-08-05T10:00:00Z" },
  { id: sid(16, 5), space_id: sid(15, 2), member_label: "Kilo Coffee Roasters", role: "member", created_at: "2026-08-15T10:00:00Z" },
  { id: sid(16, 6), space_id: sid(15, 3), member_label: "Meridian Roast Works", role: "owner", created_at: "2026-08-10T10:00:00Z" },
  { id: sid(16, 7), space_id: sid(15, 4), member_label: "Hana Choi", role: "owner", created_at: "2026-08-12T10:00:00Z" },
  { id: sid(16, 8), space_id: sid(15, 4), member_label: "Tôi Nguyễn", role: "member", created_at: "2026-08-13T10:00:00Z" },
];
export interface SpacePost { id: string; space_id: string; author_label: string; body: string; created_at: string }
export const SEED_SPACE_POSTS: SpacePost[] = [
  { id: sid(17, 1), space_id: sid(15, 1), author_label: "Hiếu Vương", body: "Raised beds turned at 06:00. Moisture 11.2% on bed 3 — bagging tomorrow.", created_at: "2026-10-17T23:00:00Z" },
  { id: sid(17, 2), space_id: sid(15, 1), author_label: "Meridian Roast Works", body: "LOT 26-007 roast v2 is chained — DTR 21.4%. Cupping notes on the receipt.", created_at: "2026-10-18T18:00:00Z" },
  { id: sid(17, 3), space_id: sid(15, 2), author_label: "Tôi Nguyễn", body: "Cherry pool for the Dec window is at 2,650 / 4,000 kg. Brix floor 22.", created_at: "2026-10-16T03:00:00Z" },
  { id: sid(17, 4), space_id: sid(15, 4), author_label: "Hana Choi", body: "Sealed-tank naturals: hold pH above 4.0 past hour 60 or the lot goes vinegar.", created_at: "2026-10-12T03:00:00Z" },
];

/* ---------- Open Food Network / Foodsoft — order cycles + shared ledger ---------- */
export interface OrderCycle { id: string; name: string; coordinator_label: string; listing_ids: string[]; opens_at: string; closes_at: string; status: "upcoming" | "open" | "closed" | "finalized"; created_at: string; fee_pct?: number; fee_flat_usd?: number; account_id?: string | null }
export const SEED_ORDER_CYCLES: OrderCycle[] = [
  { id: sid(18, 1), name: "Nov green-coffee window", coordinator_label: "Meridian Roast Works", listing_ids: [LISTING.LIBERICA_GB, LISTING.ROBUSTA], opens_at: "2026-10-15T00:00:00Z", closes_at: "2026-11-05T23:59:00Z", status: "open", created_at: "2026-10-10T10:00:00Z" },
  { id: sid(18, 2), name: "Dec cherry pool — Đắk Lắk", coordinator_label: "Tôi Nguyễn", listing_ids: [LISTING.CHERRY], opens_at: "2026-11-10T00:00:00Z", closes_at: "2026-12-20T23:59:00Z", status: "upcoming", created_at: "2026-10-10T10:00:00Z" },
  { id: sid(18, 3), name: "Oct Java Arabica split", coordinator_label: "Kilo Coffee Roasters", listing_ids: [LISTING.JAVA], opens_at: "2026-09-20T00:00:00Z", closes_at: "2026-10-10T23:59:00Z", status: "finalized", created_at: "2026-09-15T10:00:00Z" },
];
export interface CycleLedgerEntry { id: string; cycle_id: string; member_label: string; member_id?: string | null; kind: "charge" | "payment" | "adjustment"; amount_usd: number; memo: string; created_at: string }
export const SEED_CYCLE_LEDGER: CycleLedgerEntry[] = [
  { id: sid(19, 1), cycle_id: sid(18, 3), member_label: "Kilo Coffee Roasters", kind: "charge", amount_usd: 1056.0, memo: "60 kg × $17.60", created_at: "2026-10-11T10:00:00Z" },
  { id: sid(19, 2), cycle_id: sid(18, 3), member_label: "Meridian Roast Works", kind: "charge", amount_usd: 1056.0, memo: "60 kg × $17.60", created_at: "2026-10-11T10:00:00Z" },
  { id: sid(19, 3), cycle_id: sid(18, 3), member_label: "Kilo Coffee Roasters", kind: "payment", amount_usd: -1056.0, memo: "Wire received", created_at: "2026-10-13T10:00:00Z" },
  { id: sid(19, 4), cycle_id: sid(18, 3), member_label: "Meridian Roast Works", kind: "payment", amount_usd: -600.0, memo: "Partial — balance due", created_at: "2026-10-14T10:00:00Z" },
];

/* ---------- Medusa — B2B price lists ---------- */
export interface PriceList { id: string; owner_id: string; name: string; customer_group: string; discount_pct: number; min_kg: number; active: boolean; created_at: string }
export const SEED_PRICE_LISTS: PriceList[] = [
  { id: sid(20, 1), owner_id: ROASTER_ID, name: "Wholesale — cafés", customer_group: "shop", discount_pct: 12, min_kg: 6, active: true, created_at: "2026-09-01T10:00:00Z" },
  { id: sid(20, 2), owner_id: ROASTER_ID, name: "Co-op members", customer_group: "cooperative", discount_pct: 18, min_kg: 30, active: true, created_at: "2026-09-01T10:00:00Z" },
  { id: sid(20, 3), owner_id: ROASTER_ID, name: "Retail list", customer_group: "consumer", discount_pct: 0, min_kg: 0, active: true, created_at: "2026-09-01T10:00:00Z" },
];

/* ---------- ERPNext — quality inspection + RFQ ---------- */
export interface QualityInspection { id: string; lot_id: string; inspector: string; moisture_pct: number; water_activity: number; defects_cat1: number; defects_cat2: number; screen_size: number; cup_score: number | null; verdict: "accepted" | "rejected" | "hold"; notes: string | null; created_at: string; received_kg?: number | null }
export const SEED_QUALITY_INSPECTIONS: QualityInspection[] = [
  { id: sid(21, 1), lot_id: LOT.JAVA, inspector: "Meridian QC", moisture_pct: 10.8, water_activity: 0.55, defects_cat1: 0, defects_cat2: 3, screen_size: 17, cup_score: 86, verdict: "accepted", notes: "Clean; stone fruit, cane.", created_at: "2026-10-03T10:00:00Z" },
  { id: sid(21, 2), lot_id: LOT.ROBUSTA, inspector: "Meridian QC", moisture_pct: 11.4, water_activity: 0.58, defects_cat1: 0, defects_cat2: 4, screen_size: 16, cup_score: 82.75, verdict: "accepted", notes: "Fine Robusta threshold met.", created_at: "2026-10-04T10:00:00Z" },
];
export interface Rfq { id: string; buyer_id: string; title: string; spec: string; qty_kg: number; needed_by: string; status: "open" | "awarded" | "closed"; awarded_quote_id: string | null; created_at: string }
export const SEED_RFQS: Rfq[] = [
  { id: sid(22, 1), buyer_id: ROASTER_ID, title: "Washed Arabica, 84+ for winter espresso", spec: "Washed · 84+ cup · ≤11.5% moisture · screen 16+", qty_kg: 240, needed_by: "2026-12-15", status: "open", awarded_quote_id: null, created_at: "2026-10-12T10:00:00Z" },
];
export interface RfqQuote { id: string; rfq_id: string; supplier_label: string; supplier_id: string | null; price_per_kg: number; lead_days: number; cup_score: number | null; verified_badges: number; created_at: string }
export const SEED_RFQ_QUOTES: RfqQuote[] = [
  { id: sid(23, 1), rfq_id: sid(22, 1), supplier_label: "Vương Family Farm", supplier_id: FARMER_HIEU, price_per_kg: 17.6, lead_days: 21, cup_score: 86, verified_badges: 5, created_at: "2026-10-13T10:00:00Z" },
  { id: sid(23, 2), rfq_id: sid(22, 1), supplier_label: "Finca Herrera", supplier_id: FARMER_MIGUEL, price_per_kg: 18.9, lead_days: 35, cup_score: 85, verified_badges: 3, created_at: "2026-10-14T10:00:00Z" },
];

/* ---------- Frappe LMS — certificates ---------- */
export interface Certificate { id: string; holder_label: string; course_id: string; course_title: string; score_pct: number; cert_hash: string; issued_at: string }
export const SEED_CERTIFICATES: Certificate[] = [];

/* ---------- farmOS — non-harvest logs ---------- */
export interface FarmLog { id: string; plot_id: string | null; owner_id: string; log_type: "input" | "observation" | "activity" | "maintenance"; name: string; quantity: number | null; unit: string | null; status: "done" | "pending"; timestamp: string; notes: string | null }
export const SEED_FARM_LOGS: FarmLog[] = [
  { id: sid(24, 1), plot_id: null, owner_id: FARMER_HIEU, log_type: "input", name: "Compost — coffee pulp, aged 90d", quantity: 1.2, unit: "t", status: "done", timestamp: "2026-09-02T01:00:00Z", notes: "Applied under canopy rows 1–14." },
  { id: sid(24, 2), plot_id: null, owner_id: FARMER_HIEU, log_type: "observation", name: "Leaf rust scouting", quantity: 2, unit: "% leaves", status: "done", timestamp: "2026-09-20T01:00:00Z", notes: "Below action threshold (5%)." },
  { id: sid(24, 3), plot_id: null, owner_id: FARMER_HIEU, log_type: "activity", name: "Selective picking — pass 2", quantity: null, unit: null, status: "pending", timestamp: "2026-10-28T01:00:00Z", notes: "Red-cherry only; Brix ≥ 22." },
];

/* ---------- Trillian — signed tree heads history ---------- */
export interface TreeHead { id: string; tree_size: number; root_hash: string; created_at: string; signature?: string | null; key_id?: string | null; signed_at?: string | null }
export const SEED_TREE_HEADS: TreeHead[] = [];

/* ---------- Google Business Profile import provenance (dedupe key) ---------- */
export interface ReviewSource { id: string; review_id: string; source: "google"; source_id: string; author: string; imported_at: string }
export const SEED_REVIEW_SOURCES: ReviewSource[] = [];

/** Table → seed registry (used by the migration generator). */
export const OSS_SEEDS: Record<string, { id: string }[]> = {
  pos_sales: SEED_POS_SALES,
  recipe_lines: SEED_RECIPE_LINES,
  inventory_moves: SEED_INVENTORY_MOVES,
  subscribers: SEED_SUBSCRIBERS,
  campaigns: SEED_CAMPAIGNS,
  campaign_deliveries: SEED_DELIVERIES,
  automations: SEED_AUTOMATIONS,
  score_rules: SEED_SCORE_RULES,
  crm_contacts: SEED_CRM_CONTACTS,
  crm_activities: SEED_CRM_ACTIVITIES,
  loyalty_cards: SEED_LOYALTY_CARDS,
  stamp_events: SEED_STAMP_EVENTS,
  referral_codes: SEED_REFERRAL_CODES,
  referral_events: SEED_REFERRAL_EVENTS,
  spaces: SEED_SPACES,
  space_members: SEED_SPACE_MEMBERS,
  space_posts: SEED_SPACE_POSTS,
  order_cycles: SEED_ORDER_CYCLES,
  cycle_ledger: SEED_CYCLE_LEDGER,
  price_lists: SEED_PRICE_LISTS,
  quality_inspections: SEED_QUALITY_INSPECTIONS,
  rfqs: SEED_RFQS,
  rfq_quotes: SEED_RFQ_QUOTES,
  certificates: SEED_CERTIFICATES,
  farm_logs: SEED_FARM_LOGS,
  tree_heads: SEED_TREE_HEADS,
  review_sources: SEED_REVIEW_SOURCES,
};
