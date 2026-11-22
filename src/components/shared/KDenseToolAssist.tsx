/**
 * Reusable AI assist panel (K-Dense / Gemini / Claude cascade) for OSS extension sub-tabs.
 * Includes 1-click quick prompts, copy button, admin-only Settings link when unconfigured,
 * EU AI Act Art. 12 logging, and AIHumanOverride.
 */
import { useState } from "react";
import type { FC } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { useKDenseStream } from "@/hooks/useKDenseStream";
import { AIAuditBadge } from "@/components/shared/AIAuditBadge";
import { AIHumanOverride } from "@/components/shared/AIHumanOverride";
import { fnv32Hex } from "@/lib/eudr";

interface KDenseToolAssistProps {
  title: string;
  toolSlug: string;
  personaTier: "farmer" | "roaster" | "shop";
  defaultPrompt: string;
  quickPrompts?: string[];
  accent: string;
}

export const KDenseToolAssist: FC<KDenseToolAssistProps> = ({
  title,
  toolSlug,
  personaTier,
  defaultPrompt,
  quickPrompts,
  accent,
}) => {
  const { isAdmin } = useAuth();
  const [prompt, setPrompt] = useState(defaultPrompt);
  const [copied, setCopied] = useState(false);
  const kdense = useKDenseStream({
    skill: "coffee-omni-expert",
    toolSlug,
    personaTier,
  });

  const presets = quickPrompts ?? [
    defaultPrompt,
    "Summarize the top 3 practical actions I should take this week in plain bullet points.",
  ];

  const handleRun = (overridePrompt?: string) => {
    const q = (overridePrompt ?? prompt).trim();
    if (!q) return;
    if (overridePrompt) setPrompt(overridePrompt);
    void kdense.send(q, { tool_slug: toolSlug, persona_tier: personaTier });
  };

  const handleCopy = () => {
    if (!kdense.text) return;
    navigator.clipboard.writeText(kdense.text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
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

      {/* 1-click quick prompt chips */}
      <div className="flex flex-wrap gap-1.5">
        {presets.map((chip, idx) => (
          <button
            key={idx}
            type="button"
            disabled={kdense.streaming}
            onClick={() => handleRun(chip)}
            className="border border-[var(--hairline)] px-2 py-1 text-left text-[9px] text-slate hover:border-ink hover:text-ink disabled:opacity-40"
          >
            {chip.length > 64 ? `${chip.slice(0, 62)}…` : chip}
          </button>
        ))}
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
          onClick={() => handleRun()}
          disabled={kdense.streaming || !prompt.trim()}
          className="border px-3 py-1 text-[9px] uppercase tracking-[0.12em] disabled:opacity-40"
          style={{ borderColor: accent, color: accent }}
        >
          {kdense.streaming ? "STREAMING…" : "RUN AI ASSIST →"}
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
        <div className="flex flex-wrap items-center justify-between gap-2 border border-[var(--hairline)] p-3 text-[9px] text-slate">
          <span>AI assist is not switched on yet ({kdense.error}).</span>
          {isAdmin && (
            <Link to="/app/settings" className="uppercase tracking-[0.12em] text-ink underline">
              CONFIGURE KEYS IN SETTINGS →
            </Link>
          )}
        </div>
      )}

      {kdense.text && (
        <div className="space-y-3 border border-[var(--hairline)] p-3">
          <div className="whitespace-pre-wrap text-[11px] leading-relaxed">{kdense.text}</div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleCopy}
              className="border border-[var(--hairline)] px-2.5 py-1 text-[9px] uppercase tracking-[0.12em] text-slate"
            >
              {copied ? "COPIED ✓" : "COPY OUTPUT"}
            </button>
            {!kdense.streaming && (
              <AIHumanOverride
                toolSlug={toolSlug}
                personaTier={personaTier}
                model="ai-connector"
                promptHash={fnv32Hex(prompt)}
                responseHash={fnv32Hex(kdense.text)}
                provenanceToken={kdense.provenanceToken}
                decisionContext={{ tool_slug: toolSlug }}
                accent={accent}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
