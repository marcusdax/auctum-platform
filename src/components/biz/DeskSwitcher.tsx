import { useMemo, useState, type RefObject } from "react";
import { Search, X } from "lucide-react";
import { PERSONA_DESKS } from "@/lib/personaDesks";
import {
  DESK_CLASSIFICATIONS,
  DESK_CLASS_FILTERS,
  canOperateDeskAsMember,
  searchBizDirectory,
  type B2BTier,
  type DeskClassId,
  type DeskTabId,
  type QuickSearchHit,
} from "@/lib/bizArchitecture";
import type { DeskTool, PersonaTier } from "@/components/primitives/data";

interface DeskSwitcherProps {
  activeDesk: DeskTabId;
  memberTier: PersonaTier;
  canSwitchAll: boolean;
  toolsByTier: Record<B2BTier, readonly DeskTool[]>;
  onSelectDesk: (deskId: DeskTabId) => void;
  onQuickOpenTool: (deskId: DeskTabId, slug: string) => void;
  searchInputRef?: RefObject<HTMLInputElement | null>;
}

const CLASS_COUNT: Record<DeskClassId, number> = {
  all: PERSONA_DESKS.length,
  origin: PERSONA_DESKS.filter((d) => DESK_CLASSIFICATIONS[d.id].classId === "origin").length,
  commerce: PERSONA_DESKS.filter((d) => DESK_CLASSIFICATIONS[d.id].classId === "commerce").length,
  sensory: PERSONA_DESKS.filter((d) => DESK_CLASSIFICATIONS[d.id].classId === "sensory").length,
  institutional: PERSONA_DESKS.filter((d) => DESK_CLASSIFICATIONS[d.id].classId === "institutional").length,
};

