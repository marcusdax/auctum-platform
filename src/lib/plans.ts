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

export type PlanCode =
  | "farmer_free"
  | "consumer_free"
  | "roaster_pro"
  | "roaster_business"
  | "roaster_scale"
  | "roaster_founding"
  | "shop_pro"
  | "shop_business"
  | "shop_scale"
  | "shop_founding"
  | "cupper_pro";

export interface Plan {
  code: PlanCode;
  persona_tier: PersonaTier;
  name: string;
  amount_cents: number;
  interval: "month";
  rank: number; // higher rank includes lower ranks of the same tier
  blurb: string;
  features: string[];
  /** shop plans are priced per location (checkout quantity = locations) */
  perLocation?: boolean;
  /** Founding-50: exactly half of Business, locked 24 months, closes after 50 founding subscriptions */
  founding?: boolean;
}

/** Founding-50 terms (the catalog is the only place these numbers live). */
export const FOUNDING = { seats: 50, lockMonths: 24 } as const;

const tools = (...slugs: string[]) => slugs.map((s) => `tool:${s}`);

export const FARMER_TOOLS = tools(
  "agronomy-scorecard",
  "price-benchmark",
  "income-guarantee-tracker",
  "harvest-log",
  "plot-map",
  "learn-catalog",
  "farm-products",
  "farm-orders",
  "buyers-crm",
  "fermentation-lab",
  "crop-health",
  "field-intelligence",
  "farm-management",
  "sensor-monitor",
  "eudr-compliance",
  "marketing-studio",
  "lot-provenance-share"
);
/** Free for farmers only (has_feature scopes free non-tool features to the plan's persona). Marketing email capped at 500/month on unpaid plans. */
export const FARMER_BIZ_FEATURES = ["biz:crm", "biz:orders", "biz:products", "biz:campaigns"];
const ROASTER_PRO_TOOLS = tools("lot-verify", "recipe-versioning", "menu-builder", "counterparty-score", "order-pipeline", "cooperative-purchase", "marketing-composer", "roaster-customer-feed", "sales-orders", "roaster-products", "eudr-supplier-check", "eudr-dds-import", "blend-eudr-validator", "procurement-advisor", "roast-cost-calculator", "market-intelligence");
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
  "vendors",
  "eudr-transparency-badge",
  "procurement-eudr-status",
  "ai-menu-copy",
  "customer-insights"
);

/** Shop Business adds the marketing-automation layer inside Customer Feed. */
export const SHOP_BUSINESS_FEATURES = ["shop:campaigns", "shop:automations", "shop:crm", "locations:multi"];
const SHOP_BUSINESS = [...SHOP_TOOLS, "biz:orders", "biz:products", ...SHOP_BUSINESS_FEATURES, "biz:crm", "biz:campaigns", "biz:automations"];
/** Flavor Foundry Phase 6: verified farmer-roaster relationships and De Novo lots are bundled into Roaster Business ($199) and up. Farmers are always free. */
export const FOUNDRY_FEATURES = { verifiedRelationships: "foundry:verified-relationships", deNovo: "foundry:de-novo" } as const;
const FOUNDRY_BUSINESS = [FOUNDRY_FEATURES.verifiedRelationships, FOUNDRY_FEATURES.deNovo];
const ROASTER_BUSINESS = [...ROASTER_PRO_TOOLS, "tool:compliance-license", "seats:multi", ...ROASTER_PRO_BIZ, "biz:campaigns", "biz:automations", ...FOUNDRY_BUSINESS];
/** Scale = Business + multi-seat and multi-location (SPEC §5.1). */
const SCALE_EXTRAS = ["seats:multi", "locations:multi"];
const uniq = (xs: string[]) => [...new Set(xs)];

/** Sales Funnel (src/lib/funnel.ts): board + referral free for every persona; capture on Pro; nurture + attribution on Business; multi-location on Scale. */
const FUNNEL_FREE = ["funnel:board", "funnel:referral"];
const FUNNEL_PRO = [...FUNNEL_FREE, "funnel:capture"];
const FUNNEL_BUSINESS = [...FUNNEL_PRO, "funnel:nurture", "funnel:attribution"];
const FUNNEL_SCALE = [...FUNNEL_BUSINESS, "funnel:multi-location"];

