/**
 * Roaster: per-supplier EUDR attestation status panel.
 * Status NEVER auto-advances from pending_check — human RISK_REVIEWER must decide.
 */
import { useEffect, useMemo, useState } from "react";
import type { FC } from "react";
import { supabase } from "@/lib/supabase";
import { useKDenseStream } from "@/hooks/useKDenseStream";
import { AIAuditBadge } from "@/components/shared/AIAuditBadge";
import { AIHumanOverride } from "@/components/shared/AIHumanOverride";
import { fnv32Hex, type AttestationStatus } from "@/lib/eudr";

interface SupplierDeclaration {
  id: string;
  vendor_name: string;
  country_of_origin: string;
  hs_code: string;
  lot_ref: string | null;
  valid_from: string | null;
  valid_until: string | null;
  status: AttestationStatus;
  reviewer_notes: string | null;
  updated_at: string;
}

const STATUS_CFG: Record<AttestationStatus, { label: string; color: string }> = {
  pending_check: { label: "PENDING CHECK", color: "var(--status-review)" },
  valid: { label: "VALID ✓", color: "var(--status-verified)" },
  expiring: { label: "EXPIRING SOON", color: "#c8a000" },
  missing: { label: "MISSING", color: "var(--oxblood)" },
  rejected: { label: "REJECTED", color: "var(--oxblood)" },
};

const BLANK_FORM = {
  vendor_name: "",
  country_of_origin: "",
  hs_code: "0901",
  lot_ref: "",
  valid_from: "",
  valid_until: "",
};

const LOCAL_DECL_KEY = "auctum_eudr_supplier_local";

