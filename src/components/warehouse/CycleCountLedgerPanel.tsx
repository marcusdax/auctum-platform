import { useMemo, useState } from "react";
import { evaluateCycleCount } from "../../../packages/domain/src/index.ts";
import { enqueueOutboxMutation } from "@/lib/syncOutbox";
import TermExplain from "@/components/shared/TermExplain";

/**
 * Interactive Cycle-Count Drift Ledger powered by evaluateCycleCount().
 * Reconciles physical floor bags against system records with append-only corrections.
 */
export default function CycleCountLedgerPanel({
  floorMode,
  onActionNotice,
}: {
  floorMode: boolean;
  onActionNotice: (msg: string) => void;
}) {
  const [lotId, setLotId] = useState("LOT-ETH-2027-019");
  const [recordBags, setRecordBags] = useState(250);
  const [floorBags, setFloorBags] = useState(248);
  const [tolerancePct, setTolerancePct] = useState(0.5);
  const [priorCorrections, setPriorCorrections] = useState(0);

  const result = useMemo(() => {
    const safeRecord = Math.max(1, Math.floor(recordBags || 1));
    const safeFloor = Math.max(0, Math.floor(floorBags || 0));
    const safeTol = Math.max(0, Number.isFinite(tolerancePct) ? tolerancePct : 0);
    const safePrior = Math.max(0, Math.floor(priorCorrections || 0));
    return evaluateCycleCount({
      lotId,
      recordBags: safeRecord,
      floorBags: safeFloor,
      tolerancePct: safeTol,
      priorCorrections: safePrior,
    });
  }, [lotId, recordBags, floorBags, tolerancePct, priorCorrections]);

  const btnMinH = floorMode ? "min-h-[52px]" : "min-h-[40px]";
  const isAlert = result.verdict !== "IN_TOLERANCE";

  const handleLogCount = () => {
    enqueueOutboxMutation({
      entityType: "warehouse_cycle_count",
      lotCode: lotId,
      summary: `Cycle count ${lotId}: floor ${result.floorBags} vs record ${result.recordBags} (${result.verdict})`,
      payload: {
        lotId,
        recordBags: result.recordBags,
        floorBags: result.floorBags,
        varianceBags: result.varianceBags,
        variancePct: result.variancePct,
        verdict: result.verdict,
        formulaVersion: result.formulaVersion,
      },
    });
    onActionNotice(`Logged append-only cycle count for ${lotId}: ${result.verdict} (${result.varianceBags} bags).`);
  };

  return (
    <div className="border border-[var(--hairline)] bg-burlap-card p-4 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
            <TermExplain id="cycle_count_drift">Cycle-Count Drift Ledger</TermExplain>
          </p>
          <p className="mt-0.5 text-xs text-slate">
            Compare physical floor bags against the system record. Variances append a correction row instead of editing history.
          </p>
        </div>
        <span
          className={`border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] ${
            isAlert ? "border-[var(--oxblood)] text-oxblood" : "border-[var(--ink)] text-ink"
          }`}
        >
          {result.verdict.replace(/_/g, " ")}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-5">
        <label className="block text-xs sm:col-span-2">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">Lot Code</span>
          <input
            type="text"
            value={lotId}
            onChange={(e) => setLotId(e.target.value)}
            className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-fabric-parchment px-3 font-mono text-xs text-ink"
          />
        </label>
        <label className="block text-xs">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">Record Bags</span>
          <input
            type="number"
            min={1}
            value={recordBags}
            onChange={(e) => setRecordBags(Number(e.target.value))}
            className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-fabric-parchment px-3 font-mono text-xs text-ink"
          />
        </label>
        <label className="block text-xs">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">Floor Count</span>
          <input
            type="number"
            min={0}
            value={floorBags}
            onChange={(e) => setFloorBags(Number(e.target.value))}
            className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-fabric-parchment px-3 font-mono text-xs text-ink"
          />
        </label>
        <label className="block text-xs">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">Prior Fixes</span>
          <input
            type="number"
            min={0}
            value={priorCorrections}
            onChange={(e) => setPriorCorrections(Number(e.target.value))}
            className="mt-1 min-h-[44px] w-full border border-[var(--hairline)] bg-fabric-parchment px-3 font-mono text-xs text-ink"
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border border-[var(--hairline)] bg-fabric-parchment px-3 py-2 font-mono text-xs">
        <span>
          Variance: <strong className={isAlert ? "text-oxblood" : "text-ink"}>{result.varianceBags > 0 ? `+${result.varianceBags}` : result.varianceBags} bags ({result.variancePct}%)</strong>
        </span>
        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate">
          Tolerance %
          <input
            type="number"
            step="0.1"
            min="0"
            value={tolerancePct}
            onChange={(e) => setTolerancePct(Number(e.target.value))}
            className="w-16 border border-[var(--hairline)] bg-burlap-card px-2 py-1 font-mono text-xs text-ink"
          />
        </label>
      </div>

      {result.blocks.map((b) => (
        <div key={b.code} className="border border-[var(--oxblood)] bg-fabric-parchment p-3 text-xs">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-oxblood">{b.code}</p>
          <p className="mt-1 text-ink">{b.reason}</p>
          <p className="mt-1 font-mono text-[11px] text-oxblood">Remedy: {b.remedy}</p>
        </div>
      ))}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[10px] text-slate">Rule: {result.formulaVersion}</span>
        <button
          type="button"
          onClick={handleLogCount}
          className={`${btnMinH} cursor-pointer bg-[var(--ink)] px-4 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-parchment`}
        >
          Append Cycle-Count Row
        </button>
      </div>
    </div>
  );
}