export const PLANS: Plan[] = [
  { code: "farmer_free", persona_tier: "farmer", name: "Farmer", amount_cents: 0, interval: "month", rank: 0, blurb: "Free forever — every farmer tool, your products and orders, buyers CRM and buyer updates, Learn, Feed, Trust.", features: [...FARMER_TOOLS, ...FARMER_BIZ_FEATURES, ...FUNNEL_FREE] },
  { code: "consumer_free", persona_tier: "consumer", name: "Cupper", amount_cents: 0, interval: "month", rank: 0, blurb: "Free — Your profile, scan-to-story, follow, Feed, Learn, share cups, and the Table Kit: a score card from your own scores, a profile cover from your photograph, and table invites.", features: [...FUNNEL_FREE] },
  {
    code: "cupper_pro",
    persona_tier: "consumer",
    name: "Cupper Pro",
    amount_cents: 1900,
    interval: "month",
    rank: 1,
    blurb: "Everything free, plus up to 3 sample packages a month, shared cupping sessions, export, and the Cupper Pro Table Kit (credential card from your real scores; cover drafts when AI backgrounds are on, never on a score card) — for certified cuppers (CUPPER_TIER_1 or CUPPER_TIER_2, earned free in Learn).",
    features: ["cupper:samples", ...FUNNEL_FREE],
  },
  {
    code: "roaster_pro",
    persona_tier: "roaster",
    name: "Roaster Pro",
    amount_cents: 7900,
    interval: "month",
    rank: 1,
    blurb: "16 Roaster tools: lot verification & intake QC, recipe versioning & Artisan import, catalog & price lists, counterparty score, order pipeline & RFQ, cooperative purchase & order cycles, marketing composer, products & storefront, sales orders & invoices, customer feed & CRM, plus EUDR attestation & AI pricing tools.",
    features: [...ROASTER_PRO_TOOLS, ...ROASTER_PRO_BIZ, ...FUNNEL_PRO],
  },
  {
    code: "roaster_business",
    persona_tier: "roaster",
    name: "Roaster Business",
    amount_cents: 19900,
    interval: "month",
    rank: 2,
    blurb: "Everything in Pro + email campaigns and automations, License Compliance (distillers), multi-seat, verified farmer relationships with direct lot requests, and De Novo lots.",
    features: [...ROASTER_BUSINESS, ...FUNNEL_BUSINESS],
  },
  {
    code: "roaster_scale",
    persona_tier: "roaster",
    name: "Roaster Scale",
    amount_cents: 39900,
    interval: "month",
    rank: 3,
    blurb: "Everything in Business for multi-facility roasters — several facilities and a team on one account; custom volume.",
    features: uniq([...ROASTER_BUSINESS, ...SCALE_EXTRAS, ...FUNNEL_SCALE]),
  },
  {
    code: "roaster_founding",
    persona_tier: "roaster",
    name: "Founding Roaster (24 mo)",
    amount_cents: 9950,
    interval: "month",
    rank: 2,
    blurb: "Roaster Business at half price, locked for 24 months — for the first 50 paying members, with the Founding Member badge.",
    features: [...ROASTER_BUSINESS, ...FUNNEL_BUSINESS],
    founding: true,
  },
  {
    code: "shop_pro",
    persona_tier: "shop",
    name: "Shop Pro",
    amount_cents: 6900,
    interval: "month",
    rank: 1,
    perLocation: true,
    blurb: "All 18 shop tools: POS & inventory, online store & orders, vendors, menu engineering & recipe costing, loyalty, punch cards & referrals, QR print batches, reviews, SEO & schema, story ledger, procurement, plus EUDR transparency badges & AI menu copy.",
    features: [...SHOP_TOOLS, "biz:orders", "biz:products", ...FUNNEL_PRO],
  },
  {
    code: "shop_business",
    persona_tier: "shop",
    name: "Shop Business",
    amount_cents: 17900,
    interval: "month",
    rank: 2,
    perLocation: true,
    blurb: "Everything in Shop Pro + email campaigns, automations, CRM and multi-location.",
    features: [...SHOP_BUSINESS, ...FUNNEL_BUSINESS],
  },
  {
    code: "shop_scale",
    persona_tier: "shop",
    name: "Shop Scale",
    amount_cents: 34900,
    interval: "month",
    rank: 3,
    perLocation: true,
    blurb: "Everything in Business for groups and franchises — multi-seat teams across locations; custom pricing from 5 locations.",
    features: uniq([...SHOP_BUSINESS, ...SCALE_EXTRAS, ...FUNNEL_SCALE]),
  },
  {
    code: "shop_founding",
    persona_tier: "shop",
    name: "Founding Shop (24 mo)",
    amount_cents: 8950,
    interval: "month",
    rank: 2,
    perLocation: true,
    blurb: "Shop Business at half price, locked for 24 months — for the first 50 paying members, with the Founding Member badge.",
    features: [...SHOP_BUSINESS, ...FUNNEL_BUSINESS],
    founding: true,
  },
];

