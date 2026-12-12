/**
 * FOLIO 07 — THE DESK. `/app/biz`
 * The signature screen: the Inheritance Layer stacked above native tools,
 * the full locked tool registry (16/10/14), order-pipeline drawer,
 * margin-dashboard full canvas, and the Expand Tier path.
 * Consumers never see this page.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import AppSurface, { CountUp, Drawer, FullCanvas, Modal, WordReveal } from "@/components/primitives/chrome";
import {
  TIER_COLOR,
  TIER_LABEL,
  usePersona,
  useTools,
  useMarketData,
} from "@/components/primitives/data";
import type { DeskTool, PersonaTier } from "@/components/primitives/data";
import WaxSeal from "@/components/WaxSeal";
import GhostButton from "@/components/GhostButton";
import FieldPairingDrawer from "@/components/field-pairing/FieldPairingDrawer";
import {
  HarvestLogTool,
  PlotMapTool,
  RecipeVersioningTool,
  OrderPipelineTool,
  MarginDashboardLive,
  LicenseComplianceTool,
  PatternCaption,
  useShopKpis,
  useFarmerKpis,
  useRoasterKpis,
} from "@/components/primitives/biztools";
import { FARMER_TOOLS } from "@/components/primitives/farmertools";
import { ROASTER_TOOLS } from "@/components/primitives/roastertools";
import { SHOP_TOOLS } from "@/components/primitives/shoptools";
import { MISC_TOOLS } from "@/components/primitives/misctools";
import { BUSINESS_TOOLS } from "@/components/business/tools";
import { TOOL_EXTENSIONS } from "@/components/oss/extensions";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { cheapestPlanFor, fmtPlanPrice, paidPlansFor, planByCode } from "@/lib/plans";
import Paywall, { DemoBanner } from "@/components/billing/Paywall";
import { ComplianceDashboard } from "@/components/farmer/ComplianceDashboard";
import { EUDRComplianceCenter } from "@/components/shared/EUDRComplianceCenter";

/* Every expansion tool resolves here — a slug with no entry renders blank,
   so the registry must cover all persona tool slugs. */
const EXPANSION_TOOLS: Record<string, React.FC> = {
  ...FARMER_TOOLS,
  ...ROASTER_TOOLS,
  ...SHOP_TOOLS,
  ...MISC_TOOLS,
  ...BUSINESS_TOOLS,
};

const GREETING: Record<Exclude<PersonaTier, "consumer" | "patron">, string> = {
  farmer: "Grow more, sell higher, learn free.",
  roaster: "Roast with confidence, sell with story.",
  shop: "Buy verified, tell the story, keep the margin.",
};

/** Plan ladder strings, read from the catalog (src/lib/plans.ts) — never typed prices. */
const ladder = (tier: "roaster" | "shop") =>
  "PLANS — " + paidPlansFor(tier).map((p) => `${p.name.replace(/^(Roaster|Shop) /, "").toUpperCase()} ${fmtPlanPrice(p).toUpperCase()}`).join(" · ");
const PLAN: Record<Exclude<PersonaTier, "consumer" | "patron">, string> = {
  farmer: "PLAN — FREE FOREVER",
  roaster: ladder("roaster"),
  shop: ladder("shop"),
};

const NEXT_TIER: Partial<Record<PersonaTier, PersonaTier>> = { farmer: "roaster", roaster: "shop" };

/* ================================================================== */
/* Inheritance pill — page-local: rows open a read-only drawer        */
/* ================================================================== */

