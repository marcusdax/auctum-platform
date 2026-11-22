/**
 * Reusable K-Dense Coffee Omni-Expert assist panel for OSS extension sub-tabs.
 * Automatically logs every response under EU AI Act Art. 12 and includes AIHumanOverride.
 */
import { useState } from "react";
import type { FC } from "react";
import { useKDenseStream } from "@/hooks/useKDenseStream";
import { AIAuditBadge } from "@/components/shared/AIAuditBadge";
import { AIHumanOverride } from "@/components/shared/AIHumanOverride";
import { fnv32Hex } from "@/lib/eudr";

interface KDenseToolAssistProps {
  title: string;
  toolSlug: string;
  personaTier: "farmer" | "roaster" | "shop";
  defaultPrompt: string;
  accent: string;
}

export const KDenseToolAssist: FC<KDenseToolAssistProps> = ({
  title,
  toolSlug,
  personaTier,
  defaultPrompt,
  accent,
}) => {
  const [prompt, setPrompt] = useState(defaultPrompt);
  const kdense = useKDenseStream({
    skill: "coffee-omni-expert",
    toolSlug,
    personaTier,
  });

  const handleRun = () => {
    if (!prompt.trim()) return;
    void kdense.send(prompt.trim(), { tool_slug: toolSlug, persona_tier: personaTier });
  };

  return (
    <div className="space-y-4 p-4 font-mono text-xs text-ink">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
        <span className="font-medium uppercase tracking-[0.14em]" style={{ color: accent }}>
          {title}
        </span>
        {kdense.streaming ? (
          <AIAuditBadge status="pending" />
        ) : kdense.auditReceiptId ? (
          <AIAuditBadge status="logged" receiptId={kdense.auditReceiptId} />
        ) : null}
      </div>

      <textarea
        rows={3}
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1.5 text-xs focus:outline-none"
      />

      <div className="flex gap-2">
        <button
          type="button"
          onClick={handleRun}
          disabled={kdense.streaming || !prompt.trim()}
          className="border px-3 py-1 text-[9px] uppercase tracking-[0.12em] disabled:opacity-40"
          style={{ borderColor: accent, color: accent }}
        >
          {kdense.streaming ? "STREAMING…" : "RUN K-DENSE ASSIST →"}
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
          K-Dense endpoint is not switched on yet ({kdense.error}). Configure KDENSE_AGUI_ENDPOINT on kdense-proxy to stream live responses.
        </div>
      )}

      {kdense.text && (
        <div className="space-y-3 border border-[var(--hairline)] p-3">
          <div className="whitespace-pre-wrap text-[11px] leading-relaxed">{kdense.text}</div>
          {!kdense.streaming && (
            <AIHumanOverride
              toolSlug={toolSlug}
              personaTier={personaTier}
              model="k-dense-byok"
              promptHash={fnv32Hex(prompt)}
              responseHash={fnv32Hex(kdense.text)}
              provenanceToken={kdense.provenanceToken}
              decisionContext={{ tool_slug: toolSlug }}
              accent={accent}
            />
          )}
        </div>
      )}
    </div>
  );
};