export function DeskSwitcher({
  activeDesk,
  memberTier,
  canSwitchAll,
  toolsByTier,
  onSelectDesk,
  onQuickOpenTool,
  searchInputRef,
}: DeskSwitcherProps) {
  const [deskClassFilter, setDeskClassFilter] = useState<DeskClassId>("all");
  const [quickQuery, setQuickQuery] = useState("");

  const currentSpec = PERSONA_DESKS.find((d) => d.id === activeDesk) ?? PERSONA_DESKS[0];
  const currentClass = DESK_CLASSIFICATIONS[currentSpec.id];

  const { desks: filteredDesks, hits } = useMemo(
    () =>
      searchBizDirectory({
        query: quickQuery,
        desks: PERSONA_DESKS,
        toolsByTier,
        classId: deskClassFilter,
      }),
    [quickQuery, toolsByTier, deskClassFilter],
  );

  const hasQuery = quickQuery.trim().length > 0;
  const hasActiveFilter = hasQuery || deskClassFilter !== "all";
  const visibleHits = hits.slice(0, 10);

  const handleResetFilters = () => {
    setQuickQuery("");
    setDeskClassFilter("all");
  };

  const handleActivateHit = (hit: QuickSearchHit) => {
    if (hit.kind === "tool" && hit.slug) {
      onQuickOpenTool(hit.deskId, hit.slug);
    } else {
      onSelectDesk(hit.deskId);
    }
    setQuickQuery("");
  };

  return (
    <section
      aria-label="Unified 7-Desk Switcher"
      className="bg-burlap-band mb-5 border border-[var(--hairline)] p-4 md:p-5"
    >
      {/* Header & Active Desk Status */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--hairline)] pb-3.5">
        <div className="max-w-4xl">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate">
            PLATFORM DESK DIRECTORY · 7 INTEGRATED WORKSPACES
          </p>
          <p className="mt-1 text-sm leading-relaxed text-slate">
            Origin intake, roasting foundry, retail bar, sensory cupping, bespoke commissions, and institutional EUDR import inside one ledger.
          </p>
        </div>
        <div className="bg-burlap-card flex shrink-0 items-center gap-2 border border-[var(--hairline)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink">
          <span
            className="h-2 w-2 shrink-0"
            style={{ backgroundColor: currentSpec.accent }}
            aria-hidden="true"
          />
          <span className="whitespace-nowrap">
            ACTIVE: {currentSpec.doorCode} · {currentSpec.shortLabel.toUpperCase()}
          </span>
        </div>
      </div>

      {/* Unified Quick-Search Bar + Classification Filter Tabs */}
      <div className="mt-4 space-y-3">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-stretch">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              role="searchbox"
              value={quickQuery}
              onChange={(e) => setQuickQuery(e.target.value)}
              aria-label="Quick search desks and tools"
              placeholder="Search desks, 56 tools, EUDR... ( / )"
              className="bg-burlap-input min-h-[44px] w-full border border-[var(--hairline)] pl-10 pr-10 font-mono text-xs text-ink placeholder:text-slate focus:border-ink focus:outline-none"
              style={{ caretColor: currentSpec.accent }}
            />
            {quickQuery && (
              <button
                type="button"
                onClick={() => setQuickQuery("")}
                aria-label="Clear quick search"
                className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center text-slate transition-colors hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="bg-burlap-card min-h-[44px] shrink-0 whitespace-nowrap border border-[var(--hairline)] px-4 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink transition-colors hover:border-ink"
            >
              RESET FILTERS
            </button>
          )}
        </div>

        {/* Desk Classification Filter Buttons */}
        <div
          role="group"
          aria-label="Filter desks by classification"
          className="flex flex-wrap items-center gap-2"
        >
          {DESK_CLASS_FILTERS.map((filter) => {
            const active = deskClassFilter === filter.id;
            return (
              <button
                key={filter.id}
                type="button"
                aria-pressed={active}
                onClick={() => setDeskClassFilter(filter.id)}
                className={`min-h-[40px] shrink-0 whitespace-nowrap border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] transition-colors ${
                  active
                    ? "bg-fabric-ink border-ink text-[var(--parchment)]"
                    : "bg-burlap-card border-[var(--hairline)] text-slate hover:border-ink hover:text-ink"
                }`}
              >
                {filter.label} ({CLASS_COUNT[filter.id]})
              </button>
            );
          })}
        </div>
      </div>

      {/* Cross-Desk Quick-Jump Results Panel (visible while typing a query) */}
      {hasQuery && (
        <div
          aria-label="Quick search results"
          className="bg-burlap-card mt-4 border border-[var(--hairline)] p-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-2">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
              QUICK-JUMP DIRECTORY · {hits.length} MATCH{hits.length === 1 ? "" : "ES"}
            </p>
            {hits.length > visibleHits.length && (
              <p className="font-mono text-[10px] text-slate">
                Showing {visibleHits.length} of {hits.length} · Type narrower term to refine
              </p>
            )}
          </div>

          {visibleHits.length > 0 ? (
            <ul className="mt-2 divide-y divide-[var(--hairline)]">
              {visibleHits.map((hit) => (
                <li key={hit.id}>
                  <button
                    type="button"
                    onClick={() => handleActivateHit(hit)}
                    className="flex min-h-[44px] w-full flex-wrap items-center justify-between gap-3 px-2 py-2 text-left transition-colors hover:bg-fabric-deep"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                        <span
                          className="h-1.5 w-1.5 shrink-0"
                          style={{ backgroundColor: hit.accent }}
                          aria-hidden="true"
                        />
                        <span style={{ color: hit.accent }}>{hit.doorCode}</span>
                        <span aria-hidden="true">·</span>
                        <span>{hit.classLabel}</span>
                        {hit.slug && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{hit.slug}</span>
                          </>
                        )}
                      </div>
                      <p className="mt-0.5 font-display text-base leading-snug text-ink">
                        {hit.title}
                      </p>
                      <p className="line-clamp-1 text-xs text-slate">{hit.subtitle}</p>
                    </div>
                    <span
                      className="shrink-0 whitespace-nowrap font-mono text-[10px] font-semibold uppercase tracking-[0.14em]"
                      style={{ color: hit.accent }}
                    >
                      {hit.kind === "tool" ? "OPEN TOOL →" : "OPEN DESK →"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="py-5 text-center">
              <p className="font-mono text-xs uppercase tracking-[0.12em] text-slate">
                NO DESKS OR TOOLS MATCH &ldquo;{quickQuery.trim()}&rdquo;
                {deskClassFilter !== "all" ? " IN THIS CLASSIFICATION" : ""}.
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="bg-fabric-ink mt-3 inline-flex min-h-[40px] items-center border border-ink px-4 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--parchment)] transition-opacity hover:opacity-90"
              >
                RESET SEARCH &amp; FILTERS
              </button>
            </div>
          )}
        </div>
      )}

      {/* Responsive Classified Desks Grid */}
      {filteredDesks.length > 0 ? (
        <div
          role="tablist"
          aria-label="Choose workspace desk"
          className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {filteredDesks.map((desk) => {
            const isActive = desk.id === activeDesk;
            const operable = canOperateDeskAsMember(memberTier, desk.id, canSwitchAll);
            const cls = DESK_CLASSIFICATIONS[desk.id];
            const spanClass =
              filteredDesks.length === 7 && desk.id === "steward"
                ? "sm:col-span-2 lg:col-span-3 xl:col-span-2"
                : "";

            return (
              <button
                key={desk.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onSelectDesk(desk.id)}
                className={`group flex min-h-[144px] flex-col justify-between border p-4 text-left transition-colors ${spanClass} ${
                  isActive
                    ? "bg-fabric-parchment border-[1.5px]"
                    : operable
                      ? "bg-burlap-card border-[var(--hairline)] hover:border-ink"
                      : "bg-fabric-deep border-[var(--hairline)] opacity-90 hover:opacity-100"
                }`}
                style={{
                  borderColor: isActive ? desk.accent : undefined,
                  boxShadow: isActive ? `inset 0 2px 0 ${desk.accent}` : undefined,
                }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-slate">
                      {cls.classLabel} · {desk.doorCode}
                    </span>
                    <span
                      className="h-2.5 w-2.5 shrink-0"
                      style={{ backgroundColor: desk.accent }}
                      aria-hidden="true"
                    />
                  </div>
                  <h2 className="mt-2 font-display text-xl leading-tight text-ink">
                    {desk.shortLabel}
                  </h2>
                  <p className="mt-1 text-xs leading-snug text-slate">{desk.audience}</p>
                </div>

                <div className="mt-3.5 flex w-full items-center justify-between gap-2 border-t border-[var(--hairline)] pt-2.5 font-mono text-[10px] tracking-[0.1em]">
                  <span className="truncate text-slate">{cls.capacityLabel}</span>
                  <span
                    className="shrink-0 whitespace-nowrap font-semibold uppercase"
                    style={{ color: isActive ? desk.accent : operable ? "var(--ink)" : "var(--slate)" }}
                  >
                    {isActive ? "ACTIVE" : operable ? "OPEN →" : "PREVIEW"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        !hasQuery && (
          <div className="bg-burlap-card mt-4 border border-[var(--hairline)] p-5 text-center">
            <p className="font-mono text-xs uppercase tracking-[0.12em] text-slate">
              NO DESKS IN THIS CLASSIFICATION.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="bg-fabric-ink mt-3 inline-flex min-h-[40px] items-center border border-ink px-4 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--parchment)]"
            >
              SHOW ALL 7 DESKS
            </button>
          </div>
        )
      )}

      {/* Active Desk Summary Strip */}
      <div className="bg-burlap-card mt-4 flex flex-wrap items-center justify-between gap-2 border border-[var(--hairline)] px-3.5 py-2.5 font-mono text-[10px]">
        <div className="flex flex-wrap items-center gap-2 text-ink">
          <span className="font-semibold uppercase" style={{ color: currentSpec.accent }}>
            {currentSpec.name}
          </span>
          <span aria-hidden="true" className="text-slate">·</span>
          <span className="uppercase text-slate">{currentClass.workflowType}</span>
          <span aria-hidden="true" className="text-slate">·</span>
          <span className="text-slate">{currentSpec.inheritsFrom}</span>
        </div>
        <span className="text-slate">{currentSpec.pricingLine}</span>
      </div>
    </section>
  );
}
