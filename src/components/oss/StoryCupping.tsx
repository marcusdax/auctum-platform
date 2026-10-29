/**
 * Cupping context for the story ledger.
 * Surfaces recent scored cups as story material.
 */
import { useEffect, useState } from "react";
import { Cap } from "@/components/oss/kit";

export function StoryCupping() {
  const [logs, setLogs] = useState<any[]>([]);

  useEffect(() => {
    const raw = localStorage.getItem("cupping-log");
    setLogs(raw ? JSON.parse(raw).slice(0, 3) : []);
  }, []);

  if (!logs.length) return null;

  return (
    <div className="mt-3 border border-[var(--hairline)] p-3">
      <Cap>CUPPING STORIES</Cap>
      <ul className="mt-2 space-y-2 text-sm">
        {logs.map((l, i) => (
          <li key={i} className="border-b border-[var(--hairline)] pb-2 last:border-0">
            <span className="font-semibold">{l.sample}</span> scored {l.total?.toFixed?.(2) ?? l.total}
            {l.notes && <span className="text-slate"> — {l.notes}</span>}
          </li>
        ))}
      </ul>
      <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
        Ready for story ledger · hash-chained later
      </p>
    </div>
  );
}
