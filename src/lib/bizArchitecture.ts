/**
 * Pure organizational & conceptual model for /app/biz (The Unified Ledger Desk).
 *
 * Groups all 7 AUCTUM Platform Desks, the 5 Cross-Chain Shared Pillars pinned at
 * the top Spine, the 14 Cloud Workbench engines, and the 4 Functional Tool Clusters
 * for each B2B tier (Farmer 17, Roaster 19, Shop 20 = 56 tools).
 */
import type { DeskTool, PersonaTier } from "@/components/primitives/data";
import type { ActiveSpecialistDesk, PersonaDeskId } from "@/lib/personaDesks";

export type DeskTabId = PersonaDeskId;
export type B2BTier = "farmer" | "roaster" | "shop";

export interface DeskClusterSpec {
  id: string;
  order: string;
  title: string;
  subtitle: string;
  slugs: readonly string[];
}

export interface DeskToolCluster {
  spec: DeskClusterSpec;
  tools: DeskTool[];
}

export interface SharedSpinePillar {
  id: "compliance" | "pairing" | "studio" | "growth" | "cloud";
  code: string;
  title: string;
  rationale: string;
  badge: string;
  scopes: readonly DeskTabId[];
}

export interface CloudEngineLink {
  tab:
    | "chat"
    | "curriculum"
    | "fermentation"
    | "masternex"
    | "brand"
    | "ndvi"
    | "audit"
    | "decisions"
    | "search"
    | "docs"
    | "audio"
    | "images"
    | "custody"
    | "sci"
    | "map";
  label: string;
  detail: string;
  to: string;
}

export interface CloudEngineGroup {
  id: "agronomy" | "governance" | "multimodal";
  code: string;
  title: string;
  summary: string;
  engines: readonly CloudEngineLink[];
}

export interface NonB2BWorkflowCard {
  id: string;
  kicker: string;
  title: string;
  detail: string;
  ctaLabel: string;
  to: string;
}

/** Tool slugs intentionally highlighted as cross-chain bridges inside functional clusters. */
export const SHARED_TOOL_SLUGS = new Set<string>([
  "marketing-studio",
  "marketing-studio-pro",
  "roaster-circle",
  "shop-circle",
  "eudr-compliance",
  "lot-provenance-share",
  "eudr-supplier-check",
  "eudr-dds-import",
  "blend-eudr-validator",
  "eudr-transparency-badge",
  "procurement-eudr-status",
  "qr-generator",
  "story-ledger",
  "lot-space",
]);

export function isSharedSpineSlug(slug: string): boolean {
  return SHARED_TOOL_SLUGS.has(slug);
}

/**
 * Five cross-chain pillars pinned at the top of /app/biz.
 * They sit above all 7 Desks because every persona reads or writes across them,
 * eliminating duplicate navigation hunting inside 17–20 tool grids.
 */
export const SHARED_SPINE_PILLARS: readonly SharedSpinePillar[] = [
  {
    id: "compliance",
    code: "SPINE 01",
    title: "EUDR & Export Proof Gate",
    rationale: "Plot export readiness, supplier attestations, DDS dossiers, Merkle cards, and EU AI Act Art. 12 log.",
    badge: "COMPLIANCE",
    scopes: ["farmer", "collector", "roaster", "steward", "warehouse", "shop", "consumer", "patron"],
  },
  {
    id: "pairing",
    code: "SPINE 02",
    title: "Field Hardware & Sync",
    rationale: "15-min Ed25519 QR handset pairing, device key revocation, and 2G offline outbox parity.",
    badge: "EDGE SYNC",
    scopes: ["farmer", "collector", "roaster", "steward", "warehouse", "shop"],
  },
  {
    id: "studio",
    code: "SPINE 03",
    title: "Marketing Studio & Provenance QR",
    rationale: "Per-desk marketing studio with growth playbooks, channel engine, connected packaging QR, compliance alerts, unit economics, and poster studio.",
    badge: "6 MODULES",
    scopes: ["farmer", "collector", "roaster", "steward", "warehouse", "shop", "consumer", "patron"],
  },
  {
    id: "growth",
    code: "SPINE 04",
    title: "Circles & Sales Funnel",
    rationale: "Shared Cupper Pro tasting circles and Attract → Capture → Nurture → Convert → Retain → Refer board.",
    badge: "GROWTH",
    scopes: ["farmer", "collector", "roaster", "steward", "warehouse", "shop", "consumer", "patron"],
  },
  {
    id: "cloud",
    code: "SPINE 05",
    title: "Cloud AI & Scientific Suite",
    rationale: "14 AI/ML workbench engines, 8 domain calculators, Sentinel-2 NDVI telemetry, and MASTERNEX audit.",
    badge: "14 ENGINES · 8 LABS",
    scopes: ["farmer", "collector", "roaster", "steward", "warehouse", "shop", "consumer", "patron"],
  },
];

