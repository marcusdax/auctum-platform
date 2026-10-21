/**
 * Primitives group — page-local data layer.
 *
 * Reads live rows from the Supabase project (via the shared client) and
 * degrades gracefully to locked fallback constants. The scaffold's bundled
 * fallback registry predates the locked biz.md tool registry, so the locked
 * 6/8/12 registry lives here and live rows are merged onto it by slug.
 */
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import {
  FALLBACK_LOTS,
  FALLBACK_TRUST_BADGES,
  FALLBACK_LISTINGS,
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
};

export const TIER_LABEL: Record<PersonaTier, string> = {
  farmer: "FARMER",
  roaster: "ROASTER",
  shop: "SHOP",
  consumer: "CONSUMER",
};

/* ------------------------------------------------------------------ */
/* Persona — driven by ?tier= (the AppNav switcher is nav-local state) */
/* ------------------------------------------------------------------ */

export function usePersona(): [PersonaTier, (t: PersonaTier) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get("tier");
  const tier: PersonaTier =
    raw === "roaster" || raw === "shop" || raw === "consumer" || raw === "farmer" ? raw : "roaster";
  const setTier = (t: PersonaTier) => {
    const next = new URLSearchParams(params);
    next.set("tier", t);
    setParams(next, { replace: true });
  };
  return [tier, setTier];
}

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

