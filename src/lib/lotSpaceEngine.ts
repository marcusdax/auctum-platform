/**
 * LotSpace Engine: lot-level data for spaces.
 *
 * Maps each desk persona to the lot attributes, provenance milestones,
 * and quality dimensions visible in their space view.
 */
import type { DeskTabId } from "@/lib/bizArchitecture";

export interface LotMilestone {
  phase: string;
  label: string;
  detail: string;
}

export interface LotAttribute {
  key: string;
  label: string;
  unit: string;
}

export interface LotQualityDimension {
  id: string;
  label: string;
  min: number;
  max: number;
  benchmark: number;
  unit: string;
}

export interface DeskLotView {
  headline: string;
  attributes: readonly LotAttribute[];
  milestones: readonly LotMilestone[];
  qualityDimensions: readonly LotQualityDimension[];
}

const ORIGIN_MILESTONES: readonly LotMilestone[] = [
  { phase: "HARVEST", label: "Cherry Picked", detail: "Selective hand-pick from verified plot polygon." },
  { phase: "PROCESS", label: "Post-Harvest Processing", detail: "Washed, natural, or honey process logged with fermentation temps." },
  { phase: "DRY", label: "Drying Complete", detail: "Target moisture 10.5-11.5% verified by sensor." },
  { phase: "MILL", label: "Dry-Milled & Graded", detail: "Screen size, density sort, and defect count recorded." },
  { phase: "EXPORT", label: "Export Cleared", detail: "EUDR DDS, phytosanitary certificate, and ICO mark applied." },
];

const IMPORT_MILESTONES: readonly LotMilestone[] = [
  ...ORIGIN_MILESTONES,
  { phase: "ARRIVAL", label: "Warehouse Intake", detail: "Weight reconciliation, sample pulled, moisture re-check." },
  { phase: "CUPPING", label: "QC Cupping", detail: "SCA protocol blind evaluation by two or more panelists." },
  { phase: "RELEASE", label: "Released to Roaster", detail: "Lot cleared for roasting after QC pass." },
];

const RETAIL_MILESTONES: readonly LotMilestone[] = [
  ...IMPORT_MILESTONES,
  { phase: "ROAST", label: "Roasted", detail: "Profile locked, batch COGS calculated, bag labeled." },
  { phase: "SHELF", label: "On Shelf / On Bar", detail: "Available for retail sale or espresso service." },
];

const BASE_ATTRIBUTES: readonly LotAttribute[] = [
  { key: "lot_code", label: "Lot Code", unit: "" },
  { key: "species", label: "Species / Varietal", unit: "" },
  { key: "process", label: "Process Method", unit: "" },
  { key: "altitude", label: "Altitude", unit: "masl" },
  { key: "harvest_window", label: "Harvest Window", unit: "" },
  { key: "cup_score", label: "Cup Score", unit: "pts" },
  { key: "farmgate_per_lb", label: "Farm-Gate Price", unit: "USD/lb" },
];

const QUALITY_DIMS: readonly LotQualityDimension[] = [
  { id: "fragrance", label: "Fragrance / Aroma", min: 0, max: 10, benchmark: 7.5, unit: "pts" },
  { id: "flavor", label: "Flavor", min: 0, max: 10, benchmark: 7.5, unit: "pts" },
  { id: "aftertaste", label: "Aftertaste", min: 0, max: 10, benchmark: 7.0, unit: "pts" },
  { id: "acidity", label: "Acidity", min: 0, max: 10, benchmark: 7.5, unit: "pts" },
  { id: "body", label: "Body", min: 0, max: 10, benchmark: 7.0, unit: "pts" },
  { id: "balance", label: "Balance", min: 0, max: 10, benchmark: 7.0, unit: "pts" },
  { id: "overall", label: "Overall", min: 0, max: 10, benchmark: 7.5, unit: "pts" },
  { id: "moisture", label: "Moisture", min: 8, max: 13, benchmark: 11, unit: "%" },
  { id: "defects", label: "Defect Count", min: 0, max: 30, benchmark: 5, unit: "per 350g" },
];

