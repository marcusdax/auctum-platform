/**
 * AUCTUM — bundled fallback content.
 * Every Supabase fetch degrades to these constants so pages never break.
 * Mirrors the realized proof points from design.md §8.
 */

export type PersonaTier = "farmer" | "roaster" | "shop" | "consumer" | "patron";
export type BadgeType = "origin" | "process" | "quality" | "logistics" | "story";
export type BadgeStatus = "verified" | "in_review" | "flagged";

export interface Profile {
  id: string;
  handle: string;
  display_name: string;
  persona_tier: PersonaTier;
  tier_rank: number;
  region: string;
  bio: string;
  /** seeded sample / demo-login profile (profiles.is_demo) — only admins receive these from the DB */
  is_demo?: boolean;
}

export interface Tool {
  id: string;
  slug: string;
  name: string;
  primitive: "feed" | "trust" | "biz" | "market" | "learn";
  owner_tier: PersonaTier;
  owner_rank: number;
}

export interface Lot {
  id: string;
  lot_code: string;
  name: string;
  producer: string;
  region: string;
  species: string;
  process: string;
  altitude: string;
  harvest_window: string;
  farmgate_per_lb: number | null;
  cup_score: number | null;
  hash: string;
  prev_hash: string;
}

export interface TrustBadge {
  id: string;
  lot_id: string;
  badge_type: BadgeType;
  status: BadgeStatus;
  hash: string;
  prev_hash: string;
  evidence: string;
}

export interface CuppingScore {
  id: string;
  lot_id: string;
  panelist: string;
  score: number;
  notes: string;
  scored_at: string;
}

export interface Review {
  id: string;
  subject_handle: string;
  author_handle: string;
  rating: number;
  body: string;
  verified_transaction: boolean;
}

export interface FeedPost {
  id: string;
  author_handle: string;
  persona_tier: PersonaTier;
  title: string;
  body: string;
  pillar: "community" | "small_business";
  created_at: string;
  /** live rows: feed_posts.content and feed_posts.media_url (a public image, e.g. a Marketing Studio poster) */
  content?: string;
  media_url?: string | null;
}

export interface Listing {
  id: string;
  kind: "lot" | "group_buy" | "cherry_bulk" | "custom_lot";
  lot_id: string | null;
  title: string;
  price_per_lb: number;
  quantity_lb: number;
  status: "open" | "closing" | "settled";
}

export interface Course {
  id: string;
  track: "A" | "B" | "C" | "D" | "E" | "F" | "G";
  slug: string;
  title: string;
  credential: string;
  lessons: number;
  pass_mark: number;
}

/* ---------------- Profiles ---------------- */

export const FALLBACK_PROFILES: Profile[] = [
  {
    id: "p-001",
    handle: "toi-nguyen",
    display_name: "Toi Nguyen",
    persona_tier: "farmer",
    tier_rank: 1,
    region: "Đắk Lắk, Central Highlands",
    bio: "Fine Robusta producer. First in the district to publish a farmgate ledger.",
  },
  {
    id: "p-002",
    handle: "vuong-family",
    display_name: "Hieu Vuong & the Vuong family",
    persona_tier: "farmer",
    tier_rank: 1,
    region: "Lạc Dương, Lâm Đồng — 1,360–1,520 masl",
    bio: "Java Arabica at altitude. Three generations, one ledger.",
  },
  {
    id: "p-003",
    handle: "hana-choi",
    display_name: "Hana Choi",
    persona_tier: "roaster",
    tier_rank: 2,
    region: "Đà Lạt, Lâm Đồng",
    bio: "Roaster-distiller. Liberica revival, trial lot 96B.",
  },
  {
    id: "p-004",
    handle: "meridian-bar",
    display_name: "The Meridian Bar",
    persona_tier: "shop",
    tier_rank: 3,
    region: "District 1, Ho Chi Minh City",
    bio: "A small bar with a big ledger. Every pour traces to a named lot.",
  },
];

/* ---------------- Tools (drives Biz grids + inheritance) ---------------- */

