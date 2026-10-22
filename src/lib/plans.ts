/**
 * Subscription catalog + entitlements — single source of truth.
 *
 * The billing migration's `billing_plans` seed rows are generated from this
 * file (scripts/gen-billing-migration.ts), and the paywall reads the same
 * feature keys, so price, plan and gate can never drift apart.
 *
 * Farmers and consumers are free forever. Floor payments are never gated.
 */
import type { PersonaTier } from "@/lib/fallback-data";

export type PlanCode = "farmer_free" | "consumer_free" | "roaster_pro" | "roaster_business" | "shop_pro" | "shop_business";

export interface Plan {
  code: PlanCode;
  persona_tier: PersonaTier;
  name: string;
  amount_cents: number;
  interval: "month";
  rank: number; // higher rank includes lower ranks of the same tier
  blurb: string;
  features: string[];
}

const tools = (...slugs: string[]) => slugs.map((s) => `tool:${s}`);

export const FARMER_TOOLS = tools("agronomy-scorecard", "price-benchmark", "income-guarantee-tracker", "harvest-log", "plot-map", "learn-catalog", "farm-products", "farm-orders", "buyers-crm");
/** Free for farmers only (has_feature scopes free non-tool features to the plan's persona). Marketing email capped at 500/month on unpaid plans. */
export const FARMER_BIZ_FEATURES = ["biz:crm", "biz:orders", "biz:products", "biz:campaigns"];
const ROASTER_PRO_TOOLS = tools("lot-verify", "recipe-versioning", "menu-builder", "counterparty-score", "order-pipeline", "cooperative-purchase", "marketing-composer", "roaster-customer-feed", "sales-orders", "roaster-products");
const ROASTER_PRO_BIZ = ["biz:crm", "biz:orders", "biz:products"];
const SHOP_TOOLS = tools(
  "menu-engineering",
  "loyalty",
  "pos-integration",
  "seo-pages",
  "review-aggregation",
  "margin-dashboard",
  "qr-generator",
  "story-ledger",
  "customer-feed",
  "curated-lots",
  "schema-export",
  "procurement-ledger",
  "online-store",
  "vendors"
);

/** Shop Business adds the marketing-automation layer inside Customer Feed. */
export const SHOP_BUSINESS_FEATURES = ["shop:campaigns", "shop:automations", "shop:crm", "locations:multi"];

export const PLANS: Plan[] = [
  { code: "farmer_free", persona_tier: "farmer", name: "Farmer", amount_cents: 0, interval: "month", rank: 0, blurb: "Free forever — every farmer tool, your products and orders, buyers CRM and buyer updates, Learn, Feed, Trust.", features: [...FARMER_TOOLS, ...FARMER_BIZ_FEATURES] },
  { code: "consumer_free", persona_tier: "consumer", name: "Cupper", amount_cents: 0, interval: "month", rank: 0, blurb: "Free — Trust home, scan-to-story, follow, Feed, Learn.", features: [] },
  {
    code: "roaster_pro",
    persona_tier: "roaster",
    name: "Roaster Pro",
    amount_cents: 4900,
    interval: "month",
    rank: 1,
    blurb: "Ten roaster tools: lot verification & intake QC, recipe versioning & Artisan import, catalog & price lists, counterparty score, order pipeline & RFQ, cooperative purchase & order cycles, marketing composer, products & storefront, sales orders & invoices, customer feed & CRM.",
    features: [...ROASTER_PRO_TOOLS, ...ROASTER_PRO_BIZ],
  },
  {
    code: "roaster_business",
    persona_tier: "roaster",
    name: "Roaster Business",
    amount_cents: 14900,
    interval: "month",
    rank: 2,
    blurb: "Everything in Pro + email campaigns and automations, License Compliance (distillers), multi-seat.",
    features: [...ROASTER_PRO_TOOLS, "tool:compliance-license", "seats:multi", ...ROASTER_PRO_BIZ, "biz:campaigns", "biz:automations"],
  },
  {
    code: "shop_pro",
    persona_tier: "shop",
    name: "Shop Pro",
    amount_cents: 4900,
    interval: "month",
    rank: 1,
    blurb: "All 14 shop tools: POS & inventory, online store & orders, vendors, menu engineering & recipe costing, loyalty, punch cards & referrals, QR print batches, reviews, SEO & schema, story ledger, procurement.",
    features: [...SHOP_TOOLS, "biz:orders", "biz:products"],
  },
  {
    code: "shop_business",
    persona_tier: "shop",
    name: "Shop Business",
    amount_cents: 14900,
    interval: "month",
    rank: 2,
    blurb: "Everything in Shop Pro + email campaigns, automations, CRM and multi-location.",
    features: [...SHOP_TOOLS, "biz:orders", "biz:products", ...SHOP_BUSINESS_FEATURES, "biz:crm", "biz:campaigns", "biz:automations"],
  },
];

export const planByCode = (code: string) => PLANS.find((p) => p.code === code);
export const paidPlansFor = (tier: PersonaTier) => PLANS.filter((p) => p.persona_tier === tier && p.amount_cents > 0);
export const fmtPrice = (cents: number) => (cents === 0 ? "$0" : `$${(cents / 100).toFixed(0)}/mo`);

/** Free features every visitor has (farmer tools are free forever). */
export const FREE_FEATURES = new Set<string>(FARMER_TOOLS);

/** Customer-feed sub-tabs that need Shop Business. */
export const SUBTAB_FEATURE: Record<string, string> = {
  "customer-feed:EMAIL CAMPAIGNS": "shop:campaigns",
  "customer-feed:AUTOMATIONS": "shop:automations",
  "customer-feed:CRM": "shop:crm",
  "roaster-customer-feed:EMAIL CAMPAIGNS": "biz:campaigns",
  "roaster-customer-feed:AUTOMATIONS": "biz:automations",
};

/** The cheapest plan that grants a feature for a tier, if any. */
export function cheapestPlanFor(feature: string, tier: PersonaTier): Plan | undefined {
  return PLANS.filter((p) => p.persona_tier === tier && p.features.includes(feature)).sort((a, b) => a.amount_cents - b.amount_cents)[0];
}
