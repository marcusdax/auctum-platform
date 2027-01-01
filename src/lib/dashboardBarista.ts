/**
 * Dashboard Barista — Option C Progressive Hybrid Model
 * Pure data catalog, layout persistence, and immutable state reducers for
 * customizable multi-tenant dashboard tiles across AUCTUM / ODASI tools.
 */
import type { DeskTabId } from "@/lib/bizArchitecture";

export type BaristaDomain =
  | "all"
  | "analytics"
  | "crm"
  | "inventory"
  | "communication"
  | "workflow";

export type BaristaDomainKey = Exclude<BaristaDomain, "all">;
export type BaristaTileSpan = "1x1" | "2x1";
export type BaristaTimeframe = "7d" | "30d" | "90d";
export type BaristaUnitMode = "metric" | "imperial";

export interface BaristaTileConfig {
  timeframe: BaristaTimeframe;
  unitMode: BaristaUnitMode;
  operatorNote?: string;
}

export interface BaristaTileDefinition {
  id: string;
  domain: BaristaDomainKey;
  domainLabel: string;
  title: string;
  summary: string;
  sourceLabel: string;
  defaultSpan: BaristaTileSpan;
  allowedSpans: readonly BaristaTileSpan[];
  targetDesk: DeskTabId;
  toolSlug?: string;
  routeTo?: string;
  actionLabel: string;
  requiredFeature?: string;
  planHint?: string;
}

export interface BaristaTileInstance {
  instanceId: string;
  tileId: string;
  span: BaristaTileSpan;
  config: BaristaTileConfig;
}

export interface BaristaDomainTab {
  id: BaristaDomain;
  label: string;
}

export const BARISTA_DOMAINS: readonly BaristaDomainTab[] = [
  { id: "all", label: "All Tiles" },
  { id: "analytics", label: "Analytics" },
  { id: "crm", label: "CRM & Orders" },
  { id: "inventory", label: "Inventory & Custody" },
  { id: "communication", label: "Channels" },
  { id: "workflow", label: "Workflow & EUDR" },
];

export const DEFAULT_TILE_CONFIG: BaristaTileConfig = {
  timeframe: "30d",
  unitMode: "metric",
};

export const BARISTA_MAX_TILES = 12;

