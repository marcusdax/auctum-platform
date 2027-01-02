/**
 * LOT SPACE: per-desk lot-level data overlay for Spaces.
 *
 * Four tabs:
 *   1. Lot Provenance Timeline  — milestones for the desk's supply-chain window
 *   2. Lot Quality Radar        — quality dimensions with benchmark comparison
 *   3. Lot Inventory             — summary stats, process breakdown, filterable lot table
 *   4. Lot Attributes & Compare — side-by-side attribute table for two lots
 */
import { useMemo, useState } from "react";
import { useTable } from "@/lib/store";
import type { Lot } from "@/lib/fallback-data";
import type { DeskTabId } from "@/lib/bizArchitecture";
import {
  buildLotInventoryCsv,
  DESK_LOT_VIEWS,
  filterAndSortLots,
  type LotSortDir,
  type LotSortKey,
} from "@/lib/lotSpaceEngine";
import { setPromotedLotCode } from "@/lib/marketingEngine";
import { ToolTabs, Cap, Btn, In, Sel, Table, ModeNote } from "@/components/oss/kit";
import { FALLBACK_LOTS } from "@/lib/fallback-data";

const ACCENT: Record<DeskTabId, string> = {
  farmer: "#2d6a4f",
  collector: "#4a7c59",
  roaster: "#6b4226",
  shop: "#1a4d2e",
  consumer: "#c4a35a",
  patron: "#8b5e3c",
  steward: "#4a6fa5",
  warehouse: "#6c757d",
};

