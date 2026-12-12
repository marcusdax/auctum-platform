/**
 * Primitives group — page-local data layer.
 *
 * Reads live rows from the Supabase project (via the shared client) and
 * degrades gracefully to locked fallback constants. The scaffold's bundled
 * fallback registry predates the locked biz.md tool registry, so the locked
 * 16/10/14 registry (41 tools; 11 roaster on Business) lives here and live rows are merged onto it by slug.
 */
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  FALLBACK_LOTS,
  FALLBACK_TRUST_BADGES,
} from "@/lib/fallback-data";
import type {
  PersonaTier,
  TrustBadge,
  BadgeType,
  BadgeStatus,
} from "@/lib/fallback-data";

export type { PersonaTier };

export const TIER_COLOR: Record<PersonaTier, string> = {
  farmer: "var(--c-farmer)",
  roaster: "var(--c-roaster)",
  shop: "var(--c-shop)",
  consumer: "var(--c-consumer)",
  patron: "var(--c-patron)",
};

export const TIER_LABEL: Record<PersonaTier, string> = {
  farmer: "FARMER",
  roaster: "ROASTER",
  shop: "SHOP",
  consumer: "CONSUMER",
  patron: "PATRON",
};

/* Persona — one hook for the whole app (account-derived; admin-only "View as"). */
export { usePersona } from "@/components/app/persona";

/* ------------------------------------------------------------------ */
/* Tools — locked registry (biz.md S3), merged with live `tools` rows  */
/* ------------------------------------------------------------------ */

export interface DeskTool {
  slug: string;
  name: string;
  desc: string;
  ownerTier: PersonaTier;
  tag?: string;
}

