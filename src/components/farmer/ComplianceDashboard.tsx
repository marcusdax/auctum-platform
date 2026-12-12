/**
 * Farmer dashboard — Compliance + Business Metrics
 * Designed for non-technical farmers: big numbers, simple status, step-by-step actions.
 * Numbers come from this account's plots and form submissions only. Risk screening is not
 * invented: without a real risk result we show UNVERIFIED, never a fake low-risk count.
 * Business metrics stay empty until ledgered settlements exist (no sample $5.70 / $420).
 */
import { useEffect, useState } from "react";
import { CountUp } from "@/components/primitives/chrome";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { buildMerkleProofCard } from "@/lib/eudr";

const GREEN = "var(--c-farmer)";
const OXBLOOD = "var(--oxblood)";
const SAGE = "var(--sage)";
const PARCHMENT = "var(--parchment-deep)";
const FLOOR_PER_LB = 3.0;

function StatusPill({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className="inline-flex items-center gap-1 border px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.12em]"
      style={{ borderColor: ok ? GREEN : OXBLOOD, color: ok ? GREEN : OXBLOOD }}
    >
      {ok ? "✓" : "!"} {label}
    </span>
  );
}

function ProgressBar({ value, max = 100, color = GREEN, label }: { value: number; max?: number; color?: string; label?: string }) {
  const pct = Math.min(100, Math.max(0, (value / max) * 100));
  return (
    <div className="mt-1">
      {label && <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">{label}</p>}
      <div className="relative mt-0.5 h-3 w-full" style={{ backgroundColor: PARCHMENT }}>
        <div
          className="absolute inset-y-0 left-0 transition-all duration-700"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}

export function ComplianceDashboard({ onOpenSlug }: { onOpenSlug?: (slug: string) => void } = {}) {
  const { user } = useAuth();
  const [downloading, setDownloading] = useState(false);
  const [stats, setStats] = useState({
    mapped: 0,
    submissions: 0,
    pendingSync: 0,
    realizedPerLb: null as number | null,
    pendingUsd: null as number | null,
  });

  const handleDownloadProof = async () => {
    setDownloading(true);
    try {
      const { data } = await supabase.from("plots").select("id,name,area_ha,geo_lat,geo_lng,capture_method").limit(100);
      const card = await buildMerkleProofCard("farmer:plots", (data as Array<Record<string, unknown>> | null) ?? []);
      const blob = new Blob([JSON.stringify(card, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `auctum-plot-proof-card-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    void (async () => {
      try {
        const [{ count: plotCount }, { count: subCount }] = await Promise.all([
          supabase.from("plots").select("*", { count: "exact", head: true }),
          supabase.from("form_submissions").select("*", { count: "exact", head: true }),
        ]);
        setStats((s) => ({
          ...s,
          mapped: plotCount ?? 0,
          submissions: subCount ?? 0,
          // No fabricated risk share and no sample business metrics.
          realizedPerLb: null,
          pendingUsd: null,
        }));
      } catch {
        /* leave zeros / nulls — never fall back to sample figures */
      }
    })();
  }, [user]);

  // Readiness is evidence we actually have (mapped plots), not an invented risk result.
  const complianceReady = stats.mapped > 0 && stats.submissions > 0;
  const mappedScore = stats.mapped > 0 ? 50 : 0;
  const syncScore = stats.pendingSync === 0 && stats.submissions > 0 ? 50 : stats.pendingSync === 0 ? 20 : 0;
  const complianceScore = Math.min(100, mappedScore + syncScore);
  const riskLabel = "UNVERIFIED";
  const riskColor = SAGE;

  return (
    <div className="mt-8 space-y-4">
      <section className="border border-[var(--hairline)] p-4">
        <p className="caption">COMPLIANCE DASHBOARD — EUDR & FIELD READY</p>
        <p className="mt-1 text-sm text-slate">Simple status for non-technical farmers. One check at a time.</p>

        {stats.mapped === 0 ? (
          <div className="mt-4 border border-[var(--hairline)] p-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">NO PLOTS MAPPED YET</p>
            <p className="mt-2 text-sm text-ink">No plots mapped yet. Map your first plot to start the compliance record.</p>
            <p className="mt-1 text-sm text-slate">Your score, risk level and buyer package appear here once a plot has a location.</p>
          </div>
        ) : (
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="border border-[var(--hairline)] p-3">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">FIELD SCORE</p>
            <p className="mt-1 font-mono text-2xl font-semibold" style={{ color: complianceScore >= 70 ? GREEN : SAGE }}>
              <CountUp value={complianceScore} />
            </p>
            <ProgressBar value={complianceScore} color={complianceScore >= 70 ? GREEN : SAGE} />
            <StatusPill ok={complianceScore >= 70} label={complianceScore >= 70 ? "ON TRACK" : "ADD EVIDENCE"} />
          </div>
          <div className="border border-[var(--hairline)] p-3">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">RISK LEVEL</p>
            <p className="mt-1 font-mono text-2xl font-semibold" style={{ color: riskColor }}>
              {riskLabel}
            </p>
            <ProgressBar value={0} max={Math.max(1, stats.mapped)} color={SAGE} label="No risk screen yet" />
            <StatusPill ok={false} label="NO RISK DATA" />
          </div>
          <div className="border border-[var(--hairline)] p-3">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">PLOTS MAPPED</p>
            <p className="mt-1 font-mono text-2xl font-semibold" style={{ color: GREEN }}>
              <CountUp value={stats.mapped} />
            </p>
            <ProgressBar value={stats.mapped > 0 ? 100 : 0} color={GREEN} />
            <StatusPill ok={stats.mapped > 0} label={stats.mapped > 0 ? "HAS GEO" : "NEED MAP"} />
          </div>
          <div className="border border-[var(--hairline)] p-3">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">READY FOR BUYER</p>
            <p className="mt-1 font-mono text-2xl font-semibold" style={{ color: complianceReady ? GREEN : SAGE }}>
              {complianceReady ? "YES" : "ALMOST"}
            </p>
            <ProgressBar value={complianceReady ? 100 : 60} color={complianceReady ? GREEN : SAGE} />
            <StatusPill ok={complianceReady} label={complianceReady ? "PACKAGE OK" : "ADD EVIDENCE"} />
          </div>
        </div>
        )}

        <div className="mt-4 border-t border-[var(--hairline)] pt-3">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">NEXT SIMPLE STEP</p>
          <ol className="mt-2 list-decimal space-y-1 pl-4 text-sm text-ink">
            <li>Open Harvest Log → Open Foris Ground (in this app — no download needed).</li>
            <li>Use the map tools to mark your plot center or walk the edges.</li>
            <li>Take a photo of the trees and the boundary. Works offline.</li>
            <li>When you have signal it saves automatically. Check your score here.</li>
          </ol>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownloadProof}
              disabled={downloading}
              className="border px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] disabled:opacity-40"
              style={{ borderColor: GREEN, color: GREEN }}
            >
              {downloading ? "BUILDING PROOF…" : "DOWNLOAD PROOF CARD ↓"}
            </button>
            {onOpenSlug && (
              <button
                type="button"
                onClick={() => onOpenSlug("lot-provenance-share")}
                className="border border-[var(--hairline)] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.12em] text-ink"
              >
                SHARE LOT JOURNEY QR →
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="border border-[var(--hairline)] p-4">
        <p className="caption">BUSINESS METRICS — FLOOR & REALIZED</p>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <div className="flex items-baseline justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
              <span style={{ color: GREEN }}>
                REALIZED {stats.realizedPerLb != null ? `$${stats.realizedPerLb.toFixed(2)}/LB` : "—"}
              </span>
              <span className="text-oxblood">FLOOR ${FLOOR_PER_LB.toFixed(2)}</span>
            </div>
            <div className="relative mt-2 h-4 w-full" style={{ backgroundColor: PARCHMENT }}>
              {stats.realizedPerLb != null && stats.realizedPerLb > 0 ? (
                <>
                  <div className="absolute inset-y-0 left-0" style={{ width: "100%", backgroundColor: GREEN }} />
                  <div
                    className="absolute inset-y-0 w-1 bg-[var(--oxblood)]"
                    style={{ left: `${Math.min(100, (FLOOR_PER_LB / stats.realizedPerLb) * 100)}%` }}
                    title="Floor line"
                  />
                </>
              ) : null}
            </div>
            <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
              {stats.realizedPerLb != null
                ? "WHEN THE MARKET FALLS, THE FLOOR DOES NOT"
                : "NO LEDGERED SETTLEMENTS YET — FLOOR STILL HOLDS"}
            </p>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between font-mono text-sm">
              <span className="text-slate">PENDING SETTLEMENT</span>
              <span className="font-semibold text-ink">
                {stats.pendingUsd != null ? `$${stats.pendingUsd}` : "—"}
              </span>
            </div>
            <div className="flex justify-between font-mono text-sm">
              <span className="text-slate">PLOTS READY</span>
              <span className="font-semibold" style={{ color: GREEN }}>{stats.mapped}</span>
            </div>
            <ProgressBar value={stats.mapped} max={Math.max(5, stats.mapped)} color={GREEN} label="Plots with geo" />
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
              NUMBERS FROM LEDGERED SETTLEMENTS ONLY
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
