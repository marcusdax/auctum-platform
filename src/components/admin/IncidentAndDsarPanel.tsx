/**
 * Admin — 72-Hour GDPR / Cyber Incident Response Ledger & DSAR Fulfillment Queue.
 */
import { useEffect, useState } from "react";
import type { FC } from "react";
import { supabase } from "@/lib/supabase";
import { breachHoursRemaining, dsarDaysRemaining } from "@/lib/operationalCompliance";

interface IncidentRow {
  id: string;
  title: string;
  severity: "low" | "medium" | "high" | "critical";
  personal_data_affected: boolean;
  detected_at: string;
  counsel_notified: boolean;
  carrier_notified: boolean;
  regulator_notified: boolean;
  status: "open" | "contained" | "resolved";
  notes: string | null;
}

interface AdminDsarRow {
  id: string;
  user_id: string;
  request_type: "export" | "erasure";
  status: "open" | "in_progress" | "completed" | "declined";
  reason: string | null;
  created_at: string;
}

export const IncidentAndDsarPanel: FC = () => {
  const [incidents, setIncidents] = useState<IncidentRow[]>([]);
  const [dsars, setDsars] = useState<AdminDsarRow[]>([]);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [severity, setSeverity] = useState<IncidentRow["severity"]>("medium");
  const [pii, setPii] = useState(false);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const [{ data: inc }, { data: ds }] = await Promise.all([
      supabase.from("compliance_incidents").select("*").order("detected_at", { ascending: false }).limit(20),
      supabase.from("dsar_requests").select("*").order("created_at", { ascending: false }).limit(20),
    ]);
    if (inc) setIncidents(inc as IncidentRow[]);
    if (ds) setDsars(ds as AdminDsarRow[]);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreateIncident = async () => {
    if (!title.trim()) return;
    setBusy(true);
    await supabase.from("compliance_incidents").insert({
      title: title.trim(),
      severity,
      personal_data_affected: pii,
      notes: notes.trim() || null,
    });
    setTitle("");
    setNotes("");
    setPii(false);
    setAdding(false);
    await load();
    setBusy(false);
  };

  const toggleFlag = async (row: IncidentRow, field: "counsel_notified" | "carrier_notified" | "regulator_notified") => {
    await supabase
      .from("compliance_incidents")
      .update({ [field]: !row[field], updated_at: new Date().toISOString() })
      .eq("id", row.id);
    await load();
  };

  const advanceIncident = async (row: IncidentRow) => {
    const next = row.status === "open" ? "contained" : row.status === "contained" ? "resolved" : "open";
    await supabase
      .from("compliance_incidents")
      .update({ status: next, updated_at: new Date().toISOString() })
      .eq("id", row.id);
    await load();
  };

  const completeDsar = async (row: AdminDsarRow) => {
    await supabase
      .from("dsar_requests")
      .update({ status: "completed", completed_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", row.id);
    await load();
  };

  return (
    <section className="mt-6 space-y-5 border border-[var(--hairline)] p-5 font-mono text-xs text-ink">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
        <div>
          <p className="kicker">72-HOUR INCIDENT LEDGER &amp; GDPR/CCPA DSAR QUEUE</p>
          <p className="mt-1 text-[10px] text-slate">
            Track security incidents against the 72-hour GDPR window and fulfill member data export/erasure tickets.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="border border-[var(--oxblood)] px-3 py-1 text-[10px] uppercase tracking-[0.12em] text-[var(--oxblood)]"
        >
          + LOG INCIDENT
        </button>
      </div>

      {adding && (
        <div className="space-y-2 border border-[var(--hairline)] p-3">
          <input
            type="text"
            placeholder="Incident title (e.g. Unauthorized token activity)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs"
          />
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value as IncidentRow["severity"])}
              className="border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs"
            >
              <option value="low">LOW</option>
              <option value="medium">MEDIUM</option>
              <option value="high">HIGH</option>
              <option value="critical">CRITICAL</option>
            </select>
            <label className="flex items-center gap-1.5 text-[10px]">
              <input type="checkbox" checked={pii} onChange={(e) => setPii(e.target.checked)} />
              Personal data affected (starts 72h GDPR clock)
            </label>
          </div>
          <input
            type="text"
            placeholder="Containment notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs"
          />
          <button
            type="button"
            disabled={busy || !title.trim()}
            onClick={() => void handleCreateIncident()}
            className="border border-[var(--ink)] px-3 py-1 text-[10px] uppercase tracking-[0.12em] disabled:opacity-40"
          >
            {busy ? "SAVING…" : "RECORD INCIDENT →"}
          </button>
        </div>
      )}

      {/* Incidents */}
      <div className="space-y-2">
        <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate">
          INCIDENTS ({incidents.length})
        </div>
        {incidents.length === 0 ? (
          <div className="border border-[var(--hairline)] p-3 text-[10px] text-slate">
            NO INCIDENTS RECORDED.
          </div>
        ) : (
          incidents.map((inc) => {
            const hrs = breachHoursRemaining(inc.detected_at);
            return (
              <div key={inc.id} className="space-y-2 border border-[var(--hairline)] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-medium">{inc.title}</span>
                    <span className="ml-2 text-[9px] uppercase text-slate">
                      [{inc.severity}] · {inc.status}
                    </span>
                  </div>
                  {inc.personal_data_affected && inc.status !== "resolved" && (
                    <span
                      className="border px-1.5 py-0.5 text-[9px] uppercase"
                      style={{
                        borderColor: hrs <= 12 ? "var(--oxblood)" : "var(--status-review)",
                        color: hrs <= 12 ? "var(--oxblood)" : "var(--status-review)",
                      }}
                    >
                      {hrs >= 0 ? `GDPR 72H WINDOW: ${hrs}H LEFT` : `OVERDUE BY ${Math.abs(hrs)}H`}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 text-[9px]">
                  {(
                    [
                      ["counsel_notified", "COUNSEL"],
                      ["carrier_notified", "CYBER CARRIER"],
                      ["regulator_notified", "REGULATOR"],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => void toggleFlag(inc, k)}
                      className="border px-2 py-0.5 uppercase"
                      style={{
                        borderColor: inc[k] ? "var(--status-verified)" : "var(--hairline)",
                        color: inc[k] ? "var(--status-verified)" : "var(--slate)",
                      }}
                    >
                      {inc[k] ? `✓ ${lbl}` : lbl}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => void advanceIncident(inc)}
                    className="border border-[var(--hairline)] px-2 py-0.5 uppercase text-ink"
                  >
                    CYCLE STATUS →
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* DSAR Queue */}
      <div className="space-y-2">
        <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate">
          MEMBER DSAR REQUESTS ({dsars.length})
        </div>
        {dsars.length === 0 ? (
          <div className="border border-[var(--hairline)] p-3 text-[10px] text-slate">
            NO MEMBER PRIVACY REQUESTS IN QUEUE.
          </div>
        ) : (
          dsars.map((d) => (
            <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 border border-[var(--hairline)] p-2.5">
              <div>
                <div className="font-medium uppercase">
                  {d.request_type} · {d.user_id.slice(0, 8)}…
                </div>
                <div className="text-[9px] text-slate">
                  {d.reason ?? "—"} · {d.status === "open" ? `${dsarDaysRemaining(d.created_at)}d SLA left` : d.status}
                </div>
              </div>
              {d.status !== "completed" ? (
                <button
                  type="button"
                  onClick={() => void completeDsar(d)}
                  className="border border-[var(--status-verified)] px-2.5 py-0.5 text-[9px] uppercase text-[var(--status-verified)]"
                >
                  MARK COMPLETED ✓
                </button>
              ) : (
                <span className="text-[9px] uppercase text-[var(--status-verified)]">COMPLETED ✓</span>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
};