export const LOCKED_TOOLS: Record<"farmer" | "roaster" | "shop", DeskTool[]> = {
  farmer: [
    { slug: "agronomy-scorecard", name: "Agronomy Scorecard", desc: "Plot-level quality scorecards.", ownerTier: "farmer" },
    { slug: "price-benchmark", name: "Price Benchmark", desc: "$/kg vs last year, vs the floor.", ownerTier: "farmer" },
    { slug: "income-guarantee-tracker", name: "Income Guarantee Tracker", desc: "The $3.00/lb floor, live.", ownerTier: "farmer" },
    { slug: "harvest-log", name: "Harvest Log", desc: "Offline-first field entries.", ownerTier: "farmer" },
    { slug: "plot-map", name: "Plot Map", desc: "GPS plots — EUDR-ready polygons (Phase 2).", ownerTier: "farmer" },
    { slug: "learn-catalog", name: "Learn Catalog", desc: "Free courses, Vietnamese-first.", ownerTier: "farmer" },
    { slug: "farm-products", name: "Products & Listings", desc: "Sell your cherry, parchment and green lots.", ownerTier: "farmer", tag: "NEW" },
    { slug: "farm-orders", name: "Orders & Invoices", desc: "Buyer orders, invoices, payments.", ownerTier: "farmer", tag: "NEW" },
    { slug: "buyers-crm", name: "Buyers CRM", desc: "Your buyers, follow-ups, harvest updates.", ownerTier: "farmer", tag: "NEW" },
    { slug: "fermentation-lab", name: "Fermentation Lab", desc: "Field Manual processes, step by step — readings, photos, QC to the ledger.", ownerTier: "farmer", tag: "NEW" },
    { slug: "crop-health", name: "Crop Health", desc: "Photograph a leaf — AI flags rust, leaf miner and other disease, with severity.", ownerTier: "farmer", tag: "NEW" },
    { slug: "field-intelligence", name: "Field Intelligence", desc: "Live 7-day weather, growing-degree days, soil profile and a satellite vegetation reading, by plot.", ownerTier: "farmer", tag: "NEW" },
    { slug: "farm-management", name: "Farm Activities", desc: "Plan field work; an organic-certification readiness checklist.", ownerTier: "farmer", tag: "NEW" },
    { slug: "sensor-monitor", name: "Sensor Readings", desc: "Soil and weather readings from the field, with simple low/high flags.", ownerTier: "farmer", tag: "NEW" },
    { slug: "eudr-compliance", name: "Export Readiness", desc: "Your plots' export-record status — a downloadable record, no jargon.", ownerTier: "farmer", tag: "NEW" },
    { slug: "marketing-studio", name: "Marketing Studio", desc: "Farm-gate signs and posters with your logo, colors and a scannable link.", ownerTier: "farmer", tag: "NEW" },
    { slug: "lot-provenance-share", name: "Lot Journey Record", desc: "Share your lot's story — every step from harvest to buyer, with a proof link.", ownerTier: "farmer", tag: "NEW" },
  ],
  roaster: [
    { slug: "lot-verify", name: "Lot Verify", desc: "Badge evidence viewer.", ownerTier: "roaster" },
    { slug: "recipe-versioning", name: "Recipe Versioning", desc: "Roast & fermentation recipes, diffed versions — plus the Flavor Foundry: nine dials that design a lot and send it to RFQ.", ownerTier: "roaster" },
    { slug: "menu-builder", name: "Menu Builder", desc: "Catalog & menu diversification.", ownerTier: "roaster" },
    { slug: "counterparty-score", name: "Counterparty Score", desc: "Scammer-resistant counterparty checks.", ownerTier: "roaster" },
    { slug: "order-pipeline", name: "Order Pipeline", desc: "Offer → settled stages.", ownerTier: "roaster" },
    { slug: "cooperative-purchase", name: "Cooperative Purchase", desc: "Group buying.", ownerTier: "roaster" },
    { slug: "compliance-license", name: "Compliance & License", desc: "Liquor license module.", ownerTier: "roaster", tag: "DISTILLER ONLY" },
    { slug: "marketing-composer", name: "Marketing Composer", desc: "Branded posts tied to the ledger.", ownerTier: "roaster" },
    { slug: "roaster-customer-feed", name: "Customer Feed", desc: "Customers, campaigns, automated updates.", ownerTier: "roaster", tag: "NEW" },
    { slug: "sales-orders", name: "Sales Orders & Invoices", desc: "Wholesale and retail orders, invoices.", ownerTier: "roaster", tag: "NEW" },
    { slug: "roaster-products", name: "Products & Storefront", desc: "Your coffees and merch, for sale.", ownerTier: "roaster", tag: "NEW" },
    { slug: "roaster-circle", name: "Cupper Pro Circle", desc: "Your roastery's cupping circle — share link, members, staff, referral credit.", ownerTier: "roaster", tag: "NEW" },
    { slug: "marketing-studio", name: "Marketing Studio", desc: "Lot cards and posters with your logo, colors and a scannable link.", ownerTier: "roaster", tag: "NEW" },
    { slug: "eudr-supplier-check", name: "Supplier Attestation", desc: "Per-supplier EUDR attestation status — pending check until a reviewer confirms ≥2 datasets.", ownerTier: "roaster", tag: "NEW" },
    { slug: "eudr-dds-import", name: "DDS Wizard", desc: "5-step Due Diligence Statement + TRACES-NT submission for EU imports.", ownerTier: "roaster", tag: "NEW" },
    { slug: "blend-eudr-validator", name: "Blend Attestation Check", desc: "Check each component lot's attestation status before export — blocks unchecked blends.", ownerTier: "roaster", tag: "NEW" },
    { slug: "procurement-advisor", name: "Procurement Advisor", desc: "K-Dense green coffee sourcing intelligence paired with live lot lookup.", ownerTier: "roaster", tag: "NEW" },
    { slug: "roast-cost-calculator", name: "Roast Cost Calculator", desc: "Full COGS per kg & lb: green cost, roast loss, energy, labor and margins.", ownerTier: "roaster", tag: "NEW" },
    { slug: "market-intelligence", name: "Market Intelligence", desc: "Weekly origin outlook, harvest risk and differential analysis via K-Dense.", ownerTier: "roaster", tag: "NEW" },
  ],
  shop: [
    { slug: "menu-engineering", name: "Menu Engineering", desc: "Margin per SKU, engineered.", ownerTier: "shop" },
    { slug: "loyalty", name: "Loyalty", desc: "Regulars, written down.", ownerTier: "shop" },
    { slug: "pos-integration", name: "POS Integration", desc: "The till speaks ledger.", ownerTier: "shop" },
    { slug: "seo-pages", name: "SEO Pages", desc: "Every SKU gets a findable page.", ownerTier: "shop" },
    { slug: "review-aggregation", name: "Review Aggregation", desc: "Verified-transaction reviews only.", ownerTier: "shop" },
    { slug: "margin-dashboard", name: "Margin Dashboard", desc: "COGS-to-price truth per SKU.", ownerTier: "shop" },
    { slug: "qr-generator", name: "QR Generator", desc: "One QR per SKU — scan to story.", ownerTier: "shop" },
    { slug: "story-ledger", name: "Story Ledger", desc: "Story composer tied to procurement.", ownerTier: "shop" },
    { slug: "customer-feed", name: "Customer Feed", desc: "Your regulars, your ledger posts.", ownerTier: "shop" },
    { slug: "curated-lots", name: "Selected Lots", desc: "Verified lots selected for your bar.", ownerTier: "shop" },
    { slug: "schema-export", name: "Schema Export", desc: "schema.org markup, one click.", ownerTier: "shop" },
    { slug: "procurement-ledger", name: "Procurement Ledger", desc: "Every sack in, written down.", ownerTier: "shop" },
    { slug: "online-store", name: "Online Store", desc: "Retail bags and merch, online orders.", ownerTier: "shop", tag: "NEW" },
    { slug: "vendors", name: "Vendors", desc: "Your roasters and suppliers, reorders.", ownerTier: "shop", tag: "NEW" },
    { slug: "shop-circle", name: "Cupper Pro Circle", desc: "Your shop's cupping circle — share link, members, staff, referral credit.", ownerTier: "shop", tag: "NEW" },
    { slug: "marketing-studio", name: "Marketing Studio", desc: "Counter signs and posters with your logo, colors and a scannable link.", ownerTier: "shop", tag: "NEW" },
    { slug: "eudr-transparency-badge", name: "Transparency Badge", desc: "Branded QR & NFC badge linking to the consumer /scan/:lot origin page.", ownerTier: "shop", tag: "NEW" },
    { slug: "procurement-eudr-status", name: "Procurement EUDR Status", desc: "Green/amber/red supplier attestation status with 30-day expiration alerts.", ownerTier: "shop", tag: "NEW" },
    { slug: "ai-menu-copy", name: "AI Menu Copy", desc: "K-Dense tasting notes, menu cards and origin stories from lot records.", ownerTier: "shop", tag: "NEW" },
    { slug: "customer-insights", name: "Customer Insights", desc: "Review theme analytics and weekly retention briefs logged under Art. 12.", ownerTier: "shop", tag: "NEW" },
  ],
};