/** Complete 14-tab Cloud AI & Scientific catalog grouped by operational function. */
export const CLOUD_ENGINE_GROUPS: readonly CloudEngineGroup[] = [
  {
    id: "agronomy",
    code: "SUITE A",
    title: "Agronomy, Fermentation & Science Labs",
    summary: "Crop pathology, Sentinel-2 vegetation alerts, K-Dense kinetics, and the 8 domain calculators.",
    engines: [
      { tab: "ndvi", label: "Sentinel-2 NDVI Alerts", detail: "Canopy & hydric stress alerts + FCM warnings", to: "/app/cloud?tab=ndvi" },
      { tab: "fermentation", label: "K-Dense Fermentation Lab", detail: "VOC, pH, °C & aw 0.53–0.58 bioprocess twins", to: "/app/cloud?tab=fermentation" },
      { tab: "curriculum", label: "Omni-Expert Curriculum", detail: "Roast curves, CQI rubrics & field protocols", to: "/app/cloud?tab=curriculum" },
      { tab: "sci", label: "8 Scientific Calculators", detail: "C-Market FX, .alog, blends, CRM, carbon & espresso", to: "/app/cloud?tab=sci" },
    ],
  },
  {
    id: "governance",
    code: "SUITE B",
    title: "Gate, Attribution & Custody Chain",
    summary: "Calibrated EUDR verdicts, WORM ledger hashes, 56-tool parity audits, and brand guardrails.",
    engines: [
      { tab: "decisions", label: "Decisions Gate", detail: "Calibrated Art. 9 EUDR & exception triage", to: "/app/cloud?tab=decisions" },
      { tab: "masternex", label: "MASTERNEX Attribution", detail: "SHA-256 chain & multi-actor upside proof", to: "/app/cloud?tab=masternex" },
      { tab: "custody", label: "6-Domain Custody & SQL", detail: "Farm-to-cup custody events & audit logs", to: "/app/cloud?tab=custody" },
      { tab: "audit", label: "56-Tool Registry Audit", detail: "Live readiness & wiring across every desk", to: "/app/cloud?tab=audit" },
      { tab: "brand", label: "Brand Conformance Audit", detail: "Burlap token & copy compliance check", to: "/app/cloud?tab=brand" },
    ],
  },
  {
    id: "multimodal",
    code: "SUITE C",
    title: "Multimodal Copartner, Docs & Voice",
    summary: "Streaming scientific chat, COA/B/L parsing, bilingual field audio, and asset synthesis.",
    engines: [
      { tab: "chat", label: "Scientific Copartner", detail: "Gemini 4 streaming Q&A with citations", to: "/app/cloud?tab=chat" },
      { tab: "search", label: "Corpus & Evidence Search", detail: "Nature.com, FAO, and CQI vector lookup", to: "/app/cloud?tab=search" },
      { tab: "docs", label: "Document & COA Analyzer", detail: "Parse green specs, B/L, phyto & certificates", to: "/app/cloud?tab=docs" },
      { tab: "audio", label: "Live Bilingual Voice", detail: "Real-time VI / EN cupping & field briefing", to: "/app/cloud?tab=audio" },
      { tab: "images", label: "Visual Studio", detail: "Botanical plates & editorial packaging briefs", to: "/app/cloud?tab=images" },
    ],
  },
];