const farmerTools: [string, string][] = [
  ["agronomy-scorecard", "Agronomy Scorecard"],
  ["harvest-log", "Harvest Log"],
  ["cherry-price-board", "Cherry Price Board"],
  ["lot-verify", "Lot Verify"],
  ["floor-calculator", "Floor Calculator"],
  ["weather-ledger", "Weather Ledger"],
];
const roasterTools: [string, string][] = [
  ["roast-profile-ledger", "Roast Profile Ledger"],
  ["fermentation-protocol", "Fermentation Protocol"],
  ["cupping-panel", "Cupping Panel"],
  ["green-inventory", "Green Inventory"],
  ["sample-dispatch", "Sample Dispatch"],
  ["blend-composer", "Blend Composer"],
  ["defect-register", "Defect Register"],
  ["contracts-vault", "Contracts Vault"],
];
const shopTools: [string, string][] = [
  ["menu-engineering", "Menu Engineering"],
  ["pos-register", "POS Register"],
  ["margin-ledger", "Margin Ledger"],
  ["order-book", "Order Book"],
  ["license-vault", "License Vault"],
  ["recipe-cards", "Recipe Cards"],
  ["staff-rota", "Staff Rota"],
  ["waste-log", "Waste Log"],
  ["supplier-ledger", "Supplier Ledger"],
  ["cup-story-cards", "Cup Story Cards"],
  ["group-buy-desk", "Group Buy Desk"],
  ["shrinkage-audit", "Shrinkage Audit"],
];

export const FALLBACK_TOOLS: Tool[] = [
  ...farmerTools.map(([slug, name], i) => ({
    id: `t-f-${i}`,
    slug,
    name,
    primitive: "biz" as const,
    owner_tier: "farmer" as const,
    owner_rank: 1,
  })),
  ...roasterTools.map(([slug, name], i) => ({
    id: `t-r-${i}`,
    slug,
    name,
    primitive: "biz" as const,
    owner_tier: "roaster" as const,
    owner_rank: 2,
  })),
  ...shopTools.map(([slug, name], i) => ({
    id: `t-s-${i}`,
    slug,
    name,
    primitive: "biz" as const,
    owner_tier: "shop" as const,
    owner_rank: 3,
  })),
];

/* ---------------- Lots (the realized proof) ---------------- */

export const FALLBACK_LOTS: Lot[] = [
  {
    id: "lot-001",
    lot_code: "24-017",
    name: "Fine Robusta",
    producer: "Toi Nguyen",
    region: "Đắk Lắk",
    species: "Coffea canephora",
    process: "Washed, raised-bed dried",
    altitude: "520 masl",
    harvest_window: "NOV 2024 — JAN 2025",
    farmgate_per_lb: 5.7,
    cup_score: 82.75,
    hash: "9F3A…C21B",
    prev_hash: "7D04…A98E",
  },
  {
    id: "lot-002",
    lot_code: "24-031",
    name: "Java Arabica",
    producer: "Hieu Vuong & the Vuong family",
    region: "Lạc Dương, Lâm Đồng",
    species: "Coffea arabica",
    process: "Washed, 36h fermentation",
    altitude: "1,360–1,520 masl",
    harvest_window: "DEC 2024 — FEB 2025",
    farmgate_per_lb: 8.0,
    cup_score: 86,
    hash: "44BE…07F1",
    prev_hash: "9F3A…C21B",
  },
  {
    id: "lot-003",
    lot_code: "25-096B",
    name: "Liberica Revival",
    producer: "Hana Choi",
    region: "Đà Lạt, Lâm Đồng",
    species: "Coffea liberica",
    process: "Natural, trial protocol B",
    altitude: "1,480 masl",
    harvest_window: "IN TRIAL",
    farmgate_per_lb: null,
    cup_score: null,
    hash: "B702…55D9",
    prev_hash: "44BE…07F1",
  },
];

/* ---------------- Trust badges ---------------- */

const badgeTypes: BadgeType[] = ["origin", "process", "quality", "logistics", "story"];

