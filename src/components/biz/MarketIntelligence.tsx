/**
 * Phase 2 / 3 — Roaster: Market Intelligence.
 * Origin price analysis, weather impacts, harvest forecasts via K-Dense AG-UI SSE
 * + EU AI Act Art. 12 audit receipt & human override.
 */
import { useState } from "react";
import type { FC } from "react";
import { useKDenseStream } from "@/hooks/useKDenseStream";
import { AIAuditBadge } from "@/components/shared/AIAuditBadge";
import { AIHumanOverride } from "@/components/shared/AIHumanOverride";
import { fnv32Hex } from "@/lib/eudr";

const ORIGINS = ["Vietnam (Central Highlands)", "Ethiopia (Yirgacheffe / Guji)", "Colombia (Huila / Cauca)", "Brazil (Minas Gerais)", "Kenya (Nyeri)", "Honduras (Copán)"] as const;

export const MarketIntelligenceTool: FC = () => {
  const [origin, setOrigin] = useState<string>(ORIGINS[0]);
  const [focus, setFocus] = useState("Harvest outlook, differential pressure, and EUDR readiness bottlenecks");
  const kdense = useKDenseStream({
    skill: "coffee-omni-expert",
    toolSlug: "market-intelligence",
    personaTier: "roaster",
  });

  const handleRun = () => {
    void kdense.send(
      `Synthesize a concise weekly origin market intelligence brief for ${origin}. Focus: ${focus}. Include differential context, weather/harvest risk factors, and practical buying-window guidance. Never fabricate specific spot prices if live quotes are unavailable.`,
      { origin, focus },
    );
  };

  return (
    <div className="space-y-5 p-4 font-mono text-xs text-ink">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
        <span className="font-medium uppercase tracking-[0.14em] text-[var(--c-roaster)]">
          MARKET INTELLIGENCE
        </span>
        {kdense.streaming ? (
          <AIAuditBadge status="pending" />
        ) : kdense.auditReceiptId ? (
          <AIAuditBadge status="logged" receiptId={kdense.auditReceiptId} />
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label className="text-[9px] uppercase tracking-[0.14em] text-slate">ORIGIN REGION</label>
          <select
            value={origin}
            onChange={(e) => setOrigin(e.target.value)}
            className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1.5 text-xs focus:outline-none"
          >
            {ORIGINS.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-[9px] uppercase tracking-[0.14em] text-slate">BRIEF FOCUS</label>
          <input
            type="text"
            value={focus}
            onChange={(e) => setFocus(e.target.value)}
            className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1.5 text-xs focus:outline-none"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {[
          "Harvest outlook, differential pressure, and EUDR readiness bottlenecks",
          "Weather & drought risks affecting next-quarter parchment supply",
          "Forward-contract timing and farmgate floor protection strategy",
        ].map((preset) => (
          <button
            key={preset}
            type="button"
            disabled={kdense.streaming}
            onClick={() => {
              setFocus(preset);
              void kdense.send(
                `Synthesize a concise weekly origin market intelligence brief for ${origin}. Focus: ${preset}. Include differential context, weather/harvest risk factors, and practical buying-window guidance. Never fabricate specific spot prices if live quotes are unavailable.`,
                { origin, focus: preset },
              );
            }}
            className="border border-[var(--hairline)] px-2 py-1 text-left text-[9px] text-slate hover:border-ink hover:text-ink disabled:opacity-40"
          >
            {preset}
          </button>
        ))}
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={handleRun}
          disabled={kdense.streaming}
          className="border px-3 py-1 text-[9px] uppercase tracking-[0.12em] disabled:opacity-40"
          style={{ borderColor: "var(--c-roaster)", color: "var(--c-roaster)" }}
        >
          {kdense.streaming ? "SYNTHESIZING…" : "GENERATE WEEKLY BRIEF →"}
        </button>
        {kdense.streaming && (
          <button
            type="button"
            onClick={kdense.cancel}
            className="text-[9px] uppercase tracking-[0.12em] text-slate underline"
          >
            STOP
          </button>
        )}
      </div>

      {kdense.error && (
        <div className="border border-[var(--hairline)] p-3 text-[9px] text-slate">
          AI market intelligence endpoint is not switched on yet ({kdense.error}). Add GEMINI_API_KEY or KDENSE_AGUI_ENDPOINT in Settings → Platform Keys.
        </div>
      )}

      {kdense.text && (
        <div className="space-y-3 border border-[var(--hairline)] p-3">
          <div className="whitespace-pre-wrap text-[11px] leading-relaxed">{kdense.text}</div>
          {!kdense.streaming && (
            <AIHumanOverride
              toolSlug="market-intelligence"
              personaTier="roaster"
              model="k-dense-byok"
              promptHash={fnv32Hex(`${origin}:${focus}`)}
              responseHash={fnv32Hex(kdense.text)}
              provenanceToken={kdense.provenanceToken}
              decisionContext={{ origin, focus }}
            />
          )}
        </div>
      )}
    </div>
  );
};