function InheritancePill({
  fromTier,
  tools,
  onOpenTool,
  autoExpandOnce = false,
  slideDelay = 0,
}: {
  fromTier: "farmer" | "roaster";
  tools: DeskTool[];
  onOpenTool: (t: DeskTool) => void;
  autoExpandOnce?: boolean;
  slideDelay?: number;
}) {
  const [open, setOpen] = useState(false);
  const [inView, setInView] = useState(false);
  const color = TIER_COLOR[fromTier];

  useEffect(() => {
    const t = setTimeout(() => setInView(true), slideDelay);
    return () => clearTimeout(t);
  }, [slideDelay]);

  // teaching auto-expand: first load per session, 2.5s, then collapse
  useEffect(() => {
    if (!autoExpandOnce) return;
    try {
      if (sessionStorage.getItem("auctum-pill-taught")) return;
      sessionStorage.setItem("auctum-pill-taught", "1");
    } catch {
      /* private mode */
    }
    const open_ = setTimeout(() => setOpen(true), 600);
    const close = setTimeout(() => setOpen(false), 3100);
    return () => {
      clearTimeout(open_);
      clearTimeout(close);
    };
  }, [autoExpandOnce]);

  return (
    <div
      className="transition-all duration-500"
      style={{
        opacity: inView ? 1 : 0,
        transform: inView ? "translateX(0)" : "translateX(-16px)",
        transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)",
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 rounded-full border-[1.5px] px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] transition-colors"
        style={{ borderColor: color, color, backgroundColor: `color-mix(in srgb, ${color} 12%, transparent)` }}
      >
        <span>
          YOU INHERITED {tools.length} {fromTier.toUpperCase()} TOOLS
        </span>
        <span className="whitespace-nowrap">{open ? "CLOSE ↑" : "VIEW THEM →"}</span>
      </button>
      <div
        className="grid transition-[grid-template-rows] duration-[250ms] ease-out"
        style={{ gridTemplateRows: open ? "1fr" : "0fr" }}
      >
        <div className="overflow-hidden">
          <ul
            className="mt-2 divide-y divide-[var(--hairline)] border border-[var(--hairline)]"
            style={{ backgroundColor: `color-mix(in srgb, ${color} 6%, transparent)` }}
          >
            {tools.map((t, i) => (
              <li key={t.slug}>
                <button
                  type="button"
                  onClick={() => onOpenTool(t)}
                  className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors hover:bg-[var(--parchment-deep)]"
                  style={{ transitionDelay: `${i * 50}ms` }}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="h-1.5 w-1.5 shrink-0" style={{ backgroundColor: color }} aria-hidden="true" />
                    <span className="font-mono text-xs text-ink">{t.slug}</span>
                    <span className="hidden truncate font-display text-sm text-slate sm:inline">— {t.name}</span>
                  </span>
                  <span className="whitespace-nowrap font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
                    INHERITED ≠ OWNED
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
            READ-ONLY UNTIL YOU EXPAND · VALUE COMPOUNDS, IT DOESN'T REPLACE
          </p>
        </div>
      </div>
    </div>
  );
}

/* ================================================================== */
/* KPI strip                                                           */
/* ================================================================== */

function Kpi({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="border border-[var(--hairline)] px-4 py-3">
      <p className="caption">{label}</p>
      <p className="mt-1 font-mono text-xl font-semibold text-ink md:text-2xl">{children}</p>
    </div>
  );
}

function KpiStrip({ tier }: { tier: Exclude<PersonaTier, "consumer"> }) {
  if (tier === "farmer") return <FarmerKpiStrip />;
  if (tier === "roaster") return <RoasterKpiStrip />;
  return <ShopKpiStrip />;
}

/** Farmer KPIs read live from this account's own farmer_payouts and orders on their own
 *  listings. FLOOR HELD is the one platform-wide constant (every farmer's $3.00/lb guarantee),
 *  not account data, so it never needs to load. */
function FarmerKpiStrip() {
  const { moreYoyPerKg, floorPerLb, pendingUsd } = useFarmerKpis();
  return (
    <div className="mt-8 grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-3">
      <Kpi label="MORE/KG YOY">
        {moreYoyPerKg != null ? (
          <>
            {moreYoyPerKg < 0 ? "-$" : "$"}
            <CountUp value={Math.abs(moreYoyPerKg)} decimals={2} />
          </>
        ) : (
          "—"
        )}
      </Kpi>
      <Kpi label="FLOOR HELD">
        $<CountUp value={floorPerLb} decimals={2} />
      </Kpi>
      <Kpi label="PENDING SETTLEMENT">
        {pendingUsd != null ? (
          <>
            $<CountUp value={pendingUsd} />
          </>
        ) : (
          "—"
        )}
      </Kpi>
    </div>
  );
}

/** Roaster KPIs read live from orders against listings this account created (group-buys, custom
 *  lots). AVG MARGIN is left off rather than faked — there's no real per-roaster margin table
 *  (roasted-product cost vs. sell price) behind this app yet. */
function RoasterKpiStrip() {
  const { openOrders, pipelineUsd, avgMarginPct } = useRoasterKpis();
  return (
    <div className="mt-8 grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-3">
      <Kpi label="OPEN ORDERS">{openOrders != null ? <CountUp value={openOrders} /> : "—"}</Kpi>
      <Kpi label="PIPELINE">
        {pipelineUsd != null ? (
          <>
            $<CountUp value={pipelineUsd} />
          </>
        ) : (
          "—"
        )}
      </Kpi>
      <Kpi label="AVG MARGIN">
        {avgMarginPct != null ? (
          <>
            <CountUp value={avgMarginPct} decimals={1} />%
          </>
        ) : (
          "—"
        )}
      </Kpi>
    </div>
  );
}

/** Shop KPIs read live from menu_items/pos_sales/scan_events — no literal numbers here. */
function ShopKpiStrip() {
  const { marginPct, skusLive, qrScansToday } = useShopKpis();
  return (
    <div className="mt-8 grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-3">
      <Kpi label="MARGIN PER SKU">
        {marginPct != null ? (
          <>
            <CountUp value={marginPct} />%
          </>
        ) : (
          "—"
        )}
      </Kpi>
      <Kpi label="SKUS LIVE">{skusLive != null ? <CountUp value={skusLive} /> : "—"}</Kpi>
      <Kpi label="QR SCANS — TODAY">{qrScansToday != null ? <CountUp value={qrScansToday} /> : "—"}</Kpi>
    </div>
  );
}

/* ================================================================== */
/* Tool card + grid (S3)                                               */
/* ================================================================== */

function ToolCard({
  tool,
  accent,
  index,
  onOpen,
  lockedBy = null,
}: {
  tool: DeskTool;
  accent: string;
  index: number;
  onOpen: (t: DeskTool) => void;
  /** name of the cheapest plan that unlocks this tool, when the member lacks it */
  lockedBy?: string | null;
}) {
  const [dealt, setDealt] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDealt(true), 80 + index * 50);
    return () => clearTimeout(t);
  }, [index]);
  return (
    <button
      type="button"
      onClick={() => onOpen(tool)}
      className="bg-fabric-parchment group relative overflow-hidden border border-[var(--hairline)] p-4 text-left transition-all duration-300 hover:-translate-y-0.5"
      style={{
        opacity: dealt ? 1 : 0,
        transform: dealt ? "rotate(0deg)" : `rotate(${index % 2 === 0 ? -1 : 1}deg) translateY(12px)`,
        transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)",
      }}
    >
      <span
        className="absolute inset-x-0 top-0 h-0.5 transition-opacity group-hover:opacity-100"
        style={{ backgroundColor: accent, opacity: 0.65 }}
        aria-hidden="true"
      />
      <p className="mt-1 font-mono text-[10px] tracking-[0.08em] text-slate">{tool.slug}</p>
      <h3 className="mt-1 font-display text-xl leading-tight text-ink">{tool.name}</h3>
      <p className="mt-1 text-sm leading-snug text-slate">{tool.desc}</p>
      <p className="mt-3 flex items-center justify-between font-mono text-[10px] font-medium uppercase tracking-[0.14em]">
        <span style={{ color: accent }} className="transition-transform duration-200 group-hover:translate-x-1">
          {lockedBy ? `UNLOCK WITH ${lockedBy.toUpperCase()} →` : "OPEN →"}
        </span>
        {tool.tag && (
          <span className="border border-[var(--hairline)] px-1.5 py-0.5 text-[9px] text-slate">{tool.tag}</span>
        )}
      </p>
    </button>
  );
}

