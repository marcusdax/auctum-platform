/**
 * /app/funnel — SALES FUNNEL (Phase 1). Persona-aware board over six stages
 * (attract → capture → nurture → convert → retain → referral), counted from
 * tables that already exist (see src/lib/funnel.ts). Read-only in Phase 1:
 * each stage links to the tool that does the work. Signed-out / demo visitors
 * see clearly labelled EXAMPLE DATA. Partner programs and affiliate links
 * arrive in later phases (blueprint Phases 2–3).
 */
import ToolEmpty from "@/components/app/ToolEmpty";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AppScaffold from "@/components/app/AppScaffold";
import { usePersona, TIER_COLORS, TIER_LABELS } from "@/components/app/persona";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { cheapestPlanFor, fmtPlanPrice } from "@/lib/plans";
import {
  EXAMPLE_SOURCE,
  FUNNEL_STAGES,
  PERSONA_TOOLS,
  STAGE_FEATURE,
  STAGE_LABEL,
  stageCounts,
  stepRates,
  weakestStage,
} from "@/lib/funnel";
import type { FunnelSource, FunnelStage } from "@/lib/funnel";
import PartnerPanel from "@/components/billing/PartnerPanel";
import PartnerDirectory from "@/components/funnel/PartnerDirectory";
import { FunnelNotes } from "@/components/oss/FunnelNotes";

async function count(table: string, apply?: (q: any) => any): Promise<number> { // eslint-disable-line @typescript-eslint/no-explicit-any
  let q = supabase.from(table).select("id", { count: "exact", head: true });
  if (apply) q = apply(q);
  const { count: c, error } = await q;
  if (error) throw error;
  return c ?? 0;
}

async function loadLive(): Promise<FunnelSource> {
  const stage = (s: string) => count("crm_contacts", (q) => q.eq("stage", s));
  const [first_visit, regular, advocate, wholesale_lead, subscribers, deliveriesEngaged, loyaltyCards, referralsConverted] = await Promise.all([
    stage("first_visit"),
    stage("regular"),
    stage("advocate"),
    stage("wholesale_lead"),
    count("subscribers", (q) => q.neq("status", "unsubscribed")),
    count("campaign_deliveries", (q) => q.or("opened_at.not.is.null,clicked_at.not.is.null")),
    count("loyalty_cards"),
    count("referral_events", (q) => q.not("converted_at", "is", null)),
  ]);
  return { contactsByStage: { first_visit, regular, advocate, wholesale_lead }, subscribers, deliveriesEngaged, loyaltyCards, referralsConverted };
}

const ZERO_SOURCE: FunnelSource = { contactsByStage: { first_visit: 0, regular: 0, advocate: 0, wholesale_lead: 0 }, subscribers: 0, deliveriesEngaged: 0, loyaltyCards: 0, referralsConverted: 0 };