export const DESK_LOT_VIEWS: Record<DeskTabId, DeskLotView> = {
  farmer: {
    headline: "Origin Lot Provenance",
    attributes: BASE_ATTRIBUTES,
    milestones: ORIGIN_MILESTONES,
    qualityDimensions: QUALITY_DIMS.filter((d) => ["moisture", "defects", "fragrance", "flavor", "overall"].includes(d.id)),
  },
  collector: {
    headline: "Collection & Aggregation Lots",
    attributes: [...BASE_ATTRIBUTES, { key: "sub_lots", label: "Sub-Lots Combined", unit: "" }],
    milestones: ORIGIN_MILESTONES,
    qualityDimensions: QUALITY_DIMS.filter((d) => ["moisture", "defects", "overall"].includes(d.id)),
  },
  roaster: {
    headline: "Green Sourcing & Roast Lots",
    attributes: [...BASE_ATTRIBUTES, { key: "roast_profile", label: "Roast Profile", unit: "" }, { key: "batch_cogs", label: "Batch COGS", unit: "USD/lb" }],
    milestones: IMPORT_MILESTONES,
    qualityDimensions: QUALITY_DIMS,
  },
  shop: {
    headline: "Retail Lots on Bar & Shelf",
    attributes: [...BASE_ATTRIBUTES, { key: "roaster_name", label: "Roaster", unit: "" }, { key: "bag_sku", label: "Bag SKU", unit: "" }],
    milestones: RETAIL_MILESTONES,
    qualityDimensions: QUALITY_DIMS.filter((d) => ["fragrance", "flavor", "acidity", "body", "overall"].includes(d.id)),
  },
  consumer: {
    headline: "Lot Story & Scores",
    attributes: BASE_ATTRIBUTES.filter((a) => ["lot_code", "species", "process", "altitude", "cup_score"].includes(a.key)),
    milestones: RETAIL_MILESTONES,
    qualityDimensions: QUALITY_DIMS.filter((d) => ["fragrance", "flavor", "acidity", "body", "overall"].includes(d.id)),
  },
  patron: {
    headline: "Patron Lot Curation",
    attributes: BASE_ATTRIBUTES,
    milestones: RETAIL_MILESTONES,
    qualityDimensions: QUALITY_DIMS,
  },
  steward: {
    headline: "Due Diligence Lot Audit",
    attributes: [...BASE_ATTRIBUTES, { key: "dds_status", label: "DDS Filing Status", unit: "" }, { key: "eudr_ref", label: "EUDR Reference", unit: "" }],
    milestones: IMPORT_MILESTONES,
    qualityDimensions: QUALITY_DIMS,
  },
  warehouse: {
    headline: "Warehouse Inventory Lots",
    attributes: [...BASE_ATTRIBUTES, { key: "weight_kg", label: "Net Weight", unit: "kg" }, { key: "bay_location", label: "Bay / Location", unit: "" }],
    milestones: IMPORT_MILESTONES,
    qualityDimensions: QUALITY_DIMS.filter((d) => ["moisture", "defects"].includes(d.id)),
  },
};

export type LotSortKey = "lot_code" | "producer" | "process" | "cup_score" | "farmgate_per_lb";
export type LotSortDir = "ascending" | "descending";

export interface LotInventoryRow {
  lot_code: string;
  producer: string;
  region: string;
  species: string;
  process: string;
  altitude: string | number;
  cup_score: number | null;
  farmgate_per_lb: number | null;
}

const TEXT_COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function filterAndSortLots<T extends LotInventoryRow>(
  lots: readonly T[],
  opts: {
    query?: string;
    process?: string;
    sortKey?: LotSortKey;
    sortDir?: LotSortDir;
  } = {},
): T[] {
  const q = (opts.query ?? "").trim().toLowerCase();
  const proc = (opts.process ?? "all").trim();
  const sortKey = opts.sortKey ?? "lot_code";
  const dir = opts.sortDir === "descending" ? -1 : 1;

  const filtered = lots.filter((l) => {
    if (proc !== "all" && l.process !== proc) return false;
    if (!q) return true;
    const hay = `${l.lot_code} ${l.producer} ${l.region} ${l.species} ${l.process}`.toLowerCase();
    return hay.includes(q);
  });

  return [...filtered].sort((a, b) => {
    if (sortKey === "cup_score" || sortKey === "farmgate_per_lb") {
      const av = a[sortKey] ?? -Infinity;
      const bv = b[sortKey] ?? -Infinity;
      if (av === bv) return TEXT_COLLATOR.compare(a.lot_code, b.lot_code);
      return (av - bv) * dir;
    }
    const cmp = TEXT_COLLATOR.compare(String(a[sortKey] ?? ""), String(b[sortKey] ?? ""));
    return cmp !== 0 ? cmp * dir : TEXT_COLLATOR.compare(a.lot_code, b.lot_code);
  });
}

function csvCell(v: unknown): string {
  const s = v == null ? "" : String(v);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Exports zero-PII lot inventory metadata as RFC 4180 CSV. */
export function buildLotInventoryCsv(lots: readonly LotInventoryRow[]): string {
  const header = [
    "lot_code",
    "producer",
    "region",
    "species",
    "process",
    "altitude",
    "cup_score",
    "farmgate_per_lb",
  ];
  const lines = [
    header.join(","),
    ...lots.map((l) =>
      [
        l.lot_code,
        l.producer,
        l.region,
        l.species,
        l.process,
        l.altitude,
        l.cup_score ?? "",
        l.farmgate_per_lb ?? "",
      ]
        .map(csvCell)
        .join(","),
    ),
  ];
  return lines.join("\n");
}
