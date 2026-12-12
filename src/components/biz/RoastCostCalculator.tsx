/**
 * Phase 3 — Roaster: Full Roast Cost (COGS) Calculator.
 * Computes per-kg and per-lb roasted cost from green price, roast loss %,
 * energy, labor, and packaging, with wholesale/retail margin comparison and optional K-Dense review.
 */
import { useMemo, useState } from "react";
import type { FC } from "react";
import { computeRoastCogs, fnv32Hex, type RoastCogsInput } from "@/lib/eudr";
import { useKDenseStream } from "@/hooks/useKDenseStream";
import { AIAuditBadge } from "@/components/shared/AIAuditBadge";
import { AIHumanOverride } from "@/components/shared/AIHumanOverride";

const DEFAULT_INPUT: RoastCogsInput = {
  greenCostPerKg: 9.2,
  roastLossPct: 14.5,
  batchGreenKg: 12,
  energyPerBatchUsd: 4.5,
  laborPerBatchUsd: 24,
  packagingPerKgUsd: 1.85,
  wholesalePricePerKg: 24,
  retailPricePerKg: 42,
};

export const RoastCostCalculatorTool: FC = () => {
  const [form, setForm] = useState<RoastCogsInput>(DEFAULT_INPUT);
  const kdense = useKDenseStream({
    skill: "coffee-omni-expert",
    toolSlug: "roast-cost-calculator",
    personaTier: "roaster",
  });

  const result = useMemo(() => computeRoastCogs(form), [form]);

  const setNum = (k: keyof RoastCogsInput, raw: string) => {
    const v = parseFloat(raw);
    setForm((f) => ({ ...f, [k]: Number.isFinite(v) ? v : 0 }));
  };

  const handleAnalyze = () => {
    void kdense.send(
      `Review these roastery COGS numbers: green $${form.greenCostPerKg}/kg, roast loss ${form.roastLossPct}%, batch ${form.batchGreenKg}kg, roasted COGS $${result.totalCostPerRoastedKg}/kg ($${result.totalCostPerRoastedLb}/lb), wholesale margin ${result.wholesaleMarginPct}%, retail margin ${result.retailMarginPct}%. Suggest 3 concrete margin improvements without lowering farmgate price.`,
      { input: form, result },
    );
  };

  return (
    <div className="space-y-5 p-4 font-mono text-xs text-ink">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
        <span className="font-medium uppercase tracking-[0.14em] text-[var(--c-roaster)]">
          ROAST COST &amp; COGS CALCULATOR
        </span>
        {kdense.streaming ? (
          <AIAuditBadge status="pending" />
        ) : kdense.auditReceiptId ? (
          <AIAuditBadge status="logged" receiptId={kdense.auditReceiptId} />
        ) : null}
      </div>

      {/* Inputs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {([
          ["GREEN COST ($/KG)", "greenCostPerKg"],
          ["ROAST LOSS (%)", "roastLossPct"],
          ["BATCH GREEN (KG)", "batchGreenKg"],
          ["ENERGY ($/BATCH)", "energyPerBatchUsd"],
          ["LABOR ($/BATCH)", "laborPerBatchUsd"],
          ["PACKAGING ($/KG)", "packagingPerKgUsd"],
          ["WHOLESALE ($/KG)", "wholesalePricePerKg"],
          ["RETAIL ($/KG)", "retailPricePerKg"],
        ] as Array<[string, keyof RoastCogsInput]>).map(([label, key]) => (
          <div key={key} className="space-y-0.5">
            <div className="text-[8px] uppercase tracking-[0.14em] text-slate">{label}</div>
            <input
              type="number"
              step="0.05"
              value={form[key]}
              onChange={(e) => setNum(key, e.target.value)}
              className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs focus:outline-none"
            />
          </div>
        ))}
      </div>

      {/* Output KPI Grid */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="border border-[var(--hairline)] p-3">
          <div className="text-[8px] uppercase tracking-[0.14em] text-slate">ROASTED COGS / KG</div>
          <div className="mt-1 text-base font-semibold text-[var(--c-roaster)]">
            ${result.totalCostPerRoastedKg.toFixed(2)}
          </div>
          <div className="text-[9px] text-slate">${result.totalCostPerRoastedLb.toFixed(2)} / lb</div>
        </div>
        <div className="border border-[var(--hairline)] p-3">
          <div className="text-[8px] uppercase tracking-[0.14em] text-slate">BATCH YIELD</div>
          <div className="mt-1 text-base font-semibold">{result.roastedYieldKg.toFixed(2)} kg</div>
          <div className="text-[9px] text-slate">
            Green ${result.greenCostPerRoastedKg.toFixed(2)} + OH ${result.overheadPerRoastedKg.toFixed(2)}
          </div>
        </div>
        <div className="border border-[var(--hairline)] p-3">
          <div className="text-[8px] uppercase tracking-[0.14em] text-slate">WHOLESALE MARGIN</div>
          <div
            className="mt-1 text-base font-semibold"
            style={{ color: result.wholesaleMarginPct >= 35 ? "var(--status-verified)" : "var(--status-review)" }}
          >
            {result.wholesaleMarginPct.toFixed(1)}%
          </div>
          <div className="text-[9px] text-slate">Target ≥ 35%</div>
        </div>
        <div className="border border-[var(--hairline)] p-3">
          <div className="text-[8px] uppercase tracking-[0.14em] text-slate">RETAIL MARGIN</div>
          <div
            className="mt-1 text-base font-semibold"
            style={{ color: result.retailMarginPct >= 60 ? "var(--status-verified)" : "var(--status-review)" }}
          >
            {result.retailMarginPct.toFixed(1)}%
          </div>
          <div className="text-[9px] text-slate">Target ≥ 60%</div>
        </div>
      </div>

      <button
        type="button"
        onClick={handleAnalyze}
        disabled={kdense.streaming}
        className="border px-3 py-1 text-[9px] uppercase tracking-[0.12em] disabled:opacity-40"
        style={{ borderColor: "var(--c-roaster)", color: "var(--c-roaster)" }}
      >
        {kdense.streaming ? "ANALYZING…" : "ASK K-DENSE FOR MARGIN SCENARIOS →"}
      </button>

      {kdense.error && (
        <div className="border border-[var(--hairline)] p-2 text-[9px] text-slate">
          K-Dense scenario advisor is not switched on yet ({kdense.error}). Deterministic COGS figures above remain live.
        </div>
      )}

      {kdense.text && (
        <div className="space-y-3 border border-[var(--hairline)] p-3">
          <div className="whitespace-pre-wrap text-[11px] leading-relaxed">{kdense.text}</div>
          {!kdense.streaming && (
            <AIHumanOverride
              toolSlug="roast-cost-calculator"
              personaTier="roaster"
              model="k-dense-byok"
              promptHash={fnv32Hex(JSON.stringify(form))}
              responseHash={fnv32Hex(kdense.text)}
              provenanceToken={kdense.provenanceToken}
              decisionContext={{ cogs_per_kg: result.totalCostPerRoastedKg }}
            />
          )}
        </div>
      )}
    </div>
  );
};
