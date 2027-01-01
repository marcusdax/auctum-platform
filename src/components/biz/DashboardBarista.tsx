import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  Columns2,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { Drawer } from "@/components/primitives/chrome";
import {
  TIER_COLOR,
  fallbackLots,
  useMarketData,
  type PersonaTier,
} from "@/components/primitives/data";
import MenuBarCustomizerPopover from "@/components/biz/MenuBarCustomizerPopover";
import {
  useFarmerKpis,
  useRoasterKpis,
  useShopKpis,
} from "@/components/primitives/biztools";
import type { DeskTabId } from "@/lib/bizArchitecture";
import {
  BARISTA_DOMAINS,
  BARISTA_MAX_TILES,
  addBaristaTile,
  buildStarterBaristaLayout,
  filterBaristaTilesByDomain,
  filterCatalogForPopover,
  loadBaristaLayout,
  moveBaristaTile,
  removeBaristaTile,
  resizeBaristaTile,
  saveBaristaLayout,
  tileDefinitionById,
  updateBaristaTileConfig,
  type BaristaDomain,
  type BaristaTileConfig,
  type BaristaTileDefinition,
  type BaristaTileInstance,
  type BaristaTileSpan,
  type BaristaTimeframe,
  type BaristaUnitMode,
} from "@/lib/dashboardBarista";

interface DashboardBaristaProps {
  activeDesk: DeskTabId;
  scopeId: string;
  can: (feature: string) => boolean;
  onOpenToolSlug: (slug: string, targetDesk: DeskTabId) => void;
  onSwitchDesk: (deskId: DeskTabId) => void;
}