export const BARISTA_TILE_CATALOG: readonly BaristaTileDefinition[] = [
  {
    id: "floor-guarantee",
    domain: "analytics",
    domainLabel: "ANALYTICS",
    title: "$3.00/lb True Price Floor",
    summary: "Compare realized farm-gate settlement against the specialty baseline and ICE C-Market.",
    sourceLabel: "Income Guarantee Ledger",
    defaultSpan: "1x1",
    allowedSpans: ["1x1", "2x1"],
    targetDesk: "farmer",
    toolSlug: "income-guarantee-tracker",
    actionLabel: "Open Tracker",
  },
  {
    id: "sku-margin-live",
    domain: "analytics",
    domainLabel: "ANALYTICS",
    title: "SKU Margin Truth",
    summary: "Track retail drink and wholesale bag profitability per recipe against green COGS.",
    sourceLabel: "Margin & Roast Cost Engine",
    defaultSpan: "2x1",
    allowedSpans: ["1x1", "2x1"],
    targetDesk: "shop",
    toolSlug: "margin-dashboard",
    actionLabel: "Open Margin Lab",
    requiredFeature: "tool:margin-dashboard",
    planHint: "Shop / Roaster Pro",
  },
  {
    id: "roast-cogs",
    domain: "analytics",
    domainLabel: "ANALYTICS",
    title: "Roast Batch COGS",
    summary: "Calculate unit cost per kg and lb factoring roast weight loss, labor, and packaging.",
    sourceLabel: "Thermal Foundry Calculator",
    defaultSpan: "1x1",
    allowedSpans: ["1x1", "2x1"],
    targetDesk: "roaster",
    toolSlug: "roast-cost-calculator",
    actionLabel: "Open Calculator",
  },
  {
    id: "order-pipeline-pulse",
    domain: "crm",
    domainLabel: "CRM & ORDERS",
    title: "Wholesale Order Pipeline",
    summary: "Monitor active offers, cupping approvals, and settled wholesale contracts.",
    sourceLabel: "Orders & CRM Ledger",
    defaultSpan: "2x1",
    allowedSpans: ["1x1", "2x1"],
    targetDesk: "roaster",
    toolSlug: "order-pipeline",
    actionLabel: "Review Pipeline",
  },
  {
    id: "buyers-crm-followups",
    domain: "crm",
    domainLabel: "CRM & ORDERS",
    title: "Buyer & Roaster Follow-Ups",
    summary: "Keep micro-lot buyer relationships, sample requests, and harvest updates current.",
    sourceLabel: "Buyers CRM",
    defaultSpan: "1x1",
    allowedSpans: ["1x1", "2x1"],
    targetDesk: "farmer",
    toolSlug: "buyers-crm",
    actionLabel: "Open Buyers CRM",
  },
  {
    id: "harvest-intake-ledger",
    domain: "inventory",
    domainLabel: "INVENTORY & CUSTODY",
    title: "Harvest & Wet-Mill Intake",
    summary: "Verify lot cherry weights, moisture bands (10.5%–11.5%), and offline sync status.",
    sourceLabel: "Field Capture & Outbox",
    defaultSpan: "1x1",
    allowedSpans: ["1x1", "2x1"],
    targetDesk: "farmer",
    toolSlug: "harvest-log",
    actionLabel: "Open Harvest Log",
  },
  {
    id: "roast-recipe-diffs",
    domain: "inventory",
    domainLabel: "INVENTORY & CUSTODY",
    title: "Recipe Versioning & .alog",
    summary: "Inspect committed roast curve revisions and 9-dial Flavor Foundry specifications.",
    sourceLabel: "Foundry Version Chain",
    defaultSpan: "1x1",
    allowedSpans: ["1x1", "2x1"],
    targetDesk: "roaster",
    toolSlug: "recipe-versioning",
    actionLabel: "Open Recipes",
  },
  {
    id: "pos-register-sync",
    domain: "inventory",
    domainLabel: "INVENTORY & CUSTODY",
    title: "POS Register & Sack Stock",
    summary: "Reconcile cafe register throughput against verified green and roasted sacks.",
    sourceLabel: "POS & Procurement Ledger",
    defaultSpan: "1x1",
    allowedSpans: ["1x1", "2x1"],
    targetDesk: "shop",
    toolSlug: "pos-integration",
    actionLabel: "Check POS Sync",
  },
  {
    id: "provenance-qr-reach",
    domain: "communication",
    domainLabel: "CHANNELS",
    title: "Table QR & Story Scans",
    summary: "Measure retail bag QR scans and consumer pass-through verification impressions.",
    sourceLabel: "Provenance Studio & QR",
    defaultSpan: "1x1",
    allowedSpans: ["1x1", "2x1"],
    targetDesk: "shop",
    toolSlug: "qr-generator",
    actionLabel: "Open QR Studio",
  },
  {
    id: "customer-review-pulse",
    domain: "communication",
    domainLabel: "CHANNELS",
    title: "Verified Guest Insights",
    summary: "Surface cupping scores and verified-purchase tasting feedback across circles.",
    sourceLabel: "Cupper Circle & Reviews",
    defaultSpan: "1x1",
    allowedSpans: ["1x1", "2x1"],
    targetDesk: "shop",
    toolSlug: "customer-insights",
    actionLabel: "View Insights",
    requiredFeature: "tool:customer-insights",
    planHint: "Shop Business",
  },
  {
    id: "eudr-export-gate",
    domain: "workflow",
    domainLabel: "WORKFLOW & EUDR",
    title: "EUDR Export & DDS Gate",
    summary: "Check plot polygon readiness, deforestation clearance, and TRACES-NT dossiers.",
    sourceLabel: "EU Art. 9 Compliance Gate",
    defaultSpan: "2x1",
    allowedSpans: ["1x1", "2x1"],
    targetDesk: "steward",
    routeTo: "/steward",
    toolSlug: "eudr-compliance",
    actionLabel: "Inspect Gate",
  },
  {
    id: "collector-80-20-split",
    domain: "workflow",
    domainLabel: "WORKFLOW & EUDR",
    title: "80/20 Collector Pass-Through",
    summary: "Audit village collector split receipts and 2G edge handset pairing queue.",
    sourceLabel: "Origin Partner Register",
    defaultSpan: "1x1",
    allowedSpans: ["1x1", "2x1"],
    targetDesk: "collector",
    routeTo: "/collector",
    actionLabel: "Open Station",
  },
];

export const DEFAULT_BARISTA_TILES_BY_DESK: Record<DeskTabId, readonly string[]> = {
  farmer: ["floor-guarantee", "harvest-intake-ledger", "eudr-export-gate"],
  collector: ["collector-80-20-split", "harvest-intake-ledger", "eudr-export-gate"],
  roaster: ["order-pipeline-pulse", "roast-recipe-diffs", "roast-cogs"],
  shop: ["sku-margin-live", "pos-register-sync", "provenance-qr-reach"],
  consumer: ["provenance-qr-reach", "customer-review-pulse", "floor-guarantee"],
  patron: ["order-pipeline-pulse", "roast-recipe-diffs", "eudr-export-gate"],
  steward: ["eudr-export-gate", "collector-80-20-split", "floor-guarantee"],
  warehouse: ["eudr-export-gate", "order-pipeline-pulse", "provenance-qr-reach"],
};

export function tileDefinitionById(tileId: string): BaristaTileDefinition | undefined {
  return BARISTA_TILE_CATALOG.find((t) => t.id === tileId);
}

