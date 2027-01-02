/**
 * FOLIO 07 — THE UNIFIED DESK. `/app/biz` (and `/biz` public preview)
 * Organizes all 8 Platform Desks (Farmer, Collector, Roaster, The Steward, Warehouse, Shop, Cupper, Patron),
 * the Pinned Top Shared Cross-Chain Spine (5 pillars + 14 Cloud AI engines),
 * the Inheritance Layer, and 4 functional clusters per B2B tier (56 tools).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import AppSurface, { CountUp, Drawer, FullCanvas, Modal, WordReveal } from "@/components/primitives/chrome";
import {
  TIER_COLOR,
  TIER_LABEL,
  useMarketData,
  usePersona,
  useTools,
} from "@/components/primitives/data";
import type { DeskTool, PersonaTier } from "@/components/primitives/data";
import WaxSeal from "@/components/WaxSeal";
import GhostButton from "@/components/GhostButton";
import {
  HarvestLogTool,
  LicenseComplianceTool,
  MarginDashboardLive,
  OrderPipelineTool,
  PatternCaption,
  PlotMapTool,
  RecipeVersioningTool,
  useFarmerKpis,
  useRoasterKpis,
  useShopKpis,
} from "@/components/primitives/biztools";
import { FARMER_TOOLS } from "@/components/primitives/farmertools";
import { ROASTER_TOOLS } from "@/components/primitives/roastertools";
import { SHOP_TOOLS } from "@/components/primitives/shoptools";
import { MISC_TOOLS } from "@/components/primitives/misctools";
import { BUSINESS_TOOLS } from "@/components/business/tools";
import { TOOL_EXTENSIONS } from "@/components/oss/extensions";
import { useAuth } from "@/lib/auth";
import { cheapestPlanFor, fmtPlanPrice, paidPlansFor, planByCode } from "@/lib/plans";
import Paywall, { DemoBanner } from "@/components/billing/Paywall";
import { usePersonaSwitch } from "@/components/app/persona";
import { deskById, useActiveDesk } from "@/lib/personaDesks";
import {
  CONSUMER_DESK_WORKFLOWS,
  PATRON_DESK_WORKFLOWS,
  canOperateDeskAsMember,
  groupToolsByCluster,
  isSharedSpineSlug,
  resolveInitialDesk,
  type B2BTier,
  type DeskTabId,
} from "@/lib/bizArchitecture";
import { DeskSwitcher } from "@/components/biz/DeskSwitcher";
import { DashboardBarista } from "@/components/biz/DashboardBarista";
import { SharedSpine } from "@/components/biz/SharedSpine";
import DeskCloudToolbox from "@/components/biz/DeskCloudToolbox";
import CollectorDesk from "@/pages/CollectorDesk";
import StewardDesk from "@/pages/StewardDesk";
import WarehouseDesk from "@/pages/WarehouseDesk";
import MarketingStudioPro from "@/components/oss/MarketingStudioPro";
import LotSpace from "@/components/oss/LotSpace";

/* Every expansion tool resolves here — a slug with no entry renders blank,
   so the registry must cover all persona tool slugs. */
const EXPANSION_TOOLS: Record<string, React.FC> = {
  ...FARMER_TOOLS,
  ...ROASTER_TOOLS,
  ...SHOP_TOOLS,
  ...MISC_TOOLS,
  ...BUSINESS_TOOLS,
};

const GREETING: Record<B2BTier, string> = {
  farmer: "Grow more, sell higher, learn free.",
  roaster: "Roast with confidence, sell with story.",
  shop: "Buy verified, tell the story, keep the margin.",
};

/** Plan ladder strings, read from the catalog (src/lib/plans.ts) — never typed prices. */
const ladder = (tier: "roaster" | "shop") =>
  "PLANS — " + paidPlansFor(tier).map((p) => `${p.name.replace(/^(Roaster|Shop) /, "").toUpperCase()} ${fmtPlanPrice(p).toUpperCase()}`).join(" · ");
const PLAN: Record<B2BTier, string> = {
  farmer: "PLAN — FREE FOREVER",
  roaster: ladder("roaster"),
  shop: ladder("shop"),
};

const NEXT_TIER: Partial<Record<B2BTier, B2BTier>> = { farmer: "roaster", roaster: "shop" };

/* ================================================================== */
/* Inheritance strip — woven burlap ledger bar (no smooth pills)       */
/* ================================================================== */

