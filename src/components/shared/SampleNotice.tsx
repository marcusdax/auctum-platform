import { useEffect, useState, type ReactNode } from "react";
import { deskServerConnected, type DeskProblem } from "@/lib/deskServer";

const BOX = "border-l-4 border-[var(--oxblood)] bg-burlap-card px-4 py-3 text-sm text-ink";

/** Stays on screen wherever invented records are shown. */
export function SampleNotice({ children }: { children: ReactNode }) {
  return (
    <p role="note" className={BOX}>
      <strong>Sample data.</strong> {children}
    </p>
  );
}

/** Shown only when this site doesn't run the desk server. */
export function NotConnectedNotice({ children }: { children: ReactNode }) {
  const [connected, setConnected] = useState(true);
  useEffect(() => {
    let on = true;
    void deskServerConnected().then((c) => on && setConnected(c));
    return () => {
      on = false;
    };
  }, []);
  if (connected) return null;
  return (
    <p role="note" className={BOX}>
      <strong>Not connected yet.</strong> {children}
    </p>
  );
}

export function DeskProblemNotice({ problem, onClose }: { problem: DeskProblem | null; onClose: () => void }) {
  if (!problem) return null;
  return (
    <div role="alert" className="flex flex-wrap items-start justify-between gap-3 border border-[var(--status-flagged)] bg-burlap-card px-4 py-3 text-sm text-ink">
      <p>
        {problem.detail} {problem.remedy} <span className="font-mono text-[10px] text-slate">[{problem.code}]</span>
      </p>
      <button type="button" onClick={onClose} className="min-h-[32px] border border-[var(--hairline)] px-3 font-mono text-[10px] uppercase">
        Close
      </button>
    </div>
  );
}
