/**
 * EU AI Act Art. 12 — "Review & Override" button.
 * Requires human to state reason before overriding an AI recommendation.
 */
import { useState } from "react";
import type { FC } from "react";
import { useAIAuditLog } from "@/hooks/useAIAuditLog";
import type { AIAuditEntry } from "@/hooks/useAIAuditLog";
import { AIAuditBadge } from "./AIAuditBadge";

interface AIHumanOverrideProps {
  toolSlug: string;
  personaTier: "farmer" | "roaster" | "shop";
  model: string;
  promptHash: string;
  responseHash: string;
  provenanceToken?: string | null;
  decisionContext: Record<string, unknown>;
  onOverride?: (reason: string) => void;
  accent?: string;
}

export const AIHumanOverride: FC<AIHumanOverrideProps> = ({
  toolSlug,
  personaTier,
  model,
  promptHash,
  responseHash,
  provenanceToken,
  decisionContext,
  onOverride,
  accent = "var(--c-roaster)",
}) => {
  const { log } = useAIAuditLog();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [status, setStatus] = useState<"idle" | "logging" | "done" | "error">("idle");
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);

  const handleOverride = async () => {
    if (!reason.trim()) return;
    setStatus("logging");
    const entry: AIAuditEntry = {
      tool_slug: toolSlug,
      persona_tier: personaTier,
      model,
      prompt_hash: promptHash,
      response_hash: responseHash,
      provenance_token: provenanceToken ?? null,
      decision_context: decisionContext,
      human_override: true,
      override_reason: reason.trim(),
    };
    const receipt = await log(entry);
    if (receipt) {
      setReceiptId(receipt.id);
      setVerified(receipt.verified);
      setStatus("done");
      onOverride?.(reason.trim());
      setOpen(false);
    } else {
      setStatus("error");
    }
  };

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="border px-2.5 py-1 font-mono text-[9px] font-medium uppercase tracking-[0.12em]"
          style={{ borderColor: accent, color: accent }}
        >
          REVIEW & OVERRIDE →
        </button>
        {status === "done" && (
          <AIAuditBadge status={verified ? "verified" : "logged"} receiptId={receiptId} />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2 border border-[var(--hairline)] p-3">
      <p className="font-mono text-[9px] font-medium uppercase tracking-[0.14em]" style={{ color: accent }}>
        OVERRIDE REASON — REQUIRED BEFORE THIS CHANGE IS LOGGED (EU AI ACT ART. 12)
      </p>
      <textarea
        className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1.5 font-mono text-xs text-ink placeholder:text-slate focus:outline-none"
        rows={3}
        placeholder="State the reason for overriding this AI recommendation…"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={handleOverride}
          disabled={!reason.trim() || status === "logging"}
          className="border px-3 py-1 font-mono text-[9px] font-medium uppercase tracking-[0.12em] disabled:opacity-40"
          style={{ borderColor: accent, color: accent }}
        >
          {status === "logging" ? "LOGGING…" : "LOG OVERRIDE →"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate underline"
        >
          CANCEL
        </button>
        {status === "error" && (
          <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--oxblood)]">
            LOG FAILED — RETRY
          </span>
        )}
      </div>
    </div>
  );
};
