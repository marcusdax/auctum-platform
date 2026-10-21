import type { PersonaTier, Tool } from "@/lib/fallback-data";

/**
 * Locked tool registry for the Four Doors page (doors.md — verbatim slugs).
 * Live Supabase `tools` rows take precedence when a tier returns exactly the
 * locked count; otherwise the page degrades to this registry so the
 * structural counts (6 / 8 / 12 / 4) never break.
 */

function mkTool(tier: PersonaTier, rank: number, slug: string, name: string, i: number): Tool {
  return { id: `locked-${tier}-${i}`, slug, name, primitive: "biz", owner_tier: tier, owner_rank: rank };
}

const farmer: [string, string][] = [
  ["agronomy-scorecard", "Agronomy Scorecard"],
  ["price-benchmark", "Price Benchmark"],
  ["income-guarantee-tracker", "Income-Guarantee Tracker"],
  ["harvest-log", "Harvest Log"],
  ["plot-map", "Plot Map"],
  ["learn-catalog", "Learn Catalog"],
];

const roaster: [string, string][] = [
  ["lot-verify", "Lot Verify"],
  ["recipe-versioning", "Recipe Versioning"],
  ["menu-builder", "Menu Builder"],
  ["counterparty-score", "Counterparty Score"],
  ["order-pipeline", "Order Pipeline"],
  ["cooperative-purchase", "Cooperative Purchase"],
  ["compliance-license", "Compliance License"],
  ["marketing-composer", "Marketing Composer"],
];

const shop: [string, string][] = [
  ["menu-engineering", "Menu Engineering"],
  ["loyalty", "Loyalty"],
  ["pos-integration", "POS Integration"],
  ["seo-pages", "SEO Pages"],
  ["review-aggregation", "Review Aggregation"],
  ["margin-dashboard", "Margin Dashboard"],
  ["qr-generator", "QR Generator"],
  ["story-ledger", "Story Ledger"],
  ["customer-feed", "Customer Feed"],
  ["curated-lots", "Curated Lots"],
  ["schema-export", "Schema Export"],
  ["procurement-ledger", "Procurement Ledger"],
];

export const LOCKED_TOOLS: Record<"farmer" | "roaster" | "shop", Tool[]> = {
  farmer: farmer.map(([s, n], i) => mkTool("farmer", 1, s, n, i)),
  roaster: roaster.map(([s, n], i) => mkTool("roaster", 2, s, n, i)),
  shop: shop.map(([s, n], i) => mkTool("shop", 3, s, n, i)),
};

/** Consumer inheritance — transparency, not tools (4 chips, doors.md S5). */
export const CONSUMER_CHIPS = ["trust-home", "scan-to-story", "follow-graph", "discovery"] as const;

export const EXPECTED_COUNTS = { farmer: 6, roaster: 8, shop: 12, consumer: 4 } as const;

/**
 * Merge live tools with the locked registry. Live rows win when they match
 * the locked structural count for the tier; otherwise fall back.
 */
export function toolsForTier(live: Tool[], tier: "farmer" | "roaster" | "shop"): Tool[] {
  const locked = LOCKED_TOOLS[tier];
  const mine = live.filter((t) => t.owner_tier === tier);
  return mine.length === locked.length ? mine : locked;
}
