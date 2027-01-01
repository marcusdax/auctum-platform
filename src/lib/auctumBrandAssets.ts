/**
 * Typed registry of AUCTUM Brand Logo Kit, Compass Seals, Specialist Badges,
 * Official Letterheads, Color Tokens, and All-Persona Social Campaign visuals.
 */

export interface BrandLockupAsset {
  id: string;
  title: string;
  subtitle: string;
  surface: "parchment" | "ink";
  svgHref: string;
  pngHref: string;
  aspectClass: string;
}

export interface BrandSealAsset {
  id: string;
  title: string;
  usage: string;
  surface: "parchment" | "ink";
  svgHref: string;
  pngHref?: string;
  hex: string;
}

export interface DeskBadgeAsset {
  id: "collector" | "steward" | "warehouse";
  title: string;
  deskLabel: string;
  svgHref: string;
  pngHref: string;
  guideHref: string;
  onePagerHref: string;
  route: string;
}

export interface CampaignVisualAsset {
  id: string;
  title: string;
  formatLabel: string;
  personaFocus: string;
  caption: string;
  src: string;
  aspectClass: string;
  group: "carousel" | "portrait" | "landscape" | "story";
  route: string;
}

export interface StationeryAsset {
  id: string;
  title: string;
  spec: string;
  href: string;
  formatLabel: string;
}

export interface ColorSwatchToken {
  name: string;
  hex: string;
  role: string;
  contrastNote: string;
}

export const BRAND_LOCKUPS: BrandLockupAsset[] = [
  {
    id: "horizontal-light",
    title: "Horizontal Lockup (Ink on Parchment)",
    subtitle: "640 × 140 viewBox · Primary wide header, document banner & digital spread",
    surface: "parchment",
    svgHref: "/brand/auctum-lockup-horizontal.svg",
    pngHref: "/brand/auctum-lockup-horizontal.png",
    aspectClass: "aspect-[32/7]",
  },
  {
    id: "horizontal-inverse",
    title: "Horizontal Lockup Inverse (Parchment on Ink)",
    subtitle: "640 × 140 viewBox · Footer colophon, dark banners & trade booth backdrops",
    surface: "ink",
    svgHref: "/brand/auctum-lockup-horizontal-inverse.svg",
    pngHref: "/brand/auctum-lockup-horizontal-inverse.png",
    aspectClass: "aspect-[32/7]",
  },
  {
    id: "stacked-light",
    title: "Stacked Seal Lockup (Ink on Parchment)",
    subtitle: "460 × 250 viewBox · Title plates, sample box inserts & origin certificates",
    surface: "parchment",
    svgHref: "/brand/auctum-lockup-stacked.svg",
    pngHref: "/brand/auctum-lockup-stacked.png",
    aspectClass: "aspect-[46/25]",
  },
  {
    id: "stacked-inverse",
    title: "Stacked Seal Lockup Inverse (Parchment on Ink)",
    subtitle: "460 × 250 viewBox · Dark dossier covers, presentation endcards & packaging",
    surface: "ink",
    svgHref: "/brand/auctum-lockup-stacked-inverse.svg",
    pngHref: "/brand/auctum-lockup-stacked-inverse.png",
    aspectClass: "aspect-[46/25]",
  },
];

export const BRAND_SEALS: BrandSealAsset[] = [
  {
    id: "seal-ink",
    title: "Compass Seal — Ink",
    usage: "Default document & navigation mark on warm parchment grounds",
    surface: "parchment",
    svgHref: "/brand/auctum-seal-ink.svg",
    pngHref: "/brand/auctum-seal-ink.png",
    hex: "#17231D",
  },
  {
    id: "seal-oxblood",
    title: "Compass Seal — Oxblood",
    usage: "Primary editorial wax impression on lot cards, receipts & seals",
    surface: "parchment",
    svgHref: "/brand/auctum-seal-oxblood.svg",
    pngHref: "/brand/auctum-seal-oxblood.png",
    hex: "#8C2F22",
  },
  {
    id: "seal-parchment",
    title: "Compass Seal — Parchment",
    usage: "Inverse stamp on Deep Ink footers, Trust Hub headers & sealed offer sheets",
    surface: "ink",
    svgHref: "/brand/auctum-seal-parchment.svg",
    pngHref: "/brand/auctum-seal-parchment.png",
    hex: "#F1F2EA",
  },
  {
    id: "seal-gold",
    title: "Compass Seal — Gold Foil",
    usage: "Reserved strictly for 5/5 fully verified provenance profiles & gold-foil lots",
    surface: "parchment",
    svgHref: "/brand/auctum-seal-gold.svg",
    hex: "#6D592D",
  },
];

