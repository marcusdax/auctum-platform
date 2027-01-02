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
import { DESK_LOT_VIEWS } from "@/lib/lotSpaceEngine";
import { ToolTabs, Cap, Sel, Table, ModeNote } from "@/components/oss/kit";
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
  return (
    <section>
      <Cap className="mb-3">{view.headline} — QUALITY BENCHMARKS</Cap>
      <Table
        head={["Dimension", "Min", "Benchmark", "Max", "Unit"]}
        rows={view.qualityDimensions.map((d) => [d.label, String(d.min), String(d.benchmark), String(d.max), d.unit])}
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
  const [filter, setFilter] = useState("");

  const filtered = useMemo(() => {
    if (!filter) return lots.rows;
    const q = filter.toLowerCase();
    return lots.rows.filter(
      (l) =>
        l.lot_code.toLowerCase().includes(q) ||
        l.name.toLowerCase().includes(q) ||
        l.producer.toLowerCase().includes(q) ||
        l.region.toLowerCase().includes(q) ||
        l.process.toLowerCase().includes(q),
    );
  }, [lots.rows, filter]);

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

  return (
    <section>
      <Cap className="mb-3">{view.headline} — LOT INVENTORY</Cap>
      <ModeNote mode={lots.mode} table="lots" />

      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {[
          { label: "TOTAL LOTS", value: String(totalLots) },
          { label: "AVG CUP SCORE", value: avgCupScore },
          { label: "PROCESSES", value: String(processCounts.length) },
        ].map((s) => (
          <div key={s.label} className="border border-[var(--hairline)] p-3 text-center">
            <p className="font-mono text-lg font-bold" style={{ color: ACCENT[desk] }}>{s.value}</p>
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

      <div className="mt-4">
        <Sel value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter lots...">
          <option value="">All lots</option>
          {processCounts.map(([proc]) => (
            <option key={proc} value={proc}>{proc}</option>
          ))}
        </Sel>
      </div>

      <div className="mt-3">
        <Table
          head={["Lot Code", "Name", "Producer", "Region", "Process", "Altitude", "Cup Score"]}
          rows={filtered.map((l) => [
            l.lot_code,
            l.name,
            l.producer,
            l.region,
            l.process,
            l.altitude,
            l.cup_score != null ? String(l.cup_score) : "\u2014",
          ])}
          empty="NO LOTS MATCH YOUR FILTER."
        />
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