function InheritanceStrip({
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
        className="bg-burlap-card flex w-full items-center justify-between gap-3 border-[1.5px] px-4 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.14em] transition-colors"
        style={{ borderColor: color, color, boxShadow: `inset 3px 0 0 ${color}` }}
      >
        <span className="flex items-center gap-2">
          <span className="h-2 w-2 shrink-0" style={{ backgroundColor: color }} aria-hidden="true" />
          YOU INHERITED {tools.length} {fromTier.toUpperCase()} TOOLS
        </span>
        <span className="whitespace-nowrap">{open ? "CLOSE ↑" : "VIEW THEM →"}</span>
      </button>
      <div
        className="grid transition-[grid-template-rows] duration-[250ms] ease-out"
        style={{ gridTemplateRows: open ? "1fr" : "0fr" }}
      >
        <div className="overflow-hidden">
          <ul className="bg-burlap-card mt-2 divide-y divide-[var(--hairline)] border border-[var(--hairline)]">
            {tools.map((t, i) => (
              <li key={t.slug}>
                <button
                  type="button"
                  onClick={() => onOpenTool(t)}
                  className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors hover:bg-fabric-deep"
                  style={{ transitionDelay: `${i * 35}ms` }}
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
            READ-ONLY UNTIL YOU EXPAND · VALUE COMPOUNDS, IT DOESN&apos;T REPLACE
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
    <div className="bg-burlap-card border border-[var(--hairline)] px-4 py-3">
      <p className="caption">{label}</p>
      <p className="mt-1 font-mono text-xl font-semibold text-ink md:text-2xl">{children}</p>
    </div>
  );
}

function KpiStrip({ tier }: { tier: B2BTier }) {
  if (tier === "farmer") return <FarmerKpiStrip />;
  if (tier === "roaster") return <RoasterKpiStrip />;
  return <ShopKpiStrip />;
}

function FarmerKpiStrip() {
  const { moreYoyPerKg, floorPerLb, pendingUsd } = useFarmerKpis();
  return (
    <div className="mt-6 grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-3">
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

function RoasterKpiStrip() {
  const { openOrders, pipelineUsd, avgMarginPct } = useRoasterKpis();
  return (
    <div className="mt-6 grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-3">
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

function ShopKpiStrip() {
  const { marginPct, skusLive, qrScansToday } = useShopKpis();
  return (
    <div className="mt-6 grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-3">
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
/* Tool card                                                           */
/* ================================================================== */

function ToolCard({
  tool,
  accent,
  categoryLabel,
  onOpen,
  lockedBy = null,
}: {
  tool: DeskTool;
  accent: string;
  categoryLabel: string;
  onOpen: (t: DeskTool) => void;
  lockedBy?: string | null;
}) {
  const isShared = isSharedSpineSlug(tool.slug);
  const metaParts = [tool.slug, categoryLabel];
  if (isShared) metaParts.push("SHARED SPINE");
  if (tool.tag) metaParts.push(tool.tag);

  return (
    <motion.button
      layout
      type="button"
      onClick={() => onOpen(tool)}
      initial={{ opacity: 0, scale: 0.96, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.94, y: -6 }}
      transition={{
        layout: { type: "spring", stiffness: 360, damping: 32, mass: 0.8 },
        opacity: { duration: 0.16 },
        scale: { duration: 0.18 },
      }}
      className="bg-burlap-card group relative flex min-h-[148px] flex-col justify-between overflow-hidden border border-[var(--hairline)] p-4 text-left transition-colors hover:border-ink md:p-5"
    >
      <span
        className="absolute inset-x-0 top-0 h-0.5 transition-opacity group-hover:opacity-100"
        style={{ backgroundColor: accent, opacity: 0.72 }}
        aria-hidden="true"
      />
      <div>
        <p className="mt-1 truncate font-mono text-[10px] uppercase tracking-[0.09em] text-slate">
          {metaParts.join(" · ")}
        </p>
        <h3 className="mt-2 font-display text-xl leading-tight text-ink">{tool.name}</h3>
        <p className="mt-1.5 text-sm leading-snug text-slate">{tool.desc}</p>
      </div>
      <p className="mt-4 flex items-center justify-between border-t border-[var(--hairline)] pt-2.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em]">
        <span style={{ color: accent }} className="transition-transform duration-200 group-hover:translate-x-1">
          {lockedBy ? `UNLOCK WITH ${lockedBy.toUpperCase()} →` : "OPEN TOOL →"}
        </span>
      </p>
    </motion.button>
  );
}

/* ================================================================== */
/* Functional tool routing                                             */
/* ================================================================== */

function BaseToolBody({ slug, accent, desk }: { slug: string; accent: string; desk?: DeskTabId }) {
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
    case "marketing-studio-pro":
      return <MarketingStudioPro desk={desk ?? "farmer"} />;
    case "lot-space":
      return <LotSpace desk={desk ?? "farmer"} accent={accent} />;
    default: {
      const ExpansionTool = EXPANSION_TOOLS[slug];
      return ExpansionTool ? <ExpansionTool /> : null;
    }
  }
}

function FunctionalToolBody({ slug, accent, desk }: { slug: string; accent: string; desk?: DeskTabId }) {
  const base = BaseToolBody({ slug, accent, desk });
  const ext = TOOL_EXTENSIONS[slug];
  if (!base) return null;
  return ext ? <>{ext({ accent, base })}</> : base;
}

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
/* Consumer & Patron Non-B2B Desks inside Biz                          */
/* ================================================================== */

function ConsumerCupperDesk() {
  return (
    <section aria-label="Cupper and Drinker Workspace" className="mt-6 space-y-6">
      <div className="bg-burlap-card border border-[var(--hairline)] p-6 md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--hairline)] pb-4">
          <div>
            <p className="kicker" style={{ color: TIER_COLOR.consumer }}>
              DOOR 04 — COFFEE DRINKER &amp; CUPPER DESK
            </p>
            <h1 className="statement mt-2 text-3xl text-ink md:text-4xl">
              Know where it came from, score it blind, verify it real.
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate">
              Scan any retail QR without logging in, score blind cupping samples on the SCA sheet, manage Table Kit outputs, and audit producer pass-through receipts.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <GhostButton to="/app/studio" accent={TIER_COLOR.consumer}>
              OPEN TABLE KIT STUDIO
            </GhostButton>
            <GhostButton to="/trust" accent={TIER_COLOR.consumer}>
              TRUST LEDGER
            </GhostButton>
          </div>
        </div>

        <div className="mt-6 grid gap-3 md:grid-cols-2">
          {CONSUMER_DESK_WORKFLOWS.map((wf) => (
            <div key={wf.id} className="bg-fabric-deep flex flex-col justify-between border border-[var(--hairline)] p-4">
              <div>
                <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em]" style={{ color: TIER_COLOR.consumer }}>
                  {wf.kicker}
                </p>
                <h2 className="mt-1.5 font-display text-xl text-ink">{wf.title}</h2>
                <p className="mt-1 text-sm text-slate">{wf.detail}</p>
              </div>
              <div className="mt-4 border-t border-[var(--hairline)] pt-2.5">
                <Link
                  to={wf.to}
                  className="font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
                  style={{ color: TIER_COLOR.consumer }}
                >
                  {wf.ctaLabel} →
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function PatronCommissionsDesk() {
  return (
    <section aria-label="Patron Commissions Workspace" className="mt-6 space-y-6">
      <div className="bg-fabric-ink border border-[var(--hairline-dark)] p-6 text-[var(--parchment)] md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--hairline-dark)] pb-4">
          <div>
            <p className="kicker" style={{ color: "#E8D19A" }}>
              DOOR 05 — PATRON COMMISSIONS DESK
            </p>
            <h1 className="statement mt-2 text-3xl text-[var(--parchment)] md:text-4xl">
              Commission a Foundry lot. Track farm-to-cup milestones.
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#c9c0b0]">
              Follow active House, Semi, and De Novo research commissions, review independent CQI panel clearances, and mint provenance cards inside Patron Atelier.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <GhostButton to="/app/market?tab=commissions" variant="dark">
              ACTIVE COMMISSIONS
            </GhostButton>
            <GhostButton to="/app/studio" variant="dark">
              OPEN PATRON ATELIER
            </GhostButton>
          </div>
        </div>

        <div className="mt-6 grid gap-3 md:grid-cols-2">
          {PATRON_DESK_WORKFLOWS.map((wf) => (
            <div key={wf.id} className="bg-burlap-card flex flex-col justify-between border border-[var(--hairline)] p-4 text-ink">
              <div>
                <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em]" style={{ color: TIER_COLOR.patron }}>
                  {wf.kicker}
                </p>
                <h2 className="mt-1.5 font-display text-xl text-ink">{wf.title}</h2>
                <p className="mt-1 text-sm text-slate">{wf.detail}</p>
              </div>
              <div className="mt-4 border-t border-[var(--hairline)] pt-2.5">
                <Link
                  to={wf.to}
                  className="font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
                  style={{ color: TIER_COLOR.patron }}
                >
                  {wf.ctaLabel} →
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ================================================================== */
/* Main page                                                           */
/* ================================================================== */

export default function Biz() {
  const [tierRaw, setTier] = usePersona();
  const { canSwitch } = usePersonaSwitch();
  const [activeSpecialistDesk, setActiveSpecialistDesk] = useActiveDesk();
  const [params, setParams] = useSearchParams();
  const deskParam = params.get("desk");

  const { user, isAdmin, can, entitlements } = useAuth();
  const [previewDesk, setPreviewDesk] = useState<DeskTabId | null>(() =>
    !user ? resolveInitialDesk(tierRaw, activeSpecialistDesk, deskParam) : null,
  );

  // Sync local preview desk if external route param or persona changes while signed out
  const derivedDesk = resolveInitialDesk(tierRaw, activeSpecialistDesk, deskParam);
  const activeDesk: DeskTabId = !user && previewDesk ? previewDesk : derivedDesk;
  const activeDeskSpec = deskById(activeDesk);
  const surfaceTier: PersonaTier = activeDeskSpec.baseTier;
  const b2bTier: B2BTier =
    surfaceTier === "roaster" || surfaceTier === "shop" ? surfaceTier : "farmer";

  const [deskNotice, setDeskNotice] = useState<string | null>(null);
  const [selectedClusterId, setSelectedClusterId] = useState<string>("all");

  const tools = useTools();
  const market = useMarketData();
  const [openTool, setOpenTool] = useState<DeskTool | null>(null);
  const [readOnlyTool, setReadOnlyTool] = useState<DeskTool | null>(null);
  const [marginOpen, setMarginOpen] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [query, setQuery] = useState("");
  const quickSearchRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const toolsByTier = useMemo(
    () => ({
      farmer: tools.farmer,
      roaster: tools.roaster,
      shop: tools.shop,
    }),
    [tools.farmer, tools.roaster, tools.shop],
  );

  // Reset cluster filter when switching B2B desk
  useEffect(() => {
    setSelectedClusterId("all");
  }, [activeDesk]);

  // `/` focuses the top Biz quick-search field
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        (quickSearchRef.current ?? searchRef.current)?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const nativeTools: DeskTool[] = useMemo(() => {
    if (
      activeDesk === "collector" ||
      activeDesk === "steward" ||
      activeDesk === "warehouse" ||
      activeDesk === "consumer" ||
      activeDesk === "patron"
    ) {
      return [];
    }
    return tools[b2bTier];
  }, [activeDesk, b2bTier, tools]);

  const clusters = useMemo(() => groupToolsByCluster(b2bTier, nativeTools), [b2bTier, nativeTools]);

  const filteredClusters = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clusters
      .filter((c) => selectedClusterId === "all" || c.spec.id === selectedClusterId)
      .map((c) => ({
        ...c,
        tools: q
          ? c.tools.filter(
              (t) =>
                t.slug.includes(q) ||
                t.name.toLowerCase().includes(q) ||
                t.desc.toLowerCase().includes(q),
            )
          : c.tools,
      }))
      .filter((c) => c.tools.length > 0);
  }, [clusters, selectedClusterId, query]);

  const lockedPlan = (slug: string) =>
    can(`tool:${slug}`) ? null : cheapestPlanFor(`tool:${slug}`, b2bTier) ?? null;
  const currentPlanName = entitlements.subscription?.plan_code
    ? planByCode(entitlements.subscription.plan_code)?.name
    : null;

  const handleOpenTool = (t: DeskTool) => {
    if (t.slug === "margin-dashboard" && can("tool:margin-dashboard")) setMarginOpen(true);
    else setOpenTool(t);
  };

  const handleOpenSlug = (slug: string) => {
    if (slug === "marketing-studio-pro") {
      setOpenTool({
        slug: "marketing-studio-pro",
        name: "Marketing Studio Pro",
        desc: "Seven-module desk marketing suite with Campaign Planner, Connected Packaging QR, and Compliance.",
        ownerTier: b2bTier,
      });
      return;
    }
    if (slug === "lot-space") {
      setOpenTool({
        slug: "lot-space",
        name: "Lot Space",
        desc: "Lot-level provenance timeline, SVG quality benchmark radar, sortable inventory, and lot comparison.",
        ownerTier: b2bTier,
      });
      return;
    }
    const pool = [...tools[b2bTier], ...tools.farmer, ...tools.roaster, ...tools.shop];
    const match = pool.find((x) => x.slug === slug);
    if (match) handleOpenTool(match);
  };

  const handleSelectDesk = (nextDesk: DeskTabId) => {
    const nextSpec = deskById(nextDesk);
    setDeskNotice(null);

    // Public read-only preview (!user) can browse all 8 Desks inline
    if (!user) {
      setPreviewDesk(nextDesk);
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (
            nextSpec.specialistDesk === "collector" ||
            nextSpec.specialistDesk === "steward" ||
            nextSpec.specialistDesk === "warehouse"
          ) {
            next.set("desk", nextSpec.specialistDesk);
          } else {
            next.delete("desk");
          }
          return next;
        },
        { replace: true },
      );
      return;
    }

    // Signed-in member / admin permission rules
    if (!canOperateDeskAsMember(tierRaw, nextDesk, canSwitch)) {
      setPreviewDesk(null);
      setDeskNotice(
        `${nextSpec.doorCode} (${nextSpec.name}) belongs to the ${TIER_LABEL[nextSpec.baseTier]} account tier. Manage your persona or plan in Account.`,
      );
      return;
    }

    if (canSwitch) {
      setTier(nextSpec.baseTier);
    }
    setActiveSpecialistDesk(nextSpec.specialistDesk);
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (
          nextSpec.specialistDesk === "collector" ||
          nextSpec.specialistDesk === "steward" ||
          nextSpec.specialistDesk === "warehouse"
        ) {
          next.set("desk", nextSpec.specialistDesk);
        } else {
          next.delete("desk");
        }
        return next;
      },
      { replace: true },
    );
  };

  // Deep link handling: ?tool=lot-verify&tab=intake-qc
  const deepTool = params.get("tool");
  useEffect(() => {
    if (params.get("state") !== "google-reviews" || !params.get("code") || deepTool) return;
    const next = new URLSearchParams(params);
    next.set("tool", "review-aggregation");
    next.set("tab", "google-sync-widget");
    setParams(next, { replace: true });
  }, [params, deepTool, setParams]);

  useEffect(() => {
    if (!deepTool) return;
    const allPool = [...tools[b2bTier], ...tools.farmer, ...tools.roaster, ...tools.shop];
    const t = allPool.find((x) => x.slug === deepTool);
    if (!t) return;
    const id = setTimeout(() => handleOpenTool(t), 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deepTool, b2bTier, tools]);

  const handleQuickOpenTool = (targetDesk: DeskTabId, slug: string) => {
    handleSelectDesk(targetDesk);
    if (!user || canOperateDeskAsMember(tierRaw, targetDesk, canSwitch)) {
      handleOpenSlug(slug);
    }
  };

  return (
    <AppSurface
      folio="07"
      section="THE DESK"
      pillar="biz"
      tier={surfaceTier}
      onTier={(t) => {
        setTier(t);
        setActiveSpecialistDesk("standard");
      }}
    >
      {entitlements.mode === "demo" && <DemoBanner />}

      {/* 1. Unified 8-Desk Switcher & Quick-Search Directory inside Biz */}
      <DeskSwitcher
        activeDesk={activeDesk}
        memberTier={tierRaw}
        canSwitchAll={canSwitch || !user}
        toolsByTier={toolsByTier}
        onSelectDesk={handleSelectDesk}
        onQuickOpenTool={handleQuickOpenTool}
        searchInputRef={quickSearchRef}
      />

      {deskNotice && (
        <div className="bg-burlap-card mb-6 flex flex-wrap items-center justify-between gap-3 border border-[var(--oxblood)] px-4 py-3 font-mono text-[11px]">
          <span className="text-ink">{deskNotice}</span>
          <Link to="/account" className="font-semibold uppercase text-oxblood underline">
            OPEN ACCOUNT &amp; TIERS →
          </Link>
        </div>
      )}

      {/* 2. Dashboard Barista — Option C Progressive Hybrid Composable Workspace */}
      <DashboardBarista
        activeDesk={activeDesk}
        scopeId={user?.id ?? "demo"}
        can={can}
        onOpenToolSlug={(slug, targetDesk) => handleQuickOpenTool(targetDesk, slug)}
        onSwitchDesk={handleSelectDesk}
      />

      {/* 3. Pinned Top Shared Cross-Chain Tools Spine */}
      <SharedSpine
        activeDesk={activeDesk}
        b2bTier={b2bTier}
        isMember={!!user}
        onOpenToolSlug={handleOpenSlug}
        onSwitchDesk={handleSelectDesk}
      />

      <DeskCloudToolbox desk={activeDesk} isMember={!!user} isAdmin={isAdmin} />

      {/* 3. Active Desk Workspace */}
      {activeDesk === "collector" ? (
        <div className="mt-5">
          <CollectorDesk embedded />
        </div>
      ) : activeDesk === "steward" ? (
        <div className="mt-5">
          <StewardDesk embedded />
        </div>
      ) : activeDesk === "warehouse" ? (
        <div className="mt-5">
          <WarehouseDesk embedded />
        </div>
      ) : activeDesk === "consumer" ? (
        <ConsumerCupperDesk />
      ) : activeDesk === "patron" ? (
        <PatronCommissionsDesk />
      ) : (
        <>
          {/* B2B Desk Header & KPIs */}
          <header className="mt-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <p className="kicker" style={{ color: TIER_COLOR[b2bTier] }}>
                {activeDeskSpec.doorCode} — {TIER_LABEL[b2bTier]} DESK
              </p>
              <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                <p>
                  {entitlements.mode === "member"
                    ? currentPlanName
                      ? `PLAN — ${currentPlanName.toUpperCase()}`
                      : b2bTier === "farmer"
                        ? PLAN.farmer
                        : "NO PLAN YET"
                    : PLAN[b2bTier]}
                  {b2bTier !== "farmer" && (
                    <Link to="/account" className="ml-2 text-oxblood underline">
                      · {entitlements.mode === "demo" ? "SIGN IN" : "MANAGE"} →
                    </Link>
                  )}
                </p>
              </div>
            </div>
            <hr className="rule mt-4" />
            <h1 className="statement mt-6 text-[36px] leading-tight text-ink md:text-[42px]">
              <WordReveal text={GREETING[b2bTier]} key={b2bTier} />
            </h1>
            <KpiStrip tier={b2bTier} />
          </header>

          {/* Inheritance Layer */}
          <section className="mt-8" aria-label="Inheritance layer">
            {b2bTier === "farmer" && (
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate">
                YOU ARE THE BASE OF THE STACK — EVERYTHING DOWNSTREAM INHERITS YOUR PROVENANCE.
              </p>
            )}
            {b2bTier === "roaster" && (
              <InheritanceStrip
                fromTier="farmer"
                tools={tools.farmer}
                onOpenTool={setReadOnlyTool}
                autoExpandOnce
              />
            )}
            {b2bTier === "shop" && (
              <div className="space-y-2">
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate">
                  {tools.farmer.length + tools.roaster.length} TOOLS INHERITED FROM FARMERS &amp; ROASTERS
                </p>
                <InheritanceStrip fromTier="farmer" tools={tools.farmer} onOpenTool={setReadOnlyTool} autoExpandOnce slideDelay={0} />
                <InheritanceStrip fromTier="roaster" tools={tools.roaster} onOpenTool={setReadOnlyTool} slideDelay={120} />
              </div>
            )}
          </section>

          {/* Grouped Functional Clusters (4 clusters replacing flat 17–20 tool dump) */}
          <section className="mt-8" aria-label="Grouped native tools">
            <div className="bg-burlap-band flex flex-wrap items-center justify-between gap-3 border border-[var(--hairline)] p-4">
              <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter tool clusters">
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedClusterId === "all"}
                  onClick={() => setSelectedClusterId("all")}
                  className={`min-h-[40px] shrink-0 whitespace-nowrap border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors ${
                    selectedClusterId === "all"
                      ? "bg-fabric-ink border-ink text-[var(--parchment)]"
                      : "bg-burlap-card border-[var(--hairline)] text-ink hover:border-ink"
                  }`}
                >
                  ALL ({nativeTools.length})
                </button>
                {clusters.map((c) => (
                  <button
                    key={c.spec.id}
                    type="button"
                    role="tab"
                    aria-selected={selectedClusterId === c.spec.id}
                    onClick={() => setSelectedClusterId(c.spec.id)}
                    className={`min-h-[40px] shrink-0 whitespace-nowrap border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors ${
                      selectedClusterId === c.spec.id
                        ? "bg-fabric-ink border-ink text-[var(--parchment)]"
                        : "bg-burlap-card border-[var(--hairline)] text-slate hover:border-ink hover:text-ink"
                    }`}
                  >
                    {c.spec.order} · {c.spec.title.split(",")[0]} ({c.tools.length})
                  </button>
                ))}
              </div>

              <input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Filter active desk tools"
                placeholder="Filter active desk..."
                className="bg-burlap-input min-h-[40px] w-full border border-[var(--hairline)] px-3 py-1.5 font-mono text-[11px] text-ink placeholder:text-slate focus:border-ink focus:outline-none sm:w-56"
                style={{ caretColor: TIER_COLOR[b2bTier] }}
              />
            </div>

            <MotionConfig reducedMotion="user">
              <div className="mt-6 space-y-9">
                <AnimatePresence mode="popLayout">
                  {filteredClusters.map((cluster) => {
                    const categoryShort = cluster.spec.title.split(",")[0];
                    return (
                      <motion.div
                        key={cluster.spec.id}
                        layout
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{
                          layout: { type: "spring", stiffness: 340, damping: 32 },
                          opacity: { duration: 0.18 },
                        }}
                        aria-label={cluster.spec.title}
                      >
                        <div className="bg-fabric-deep flex flex-wrap items-baseline justify-between gap-2 border border-[var(--hairline)] px-4 py-3">
                          <div>
                            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: TIER_COLOR[b2bTier] }}>
                              CLUSTER {cluster.spec.order} · {cluster.spec.title}
                            </p>
                            <p className="mt-0.5 text-xs text-slate">{cluster.spec.subtitle}</p>
                          </div>
                          <span className="shrink-0 whitespace-nowrap font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-slate">
                            {cluster.tools.length} TOOLS
                          </span>
                        </div>
                        <motion.div
                          layout
                          className="mt-3.5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:gap-4 lg:grid-cols-3"
                        >
                          <AnimatePresence mode="popLayout">
                            {cluster.tools.map((t) => (
                              <ToolCard
                                key={t.slug}
                                tool={t}
                                accent={TIER_COLOR[b2bTier]}
                                categoryLabel={categoryShort}
                                onOpen={handleOpenTool}
                                lockedBy={lockedPlan(t.slug)?.name ?? null}
                              />
                            ))}
                          </AnimatePresence>
                        </motion.div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            </MotionConfig>

            {filteredClusters.length === 0 && (
              <p className="bg-burlap-card mt-4 border border-[var(--hairline)] p-4 font-mono text-xs uppercase tracking-[0.14em] text-slate">
                NO TOOL MATCHES — THE REGISTRY HOLDS {nativeTools.length} TOOLS IN 4 CLUSTERS.
              </p>
            )}

            {b2bTier === "roaster" && (
              <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
                COMPLIANCE-LICENSE CARRIES A DISTILLER ONLY TAG — HIDDEN FOR PURE ROASTERS.
              </p>
            )}
          </section>

          {/* Expand Tier Path */}
          {NEXT_TIER[b2bTier] && (
            <section className="bg-fabric-deep mt-10 border border-[var(--hairline)] p-6 md:p-8">
              <div className="flex flex-wrap items-center justify-between gap-6">
                <h2 className="font-display text-3xl italic text-ink">Expand the desk.</h2>
                <p className="max-w-xl font-mono text-[10px] uppercase leading-relaxed tracking-[0.12em] text-slate">
                  EXPAND TO {TIER_LABEL[NEXT_TIER[b2bTier]!]} → — KEEPS YOUR{" "}
                  {b2bTier === "farmer" ? "HARVEST LOGS" : "RECIPES"}, YOUR TOOLS, YOUR TRUST PROFILE. ONE ACCOUNT. THE
                  LEDGER DOES NOT BELIEVE IN STARTING OVER.
                </p>
                <GhostButton accent={TIER_COLOR[b2bTier]} onClick={() => setUpgradeOpen(true)}>
                  EXPAND
                </GhostButton>
              </div>
            </section>
          )}
        </>
      )}

      {/* Active Tool Drawer */}
      <Drawer
        open={openTool !== null}
        onClose={() => setOpenTool(null)}
        kicker={`TOOL — ${openTool?.name ?? ""}`}
        accent={openTool ? TIER_COLOR[openTool.ownerTier] : TIER_COLOR[b2bTier]}
      >
        {openTool &&
          (openTool.slug !== "marketing-studio-pro" &&
          openTool.slug !== "lot-space" &&
          !can(`tool:${openTool.slug}`) ? (
            <Paywall
              feature={`tool:${openTool.slug}`}
              tier={openTool.ownerTier}
              title={openTool.name}
              accent={TIER_COLOR[openTool.ownerTier]}
            />
          ) : BaseToolBody({ slug: openTool.slug, accent: TIER_COLOR[openTool.ownerTier], desk: activeDesk }) !== null ? (
            <FunctionalToolBody slug={openTool.slug} accent={TIER_COLOR[openTool.ownerTier]} desk={activeDesk} />
          ) : (
            <ToolDrawerBody tool={openTool} readOnly={false} />
          ))}
      </Drawer>

      {/* Inherited Tool Audit Drawer */}
      <Drawer
        open={readOnlyTool !== null}
        onClose={() => setReadOnlyTool(null)}
        kicker={`INHERITED AUDIT — ${readOnlyTool?.name ?? ""}`}
        accent={readOnlyTool ? TIER_COLOR[readOnlyTool.ownerTier] : undefined}
      >
        {readOnlyTool && (
          <div>
            <div className="bg-fabric-deep mb-4 flex flex-wrap items-center justify-between gap-2 border border-[var(--hairline)] px-3 py-2">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                INHERITED FROM {TIER_LABEL[readOnlyTool.ownerTier]} LAYER · READ-ONLY PROVENANCE AUDIT
              </p>
              <Link
                to={user ? "/app/cloud" : "/cloud"}
                className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-oxblood underline underline-offset-2"
              >
                OPEN IN CLOUD WORKBENCH →
              </Link>
            </div>
            {BaseToolBody({ slug: readOnlyTool.slug, accent: TIER_COLOR[readOnlyTool.ownerTier], desk: activeDesk }) !== null ? (
              <div className="opacity-95">
                <FunctionalToolBody slug={readOnlyTool.slug} accent={TIER_COLOR[readOnlyTool.ownerTier]} desk={activeDesk} />
              </div>
            ) : (
              <ToolDrawerBody tool={readOnlyTool} readOnly />
            )}
          </div>
        )}
      </Drawer>

      {/* FullCanvas — Margin Dashboard */}
      <FullCanvas
        open={marginOpen}
        onClose={() => setMarginOpen(false)}
        kicker="TOOL — MARGIN DASHBOARD"
        accent={TIER_COLOR[b2bTier]}
      >
        <MarginDashboardLive
          accent={TIER_COLOR[b2bTier]}
          verifyFor={(lotId) => {
            const lot = market.lots.find((l) => l.id === lotId);
            return !!lot && lot.badges.length === 5 && lot.badges.every((b) => b.status === "verified");
          }}
        />
      </FullCanvas>

      {/* Expand-tier confirmation modal */}
      <Modal open={upgradeOpen} onClose={() => setUpgradeOpen(false)} label="Expand tier">
        <div className="flex flex-col items-center text-center">
          <WaxSeal variant="light" size={72} />
          <h3 className="statement mt-4 text-3xl text-ink">One account. Nothing left behind.</h3>
          <p className="mt-3 font-mono text-[11px] uppercase leading-relaxed tracking-[0.12em] text-slate">
            14 LEDGER ENTRIES · {nativeTools.length} TOOLS · TRUST PROFILE 4.9★
          </p>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
            CARRIES OVER TO {NEXT_TIER[b2bTier] ? TIER_LABEL[NEXT_TIER[b2bTier]!] : ""} — THE STACK ACCUMULATES.
          </p>
          <div className="mt-6 flex gap-3">
            <GhostButton
              accent={TIER_COLOR[b2bTier]}
              onClick={() => {
                const next = NEXT_TIER[b2bTier];
                setUpgradeOpen(false);
                if (next) handleSelectDesk(next);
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