export const DESK_BADGES: Record<"collector" | "steward" | "warehouse", DeskBadgeAsset> = {
  collector: {
    id: "collector",
    title: "Partner · Origin Corridor — Collector Desk",
    deskLabel: "FREE FOREVER · 2G OFFLINE-FIRST",
    svgHref: "/brand/badge-collector-partner.svg",
    pngHref: "/brand/badge-collector-partner.png",
    guideHref: "/guides/collector.pdf",
    onePagerHref: "/guides/one-pager-collector.pdf",
    route: "/collector",
  },
  steward: {
    id: "steward",
    title: "Door 06 · Importer & Exporter — The Steward",
    deskLabel: "4-RING SOVEREIGN SHIELD",
    svgHref: "/brand/badge-door06-steward.svg",
    pngHref: "/brand/badge-door06-steward.png",
    guideHref: "/guides/steward.pdf",
    onePagerHref: "/guides/one-pager-steward.pdf",
    route: "/steward",
  },
  warehouse: {
    id: "warehouse",
    title: "Partner · Port Warehouse & 3PL — Warehouse Desk",
    deskLabel: "48-HOUR RELEASE & PRE-FUNDED SPLITS",
    svgHref: "/brand/badge-warehouse-partner.svg",
    pngHref: "/brand/badge-warehouse-partner.png",
    guideHref: "/guides/warehouse.pdf",
    onePagerHref: "/guides/one-pager-warehouse.pdf",
    route: "/warehouse",
  },
};

export const CAMPAIGN_VISUALS: CampaignVisualAsset[] = [
  {
    id: "linkedin-landscape",
    title: "Direct-Trade Corridor Overview",
    formatLabel: "1200 × 627 · LANDSCAPE",
    personaFocus: "All Doors · 01–06",
    caption: "One shared ledger linking origin farms, buying stations, EUDR import desks, roasters, cafés, and cuppers.",
    src: "/campaign/social-03-linkedin-landscape-1200x627.png",
    aspectClass: "aspect-[1200/627]",
    group: "landscape",
    route: "/doors",
  },
  {
    id: "carousel-01",
    title: "01 · Cover — Value Is Co-Created",
    formatLabel: "1080 × 1350 · SLIDE 01",
    personaFocus: "Platform Thesis",
    caption: "Numbers before adjectives: every price floor, fermentation curve, and customs receipt written down together.",
    src: "/campaign/social-02-carousel-slide-01-cover.png",
    aspectClass: "aspect-[4/5]",
    group: "carousel",
    route: "/story",
  },
  {
    id: "carousel-02",
    title: "02 · Farm & Collector Corridor",
    formatLabel: "1080 × 1350 · SLIDE 02",
    personaFocus: "Door 01 · Collector Desk",
    caption: "Protected $3.00/lb farmgate base plus an 80/20 Collector Register split with offline Zalo/SMS receipts.",
    src: "/campaign/social-02-carousel-slide-02-farmer-collector.png",
    aspectClass: "aspect-[4/5]",
    group: "carousel",
    route: "/collector",
  },
  {
    id: "carousel-03",
    title: "03 · Door 06 — The Steward",
    formatLabel: "1080 × 1350 · SLIDE 03",
    personaFocus: "Door 06 · Importer & EUDR",
    caption: "Proof without exposure across 4 cryptographic privacy rings — EUDR Art. 9 compliant without leaking supplier rosters.",
    src: "/campaign/social-02-carousel-slide-03-steward.png",
    aspectClass: "aspect-[4/5]",
    group: "carousel",
    route: "/steward",
  },
  {
    id: "carousel-04",
    title: "04 · Roastery & Café Desk",
    formatLabel: "1080 × 1350 · SLIDE 04",
    personaFocus: "Doors 02 & 03 · 56 Workflows",
    caption: "Inherit verified harvest and QC proofs straight into .alog roast profiles, SKU margins, and table QR cards.",
    src: "/campaign/social-02-carousel-slide-04-roaster-shop.png",
    aspectClass: "aspect-[4/5]",
    group: "carousel",
    route: "/foundry",
  },
  {
    id: "carousel-05",
    title: "05 · Cupper & Patron Closure",
    formatLabel: "1080 × 1350 · SLIDE 05",
    personaFocus: "Doors 04 & 05 · Scan-to-Story",
    caption: "Scan any bag with no login required, convene blind public cuppings, or commission custom Flavor Foundry lots.",
    src: "/campaign/social-02-carousel-slide-05-cupper-patron-cta.png",
    aspectClass: "aspect-[4/5]",
    group: "carousel",
    route: "/patron",
  },
  {
    id: "hero-portrait",
    title: "Editorial Portrait — Origin & Ledger",
    formatLabel: "1080 × 1350 · HERO PORTRAIT",
    personaFocus: "Brand Feature",
    caption: "High-resolution 4:5 vertical feature portrait for editorial press placements and event programs.",
    src: "/campaign/social-01-hero-portrait-1080x1350.png",
    aspectClass: "aspect-[4/5]",
    group: "portrait",
    route: "/trust",
  },
  {
    id: "story-01",
    title: "Story Frame 01 — Origin Field",
    formatLabel: "9:16 · STORY SCENE 01",
    personaFocus: "Field Telemetry",
    caption: "Vertical origin frame documenting cherry harvest plots and wet-mill intake verification.",
    src: "/campaign/social-04-story-scene-01-origin.png",
    aspectClass: "aspect-[9/16]",
    group: "story",
    route: "/collector",
  },
  {
    id: "story-02",
    title: "Story Frame 02 — Steward Craft",
    formatLabel: "9:16 · STORY SCENE 02",
    personaFocus: "Trade Custody",
    caption: "Vertical institutional scene pairing sea-freight tracking and cryptographically sealed offer sheets.",
    src: "/campaign/social-04-story-scene-02-steward-craft.png",
    aspectClass: "aspect-[9/16]",
    group: "story",
    route: "/steward",
  },
  {
    id: "story-03",
    title: "Story Frame 03 — Ledger Endcard",
    formatLabel: "9:16 · STORY ENDCARD",
    personaFocus: "AUCTUM.COFFEE",
    caption: "Official vertical sign-off frame carrying the AUCTUM compass seal and QR scan call-to-action.",
    src: "/campaign/social-04-story-scene-03-endcard.png",
    aspectClass: "aspect-[9/16]",
    group: "story",
    route: "/guides",
  },
];