/**
 * Desk-scoped Cloud & Science Toolbox: maps the former global GCP toolbar tools
 * directly into each persona's Biz toolbox. Brand & 56-Tool Audits stay Admin-only.
 */
export const DESK_CLOUD_TOOLBOX: Record<DeskTabId, readonly CloudEngineLink[]> = {
  farmer: [
    { tab: "ndvi", label: "Sentinel-2 NDVI Alerts", detail: "Canopy & hydric stress alerts + plot warnings", to: "/app/cloud?tab=ndvi" },
    { tab: "fermentation", label: "K-Dense Fermentation Lab", detail: "VOC, pH, temperature & a_w bioprocess twins", to: "/app/cloud?tab=fermentation" },
    { tab: "curriculum", label: "Omni-Expert Agronomy Lab", detail: "Cultivation, drying & post-harvest protocols", to: "/app/cloud?tab=curriculum" },
    { tab: "audio", label: "Live Bilingual Field Voice", detail: "VI / EN / ES voice notes & translation", to: "/app/cloud?tab=audio" },
    { tab: "map", label: "Sentinel Plot Map", detail: "Plot polygons, elevation & boundary verification", to: "/map" },
  ],
  collector: [
    { tab: "docs", label: "Document & Receipt OCR", detail: "Parse buying receipts, weigh-slips & intake logs", to: "/app/cloud?tab=docs" },
    { tab: "audio", label: "Live Bilingual Field Voice", detail: "Hands-free buying-station voice logging", to: "/app/cloud?tab=audio" },
    { tab: "custody", label: "6-Domain Custody & SQL", detail: "Farm-to-lot custody chain & Merkle receipts", to: "/app/cloud?tab=custody" },
    { tab: "map", label: "Sentinel Plot Map", detail: "Verify grower parcel locations at buying time", to: "/map" },
  ],
  roaster: [
    { tab: "sci", label: "8 Scientific Calculators", detail: "C-Market FX, .alog curves, blends, COGS & carbon", to: "/app/cloud?tab=sci" },
    { tab: "fermentation", label: "K-Dense Fermentation Lab", detail: "Origin processing profiles & cup-score impact", to: "/app/cloud?tab=fermentation" },
    { tab: "docs", label: "Document & COA Analyzer", detail: "Parse green specs, moisture sheets & COAs", to: "/app/cloud?tab=docs" },
    { tab: "images", label: "Visual Studio", detail: "Origin bag cards & packaging briefs", to: "/app/cloud?tab=images" },
    { tab: "chat", label: "Scientific Copartner", detail: "Citation-backed roasting & green coffee Q&A", to: "/app/cloud?tab=chat" },
  ],
  steward: [
    { tab: "decisions", label: "Decisions Gate (EUDR)", detail: "Calibrated Art. 9 EUDR & Tier 1-3 exception triage", to: "/app/cloud?tab=decisions" },
    { tab: "docs", label: "Document & BOL Analyzer", detail: "Parse Bills of Lading, phyto & ICO certificates", to: "/app/cloud?tab=docs" },
    { tab: "custody", label: "6-Domain Custody & SQL", detail: "End-to-end lot custody & compliance audit logs", to: "/app/cloud?tab=custody" },
    { tab: "masternex", label: "MASTERNEX Attribution", detail: "SHA-256 chain & multi-actor settlement proof", to: "/app/cloud?tab=masternex" },
    { tab: "search", label: "Corpus & Evidence Search", detail: "FAO, ICO, SCA & peer-reviewed trade standards", to: "/app/cloud?tab=search" },
  ],
  warehouse: [
    { tab: "docs", label: "BOL / WR / DO Analyzer", detail: "Extract container, seal & bag counts for confirmation", to: "/app/cloud?tab=docs" },
    { tab: "decisions", label: "Tier 1-3 Exception Gate", detail: "48h release clock & quality-hold triage", to: "/app/cloud?tab=decisions" },
    { tab: "custody", label: "6-Domain Custody & SQL", detail: "Append-only receiving, split & release ledger", to: "/app/cloud?tab=custody" },
    { tab: "masternex", label: "MASTERNEX Attribution", detail: "Multi-importer wave & fee-share proof ledger", to: "/app/cloud?tab=masternex" },
    { tab: "map", label: "Port & Terminal Map", detail: "Port-adjacent drayage & facility context", to: "/map" },
  ],
  shop: [
    { tab: "images", label: "Visual Studio", detail: "Seasonal menu cards, table kits & origin signage", to: "/app/cloud?tab=images" },
    { tab: "sci", label: "Espresso & Margin Calculators", detail: "Extraction yield, recipe cost & bar margin", to: "/app/cloud?tab=sci" },
    { tab: "search", label: "Corpus & Origin Search", detail: "Brewing science & verified lot stories for staff", to: "/app/cloud?tab=search" },
    { tab: "chat", label: "Scientific Copartner", detail: "Dial-in, water chemistry & menu Q&A", to: "/app/cloud?tab=chat" },
  ],
  consumer: [
    { tab: "search", label: "Origin & Cupping Library", detail: "Explore verified origins, varieties & brew guides", to: "/app/cloud?tab=search" },
    { tab: "chat", label: "Coffee Copartner", detail: "Tasting notes, brewing ratios & lot provenance", to: "/app/cloud?tab=chat" },
    { tab: "map", label: "Origin Map", detail: "Follow verified lots back to the growing region", to: "/map" },
  ],
  patron: [
    { tab: "images", label: "Patron Visual Studio", detail: "Editorial atelier plates & commission covers", to: "/app/cloud?tab=images" },
    { tab: "masternex", label: "Attribution Ledger", detail: "Transparent royalty & artist credit provenance", to: "/app/cloud?tab=masternex" },
    { tab: "search", label: "Origin Research Search", detail: "Botanical & terroir references for commissions", to: "/app/cloud?tab=search" },
  ],
};

