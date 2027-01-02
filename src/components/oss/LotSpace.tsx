/**
 * LOT SPACE: per-desk lot-level data overlay for Spaces.
 *
 * Three tabs:
 *   1. Lot Provenance Timeline  — milestones for the desk's supply-chain window
 *   2. Lot Quality Radar        — quality dimensions with benchmark comparison
 *   3. Lot Attributes & Compare — side-by-side attribute table for two lots
 */
import { useMemo, useState } from "react";
import { useTable } from "@/lib/store";
import type { Lot } from "@/lib/fallback-data";
import type { DeskTabId } from "@/lib/bizArchitecture";
import { DESK_LOT_VIEWS } from "@/lib/lotSpaceEngine";
import { ToolTabs, Cap, Btn, Sel, Table, ModeNote } from "@/components/oss/kit";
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
        <Sel value={lotA} onChange={setLotA} options={options} />
        <Sel value={lotB} onChange={setLotB} options={options} />
      </div>
      {a && b && (
        <div className="mt-4">
          <Table
            head={["Attribute", a.lot_code, b.lot_code]}
            rows={view.attributes.map((attr) => {
              const va = String((a as Record<string, unknown>)[attr.key] ?? "—");
              const vb = String((b as Record<string, unknown>)[attr.key] ?? "—");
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
