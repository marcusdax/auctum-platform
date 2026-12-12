/**
 * Phase 3 — Shop: Customer Insights & Sentiment Analytics.
 * Aggregates live reviews by theme (service / origin / quality) and optionally
 * streams a weekly K-Dense retention & sentiment brief logged under EU AI Act Art. 12.
 */
import { useEffect, useMemo, useState } from "react";
import type { FC } from "react";
import { fetchReviews } from "@/lib/supabase";
import type { Review } from "@/lib/fallback-data";
import { useKDenseStream } from "@/hooks/useKDenseStream";
import { AIAuditBadge } from "@/components/shared/AIAuditBadge";
import { AIHumanOverride } from "@/components/shared/AIHumanOverride";
import { fnv32Hex } from "@/lib/eudr";

export const CustomerInsightsTool: FC = () => {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const kdense = useKDenseStream({
    skill: "coffee-omni-expert",
    toolSlug: "customer-insights",
    personaTier: "shop",
  });

  useEffect(() => {
    fetchReviews().then((rows) => {
      setReviews(rows);
      setLoading(false);
    });
  }, []);

  const summary = useMemo(() => {
    const count = reviews.length;
    const avg = count > 0 ? reviews.reduce((a, r) => a + r.rating, 0) / count : 0;
    const themes = { origin: 0, quality: 0, service: 0 };
    for (const r of reviews) {
      const b = r.body.toLowerCase();
      if (/origin|farm|trace|lot|ethiopia|vietnam|roast/.test(b)) themes.origin++;
      if (/cup|flavor|taste|sweet|acid|balance|espresso|pour/.test(b)) themes.quality++;
      if (/staff|barista|service|fast|friendly|warm|wait/.test(b)) themes.service++;
    }
    return { count, avg: Math.round(avg * 100) / 100, themes };
  }, [reviews]);

  const handleAnalyze = () => {
    const sample = reviews.slice(0, 12).map((r) => `[${r.rating}/5] ${r.body}`).join("\n");
    void kdense.send(
      `Analyze these ${reviews.length} customer reviews (avg ${summary.avg}/5). Group key themes (service, origin transparency, cup quality), flag any churn risk signals, and give 3 concrete weekly shop actions.\n\n${sample}`,
      { review_count: summary.count, avg_rating: summary.avg },
    );
  };

  return (
    <div className="space-y-4 p-4 font-mono text-xs text-ink">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
        <span className="font-medium uppercase tracking-[0.14em] text-[var(--c-shop)]">
          CUSTOMER INSIGHTS &amp; SENTIMENT
        </span>
        {kdense.streaming ? (
          <AIAuditBadge status="pending" />
        ) : kdense.auditReceiptId ? (
          <AIAuditBadge status="logged" receiptId={kdense.auditReceiptId} />
        ) : null}
      </div>

      {loading ? (
        <div className="text-[9px] uppercase tracking-[0.14em] text-slate">LOADING REVIEWS…</div>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="border border-[var(--hairline)] p-2">
            <div className="text-[8px] uppercase tracking-[0.14em] text-slate">REVIEWS</div>
            <div className="mt-0.5 text-base font-semibold">{summary.count}</div>
          </div>
          <div className="border border-[var(--hairline)] p-2">
            <div className="text-[8px] uppercase tracking-[0.14em] text-slate">AVG RATING</div>
            <div className="mt-0.5 text-base font-semibold text-[var(--c-shop)]">
              {summary.count > 0 ? `${summary.avg.toFixed(2)} / 5` : "—"}
            </div>
          </div>
          <div className="border border-[var(--hairline)] p-2">
            <div className="text-[8px] uppercase tracking-[0.14em] text-slate">ORIGIN MENTIONS</div>
            <div className="mt-0.5 text-base font-semibold">{summary.themes.origin}</div>
          </div>
          <div className="border border-[var(--hairline)] p-2">
            <div className="text-[8px] uppercase tracking-[0.14em] text-slate">QUALITY / SERVICE</div>
            <div className="mt-0.5 text-base font-semibold">
              {summary.themes.quality} / {summary.themes.service}
            </div>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={handleAnalyze}
        disabled={kdense.streaming || reviews.length === 0}
        className="border px-3 py-1 text-[9px] uppercase tracking-[0.12em] disabled:opacity-40"
        style={{ borderColor: "var(--c-shop)", color: "var(--c-shop)" }}
      >
        {kdense.streaming ? "ANALYZING…" : "GENERATE WEEKLY INSIGHTS REPORT →"}
      </button>

      {kdense.error && (
        <div className="border border-[var(--hairline)] p-3 text-[9px] text-slate">
          K-Dense insights endpoint is not switched on yet ({kdense.error}). Live review theme counts above remain active.
        </div>
      )}

      {kdense.text && (
        <div className="space-y-3 border border-[var(--hairline)] p-3">
          <div className="whitespace-pre-wrap text-[11px] leading-relaxed">{kdense.text}</div>
          {!kdense.streaming && (
            <AIHumanOverride
              toolSlug="customer-insights"
              personaTier="shop"
              model="k-dense-byok"
              promptHash={fnv32Hex(`reviews:${summary.count}:${summary.avg}`)}
              responseHash={fnv32Hex(kdense.text)}
              provenanceToken={kdense.provenanceToken}
              decisionContext={{ review_count: summary.count, avg_rating: summary.avg }}
              accent="var(--c-shop)"
            />
          )}
        </div>
      )}
    </div>
  );
};
