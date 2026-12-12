/**
 * Phase 2 — Shop: Procurement EUDR Status Board.
 * Tracks downstream roaster / supplier EUDR attestation status with
 * green / amber / red badges and 30-day expiration alerts.
 */
import { useEffect, useMemo, useState } from "react";
import type { FC } from "react";
import { supabase } from "@/lib/supabase";
import type { AttestationStatus } from "@/lib/eudr";

interface SupplierStatusRow {
  id: string;
  vendor_name: string;
  country_of_origin: string;
  hs_code: string;
  lot_ref: string | null;
  valid_until: string | null;
  status: AttestationStatus;
}

const BADGE_STYLE: Record<AttestationStatus, { label: string; color: string }> = {
  valid: { label: "GREEN · VALID ✓", color: "var(--status-verified)" },
  expiring: { label: "AMBER · EXPIRING", color: "#c8a000" },
  pending_check: { label: "AMBER · PENDING", color: "var(--status-review)" },
  missing: { label: "RED · MISSING", color: "var(--oxblood)" },
  rejected: { label: "RED · REJECTED", color: "var(--oxblood)" },
};

function daysUntil(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const ms = Date.parse(dateStr) - Date.now();
  return Number.isFinite(ms) ? Math.ceil(ms / 86_400_000) : null;
}

export const ProcurementEudrStatusTool: FC = () => {
  const [rows, setRows] = useState<SupplierStatusRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  useEffect(() => {
    supabase
      .from("eudr_supplier_declarations")
      .select("id,vendor_name,country_of_origin,hs_code,lot_ref,valid_until,status")
      .order("updated_at", { ascending: false })
      .then(({ data }) => {
        setRows((data as SupplierStatusRow[]) ?? []);
        setLoading(false);
      });
  }, []);

  const expiringSoon = useMemo(
    () =>
      rows.filter((r) => {
        const d = daysUntil(r.valid_until);
        return r.status === "expiring" || (d !== null && d <= 30);
      }),
    [rows],
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.vendor_name.toLowerCase().includes(q) ||
        r.country_of_origin.toLowerCase().includes(q) ||
        (r.lot_ref ?? "").toLowerCase().includes(q),
    );
  }, [rows, query]);

  return (
    <div className="space-y-4 p-4 font-mono text-xs text-ink">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
        <span className="font-medium uppercase tracking-[0.14em] text-[var(--c-shop)]">
          PROCUREMENT EUDR STATUS
        </span>
        <span className="text-[9px] text-slate">{rows.length} SUPPLIER RECORD{rows.length !== 1 ? "S" : ""}</span>
      </div>

      {expiringSoon.length > 0 && (
        <div className="border border-[var(--status-review)] p-3 text-[9px]">
          <div className="font-medium uppercase tracking-[0.14em]" style={{ color: "var(--status-review)" }}>
            ⚠ {expiringSoon.length} ATTESTATION{expiringSoon.length !== 1 ? "S" : ""} EXPIRING WITHIN 30 DAYS
          </div>
          <div className="mt-0.5 text-slate">
            Request renewed DDS references from {expiringSoon.map((r) => r.vendor_name).join(", ")} before next purchase order.
          </div>
        </div>
      )}

      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Filter by roaster, supplier, country, or lot ref…"
        className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1.5 text-xs focus:outline-none"
      />

      {loading ? (
        <div className="text-[9px] uppercase tracking-[0.14em] text-slate">LOADING SUPPLIER STATUS…</div>
      ) : visible.length === 0 ? (
        <div className="border border-[var(--hairline)] p-3 text-[9px] uppercase tracking-[0.14em] text-slate">
          NO SUPPLIER ATTESTATIONS ON FILE YET — ADD SUPPLIERS IN SUPPLIER ATTESTATION OR DDS WIZARD.
        </div>
      ) : (
        <div className="space-y-2">
          {visible.map((r) => {
            const cfg = BADGE_STYLE[r.status] ?? BADGE_STYLE.pending_check;
            const days = daysUntil(r.valid_until);
            return (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 border border-[var(--hairline)] p-3"
              >
                <div className="space-y-0.5">
                  <div className="font-medium">{r.vendor_name}</div>
                  <div className="text-[9px] text-slate">
                    {r.country_of_origin} · HS {r.hs_code}
                    {r.lot_ref ? ` · LOT ${r.lot_ref}` : ""}
                    {days !== null ? ` · ${days > 0 ? `${days}d remaining` : "EXPIRED"}` : ""}
                  </div>
                </div>
                <span
                  className="border px-1.5 py-0.5 text-[8px] font-medium uppercase tracking-[0.14em]"
                  style={{ borderColor: cfg.color, color: cfg.color }}
                >
                  {cfg.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