export default function Funnel() {
  const [tier] = usePersona();
  const [params] = useSearchParams();
  const { session, entitlements, can } = useAuth();
  const accent = TIER_COLORS[tier];
  const member = entitlements.mode === "member" && !!session;
  const [live, setLive] = useState<FunnelSource | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!member) return;
    let off = false;
    loadLive().then((s) => !off && setLive(s)).catch(() => !off && setFailed(true));
    return () => {
      off = true;
    };
  }, [member]);

  // members never see the example numbers — not even while their own counts load (Phase 3)
  const example = !member && !live;
  const counts = useMemo(() => stageCounts(live ?? (member ? ZERO_SOURCE : EXAMPLE_SOURCE)), [live, member]);
  const empty = member && !!live && FUNNEL_STAGES.every((s) => counts[s] === 0);
  const rates = stepRates(counts);
  const weak = weakestStage(counts);
  const focus = (FUNNEL_STAGES as readonly string[]).includes(params.get("stage") ?? "") ? (params.get("stage") as FunnelStage) : null;
  const max = Math.max(1, ...FUNNEL_STAGES.map((s) => counts[s]));
  const tools = PERSONA_TOOLS[tier];

  return (
    <AppScaffold primitive="funnel">
      <main className="mx-auto max-w-[1100px] px-4 pb-16 pt-16 md:px-12">
        <p className="caption" style={{ color: accent }}>SALES FUNNEL · {TIER_LABELS[tier]}</p>
        <h1 className="mt-2 font-display text-3xl text-ink md:text-4xl">Attract → capture → nurture → convert → retain → referral</h1>
        <p className="mt-3 max-w-2xl text-slate">One board over the tools you already use. Counts come from your CRM, subscribers, campaigns, loyalty cards and referrals.</p>

        {example && (
          <p data-testid="funnel-example" className="mt-6 border border-dashed border-[var(--hairline)] px-4 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            EXAMPLE DATA — {failed ? "LIVE COUNTS COULD NOT BE READ" : "NOT YOUR CUSTOMERS"} ·{" "}
            {!member && (
              <Link to="/account?mode=signup" className="text-oxblood underline underline-offset-2">
                SIGN IN TO SEE YOUR FUNNEL
              </Link>
            )}
          </p>
        )}

        {member && !live && !failed && <div className="mt-6"><ToolEmpty loading what="" action="" /></div>}
        {member && failed && <p className="mt-6 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">LIVE COUNTS COULD NOT BE READ — TRY AGAIN SHORTLY.</p>}
        {empty && (
          <div className="mt-6">
            <ToolEmpty
              what="Your funnel fills in as you use the tools below — add customers, collect subscribers, run a loyalty card. Every count is your own data."
              action="Add your first customer"
              to={tier === "farmer" ? "/app/biz?tool=buyers-crm" : tier === "roaster" ? "/app/biz?tool=roaster-customer-feed" : "/app/biz?tool=customer-feed"}
            />
          </div>
        )}

        {/* stage strip */}
        <section aria-label="Funnel stages" className="mt-8 grid grid-cols-2 gap-px border border-[var(--hairline)] bg-[var(--hairline)] md:grid-cols-6">
          {FUNNEL_STAGES.map((s) => (
            <div key={s} className="bg-[var(--parchment)] p-4" style={focus === s ? { outline: `2px solid ${accent}`, outlineOffset: -2 } : undefined}>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate">{STAGE_LABEL[s]}</p>
              <p className="mt-2 font-display text-3xl text-ink">{counts[s]}</p>
              <div className="mt-2 h-1 w-full bg-[var(--parchment-deep)]">
                <div className="h-1" style={{ width: `${(counts[s] / max) * 100}%`, backgroundColor: accent }} />
              </div>
              <p className="mt-2 font-mono text-[10px] text-slate">{rates[s] === null ? "—" : `${Math.round((rates[s] as number) * 100)}% of previous`}</p>
            </div>
          ))}
        </section>

        {weak && (
          <p className="mt-6 text-ink">
            <span className="caption mr-2">NEXT BEST ACTION</span>
            Your thinnest step is <strong>{STAGE_LABEL[weak]}</strong> — start with {tools.find((t) => t.stage === weak)?.title}.
          </p>
        )}

        {/* per-stage tools for this persona */}
        <section className="mt-10">
          <p className="caption mb-3">TOOLS BY STAGE</p>
          <div className="grid gap-px border border-[var(--hairline)] bg-[var(--hairline)] md:grid-cols-2">
            {tools.map((t) => {
              const feature = STAGE_FEATURE[t.stage];
              const open = can(feature);
              const plan = open ? undefined : cheapestPlanFor(feature, tier);
              return (
                <div key={t.stage} className="flex items-start justify-between gap-4 bg-[var(--parchment)] p-4">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.18em]" style={{ color: accent }}>{STAGE_LABEL[t.stage]}</p>
                    <p className="mt-1 text-ink">{t.title}</p>
                    <p className="text-sm text-slate">{t.detail}</p>
                  </div>
                  {open ? (
                    <Link to={t.to} className="shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-oxblood underline underline-offset-2">OPEN</Link>
                  ) : (
                    <Link to="/pricing" className="shrink-0 font-mono text-[10px] uppercase tracking-[0.14em] text-slate underline underline-offset-2">
                      {plan ? `${plan.name} · ${fmtPlanPrice(plan)}` : "SEE PLANS"}
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="mt-10" aria-label="Referral stage — AUCTUM referrals">
          <p className="caption mb-3">REFERRAL · AUCTUM PARTNER LINK</p>
          <PartnerPanel compact />
          <FunnelNotes />
        </section>

        <section className="mt-10" aria-label="Referral stage — Partner Directory">
          <p className="caption mb-3">REFERRAL · PARTNER DIRECTORY</p>
          <PartnerDirectory persona={tier} accent={accent} />
        </section>
      </main>
    </AppScaffold>
  );
}