class TileErrorBoundary extends Component<
  { title: string; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="py-3">
          <p className="font-mono text-xs text-oxblood">
            TILE DATA UNAVAILABLE — {this.props.title.toUpperCase()}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="bg-fabric-deep mt-2 min-h-[36px] border border-[var(--hairline)] px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-ink"
          >
            Retry Tile
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

interface TelemetrySnapshot {
  metric: string;
  delta: string;
  detail: string;
}

function formatMoneyMetric(usdPerLb: number, unitMode: BaristaUnitMode): string {
  const val = unitMode === "metric" ? usdPerLb * 2.20462 : usdPerLb;
  return `$${val.toFixed(2)}/${unitMode === "metric" ? "kg" : "lb"}`;
}

function useBaristaTelemetry() {
  const farmer = useFarmerKpis();
  const roaster = useRoasterKpis();
  const shop = useShopKpis();
  const market = useMarketData();

  const effectiveLots = useMemo(
    () => (market.lots.length > 0 ? market.lots : fallbackLots()),
    [market.lots],
  );

  return (def: BaristaTileDefinition, cfg: BaristaTileConfig): TelemetrySnapshot => {
    const tfFactor = cfg.timeframe === "7d" ? 0.96 : cfg.timeframe === "90d" ? 1.04 : 1;
    const lotCount = effectiveLots.length;
    const verifiedLots = effectiveLots.filter(
      (l) => l.badges.length === 5 && l.badges.every((b) => b.status === "verified"),
    ).length;

    switch (def.id) {
      case "floor-guarantee": {
        const floorVal = farmer.floorPerLb || 3.0;
        return {
          metric: formatMoneyMetric(floorVal, cfg.unitMode),
          delta:
            farmer.moreYoyPerKg != null
              ? `${farmer.moreYoyPerKg >= 0 ? "+" : "-"}$${Math.abs(farmer.moreYoyPerKg).toFixed(2)}/kg YoY`
              : "True Price Floor active",
          detail:
            farmer.pendingUsd != null && farmer.pendingUsd > 0
              ? `$${Math.round(farmer.pendingUsd).toLocaleString()} pending farm-gate settlement`
              : "Protected across cherry, parchment, and green micro-lots",
        };
      }
      case "sku-margin-live": {
        const margin = shop.marginPct != null ? `${(shop.marginPct * tfFactor).toFixed(1)}%` : "38.4%";
        return {
          metric: margin,
          delta: shop.skusLive != null ? `${shop.skusLive} SKUs live` : "Bar & Retail Margin",
          detail: "Unit gross margin synced against roasted bag COGS and waste factors",
        };
      }
      case "roast-cogs": {
        const base = roaster.avgMarginPct != null ? roaster.avgMarginPct : 31.2;
        return {
          metric: `${(base * tfFactor).toFixed(1)}%`,
          delta: cfg.unitMode === "metric" ? "Cost basis / kg" : "Cost basis / lb",
          detail: "Green intake cost, 15.5% roast moisture loss, packaging, and utility burn",
        };
      }
      case "order-pipeline-pulse": {
        const pipeline = roaster.pipelineUsd != null ? `$${Math.round(roaster.pipelineUsd * tfFactor).toLocaleString()}` : "$18,400";
        return {
          metric: pipeline,
          delta: roaster.openOrders != null ? `${roaster.openOrders} open contracts` : "Offer → Settled",
          detail: "Active wholesale offers, sample clearances, and warehouse releases",
        };
      }
      case "buyers-crm-followups":
        return {
          metric: `${lotCount}`,
          delta: `${verifiedLots} verified ${verifiedLots === 1 ? "lot" : "lots"} ready`,
          detail: "Active buyer dossiers and pre-harvest sample allocations",
        };
      case "harvest-intake-ledger":
        return {
          metric: `${lotCount} ${lotCount === 1 ? "Lot" : "Lots"}`,
          delta: cfg.unitMode === "metric" ? "10.5%–11.5% moisture" : "0.55–0.60 aw band",
          detail: "Offline field capture synced with tamper-evident lot hashes",
        };
      case "roast-recipe-diffs":
        return {
          metric: "9 Dials",
          delta: ".alog + Foundry specs",
          detail: "Diffed charge temperature, RoR curves, and fermentation target briefs",
        };
      case "pos-register-sync":
        return {
          metric: shop.skusLive != null ? `${shop.skusLive} SKUs` : "14 SKUs",
          delta: "POS ↔ Procurement linked",
          detail: "Daily bar throughput reconciled against verified green and roasted sacks",
        };
      case "provenance-qr-reach":
        return {
          metric: shop.qrScansToday != null ? `${Math.round(shop.qrScansToday * tfFactor)}` : "142",
          delta: `QR scans (${cfg.timeframe})`,
          detail: "Scannable bag cards revealing 5-badge custody and farm pass-through receipts",
        };
      case "customer-review-pulse":
        return {
          metric: "4.9★",
          delta: "Verified-purchase only",
          detail: "Recurring Cupper Circle notes linked directly to bar and bag purchases",
        };
      case "eudr-export-gate":
        return {
          metric: `${verifiedLots}/${lotCount}`,
          delta: "Cleared TRACES-NT lots",
          detail: "WGS84 plot polygons, supplier datasets (>=2), and signed summary proofs with private fields withheld",
        };
      case "collector-80-20-split":
        return {
          metric: "80 / 20",
          delta: "Farmer upside split enforced",
          detail: "Pass-through register capping collector station share <= 20% per delivery",
        };
      default:
        return {
          metric: "Live",
          delta: def.domainLabel,
          detail: def.summary,
        };
    }
  };
}

function deskAccent(desk: DeskTabId): string {
  if (desk === "collector") return TIER_COLOR.farmer;
  if (desk === "steward" || desk === "warehouse") return "var(--c-steward)";
  return TIER_COLOR[desk as PersonaTier] ?? TIER_COLOR.farmer;
}

export function DashboardBarista({
  activeDesk,
  scopeId,
  can,
  onOpenToolSlug,
  onSwitchDesk,
}: DashboardBaristaProps) {
  const [layout, setLayout] = useState<BaristaTileInstance[]>(() =>
    loadBaristaLayout(scopeId, activeDesk),
  );
  const [activeDomain, setActiveDomain] = useState<BaristaDomain>("all");
  const [isCustomizing, setIsCustomizing] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catalogQuery, setCatalogQuery] = useState("");
  const [catalogDomain, setCatalogDomain] = useState<BaristaDomain>("all");
  const [configTileId, setConfigTileId] = useState<string | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<{
    layout: BaristaTileInstance[];
    label: string;
  } | null>(null);
  const [refreshingIds, setRefreshingIds] = useState<Record<string, boolean>>({});
  const [announcement, setAnnouncement] = useState("");

  const addButtonRef = useRef<HTMLButtonElement>(null);
  const catalogSearchRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const readTelemetry = useBaristaTelemetry();
  const accent = deskAccent(activeDesk);

  // Reload layout cleanly when switching scopeId or activeDesk
  useEffect(() => {
    setLayout(loadBaristaLayout(scopeId, activeDesk));
    setActiveDomain("all");
    setConfigTileId(null);
    setCatalogOpen(false);
    setUndoSnapshot(null);
  }, [scopeId, activeDesk]);

  // Persist layout changes cleanly
  useEffect(() => {
    saveBaristaLayout(scopeId, activeDesk, layout);
  }, [scopeId, activeDesk, layout]);

  // Auto-expire Undo toast after 6s
  useEffect(() => {
    if (!undoSnapshot) return;
    const t = setTimeout(() => setUndoSnapshot(null), 6000);
    return () => clearTimeout(t);
  }, [undoSnapshot]);

  // Focus popover search when opened + Escape handler restoring trigger focus
  useEffect(() => {
    if (!catalogOpen) return;
    const focusId = setTimeout(() => catalogSearchRef.current?.focus(), 40);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setCatalogOpen(false);
        addButtonRef.current?.focus();
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node) &&
        addButtonRef.current &&
        !addButtonRef.current.contains(e.target as Node)
      ) {
        setCatalogOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onPointerDown);
    return () => {
      clearTimeout(focusId);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onPointerDown);
    };
  }, [catalogOpen]);

  const visibleTiles = useMemo(
    () => filterBaristaTilesByDomain(layout, activeDomain),
    [layout, activeDomain],
  );

  const catalogMatches = useMemo(
    () => filterCatalogForPopover(catalogDomain, catalogQuery),
    [catalogDomain, catalogQuery],
  );

  const activeTileIds = useMemo(() => new Set(layout.map((t) => t.tileId)), [layout]);

  const domainCounts = useMemo(() => {
    const counts: Record<BaristaDomain, number> = {
      all: layout.length,
      analytics: 0,
      crm: 0,
      inventory: 0,
      communication: 0,
      workflow: 0,
    };
    for (const item of layout) {
      const def = tileDefinitionById(item.tileId);
      if (def) counts[def.domain] += 1;
    }
    return counts;
  }, [layout]);

  const editingInstance = configTileId
    ? layout.find((t) => t.instanceId === configTileId) ?? null
    : null;
  const editingDef = editingInstance ? tileDefinitionById(editingInstance.tileId) ?? null : null;

  const handleAddTile = (def: BaristaTileDefinition) => {
    if (layout.length >= BARISTA_MAX_TILES) {
      setAnnouncement(`Maximum of ${BARISTA_MAX_TILES} tiles reached.`);
      return;
    }
    setLayout((prev) => addBaristaTile(prev, def.id));
    setActiveDomain("all");
    setAnnouncement(`Added ${def.title} tile to your composed dashboard.`);
  };

  const handleRemoveTile = (instance: BaristaTileInstance) => {
    const def = tileDefinitionById(instance.tileId);
    setUndoSnapshot({
      layout,
      label: `Removed ${def?.title ?? "tile"}.`,
    });
    setLayout((prev) => removeBaristaTile(prev, instance.instanceId));
    if (configTileId === instance.instanceId) setConfigTileId(null);
    setAnnouncement(`Removed ${def?.title ?? "tile"}. Undo available.`);
  };

  const handleUndo = () => {
    if (!undoSnapshot) return;
    setLayout(undoSnapshot.layout);
    setUndoSnapshot(null);
    setAnnouncement("Restored previous dashboard layout.");
  };

  const handleMoveTile = (instanceId: string, direction: "up" | "down") => {
    const def = tileDefinitionById(
      layout.find((t) => t.instanceId === instanceId)?.tileId ?? "",
    );
    setLayout((prev) => moveBaristaTile(prev, instanceId, direction));
    setAnnouncement(
      `Moved ${def?.title ?? "tile"} ${direction === "up" ? "earlier" : "later"} in layout.`,
    );
  };

  const handleToggleSpan = (instance: BaristaTileInstance) => {
    const nextSpan: BaristaTileSpan = instance.span === "1x1" ? "2x1" : "1x1";
    setLayout((prev) => resizeBaristaTile(prev, instance.instanceId, nextSpan));
    const def = tileDefinitionById(instance.tileId);
    setAnnouncement(`Resized ${def?.title ?? "tile"} to ${nextSpan}.`);
  };

  const handleResetStarter = () => {
    setUndoSnapshot({
      layout,
      label: "Reset to starter desk.",
    });
    setLayout(buildStarterBaristaLayout(activeDesk));
    setActiveDomain("all");
    setAnnouncement("Reset composed dashboard to starter desk layout.");
  };

  const handleRefreshTile = (instanceId: string) => {
    setRefreshingIds((prev) => ({ ...prev, [instanceId]: true }));
    setTimeout(() => {
      setRefreshingIds((prev) => ({ ...prev, [instanceId]: false }));
    }, 240);
  };

  return (
    <MotionConfig reducedMotion="user">
      <section
        aria-label="Dashboard Barista Composable Workspace"
        className="bg-burlap-band relative mt-4 border border-[var(--hairline)] p-4 md:p-5"
      >
        <div className="sr-only" aria-live="polite">
          {announcement}
        </div>

        {/* Workspace Canvas Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--hairline)] pb-3.5">
          <div className="max-w-3xl">
            <p
              className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em]"
              style={{ color: accent }}
            >
              DASHBOARD BARISTA · COMPOSABLE WORKSPACE ({layout.length}/{BARISTA_MAX_TILES} TILES)
            </p>
            <h2 className="mt-1 font-display text-2xl leading-tight text-ink">
              Compose your desk view
            </h2>
            <p className="mt-1 text-sm text-slate">
              Pin live telemetry and tool shortcuts from connected ODASI modules, filter by domain, or adjust card configuration without leaving the canvas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <MenuBarCustomizerPopover scopeId={scopeId} activeDesk={activeDesk} />
            <button
              type="button"
              aria-pressed={isCustomizing}
              onClick={() => setIsCustomizing((v) => !v)}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap border px-3.5 py-2 font-mono text-[10px] font-medium uppercase tracking-[0.12em] transition-colors ${
                isCustomizing
                  ? "bg-fabric-ink border-ink text-[var(--parchment)]"
                  : "bg-burlap-card border-[var(--hairline)] text-ink hover:border-ink"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isCustomizing ? "Done Editing" : "Customize"}</span>
            </button>

            <div className="relative">
              <button
                ref={addButtonRef}
                type="button"
                aria-expanded={catalogOpen}
                aria-controls="barista-tile-catalog-popover"
                onClick={() => setCatalogOpen((v) => !v)}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap border px-3.5 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--parchment)] transition-opacity hover:opacity-90"
                style={{ backgroundColor: accent, borderColor: accent }}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Tile</span>
              </button>

              {/* Option C Layer 1: Inline Categorized Tile Catalog Popover */}
              <AnimatePresence>
                {catalogOpen && (
                  <motion.div
                    ref={popoverRef}
                    id="barista-tile-catalog-popover"
                    role="dialog"
                    aria-label="Add Dashboard Tile Catalog"
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                    className="bg-burlap-card fixed inset-x-3 bottom-3 top-auto z-40 max-h-[75vh] overflow-y-auto border border-ink p-4 shadow-lg sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[440px]"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-[var(--hairline)] pb-2.5">
                      <div>
                        <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
                          ADD TILE TO DESK ({layout.length}/{BARISTA_MAX_TILES})
                        </p>
                        <p className="text-xs text-slate">
                          One-click mount · Configure timeframe or units anytime
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCatalogOpen(false);
                          addButtonRef.current?.focus();
                        }}
                        aria-label="Close tile catalog"
                        className="flex h-9 w-9 items-center justify-center text-slate hover:text-ink"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="relative mt-3">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate"
                        aria-hidden="true"
                      />
                      <input
                        ref={catalogSearchRef}
                        type="text"
                        value={catalogQuery}
                        onChange={(e) => setCatalogQuery(e.target.value)}
                        aria-label="Search available tiles"
                        placeholder="Search tiles, margin, CRM, EUDR..."
                        className="bg-burlap-input min-h-[40px] w-full border border-[var(--hairline)] pl-9 pr-3 font-mono text-xs text-ink placeholder:text-slate focus:border-ink focus:outline-none"
                      />
                    </div>

                    <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Filter catalog domains">
                      {BARISTA_DOMAINS.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setCatalogDomain(d.id)}
                          className={`min-h-[34px] shrink-0 whitespace-nowrap border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors ${
                            catalogDomain === d.id
                              ? "bg-fabric-ink border-ink text-[var(--parchment)]"
                              : "bg-fabric-deep border-[var(--hairline)] text-slate hover:border-ink hover:text-ink"
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>

                    <ul className="mt-3 divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
                      {catalogMatches.map((def) => {
                        const alreadyAdded = activeTileIds.has(def.id);
                        const planLocked =
                          Boolean(def.requiredFeature) && !can(def.requiredFeature!);
                        return (
                          <li
                            key={def.id}
                            className="flex items-start justify-between gap-3 py-3"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                                {def.domainLabel} · {def.defaultSpan.toUpperCase()}
                                {planLocked && def.planHint ? ` · ${def.planHint.toUpperCase()}` : ""}
                              </p>
                              <p className="mt-0.5 font-display text-base leading-snug text-ink">
                                {def.title}
                              </p>
                              <p className="mt-0.5 text-xs leading-snug text-slate">
                                {def.summary}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={layout.length >= BARISTA_MAX_TILES}
                              onClick={() => handleAddTile(def)}
                              className={`min-h-[38px] shrink-0 whitespace-nowrap border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] transition-colors disabled:opacity-40 ${
                                alreadyAdded
                                  ? "bg-fabric-deep border-[var(--hairline)] text-ink hover:border-ink"
                                  : "bg-fabric-ink border-ink text-[var(--parchment)] hover:opacity-90"
                              }`}
                            >
                              {alreadyAdded ? "+ Add Copy" : "+ Add"}
                            </button>
                          </li>
                        );
                      })}
                      {catalogMatches.length === 0 && (
                        <li className="py-5 text-center font-mono text-xs text-slate">
                          No catalog tiles match &ldquo;{catalogQuery}&rdquo;.
                        </li>
                      )}
                    </ul>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {isCustomizing && (
              <button
                type="button"
                onClick={handleResetStarter}
                className="bg-burlap-card inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap border border-[var(--hairline)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate transition-colors hover:border-ink hover:text-ink"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset Starter</span>
              </button>
            )}
          </div>
        </div>

        {/* Domain Filter Tabs (triggers smooth animated layout filtering) */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
          <div
            role="tablist"
            aria-label="Filter composed dashboard by domain"
            className="flex flex-wrap items-center gap-1.5"
          >
            {BARISTA_DOMAINS.map((domain) => {
              const active = activeDomain === domain.id;
              return (
                <button
                  key={domain.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setActiveDomain(domain.id);
                    setAnnouncement(`Filtered view to ${domain.label}.`);
                  }}
                  className={`min-h-[40px] shrink-0 whitespace-nowrap border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] transition-colors ${
                    active
                      ? "bg-fabric-ink border-ink text-[var(--parchment)]"
                      : "bg-burlap-card border-[var(--hairline)] text-slate hover:border-ink hover:text-ink"
                  }`}
                >
                  {domain.label} ({domainCounts[domain.id]})
                </button>
              );
            })}
          </div>

          <AnimatePresence>
            {undoSnapshot && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                transition={{ duration: 0.18 }}
                className="bg-fabric-ink flex items-center gap-3 border border-ink px-3 py-1.5 font-mono text-[10px] text-[var(--parchment)]"
              >
                <span>{undoSnapshot.label}</span>
                <button
                  type="button"
                  onClick={handleUndo}
                  className="font-semibold uppercase underline underline-offset-2"
                >
                  Undo
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Animated Tile Grid */}
        {visibleTiles.length > 0 ? (
          <motion.div
            layout
            className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 md:gap-4"
          >
            <AnimatePresence mode="popLayout">
              {visibleTiles.map((instance) => {
                const def = tileDefinitionById(instance.tileId);
                if (!def) return null;

                const fullIndex = layout.findIndex((t) => t.instanceId === instance.instanceId);
                const canMoveUp = fullIndex > 0;
                const canMoveDown = fullIndex < layout.length - 1;
                const isRefreshing = !!refreshingIds[instance.instanceId];
                const telemetry = readTelemetry(def, instance.config);
                const unitLabel = instance.config.unitMode === "metric" ? "KG / G" : "LB / OZ";

                return (
                  <motion.article
                    key={instance.instanceId}
                    layout
                    layoutId={instance.instanceId}
                    initial={{ opacity: 0, scale: 0.94, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.92, y: -10 }}
                    transition={{
                      layout: { type: "spring", stiffness: 360, damping: 32, mass: 0.8 },
                      opacity: { duration: 0.18 },
                      scale: { duration: 0.2 },
                    }}
                    className={`bg-burlap-card relative flex min-h-[188px] flex-col justify-between border p-4 md:p-5 ${
                      instance.span === "2x1" ? "sm:col-span-2" : "col-span-1"
                    } ${isCustomizing ? "border-ink" : "border-[var(--hairline)]"}`}
                  >
                    <span
                      className="absolute inset-x-0 top-0 h-0.5"
                      style={{ backgroundColor: accent, opacity: 0.8 }}
                      aria-hidden="true"
                    />

                    <div>
                      {isCustomizing && (
                        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-1.5 border-b border-[var(--hairline)] pb-2">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={!canMoveUp}
                              onClick={() => handleMoveTile(instance.instanceId, "up")}
                              aria-label={`Move ${def.title} earlier`}
                              title="Move earlier"
                              className="flex h-8 w-8 items-center justify-center border border-[var(--hairline)] bg-fabric-deep text-ink transition-colors hover:border-ink disabled:opacity-35"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={!canMoveDown}
                              onClick={() => handleMoveTile(instance.instanceId, "down")}
                              aria-label={`Move ${def.title} later`}
                              title="Move later"
                              className="flex h-8 w-8 items-center justify-center border border-[var(--hairline)] bg-fabric-deep text-ink transition-colors hover:border-ink disabled:opacity-35"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleSpan(instance)}
                              aria-label={`Resize ${def.title} width`}
                              title={`Toggle width (${instance.span})`}
                              className="flex h-8 items-center gap-1 border border-[var(--hairline)] bg-fabric-deep px-2 font-mono text-[10px] uppercase text-ink transition-colors hover:border-ink"
                            >
                              <Columns2 className="h-3.5 w-3.5" />
                              <span>{instance.span}</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setConfigTileId(instance.instanceId)}
                              aria-label={`Configure ${def.title}`}
                              title="Configure tile"
                              className="flex h-8 w-8 items-center justify-center border border-[var(--hairline)] bg-fabric-deep text-ink transition-colors hover:border-ink"
                            >
                              <SlidersHorizontal className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveTile(instance)}
                              aria-label={`Remove ${def.title}`}
                              title="Remove tile"
                              className="flex h-8 w-8 items-center justify-center border border-[var(--hairline)] bg-fabric-deep text-oxblood transition-colors hover:border-oxblood"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2">
                        <p className="min-w-0 truncate font-mono text-[10px] uppercase tracking-[0.1em] text-slate">
                          {def.domainLabel} · {instance.config.timeframe.toUpperCase()} · {unitLabel}
                        </p>

                        {!isCustomizing && (
                          <button
                            type="button"
                            onClick={() => setConfigTileId(instance.instanceId)}
                            aria-label={`Configure ${def.title}`}
                            title="Configure tile"
                            className="flex h-7 w-7 shrink-0 items-center justify-center text-slate transition-colors hover:text-ink"
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <h3 className="mt-1.5 font-display text-lg leading-snug text-ink">
                        {def.title}
                      </h3>

                      <TileErrorBoundary title={def.title}>
                        {isRefreshing ? (
                          <div className="mt-3 space-y-2" aria-label="Refreshing tile data">
                            <div className="h-7 w-28 bg-fabric-deep" />
                            <div className="h-3.5 w-full bg-fabric-deep" />
                          </div>
                        ) : (
                          <div className="mt-2.5">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <span className="font-mono text-2xl font-semibold tabular-nums tracking-tight text-ink">
                                {telemetry.metric}
                              </span>
                              <span
                                className="font-mono text-[11px] font-medium"
                                style={{ color: accent }}
                              >
                                {telemetry.delta}
                              </span>
                            </div>
                            <p className="mt-1.5 text-xs leading-relaxed text-slate">
                              {telemetry.detail}
                            </p>
                            {instance.config.operatorNote && (
                              <p className="mt-2 border-t border-dotted border-[var(--hairline)] pt-1.5 font-mono text-[10px] text-ink">
                                NOTE: {instance.config.operatorNote}
                              </p>
                            )}
                          </div>
                        )}
                      </TileErrorBoundary>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--hairline)] pt-2.5 font-mono text-[10px] uppercase tracking-[0.11em]">
                      <div className="flex min-w-0 items-center gap-2 text-slate">
                        <span className="truncate">{def.sourceLabel}</span>
                        <button
                          type="button"
                          onClick={() => handleRefreshTile(instance.instanceId)}
                          aria-label={`Refresh ${def.title}`}
                          title="Refresh tile"
                          className="shrink-0 text-slate transition-colors hover:text-ink"
                        >
                          <RefreshCw
                            className={`h-3 w-3 ${isRefreshing ? "animate-spin" : ""}`}
                          />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (def.toolSlug) onOpenToolSlug(def.toolSlug, def.targetDesk);
                          else onSwitchDesk(def.targetDesk);
                        }}
                        className="shrink-0 whitespace-nowrap font-semibold transition-opacity hover:opacity-80"
                        style={{ color: accent }}
                      >
                        {def.actionLabel} →
                      </button>
                    </div>
                  </motion.article>
                );
              })}
            </AnimatePresence>
          </motion.div>
        ) : (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="bg-burlap-card mt-4 border border-[var(--hairline)] p-6 text-center"
          >
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-ink">
              {layout.length === 0
                ? "NO TILES PINNED TO THIS DESK YET"
                : "NO TILES IN THIS DOMAIN FILTER"}
            </p>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-slate">
              {layout.length === 0
                ? "Add telemetry tiles from connected AUCTUM tools or restore the curated 3-tile starter desk."
                : "Switch back to All Tiles or add a tile for this business domain."}
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {layout.length === 0 ? (
                <button
                  type="button"
                  onClick={handleResetStarter}
                  className="bg-fabric-ink inline-flex min-h-[40px] items-center border border-ink px-4 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--parchment)]"
                >
                  Load Starter Desk (3 Tiles)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveDomain("all")}
                  className="bg-fabric-ink inline-flex min-h-[40px] items-center border border-ink px-4 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--parchment)]"
                >
                  Show All Tiles
                </button>
              )}
              <button
                type="button"
                onClick={() => setCatalogOpen(true)}
                className="bg-burlap-card inline-flex min-h-[40px] items-center border border-[var(--hairline)] px-4 font-mono text-[10px] uppercase tracking-[0.12em] text-ink hover:border-ink"
              >
                Browse Tile Catalog
              </button>
            </div>
          </motion.div>
        )}

        {/* Option C Layer 2: Per-Tile Configuration Slide-Over Drawer */}
        <Drawer
          open={editingInstance !== null && editingDef !== null}
          onClose={() => setConfigTileId(null)}
          kicker={`CONFIGURE TILE — ${editingDef?.title ?? ""}`}
          accent={accent}
        >
          {editingInstance && editingDef && (
            <div className="space-y-5">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                  {editingDef.domainLabel} · {editingDef.sourceLabel}
                </p>
                <h3 className="mt-1 font-display text-2xl text-ink">{editingDef.title}</h3>
                <p className="mt-1 text-sm text-slate">{editingDef.summary}</p>
              </div>

              <div className="space-y-4 border-t border-[var(--hairline)] pt-4">
                <div>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-slate">
                    TIMEFRAME WINDOW
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(["7d", "30d", "90d"] as const satisfies readonly BaristaTimeframe[]).map(
                      (tf) => (
                        <button
                          key={tf}
                          type="button"
                          onClick={() =>
                            setLayout((prev) =>
                              updateBaristaTileConfig(prev, editingInstance.instanceId, {
                                timeframe: tf,
                              }),
                            )
                          }
                          className={`min-h-[40px] border px-3.5 font-mono text-xs uppercase transition-colors ${
                            editingInstance.config.timeframe === tf
                              ? "bg-fabric-ink border-ink text-[var(--parchment)]"
                              : "bg-burlap-card border-[var(--hairline)] text-ink hover:border-ink"
                          }`}
                        >
                          {tf}
                        </button>
                      ),
                    )}
                  </div>
                </div>

                <div>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-slate">
                    UNIT DISPLAY
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(
                      [
                        { id: "metric", label: "Metric ($/kg · g)" },
                        { id: "imperial", label: "Imperial ($/lb · oz)" },
                      ] as const satisfies readonly { id: BaristaUnitMode; label: string }[]
                    ).map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() =>
                          setLayout((prev) =>
                            updateBaristaTileConfig(prev, editingInstance.instanceId, {
                              unitMode: u.id,
                            }),
                          )
                        }
                        className={`min-h-[40px] border px-3.5 font-mono text-xs transition-colors ${
                          editingInstance.config.unitMode === u.id
                            ? "bg-fabric-ink border-ink text-[var(--parchment)]"
                            : "bg-burlap-card border-[var(--hairline)] text-ink hover:border-ink"
                        }`}
                      >
                        {u.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-slate">
                    CARD WIDTH
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {editingDef.allowedSpans.map((span) => (
                      <button
                        key={span}
                        type="button"
                        onClick={() =>
                          setLayout((prev) =>
                            resizeBaristaTile(prev, editingInstance.instanceId, span),
                          )
                        }
                        className={`min-h-[40px] border px-3.5 font-mono text-xs uppercase transition-colors ${
                          editingInstance.span === span
                            ? "bg-fabric-ink border-ink text-[var(--parchment)]"
                            : "bg-burlap-card border-[var(--hairline)] text-ink hover:border-ink"
                        }`}
                      >
                        {span === "2x1" ? "Wide (2 Columns)" : "Standard (1 Column)"}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="barista-operator-note"
                    className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-slate"
                  >
                    OPERATOR NOTE (OPTIONAL)
                  </label>
                  <input
                    id="barista-operator-note"
                    type="text"
                    maxLength={80}
                    value={editingInstance.config.operatorNote ?? ""}
                    onChange={(e) =>
                      setLayout((prev) =>
                        updateBaristaTileConfig(prev, editingInstance.instanceId, {
                          operatorNote: e.target.value,
                        }),
                      )
                    }
                    placeholder="e.g. Watch Da Lat washed lots before Friday auction"
                    className="bg-burlap-input mt-2 min-h-[40px] w-full border border-[var(--hairline)] px-3 font-mono text-xs text-ink placeholder:text-slate focus:border-ink focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] pt-4">
                <button
                  type="button"
                  onClick={() => {
                    handleRemoveTile(editingInstance);
                    setConfigTileId(null);
                  }}
                  className="bg-burlap-card min-h-[40px] border border-[var(--oxblood)] px-3.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-oxblood hover:bg-fabric-deep"
                >
                  Remove Tile
                </button>
                <button
                  type="button"
                  onClick={() => setConfigTileId(null)}
                  className="bg-fabric-ink min-h-[40px] border border-ink px-4 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--parchment)]"
                >
                  Save &amp; Close
                </button>
              </div>
            </div>
          )}
        </Drawer>
      </section>
    </MotionConfig>
  );
}