/** Admin-only workbench audits (never shown to regular members). */
export const ADMIN_CLOUD_TOOLS: readonly CloudEngineLink[] = [
  { tab: "brand", label: "Brand Conformance Audit", detail: "Token & copy compliance check (Admin only)", to: "/app/cloud?tab=brand" },
  { tab: "audit", label: "56-Tool Registry Audit", detail: "Live readiness & wiring across every desk (Admin only)", to: "/app/cloud?tab=audit" },
];

/** Functional clusters per B2B tier — 100% partition of LOCKED_TOOLS (17 Farmer, 19 Roaster, 20 Shop = 56). */
export const TOOL_CLUSTERS: Record<B2BTier, readonly DeskClusterSpec[]> = {
  farmer: [
    {
      id: "farmer-field-ops",
      order: "01",
      title: "Field Operations, Sensors & Fermentation",
      subtitle: "Offline harvests, plot polygons, biological fermentation protocols, and crop diagnostics.",
      slugs: [
        "harvest-log",
        "plot-map",
        "fermentation-lab",
        "crop-health",
        "field-intelligence",
        "sensor-monitor",
        "farm-management",
      ],
    },
    {
      id: "farmer-quality-floor",
      order: "02",
      title: "Quality, Pricing & $3.00/lb Floor",
      subtitle: "Protect farm-gate pricing against ICE benchmarks and track settlement guarantees.",
      slugs: ["agronomy-scorecard", "price-benchmark", "income-guarantee-tracker"],
    },
    {
      id: "farmer-direct-trade",
      order: "03",
      title: "Direct Trade, Orders & Buyers",
      subtitle: "List cherry, parchment, and green micro-lots directly to verified buyers.",
      slugs: ["farm-products", "farm-orders", "buyers-crm"],
    },
    {
      id: "farmer-export-learn",
      order: "04",
      title: "Export Readiness, Provenance & Learn",
      subtitle: "Buyer-ready export packets, scannable lot journeys, farm signage, and free courses.",
      slugs: ["eudr-compliance", "lot-provenance-share", "marketing-studio", "marketing-studio-pro", "lot-space", "learn-catalog"],
    },
  ],
  roaster: [
    {
      id: "roaster-foundry-cogs",
      order: "01",
      title: "Roasting, Recipes & Flavor Foundry",
      subtitle: "Diffed .alog profiles, 9-dial Foundry briefs, unit COGS, and distiller compliance.",
      slugs: ["recipe-versioning", "menu-builder", "roast-cost-calculator", "compliance-license"],
    },
    {
      id: "roaster-sourcing-qc",
      order: "02",
      title: "Green Sourcing, QC & Origin Intel",
      subtitle: "Verify intake badges, screen counterparties, and benchmark origin harvests.",
      slugs: ["lot-verify", "counterparty-score", "procurement-advisor", "market-intelligence"],
    },
    {
      id: "roaster-eudr-import",
      order: "03",
      title: "EUDR Compliance & Blend Attestation",
      subtitle: "Validate supplier declarations, check blend component coverage, and assemble DDS.",
      slugs: ["eudr-supplier-check", "blend-eudr-validator", "eudr-dds-import"],
    },
    {
      id: "roaster-wholesale-growth",
      order: "04",
      title: "Wholesale Pipeline, Storefront & Circles",
      subtitle: "Run offers to settlement, cooperative buys, wholesale storefronts, and tasting circles.",
      slugs: [
        "order-pipeline",
        "cooperative-purchase",
        "sales-orders",
        "roaster-products",
        "roaster-customer-feed",
        "marketing-composer",
        "roaster-circle",
        "marketing-studio",
        "marketing-studio-pro",
        "lot-space",
      ],
    },
  ],
  shop: [
    {
      id: "shop-bar-margin",
      order: "01",
      title: "Bar Menu, Margin & Selected Lots",
      subtitle: "Engineer drink profitability per SKU, verify lots on bar, and draft origin menu copy.",
      slugs: ["margin-dashboard", "menu-engineering", "ai-menu-copy", "curated-lots"],
    },
    {
      id: "shop-pos-procurement",
      order: "02",
      title: "POS, Procurement & Online Store",
      subtitle: "Connect register sales, log incoming green/roasted sacks, manage vendors, and sell bags.",
      slugs: ["pos-integration", "procurement-ledger", "vendors", "online-store"],
    },
    {
      id: "shop-guest-circle",
      order: "03",
      title: "Loyalty, Cupper Circle & Guest Insights",
      subtitle: "Turn regulars into Cupper Circle members backed by verified-transaction feedback.",
      slugs: ["loyalty", "customer-feed", "shop-circle", "review-aggregation", "customer-insights"],
    },
    {
      id: "shop-qr-transparency",
      order: "04",
      title: "Table QR, EUDR Transparency & Discovery",
      subtitle: "Bind every cup to live supplier attestations, bag QR badges, and schema.org search.",
      slugs: [
        "qr-generator",
        "eudr-transparency-badge",
        "procurement-eudr-status",
        "story-ledger",
        "marketing-studio",
        "marketing-studio-pro",
        "lot-space",
        "seo-pages",
        "schema-export",
      ],
    },
  ],
};