export const planByCode = (code: string) => PLANS.find((p) => p.code === code);
export const paidPlansFor = (tier: PersonaTier) => PLANS.filter((p) => p.persona_tier === tier && p.amount_cents > 0 && !p.founding);
/** "$69/mo", "$89.50/mo" — whole dollars drop the cents. */
export const fmtMoney = (cents: number) => `$${cents % 100 === 0 ? (cents / 100).toFixed(0) : (cents / 100).toFixed(2)}`;
export const fmtPrice = (cents: number) => (cents === 0 ? "$0" : `${fmtMoney(cents)}/mo`);
/** The plan's price with its unit ("/location/mo" for shops). */
export const fmtPlanPrice = (p: Plan) => (p.amount_cents === 0 ? "$0" : `${fmtMoney(p.amount_cents)}${p.perLocation ? "/location" : ""}/mo`);
/** Business plan whose features a founding plan carries. */
export const foundingFor = (tier: PersonaTier) => PLANS.find((p) => p.persona_tier === tier && p.founding);

/** Free features every visitor has (farmer tools are free forever). */
/** Circle entry cards only link to /app/circle (gated by its own RPCs), so they are open to every plan. */
export const FREE_FEATURES = new Set<string>([...FARMER_TOOLS, "tool:roaster-circle", "tool:shop-circle", "tool:marketing-studio"]);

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
  // founding seats are limited, so a locked tool names the standing plan; the paywall offers founding beside it
  return PLANS.filter((p) => p.persona_tier === tier && !p.founding && p.features.includes(feature)).sort((a, b) => a.amount_cents - b.amount_cents)[0];
}

/**
 * Door 06 ("The Steward") Commercial Ladder — Proposed placement, billing off until M4 (April 1, 2027).
 * Kept distinct from PLANS to preserve SQL billing_plans seed catalog parity while surfacing the full pricing ladder.
 */
export const DOOR06_BILLING_START = "April 1, 2027 (M4)" as const;

export interface Door06Plan {
  code: "steward_exporter" | "steward_import_house" | "steward_masternex_enterprise" | "steward_sovereign_enclave";
  name: string;
  monthlyUsd: number;
  annualUsd: number;
  tradeFeePct: number;
  foundingTradeFeePct: number;
  blurb: string;
  ringIsolation: string;
  highlights: string[];
}

export const DOOR06_PLANS: Door06Plan[] = [
  {
    code: "steward_exporter",
    name: "Exporter (Door 06)",
    monthlyUsd: 499,
    annualUsd: 5988,
    tradeFeePct: 2.0,
    foundingTradeFeePct: 1.25,
    blurb: "Origin export houses & regional mills coordinating collector networks, pre-Tết settlement, and geopandas plot verification.",
    ringIsolation: "Ring 4 in-country node + Ring 3 exporter vault",
    highlights: [
      "Collector Partner Desk & Zalo/SMS split receipts",
      "geopandas EUDR polygon overlap validator",
      "GAP-3 & NADE-2.0 floor pass-through monitor",
      "Logistics OCR & Container Seal mass-balance check",
    ],
  },
  {
    code: "steward_import_house",
    name: "Import House (Door 06)",
    monthlyUsd: 1499,
    annualUsd: 17988,
    tradeFeePct: 2.0,
    foundingTradeFeePct: 1.25,
    blurb: "EU/US legal Operators managing hundreds of farms and dozens of roasters with 4-ring per-buyer disclosure grants.",
    ringIsolation: "Full Ring 1–4 relationship firewall + Sovereign Shield",
    highlights: [
      "Operator DDS Desk + offline EU verification bundles",
      "Sealed Offer Sheet (Ed25519 signed summary proofs with private fields withheld)",
      "Per-buyer, per-lot Ring 2 disclosure grant matrix",
      "TimesFM quantile corridor & counterparty VaR desk",
    ],
  },
  {
    code: "steward_masternex_enterprise",
    name: "MASTERNEX Enterprise Desk",
    monthlyUsd: 2000,
    annualUsd: 24000,
    tradeFeePct: 1.5,
    foundingTradeFeePct: 1.25,
    blurb: "Multi-corridor commodity & specialty desks with embedded Superset Tenant-RLS analytics and PRINCE federated benchmarking.",
    ringIsolation: "Dedicated VPC tenant RLS + ML-KEM-1024 / ML-DSA-87",
    highlights: [
      "Embedded Apache Superset Tenant-RLS guest frames",
      "PRINCE federated benchmarking (raw books stay in enclave)",
      "50,000-farm corridor mapping & customs exception routing",
      "Custom WORM ERP / TRACES-NT webhook pipelines",
    ],
  },
];

