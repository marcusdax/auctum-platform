/**
 * EudrRegionAggregate — Phase 4 of docs/map-surfaces-concept.md.
 *
 * EUDR Art. 9 compliance summarized at the REGION level — plot counts,
 * total hectarage, deforestation-free rate, geometry-valid rate. Zero-PII
 * by construction: the view renders only per-region aggregates and shows
 * no individual plot coordinates, farmer codes, or farm identifiers.
 * Individual EUDR plot work lives behind the Steward Desk, gated to the
 * minimum roles that have a legitimate need.
 *
 * Data shown here is bundled demo aggregates tied to the FALLBACK_LOTS
 * regions, not live plot geometry — the real Steward pipeline stays on
 * its own Supabase-backed surface.
 */
import { useMemo } from "react";
import type { Lot } from "@/lib/fallback-data";

interface RegionAggregate {
  region: string;
  countryCode: string;
  plots: number;
  totalAreaHa: number;
  deforestationFreePct: number;
  geometryValidPct: number;
  lastPacketIso: string;
}

/**
 * Deterministic demo aggregates. Real values come from the
 * plot-validation pipeline in packages/domain/src/eudr.ts once the
 * Steward data surface is wired. These numbers are shaped to look like a
 * plausible set for each region, never as a claim about any real farm.
 */
const DEMO_AGGREGATES: RegionAggregate[] = [
  { region: "Đắk Lắk", countryCode: "VN", plots: 34, totalAreaHa: 112.8, deforestationFreePct: 100, geometryValidPct: 100, lastPacketIso: "2026-12-14" },
  { region: "Lạc Dương, Lâm Đồng", countryCode: "VN", plots: 12, totalAreaHa: 41.2, deforestationFreePct: 100, geometryValidPct: 100, lastPacketIso: "2026-12-18" },
  { region: "Đà Lạt, Lâm Đồng", countryCode: "VN", plots: 3, totalAreaHa: 6.4, deforestationFreePct: 100, geometryValidPct: 67, lastPacketIso: "2026-11-02" },
];

function pctColor(pct: number): string {
  if (pct >= 100) return "#315c26";
  if (pct >= 95) return "#4e8b3d";
  if (pct >= 80) return "#a67c3a";
  return "#8c2f22";
}

interface Props {
  lots: Lot[];
}

export default function EudrRegionAggregate({ lots }: Props) {
  // The lots list is used only to surface which regions the platform
  // currently serves; the aggregate counts come from DEMO_AGGREGATES
  // (and, in production, from the Steward pipeline).
  const regionsOnPlatform = useMemo(() => new Set(lots.map((l) => l.region)), [lots]);
  const rows = useMemo(
    () =>
      DEMO_AGGREGATES.map((a) => ({
        ...a,
        active: regionsOnPlatform.has(a.region),
      })).sort((a, b) => b.plots - a.plots),
    [regionsOnPlatform]
  );

  const totalPlots = rows.reduce((s, r) => s + r.plots, 0);
  const totalHa = rows.reduce((s, r) => s + r.totalAreaHa, 0);
  const weightedDfp =
    totalPlots === 0
      ? 0
      : rows.reduce((s, r) => s + r.deforestationFreePct * r.plots, 0) / totalPlots;
  const weightedGeo =
    totalPlots === 0
      ? 0
      : rows.reduce((s, r) => s + r.geometryValidPct * r.plots, 0) / totalPlots;

  return (
    <div
      className="mt-6 border border-[var(--hairline)] bg-burlap-card"
      data-testid="eudr-region-aggregate"
    >
      <div className="border-b border-[var(--hairline)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
        EUDR ART. 9 · REGION AGGREGATE · NO INDIVIDUAL PLOT COORDINATES SHOWN
      </div>

      {/* Totals row */}
      <div className="grid grid-cols-2 gap-3 border-b border-[var(--hairline)] p-3 md:grid-cols-4">
        <Totals label="PLOTS" value={String(totalPlots)} />
        <Totals label="TOTAL AREA" value={`${totalHa.toFixed(1)} HA`} />
        <Totals
          label="DEFORESTATION-FREE"
          value={`${weightedDfp.toFixed(1)}%`}
          color={pctColor(weightedDfp)}
        />
        <Totals
          label="GEOMETRY VALID"
          value={`${weightedGeo.toFixed(1)}%`}
          color={pctColor(weightedGeo)}
        />
      </div>

      {/* Per-region table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead className="bg-[var(--parchment-deep)]">
            <tr>
              {["REGION", "ISO", "PLOTS", "AREA (HA)", "DFP", "GEOMETRY", "LAST PACKET"].map((h) => (
                <th
                  key={h}
                  className="border-b border-[var(--hairline)] px-3 py-2 text-left font-mono text-[10px] uppercase tracking-[0.14em] text-slate"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.region} className="hover:bg-[var(--parchment-deep)]">
                <td className="border-b border-[var(--hairline)] px-3 py-2 font-mono text-[11px] font-semibold text-ink">
                  {r.region}
                  {r.active && (
                    <span className="ml-2 inline-block rounded-sm border border-[var(--c-farmer)] px-1 py-px font-mono text-[8px] uppercase tracking-[0.12em] text-[var(--c-farmer)]">
                      ACTIVE
                    </span>
                  )}
                </td>
                <td className="border-b border-[var(--hairline)] px-3 py-2 font-mono text-[11px] text-slate">
                  {r.countryCode}
                </td>
                <td className="border-b border-[var(--hairline)] px-3 py-2 font-mono text-[11px] text-ink">
                  {r.plots}
                </td>
                <td className="border-b border-[var(--hairline)] px-3 py-2 font-mono text-[11px] text-ink">
                  {r.totalAreaHa.toFixed(1)}
                </td>
                <td
                  className="border-b border-[var(--hairline)] px-3 py-2 font-mono text-[11px] font-semibold"
                  style={{ color: pctColor(r.deforestationFreePct) }}
                >
                  {r.deforestationFreePct}%
                </td>
                <td
                  className="border-b border-[var(--hairline)] px-3 py-2 font-mono text-[11px] font-semibold"
                  style={{ color: pctColor(r.geometryValidPct) }}
                >
                  {r.geometryValidPct}%
                </td>
                <td className="border-b border-[var(--hairline)] px-3 py-2 font-mono text-[11px] text-slate">
                  {r.lastPacketIso}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="border-t border-[var(--hairline)] px-3 py-2 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        AGGREGATES ONLY · INDIVIDUAL PLOT COORDINATES ARE PII AND STAY BEHIND THE STEWARD DESK · EUDR CUTOFF 31 DEC 2020
      </p>
    </div>
  );
}

function Totals({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="border border-[var(--hairline)] bg-[var(--parchment)] px-3 py-2">
      <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">{label}</div>
      <div
        className="mt-1 font-mono text-[16px] font-semibold"
        style={{ color: color ?? "var(--ink)" }}
      >
        {value}
      </div>
    </div>
  );
}
