/** Customer-facing user guides, brochures, and brand press documents hosted locally (public/guides & public/brand). */
export type GuideKey =
  | "brochure"
  | "userGuidesIndex"
  | "collectorStewardBrochure"
  | "farmer"
  | "collector"
  | "roaster"
  | "foundry"
  | "shop"
  | "cupper"
  | "patron"
  | "steward"
  | "warehouse"
  | "partner"
  | "onePagerCollector"
  | "onePagerSteward"
  | "onePagerWarehouse"
  | "brandGuidelines"
  | "narrativesPlaybook";

export type GuideCategory = "overview" | "door" | "specialist" | "one_pager" | "brand";

export interface GuideMeta {
  title: string;
  for: string;
  href: string;
  category: GuideCategory;
  code: string;
  formatLabel: string;
}

export const GUIDES: Record<GuideKey, GuideMeta> = {
  brochure: {
    title: "AUCTUM overview brochure",
    for: "Start here: four pages on the shared ledger, $3.00/lb True Price Floor, and every coffee door.",
    href: "/guides/brochure.pdf",
    category: "overview",
    code: "OVERVIEW",
    formatLabel: "PDF · Platform Intro",
  },
  userGuidesIndex: {
    title: "AUCTUM User Guides Index",
    for: "Master directory covering Doors 01–06, Collector & Warehouse Partner Desks, Flavor Foundry, and reading order by role.",
    href: "/guides/user-guides-index.pdf",
    category: "overview",
    code: "MASTER INDEX",
    formatLabel: "PDF · Guides Directory",
  },
  collectorStewardBrochure: {
    title: "Collector & Steward Corridor Brochure",
    for: "How origin collectors, wet mills, and EUDR import houses coordinate across the 80/20 split and 4-Ring firewall.",
    href: "/guides/collector-steward-brochure.pdf",
    category: "overview",
    code: "CORRIDOR BRIEF",
    formatLabel: "PDF · Origin-to-Port",
  },
  farmer: {
    title: "Farmer / Producer guide",
    for: "Producers, estates, and co-ops: plot mapping, harvest logs, and $3.00/lb True Price Floor protection.",
    href: "/guides/farmer.pdf",
    category: "door",
    code: "GUIDE 01",
    formatLabel: "PDF · Door 01",
  },
  collector: {
    title: "Collector / Partner guide",
    for: "Origin collectors, buying stations, and wet mills: 80/20 register receipts, cherry intake grading, and 2G sync.",
    href: "/guides/collector.pdf",
    category: "specialist",
    code: "GUIDE 08",
    formatLabel: "PDF · Partner Desk",
  },
  roaster: {
    title: "Roaster / Distiller guide",
    for: "Roasters, green buyers, QC, and wholesale teams: intake verification, .alog versioning, and counterparty scores.",
    href: "/guides/roaster.pdf",
    category: "door",
    code: "GUIDE 02",
    formatLabel: "PDF · Door 02",
  },
  foundry: {
    title: "Flavor Foundry guide",
    for: "Roasters and farmers: nine fermentation dials, roast versions, capacity calendar, and custom RFQ minimums.",
    href: "/guides/foundry.pdf",
    category: "door",
    code: "GUIDE 06A",
    formatLabel: "PDF · Flavor Foundry",
  },
  shop: {
    title: "Café / Shop / Bar guide",
    for: "Café, bar, and shop owners, managers, and baristas: SKU margins, POS sync, table QRs, and local circles.",
    href: "/guides/shop.pdf",
    category: "door",
    code: "GUIDE 03",
    formatLabel: "PDF · Door 03",
  },
  cupper: {
    title: "Cupper / Member guide",
    for: "Coffee drinkers, home brewers, circle regulars, and certified cuppers: Scan-to-Story and blind tables.",
    href: "/guides/cupper.pdf",
    category: "door",
    code: "GUIDE 04",
    formatLabel: "PDF · Door 04",
  },
  patron: {
    title: "Patron guide",
    for: "Patrons, by application: commissioning a custom Foundry lot and reading its live provenance dossier.",
    href: "/guides/patron.pdf",
    category: "door",
    code: "GUIDE 05",
    formatLabel: "PDF · Door 05",
  },
  steward: {
    title: "Steward / Importer guide",
    for: "Green-coffee importers, exporters, and EUDR Operators: TRACES-NT DDS, signed Sealed Offers, AIS tracking, and demurrage.",
    href: "/guides/steward.pdf",
    category: "specialist",
    code: "GUIDE 09",
    formatLabel: "PDF · Door 06",
  },
  warehouse: {
    title: "Warehouse Partner guide",
    for: "Port-adjacent green-coffee warehouses and 3PL hubs: 48-hour release gate, ERH rack monitoring, sample custody, multi-importer waves, and bag splits.",
    href: "/guides/warehouse.pdf",
    category: "specialist",
    code: "GUIDE 10",
    formatLabel: "PDF · Partner Desk",
  },
  partner: {
    title: "Affiliate / Partner guide",
    for: "Referral partners, circle owners, educators, and origin consultants.",
    href: "/guides/partner.pdf",
    category: "door",
    code: "PARTNER",
    formatLabel: "PDF · Network Partner",
  },
  onePagerCollector: {
    title: "Collector Partner One-Pager",
    for: "Single-sheet field summary for wet-mill operators and origin stations covering the 80/20 split rule.",
    href: "/guides/one-pager-collector.pdf",
    category: "one_pager",
    code: "1-PAGER · COLLECTOR",
    formatLabel: "PDF · US Letter",
  },
  onePagerSteward: {
    title: "Steward Importer One-Pager",
    for: "Executive brief for roaster-importers and European trade houses on 4-Ring proof without vendor exposure.",
    href: "/guides/one-pager-steward.pdf",
    category: "one_pager",
    code: "1-PAGER · STEWARD",
    formatLabel: "PDF · US Letter",
  },
  onePagerWarehouse: {
    title: "Warehouse Partner One-Pager",
    for: "Executive brief for coffee warehouses and 3PL operators covering the 48-hour release gate, real split margins, and four-rail settlement.",
    href: "/guides/one-pager-warehouse.pdf",
    category: "one_pager",
    code: "1-PAGER · WAREHOUSE",
    formatLabel: "PDF · US Letter",
  },
  brandGuidelines: {
    title: "Brand Identity Guidelines",
    for: "Official AUCTUM seal rules, typography scale, persona colors, WCAG contrast specs, and print clearspace.",
    href: "/brand/AUCTUM-Brand-Identity-Guidelines.pdf",
    category: "brand",
    code: "BRAND SPEC",
    formatLabel: "PDF · Identity Manual",
  },
  narrativesPlaybook: {
    title: "Marketing Narratives Playbook",
    for: "Verified brand messaging, editorial tone rules, and persona campaign copy for partners and press.",
    href: "/brand/AUCTUM-Marketing-Narratives-Playbook.pdf",
    category: "brand",
    code: "PLAYBOOK",
    formatLabel: "PDF · Press & Messaging",
  },
};

/** Guide for a persona tier (consumer -> cupper). */
export const guideForTier = (tier: string): GuideKey =>
  tier === "farmer" || tier === "roaster" || tier === "shop" || tier === "patron"
    ? tier
    : tier === "partner"
      ? "partner"
      : tier === "collector"
        ? "collector"
        : tier === "steward"
          ? "steward"
          : tier === "warehouse"
            ? "warehouse"
            : "cupper";

/** Guide resolved for an active desk context (handles Collector, Steward, and Warehouse specialist workbenches). */
export const guideForDesk = (desk: "standard" | "collector" | "steward" | "warehouse", tier: string): GuideKey => {
  if (desk === "collector") return "collector";
  if (desk === "steward") return "steward";
  if (desk === "warehouse") return "warehouse";
  return guideForTier(tier);
};