export const FALLBACK_TRUST_BADGES: TrustBadge[] = [
  // Lot 24-017 — 5/5 verified (earns gold)
  ...badgeTypes.map((t, i) => ({
    id: `b-1-${t}`,
    lot_id: "lot-001",
    badge_type: t,
    status: "verified" as const,
    hash: `9F3A…C2${i}B`,
    prev_hash: i === 0 ? "7D04…A98E" : `9F3A…C2${i - 1}B`,
    evidence: [
      "GPS fix + harvest log, Đắk Lắk",
      "Fermentation protocol + temp log",
      "Q-grader scorecard ×3 panelists — 82.75",
      "Handoff photo + timestamp",
      "Published narrative, signed",
    ][i],
  })),
  // Lot 24-031 — 4 verified, 1 in review
  ...badgeTypes.map((t, i) => ({
    id: `b-2-${t}`,
    lot_id: "lot-002",
    badge_type: t,
    status: (i < 4 ? "verified" : "in_review") as BadgeStatus,
    hash: `44BE…07${i}1`,
    prev_hash: i === 0 ? "9F3A…C21B" : `44BE…07${i - 1}1`,
    evidence: [
      "GPS fix + harvest log, Lạc Dương 1,360–1,520 masl",
      "36h fermentation protocol + temp log",
      "Q-grader scorecard ×3 panelists — 86",
      "Handoff photo + timestamp",
      "Narrative in editorial review",
    ][i],
  })),
  // Lot 25-096B — trial: 2 verified, 3 in review
  ...badgeTypes.map((t, i) => ({
    id: `b-3-${t}`,
    lot_id: "lot-003",
    badge_type: t,
    status: (i < 2 ? "verified" : "in_review") as BadgeStatus,
    hash: `B702…55${i}9`,
    prev_hash: i === 0 ? "44BE…07F1" : `B702…55${i - 1}9`,
    evidence: [
      "GPS fix + plot registration, Đà Lạt",
      "Trial protocol B, logged",
      "Panel not yet convened",
      "Handoff pending",
      "Narrative pending",
    ][i],
  })),
];

/* ---------------- Cupping scores ---------------- */

export const FALLBACK_CUPPING_SCORES: CuppingScore[] = [
  { id: "c-1", lot_id: "lot-001", panelist: "Q-Grader L. Tran", score: 82.5, notes: "Dark cocoa, molasses, clean finish.", scored_at: "2025-02-11" },
  { id: "c-2", lot_id: "lot-001", panelist: "Q-Grader M. Pham", score: 83.0, notes: "Syrupy body, no phenolic defect.", scored_at: "2025-02-11" },
  { id: "c-3", lot_id: "lot-001", panelist: "Q-Grader A. Do", score: 82.75, notes: "Panel consensus: 82.75 CQI.", scored_at: "2025-02-12" },
  { id: "c-4", lot_id: "lot-002", panelist: "Q-Grader L. Tran", score: 86.0, notes: "Jasmine, stone fruit, black tea structure.", scored_at: "2025-03-02" },
  { id: "c-5", lot_id: "lot-002", panelist: "Q-Grader M. Pham", score: 86.0, notes: "Altitude shows. Long sweetness.", scored_at: "2025-03-02" },
];

/* ---------------- Reviews ---------------- */

export const FALLBACK_REVIEWS: Review[] = [
  {
    id: "r-1",
    subject_handle: "toi-nguyen",
    author_handle: "hana-choi",
    rating: 5,
    body: "The ledger matched the truck, the truck matched the sample, the sample matched the cup. Numbers before adjectives.",
    verified_transaction: true,
  },
  {
    id: "r-2",
    subject_handle: "vuong-family",
    author_handle: "meridian-bar",
    rating: 5,
    body: "Our guests scan the card at the table. The story is written down — that is why it sells.",
    verified_transaction: true,
  },
];

/* ---------------- Feed posts ---------------- */