export const EudrSupplierCheckTool: FC = () => {
  const [rows, setRows] = useState<SupplierDeclaration[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(BLANK_FORM);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState<"all" | AttestationStatus>("all");

  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewStatus, setReviewStatus] = useState<AttestationStatus>("valid");
  const [datasetA, setDatasetA] = useState("GFW Forest Watch");
  const [datasetB, setDatasetB] = useState("RADD Radar Alerts");
  const [reviewNotes, setReviewNotes] = useState("");
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);

  const [aiTarget, setAiTarget] = useState<SupplierDeclaration | null>(null);
  const kdense = useKDenseStream({
    skill: "coffee-omni-expert",
    toolSlug: "eudr-supplier-check",
    personaTier: "roaster",
  });

  const refresh = () => {
    setLoading(true);
    supabase
      .from("eudr_supplier_declarations")
      .select("*")
      .order("updated_at", { ascending: false })
      .then(({ data, error }) => {
        if (!error && data) {
          setRows(data as SupplierDeclaration[]);
        } else {
          try {
            const raw = localStorage.getItem(LOCAL_DECL_KEY);
            setRows(raw ? (JSON.parse(raw) as SupplierDeclaration[]) : []);
          } catch {
            setRows([]);
          }
        }
        setLoading(false);
      });
  };

  useEffect(refresh, []);

  const counts = useMemo(() => {
    let valid = 0;
    let pending = 0;
    let blocked = 0;
    for (const r of rows) {
      if (r.status === "valid" || r.status === "expiring") valid++;
      else if (r.status === "pending_check") pending++;
      else blocked++;
    }
    return { valid, pending, blocked };
  }, [rows]);

  const filtered = useMemo(
    () => (filter === "all" ? rows : rows.filter((r) => r.status === filter)),
    [rows, filter],
  );

  const handleAdd = async () => {
    if (!form.vendor_name.trim() || !form.country_of_origin.trim()) return;
    setSaving(true);
    const row = {
      vendor_name: form.vendor_name.trim(),
      country_of_origin: form.country_of_origin.trim(),
      hs_code: form.hs_code.trim() || "0901",
      lot_ref: form.lot_ref.trim() || null,
      valid_from: form.valid_from || null,
      valid_until: form.valid_until || null,
      status: "pending_check" as AttestationStatus,
    };
    const { error } = await supabase.from("eudr_supplier_declarations").insert(row);
    if (error) {
      const localRow: SupplierDeclaration = {
        ...row,
        id: `local-${Date.now()}`,
        reviewer_notes: null,
        updated_at: new Date().toISOString(),
      };
      const next = [localRow, ...rows];
      setRows(next);
      try {
        localStorage.setItem(LOCAL_DECL_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      setForm(BLANK_FORM);
      setAdding(false);
      setSaving(false);
      return;
    }
    setForm(BLANK_FORM);
    setAdding(false);
    setSaving(false);
    refresh();
  };

  const handleReviewSubmit = async (id: string) => {
    if (!datasetA.trim() || !datasetB.trim()) {
      setReviewError("Name at least 2 independent datasets before recording a decision.");
      return;
    }
    setReviewBusy(true);
    setReviewError(null);
    const { error } = await supabase.rpc("review_eudr_supplier_declaration", {
      p_declaration_id: id,
      p_status: reviewStatus,
      p_datasets_used: [datasetA.trim(), datasetB.trim()],
      p_notes: reviewNotes.trim() || null,
    });
    if (error) {
      setReviewError(error.message);
      setReviewBusy(false);
      return;
    }
    setReviewingId(null);
    setReviewNotes("");
    setReviewBusy(false);
    refresh();
  };

  const handleExportCsv = () => {
    const header = ["vendor_name", "country_of_origin", "hs_code", "lot_ref", "valid_from", "valid_until", "status", "reviewer_notes"];
    const lines = [
      header.join(","),
      ...rows.map((r) =>
        [
          r.vendor_name,
          r.country_of_origin,
          r.hs_code,
          r.lot_ref ?? "",
          r.valid_from ?? "",
          r.valid_until ?? "",
          r.status,
          r.reviewer_notes ?? "",
        ]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `auctum-eudr-suppliers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAiBrief = (row: SupplierDeclaration) => {
    setAiTarget(row);
    void kdense.send(
      `Provide a concise EUDR due-diligence screening checklist for supplier "${row.vendor_name}" (${row.country_of_origin}, HS ${row.hs_code}, lot ${row.lot_ref ?? "unspecified"}, status ${row.status}). Recommend two independent satellite/forest datasets for human RISK_REVIEWER verification.`,
      { declaration_id: row.id, country: row.country_of_origin, hs_code: row.hs_code },
    );
  };

  return (
    <div className="space-y-5 p-4 font-mono text-xs text-ink">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
        <span className="font-medium uppercase tracking-[0.14em] text-[var(--c-roaster)]">
          SUPPLIER ATTESTATION
        </span>
        <div className="flex items-center gap-2">
          {rows.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="border border-[var(--hairline)] px-2.5 py-1 text-[9px] uppercase tracking-[0.12em] text-slate"
            >
              EXPORT CSV ↓
            </button>
          )}
          <button
            type="button"
            onClick={() => setAdding((v) => !v)}
            className="border px-2.5 py-1 text-[9px] uppercase tracking-[0.12em]"
            style={{ borderColor: "var(--c-roaster)", color: "var(--c-roaster)" }}
          >
            + ADD SUPPLIER
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="border border-[var(--hairline)] p-2">
          <div className="text-[9px] uppercase tracking-[0.14em] text-slate">CLEARED</div>
          <div className="font-medium text-[var(--status-verified)]">{counts.valid}</div>
        </div>
        <div className="border border-[var(--hairline)] p-2">
          <div className="text-[9px] uppercase tracking-[0.14em] text-slate">PENDING CHECK</div>
          <div className="font-medium text-[var(--status-review)]">{counts.pending}</div>
        </div>
        <div className="border border-[var(--hairline)] p-2">
          <div className="text-[9px] uppercase tracking-[0.14em] text-slate">MISSING / REJECTED</div>
          <div className="font-medium text-[var(--oxblood)]">{counts.blocked}</div>
        </div>
      </div>

      {/* Status Filter */}
      <div className="flex flex-wrap gap-1.5">
        {(["all", "pending_check", "valid", "expiring", "missing", "rejected"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilter(s)}
            className="border px-2 py-0.5 text-[8px] uppercase tracking-[0.14em]"
            style={{
              borderColor: filter === s ? "var(--c-roaster)" : "var(--hairline)",
              color: filter === s ? "var(--c-roaster)" : "var(--slate)",
            }}
          >
            {s === "all" ? `ALL (${rows.length})` : STATUS_CFG[s].label}
          </button>
        ))}
      </div>

      {adding && (
        <div className="space-y-2 border border-[var(--hairline)] p-3">
          <div className="mb-1 text-[9px] uppercase tracking-[0.14em] text-slate">NEW SUPPLIER ENTRY</div>
          {[
            { label: "VENDOR NAME", key: "vendor_name", placeholder: "Co-operative name or exporter" },
            { label: "COUNTRY", key: "country_of_origin", placeholder: "e.g. Ethiopia" },
            { label: "HS CODE", key: "hs_code", placeholder: "0901" },
            { label: "LOT REF", key: "lot_ref", placeholder: "optional" },
          ].map(({ label, key, placeholder }) => (
            <div key={key} className="space-y-0.5">
              <div className="text-[9px] uppercase tracking-[0.14em] text-slate">{label}</div>
              <input
                type="text"
                placeholder={placeholder}
                value={form[key as keyof typeof form]}
                onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs focus:outline-none"
              />
            </div>
          ))}
          <div className="flex gap-3">
            <div className="flex-1 space-y-0.5">
              <div className="text-[9px] uppercase tracking-[0.14em] text-slate">VALID FROM</div>
              <input
                type="date"
                value={form.valid_from}
                onChange={(e) => setForm((f) => ({ ...f, valid_from: e.target.value }))}
                className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs focus:outline-none"
              />
            </div>
            <div className="flex-1 space-y-0.5">
              <div className="text-[9px] uppercase tracking-[0.14em] text-slate">VALID UNTIL</div>
              <input
                type="date"
                value={form.valid_until}
                onChange={(e) => setForm((f) => ({ ...f, valid_until: e.target.value }))}
                className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs focus:outline-none"
              />
            </div>
          </div>
          <div className="border border-[var(--hairline)] p-2 text-[9px] text-slate">
            ⚠ STATUS STARTS AS PENDING CHECK — a reviewer must confirm ≥2 independent datasets before this can advance.
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={handleAdd}
              disabled={saving}
              className="border px-3 py-1 text-[9px] uppercase tracking-[0.12em] disabled:opacity-40"
              style={{ borderColor: "var(--c-roaster)", color: "var(--c-roaster)" }}
            >
              {saving ? "SAVING…" : "SAVE →"}
            </button>
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="text-[9px] uppercase tracking-[0.14em] text-slate underline"
            >
              CANCEL
            </button>
          </div>
        </div>
      )}

      {/* K-Dense AI Screening Brief Drawer (advisory only, EU AI Act Art. 12 logged) */}
      {aiTarget && (
        <div className="space-y-2 border border-[var(--hairline)] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[9px] font-medium uppercase tracking-[0.14em] text-[var(--c-roaster)]">
              AI SCREENING BRIEF — {aiTarget.vendor_name}
            </span>
            <div className="flex items-center gap-2">
              {kdense.streaming ? (
                <AIAuditBadge status="pending" />
              ) : kdense.auditReceiptId ? (
                <AIAuditBadge status="logged" receiptId={kdense.auditReceiptId} />
              ) : null}
              <button
                type="button"
                onClick={() => {
                  kdense.cancel();
                  setAiTarget(null);
                }}
                className="text-[9px] uppercase text-slate underline"
              >
                CLOSE
              </button>
            </div>
          </div>
          {kdense.error && (
            <div className="border border-[var(--hairline)] p-2 text-[9px] text-slate">
              K-Dense screening endpoint is not switched on yet ({kdense.error}). Proceed with manual RISK_REVIEWER check below.
            </div>
          )}
          {kdense.text && (
            <div className="whitespace-pre-wrap border border-[var(--hairline)] p-2 text-[11px] leading-relaxed">
              {kdense.text}
            </div>
          )}
          {kdense.text && !kdense.streaming && (
            <AIHumanOverride
              toolSlug="eudr-supplier-check"
              personaTier="roaster"
              model="k-dense-byok"
              promptHash={fnv32Hex(aiTarget.id)}
              responseHash={fnv32Hex(kdense.text)}
              provenanceToken={kdense.provenanceToken}
              decisionContext={{ declaration_id: aiTarget.id, vendor_name: aiTarget.vendor_name }}
            />
          )}
        </div>
      )}

      {loading ? (
        <div className="text-[9px] uppercase tracking-[0.14em] text-slate">LOADING…</div>
      ) : filtered.length === 0 ? (
        <div className="border border-[var(--hairline)] p-3 text-[9px] uppercase tracking-[0.14em] text-slate">
          {rows.length === 0
            ? "NO SUPPLIER ENTRIES YET — ADD YOUR FIRST SUPPLIER ABOVE"
            : "NO SUPPLIERS MATCH THIS FILTER"}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((row) => {
            const cfg = STATUS_CFG[row.status] ?? STATUS_CFG.pending_check;
            const isReviewing = reviewingId === row.id;
            return (
              <div key={row.id} className="space-y-2 border border-[var(--hairline)] p-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 space-y-0.5">
                    <div className="font-medium">{row.vendor_name}</div>
                    <div className="text-[9px] text-slate">
                      {row.country_of_origin} · HS {row.hs_code}
                      {row.lot_ref ? ` · LOT ${row.lot_ref}` : ""}
                    </div>
                    {(row.valid_from || row.valid_until) && (
                      <div className="text-[9px] text-slate">
                        {row.valid_from ?? "—"} → {row.valid_until ?? "—"}
                      </div>
                    )}
                    {row.reviewer_notes && (
                      <div className="text-[9px] italic text-slate">{row.reviewer_notes}</div>
                    )}
                  </div>
                  <span
                    className="shrink-0 border px-1.5 py-0.5 text-[8px] font-medium uppercase tracking-[0.14em]"
                    style={{ borderColor: cfg.color, color: cfg.color }}
                  >
                    {cfg.label}
                  </span>
                </div>

                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setReviewingId(isReviewing ? null : row.id);
                      setReviewError(null);
                    }}
                    className="text-[9px] uppercase tracking-[0.12em] text-[var(--c-roaster)] underline"
                  >
                    {isReviewing ? "HIDE REVIEW" : "RISK REVIEWER DECISION →"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAiBrief(row)}
                    className="text-[9px] uppercase tracking-[0.12em] text-slate underline"
                  >
                    AI SCREENING CHECKLIST
                  </button>
                </div>

                {isReviewing && (
                  <div className="space-y-2 border-t border-[var(--hairline)] pt-2">
                    <div className="text-[9px] uppercase tracking-[0.14em] text-slate">
                      HUMAN RISK_REVIEWER ATTESTATION (REQUIRES ≥2 INDEPENDENT DATASETS)
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <select
                        value={reviewStatus}
                        onChange={(e) => setReviewStatus(e.target.value as AttestationStatus)}
                        className="border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs focus:outline-none"
                      >
                        <option value="valid">VALID</option>
                        <option value="expiring">EXPIRING</option>
                        <option value="missing">MISSING</option>
                        <option value="rejected">REJECTED</option>
                      </select>
                      <input
                        type="text"
                        value={datasetA}
                        onChange={(e) => setDatasetA(e.target.value)}
                        placeholder="Dataset A (e.g. GFW)"
                        className="border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs focus:outline-none"
                      />
                      <input
                        type="text"
                        value={datasetB}
                        onChange={(e) => setDatasetB(e.target.value)}
                        placeholder="Dataset B (e.g. RADD)"
                        className="border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs focus:outline-none"
                      />
                    </div>
                    <input
                      type="text"
                      value={reviewNotes}
                      onChange={(e) => setReviewNotes(e.target.value)}
                      placeholder="Reviewer notes / evidence reference"
                      className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs focus:outline-none"
                    />
                    {reviewError && (
                      <div className="text-[9px] text-[var(--oxblood)]">{reviewError}</div>
                    )}
                    <button
                      type="button"
                      disabled={reviewBusy}
                      onClick={() => handleReviewSubmit(row.id)}
                      className="border px-3 py-1 text-[9px] uppercase tracking-[0.12em] disabled:opacity-40"
                      style={{ borderColor: "var(--c-roaster)", color: "var(--c-roaster)" }}
                    >
                      {reviewBusy ? "RECORDING…" : "RECORD REVIEWER DECISION →"}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