export const CONSUMER_DESK_WORKFLOWS: readonly NonB2BWorkflowCard[] = [
  {
    id: "table-kit-studio",
    kicker: "STUDIO OUTPUTS",
    title: "Table Kit — Score & Credential Cards",
    detail: "Publish your profile cover, export verifiable cupping scorecards from real sessions, and share table invites.",
    ctaLabel: "OPEN TABLE KIT",
    to: "/app/studio",
  },
  {
    id: "blind-cupping-tables",
    kicker: "SENSORY LEDGER",
    title: "Blind Cupping Tables & Feed",
    detail: "Join Tier 1 / Tier 2 blind cupping groups and record independent SCA evaluations tied directly to lots.",
    ctaLabel: "OPEN CUPPING FEED",
    to: "/app/feed",
  },
  {
    id: "cupper-pro-circle",
    kicker: "SAMPLE CIRCLE",
    title: "Cupper Pro Monthly Circle",
    detail: "Receive 3 curated origin sample boxes each month, scan pickup QRs, and earn referral credit.",
    ctaLabel: "OPEN MY CIRCLE",
    to: "/app/circle",
  },
  {
    id: "scan-to-story-verifier",
    kicker: "PROVENANCE AUDIT",
    title: "Scan-to-Story Proof Verifier",
    detail: "Inspect any bag's 5-badge ledger chain, farm-gate pass-through receipt, and EUDR deforestation proof.",
    ctaLabel: "OPEN TRUST LEDGER",
    to: "/trust",
  },
];

