/**
 * EU AI Act Art. 12 — Model Governance & Flight-Recorder Panel.
 * Displays active AI models, risk classification, live audit receipt log,
 * human override counts, MASTERNEX status_matrix check, and JSON audit pack export.
 */
import { useEffect, useState } from "react";
import type { FC } from "react";
import { Link } from "react-router-dom";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { useAIAuditLog, type StoredAuditRecord } from "@/hooks/useAIAuditLog";
import { useMasternexMCP } from "@/hooks/useMasternexMCP";
import { AIAuditBadge } from "@/components/shared/AIAuditBadge";

interface EUAIActPanelProps {
  tier: "farmer" | "roaster" | "shop";
  accent?: string;
}

interface ProxyHealth {
  active_ai_provider?: string;
  gemini_configured?: boolean;
  kdense_configured?: boolean;
  masternex_configured?: boolean;
  traces_nt_configured?: boolean;
}

export const EUAIActPanel: FC<EUAIActPanelProps> = ({ tier, accent = "var(--c-roaster)" }) => {
  const { isAdmin } = useAuth();
  const { listRecent } = useAIAuditLog();
  const { statusMatrix, matrixState } = useMasternexMCP();
  const [records, setRecords] = useState<StoredAuditRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [proxyHealth, setProxyHealth] = useState<ProxyHealth | null>(null);

  const refresh = () => {
    setLoading(true);
    listRecent(undefined, 20).then((rows) => {
      setRecords(rows);
      setLoading(false);
    });
    fetch(`${SUPABASE_URL}/functions/v1/kdense-proxy`, {
      method: "GET",
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
    })
      .then((r) => (r.ok ? (r.json() as Promise<ProxyHealth>) : null))
      .then((h) => setProxyHealth(h))
      .catch(() => setProxyHealth(null));
  };

  useEffect(refresh, [listRecent]);

  const overrideCount = records.filter((r) => r.human_override).length;

  const handleDownloadPack = () => {
    const pack = {
      schema: "auctum.eu-ai-act.art12-pack.v1",
      regulation: "EU AI Act Article 12 (Record-Keeping)",
      generated_at: new Date().toISOString(),
      persona_tier: tier,
      models_in_scope: [
        { name: "Gemini API / K-Dense BYOK (Coffee Omni-Expert)", transport: "AG-UI 1.0 SSE", risk_tier: "Limited / Decision-Support", human_oversight: "Required (AIHumanOverride)" },
        { name: "MASTERNEX NADE-2.0", transport: "MCP nade_eval", risk_tier: "Advisory Telemetry", human_oversight: "Required" },
        { name: "Deterministic EUDR Gate", transport: "Local + Supabase RPC", risk_tier: "Deterministic Rule Engine", human_oversight: "RISK_REVIEWER credential" },
      ],
      total_receipts: records.length,
      human_overrides: overrideCount,
      receipts: records,
    };
    const blob = new Blob([JSON.stringify(pack, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `auctum-ai-act-art12-pack-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 border border-[var(--hairline)] p-4 font-mono text-xs text-ink">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
        <div>
          <div className="font-medium uppercase tracking-[0.14em]" style={{ color: accent }}>
            EU AI ACT ART. 12 — GOVERNANCE &amp; AUDIT LOG
          </div>
          <div className="text-[9px] text-slate">
            Append-only decision receipts · human override tracking · live connector health
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAdmin && (
            <Link
              to="/app/settings"
              className="border border-[var(--hairline)] px-2.5 py-1 text-[9px] uppercase tracking-[0.12em] text-ink"
            >
              PLATFORM KEYS →
            </Link>
          )}
          <button
            type="button"
            onClick={() => void statusMatrix()}
            disabled={matrixState.loading}
            className="border border-[var(--hairline)] px-2.5 py-1 text-[9px] uppercase tracking-[0.12em] text-slate disabled:opacity-40"
          >
            {matrixState.loading ? "CHECKING MCP…" : "CHECK MASTERNEX STATUS"}
          </button>
          <button
            type="button"
            onClick={handleDownloadPack}
            className="border px-2.5 py-1 text-[9px] uppercase tracking-[0.12em]"
            style={{ borderColor: accent, color: accent }}
          >
            EXPORT ART. 12 PACK ↓
          </button>
        </div>
      </div>

      {proxyHealth && (
        <div className="flex flex-wrap gap-2 text-[9px]">
          <span className="border border-[var(--hairline)] px-2 py-0.5 uppercase">
            AI ENGINE:{" "}
            <strong style={{ color: proxyHealth.active_ai_provider && proxyHealth.active_ai_provider !== "none" ? "var(--status-verified)" : "var(--status-review)" }}>
              {proxyHealth.active_ai_provider ?? "OFF"}
            </strong>
          </span>
          <span className="border border-[var(--hairline)] px-2 py-0.5 uppercase">
            MCP: <strong>{proxyHealth.masternex_configured ? "LIVE" : "LOCAL FALLBACK"}</strong>
          </span>
          <span className="border border-[var(--hairline)] px-2 py-0.5 uppercase">
            TRACES-NT: <strong>{proxyHealth.traces_nt_configured ? "PRODUCTION" : "SANDBOX"}</strong>
          </span>
        </div>
      )}

      {/* Model Governance Summary */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="border border-[var(--hairline)] p-2">
          <div className="text-[8px] uppercase tracking-[0.14em] text-slate">RISK TIER</div>
          <div className="mt-0.5 font-medium">LIMITED / ASSIST</div>
        </div>
        <div className="border border-[var(--hairline)] p-2">
          <div className="text-[8px] uppercase tracking-[0.14em] text-slate">RECEIPTS LOGGED</div>
          <div className="mt-0.5 font-medium">{records.length}</div>
        </div>
        <div className="border border-[var(--hairline)] p-2">
          <div className="text-[8px] uppercase tracking-[0.14em] text-slate">HUMAN OVERRIDES</div>
          <div className="mt-0.5 font-medium">{overrideCount}</div>
        </div>
        <div className="border border-[var(--hairline)] p-2">
          <div className="text-[8px] uppercase tracking-[0.14em] text-slate">LOG POLICY</div>
          <div className="mt-0.5 font-medium text-[var(--status-verified)]">APPEND-ONLY ✓</div>
        </div>
      </div>

      {matrixState.error && (
        <div className="border border-[var(--hairline)] p-2 text-[9px] text-slate">
          MASTERNEX MCP status matrix is not switched on yet ({matrixState.error}). Local &amp; Supabase Art. 12 logging remains active.
        </div>
      )}

      {matrixState.result && (
        <div className="space-y-1 border border-[var(--hairline)] p-2">
          <div className="text-[9px] uppercase tracking-[0.14em] text-slate">
            MASTERNEX STATUS MATRIX ({matrixState.result.updated_at})
          </div>
          <div className="flex flex-wrap gap-2">
            {(matrixState.result.tools ?? []).map((t) => (
              <span
                key={t.name}
                className="border px-1.5 py-0.5 text-[8px] uppercase tracking-[0.12em]"
                style={{
                  borderColor: t.status === "ok" ? "var(--status-verified)" : "var(--status-review)",
                  color: t.status === "ok" ? "var(--status-verified)" : "var(--status-review)",
                }}
              >
                {t.name}: {t.status}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Recent Audit Receipts */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[9px] uppercase tracking-[0.14em] text-slate">RECENT ART. 12 RECEIPTS</span>
          <button
            type="button"
            onClick={refresh}
            className="text-[9px] uppercase tracking-[0.12em] text-slate underline"
          >
            REFRESH
          </button>
        </div>
        {loading ? (
          <div className="text-[9px] text-slate">LOADING RECEIPTS…</div>
        ) : records.length === 0 ? (
          <div className="border border-[var(--hairline)] p-3 text-[9px] text-slate">
            NO AI DECISIONS LOGGED YET — EVERY K-DENSE OR COMPLIANCE CHECK WRITES A RECEIPT HERE.
          </div>
        ) : (
          <div className="max-h-56 space-y-1.5 overflow-y-auto">
            {records.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 border border-[var(--hairline)] p-2"
              >
                <div className="space-y-0.5">
                  <div className="font-medium">
                    {r.tool_slug} <span className="text-[9px] text-slate">· {r.model}</span>
                  </div>
                  <div className="text-[9px] text-slate">
                    {new Date(r.logged_at).toLocaleString("en-US", {
                      month: "short",
                      day: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {r.human_override ? ` · OVERRIDE: ${r.override_reason ?? "recorded"}` : ""}
                  </div>
                </div>
                <AIAuditBadge status={r.verified ? "verified" : "logged"} receiptId={r.id} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