export const OFFICIAL_STATIONERY: StationeryAsset[] = [
  {
    id: "letterhead-a4",
    title: "AUCTUM Official Letterhead — A4",
    spec: "210 × 297 mm · 19 mm margins · International & EU registry correspondence",
    href: "/brand/AUCTUM-Official-Letterhead-A4.pdf",
    formatLabel: "PDF · A4 Print",
  },
  {
    id: "letterhead-us",
    title: "AUCTUM Official Letterhead — US Letter",
    spec: "8.5 × 11 in · 0.75 in margins · North American trade & origin correspondence",
    href: "/brand/AUCTUM-Official-Letterhead-US-Letter.pdf",
    formatLabel: "PDF · US Letter",
  },
  {
    id: "brand-tokens-json",
    title: "AUCTUM Design Tokens Spec",
    spec: "Machine-readable color grounds, persona accents, WCAG AA ratios & print margins",
    href: "/brand/design-tokens.json",
    formatLabel: "JSON · Token Spec",
  },
];

export const COLOR_SWATCHES: ColorSwatchToken[] = [
  { name: "Parchment Ground", hex: "#F1F2EA", role: "Primary Light Canvas", contrastNote: "14.4:1 AAA with Ink" },
  { name: "Deep Parchment", hex: "#D5DAC6", role: "Secondary Ledger Band", contrastNote: "Paired with Ink / Oxblood" },
  { name: "Forest Ink", hex: "#17231D", role: "Primary Type & Dark Ground", contrastNote: "14.4:1 AAA with Parchment" },
  { name: "Oxblood", hex: "#8C2F22", role: "Primary Editorial Action", contrastNote: "6.4:1 AA+ on Parchment" },
  { name: "Slate Secondary", hex: "#536056", role: "Mono Kickers & Captions", contrastNote: "5.7:1 AA on Parchment" },
  { name: "Farmer & Collector", hex: "#315C26", role: "Door 01 & Partner Desk", contrastNote: "7.2:1 AAA on Parchment" },
  { name: "Roaster Teal", hex: "#1A6666", role: "Door 02 · Processing", contrastNote: "AA+ on Parchment" },
  { name: "Shop Cobalt", hex: "#1A3A6B", role: "Door 03 · Retail & Café", contrastNote: "AAA on Parchment" },
  { name: "Cupper Plum", hex: "#5B3A8B", role: "Door 04 · Community", contrastNote: "AAA on Parchment" },
  { name: "Patron Gold", hex: "#7A5C14", role: "Door 05 · Commissions", contrastNote: "AA+ on Parchment" },
  { name: "The Steward Umber", hex: "#4A3728", role: "Door 06 · Importer Desk", contrastNote: "10.3:1 AAA on Parchment" },
];