function ProvenanceTimeline({ desk }: { desk: DeskTabId }) {
  const view = DESK_LOT_VIEWS[desk];
  return (
    <section>
      <Cap className="mb-3">{view.headline} — PROVENANCE MILESTONES</Cap>
      <ol className="space-y-3">
        {view.milestones.map((m, i) => (
          <li key={m.phase} className="flex gap-3">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold text-white"
              style={{ background: ACCENT[desk] }}
            >
              {i + 1}
            </span>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em]" style={{ color: ACCENT[desk] }}>
                {m.phase}
              </p>
              <p className="font-display text-sm text-ink">{m.label}</p>
              <p className="text-[11px] text-slate">{m.detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function QualityRadar({ desk }: { desk: DeskTabId }) {
  const view = DESK_LOT_VIEWS[desk];
  const dims = view.qualityDimensions;
  const cx = 140;
  const cy = 115;
  const maxR = 76;
  const polar = (i: number, ratio: number) => {
    const angle = (Math.PI * 2 * i) / Math.max(3, dims.length) - Math.PI / 2;
    return [cx + Math.cos(angle) * maxR * ratio, cy + Math.sin(angle) * maxR * ratio] as const;
  };
  const benchPoints = dims
    .map((d, i) => {
      const span = Math.max(1, d.max - d.min);
      const ratio = Math.max(0.15, Math.min(1, (d.benchmark - d.min) / span));
      const [x, y] = polar(i, ratio);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <section>
      <Cap className="mb-3">{view.headline} — QUALITY BENCHMARKS</Cap>
      {dims.length >= 3 && (
        <div className="mb-4 flex flex-col items-center border border-[var(--hairline)] bg-fabric-parchment p-3 sm:flex-row sm:justify-between sm:gap-6">
          <svg
            viewBox="0 0 280 230"
            className="h-52 w-64 shrink-0"
            role="img"
            aria-label={`${view.headline} quality benchmark radar across ${dims.length} dimensions`}
          >
            {[0.33, 0.66, 1].map((ring) => (
              <polygon
                key={ring}
                points={dims.map((_, i) => polar(i, ring).map((v) => v.toFixed(1)).join(",")).join(" ")}
                fill="none"
                stroke="#17231D"
                strokeOpacity="0.16"
                strokeWidth="1"
              />
            ))}
            {dims.map((d, i) => {
              const [x2, y2] = polar(i, 1);
              const [lx, ly] = polar(i, 1.22);
              return (
                <g key={d.id}>
                  <line x1={cx} y1={cy} x2={x2} y2={y2} stroke="#17231D" strokeOpacity="0.16" strokeWidth="1" />
                  <text
                    x={lx}
                    y={ly}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize="8.5"
                    fill="#17231D"
                    fontFamily="monospace"
                  >
                    {d.label.split(" ")[0]}
                  </text>
                </g>
              );
            })}
            <polygon
              points={benchPoints}
              fill={ACCENT[desk]}
              fillOpacity="0.22"
              stroke={ACCENT[desk]}
              strokeWidth="2"
            />
          </svg>
          <div className="space-y-1.5 text-xs text-slate">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink">
              SCA Specialty Target Polygon
            </p>
            <p className="leading-relaxed">
              Plots the target specialty benchmark across {dims.length} quality dimensions for your desk role.
              Compare individual lot scores side by side in the Compare tab.
            </p>
          </div>
        </div>
      )}
      <Table
        head={["Dimension", "Min", "Benchmark", "Max", "Unit"]}
        rows={dims.map((d) => [d.label, String(d.min), String(d.benchmark), String(d.max), d.unit])}
      />
      <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
        BENCHMARKS REFLECT SCA SPECIALTY THRESHOLDS AND AUCTUM FIELD AVERAGES.
      </p>
    </section>
  );
}

function LotInventory({ desk }: { desk: DeskTabId }) {
  const lots = useTable<Lot>("lots", FALLBACK_LOTS, { column: "lot_code" });
  const view = DESK_LOT_VIEWS[desk];
  const [query, setQuery] = useState("");
  const [processFilter, setProcessFilter] = useState("all");
  const [sortKey, setSortKey] = useState<LotSortKey>("lot_code");
  const [sortDir, setSortDir] = useState<LotSortDir>("ascending");
  const [promotedNotice, setPromotedNotice] = useState<string | null>(null);

  const filtered = useMemo(
    () =>
      filterAndSortLots(lots.rows, {
        query,
        process: processFilter,
        sortKey,
        sortDir,
      }),
    [lots.rows, query, processFilter, sortKey, sortDir],
  );

  const totalLots = lots.rows.length;
  const avgCupScore = totalLots
    ? (lots.rows.reduce((s, l) => s + (l.cup_score ?? 0), 0) / totalLots).toFixed(1)
    : "0.0";
  const processCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const l of lots.rows) {
      const key = l.process || "Unknown";
      map[key] = (map[key] ?? 0) + 1;
    }
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }, [lots.rows]);

  const handleSort = (key: LotSortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "ascending" ? "descending" : "ascending"));
    } else {
      setSortKey(key);
      setSortDir("ascending");
    }
  };

  const handleExportCsv = () => {
    const csv = buildLotInventoryCsv(filtered);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `auctum-lot-inventory-${desk}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePromoteLot = (lotCode: string) => {
    setPromotedLotCode(lotCode);
    setPromotedNotice(`Lot ${lotCode} queued for Marketing Studio Pro (Campaign Planner & Connected Packaging QR).`);
  };

  const columns: readonly { key: LotSortKey; label: string }[] = [
    { key: "lot_code", label: "Lot Code" },
    { key: "producer", label: "Producer" },
    { key: "process", label: "Process" },
    { key: "cup_score", label: "Cup Score" },
    { key: "farmgate_per_lb", label: "Farm-Gate" },
  ];

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Cap>{view.headline} — LOT INVENTORY</Cap>
        <Btn onClick={handleExportCsv} accent={ACCENT[desk]}>
          Export CSV (Zero-PII)
        </Btn>
      </div>
      <ModeNote mode={lots.mode} table="lots" />

      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {[
          { label: "TOTAL LOTS", value: String(totalLots) },
          { label: "AVG CUP SCORE", value: avgCupScore },
          { label: "PROCESSES", value: String(processCounts.length) },
        ].map((s) => (
          <div key={s.label} className="border border-[var(--hairline)] p-3 text-center">
            <p className="font-mono text-lg font-bold tabular-nums" style={{ color: ACCENT[desk] }}>{s.value}</p>
            <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">{s.label}</p>
          </div>
        ))}
      </div>

      {processCounts.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {processCounts.map(([proc, count]) => (
            <span
              key={proc}
              className="inline-block border px-2 py-1 font-mono text-[9px] uppercase tracking-[0.12em]"
              style={{ borderColor: ACCENT[desk], color: ACCENT[desk] }}
            >
              {proc}: {count}
            </span>
          ))}
        </div>
      )}

      <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_200px]">
        <In
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search lot code, producer, or region..."
          aria-label="Search lot inventory"
        />
        <Sel value={processFilter} onChange={(e) => setProcessFilter(e.target.value)} aria-label="Filter by process">
          <option value="all">All processes</option>
          {processCounts.map(([proc]) => (
            <option key={proc} value={proc}>{proc}</option>
          ))}
        </Sel>
      </div>

      {promotedNotice && (
        <p role="status" className="mt-2 border-l-2 border-[var(--ink)] bg-fabric-parchment px-3 py-1.5 font-mono text-[11px] text-ink">
          {promotedNotice}
        </p>
      )}

      <p className="sr-only" aria-live="polite">
        Sorted by {sortKey.replace(/_/g, " ")}, {sortDir}, {filtered.length} rows
      </p>

      <div className="mt-3 overflow-x-auto border border-[var(--hairline)]">
        <table className="w-full border-collapse text-left text-xs">
          <caption className="sr-only">Sortable lot inventory</caption>
          <thead>
            <tr className="border-b border-[var(--hairline)] bg-fabric-parchment font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
              {columns.map((col) => {
                const isSorted = sortKey === col.key;
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={isSorted ? sortDir : undefined}
                    className="p-0 font-medium"
                  >
                    <button
                      type="button"
                      aria-description="Sortable"
                      onClick={() => handleSort(col.key)}
                      className="flex min-h-[38px] w-full cursor-pointer items-center justify-between gap-1 px-3 py-2 text-left font-mono text-[10px] uppercase tracking-[0.12em] text-ink hover:text-oxblood focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--ink)]"
                    >
                      <span>{col.label}</span>
                      <span aria-hidden="true" className="text-[10px] text-slate">
                        {isSorted ? (sortDir === "ascending" ? "▲" : "▼") : "⇅"}
                      </span>
                    </button>
                  </th>
                );
              })}
              <th scope="col" className="px-3 py-2 font-medium">Region</th>
              <th scope="col" className="px-3 py-2 font-medium">Campaign</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--hairline)]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-4 text-center font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                  NO LOTS MATCH YOUR FILTER.
                </td>
              </tr>
            ) : (
              filtered.map((l) => (
                <tr key={l.lot_code} className="hover:bg-fabric-parchment/60">
                  <td className="px-3 py-2.5 font-mono font-semibold text-ink">{l.lot_code}</td>
                  <td className="px-3 py-2.5 text-ink">{l.producer}</td>
                  <td className="px-3 py-2.5 text-slate">{l.process}</td>
                  <td className="px-3 py-2.5 font-mono tabular-nums text-ink">
                    {l.cup_score != null ? l.cup_score.toFixed(1) : "—"}
                  </td>
                  <td className="px-3 py-2.5 font-mono tabular-nums text-ink">
                    {l.farmgate_per_lb != null ? `$${l.farmgate_per_lb.toFixed(2)}` : "—"}
                  </td>
                  <td className="px-3 py-2.5 text-slate">{l.region}</td>
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => handlePromoteLot(l.lot_code)}
                      className="min-h-[30px] cursor-pointer border border-[var(--hairline)] bg-fabric-parchment px-2 py-1 font-mono text-[9px] font-semibold uppercase tracking-[0.1em] text-ink hover:border-ink hover:text-oxblood"
                    >
                      Promote Lot
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function LotCompare({ desk }: { desk: DeskTabId }) {
  const lots = useTable<Lot>("lots", FALLBACK_LOTS, { column: "lot_code" });
  const view = DESK_LOT_VIEWS[desk];
  const [lotA, setLotA] = useState(lots.rows[0]?.id ?? "");
  const [lotB, setLotB] = useState(lots.rows[1]?.id ?? "");

  const a = lots.rows.find((l) => l.id === lotA);
  const b = lots.rows.find((l) => l.id === lotB);

  const options = useMemo(
    () => lots.rows.map((l) => ({ value: l.id, label: `${l.lot_code} — ${l.name}` })),
    [lots.rows],
  );

  return (
    <section>
      <Cap className="mb-3">{view.headline} — LOT COMPARISON</Cap>
      <ModeNote mode={lots.mode} table="lots" />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Sel value={lotA} onChange={(e) => setLotA(e.target.value)}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </Sel>
        <Sel value={lotB} onChange={(e) => setLotB(e.target.value)}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </Sel>
      </div>
      {a && b && (
        <div className="mt-4">
          <Table
            head={["Attribute", a.lot_code, b.lot_code]}
            rows={view.attributes.map((attr) => {
              const va = String((a as unknown as Record<string, unknown>)[attr.key] ?? "—");
              const vb = String((b as unknown as Record<string, unknown>)[attr.key] ?? "—");
              return [
                `${attr.label}${attr.unit ? ` (${attr.unit})` : ""}`,
                va,
                vb,
              ];
            })}
          />
        </div>
      )}
      {lots.rows.length < 2 && (
        <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
          ADD AT LEAST TWO LOTS TO COMPARE.
        </p>
      )}
    </section>
  );
}

export default function LotSpace({ desk, accent }: { desk: DeskTabId; accent?: string }) {
  const color = accent ?? ACCENT[desk];
  const tabs: [string, React.ReactNode][] = [
    ["Provenance", <ProvenanceTimeline key="prov" desk={desk} />],
    ["Quality", <QualityRadar key="qual" desk={desk} />],
    ["Inventory", <LotInventory key="inv" desk={desk} />],
    ["Compare", <LotCompare key="cmp" desk={desk} />],
  ];

  return (
    <section aria-label="Lot Space">
      <p className="kicker mb-2" style={{ color }}>
        LOT SPACE — {DESK_LOT_VIEWS[desk].headline.toUpperCase()}
      </p>
      <ToolTabs tabs={tabs} accent={color} />
    </section>
  );
}
