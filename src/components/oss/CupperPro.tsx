/**
 * Cupper Pro — multi-cupper sessions, calibration notes, and export.
 * Gated behind cupper:samples (or a dedicated cupper-pro feature).
 * Pattern only — local session storage + simple CSV/JSON export.
 */
import { useState } from "react";
import { Cap, Btn, In, Lbl } from "@/components/oss/kit";

export function CupperProSessions() {
  const [session, setSession] = useState("");
  const [participants, setParticipants] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const create = () => {
    const entry = { session, participants: participants.split(",").map(s => s.trim()).filter(Boolean), at: new Date().toISOString() };
    const key = "cupper-sessions";
    const prev = JSON.parse(localStorage.getItem(key) || "[]");
    localStorage.setItem(key, JSON.stringify([entry, ...prev]));
    setMsg(`Session created · ${session}`);
    setSession("");
    setParticipants("");
  };

  const exportAll = () => {
    const logs = JSON.parse(localStorage.getItem("cupping-log") || "[]");
    const sessions = JSON.parse(localStorage.getItem("cupper-sessions") || "[]");
    const blob = new Blob([JSON.stringify({ logs, sessions }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "cupping-export.json";
    a.click();
    URL.revokeObjectURL(url);
    setMsg("Exported cupping-export.json");
  };

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-[var(--c-shop)]">
          <path d="M18 8h1a4 4 0 0 1 0 8h-1" />
          <path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" />
          <line x1="6" y1="1" x2="6" y2="4" />
          <line x1="10" y1="1" x2="10" y2="4" />
          <line x1="14" y1="1" x2="14" y2="4" />
        </svg>
        <Cap>CUPPER PRO — SESSIONS & EXPORT</Cap>
      </div>
      <p className="mt-1 text-sm text-slate">Shared tables, calibration notes, and full export. Requires Cupper Pro.</p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Lbl label="SESSION NAME">
          <In value={session} onChange={(e) => setSession(e.target.value)} placeholder="Table 3 · Ethiopia flight" />
        </Lbl>
        <Lbl label="PARTICIPANTS (comma-separated)">
          <In value={participants} onChange={(e) => setParticipants(e.target.value)} placeholder="Alex, Maria, Jordan" />
        </Lbl>
      </div>

      <div className="mt-4 flex gap-2">
        <Btn accent="var(--c-shop)" onClick={create} disabled={!session.trim()}>CREATE SESSION</Btn>
        <Btn accent="var(--c-shop)" onClick={exportAll}>EXPORT ALL</Btn>
        {msg && <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{msg}</span>}
      </div>

      <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        MULTI-CUPPER SESSIONS · CALIBRATION · JSON EXPORT · CUPPER PRO
      </p>
    </div>
  );
}
