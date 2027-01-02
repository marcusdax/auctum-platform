/**
 * CuppingRibbon — Phase 4 of docs/map-surfaces-concept.md.
 *
 * A horizontal ribbon of every lot's cup score, sorted by origin region.
 * Each chip shows the lot code + score + species dot. Zero-PII.
 */
import { useMemo, useState } from "react";
import type { Lot } from "@/lib/fallback-data";

const SPECIES_COLOR: Record<string, string> = {
  "Coffea arabica": "#315c26",
  "Coffea canephora": "#a67c3a",
  "Coffea liberica": "#7a5c14",
  "Coffea eugenioides": "#1a6666",
  "Coffea stenophylla": "#8c2f22",
};

function scoreColor(score: number | null | undefined): string {
  if (score == null) return "var(--hairline)";
  // AUCTUM cup-score thresholds: 80+ specialty, 70–79 exchange, <70 commodity.
  if (score >= 90) return "#315c26";
  if (score >= 85) return "#4e8b3d";
  if (score >= 80) return "#8fb4ab";
  if (score >= 70) return "#a67c3a";
  return "#536056";
}

interface Props {
  lots: Lot[];
}

export default function CuppingRibbon({ lots }: Props) {
  const [sort, setSort] = useState<"region" | "score_desc" | "score_asc">("region");
  const sorted = useMemo(() => {
    const scored = lots.filter((l) => l.cup_score != null);
    if (sort === "score_desc") return [...scored].sort((a, b) => (b.cup_score ?? 0) - (a.cup_score ?? 0));
    if (sort === "score_asc") return [...scored].sort((a, b) => (a.cup_score ?? 0) - (b.cup_score ?? 0));
    return [...scored].sort((a, b) => (a.region ?? "").localeCompare(b.region ?? ""));
  }, [lots, sort]);

  const maxScore = useMemo(
    () => sorted.reduce((m, l) => Math.max(m, l.cup_score ?? 0), 0) || 100,
    [sorted]
  );

  return (
    <div
      className="mt-6 border border-[var(--hairline)] bg-burlap-card"
      data-testid="cupping-ribbon"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hairline)] px-3 py-2">
        <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
          CUPPING RIBBON · {sorted.length} scored {sorted.length === 1 ? "lot" : "lots"}
        </div>
        <div className="inline-flex gap-1 font-mono text-[10px] uppercase tracking-[0.1em]">
          {(["region", "score_desc", "score_asc"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setSort(k)}
              className={`border px-2 py-0.5 ${
                sort === k
                  ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--parchment)]"
                  : "border-[var(--hairline)] text-slate hover:border-[var(--ink)]"
              }`}
              data-testid={`cupping-ribbon-sort-${k}`}
            >
              {k === "region" ? "BY REGION" : k === "score_desc" ? "HIGH → LOW" : "LOW → HIGH"}
            </button>
          ))}
        </div>
      </div>
      <div className="flex gap-3 overflow-x-auto px-3 py-4">
        {sorted.map((lot) => {
          const score = lot.cup_score ?? 0;
          const heightPct = Math.max(10, Math.round((score / maxScore) * 100));
          const color = scoreColor(score);
          const spDot = SPECIES_COLOR[lot.species ?? ""] ?? "#536056";
          return (
            <div
              key={lot.id}
              className="flex w-[110px] shrink-0 flex-col justify-end border border-[var(--hairline)] bg-[var(--parchment)]"
              data-testid={`cupping-ribbon-chip-${lot.lot_code}`}
            >
              <div className="relative h-[120px] border-b border-[var(--hairline)]">
                <div
                  className="absolute bottom-0 left-0 right-0"
                  style={{ height: `${heightPct}%`, background: `${color}66`, borderTop: `2px solid ${color}` }}
                  aria-hidden="true"
                />
                <div className="absolute inset-x-0 top-2 text-center font-mono text-[16px] font-semibold text-ink">
                  {score.toFixed(1)}
                </div>
              </div>
              <div className="flex items-center gap-1.5 px-2 py-1.5">
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ background: spDot }}
                  aria-hidden="true"
                />
                <span className="truncate font-mono text-[10px] font-semibold text-ink">{lot.lot_code}</span>
              </div>
              <div className="truncate px-2 pb-1.5 text-[10px] text-slate">{lot.region}</div>
            </div>
          );
        })}
        {sorted.length === 0 && (
          <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
            NO SCORED LOTS YET
          </div>
        )}
      </div>
      <p className="border-t border-[var(--hairline)] px-3 py-2 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        CUP SCORES ARE LAB-VERIFIED · ZERO PII · NO FARMER NAME OR COORDINATES SHOWN
      </p>
    </div>
  );
}