export const PATRON_DESK_WORKFLOWS: readonly NonB2BWorkflowCard[] = [
  {
    id: "patron-atelier",
    kicker: "PRIVATE ATELIER",
    title: "Patron Atelier & Dossier Cards",
    detail: "Generate provenance cards for active lot commissions, upload authentic photography, and mint monogram name cards.",
    ctaLabel: "OPEN PATRON ATELIER",
    to: "/app/studio",
  },
  {
    id: "commission-dossiers",
    kicker: "ACTIVE LOTS",
    title: "Commission Dossiers & Settlement",
    detail: "Follow House, Semi, and 6–18 month De Novo research lots across wet-mill, drying, and cupping clearance.",
    ctaLabel: "VIEW COMMISSIONS",
    to: "/app/market?tab=commissions",
  },
  {
    id: "flavor-foundry-spec",
    kicker: "BESPOKE BRIEF",
    title: "Flavor Foundry Specification",
    detail: "Compose custom process parameters across 9 fermentation & roast dials with equipped partner farms.",
    ctaLabel: "OPEN FLAVOR FOUNDRY",
    to: "/foundry",
  },
  {
    id: "patron-program-overview",
    kicker: "BY APPLICATION",
    title: "Patron Terms & Fee Transparency",
    detail: "$0 membership fee; every commission itemizes the farm payment, independent cupper fee, and AUCTUM ledger fee.",
    ctaLabel: "REVIEW PATRON BRIEF",
    to: "/patron",
  },
];

/** Groups `tools` into ordered functional clusters for the given B2B tier. */
export function groupToolsByCluster(tier: B2BTier, tools: DeskTool[]): DeskToolCluster[] {
  const bySlug = new Map(tools.map((t) => [t.slug, t]));
  const matched = new Set<string>();
  const clusters: DeskToolCluster[] = TOOL_CLUSTERS[tier].map((spec) => {
    const clusterTools: DeskTool[] = [];
    for (const slug of spec.slugs) {
      const found = bySlug.get(slug);
      if (found) {
        clusterTools.push(found);
        matched.add(slug);
      }
    }
    return { spec, tools: clusterTools };
  });

  // Defensive catch-all so any future DB-injected tool is still surfaced.
  const leftovers = tools.filter((t) => !matched.has(t.slug));
  if (leftovers.length > 0 && clusters.length > 0) {
    clusters[clusters.length - 1] = {
      ...clusters[clusters.length - 1],
      tools: [...clusters[clusters.length - 1].tools, ...leftovers],
    };
  }
  return clusters;
}

/**
 * Resolves the active DeskTabId from account tier, active specialist desk preference,
 * and optional `?desk=` search parameter.
 */
export function resolveInitialDesk(
  tier: PersonaTier,
  activeSpecialistDesk: ActiveSpecialistDesk,
  deskParam: string | null | undefined,
): DeskTabId {
  if (deskParam === "collector") return "collector";
  if (deskParam === "steward") return "steward";
  if (deskParam === "warehouse") return "warehouse";
  if (tier === "farmer" && activeSpecialistDesk === "collector") return "collector";
  if (tier === "roaster" && activeSpecialistDesk === "steward") return "steward";
  if (tier === "roaster" && activeSpecialistDesk === "warehouse") return "warehouse";
  return tier;
}

