/**
 * Phase 4 — MASTERNEX NADE-2.0 Anomaly Detection Panel.
 * Calls MASTERNEX MCP `nade_eval` via kdense-proxy, with deterministic local z-score fallback
 * when MASTERNEX_MCP_ENDPOINT is not switched on yet. Logged under EU AI Act Art. 12.
 */
import { useState } from "react";
import type { FC } from "react";
import { useMasternexMCP } from "@/hooks/useMasternexMCP";
import { useAIAuditLog } from "@/hooks/useAIAuditLog";
import { AIAuditBadge } from "@/components/shared/AIAuditBadge";
import { AIHumanOverride } from "@/components/shared/AIHumanOverride";
import { computeLocalAnomaly, fnv32Hex } from "@/lib/eudr";

interface NadeAnomalyPanelProps {
  title: string;
  toolSlug: string;
  personaTier: "farmer" | "roaster" | "shop";
  metricLabel: string;
  baselinePlaceholder: string;
  currentPlaceholder: string;
  accent: string;
}

export const NadeAnomalyPanel: FC<NadeAnomalyPanelProps> = ({
  title,
  toolSlug,
  personaTier,
  metricLabel,
  baselinePlaceholder,
  currentPlaceholder,
  accent,
}) => {
  const [baselineRaw, setBaselineRaw] = useState(baselinePlaceholder);
  const [currentRaw, setCurrentRaw] = useState(currentPlaceholder);
  const [threshold, setThreshold] = useState(0.65);
  const [result, setResult] = useState<{
    score: number;
    anomalous: boolean;
    source: "MASTERNEX MCP" | "LOCAL Z-SCORE FALLBACK";
    detail: string;
  } | null>(null);
  const [receiptId, setReceiptId] = useState<string | null>(null);

  const { nadeEval, nadeState } = useMasternexMCP();
  const { log } = useAIAuditLog();

  const handleEval = async () => {
    const baseline = baselineRaw
      .split(/[\s,]+/)
      .map((s) => parseFloat(s))
      .filter((n) => Number.isFinite(n));
    const current = parseFloat(currentRaw);
    if (!Number.isFinite(current)) return;

    const mean = baseline.length > 0 ? baseline.reduce((a, b) => a + b, 0) / baseline.length : current;
    const mcpRes = await nadeEval({ current, baseline_mean: mean, sample_count: baseline.length }, threshold);

    let next: { score: number; anomalous: boolean; source: "MASTERNEX MCP" | "LOCAL Z-SCORE FALLBACK"; detail: string };
    if (mcpRes && typeof mcpRes.anomaly_score === "number") {
      next = {
        score: mcpRes.anomaly_score,
        anomalous: mcpRes.is_anomalous,
        source: "MASTERNEX MCP",
        detail: `Threshold ${mcpRes.threshold ?? threshold}`,
      };
    } else {
      const local = computeLocalAnomaly(baseline, current, threshold);
      next = {
        score: local.anomalyScore,
        anomalous: local.isAnomalous,
        source: "LOCAL Z-SCORE FALLBACK",
        detail: `z-score ${local.zScore} · threshold ${threshold}`,
      };
    }

    setResult(next);
    const rec = await log({
      tool_slug: toolSlug,
      persona_tier: personaTier,
      model: next.source === "MASTERNEX MCP" ? "masternex-nade-2.0" : "local-zscore-fallback",
      prompt_hash: fnv32Hex(`${baselineRaw}|${currentRaw}`),
      response_hash: fnv32Hex(JSON.stringify(next)),
      provenance_token: null,
      decision_context: { metric: metricLabel, score: next.score, anomalous: next.anomalous },
    });
    setReceiptId(rec?.id ?? null);
  };

  return (
    <div className="space-y-4 p-4 font-mono text-xs text-ink">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
        <span className="font-medium uppercase tracking-[0.14em]" style={{ color: accent }}>
          {title}
        </span>
        {receiptId && <AIAuditBadge status="logged" receiptId={receiptId} />}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-0.5 sm:col-span-2">
          <div className="text-[9px] uppercase tracking-[0.14em] text-slate">
            BASELINE {metricLabel} (COMMA-SEPARATED)
          </div>
          <input
            type="text"
            value={baselineRaw}
            onChange={(e) => setBaselineRaw(e.target.value)}
            className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs focus:outline-none"
          />
        </div>
        <div className="space-y-0.5">
          <div className="text-[9px] uppercase tracking-[0.14em] text-slate">LATEST READING</div>
          <input
            type="number"
            step="0.1"
            value={currentRaw}
            onChange={(e) => setCurrentRaw(e.target.value)}
            className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs focus:outline-none"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleEval}
          disabled={nadeState.loading}
          className="border px-3 py-1 text-[9px] uppercase tracking-[0.12em] disabled:opacity-40"
          style={{ borderColor: accent, color: accent }}
        >
          {nadeState.loading ? "EVALUATING…" : "RUN NADE ANOMALY CHECK →"}
        </button>
        <label className="flex items-center gap-2 text-[9px] text-slate">
          THRESHOLD
          <input
            type="number"
            min={0.1}
            max={0.99}
            step={0.05}
            value={threshold}
            onChange={(e) => setThreshold(Math.min(0.99, Math.max(0.1, parseFloat(e.target.value) || 0.65)))}
            className="w-16 border border-[var(--hairline)] bg-transparent px-1.5 py-0.5 text-xs text-ink"
          />
        </label>
      </div>

      {result && (
        <div
          className="space-y-2 border p-3"
          style={{
            borderColor: result.anomalous ? "var(--oxblood)" : "var(--status-verified)",
          }}
        >
          <div
            className="font-medium uppercase tracking-[0.14em]"
            style={{ color: result.anomalous ? "var(--oxblood)" : "var(--status-verified)" }}
          >
            {result.anomalous ? "⚠ EXCURSION / ANOMALY DETECTED" : "WITHIN NORMAL RANGE ✓"} · SCORE{" "}
            {result.score.toFixed(3)}
          </div>
          <div className="text-[9px] text-slate">
            Engine: {result.source} · {result.detail}
          </div>
          <AIHumanOverride
            toolSlug={toolSlug}
            personaTier={personaTier}
            model={result.source === "MASTERNEX MCP" ? "masternex-nade-2.0" : "local-zscore-fallback"}
            promptHash={fnv32Hex(`${baselineRaw}|${currentRaw}`)}
            responseHash={fnv32Hex(JSON.stringify(result))}
            decisionContext={{ metric: metricLabel, score: result.score }}
            accent={accent}
          />
        </div>
      )}
    </div>
  );
};
