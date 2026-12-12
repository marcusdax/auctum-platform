/**
 * Phase 4 — MASTERNEX DTA Shapley Premium Distribution Calculator.
 * Transparently splits quality premiums across cooperative contributors
 * (farm harvest, wet mill, drying beds, cupping/QC) with downloadable receipt.
 */
import { useMemo, useState } from "react";
import type { FC } from "react";
import { computeShapleySplit, fnv32Hex } from "@/lib/eudr";
import { useAIAuditLog } from "@/hooks/useAIAuditLog";
import { AIAuditBadge } from "@/components/shared/AIAuditBadge";

export const DtaPremiumAttribution: FC<{ accent?: string }> = ({ accent = "var(--c-farmer)" }) => {
  const [poolUsd, setPoolUsd] = useState("1200");
  const [weights, setWeights] = useState([
    { role: "Smallholder Farm (Cherry & Plot)", weight: 55 },
    { role: "Wet Mill / Fermentation", weight: 20 },
    { role: "Raised-Bed Drying & Sorting", weight: 15 },
    { role: "Cupping QC & Export Prep", weight: 10 },
  ]);
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const { log } = useAIAuditLog();

  const pool = Math.max(0, parseFloat(poolUsd) || 0);
  const split = useMemo(() => computeShapleySplit(pool, weights), [pool, weights]);

  const handleExport = async () => {
    const payload = {
      schema: "auctum.dta.shapley-split.v1",
      generated_at: new Date().toISOString(),
      premium_pool_usd: pool,
      allocations: split,
    };
    const rec = await log({
      tool_slug: "dta-premium-attribution",
      persona_tier: "farmer",
      model: "masternex-dta-shapley",
      prompt_hash: fnv32Hex(JSON.stringify(weights)),
      response_hash: fnv32Hex(JSON.stringify(split)),
      provenance_token: null,
      decision_context: { premium_pool_usd: pool },
    });
    setReceiptId(rec?.id ?? null);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `auctum-premium-split-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 p-4 font-mono text-xs text-ink">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
        <span className="font-medium uppercase tracking-[0.14em]" style={{ color: accent }}>
          COOPERATIVE PREMIUM ATTRIBUTION (DTA)
        </span>
        {receiptId && <AIAuditBadge status="logged" receiptId={receiptId} />}
      </div>

      <div className="space-y-1">
        <label className="text-[9px] uppercase tracking-[0.14em] text-slate">QUALITY PREMIUM POOL (USD)</label>
        <input
          type="number"
          min={0}
          value={poolUsd}
          onChange={(e) => setPoolUsd(e.target.value)}
          className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs focus:outline-none"
        />
      </div>

      <div className="space-y-2">
        {weights.map((item, idx) => (
          <div key={item.role} className="flex items-center justify-between gap-3 border border-[var(--hairline)] p-2">
            <div className="flex-1">
              <div className="font-medium">{item.role}</div>
              <div className="text-[9px] text-slate">
                Share: {split[idx]?.sharePct ?? 0}% · Payout: ${(split[idx]?.payoutUsd ?? 0).toFixed(2)}
              </div>
            </div>
            <input
              type="number"
              min={0}
              max={100}
              value={item.weight}
              onChange={(e) => {
                const next = [...weights];
                next[idx] = { ...item, weight: Math.max(0, parseFloat(e.target.value) || 0) };
                setWeights(next);
              }}
              className="w-16 border border-[var(--hairline)] bg-transparent px-1.5 py-0.5 text-right text-xs focus:outline-none"
            />
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={handleExport}
        className="border px-3 py-1 text-[9px] uppercase tracking-[0.12em]"
        style={{ borderColor: accent, color: accent }}
      >
        EXPORT ATTRIBUTION RECEIPT JSON ↓
      </button>
    </div>
  );
};