/** Whether a non-admin member with `memberTier` may operate a target desk inline inside /app/biz. */
export function canOperateDeskAsMember(memberTier: PersonaTier, targetDesk: DeskTabId, canSwitchAll: boolean): boolean {
  if (canSwitchAll) return true;
  if (memberTier === "farmer") return targetDesk === "farmer" || targetDesk === "collector";
  if (memberTier === "roaster") return targetDesk === "roaster" || targetDesk === "steward" || targetDesk === "warehouse";
  return memberTier === targetDesk;
}

/* ================================================================== */
/* Desk Classification & Global Quick-Search Directory                */
/* ================================================================== */

export type DeskClassId = "all" | "origin" | "commerce" | "sensory" | "institutional";

export interface DeskClassificationSpec {
  deskId: DeskTabId;
  classId: Exclude<DeskClassId, "all">;
  classLabel: string;
  capacityLabel: string;
  workflowType: string;
}

export const DESK_CLASS_FILTERS: readonly { id: DeskClassId; label: string }[] = [
  { id: "all", label: "All Desks" },
  { id: "origin", label: "Origin & Field" },
  { id: "commerce", label: "Roast & Retail" },
  { id: "sensory", label: "Cupper & Patron" },
  { id: "institutional", label: "Import & Warehouse" },
];

export const DESK_CLASSIFICATIONS: Record<DeskTabId, DeskClassificationSpec> = {
  farmer: {
    deskId: "farmer",
    classId: "origin",
    classLabel: "Origin Production",
    capacityLabel: "17 Tools · 4 Clusters",
    workflowType: "Field & Pricing",
  },
  collector: {
    deskId: "collector",
    classId: "origin",
    classLabel: "Origin Aggregation",
    capacityLabel: "80/20 Register · 2G Sync",
    workflowType: "Partner Wet Mill",
  },
  roaster: {
    deskId: "roaster",
    classId: "commerce",
    classLabel: "Thermal & Sourcing",
    capacityLabel: "19 Tools · 4 Clusters",
    workflowType: "Foundry & Wholesale",
  },
  shop: {
    deskId: "shop",
    classId: "commerce",
    classLabel: "Retail & Bar Operations",
    capacityLabel: "20 Tools · 4 Clusters",
    workflowType: "Margin & POS",
  },
  consumer: {
    deskId: "consumer",
    classId: "sensory",
    classLabel: "Sensory & Verification",
    capacityLabel: "4 Workflows · Table Kit",
    workflowType: "Blind Cupping",
  },
  patron: {
    deskId: "patron",
    classId: "sensory",
    classLabel: "Bespoke Commissions",
    capacityLabel: "4 Workflows · Atelier",
    workflowType: "Private Micro-Lots",
  },
  steward: {
    deskId: "steward",
    classId: "institutional",
    classLabel: "EUDR & Trade Firewall",
    capacityLabel: "6 Workbenches · Ring 1–4",
    workflowType: "EU DDS & Sovereign Shield",
  },
  warehouse: {
    deskId: "warehouse",
    classId: "institutional",
    classLabel: "Warehouse & Release Gate",
    capacityLabel: "6 Floor Engines · 48h Clock",
    workflowType: "Warehouse Floor & Split Desk",
  },
};

export interface QuickSearchHit {
  kind: "desk" | "tool" | "workflow";
  id: string;
  title: string;
  subtitle: string;
  deskId: DeskTabId;
  doorCode: string;
  classLabel: string;
  accent: string;
  slug?: string;
  to?: string;
}

export interface SearchableDeskMeta {
  id: DeskTabId;
  doorCode: string;
  name: string;
  shortLabel: string;
  audience: string;
  tagline: string;
  description: string;
  accent: string;
  keyTools: readonly string[];
}

