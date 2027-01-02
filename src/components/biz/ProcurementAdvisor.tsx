/**
 * Phase 3 — Roaster: K-Dense powered green coffee sourcing intelligence.
 * Searches live Supabase lots + streams Coffee Omni-Expert sourcing recommendations via AG-UI SSE.
 * EU AI Act Art. 12: every AI query is logged and paired with AIHumanOverride.
 */
import { useEffect, useMemo, useState } from "react";
import type { FC } from "react";
import { supabase } from "@/lib/supabase";
import { FALLBACK_LOTS } from "@/lib/fallback-data";
import { useKDenseStream } from "@/hooks/useKDenseStream";
import { AIAuditBadge } from "@/components/shared/AIAuditBadge";
import { AIHumanOverride } from "@/components/shared/AIHumanOverride";
import { fnv32Hex } from "@/lib/eudr";

interface LotMatch {
  id: string;
  name: string;
  origin: string;
  process: string;
  variety: string;
  eudrStatus: string;
}

export const ProcurementAdvisorTool: FC = () => {
  const [lots, setLots] = useState<LotMatch[]>([]);
  const [originFilter, setOriginFilter] = useState("");
  const [processFilter, setProcessFilter] = useState("");
  const [prompt, setPrompt] = useState(
    "Recommend washed or honey high-altitude lots with clean traceability under $4.50/lb FOB and highlight origin risks.",
  );
  const kdense = useKDenseStream({
    skill: "coffee-omni-expert",
    toolSlug: "procurement-advisor",
    personaTier: "roaster",
  });

  useEffect(() => {
    void (async () => {
      const [{ data: lotRows }, { data: decls }] = await Promise.all([
        supabase.from("lots").select("id,name,origin,process,variety").limit(60),
        supabase.from("eudr_supplier_declarations").select("lot_ref,status"),
      ]);
      const statusMap = new Map<string, string>();
      for (const d of (decls ?? []) as Array<{ lot_ref: string | null; status: string }>) {
        if (d.lot_ref) statusMap.set(d.lot_ref, d.status);
      }
      if (lotRows && lotRows.length > 0) {
        setLots(
          (lotRows as Array<{ id: string; name: string; origin: string | null; process: string | null; variety: string | null }>).map((l) => ({
            id: l.id,
            name: l.name,
            origin: l.origin ?? "—",
            process: l.process ?? "—",
            variety: l.variety ?? "—",
            eudrStatus: statusMap.get(l.id) ?? "unchecked",
          })),
        );
      } else {
        setLots(
          FALLBACK_LOTS.map((l) => ({
            id: l.id,
            name: `SAMPLE ${l.lot_code} · ${l.name}`,
            origin: l.region,
            process: l.process,
            variety: l.species,
            eudrStatus: statusMap.get(l.lot_code) ?? "unchecked",
          })),
        );
      }
    })();
  }, []);

  const matches = useMemo(() => {
    const oq = originFilter.trim().toLowerCase();
    const pq = processFilter.trim().toLowerCase();
    return lots.filter(
      (l) =>
        (!oq || l.origin.toLowerCase().includes(oq) || l.name.toLowerCase().includes(oq)) &&
        (!pq || l.process.toLowerCase().includes(pq)),
    );
  }, [lots, originFilter, processFilter]);

  const handleAsk = () => {
    if (!prompt.trim()) return;
    void kdense.send(prompt.trim(), {
      matched_lots: matches.slice(0, 12).map((m) => ({
        name: m.name,
        origin: m.origin,
        process: m.process,
        eudr_status: m.eudrStatus,
      })),
    });
  };

  return (
    <div className="space-y-5 p-4 font-mono text-xs text-ink">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
        <span className="font-medium uppercase tracking-[0.14em] text-[var(--c-roaster)]">
          PROCUREMENT ADVISOR (K-DENSE)
        </span>
        {kdense.streaming ? (
          <AIAuditBadge status="pending" />
        ) : kdense.auditReceiptId ? (
          <AIAuditBadge status="logged" receiptId={kdense.auditReceiptId} />
        ) : null}
      </div>

      {/* Live Marketplace Lot Filter */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <input
          type="text"
          value={originFilter}
          onChange={(e) => setOriginFilter(e.target.value)}
          placeholder="Filter lots by origin or name…"
          className="border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs focus:outline-none"
        />
        <input
          type="text"
          value={processFilter}
          onChange={(e) => setProcessFilter(e.target.value)}
          placeholder="Filter by process (washed, natural, honey)…"
          className="border border-[var(--hairline)] bg-transparent px-2 py-1 text-xs focus:outline-none"
        />
      </div>

      <div className="max-h-40 space-y-1.5 overflow-y-auto border border-[var(--hairline)] p-2">
        <div className="text-[9px] uppercase tracking-[0.14em] text-slate">
          MATCHING LOTS IN CATALOG ({matches.length})
        </div>
        {matches.length === 0 ? (
          <div className="text-[9px] text-slate">No lots match these filters.</div>
        ) : (
          matches.slice(0, 10).map((lot) => (
            <div key={lot.id} className="flex items-center justify-between gap-2 border-t border-[var(--hairline)] pt-1">
              <div>
                <div className="font-medium">{lot.name}</div>
                <div className="text-[9px] text-slate">
                  {lot.origin} · {lot.process} · {lot.variety}
                </div>
              </div>
              <span
                className="border px-1.5 py-0.5 text-[8px] uppercase tracking-[0.14em]"
                style={{
                  borderColor: lot.eudrStatus === "valid" ? "var(--status-verified)" : "var(--status-review)",
                  color: lot.eudrStatus === "valid" ? "var(--status-verified)" : "var(--status-review)",
                }}
              >
                {lot.eudrStatus.toUpperCase()}
              </span>
            </div>
          ))
        )}
      </div>

      {/* Quick-prompt chips */}
      <div className="flex flex-wrap gap-1.5">
        {[
          "Recommend washed or honey high-altitude lots with clean traceability under $4.50/lb FOB.",
          "Compare EUDR readiness across the matching lots and flag missing attestations first.",
          "Suggest a 2-lot seasonal espresso blend (60/40) from the catalog with balanced sweetness.",
        ].map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={kdense.streaming}
            onClick={() => {
              setPrompt(chip);
              void kdense.send(chip, {
                matched_lots: matches.slice(0, 12).map((m) => ({
                  name: m.name,
                  origin: m.origin,
                  process: m.process,
                  eudr_status: m.eudrStatus,
                })),
              });
            }}
            className="border border-[var(--hairline)] px-2 py-1 text-left text-[9px] text-slate hover:border-ink hover:text-ink disabled:opacity-40"
          >
            {chip.slice(0, 62)}…
          </button>
        ))}
      </div>

      {/* K-Dense Sourcing Prompt */}
      <div className="space-y-2">
        <label className="text-[9px] uppercase tracking-[0.14em] text-slate">
          ASK COFFEE OMNI-EXPERT
        </label>
        <textarea
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          className="w-full border border-[var(--hairline)] bg-transparent px-2 py-1.5 text-xs focus:outline-none"
        />
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleAsk}
            disabled={kdense.streaming || !prompt.trim()}
            className="border px-3 py-1 text-[9px] uppercase tracking-[0.12em] disabled:opacity-40"
            style={{ borderColor: "var(--c-roaster)", color: "var(--c-roaster)" }}
          >
            {kdense.streaming ? "STREAMING…" : "RUN SOURCING ANALYSIS →"}
          </button>
          {kdense.streaming && (
            <button
              type="button"
              onClick={kdense.cancel}
              className="text-[9px] uppercase tracking-[0.12em] text-slate underline"
            >
              STOP
            </button>
          )}
        </div>
      </div>

      {kdense.error && (
        <div className="border border-[var(--hairline)] p-3 text-[9px] text-slate">
          AI sourcing endpoint is not switched on yet ({kdense.error}). Use the live catalog filter above to review lots directly.
        </div>
      )}

      {kdense.text && (
        <div className="space-y-3 border border-[var(--hairline)] p-3">
          <div className="whitespace-pre-wrap text-[11px] leading-relaxed">{kdense.text}</div>
          {!kdense.streaming && (
            <AIHumanOverride
              toolSlug="procurement-advisor"
              personaTier="roaster"
              model="k-dense-byok"
              promptHash={fnv32Hex(prompt)}
              responseHash={fnv32Hex(kdense.text)}
              provenanceToken={kdense.provenanceToken}
              decisionContext={{ origin_filter: originFilter, matched_count: matches.length }}
            />
          )}
        </div>
      )}
    </div>
  );
};