export const FALLBACK_FEED_POSTS: FeedPost[] = [
  {
    id: "f-1",
    author_handle: "toi-nguyen",
    persona_tier: "farmer",
    title: "Farmgate $5.70/lb — posted, not promised",
    body: "The floor held at $3.00 when the C-market fell. The ledger entry is public. That is the whole post.",
    pillar: "community",
    created_at: "2025-02-14",
  },
  {
    id: "f-2",
    author_handle: "hana-choi",
    persona_tier: "roaster",
    title: "Liberica 96B — trial protocol, week 6",
    body: "Natural process, raised beds, 96-hour window. Two badges verified, three in review. We publish the protocol either way.",
    pillar: "community",
    created_at: "2025-03-05",
  },
  {
    id: "f-3",
    author_handle: "meridian-bar",
    persona_tier: "shop",
    title: "We inherited 14 tools. We use the margin ledger daily.",
    body: "Value compounds, it doesn't replace. The farmer's harvest log sits inside our order book.",
    pillar: "small_business",
    created_at: "2025-03-18",
  },
];

/* ---------------- Listings ---------------- */

export const FALLBACK_LISTINGS: Listing[] = [
  { id: "l-1", kind: "lot", lot_id: "lot-001", title: "Fine Robusta 24-017 — 600 lb remaining", price_per_lb: 6.4, quantity_lb: 600, status: "open" },
  { id: "l-2", kind: "lot", lot_id: "lot-002", title: "Java Arabica 24-031 — 1,000 lb", price_per_lb: 9.2, quantity_lb: 1000, status: "open" },
  { id: "l-3", kind: "group_buy", lot_id: null, title: "Group buy — washed Robusta, 5 shops pooled", price_per_lb: 4.1, quantity_lb: 2500, status: "closing" },
  { id: "l-4", kind: "custom_lot", lot_id: "lot-003", title: "Liberica 96B — custom trial reservation", price_per_lb: 7.5, quantity_lb: 220, status: "open" },
];

/* ---------------- Courses (Learn — tracks A–F) ---------------- */

export const FALLBACK_COURSES: Course[] = [
  { id: "co-a1", track: "A", slug: "ledger-literacy", title: "Ledger Literacy — Writing It Down", credential: "Ledger Keeper", lessons: 8, pass_mark: 80 },
  { id: "co-b1", track: "B", slug: "cupping-fundamentals", title: "Cupping Fundamentals — Numbers Before Adjectives", credential: "Certified Cupper I", lessons: 10, pass_mark: 80 },
  { id: "co-c1", track: "C", slug: "roast-curves", title: "Roast Curves & the Profile Ledger", credential: "Profile Roaster", lessons: 9, pass_mark: 80 },
  { id: "co-d1", track: "D", slug: "offline-agronomy", title: "Agronomy Scorecards (Offline-First)", credential: "Field Agronomist", lessons: 12, pass_mark: 80 },
  { id: "co-e1", track: "E", slug: "menu-engineering", title: "Menu Engineering & the 80/20 Register Rule", credential: "Margin Manager", lessons: 7, pass_mark: 80 },
  { id: "co-f1", track: "F", slug: "verification-procedure", title: "Verification as Procedure — the Five Badges", credential: "Trust Examiner", lessons: 6, pass_mark: 80 },
];

/* ---------------- Economic constants (§8 — must render exactly) ---------------- */

export const ECONOMICS = {
  floorPerLb: 3.0,
  floorPillars: [
    { label: "Household", amount: 1.2 },
    { label: "Operating", amount: 0.8 },
    { label: "Debt", amount: 0.2 },
    { label: "Infrastructure", amount: 0.3 },
    { label: "Resilience", amount: 0.5 },
  ],
  specialtyFloorRange: [3.5, 4.0] as [number, number],
  workedExample: { qtyLb: 1000, score: 84, floorTotal: 3000, share: 420, total: 3420, perLb: 3.42 },
  revenueShareLadder: [
    { range: "86+", pct: 50 },
    { range: "80–85", pct: 35 },
    { range: "75–79", pct: 20 },
    { range: "70–74", pct: 10 },
    { range: "<70", pct: 0 },
  ],
  registerRule: "≥80% TO NAMED FARMER · ≤20% COLLECTOR MARGIN",
} as const;
