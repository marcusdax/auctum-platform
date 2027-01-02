/**
 * HarvestTimeline — Phase 3C of docs/map-surfaces-concept.md.
 *
 * A calendar-axis view of every lot on the platform: each lot is a
 * colored bar on its harvest_window range, colored by species, anchored
 * on a row for its region. A month scrubber highlights "what's being
 * harvested right now" and drives a live count.
 *
 * Zero-PII: the timeline reads only the public columns of the Lot record
 * (lot_code, region, species, harvest_window, cup_score, altitude). It
 * NEVER reads producer, displayName, phone, wallet, or raw farm GPS.
 * scripts/harvestTimeline.test.ts enforces that statically.
 */
import { useMemo, useState } from "react";
import type { Lot } from "@/lib/fallback-data";
import {
  parseHarvestWindow,
  windowCovers,
  type HarvestWindow,
} from "../../../packages/domain/src/index.ts";

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

const SPECIES_COLOR: Record<string, string> = {
  "Coffea arabica": "#315c26",
  "Coffea canephora": "#a67c3a",
  "Coffea liberica": "#7a5c14",
  "Coffea eugenioides": "#1a6666",
  "Coffea stenophylla": "#8c2f22",
};

function speciesColor(species: string | undefined): string {
  if (!species) return "#536056";
  return SPECIES_COLOR[species] ?? "#536056";
}

