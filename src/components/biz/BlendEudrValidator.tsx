/**
 * Roaster: blend component attestation checker.
 * Shows per-component EUDR status; "EXPORT BLOCKED" if any component has blockExport: true.
 */
import { useEffect, useMemo, useState } from "react";
import type { FC } from "react";
import { supabase } from "@/lib/supabase";
import { FALLBACK_LOTS } from "@/lib/fallback-data";
import {
  blocksEudrExport,
  evaluateBlendExport,
  fnv32Hex,
  type BlendComponentStatus,
} from "@/lib/eudr";
import { useAIAuditLog } from "@/hooks/useAIAuditLog";
import { AIAuditBadge } from "@/components/shared/AIAuditBadge";

interface BlendComponent {
  lot_id: string;
  lot_name: string;
  origin: string | null;
  percentage: number | null;
  status: BlendComponentStatus;
  blockExport: boolean;
  declaration_id: string | null;
}

interface LotOption {
  id: string;
  code: string;
  name: string;
  origin: string | null;
}

const STATUS_CFG: Record<BlendComponentStatus, { label: string; color: string }> = {
  valid: { label: "VALID ✓", color: "var(--status-verified)" },
  expiring: { label: "EXPIRING", color: "#c8a000" },
  pending_check: { label: "PENDING CHECK", color: "var(--status-review)" },
  missing: { label: "MISSING", color: "var(--oxblood)" },
  rejected: { label: "REJECTED", color: "var(--oxblood)" },
  unchecked: { label: "UNCHECKED", color: "var(--oxblood)" },
};

