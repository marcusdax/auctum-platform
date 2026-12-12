/**
 * EU AI Act Art. 12 — inline audit receipt status badge.
 */
import { useState } from "react";
import type { FC } from "react";

interface AIAuditBadgeProps {
  status: "pending" | "logged" | "verified" | "failed";
  receiptId?: string | null;
  className?: string;
}

const STATUS_CFG = {
  pending: { label: "AI LOG PENDING", color: "var(--status-review)" },
  logged: { label: "AI LOG WRITTEN", color: "var(--status-verified)" },
  verified: { label: "AI LOG VERIFIED ✓", color: "var(--status-verified)" },
  failed: { label: "AI LOG FAILED", color: "var(--oxblood)" },
} as const;

export const AIAuditBadge: FC<AIAuditBadgeProps> = ({ status, receiptId, className = "" }) => {
  const [copied, setCopied] = useState(false);
  const cfg = STATUS_CFG[status];

  const handleCopy = () => {
    if (!receiptId || typeof navigator === "undefined" || !navigator.clipboard) return;
    navigator.clipboard.writeText(receiptId).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }).catch(() => null);
  };

  return (
    <span
      role="status"
      onClick={receiptId ? handleCopy : undefined}
      className={`inline-flex items-center gap-1.5 border px-1.5 py-0.5 font-mono text-[8px] font-medium uppercase tracking-[0.14em] ${receiptId ? "cursor-pointer" : ""} ${className}`}
      style={{ borderColor: cfg.color, color: cfg.color }}
      title={
        receiptId
          ? `EU AI Act Art. 12 — Receipt ${receiptId} (click to copy)`
          : "EU AI Act Art. 12 — decision log"
      }
    >
      {copied ? "RECEIPT COPIED ✓" : cfg.label}
      {!copied && receiptId && (
        <span className="opacity-60">
          {receiptId.length > 10 ? `${receiptId.slice(0, 8)}…` : receiptId}
        </span>
      )}
    </span>
  );
};