/* ================================================================== */
/* Functional tool routing (S4/S5 live in biztools.tsx)                 */
/* ================================================================== */

function BaseToolBody({ slug, accent }: { slug: string; accent: string }) {
  switch (slug) {
    case "harvest-log":
      return <HarvestLogTool accent={accent} />;
    case "plot-map":
    case "agronomy-scorecard":
      return <PlotMapTool accent={accent} />;
    case "recipe-versioning":
      return <RecipeVersioningTool accent={accent} />;
    case "order-pipeline":
      return <OrderPipelineTool accent={accent} />;
    case "compliance-license":
      return <LicenseComplianceTool accent={accent} />;
    default: {
      const ExpansionTool = EXPANSION_TOOLS[slug];
      return ExpansionTool ? <ExpansionTool /> : null;
    }
  }
}

/** Base tool, wrapped in its OSS-pattern sub-tabs where the registry extends it. */
function FunctionalToolBody({ slug, accent }: { slug: string; accent: string }) {
  const base = BaseToolBody({ slug, accent });
  const ext = TOOL_EXTENSIONS[slug];
  if (!base) return null;
  return ext ? <>{ext({ accent, base })}</> : base;
}

/* ================================================================== */
/* Generic + read-only tool drawer                                     */
/* ================================================================== */