export function buildStarterBaristaLayout(deskId: DeskTabId): BaristaTileInstance[] {
  const starterIds = DEFAULT_BARISTA_TILES_BY_DESK[deskId] ?? DEFAULT_BARISTA_TILES_BY_DESK.farmer;
  return starterIds
    .map((tileId, idx) => {
      const def = tileDefinitionById(tileId);
      if (!def) return null;
      return {
        instanceId: `${tileId}__starter_${idx}`,
        tileId: def.id,
        span: def.defaultSpan,
        config: { ...DEFAULT_TILE_CONFIG },
      };
    })
    .filter((item): item is BaristaTileInstance => item !== null);
}

export function addBaristaTile(
  layout: readonly BaristaTileInstance[],
  tileId: string,
  maxTiles: number = BARISTA_MAX_TILES,
): BaristaTileInstance[] {
  if (layout.length >= maxTiles) return [...layout];
  const def = tileDefinitionById(tileId);
  if (!def) return [...layout];
  const instanceId = `${tileId}__${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  return [
    ...layout,
    {
      instanceId,
      tileId: def.id,
      span: def.defaultSpan,
      config: { ...DEFAULT_TILE_CONFIG },
    },
  ];
}

export function removeBaristaTile(
  layout: readonly BaristaTileInstance[],
  instanceId: string,
): BaristaTileInstance[] {
  return layout.filter((t) => t.instanceId !== instanceId);
}

export function moveBaristaTile(
  layout: readonly BaristaTileInstance[],
  instanceId: string,
  direction: "up" | "down",
): BaristaTileInstance[] {
  const index = layout.findIndex((t) => t.instanceId === instanceId);
  if (index === -1) return [...layout];
  const targetIndex = direction === "up" ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= layout.length) return [...layout];
  const next = [...layout];
  const [moved] = next.splice(index, 1);
  next.splice(targetIndex, 0, moved);
  return next;
}

export function resizeBaristaTile(
  layout: readonly BaristaTileInstance[],
  instanceId: string,
  span: BaristaTileSpan,
): BaristaTileInstance[] {
  return layout.map((item) => {
    if (item.instanceId !== instanceId) return item;
    const def = tileDefinitionById(item.tileId);
    if (def && !def.allowedSpans.includes(span)) return item;
    return { ...item, span };
  });
}

export function updateBaristaTileConfig(
  layout: readonly BaristaTileInstance[],
  instanceId: string,
  patch: Partial<BaristaTileConfig>,
): BaristaTileInstance[] {
  return layout.map((item) =>
    item.instanceId === instanceId
      ? { ...item, config: { ...item.config, ...patch } }
      : item,
  );
}

export function filterBaristaTilesByDomain(
  layout: readonly BaristaTileInstance[],
  domain: BaristaDomain,
): BaristaTileInstance[] {
  if (domain === "all") return [...layout];
  return layout.filter((item) => tileDefinitionById(item.tileId)?.domain === domain);
}

export function filterCatalogForPopover(
  domain: BaristaDomain,
  query: string,
): BaristaTileDefinition[] {
  const q = query.trim().toLowerCase();
  return BARISTA_TILE_CATALOG.filter((def) => {
    if (domain !== "all" && def.domain !== domain) return false;
    if (!q) return true;
    return `${def.title} ${def.summary} ${def.domainLabel} ${def.sourceLabel}`
      .toLowerCase()
      .includes(q);
  });
}

const STORAGE_PREFIX = "auctum_barista_layout_v1";

export function baristaStorageKey(scopeId: string, deskId: DeskTabId): string {
  return `${STORAGE_PREFIX}:${scopeId || "demo"}:${deskId}`;
}

export function loadBaristaLayout(scopeId: string, deskId: DeskTabId): BaristaTileInstance[] {
  if (typeof window === "undefined") return buildStarterBaristaLayout(deskId);
  try {
    const raw = window.localStorage.getItem(baristaStorageKey(scopeId, deskId));
    if (!raw) return buildStarterBaristaLayout(deskId);
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return buildStarterBaristaLayout(deskId);
    const sanitized = parsed.filter(
      (item): item is BaristaTileInstance =>
        typeof item === "object" &&
        item !== null &&
        typeof item.instanceId === "string" &&
        typeof item.tileId === "string" &&
        Boolean(tileDefinitionById(item.tileId)) &&
        (item.span === "1x1" || item.span === "2x1") &&
        typeof item.config === "object" &&
        item.config !== null,
    );
    return sanitized;
  } catch {
    return buildStarterBaristaLayout(deskId);
  }
}

export function saveBaristaLayout(
  scopeId: string,
  deskId: DeskTabId,
  layout: readonly BaristaTileInstance[],
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(baristaStorageKey(scopeId, deskId), JSON.stringify(layout));
  } catch {
    // ignore storage quota errors
  }
}