export function filterDesksByClassificationAndQuery<T extends SearchableDeskMeta>(
  desks: readonly T[],
  classId: DeskClassId,
  query: string,
): T[] {
  const q = query.trim().toLowerCase();
  return desks.filter((desk) => {
    const cls = DESK_CLASSIFICATIONS[desk.id];
    if (classId !== "all" && cls.classId !== classId) return false;
    if (!q) return true;
    const haystack = [
      desk.doorCode,
      desk.name,
      desk.shortLabel,
      desk.audience,
      desk.tagline,
      desk.description,
      cls.classLabel,
      cls.workflowType,
      ...desk.keyTools,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

const B2B_DESK_DOOR: Record<B2BTier, { doorCode: string; accent: string }> = {
  farmer: { doorCode: "DOOR 01", accent: "var(--c-farmer)" },
  roaster: { doorCode: "DOOR 02", accent: "var(--c-roaster)" },
  shop: { doorCode: "DOOR 03", accent: "var(--c-shop)" },
};

export function searchBizDirectory<T extends SearchableDeskMeta>(params: {
  query: string;
  desks: readonly T[];
  toolsByTier: Record<B2BTier, readonly DeskTool[]>;
  classId?: DeskClassId;
}): { desks: T[]; hits: QuickSearchHit[] } {
  const classId = params.classId ?? "all";
  const matchedDesks = filterDesksByClassificationAndQuery(params.desks, classId, params.query);
  const q = params.query.trim().toLowerCase();
  if (!q) {
    return { desks: matchedDesks, hits: [] };
  }

  const hits: QuickSearchHit[] = [];

  for (const desk of matchedDesks) {
    const cls = DESK_CLASSIFICATIONS[desk.id];
    hits.push({
      kind: "desk",
      id: `desk:${desk.id}`,
      title: desk.name,
      subtitle: desk.tagline,
      deskId: desk.id,
      doorCode: desk.doorCode,
      classLabel: cls.classLabel,
      accent: desk.accent,
    });
  }

  for (const tier of ["farmer", "roaster", "shop"] as const) {
    const cls = DESK_CLASSIFICATIONS[tier];
    if (classId !== "all" && cls.classId !== classId) continue;
    const door = B2B_DESK_DOOR[tier];
    for (const tool of params.toolsByTier[tier]) {
      const text = `${tool.slug} ${tool.name} ${tool.desc} ${tool.tag ?? ""}`.toLowerCase();
      if (text.includes(q)) {
        hits.push({
          kind: "tool",
          id: `tool:${tier}:${tool.slug}`,
          title: tool.name,
          subtitle: tool.desc,
          deskId: tier,
          doorCode: door.doorCode,
          classLabel: `${tier.toUpperCase()} TOOL`,
          accent: door.accent,
          slug: tool.slug,
        });
      }
    }
  }

  const workflowSets: Array<{ deskId: "consumer" | "patron"; doorCode: string; accent: string; items: readonly NonB2BWorkflowCard[] }> = [
    { deskId: "consumer", doorCode: "DOOR 04", accent: "var(--c-consumer)", items: CONSUMER_DESK_WORKFLOWS },
    { deskId: "patron", doorCode: "DOOR 05", accent: "var(--c-patron)", items: PATRON_DESK_WORKFLOWS },
  ];
  for (const set of workflowSets) {
    const cls = DESK_CLASSIFICATIONS[set.deskId];
    if (classId !== "all" && cls.classId !== classId) continue;
    for (const wf of set.items) {
      const text = `${wf.kicker} ${wf.title} ${wf.detail}`.toLowerCase();
      if (text.includes(q)) {
        hits.push({
          kind: "workflow",
          id: `wf:${wf.id}`,
          title: wf.title,
          subtitle: wf.detail,
          deskId: set.deskId,
          doorCode: set.doorCode,
          classLabel: wf.kicker,
          accent: set.accent,
          to: wf.to,
        });
      }
    }
  }

  return { desks: matchedDesks, hits };
}