interface LiveToolRow {
  slug: string;
  name: string;
  owner_tier: string;
}

/** Tools for a tier: locked order, live display names when the DB has them. */
export function useTools(): Record<"farmer" | "roaster" | "shop", DeskTool[]> {
  const [live, setLive] = useState<LiveToolRow[]>([]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase.from("tools").select("slug,name,owner_tier");
        if (!cancelled && !error && data) setLive(data as LiveToolRow[]);
      } catch {
        /* locked registry stands */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return useMemo(() => {
    const bySlug = new Map(live.map((t) => [t.slug, t]));
    const merge = (tier: "farmer" | "roaster" | "shop") =>
      LOCKED_TOOLS[tier].map((t) => {
        const row = bySlug.get(t.slug);
        return row && row.owner_tier === tier ? { ...t, name: row.name } : t;
      });
    return { farmer: merge("farmer"), roaster: merge("roaster"), shop: merge("shop") };
  }, [live]);
}

/* ------------------------------------------------------------------ */
/* Market lots — live lots + badges + cupping + listings, adapted to   */
/* the receipt-card shape. Fallback = realized proof lots.             */
/* ------------------------------------------------------------------ */

export interface MarketLot {
  id: string;
  code: string;
  name: string;
  producer: string;
  producerTier: string;
  region: string;
  species: string;
  process: string;
  altitude: string;
  harvest: string;
  farmgate: number | null;
  cup: number | null;
  hash: string;
  prevHash: string;
  story: string;
  badges: TrustBadge[];
  quantityKg: number | null;
  /** live listing id this lot transacts under (null when unlisted/fallback) */
  listingId: string | null;
  /** live ask price from the listing ledger (null when not listed) */
  pricePerKg: number | null;
}

const BADGE_TYPE_MAP: Record<string, BadgeType> = {
  origin_verified: "origin",
  process_documented: "process",
  quality_attested: "quality",
  logistics_sealed: "logistics",
  story_published: "story",
  origin: "origin",
  process: "process",
  quality: "quality",
  logistics: "logistics",
  story: "story",
};

function shortHash(h: string | null | undefined, fallback: string): string {
  if (!h || h === "0x0") return fallback;
  const clean = h.replace(/[^a-zA-Z0-9]/g, "");
  if (clean.length < 8) return h;
  return `${clean.slice(0, 4).toUpperCase()}…${clean.slice(-4).toUpperCase()}`;
}

interface LiveLotRow {
  id: string;
  owner_id: string | null;
  name: string;
  origin: string;
  variety: string;
  process: string;
  harvest_date: string | null;
  altitude_m: number | null;
  quantity_kg: number | null;
  story: string | null;
}
interface LiveBadgeRow {
  id: string;
  entity_type: string;
  entity_id: string;
  badge_type: string;
  status: string;
  evidence_note: string | null;
  hash: string | null;
  prev_hash: string | null;
}
interface LiveCuppingRow {
  lot_id: string;
  total_score: number;
}
interface LiveListingRow {
  id: string;
  seller_id: string | null;
  lot_id: string | null;
  listing_type: string;
  title: string;
  description: string | null;
  price_per_kg: number | null;
  quantity_kg: number | null;
  min_commit_kg: number | null;
  deadline: string | null;
  status: string;
}
interface LiveProfileRow {
  id: string;
  display_name: string;
  persona_tier: string;
  business_name: string | null;
  location: string | null;
  reputation_score: number | null;
}

export interface GroupBuy {
  id: string;
  title: string;
  lotId: string | null;
  unit: "KG" | "LB";
  committed: number;
  target: number;
  pricePerUnit: number;
  buyers: number;
  deadline: string | null;
  breaks: [string, number][];
  live: boolean;
}

export interface CherryRow {
  id: string;
  name: string;
  brixMin: number;
  pricePerKg: number;
  window: string;
  lotId: string | null;
  cutoffSoon: boolean;
}

export interface MarketData {
  lots: MarketLot[];
  groupBuys: GroupBuy[];
  cherry: CherryRow[];
  listingCount: number;
  loading: boolean;
}

/** Parse "Farmgate $5.70/lb" out of a ledger listing description. */
function farmgateFromLedger(text: string | null | undefined): number | null {
  if (!text) return null;
  const m = text.match(/[Ff]armgate\s*\$(\d+(?:\.\d+)?)\s*\/\s*lb/i);
  return m ? parseFloat(m[1]) : null;
}

function splitLotName(full: string): { code: string; name: string } {
  const m = full.match(/^(LOT\s+[\w-]+)\s*[·\-—]\s*(.+)$/i);
  if (m) return { code: m[1].replace(/^LOT\s+/i, ""), name: m[2] };
  return { code: "—", name: full };
}

function adaptLive(
  lots: LiveLotRow[],
  badges: LiveBadgeRow[],
  cups: LiveCuppingRow[],
  profiles: LiveProfileRow[]
): MarketLot[] {
  const profById = new Map(profiles.map((p) => [p.id, p]));
  return lots.map((l) => {
    const lotBadges: TrustBadge[] = badges
      .filter((b) => b.entity_id === l.id && b.entity_type === "lot")
      .map((b) => ({
        id: b.id,
        lot_id: l.id,
        badge_type: BADGE_TYPE_MAP[b.badge_type] ?? "origin",
        status: (b.status === "verified" || b.status === "flagged" ? b.status : "in_review") as BadgeStatus,
        hash: shortHash(b.hash, "0x0"),
        prev_hash: shortHash(b.prev_hash, "GENESIS"),
        evidence: b.evidence_note ?? "Evidence on file",
      }));
    const cup = cups.filter((c) => c.lot_id === l.id).map((c) => c.total_score);
    const producer = l.owner_id ? profById.get(l.owner_id) : undefined;
    const { code, name } = splitLotName(l.name);
    return {
      id: l.id,
      code,
      name,
      producer: producer?.business_name ?? producer?.display_name ?? "Named producer",
      producerTier: producer?.persona_tier ?? "farmer",
      region: l.origin,
      species: l.variety,
      process: l.process,
      altitude: l.altitude_m != null ? `${l.altitude_m.toLocaleString()} masl` : "—",
      harvest: l.harvest_date ? l.harvest_date.slice(0, 10) : "IN TRIAL",
      farmgate: null, // filled from ledger listing text below
      cup: cup.length ? Math.max(...cup) : null,
      hash: lotBadges[0]?.hash ?? "—",
      prevHash: lotBadges[0]?.prev_hash ?? "GENESIS",
      story: l.story ?? "",
      badges: lotBadges,
      quantityKg: l.quantity_kg,
      listingId: null, // filled from listings below
      pricePerKg: null,
    };
  });
}

/** Fallback: realized proof lots from the scaffold + one unverified lot to exercise the Gate. */
export function fallbackLots(): MarketLot[] {
  const base: MarketLot[] = FALLBACK_LOTS.map((l) => ({
    id: l.id,
    code: l.lot_code,
    name: l.name,
    producer: l.producer,
    producerTier: "farmer",
    region: l.region,
    species: l.species,
    process: l.process,
    altitude: l.altitude,
    harvest: l.harvest_window,
    farmgate: l.farmgate_per_lb,
    cup: l.cup_score,
    hash: l.hash,
    prevHash: l.prev_hash,
    story: "",
    badges: FALLBACK_TRUST_BADGES.filter((b) => b.lot_id === l.id),
    quantityKg: null,
    listingId: null,
    pricePerKg: null,
  }));
  base.push({
    id: "lot-unverified",
    code: "25-104",
    name: "Highland Arabica",
    producer: "Unnamed cooperative",
    producerTier: "farmer",
    region: "Lâm Đồng",
    species: "Coffea arabica",
    process: "Honey, undocumented",
    altitude: "1,200 masl",
    harvest: "JAN 2025",
    farmgate: null,
    cup: null,
    hash: "—",
    prevHash: "—",
    story: "",
    badges: [],
    quantityKg: 400,
    listingId: null,
    pricePerKg: null,
  });
  return base;
}

export const FALLBACK_GROUP_BUYS: GroupBuy[] = [
  {
    id: "gb-fallback-1",
    title: "Washed Robusta pool — five shops",
    lotId: "lot-001",
    unit: "LB",
    committed: 412,
    target: 600,
    pricePerUnit: 4.1,
    buyers: 8,
    deadline: null,
    breaks: [
      ["1–199 LB", 4.6],
      ["200–499 LB", 4.3],
      ["500+ LB", 4.1],
    ],
    live: false,
  },
];

export const FALLBACK_CHERRY: CherryRow[] = [
  { id: "ch-1", name: "Đắk Lắk Harvest Pool", brixMin: 21, pricePerKg: 3.2, window: "COLLECTION FRI–SUN", lotId: null, cutoffSoon: true },
  { id: "ch-2", name: "Lạc Dương Cherry Intake", brixMin: 20, pricePerKg: 3.6, window: "COLLECTION SAT–MON", lotId: null, cutoffSoon: false },
];

// Phase 2: the market shows REAL rows only (demo rows are hidden by RLS); no bundled
// sample lots/group buys/cherry. Empty → the page's empty state invites sign-up.
const EMPTY_MARKET: MarketData = { lots: [], groupBuys: [], cherry: [], listingCount: 0, loading: true };

export function useMarketData(): MarketData {
  const [data, setData] = useState<MarketData>(EMPTY_MARKET);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [lotsRes, badgesRes, cupsRes, listingsRes, profilesRes, commitsRes] = await Promise.all([
          supabase.from("lots").select("*"),
          supabase.from("trust_badges").select("*"),
          supabase.from("cupping_scores").select("lot_id,total_score"),
          supabase.from("listings").select("*"),
          supabase.from("profiles").select("id,display_name,persona_tier,business_name,location,reputation_score"),
          supabase.from("group_buy_commits").select("listing_id,buyer_id,quantity_kg"),
        ]);
        if (cancelled) return;
        const lots = (lotsRes.data ?? []) as LiveLotRow[];
        if (lotsRes.error || lots.length === 0) {
          setData((d) => ({ ...d, loading: false }));
          return;
        }
        const badges = (badgesRes.data ?? []) as LiveBadgeRow[];
        const cups = (cupsRes.data ?? []) as LiveCuppingRow[];
        const listings = (listingsRes.data ?? []) as LiveListingRow[];
        const profiles = (profilesRes.data ?? []) as LiveProfileRow[];

        const adapted = adaptLive(lots, badges, cups, profiles);
        // farmgate renders only from ledger entries (listing descriptions)
        for (const lot of adapted) {
          const li = listings.find((x) => x.lot_id === lot.id);
          lot.farmgate = farmgateFromLedger(li?.description);
          lot.listingId = li?.id ?? null;
          lot.pricePerKg = li?.price_per_kg ?? null;
        }

        // order-cycle aggregation: committed = SUM(group_buy_commits.quantity_kg)
        const commits = (commitsRes.data ?? []) as { listing_id: string; buyer_id: string | null; quantity_kg: number }[];
        const commitsByListing = new Map<string, { kg: number; buyers: Set<string | null>; n: number }>();
        for (const c of commits) {
          const e = commitsByListing.get(c.listing_id) ?? { kg: 0, buyers: new Set<string | null>(), n: 0 };
          e.kg += c.quantity_kg ?? 0;
          e.buyers.add(c.buyer_id);
          e.n += 1;
          commitsByListing.set(c.listing_id, e);
        }

        const groupBuys: GroupBuy[] = listings
          .filter((l) => l.listing_type === "group_buy")
          .map((l) => {
            const agg = commitsByListing.get(l.id);
            const committedMatch = l.description?.match(/(\d+(?:\.\d+)?)\s*kg committed/i);
            const target = l.min_commit_kg ?? l.quantity_kg ?? 0;
            const committed = agg
              ? agg.kg
              : committedMatch
                ? parseFloat(committedMatch[1])
                : Math.round(target * 0.6);
            return {
              id: l.id,
              title: l.title,
              lotId: l.lot_id,
              unit: "KG" as const,
              committed,
              target,
              pricePerUnit: l.price_per_kg ?? 0,
              buyers: agg ? Math.max(agg.buyers.size, agg.n) : 5,
              deadline: l.deadline,
              breaks: [
                ["1–99 KG", (l.price_per_kg ?? 0) * 1.1],
                ["100–249 KG", (l.price_per_kg ?? 0) * 1.05],
                ["250+ KG", l.price_per_kg ?? 0],
              ] as [string, number][],
              live: true,
            };
          });

        const cherry: CherryRow[] = listings
          .filter((l) => l.listing_type === "cherry_bulk")
          .map((l) => ({
            id: l.id,
            name: l.title.replace(/^Cherry Bulk Buy\s*[·\-—]\s*/i, ""),
            brixMin: 21,
            pricePerKg: l.price_per_kg ?? 0,
            window: "COLLECTION FRI–SUN",
            lotId: l.lot_id,
            cutoffSoon: true,
          }));

        setData({
          lots: adapted,
          groupBuys,
          cherry,
          listingCount: listings.length,
          loading: false,
        });
      } catch {
        if (!cancelled) setData((d) => ({ ...d, loading: false }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return data;
}

/* Learn — the curriculum lives in src/lib/education (catalog, policy, i18n). */

/* ---------------- Brave Few ---------------- */

export interface BraveFewEntry {
  rank: number;
  buyer: string;
  paidPerLb: number;
  lotCode: string;
  lotId: string | null;
}

export const BRAVE_FEW: BraveFewEntry[] = [
  { rank: 1, buyer: "Meridian Roast Works", paidPerLb: 8.0, lotCode: "26-007", lotId: null },
  { rank: 2, buyer: "Still & Bean Distilling", paidPerLb: 7.5, lotCode: "26-021", lotId: null },
  { rank: 3, buyer: "The Meridian Bar", paidPerLb: 6.4, lotCode: "26-014", lotId: null },
  { rank: 4, buyer: "Cà Phê Cộng, District 3", paidPerLb: 5.7, lotCode: "26-014", lotId: null },
  { rank: 5, buyer: "Finca Herrera (passthrough)", paidPerLb: 4.4, lotCode: "26-003", lotId: null },
];

/* ================================================================== */
/* Farmer tools (exp-farmer) — append-only extension                    */
/* Live rows for the farmer Biz surfaces; bundled fallbacks mirror the  */
/* seeded ledger so the tools never render empty offline.               */
/* ================================================================== */

export interface PriceBenchmark {
  id: string;
  origin: string;
  grade: string;
  price_per_lb: number;
  source: "ledger" | "ICO" | "CEPEA";
  hash: string | null;
  captured_at: string;
  localOnly?: boolean;
}

export interface FarmerPayout {
  id: string;
  farmer_id: string;
  kind: "floor" | "share" | "tip";
  amount_usd: number;
  lb: number | null;
  cup_score: number | null;
  memo: string | null;
  settled_at: string;
  localOnly?: boolean;
}

export interface EnrollmentRow {
  id: string;
  profile_id: string | null;
  course_id: string;
  progress: number;
  completed_at: string | null;
  localOnly?: boolean;
}

export const FARMER_DISPLAY: Record<string, string> = {
  "toi-nguyen": "Tôi Nguyễn",
  "hieu-vuong": "Hiếu Vương",
};

export const FALLBACK_PRICE_BENCHMARKS: PriceBenchmark[] = [
  { id: "pb-1", origin: "Đắk Lắk — VIETNAM", grade: "FINE ROBUSTA 82.75", price_per_lb: 5.7, source: "ledger", hash: "9f3a2c71b84e05d6a1c297f04e83b7ad", captured_at: "2026-01-12T08:00:00Z" },
  { id: "pb-2", origin: "LẠC DƯƠNG — VIETNAM", grade: "JAVA ARABICA 86", price_per_lb: 8.0, source: "ledger", hash: "7d04a98e2b1c4f60d3a95e17c8b20f4a", captured_at: "2026-01-10T08:00:00Z" },
  { id: "pb-3", origin: "Đắk Lắk — VIETNAM", grade: "ROBUSTA GRADE 1", price_per_lb: 2.41, source: "ICO", hash: "c21b7e09a4d83f156b0e92c74a6d1f38", captured_at: "2026-01-14T00:00:00Z" },
  { id: "pb-4", origin: "LÂM ĐỒNG — VIETNAM", grade: "ARABICA WASHED", price_per_lb: 3.62, source: "ICO", hash: "a98e05d6c71b84e02f4a9f3a2c17b8d0", captured_at: "2026-01-14T00:00:00Z" },
  { id: "pb-5", origin: "CERRADO — BRAZIL", grade: "NY 2/3 17/18", price_per_lb: 2.98, source: "CEPEA", hash: "e17c8b20f4a7d04a98e2b1c4f60d3a95", captured_at: "2026-01-13T00:00:00Z" },
  { id: "pb-6", origin: "AUCTUM FLOOR", grade: "TRUE PRICE FLOOR", price_per_lb: 3.0, source: "ledger", hash: "0f603afab1a24c8e91d7b52f04e83b7a", captured_at: "2026-01-01T00:00:00Z" },
];

export const FALLBACK_FARMER_PAYOUTS: FarmerPayout[] = [
  { id: "fp-1", farmer_id: "toi-nguyen", kind: "floor", amount_usd: 3000, lb: 1000, cup_score: 84, memo: "Floor advance — 1,000 lb @ 84 pts", settled_at: "2026-01-05T00:00:00Z" },
  { id: "fp-2", farmer_id: "toi-nguyen", kind: "share", amount_usd: 420, lb: null, cup_score: 84, memo: "Revenue share 35% — 80–85 band", settled_at: "2026-01-16T00:00:00Z" },
  { id: "fp-3", farmer_id: "toi-nguyen", kind: "tip", amount_usd: 86, lb: null, cup_score: null, memo: "Tip the Farmer — QR scans", settled_at: "2026-01-20T00:00:00Z" },
  { id: "fp-4", farmer_id: "hieu-vuong", kind: "floor", amount_usd: 2400, lb: 800, cup_score: 86, memo: "Floor advance — Java Arabica", settled_at: "2026-01-08T00:00:00Z" },
  { id: "fp-5", farmer_id: "hieu-vuong", kind: "share", amount_usd: 400, lb: null, cup_score: 86, memo: "Revenue share 50% — 86+ band", settled_at: "2026-01-19T00:00:00Z" },
];

export const FARMER_ECONOMICS = {
  floorPerLb: 3.0,
  floorPillars: [
    { label: "HOUSEHOLD", amount: 1.2 },
    { label: "OPERATING", amount: 0.8 },
    { label: "DEBT", amount: 0.2 },
    { label: "INFRASTRUCTURE", amount: 0.3 },
    { label: "RESILIENCE", amount: 0.5 },
  ],
} as const;