function monthKey(year: number, month: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

interface TimelineLot {
  lot: Lot;
  window: HarvestWindow;
}

interface HarvestTimelineProps {
  lots: Lot[];
}

export default function HarvestTimeline({ lots }: HarvestTimelineProps) {
  const parsed = useMemo<TimelineLot[]>(
    () => lots.map((lot) => ({ lot, window: parseHarvestWindow(lot.harvest_window) })),
    [lots]
  );

  // Compute the timeline's visible year range from the data. A calendar
  // that covers only what the lots actually span keeps the axis readable.
  const { minYear, maxYear } = useMemo(() => {
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (const { window: w } of parsed) {
      if (w.kind === "range") {
        if (w.startYear < min) min = w.startYear;
        if (w.endYear > max) max = w.endYear;
      } else if (w.kind === "single") {
        if (w.year < min) min = w.year;
        if (w.year > max) max = w.year;
      }
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      const now = new Date();
      min = now.getUTCFullYear() - 1;
      max = now.getUTCFullYear();
    }
    return { minYear: min, maxYear: max };
  }, [parsed]);

  const totalMonths = (maxYear - minYear + 1) * 12;
  const colLabels: { label: string; year: number; month: number }[] = [];
  for (let y = minYear; y <= maxYear; y++) {
    for (let m = 0; m < 12; m++) {
      colLabels.push({ label: MONTHS[m]!, year: y, month: m });
    }
  }

  // Default the scrubber to the current UTC month, clamped to the visible range.
  const now = new Date();
  const defaultIdx = Math.max(
    0,
    Math.min(
      totalMonths - 1,
      (now.getUTCFullYear() - minYear) * 12 + now.getUTCMonth()
    )
  );
  const [cursor, setCursor] = useState(defaultIdx);
  const cursorYear = minYear + Math.floor(cursor / 12);
  const cursorMonth = cursor % 12;

  const activeCount = useMemo(
    () => parsed.filter(({ window: w }) => windowCovers(w, cursorYear, cursorMonth)).length,
    [parsed, cursorYear, cursorMonth]
  );

  // Group the lots by region so the rows cluster origins that share a landscape.
  const byRegion = useMemo(() => {
    const m = new Map<string, TimelineLot[]>();
    for (const t of parsed) {
      const key = t.lot.region || "—";
      const arr = m.get(key) ?? [];
      arr.push(t);
      m.set(key, arr);
    }
    return Array.from(m.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [parsed]);

  const colWidth = 48; // px

  return (
    <div className="mt-6 border border-[var(--hairline)] bg-burlap-card" data-testid="harvest-timeline">
      {/* Scrubber */}
      <div className="flex flex-wrap items-center gap-3 border-b border-[var(--hairline)] p-3">
        <div className="flex-1">
          <label className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            SCRUB MONTH
          </label>
          <input
            type="range"
            min={0}
            max={totalMonths - 1}
            value={cursor}
            onChange={(e) => setCursor(Number(e.target.value))}
            className="mt-2 w-full accent-[var(--c-farmer)]"
            aria-label="Scrub the harvest month"
            data-testid="harvest-timeline-scrubber"
          />
        </div>
        <div className="shrink-0 border border-[var(--hairline)] bg-[var(--parchment)] px-3 py-2 text-right font-mono text-[10px] uppercase tracking-[0.12em]">
          <div className="text-slate">{MONTHS[cursorMonth]} {cursorYear}</div>
          <div className="mt-1 text-[14px] font-semibold text-[var(--c-farmer)]" data-testid="harvest-timeline-active-count">
            {activeCount} {activeCount === 1 ? "lot" : "lots"} harvesting
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 border-b border-[var(--hairline)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
        <span>SPECIES:</span>
        {Object.entries(SPECIES_COLOR).map(([s, c]) => (
          <span key={s} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: c }} aria-hidden="true" />
            {s.replace("Coffea ", "")}
          </span>
        ))}
      </div>

      {/* Timeline grid — scrolls horizontally on small screens */}
      <div className="overflow-x-auto">
        <div style={{ width: `${180 + totalMonths * colWidth}px` }}>
          {/* Month header */}
          <div className="sticky top-0 z-10 flex border-b border-[var(--hairline)] bg-[var(--parchment-deep)]">
            <div className="shrink-0 border-r border-[var(--hairline)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate" style={{ width: 180 }}>
              REGION / LOT
            </div>
            {colLabels.map((c, i) => (
              <div
                key={`${c.year}-${c.month}`}
                className="shrink-0 border-r border-[var(--hairline)] py-2 text-center font-mono text-[9px] uppercase tracking-[0.12em]"
                style={{
                  width: colWidth,
                  color: i === cursor ? "var(--c-farmer)" : "var(--slate)",
                  fontWeight: i === cursor ? 700 : 400,
                  background:
                    i === cursor ? "rgba(49, 92, 38, 0.08)" : c.month === 0 ? "rgba(26, 102, 102, 0.05)" : "transparent",
                }}
              >
                {c.month === 0 && <div className="mb-0.5 font-semibold text-ink">{c.year}</div>}
                {c.label}
              </div>
            ))}
          </div>

          {/* Region groups */}
          {byRegion.map(([region, items]) => (
            <div key={region}>
              <div
                className="sticky left-0 z-[5] border-t border-[var(--hairline)] bg-[var(--parchment-deep)] px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-ink"
              >
                {region}
              </div>
              {items.map(({ lot, window: w }) => (
                <div key={lot.id} className="flex border-t border-[var(--hairline)] hover:bg-[var(--parchment-deep)]">
                  <div
                    className="shrink-0 border-r border-[var(--hairline)] px-3 py-2"
                    style={{ width: 180 }}
                  >
                    <div className="font-mono text-[11px] font-semibold text-ink">{lot.lot_code}</div>
                    <div className="text-[11px] text-slate">{lot.species?.replace("Coffea ", "") ?? "—"}</div>
                    {lot.cup_score != null && (
                      <div className="font-mono text-[9px] text-slate">CUP {lot.cup_score.toFixed(1)}</div>
                    )}
                  </div>
                  <div
                    className="relative shrink-0"
                    style={{ width: totalMonths * colWidth, height: 44 }}
                  >
                    {/* Month grid lines */}
                    {colLabels.map((c, i) => (
                      <div
                        key={`g-${c.year}-${c.month}`}
                        className="absolute inset-y-0 border-r border-[var(--hairline)] opacity-60"
                        style={{
                          left: i * colWidth,
                          width: colWidth,
                          background: i === cursor ? "rgba(49, 92, 38, 0.08)" : "transparent",
                        }}
                      />
                    ))}
                    {/* Harvest bar */}
                    {(() => {
                      const color = speciesColor(lot.species);
                      if (w.kind === "range") {
                        const startIdx =
                          (w.startYear - minYear) * 12 + w.startMonth;
                        const endIdx = (w.endYear - minYear) * 12 + w.endMonth;
                        const left = Math.max(0, startIdx) * colWidth + 4;
                        const width =
                          Math.min(totalMonths - 1, endIdx) * colWidth - left + colWidth - 4;
                        return (
                          <div
                            className="absolute top-2 h-7 rounded-[2px] border"
                            style={{
                              left,
                              width,
                              background: `${color}22`,
                              borderColor: color,
                            }}
                            title={`${lot.lot_code} · ${w.raw}`}
                            data-testid={`harvest-bar-${lot.lot_code}`}
                          >
                            <div
                              className="h-full"
                              style={{
                                background: `linear-gradient(90deg, ${color}44, ${color}88)`,
                              }}
                            />
                            <div
                              className="absolute inset-x-1 bottom-0 top-0 flex items-center px-1.5 font-mono text-[9px] font-semibold uppercase tracking-[0.1em] text-ink"
                            >
                              {w.raw}
                            </div>
                          </div>
                        );
                      }
                      if (w.kind === "single") {
                        const idx = (w.year - minYear) * 12 + w.month;
                        return (
                          <div
                            className="absolute top-2 h-7 rounded-[2px] border"
                            style={{
                              left: idx * colWidth + 4,
                              width: colWidth - 8,
                              background: `${color}44`,
                              borderColor: color,
                            }}
                            title={`${lot.lot_code} · ${w.raw}`}
                            data-testid={`harvest-bar-${lot.lot_code}`}
                          />
                        );
                      }
                      // Trial / unknown — render as a dashed pill on the current cursor month
                      return (
                        <div
                          className="absolute top-2 flex h-7 items-center rounded-[2px] border border-dashed px-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-slate"
                          style={{
                            left: cursor * colWidth + 4,
                            width: colWidth - 8,
                            borderColor: "var(--hairline)",
                            background: "var(--parchment)",
                          }}
                          title={`${lot.lot_code} · ${w.raw}`}
                          data-testid={`harvest-bar-${lot.lot_code}`}
                        >
                          {w.kind === "trial" ? "TRIAL" : "?"}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Footer disclosure */}
      <p className="border-t border-[var(--hairline)] px-3 py-2 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        VERIFIED HARVEST WINDOWS · ZERO PII · NO FARMER NAME OR COORDINATES SHOWN
      </p>
    </div>
  );
}