const LOCKED_TOOLS: Record<"farmer" | "roaster" | "shop", DeskTool[]> = {
  farmer: [
    { slug: "agronomy-scorecard", name: "Agronomy Scorecard", desc: "Plot-level quality scorecards.", ownerTier: "farmer" },
    { slug: "price-benchmark", name: "Price Benchmark", desc: "$/kg vs last year, vs the floor.", ownerTier: "farmer" },
    { slug: "income-guarantee-tracker", name: "Income Guarantee Tracker", desc: "The $3.00/lb floor, live.", ownerTier: "farmer" },
    { slug: "harvest-log", name: "Harvest Log", desc: "Offline-first field entries.", ownerTier: "farmer" },
    { slug: "plot-map", name: "Plot Map", desc: "GPS plots — EUDR-ready polygons (Phase 2).", ownerTier: "farmer" },
    { slug: "learn-catalog", name: "Learn Catalog", desc: "Free courses, Vietnamese-first.", ownerTier: "farmer" },
  ],
  roaster: [
    { slug: "lot-verify", name: "Lot Verify", desc: "Badge evidence viewer.", ownerTier: "roaster" },
    { slug: "recipe-versioning", name: "Recipe Versioning", desc: "Roast & fermentation recipes, diffed versions.", ownerTier: "roaster" },
    { slug: "menu-builder", name: "Menu Builder", desc: "Catalog & menu diversification.", ownerTier: "roaster" },
    { slug: "counterparty-score", name: "Counterparty Score", desc: "Scammer-resistant counterparty checks.", ownerTier: "roaster" },
    { slug: "order-pipeline", name: "Order Pipeline", desc: "Offer → settled stages.", ownerTier: "roaster" },
    { slug: "cooperative-purchase", name: "Cooperative Purchase", desc: "Group buying.", ownerTier: "roaster" },
    { slug: "compliance-license", name: "Compliance & License", desc: "Liquor license module.", ownerTier: "roaster", tag: "DISTILLER ONLY" },
    { slug: "marketing-composer", name: "Marketing Composer", desc: "Branded posts tied to the ledger.", ownerTier: "roaster" },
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
function fallbackLots(): MarketLot[] {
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

const FALLBACK_GROUP_BUYS: GroupBuy[] = [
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

const FALLBACK_CHERRY: CherryRow[] = [
  { id: "ch-1", name: "Đắk Lắk Harvest Pool", brixMin: 21, pricePerKg: 3.2, window: "COLLECTION FRI–SUN", lotId: null, cutoffSoon: true },
  { id: "ch-2", name: "Lạc Dương Cherry Intake", brixMin: 20, pricePerKg: 3.6, window: "COLLECTION SAT–MON", lotId: null, cutoffSoon: false },
];

export function useMarketData(): MarketData {
  const [data, setData] = useState<MarketData>({
    lots: fallbackLots(),
    groupBuys: FALLBACK_GROUP_BUYS,
    cherry: FALLBACK_CHERRY,
    listingCount: FALLBACK_LISTINGS.length,
    loading: true,
  });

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
          groupBuys: groupBuys.length ? groupBuys : FALLBACK_GROUP_BUYS,
          cherry: cherry.length ? [...cherry, ...FALLBACK_CHERRY.slice(1)] : FALLBACK_CHERRY,
          listingCount: listings.length || FALLBACK_LISTINGS.length,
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

/* ------------------------------------------------------------------ */
/* Learn — locked curriculum (learn.md S2) merged with live `courses`  */
/* ------------------------------------------------------------------ */

export interface Lesson {
  id: string;
  index: string; // "A1"
  title: string;
  desc: string;
  minutes: number;
  audio?: boolean;
  offline?: boolean;
  fieldFirst?: boolean;
  /** Vietnamese narration for audio-primary lessons (read by the device voice, offline). */
  vi?: string;
}

export interface Track {
  key: "A" | "B" | "C" | "D" | "E" | "F";
  title: string;
  assessment: string;
  credential: string;
  optional?: boolean;
  fieldFirst?: boolean;
  lessons: Lesson[];
}

const LOCKED_CURRICULUM: Track[] = [
  {
    key: "A",
    title: "Cupper Certification",
    assessment: "PANEL EXAM",
    credential: "CUPPER_TIER_2",
    lessons: [
      { id: "A1", index: "A1", title: "Governance & the Scorecard", desc: "Why unrounded scores are a financial instrument.", minutes: 45 },
      { id: "A2", index: "A2", title: "Sensory Acuity", desc: "20 aromas — pass at 16 or better.", minutes: 60 },
      { id: "A3", index: "A3", title: "The WCR Lexicon", desc: "50+ descriptors, placed blind.", minutes: 55 },
      { id: "A4", index: "A4", title: "Consistency & Drift", desc: "Self-variance ≤1.5; within ±2 of panel.", minutes: 50 },
      { id: "A5", index: "A5", title: "The Scorecard", desc: "Numbers before adjectives — the form itself.", minutes: 40 },
      { id: "A6", index: "A6", title: "Tolerance Bands & Red Flags", desc: "When a score cannot stand.", minutes: 40 },
      { id: "A7", index: "A7", title: "Cupping Inside an Exception", desc: "Evidence cups under dispute protocol.", minutes: 45 },
      { id: "A8", index: "A8", title: "Room, Water, Roast Constants", desc: "Control the room or the number means nothing.", minutes: 35 },
    ],
  },
  {
    key: "B",
    title: "Retained Sample Custody",
    assessment: "CUSTODY DRILL",
    credential: "SAMPLE_CUSTODY",
    lessons: [
      { id: "B1", index: "B1", title: "Evidence Doctrine", desc: "If you did not write it down, it did not happen.", minutes: 35 },
      { id: "B2", index: "B2", title: "The Pull", desc: "60-kg bag, middle position.", minutes: 30 },
      { id: "B3", index: "B3", title: "Seal & Label", desc: "12 label fields, tamper-evident.", minutes: 40 },
      { id: "B4", index: "B4", title: "Cabinet Conditions", desc: "Humidity, light, and the logbook.", minutes: 30 },
      { id: "B5", index: "B5", title: "The Access Log", desc: "Every opening is an entry.", minutes: 25 },
      { id: "B6", index: "B6", title: "Retention & Destruction", desc: "How long, and how it ends.", minutes: 30 },
      { id: "B7", index: "B7", title: "Incident", desc: "Broken seal, stated remedy.", minutes: 35 },
      { id: "B8", index: "B8", title: "The Annual Audit", desc: "Cabinet vs ledger, reconciled.", minutes: 30 },
    ],
  },
  {
    key: "C",
    title: "Exception Handling & Disposition",
    assessment: "ADJUDICATION SIM",
    credential: "EXCEPTION_ADJUDICATOR",
    lessons: [
      { id: "C1", index: "C1", title: "The Five-Phase Lifecycle", desc: "T1 48h · T2 5 BD · T3 10 BD.", minutes: 45 },
      { id: "C2", index: "C2", title: "Tier Classification + SLAs", desc: "Operational 5 BD → commercial 5 BD.", minutes: 40 },
      { id: "C3", index: "C3", title: "The Four Dispositions", desc: "Release / downgrade / reject & claim / re-verify & partition.", minutes: 50 },
      { id: "C4", index: "C4", title: "Re-Pricing Formula + 50% Cap", desc: "The arithmetic of a downgrade.", minutes: 40 },
      { id: "C5", index: "C5", title: "Fault Attribution", desc: "Whose handoff, whose hash.", minutes: 45 },
      { id: "C6", index: "C6", title: "Claims & Escalation", desc: "Independent evaluation, in order.", minutes: 40 },
      { id: "C7", index: "C7", title: "Producer-Side Asymmetry", desc: "The floor never moves in a dispute.", minutes: 35 },
      { id: "C8", index: "C8", title: "Counter-Evidence & Appeal", desc: "Every block states its remedy.", minutes: 40 },
    ],
  },
  {
    key: "D",
    title: "Producer & Collector",
    assessment: "FIELD CHECK",
    credential: "PRODUCER_ONBOARDED",
    fieldFirst: true,
    lessons: [
      { id: "D1", index: "D1", title: "Paid Twice", desc: "The floor, then the share.", minutes: 20, audio: true, offline: true, fieldFirst: true, vi: "Bạn được trả hai lần: trước tiên là giá sàn ba đô la một pao, sau đó là phần chia doanh thu theo điểm cup." },
      { id: "D2", index: "D2", title: "Reading Your True Price Receipt", desc: "The worked $3,420 receipt, line by line.", minutes: 12, audio: true, offline: true, fieldFirst: true, vi: "Đọc biên nhận giá thật: một nghìn pao đạt 84 điểm nhận giá sàn 3.000 đô la, cộng 35 phần trăm của 1.200 đô la lãi ròng là 420 đô la. Tổng cộng 3.420 đô la, tức 3,42 đô la một pao." },
      { id: "D3", index: "D3", title: "What a Cup Score Is", desc: "A number with a method, not an adjective.", minutes: 15, audio: true, offline: true, fieldFirst: true, vi: "Điểm cup là một con số có phương pháp, không phải một tính từ." },
      { id: "D4", index: "D4", title: "The Five Tiers", desc: "The 79-vs-80 worked example.", minutes: 18, audio: true, offline: true, fieldFirst: true, vi: "Năm bậc chia sẻ: từ 86 điểm trở lên nhận 50 phần trăm; 80 đến 85 điểm nhận 35 phần trăm; 75 đến 79 điểm nhận 20 phần trăm; 70 đến 74 điểm nhận 10 phần trăm; dưới 70 điểm không có phần chia. Lô 79 điểm và lô 80 điểm chênh nhau 15 phần trăm." },
      { id: "D5", index: "D5", title: "Moisture & Drying", desc: "Raised beds, meter readings, written down.", minutes: 20, audio: true, offline: true, fieldFirst: true, vi: "Phơi trên giàn cao, đo độ ẩm bằng máy, và ghi lại mọi lần đo." },
      { id: "D6", index: "D6", title: "Disclosing Protocol Deviation", desc: "Say it first — the ledger forgives honesty.", minutes: 15, audio: true, offline: true, fieldFirst: true, vi: "Hãy khai báo sai lệch quy trình trước tiên. Sổ cái tha thứ cho sự trung thực." },
      { id: "D7", index: "D7", title: "Your Rights", desc: "Floor payments are never gated by credentials.", minutes: 12, audio: true, offline: true, fieldFirst: true, vi: "Khoản thanh toán giá sàn không bao giờ phụ thuộc vào chứng chỉ." },
      { id: "D8", index: "D8", title: "Collector Obligations", desc: "The 80/20 register rule, from your side.", minutes: 15, audio: true, offline: true, fieldFirst: true, vi: "Quy tắc 80/20: ít nhất 80 phần trăm của mỗi đô la chia sẻ doanh thu thuộc về người nông dân có tên; phần của người thu gom tối đa 20 phần trăm." },
    ],
  },
  {
    key: "E",
    title: "Document Intake",
    assessment: "MONTHLY CALIBRATION",
    credential: "DOC_OPERATOR",
    lessons: [
      { id: "E1", index: "E1", title: "The Intake Desk", desc: "Where paper becomes ledger.", minutes: 30 },
      { id: "E2", index: "E2", title: "Naming & Filing", desc: "One convention, no exceptions.", minutes: 25 },
      { id: "E3", index: "E3", title: "Photo Standards", desc: "Light, scale, timestamp.", minutes: 30 },
      { id: "E4", index: "E4", title: "Timestamp Doctrine", desc: "The clock is a witness.", minutes: 20 },
      { id: "E5", index: "E5", title: "Rejection & Remedy", desc: "Every rejection states its fix.", minutes: 30 },
      { id: "E6", index: "E6", title: "The Calibration Set", desc: "Twenty documents, known answers.", minutes: 35 },
      { id: "E7", index: "E7", title: "Monthly Calibration Exam", desc: "Stay sharp or step back.", minutes: 25 },
    ],
  },
  {
    key: "F",
    title: "Buyer Literacy",
    assessment: "NONE",
    credential: "NONE",
    optional: true,
    lessons: [
      { id: "F1", index: "F1", title: "Reading a Receipt Card", desc: "Five badges, one cup score, one farmgate.", minutes: 15 },
      { id: "F2", index: "F2", title: "The Five Badges", desc: "What each glyph proves.", minutes: 20 },
      { id: "F3", index: "F3", title: "Floor, Share & the 80/20 Rule", desc: "Where the money went, in mono.", minutes: 15 },
    ],
  },
];

interface LiveCourseRow {
  id: string;
  module: string;
  title: string;
  description: string | null;
  duration_min: number | null;
}

export function useCurriculum(): Track[] {
  const [live, setLive] = useState<LiveCourseRow[]>([]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase
          .from("courses")
          .select("id,module,title,description,duration_min")
          .order("sort_order");
        if (!cancelled && !error && data) setLive(data as LiveCourseRow[]);
      } catch {
        /* locked curriculum stands */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return useMemo(() => {
    return LOCKED_CURRICULUM.map((track) => ({
      ...track,
      lessons: track.lessons.map((lesson) => {
        const row = live.find((c) => c.title.startsWith(`${lesson.index} ·`) || c.title.startsWith(`${lesson.index} `));
        if (!row) return lesson;
        const title = row.title.replace(/^[A-F]\d+\s*[·\-—]\s*/, "");
        return {
          ...lesson,
          title: title || lesson.title,
          desc: row.description ?? lesson.desc,
          minutes: row.duration_min ?? lesson.minutes,
        };
      }),
    }));
  }, [live]);
}

/* ---------------- Credentials ---------------- */

export type CredentialState = "active" | "expiring" | "stale" | "lapsed";

export interface Credential {
  code: string;
  note: string;
  state: CredentialState;
  detail: string;
}

export const INITIAL_CREDENTIALS: Credential[] = [
  { code: "CUPPER_TIER_1", note: "EXTERNAL Q-GRADER · 3-YR", state: "active", detail: "ISSUED 2024-06 · VALID TO 2027-06" },
  { code: "CUPPER_TIER_2", note: "ANNUAL — FLAGSHIP", state: "expiring", detail: "RENEW IN 21 DAYS" },
  { code: "CUPPER_PANEL", note: "PANEL SEAT", state: "stale", detail: "62% — TRACK A LESSONS A5–A8 REMAIN" },
  { code: "SAMPLE_CUSTODY", note: "CABINET KEYHOLDER", state: "active", detail: "ISSUED 2025-09 · DRILL LOGGED" },
  { code: "EXCEPTION_ADJUDICATOR", note: "DISPUTE DESK", state: "stale", detail: "AVAILABLE — TRACK C" },
  { code: "DOC_OPERATOR", note: "MONTHLY CALIBRATION", state: "lapsed", detail: "LAPSED — REMEDY: RE-SIT E7 CALIBRATION →" },
  { code: "COLLECTOR_PASSTHROUGH_ATTESTED", note: "80/20 REGISTER", state: "active", detail: "ATTESTED 2025-11 · ≥80% PASS-THROUGH" },
  { code: "PRODUCER_ONBOARDED", note: "ADVISORY — NEVER GATES PAYMENT", state: "stale", detail: "AVAILABLE — TRACK D" },
];

/* ---------------- Mentors ---------------- */

export interface Mentor {
  name: string;
  credential: string;
  langs: string;
  slots: number;
}

export const MENTORS: Mentor[] = [
  { name: "Q-Grader L. Tran", credential: "CUPPER_TIER_1", langs: "EN/VI", slots: 3 },
  { name: "Q-Grader M. Pham", credential: "CUPPER_PANEL", langs: "EN", slots: 1 },
  { name: "Hana Choi", credential: "CUPPER_TIER_1", langs: "EN/VI/KO", slots: 2 },
];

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

/* ---------------- Quiz ---------------- */

export interface QuizQuestion {
  q: string;
  answers: string[];
  correct: number;
}

/** Five questions for lesson D2 — the worked $3,420 receipt. Generic bank for others. */
export function quizFor(lesson: Lesson): QuizQuestion[] {
  if (lesson.id === "D2") {
    return [
      {
        q: "1,000 lb at 84 points: what does the floor pay first?",
        answers: ["$3,000", "$3,420", "$420", "$2,580"],
        correct: 0,
      },
      {
        q: "A cup score of 84 sits in which revenue-share band?",
        answers: ["50%", "35%", "20%", "10%"],
        correct: 1,
      },
      q3(),
      {
        q: "Total on the worked receipt: floor plus share equals…",
        answers: ["$3,000", "$3,420 = $3.42/lb", "$3,120", "$4,200"],
        correct: 1,
      },
      {
        q: "The share is settled within…",
        answers: ["30 BD", "7 BD", "15 BD", "90 BD"],
        correct: 2,
      },
    ];
  }
  return [
    {
      q: "The creed of every lesson on this platform:",
      answers: [
        "If you did not write it down, it did not happen.",
        "Taste is personal.",
        "The market decides.",
        "Trust your instincts.",
      ],
      correct: 0,
    },
    {
      q: "Which comes first on this platform?",
      answers: ["Adjectives", "Numbers", "Stories", "Awards"],
      correct: 1,
    },
    q3(),
    {
      q: "The floor under the worked examples is…",
      answers: ["$2.50/lb", "$3.00/lb", "$3.50/lb", "$4.00/lb"],
      correct: 1,
    },
    {
      q: "A failed quiz attempt means…",
      answers: [
        "You are removed from the track",
        "Review the named blocks and re-sit — the remedy is stated",
        "Nothing is recorded",
        "The fee doubles",
      ],
      correct: 1,
    },
  ];
}

function q3(): QuizQuestion {
  return {
    q: "The pass mark for certification quizzes is…",
    answers: ["60%", "70%", "80%", "100%"],
    correct: 2,
  };
}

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