function ToolDrawerBody({ tool, readOnly }: { tool: DeskTool; readOnly: boolean }) {
  return (
    <div>
      <h3 className="font-display text-2xl text-ink">{tool.name}</h3>
      <p className="mt-1 text-sm text-slate">{tool.desc}</p>
      <dl className="mt-5 border-y border-[var(--hairline)]">
        {[
          ["REGISTRY SLUG", tool.slug],
          ["OWNER TIER", tool.ownerTier.toUpperCase()],
          ["DATA SOURCE", "SUPABASE — LEDGERED ENTRIES ONLY"],
        ].map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-3 border-b border-dotted border-[var(--hairline)] py-2 last:border-b-0">
            <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate">{k}</dt>
            <dd className="text-right font-mono text-xs text-ink">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5 flex gap-3">
        <button
          type="button"
          disabled={readOnly}
          className="ghost-btn ghost-btn-light disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span>OPERATE</span>
          <span className="ghost-arrow">→</span>
        </button>
      </div>
      {readOnly && (
        <p className="mt-3 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-oxblood">
          READ-ONLY — EXPAND YOUR TIER TO OPERATE THIS TOOL
        </p>
      )}
      <PatternCaption toolSlug={tool.slug} className="mt-6" />
    </div>
  );
}

/* ================================================================== */
/* Main page                                                           */
/* ================================================================== */

export default function Biz() {
  const [tierRaw, setTier] = usePersona();
  const isPatron = tierRaw === "patron";
  const tier = isPatron ? "consumer" : tierRaw;
  const tools = useTools();
  const market = useMarketData();
  const [openTool, setOpenTool] = useState<DeskTool | null>(null);
  const [readOnlyTool, setReadOnlyTool] = useState<DeskTool | null>(null);
  const [marginOpen, setMarginOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  // `/` focuses the tool search field
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const nativeTools: DeskTool[] = useMemo(
    () => (tier === "consumer" ? [] : tools[tier]),
    [tier, tools]
  );
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return nativeTools;
    return nativeTools.filter((t) => t.slug.includes(q) || t.name.toLowerCase().includes(q));
  }, [nativeTools, query]);

  const { can, entitlements } = useAuth();
  const lockedPlan = (slug: string) => (can(`tool:${slug}`) ? null : cheapestPlanFor(`tool:${slug}`, tier) ?? null);
  const currentPlanName = entitlements.subscription?.plan_code ? planByCode(entitlements.subscription.plan_code)?.name : null;

  const handleOpenTool = (t: DeskTool) => {
    // locked tools open the drawer, which shows the paywall instead of the tool
    if (t.slug === "margin-dashboard" && can("tool:margin-dashboard")) setMarginOpen(true);
    else setOpenTool(t);
  };

  // deep link: /app/biz?tier=roaster&tool=lot-verify&tab=intake-qc opens that tool (and sub-tab)
  const [params, setParams] = useSearchParams();
  const deepTool = params.get("tool");
  // Google OAuth returns to the bare /app/biz redirect URI: route it into the review tool's sync tab
  useEffect(() => {
    if (params.get("state") !== "google-reviews" || !params.get("code") || deepTool) return;
    const next = new URLSearchParams(params);
    next.set("tier", "shop");
    next.set("tool", "review-aggregation");
    next.set("tab", "google-sync-widget");
    setParams(next, { replace: true });
  }, [params, deepTool, setParams]);
  useEffect(() => {
    if (!deepTool) return;
    const t = nativeTools.find((x) => x.slug === deepTool);
    if (!t) return;
    const id = setTimeout(() => handleOpenTool(t), 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deepTool, nativeTools]);

  return (
    <AppSurface folio="07" section="THE DESK" pillar="biz" tier={tier} onTier={setTier}>
      {isPatron ? (
        <div className="bg-fabric-parchment flex min-h-[50dvh] flex-col items-start justify-center border border-[var(--hairline)] p-8 md:p-16">
          <p className="kicker" style={{ color: TIER_COLOR.patron }}>
            PATRON ACCESS — PRIVATE COMMISSIONS
          </p>
          <hr className="rule mt-4 w-full" />
          <h1 className="statement mt-8 text-4xl text-ink md:text-5xl">
            Patrons commission single Foundry lots, rather than running retail tools.
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate">
            Open your provenance dossiers and active commissions in Market, or customize private lot cards in Patron Atelier.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <GhostButton to="/app/market?tab=commissions" accent={TIER_COLOR.patron}>
              OPEN COMMISSIONS →
            </GhostButton>
            <GhostButton to="/app/studio" accent={TIER_COLOR.patron}>
              OPEN PATRON ATELIER
            </GhostButton>
          </div>
        </div>
      ) : tier === "consumer" ? (
        /* S0 — Consumers never see Biz tools */
        <div className="bg-fabric-parchment flex min-h-[50dvh] flex-col items-start justify-center border border-[var(--hairline)] p-8 md:p-16">
          <p className="kicker" style={{ color: TIER_COLOR.consumer }}>
            BIZ — DISABLED
          </p>
          <hr className="rule mt-4 w-full" />
          <h1 className="statement mt-8 text-4xl text-ink md:text-5xl">Consumers inherit transparency, not tools.</h1>
          <p className="mt-4 font-mono text-xs uppercase tracking-[0.14em] text-slate">
            CONSUMERS INHERIT TRANSPARENCY, NOT TOOLS.
          </p>
          <div className="mt-8">
            <GhostButton to="/trust" accent={TIER_COLOR.consumer}>
              GO TO TRUST — YOUR HOME
            </GhostButton>
          </div>
        </div>
      ) : (
        <>
          {entitlements.mode === "demo" && <DemoBanner />}
          {/* S1 — header */}
          <header>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <p className="kicker" style={{ color: TIER_COLOR[tier] }}>
                BIZ — {TIER_LABEL[tier]} DESK
              </p>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                <FieldPairingDrawer
                  deskPersona={tier === "farmer" ? "farmer" : "roaster"}
                  triggerLabel="PAIR FIELD HANDSET"
                  triggerClassName="inline-flex items-center gap-1.5 border border-[var(--status-verified)] px-2.5 py-1 text-ink hover:bg-[var(--parchment-deep)]"
                />
                <Link
                  to="/app/steward"
                  className="border border-[var(--c-steward)] px-2.5 py-1 text-[var(--c-steward)] hover:bg-[var(--parchment-deep)]"
                >
                  DOOR 06 — THE STEWARD →
                </Link>
                <p>
                  {entitlements.mode === "member" ? (currentPlanName ? `PLAN — ${currentPlanName.toUpperCase()}` : tier === "farmer" ? PLAN.farmer : "NO PLAN YET") : PLAN[tier]}
                  {tier !== "farmer" && (
                    <Link to="/account" className="ml-2 text-oxblood underline">
                      · {entitlements.mode === "demo" ? "SIGN IN" : "MANAGE"} →
                    </Link>
                  )}
                </p>
              </div>
            </div>
            <hr className="rule mt-4" />
            <h1 className="statement mt-8 text-[40px] leading-tight text-ink">
              <WordReveal text={GREETING[tier]} key={tier} />
            </h1>
            <KpiStrip tier={tier} />
          </header>

          {/* S7 — compliance + business metrics dashboard, above the tool grid */}
          {tier === "farmer" && (
            <ComplianceDashboard
              onOpenSlug={(slug) => {
                const t = nativeTools.find((x) => x.slug === slug);
                if (t) handleOpenTool(t);
              }}
            />
          )}
          <EUDRComplianceCenter
            tier={tier}
            accent={TIER_COLOR[tier]}
            onOpenSlug={(slug) => {
              const t = nativeTools.find((x) => x.slug === slug);
              if (t) handleOpenTool(t);
            }}
          />

          {/* S2 — the Inheritance Layer: serial position, above native tools */}
          <section className="mt-10" aria-label="Inheritance layer">
            {tier === "farmer" && (
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate">
                YOU ARE THE BASE OF THE STACK — EVERYTHING BELOW INHERITS FROM YOU.
              </p>
            )}
            {tier === "roaster" && (
              <InheritancePill
                fromTier="farmer"
                tools={tools.farmer}
                onOpenTool={setReadOnlyTool}
                autoExpandOnce
              />
            )}
            {tier === "shop" && (
              <div className="space-y-2">
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate">
                  {tools.farmer.length + tools.roaster.length} TOOLS INHERITED FROM FARMERS &amp; ROASTERS
                </p>
                <InheritancePill fromTier="farmer" tools={tools.farmer} onOpenTool={setReadOnlyTool} autoExpandOnce slideDelay={0} />
                <InheritancePill fromTier="roaster" tools={tools.roaster} onOpenTool={setReadOnlyTool} slideDelay={150} />
              </div>
            )}
          </section>

          {/* S3 — native tool grid */}
          <section className="mt-8" aria-label="Native tools">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="caption">
                NATIVE — {nativeTools.length} {TIER_LABEL[tier]} TOOLS
              </p>
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="FILTER TOOLS — /"
                className="w-56 border border-[var(--hairline)] bg-burlap-input px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.12em] text-ink placeholder:text-slate focus:outline-none"
                style={{ caretColor: TIER_COLOR[tier] }}
              />
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((t, i) => (
                <ToolCard key={t.slug} tool={t} accent={TIER_COLOR[tier]} index={i} onOpen={handleOpenTool} lockedBy={lockedPlan(t.slug)?.name ?? null} />
              ))}
            </div>
            {filtered.length === 0 && (
              <p className="mt-4 font-mono text-xs uppercase tracking-[0.14em] text-slate">
                NO TOOL MATCHES — THE REGISTRY IS LOCKED AT {nativeTools.length}.
              </p>
            )}
            {tier === "roaster" && (
              <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
                COMPLIANCE-LICENSE CARRIES A DISTILLER ONLY TAG — HIDDEN FOR PURE ROASTERS.
              </p>
            )}
          </section>

          {/* S3b — Cloud AI & MASTERNEX bridge */}
          <section className="bg-fabric-deep mt-8 flex flex-wrap items-center justify-between gap-4 border border-[var(--hairline)] px-4 py-3" aria-label="Cloud AI and scientific engines">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink">
              K-DENSE WORKFLOWS · MASTERNEX ATTRIBUTION · SENTINEL-2 NDVI · GEMINI EUDR GATE
            </p>
            <div className="flex flex-wrap gap-3 font-mono text-[10px] font-semibold uppercase tracking-[0.12em]">
              <Link to="/cloud" className="text-oxblood underline underline-offset-2">
                OPEN CLOUD WORKBENCH →
              </Link>
              <Link to="/app/funnel" className="text-ink underline underline-offset-2">
                SALES FUNNEL BOARD →
              </Link>
            </div>
          </section>

          {/* S6 — the upgrade path */}
          {NEXT_TIER[tier] && (
            <section className="bg-fabric-deep mt-10 border border-[var(--hairline)] p-6 md:p-8">
              <div className="flex flex-wrap items-center justify-between gap-6">
                <h2 className="font-display text-3xl italic text-ink">Expand the desk.</h2>
                <p className="max-w-xl font-mono text-[10px] uppercase leading-relaxed tracking-[0.12em] text-slate">
                  EXPAND TO {TIER_LABEL[NEXT_TIER[tier]!]} → — KEEPS YOUR{" "}
                  {tier === "farmer" ? "HARVEST LOGS" : "RECIPES"}, YOUR TOOLS, YOUR TRUST PROFILE. ONE ACCOUNT. THE
                  LEDGER DOES NOT BELIEVE IN STARTING OVER.
                </p>
                <GhostButton accent={TIER_COLOR[tier]} onClick={() => setUpgradeOpen(true)}>
                  EXPAND
                </GhostButton>
              </div>
            </section>
          )}
        </>
      )}

      {/* S4 — order-pipeline drawer (depth example A) / generic tool shell */}
      <Drawer
        open={openTool !== null}
        onClose={() => setOpenTool(null)}
        kicker={`TOOL — ${openTool?.name ?? ""}`}
        accent={TIER_COLOR[tier]}
      >
        {openTool &&
          (!can(`tool:${openTool.slug}`) ? (
            <Paywall feature={`tool:${openTool.slug}`} tier={tier} title={openTool.name} accent={TIER_COLOR[tier]} />
          ) : BaseToolBody({ slug: openTool.slug, accent: TIER_COLOR[tier] }) !== null ? (
            <FunctionalToolBody slug={openTool.slug} accent={TIER_COLOR[tier]} />
          ) : (
            <ToolDrawerBody tool={openTool} readOnly={false} />
          ))}
      </Drawer>

      {/* inherited tool — interactive read-only audit drawer */}
      <Drawer
        open={readOnlyTool !== null}
        onClose={() => setReadOnlyTool(null)}
        kicker={`INHERITED AUDIT — ${readOnlyTool?.name ?? ""}`}
        accent={readOnlyTool ? TIER_COLOR[readOnlyTool.ownerTier] : undefined}
      >
        {readOnlyTool && (
          <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border border-[var(--hairline)] bg-fabric-deep px-3 py-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                INHERITED FROM {TIER_LABEL[readOnlyTool.ownerTier]} LAYER · READ-ONLY PROVENANCE AUDIT
              </p>
              <Link
                to="/cloud"
                className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-oxblood underline underline-offset-2"
              >
                OPEN IN GCP AI WORKBENCH →
              </Link>
            </div>
            {BaseToolBody({ slug: readOnlyTool.slug, accent: TIER_COLOR[readOnlyTool.ownerTier] }) !== null ? (
              <div className="opacity-95">
                <FunctionalToolBody slug={readOnlyTool.slug} accent={TIER_COLOR[readOnlyTool.ownerTier]} />
              </div>
            ) : (
              <ToolDrawerBody tool={readOnlyTool} readOnly />
            )}
          </div>
        )}
      </Drawer>

      {/* S5 — margin dashboard (depth example B): dashboards take the desk */}
      <FullCanvas
        open={marginOpen}
        onClose={() => setMarginOpen(false)}
        kicker="TOOL — MARGIN DASHBOARD"
        accent={TIER_COLOR[tier]}
      >
        <MarginDashboardLive
          accent={TIER_COLOR[tier]}
          verifyFor={(lotId) => {
            const lot = market.lots.find((l) => l.id === lotId);
            return !!lot && lot.badges.length === 5 && lot.badges.every((b) => b.status === "verified");
          }}
        />
      </FullCanvas>

      {/* S6 — expand-tier confirmation modal */}
      <Modal open={upgradeOpen} onClose={() => setUpgradeOpen(false)} label="Expand tier">
        <div className="flex flex-col items-center text-center">
          <WaxSeal variant="light" size={72} />
          <h3 className="statement mt-4 text-3xl text-ink">One account. Nothing left behind.</h3>
          <p className="mt-3 font-mono text-[11px] uppercase leading-relaxed tracking-[0.12em] text-slate">
            14 LEDGER ENTRIES · {nativeTools.length} TOOLS · TRUST PROFILE 4.9★
          </p>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
            CARRIES OVER TO {NEXT_TIER[tier] ? TIER_LABEL[NEXT_TIER[tier]!] : ""} — THE STACK ACCUMULATES.
          </p>
          <div className="mt-6 flex gap-3">
            <GhostButton
              accent={TIER_COLOR[tier]}
              onClick={() => {
                const next = NEXT_TIER[tier];
                setUpgradeOpen(false);
                if (next) setTier(next);
              }}
            >
              CONFIRM EXPAND
            </GhostButton>
            <GhostButton onClick={() => setUpgradeOpen(false)}>NOT YET</GhostButton>
          </div>
        </div>
      </Modal>
    </AppSurface>
  );
}
