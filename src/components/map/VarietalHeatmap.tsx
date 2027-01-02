/**
 * VarietalHeatmap — Phase 4 of docs/map-surfaces-concept.md.
 *
 * A species × region crosstab: each cell is shaded by how many lots fall
 * in that intersection. Reads only the public columns of the Lot record
 * (lot_code, region, species, cup_score) — House Rule #7: no farmer name,
 * phone, ID, wallet, or raw farm GPS.
 */
import { useMemo } from "react";
import type { Lot } from "@/lib/fallback-data";

const SPECIES_COLOR: Record<string, string> = {
  "Coffea arabica": "#315c26",
  "Coffea canephora": "#a67c3a",
  "Coffea liberica": "#7a5c14",
  "Coffea eugenioides": "#1a6666",
  "Coffea stenophylla": "#8c2f22",
};

function speciesColor(species: string): string {
  return SPECIES_COLOR[species] ?? "#536056";
}

interface Props {
  lots: Lot[];
}

export default function VarietalHeatmap({ lots }: Props) {
  const { regions, species, cells, max } = useMemo(() => {
    const r = new Set<string>();
    const s = new Set<string>();
    const c = new Map<string, { count: number; scores: number[]; codes: string[] }>();
    for (const lot of lots) {
      const region = lot.region ?? "—";
      const spec = lot.species ?? "—";
      r.add(region);
      s.add(spec);
      const key = `${spec}::${region}`;
      const bucket = c.get(key) ?? { count: 0, scores: [], codes: [] };
      bucket.count += 1;
      if (lot.cup_score != null) bucket.scores.push(lot.cup_score);
      bucket.codes.push(lot.lot_code);
      c.set(key, bucket);
    }
    let m = 0;
    for (const { count } of c.values()) if (count > m) m = count;
    return {
      regions: Array.from(r).sort(),
      species: Array.from(s).sort(),
      cells: c,
      max: m || 1,
    };
  }, [lots]);

  return (
    <div
      className="mt-6 border border-[var(--hairline)] bg-burlap-card"
      data-testid="varietal-heatmap"
    >
      <div className="border-b border-[var(--hairline)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        SPECIES × REGION · darker = more lots · cell label = count (median cup)
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-[var(--parchment-deep)]">
              <th className="sticky left-0 z-10 border-b border-r border-[var(--hairline)] bg-[var(--parchment-deep)] px-3 py-2 text-left font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                REGION ↓ / SPECIES →
              </th>
              {species.map((sp) => (
                <th
                  key={sp}
                  className="border-b border-r border-[var(--hairline)] px-2 py-2 text-left font-mono text-[10px] uppercase tracking-[0.14em] text-ink"
                >
                  <span
                    className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle"
                    style={{ background: speciesColor(sp) }}
                    aria-hidden="true"
                  />
                  {sp.replace("Coffea ", "")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {regions.map((region) => (
              <tr key={region} className="hover:bg-[var(--parchment-deep)]">
                <th className="sticky left-0 z-[5] border-b border-r border-[var(--hairline)] bg-[var(--parchment)] px-3 py-2 text-left font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-ink">
                  {region}
                </th>
                {species.map((sp) => {
                  const cell = cells.get(`${sp}::${region}`);
                  if (!cell) {
                    return (
                      <td
                        key={sp}
                        className="border-b border-r border-[var(--hairline)] px-2 py-2 text-center font-mono text-[10px] text-slate/40"
                      >
                        ·
                      </td>
                    );
                  }
                  const intensity = cell.count / max;
                  const color = speciesColor(sp);
                  const median =
                    cell.scores.length > 0
                      ? [...cell.scores].sort()[Math.floor(cell.scores.length / 2)]!.toFixed(1)
                      : "—";
                  return (
                    <td
                      key={sp}
                      className="border-b border-r border-[var(--hairline)] px-2 py-2 text-center font-mono text-[11px]"
                      style={{
                        background: `${color}${Math.max(18, Math.round(intensity * 150)).toString(16).padStart(2, "0")}`,
                        color: "#1B1C1F",
                      }}
                      title={`${cell.count} lots — ${cell.codes.join(", ")}`}
                      data-testid={`varietal-cell-${sp}-${region}`}
                    >
                      <div className="text-[13px] font-semibold">{cell.count}</div>
                      <div className="text-[9px] text-slate">cup {median}</div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-[var(--hairline)] px-3 py-2 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        ZERO PII · NO FARMER NAME OR COORDINATES SHOWN · LOT CODES AVAILABLE ON HOVER
      </p>
    </div>
  );
}