export const BlendEudrValidatorTool: FC = () => {
  const [availableLots, setAvailableLots] = useState<LotOption[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [percentages, setPercentages] = useState<Record<string, string>>({});
  const [components, setComponents] = useState<BlendComponent[]>([]);
  const [checking, setChecking] = useState(false);
  const [auditReceiptId, setAuditReceiptId] = useState<string | null>(null);
  const { log: logAudit } = useAIAuditLog();

  useEffect(() => {
    supabase
      .from("lots")
      .select("id,name,origin")
      .order("created_at", { ascending: false })
      .limit(100)
      .then(({ data }) => {
        if (data && data.length > 0) {
          setAvailableLots(
            (data as { id: string; name: string; origin: string | null }[]).map((l) => ({
              id: l.id,
              code: l.id,
              name: l.name,
              origin: l.origin,
            })),
          );
        } else {
          setAvailableLots(
            FALLBACK_LOTS.map((l) => ({
              id: l.id,
              code: l.lot_code,
              name: `SAMPLE ${l.lot_code} · ${l.name}`,
              origin: l.region,
            })),
          );
        }
      });
  }, []);

  const totalPct = useMemo(
    () =>
      selectedIds.reduce((sum, id) => {
        const n = parseFloat(percentages[id] ?? "");
        return sum + (Number.isFinite(n) ? n : 0);
      }, 0),
    [selectedIds, percentages],
  );

  const handleCheck = async () => {
    if (selectedIds.length === 0) return;
    setChecking(true);

    const lookupRefs = new Set<string>();
    for (const id of selectedIds) {
      lookupRefs.add(id);
      const lot = availableLots.find((l) => l.id === id);
      if (lot?.code) lookupRefs.add(lot.code);
    }

    const { data: declarations } = await supabase
      .from("eudr_supplier_declarations")
      .select("id,lot_ref,vendor_name,country_of_origin,status")
      .in("lot_ref", Array.from(lookupRefs));

    const declarationMap = new Map<string, { id: string; status: BlendComponentStatus }>();
    for (const d of declarations ?? []) {
      if (d.lot_ref) {
        declarationMap.set(d.lot_ref, { id: d.id, status: d.status as BlendComponentStatus });
      }
    }

    const comps: BlendComponent[] = selectedIds.map((id) => {
      const lot = availableLots.find((l) => l.id === id);
      const decl = declarationMap.get(id) ?? (lot?.code ? declarationMap.get(lot.code) : undefined);
      const status: BlendComponentStatus = decl?.status ?? "unchecked";
      const pctNum = parseFloat(percentages[id] ?? "");
      return {
        lot_id: id,
        lot_name: lot?.name ?? id,
        origin: lot?.origin ?? null,
        percentage: Number.isFinite(pctNum) ? pctNum : null,
        status,
        blockExport: blocksEudrExport(status),
        declaration_id: decl?.id ?? null,
      };
    });

    setComponents(comps);
    const verdict = evaluateBlendExport(comps.map((c) => c.status));
    const receipt = await logAudit({
      tool_slug: "blend-eudr-validator",
      persona_tier: "roaster",
      model: "deterministic-eudr-gate",
      prompt_hash: fnv32Hex(JSON.stringify(selectedIds)),
      response_hash: fnv32Hex(JSON.stringify(verdict)),
      provenance_token: null,
      decision_context: {
        component_count: comps.length,
        cleared: verdict.cleared,
        blocked_count: verdict.blockedCount,
      },
    });
    setAuditReceiptId(receipt?.id ?? null);
    setChecking(false);
  };

  const verdict = useMemo(
    () => evaluateBlendExport(components.map((c) => c.status)),
    [components],
  );
  const anyBlocked = components.length > 0 && !verdict.cleared;

  const toggleLot = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const handleDownloadCertificate = () => {
    const cert = {
      schema: "auctum.eudr.blend-clearance.v1",
      regulation: "EU-2023-1115",
      generated_at: new Date().toISOString(),
      cleared: verdict.cleared,
      audit_receipt_id: auditReceiptId,
      components,
    };
    const blob = new Blob([JSON.stringify(cert, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `auctum-blend-eudr-clearance-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5 p-4 font-mono text-xs text-ink">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
        <span className="font-medium uppercase tracking-[0.14em] text-[var(--c-roaster)]">
          BLEND ATTESTATION CHECK
        </span>
        {auditReceiptId && <AIAuditBadge status="logged" receiptId={auditReceiptId} />}
      </div>

      <div className="space-y-1">
        <div className="mb-2 flex items-center justify-between text-[9px] uppercase tracking-[0.14em] text-slate">
          <span>SELECT BLEND COMPONENTS</span>
          {selectedIds.length > 0 && totalPct > 0 && (
            <span style={{ color: Math.abs(totalPct - 100) < 0.01 ? "var(--status-verified)" : "var(--status-review)" }}>
              TOTAL: {totalPct}%
            </span>
          )}
        </div>
        <div className="max-h-56 space-y-1.5 overflow-y-auto border border-[var(--hairline)] p-2">
          {availableLots.length === 0 ? (
            <div className="text-[9px] text-slate">No lots found</div>
          ) : (
            availableLots.map((lot) => {
              const checked = selectedIds.includes(lot.id);
              return (
                <div key={lot.id} className="flex items-center justify-between gap-2">
                  <label className="flex flex-1 cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleLot(lot.id)}
                    />
                    <span className="text-[9px]">
                      {lot.name}
                      {lot.origin ? ` — ${lot.origin}` : ""}
                    </span>
                  </label>
                  {checked && (
                    <input
                      type="number"
                      min={0}
                      max={100}
                      placeholder="%"
                      value={percentages[lot.id] ?? ""}
                      onChange={(e) =>
                        setPercentages((p) => ({ ...p, [lot.id]: e.target.value }))
                      }
                      className="w-16 border border-[var(--hairline)] bg-transparent px-1.5 py-0.5 text-right text-[10px] focus:outline-none"
                    />
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={handleCheck}
        disabled={selectedIds.length === 0 || checking}
        className="border px-3 py-1 text-[9px] uppercase tracking-[0.12em] disabled:opacity-40"
        style={{ borderColor: "var(--c-roaster)", color: "var(--c-roaster)" }}
      >
        {checking
          ? "CHECKING…"
          : `CHECK ${selectedIds.length} COMPONENT${selectedIds.length !== 1 ? "S" : ""} →`}
      </button>

      {components.length > 0 && (
        <>
          {anyBlocked && (
            <div className="border border-[var(--oxblood)] p-3 text-[9px]">
              <div className="mb-1 font-medium uppercase tracking-[0.14em] text-[var(--oxblood)]">
                EXPORT BLOCKED ({verdict.blockedCount} UNCLEARED)
              </div>
              <div className="text-slate">
                One or more components lack a valid EUDR attestation. Resolve all PENDING CHECK,
                MISSING, and REJECTED entries before exporting this blend.
              </div>
            </div>
          )}

          {!anyBlocked && (
            <div className="space-y-2 border border-[var(--status-verified)] p-3 text-[9px]">
              <div
                className="font-medium uppercase tracking-[0.14em]"
                style={{ color: "var(--status-verified)" }}
              >
                ALL COMPONENTS CLEARED ✓
              </div>
              <div className="text-slate">
                Every component has a valid EUDR attestation. This blend may proceed to export.
              </div>
              <button
                type="button"
                onClick={handleDownloadCertificate}
                className="border px-2.5 py-1 text-[9px] uppercase tracking-[0.12em]"
                style={{ borderColor: "var(--status-verified)", color: "var(--status-verified)" }}
              >
                DOWNLOAD CLEARANCE JSON ↓
              </button>
            </div>
          )}

          <div className="space-y-2">
            {components.map((comp) => {
              const cfg = STATUS_CFG[comp.status];
              return (
                <div
                  key={comp.lot_id}
                  className="flex items-center justify-between gap-4 border border-[var(--hairline)] p-3"
                >
                  <div className="flex-1 space-y-0.5">
                    <div className="font-medium">
                      {comp.lot_name}
                      {comp.percentage != null ? ` (${comp.percentage}%)` : ""}
                    </div>
                    {comp.origin && <div className="text-[9px] text-slate">{comp.origin}</div>}
                    {comp.declaration_id && (
                      <div className="text-[9px] text-slate">DECL: {comp.declaration_id.slice(0, 8)}…</div>
                    )}
                  </div>
                  <span
                    className="shrink-0 border px-1.5 py-0.5 text-[8px] font-medium uppercase tracking-[0.14em]"
                    style={{ borderColor: cfg.color, color: cfg.color }}
                  >
                    {cfg.label}
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
