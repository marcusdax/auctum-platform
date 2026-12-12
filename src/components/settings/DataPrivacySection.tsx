/**
 * Settings → Security & Privacy: GDPR Art. 15/17 & CCPA/CPRA Self-Service DSAR panel.
 * Lets any signed-in member export all their account data as JSON or submit a tracked erasure request.
 */
import { useEffect, useState } from "react";
import type { FC } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { dsarDaysRemaining } from "@/lib/operationalCompliance";

interface DsarRow {
  id: string;
  request_type: "export" | "erasure";
  status: string;
  reason: string | null;
  created_at: string;
}

export const DataPrivacySection: FC<{ accent: string }> = ({ accent }) => {
  const { user } = useAuth();
  const [requests, setRequests] = useState<DsarRow[]>([]);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [reason, setReason] = useState("");
  const [showErase, setShowErase] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    if (!user) return;
    const { data } = await supabase
      .from("dsar_requests")
      .select("id,request_type,status,reason,created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(10);
    if (data) setRequests(data as DsarRow[]);
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleExport = async () => {
    setExporting(true);
    setErr(null);
    setMsg(null);
    const { data, error } = await supabase.rpc("export_my_account_data");
    if (error || !data) {
      setErr(error?.message ?? "Could not export data right now.");
      setExporting(false);
      return;
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `auctum-my-data-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg("YOUR ACCOUNT DATA ARCHIVE HAS BEEN DOWNLOADED.");
    setExporting(false);
    void load();
  };

  const handleErasure = async () => {
    if (!user || !reason.trim()) return;
    setDeleting(true);
    setErr(null);
    setMsg(null);
    const { error } = await supabase.from("dsar_requests").insert({
      user_id: user.id,
      request_type: "erasure",
      status: "open",
      reason: reason.trim(),
    });
    if (error) {
      setErr(error.message);
    } else {
      setReason("");
      setShowErase(false);
      setMsg("ERASURE REQUEST RECORDED — FULFILLED WITHIN 30 DAYS UNDER GDPR / CCPA.");
      void load();
    }
    setDeleting(false);
  };

  return (
    <section className="mt-8 space-y-4 border border-[var(--hairline)] p-5 font-mono text-xs text-ink">
      <div>
        <p className="kicker" style={{ color: accent }}>
          DATA PRIVACY — GDPR &amp; CCPA RIGHTS
        </p>
        <p className="mt-1 font-sans text-sm text-slate">
          Download a complete JSON copy of your AUCTUM account records or submit a tracked deletion request.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => void handleExport()}
          disabled={exporting}
          className="border px-3 py-1.5 text-[10px] uppercase tracking-[0.12em] disabled:opacity-40"
          style={{ borderColor: accent, color: accent }}
        >
          {exporting ? "PREPARING ARCHIVE…" : "EXPORT MY DATA (JSON) ↓"}
        </button>
        <button
          type="button"
          onClick={() => setShowErase((v) => !v)}
          className="border border-[var(--oxblood)] px-3 py-1.5 text-[10px] uppercase tracking-[0.12em] text-[var(--oxblood)]"
        >
          REQUEST ACCOUNT DELETION
        </button>
      </div>

      {showErase && (
        <div className="space-y-2 border border-[var(--oxblood)] p-3">
          <div className="text-[10px] uppercase tracking-[0.12em] text-[var(--oxblood)]">
            CONFIRM ERASURE REQUEST (30-DAY GDPR / CCPA SLA)
          </div>
          <textarea
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="State your deletion request reason or note any lots/records to archive first…"
            className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs focus:outline-none"
          />
          <div className="flex gap-3">
            <button
              type="button"
              disabled={deleting || !reason.trim()}
              onClick={() => void handleErasure()}
              className="border border-[var(--oxblood)] px-3 py-1 text-[10px] uppercase tracking-[0.12em] text-[var(--oxblood)] disabled:opacity-40"
            >
              {deleting ? "SUBMITTING…" : "SUBMIT ERASURE REQUEST →"}
            </button>
            <button
              type="button"
              onClick={() => setShowErase(false)}
              className="text-[10px] uppercase text-slate underline"
            >
              CANCEL
            </button>
          </div>
        </div>
      )}

      {msg && <p className="text-[10px] text-[var(--status-verified)]">{msg}</p>}
      {err && <p className="text-[10px] text-[var(--oxblood)]">{err}</p>}

      {requests.length > 0 && (
        <div className="space-y-1.5 border-t border-[var(--hairline)] pt-3">
          <div className="text-[9px] uppercase tracking-[0.14em] text-slate">RECENT PRIVACY REQUESTS</div>
          {requests.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 border border-[var(--hairline)] p-2">
              <div>
                <span className="font-medium uppercase">{r.request_type}</span>
                <span className="ml-2 text-[9px] text-slate">
                  {new Date(r.created_at).toLocaleDateString("en-US")}
                  {r.status === "open" ? ` · ${dsarDaysRemaining(r.created_at)}d SLA left` : ""}
                </span>
              </div>
              <span className="border border-[var(--hairline)] px-1.5 py-0.5 text-[8px] uppercase">
                {r.status}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
