/**
 * Cupping score note for lot-verify / intake.
 * Shows recent cupping scores that can be attached to a lot.
 */
import { useEffect, useState } from "react";
import { Cap } from "@/components/oss/kit";

export function LotCuppingNote() {
  const [logs, setLogs] = useState<any[]>([]);

  useEffect(() => {
    const raw = localStorage.getItem("cupping-log");
    setLogs(raw ? JSON.parse(raw).slice(0, 5) : []);
  }, []);

  if (!logs.length) return null;

  return (
    <div className="mt-3 border border-[var(--hairline)] bg-[var(--parchment)] p-3">
      <Cap>RECENT CUPPING SCORES</Cap>
      <ul className="mt-2 space-y-1 font-mono text-[11px]">
        {logs.map((l, i) => (
          <li key={i}>{l.sample} · {l.total?.toFixed?.(2) ?? l.total} · {l.notes || "—"}</li>
        ))}
      </ul>
      <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
        Attach to intake or lot badge · from Cupping Log
      </p>
    </div>
  );
}
