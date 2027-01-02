/**
 * /app — App shell + persona "Today" dashboards (app.md).
 * Four variants driven by the account persona (usePersona; admins may "View as"): Farmer
 * (mobile-first, offline-first), Roaster (pipeline), Shop (margin desk),
 * Consumer (Trust-home). One platform, four lenses — only accent + content
 * swap on persona change; layout stays identical in structure.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { outboxRead } from "@/lib/offline";
import {
  CloudUpload,
  Map,
  Sprout,
  BookOpen,
  QrCode,
  ScanLine,
  ArrowRight,
} from "lucide-react";
import AppScaffold from "@/components/app/AppScaffold";
import KpiStrip from "@/components/app/KpiStrip";
import type { Kpi } from "@/components/app/KpiStrip";
import { useAuth } from "@/lib/auth";
import { studioFor } from "@/lib/personaStudio";
import GettingStarted from "@/components/onboarding/GettingStarted";
import { usePersona, usePersonaSwitch, TIER_COLORS, TIER_LABELS } from "@/components/app/persona";
import { NewForYou } from "@/components/NewFeatures";
import { useLots, useTrustBadges, useTools } from "@/components/app/useAuctumData";
import ReceiptLotCard from "@/components/ReceiptLotCard";
import TrustStrip from "@/components/TrustStrip";
import InheritedLayerPill from "@/components/InheritedLayerPill";
import { useFarmerKpis, useRoasterKpis, useShopKpis, useShopMenuRows } from "@/components/primitives/biztools";
import type { Lot, PersonaTier, TrustBadge } from "@/lib/fallback-data";
import { LocationLink } from "@/components/map/Location";
import InstallPrompt from "@/components/InstallPrompt";
import { MilestoneStrip } from "@/components/patron/Dossier";
import { WhoPays } from "@/components/patron/Commissions";
import { COMMISSION_STATUS_LABEL } from "@/lib/patron";
import { usePatronWorkspace } from "@/lib/patronData";
import { useIdentity } from "@/lib/identity";
import { openThemeStudio } from "@/lib/fabricTheme";
import { useActiveDesk } from "@/lib/personaDesks";
import FieldPairingDrawer from "@/components/field-pairing/FieldPairingDrawer";

const MotionLink = motion.create(Link);

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/* ---------------------------------------------------------------- shared */

function TodayHeader({
  tier,
  greeting,
  kpis,
}: {
  tier: PersonaTier;
  greeting: string;
  kpis: Kpi[];
}) {
  const accent = TIER_COLORS[tier];
  const identity = useIdentity();
  const { canSwitch } = usePersonaSwitch();
  return (
    <header>
      <p className="kicker" style={{ color: accent }}>
        TODAY — {identity && !canSwitch ? identity : TIER_LABELS[tier]}
      </p>
      <hr className="rule mt-3 mb-6" />
      <h1 className="statement text-4xl md:text-[44px] text-ink">{greeting}</h1>
      <KpiStrip items={kpis} accent={accent} className="mt-10" />
    </header>
  );
}

/** Section block — stagger up 0.1s, no bounce (app.md S1). */
function Block({
  title,
  children,
  className = "",
  delay = 0,
}: {
  title?: string;
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay, ease: EASE }}
      className={className}
    >
      {title && <p className="caption mb-3">{title}</p>}
      {children}
    </motion.section>
  );
}

/* ---------------------------------------------------------------- FARMER */

/** A figure from the member's own records, or a dash while there is none. Never an example. */
const orDash = (n: number | null, show: (n: number) => string) => (n == null ? "—" : show(n));
const usd0 = (n: number) => `$${Math.round(n).toLocaleString()}`;

/** What a member sees where their records will appear. */
function NothingYet({ children, to, link, accent }: { children: React.ReactNode; to: string; link: string; accent: string }) {
  return (
    <div className="bg-burlap-card border border-[var(--hairline)] p-4">
      <p className="text-sm text-slate">{children}</p>
      <Link to={to} className="mt-3 inline-block font-mono text-[10px] font-medium uppercase tracking-[0.14em]" style={{ color: accent }}>
        {link} →
      </Link>
    </div>
  );
}

function FarmerToday() {
  const mine = useFarmerKpis();
  const accent = TIER_COLORS.farmer;
  // the real on-device queues: ODK harvest submissions and Learn lesson completions
  const [queued] = useState(() => ({ harvest: outboxRead("odk-harvest").length, lessons: outboxRead("edu-lessons").length }));
  const synced = queued.harvest + queued.lessons === 0;

  const kpis: Kpi[] = [
    { label: "PER KG, THIS YEAR AGAINST LAST", value: orDash(mine.moreYoyPerKg, (n) => `${n < 0 ? "−" : "+"}$${Math.abs(n).toFixed(2)}`), hero: true },
    { label: "FLOOR, CUP SCORE 80 AND UP", value: "$3.00/LB" },
    { label: "OPEN ORDERS, TO BE PAID", value: orDash(mine.pendingUsd, usd0) },
  ];

  const actions = [
    { label: "LOG HARVEST", icon: Sprout, to: "/app/biz?tool=harvest-log" },
    { label: "PLOT MAP", icon: Map, to: "/app/biz?tool=plot-map" },
    { label: "PRICE CHECK", icon: CloudUpload, to: "/app/biz?tool=price-benchmark" },
    { label: "LEARN (FREE)", icon: BookOpen, tag: "DEFAULT ON FIRST SIGN-IN", to: "/app/learn?first=1" },
  ];

  return (
    <div className="mx-auto max-w-[720px]">
      {/* offline banner — sage strip, thumb-reachable sync (app.md S2) */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: EASE }}
        className="mb-8 flex items-center justify-between gap-3 bg-[var(--sage)] px-3 py-2"
      >
        <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-parchment">
          OFFLINE-FIRST — {synced ? "QUEUE CLEAR ON THIS DEVICE" : ""}
          {!synced && (
            <motion.span
              animate={{ opacity: [1, 0.45, 1] }}
              transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
            >
              {queued.harvest} FIELD {queued.harvest === 1 ? "ENTRY" : "ENTRIES"} · {queued.lessons} LESSON{queued.lessons === 1 ? "" : "S"} QUEUED
            </motion.span>
          )}
        </p>
        {!synced && (
          <Link
            to={queued.harvest ? "/app/biz?tool=harvest-log&tab=odk-form" : "/app/learn"}
            className="shrink-0 border border-[var(--parchment)] px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-parchment"
          >
            SYNC NOW →
          </Link>
        )}
      </motion.div>

      <div className="mt-3 flex flex-wrap items-center justify-end">
        <FieldPairingDrawer
          deskPersona="farmer"
          triggerLabel="PAIR FIELD HANDSET (QR)"
          triggerClassName="inline-flex items-center gap-2 border border-[var(--c-farmer)] bg-burlap-card px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink hover:bg-fabric-deep"
        />
      </div>

      <TodayHeader tier="farmer" greeting="Grow more, sell higher, learn free." kpis={kpis} />

      {/* quick actions — four 64px one-thumb buttons */}
      <Block className="mt-10" delay={0.1}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {actions.map((a) => (
            <MotionLink
              key={a.label}
              to={a.to}
              whileTap={{ scale: 0.96 }}
              className="bg-burlap-card relative flex h-16 flex-col items-center justify-center gap-1.5 border-[1.5px]"
              style={{ borderColor: accent, color: accent }}
            >
              <a.icon size={18} strokeWidth={1.6} />
              <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em]">
                {a.label}
              </span>
              {a.tag && (
                <span
                  className="bg-fabric-parchment absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap px-1.5 font-mono text-[8px] font-medium uppercase tracking-[0.12em]"
                  style={{ color: accent }}
                >
                  {a.tag}
                </span>
              )}
            </MotionLink>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
          <span>LEARN IS WHERE NEW ACCOUNTS START — TRACK D RUNS OFFLINE, FREE.</span>
          <Link to="/cloud" className="font-semibold underline underline-offset-2" style={{ color: accent }}>
            K-DENSE LAB &amp; NDVI ALERTS →
          </Link>
        </div>
      </Block>

      <Block title="YOUR PAYMENTS" className="mt-10" delay={0.18}>
        <NothingYet to="/app/biz?tool=income-guarantee-tracker" link="OPEN YOUR PAYMENT TRACKER" accent={accent}>
          The tracker compares what you were paid with the floor for your cup score. It uses your own payments and nothing else.
        </NothingYet>
      </Block>

      {/* cross-tier upgrade path */}
      <Block className="mt-12" delay={0.34}>
        <div className="bg-burlap-card border border-[var(--hairline)] p-6">
          <p className="statement text-2xl text-ink">Processing your own cherry?</p>
          <Link
            to="/app/biz"
            className="mt-3 inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em]"
            style={{ color: accent }}
          >
            EXPAND TO ROASTER <ArrowRight size={13} /> — KEEPS YOUR DATA, TOOLS, AND TRUST PROFILE.
          </Link>
        </div>
      </Block>
    </div>
  );
}

/* ---------------------------------------------------------------- ROASTER */

function RoasterToday({ tools }: { tools: import("@/lib/fallback-data").Tool[] }) {
  const accent = TIER_COLORS.roaster;
  const mine = useRoasterKpis();
  const farmerTools = tools.filter((t) => t.owner_tier === "farmer");
  const kpis: Kpi[] = [
    { label: "OPEN ORDERS", value: orDash(mine.openOrders, String), hero: true },
    { label: "VALUE OF OPEN ORDERS", value: orDash(mine.pipelineUsd, usd0) },
    { label: "ESTIMATED MARGIN", value: orDash(mine.avgMarginPct, (n) => `${n.toFixed(1)}%`) },
  ];
  return (
    <div>
      <TodayHeader tier="roaster" greeting="Source with proof, roast with confidence, sell with story." kpis={kpis} />
      <p className="mt-3 max-w-2xl text-xs text-slate">
        The margin is an estimate from your listed prices. It assumes green at the $3.00/lb floor, 15% weight loss in roasting and $1.85/kg for packing and energy.
      </p>

      <Block className="mt-8" delay={0.08}>
        <InheritedLayerPill fromTier="farmer" tools={farmerTools} />
      </Block>

      <div className="mt-10 grid gap-10 lg:grid-cols-12">
        <Block title="YOUR ORDERS" className="lg:col-span-8" delay={0.14}>
          <NothingYet to="/app/biz?tool=order-pipeline" link="OPEN YOUR ORDERS" accent={accent}>
            {mine.openOrders ? `You have ${mine.openOrders} open ${mine.openOrders === 1 ? "order" : "orders"}.` : "No open orders. Orders against your listings appear here."}
          </NothingYet>
        </Block>
        <div className="space-y-10 lg:col-span-4">
          <Block title="FIND COFFEE" delay={0.2}>
            <NothingYet to="/app/market" link="OPEN THE MARKET" accent={accent}>
              Lots for sale and group buys, each with its badges.
            </NothingYet>
          </Block>
          <Block title="YOUR CERTIFICATES" delay={0.26}>
            <NothingYet to="/app/learn" link="OPEN LEARN" accent={accent}>
              What you hold and when it runs out.
            </NothingYet>
          </Block>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- SHOP */

function ShopToday({ tools }: { tools: import("@/lib/fallback-data").Tool[] }) {
  const accent = TIER_COLORS.shop;
  const mine = useShopKpis();
  const { rows, loading } = useShopMenuRows();
  const farmerTools = tools.filter((t) => t.owner_tier === "farmer");
  const roasterTools = tools.filter((t) => t.owner_tier === "roaster");
  const kpis: Kpi[] = [
    { label: "MARGIN PER ITEM, AVERAGE", value: orDash(mine.marginPct, (n) => `${n}%`), hero: true },
    { label: "ITEMS ON YOUR MENU", value: orDash(mine.skusLive, String) },
    { label: "QR SCANS TODAY", value: orDash(mine.qrScansToday, String) },
  ];
  const byMargin = [...rows].sort((a, b) => b.margin - a.margin).slice(0, 8);

  return (
    <div>
      <TodayHeader tier="shop" greeting="Buy verified, tell the story, keep the margin." kpis={kpis} />

      <Block className="mt-8" delay={0.08}>
        <p className="mb-3 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate">
          {farmerTools.length + roasterTools.length} TOOLS INHERITED FROM FARMERS &amp; ROASTERS
        </p>
        <div className="space-y-2">
          <InheritedLayerPill fromTier="farmer" tools={farmerTools} />
          <InheritedLayerPill fromTier="roaster" tools={roasterTools} />
        </div>
      </Block>

      <div className="mt-10 grid gap-10 xl:grid-cols-12">
        <Block title="YOUR MENU, BY MARGIN" className="xl:col-span-8" delay={0.14}>
          {byMargin.length === 0 ? (
            <NothingYet to="/app/biz?tool=menu-builder" link="OPEN MENU BUILDER" accent={accent}>
              {loading ? "Loading your menu…" : "No menu items yet. Add your items with their cost, and the margins appear here."}
            </NothingYet>
          ) : (
            <div tabIndex={0} className="bg-burlap-card overflow-x-auto border border-[var(--hairline)]">
              <table className="w-full min-w-[480px] border-collapse">
                <thead>
                  <tr className="bg-fabric-deep border-b border-[var(--hairline)]">
                    {["ITEM", "COST", "PRICE", "MARGIN", "SOLD"].map((h) => (
                      <th key={h} className="px-3 py-2 text-left font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {byMargin.map((r) => (
                    <tr key={r.sku} className="border-b border-[var(--hairline)] font-mono text-xs text-ink last:border-b-0">
                      <td className="px-3 py-2.5 font-display text-base leading-tight">{r.sku}</td>
                      <td className="px-3 py-2.5">${r.cost.toFixed(2)}</td>
                      <td className="px-3 py-2.5">${r.sell.toFixed(2)}</td>
                      <td className="px-3 py-2.5 font-semibold" style={{ color: accent }}>{r.margin.toFixed(0)}%</td>
                      <td className="px-3 py-2.5">{r.unitsSold}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Block>
        <div className="space-y-10 xl:col-span-4">
          <Block title="YOUR REVIEWS" delay={0.2}>
            <NothingYet to="/app/biz?tool=review-aggregation" link="OPEN REVIEWS" accent={accent}>
              Reviews from verified buyers wait for your answer here.
            </NothingYet>
          </Block>
          <Block delay={0.26}>
            <Link
              to="/app/biz?tool=qr-generator"
              className="bg-burlap-card flex w-full items-center justify-center gap-2 border px-4 py-3 font-mono text-[11px] font-medium uppercase tracking-[0.14em]"
              style={{ borderColor: accent, color: accent }}
            >
              <QrCode size={15} strokeWidth={1.6} /> QR GENERATOR
            </Link>
          </Block>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- CONSUMER */

const BADGE_ROW_LABEL: Record<string, string> = {
  origin: "ORIGIN VERIFIED — FARM GPS + HARVEST LOG",
  process: "PROCESS VERIFIED — PROTOCOL + TEMP LOG",
  quality: "QUALITY VERIFIED — Q-GRADER SCORECARD ×3",
  logistics: "LOGISTICS VERIFIED — HANDOFF PHOTO + TIMESTAMP",
  story: "STORY VERIFIED — PUBLISHED NARRATIVE, SIGNED",
};


/** Home entry to the member's own studio (Table Kit or Patron Atelier). */
function StudioEntry({ accent, delay }: { accent: string; delay: number }) {
  const { entitlements } = useAuth();
  const spec = studioFor(entitlements.persona, entitlements.plans);
  if (!spec) return null;
  return (
    <Block className="mt-10" delay={delay}>
      <div className="bg-burlap-card border border-[var(--hairline)] p-6 md:p-8" data-testid="studio-entry">
        <p className="font-mono text-[10px] uppercase tracking-[0.14em]" style={{ color: accent }}>{spec.nav}</p>
        <p className="mt-2 font-display text-2xl text-ink">{spec.title}</p>
        <p className="mt-2 max-w-xl text-sm text-slate">{spec.line}</p>
        <Link to="/app/studio" className="bg-fabric-deep mt-4 inline-flex min-h-[44px] items-center gap-3 border-[1.5px] px-5 font-mono text-[12px] uppercase tracking-[0.14em]" style={{ borderColor: accent, color: accent }}>
          OPEN {spec.nav} <ArrowRight size={14} />
        </Link>
      </div>
    </Block>
  );
}

function ConsumerToday({ lots, badges }: { lots: Lot[]; badges: TrustBadge[] }) {
  const accent = TIER_COLORS.consumer;
  const scanned = lots.find((l) => l.lot_code === "24-017") ?? lots[0];
  const scannedBadges = scanned ? badges.filter((b) => b.lot_id === scanned.id) : [];

  const kpis: Kpi[] = [
    // no invented counts (voice guide §3): these fill from the member's own record once it is tracked
    { label: "SCANS THIS WEEK", value: "—" },
    { label: "FARMS FOLLOWED", value: "—" },
    { label: "VERIFIED LOTS ON YOUR SHELF", value: "—" },
  ];

  return (
    <div className="mx-auto max-w-[880px]">
      <TodayHeader
        tier="consumer"
        greeting="Know where it came from, know who made it, know it's real."
        kpis={kpis}
      />

      {/* hero action — scan a bag, breathing border (app.md S5) */}
      <Block className="mt-10" delay={0.1}>
        <div className="bg-burlap-card relative border border-[var(--hairline)] p-6 md:p-8">
          <motion.div
            className="pointer-events-none absolute inset-0 border"
            style={{ borderColor: accent }}
            animate={{ opacity: [1, 0.5, 1] }}
            transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
            aria-hidden="true"
          />
          <Link
            to="/scan/LOT-24-017"
            className="bg-fabric-deep flex min-h-[96px] w-full flex-col items-center justify-center gap-2 border-[1.5px] px-6 py-6"
            style={{ borderColor: accent, color: accent }}
          >
            <span className="flex items-center gap-3 font-mono text-sm font-medium uppercase tracking-[0.18em]">
              <ScanLine size={20} strokeWidth={1.6} /> SCAN A BAG <ArrowRight size={16} />
            </span>
          </Link>
          <p className="mt-4 text-center font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate">
            AUCTUM PROVENANCE CHECK — NO SIGN-IN NEEDED TO SCAN. ALREADY SCANNED? ENTER A LOT ID.
          </p>
        </div>
      </Block>

      <StudioEntry accent={accent} delay={0.15} />

      {/* why should I trust this coffee? — last scanned lot, badges plainly listed */}
      {scanned && (
        <Block title="EXAMPLE: WHY SHOULD I TRUST THIS COFFEE?" className="mt-12" delay={0.18}>
          <div className="bg-burlap-card border border-[var(--hairline)]">
            {/* TrustStrip at enlarged scale (app.md S5) — width compensated so the right edge stays visible */}
            <div className="mb-1 origin-top-left md:w-[90.9%] md:scale-110">
              <TrustStrip badges={scannedBadges} subjectId={`LOT ${scanned.lot_code}`} />
            </div>
            <div className="px-4 py-4 md:px-6">
              <p className="font-display text-2xl text-ink">
                {scanned.producer} — {scanned.name}
              </p>
              <p className="deck text-base">
                <em>{scanned.species}</em> · <LocationLink focus={{ kind: "lot", value: scanned.id }}>{scanned.region}</LocationLink>
              </p>
              <ul className="mt-4 space-y-2">
                {scannedBadges.map((b, i) => (
                  <motion.li
                    key={b.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.35, delay: 0.3 + i * 0.08, ease: EASE }}
                  >
                    <Link
                      to={`/scan/LOT-${scanned.lot_code}`}
                      className="flex items-baseline gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.12em]"
                      style={{
                        color:
                          b.status === "verified"
                            ? "var(--status-verified)"
                            : b.status === "flagged"
                              ? "var(--status-flagged)"
                              : "var(--status-review)",
                      }}
                    >
                      <span aria-hidden="true">{b.status === "verified" ? "✓" : b.status === "flagged" ? "⚑" : "◷"}</span>
                      <span>
                        {BADGE_ROW_LABEL[b.badge_type] ?? b.badge_type.toUpperCase()}
                        {b.status !== "verified" && ` — ${b.status.replace("_", " ").toUpperCase()}`}
                      </span>
                      <span aria-hidden="true">→</span>
                    </Link>
                  </motion.li>
                ))}
              </ul>
            </div>
          </div>
        </Block>
      )}

      {/* following feed — ledger rows with plate thumbs */}
      <Block title="FOLLOWING" className="mt-12" delay={0.26}>
        <p className="border-y border-[var(--hairline)] py-4 text-sm text-slate">
          Farms and roasters you follow appear here with their new lots and scores. <Link to="/app/feed" className="underline">Find someone to follow in the Feed →</Link>
        </p>
      </Block>

      {/* cupping circle — members-facing entry into /app/circle */}
      <Block title="MY CUPPING CIRCLE" className="mt-12" delay={0.3}>
        <Link
          to="/app/circle"
          className="hover:bg-fabric-deep group flex items-center gap-4 border-y border-[var(--hairline)] py-3 transition-colors"
        >
          <span className="font-display text-lg text-ink">Your home circle</span>
          <span className="ml-auto hidden font-mono text-[10px] uppercase tracking-[0.14em] text-slate sm:block">
            CUPPER PRO · SCORES &amp; TASTER NOTES
          </span>
          <span className="font-mono text-sm text-ink transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true">
            →
          </span>
        </Link>
      </Block>

      {/* discovery rail — verified receipt cards, 5/5 first */}
      <Block title="EXAMPLE LOTS" className="mt-12" delay={0.34}>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {lots.slice(0, 3).map((l) => (
            <ReceiptLotCard key={l.id} lot={l} badges={badges} />
          ))}
        </div>
        <p className="mt-6 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
          CONSUMERS INHERIT TRANSPARENCY, NOT TOOLS.
        </p>
      </Block>
    </div>
  );
}

/** A Patron's home: real counts from their own commissions (never invented), the latest one with its milestones, and the way to commission. */
function PatronToday() {
  const accent = TIER_COLORS.patron;
  const { mine } = usePatronWorkspace();
  const list = mine ?? [];
  const live = list.find((c) => c.status === "in_production") ?? list[0];
  // Strings, not numbers: the count-up hook starts from the first render, before the commissions have loaded.
  const kpis: Kpi[] = [
    { label: "WAITING FOR A ROASTER", value: mine == null ? "…" : String(list.filter((c) => c.status === "open").length) },
    { label: "IN PRODUCTION", value: mine == null ? "…" : String(list.filter((c) => c.status === "in_production").length) },
    { label: "RELEASED TO YOU", value: mine == null ? "…" : String(list.filter((c) => c.stage === "delivered" || c.stage === "feedback").length) },
  ];
  return (
    <div className="mx-auto max-w-[880px]" data-testid="patron-today">
      <TodayHeader tier="patron" greeting="Commission a lot. Follow it from the farm to your cup." kpis={kpis} />
      <Block className="mt-10" delay={0.1}>
        <div className="bg-burlap-card border border-[var(--hairline)] p-6 md:p-8">
          <p className="font-display text-2xl text-ink">Commission a Foundry lot</p>
          <p className="mt-2 max-w-xl text-sm text-slate">Name a roaster, or post the brief to the board. The roaster requests a farm and a protocol, independent cuppers score the lot, and your dossier fills in as each step is recorded.</p>
          <Link to="/app/market?tab=commissions" className="bg-fabric-deep mt-4 inline-flex min-h-[44px] items-center gap-3 border-[1.5px] px-5 font-mono text-[12px] uppercase tracking-[0.14em]" style={{ borderColor: accent, color: accent }}>
            OPEN COMMISSIONS <ArrowRight size={14} />
          </Link>
        </div>
      </Block>
      {live && (
        <Block title="LATEST COMMISSION" className="mt-10" delay={0.2}>
          <div className="bg-burlap-card border border-[var(--hairline)] p-4">
            <p className="font-display text-xl text-ink">{live.tier} · {live.kg} kg · {live.delivery === "green" ? "green" : "roasted"}</p>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em]" style={{ color: accent }}>{COMMISSION_STATUS_LABEL[live.status]}{live.farm ? ` · ${live.farm}` : ""}</p>
            {live.status === "in_production" && <div className="mt-3"><MilestoneStrip d={live} accent={accent} /></div>}
            <p className="mt-3"><Link to="/app/market?tab=commissions" className="font-mono text-[11px] uppercase tracking-[0.14em] underline" style={{ color: accent }}>OPEN THE DOSSIER →</Link></p>
          </div>
        </Block>
      )}
      <StudioEntry accent={accent} delay={0.25} />
      <Block className="mt-10" delay={0.3}><WhoPays /></Block>
    </div>
  );
}

/* ---------------------------------------------------------------- SPECIALIST STRIP */

function SpecialistDesksStrip() {
  const [activeDesk, setActiveDesk] = useActiveDesk();
  return (
    <section className="mt-12 border-t border-[var(--hairline)] pt-8" aria-label="Specialist Desks and Cloud AI">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="caption">SPECIALIST DESKS · PARTNER &amp; INSTITUTIONAL WORKFLOWS</p>
        <button
          type="button"
          onClick={openThemeStudio}
          className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink underline hover:text-oxblood"
        >
          PALETTE &amp; BURLAP THEME →
        </button>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Link
          to="/app/collector"
          onClick={() => setActiveDesk("collector")}
          className="bg-burlap-card block border border-[var(--hairline)] p-4 transition-colors hover:border-[var(--c-farmer)]"
        >
          <p className="font-mono text-[9px] uppercase tracking-[0.14em]" style={{ color: "var(--c-farmer)" }}>
            PARTNER DESK {activeDesk === "collector" ? "· ACTIVE LENS" : ""}
          </p>
          <p className="mt-1 font-display text-lg text-ink">Origin Collector Field Desk</p>
          <p className="mt-1 text-xs text-slate">Two-language 80/20 receipts, a plot overlap check, and green grading from your counts.</p>
        </Link>
        <Link
          to="/app/steward"
          onClick={() => setActiveDesk("steward")}
          className="bg-burlap-card block border border-[var(--hairline)] p-4 transition-colors hover:border-[var(--c-steward)]"
        >
          <p className="font-mono text-[9px] uppercase tracking-[0.14em]" style={{ color: "var(--c-steward)" }}>
            DOOR 06 {activeDesk === "steward" ? "· ACTIVE LENS" : ""}
          </p>
          <p className="mt-1 font-display text-lg text-ink">The Steward (Importer / Exporter)</p>
          <p className="mt-1 text-xs text-slate">Preview with sample lots: price floor, plot, document and port-fee checks for importers.</p>
        </Link>
        <Link
          to="/app/warehouse"
          onClick={() => setActiveDesk("warehouse")}
          className="bg-burlap-card block border border-[var(--hairline)] p-4 transition-colors hover:border-[var(--c-steward)]"
        >
          <p className="font-mono text-[9px] uppercase tracking-[0.14em]" style={{ color: "var(--c-steward)" }}>
            PARTNER DESK {activeDesk === "warehouse" ? "· ACTIVE LENS" : ""}
          </p>
          <p className="mt-1 font-display text-lg text-ink">Warehouse Operator Desk</p>
          <p className="mt-1 text-xs text-slate">48-hour release gate, bay ERH monitoring, retained samples, and pre-funded splits.</p>
        </Link>
        <Link
          to="/app/cloud"
          className="bg-burlap-card block border border-[var(--hairline)] p-4 transition-colors hover:border-[var(--oxblood)]"
        >
          <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-oxblood">
            SCIENTIFIC &amp; AI SUITE
          </p>
          <p className="mt-1 font-display text-lg text-ink">Cloud AI &amp; K-Dense Workbench</p>
          <p className="mt-1 text-xs text-slate">Fermentation lab, science calculators and the records you saved from every desk.</p>
        </Link>
        <Link
          to="/app/settings?section=profile"
          className="bg-burlap-card block border border-[var(--hairline)] p-4 transition-colors hover:border-[var(--ink)]"
        >
          <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
            EIGHT-DESK DIRECTORY
          </p>
          <p className="mt-1 font-display text-lg text-ink">Desk Lens &amp; Account</p>
          <p className="mt-1 text-xs text-slate">Switch specialist lenses, manage billing plans, or tune tactile burlap grains.</p>
        </Link>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- PAGE */

export default function AppHome() {
  const [tier] = usePersona();
  const { user, entitlements } = useAuth();
  // the account persona arrives a moment after the session: wait for it rather than flashing the farmer home
  const personaPending = !!user && entitlements.mode === "demo";
  const lots = useLots();
  const badges = useTrustBadges();
  const tools = useTools();

  /* Today carries the hub watermark for consumers (Trust is home); business
     tiers sit on the small-business pillar. */
  const primitive = tier === "consumer" ? "trust" : tier === "patron" ? "market" : "biz";

  return (
    <AppScaffold primitive={primitive}>
      <main className="mx-auto max-w-[1296px] px-4 pb-16 pt-20 md:px-12 md:pt-16">
        <InstallPrompt />
        <p className="-mt-2 mb-4 font-mono text-[11px] uppercase tracking-[0.14em]"><Link to="/download" className="text-ink hover:text-oxblood">Download app →</Link></p>
        {personaPending ? (
          <div data-testid="home-loading" aria-busy="true" className="space-y-4">
            {[0, 1, 2].map((i) => <div key={i} className="bg-fabric-deep h-24 animate-pulse" />)}
          </div>
        ) : (
        <>
        <GettingStarted persona={tier} />
        <AnimatePresence mode="wait">
          <motion.div
            key={tier}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: EASE }}
          >
            {tier === "farmer" && <FarmerToday />}
            {tier === "roaster" && <RoasterToday tools={tools} />}
            {tier === "shop" && <ShopToday tools={tools} />}
            {tier === "consumer" && <ConsumerToday lots={lots} badges={badges} />}
            {tier === "patron" && <PatronToday />}
            <SpecialistDesksStrip />
            <NewForYou tier={tier} />
          </motion.div>
        </AnimatePresence>
        </>
        )}
      </main>
    </AppScaffold>
  );
}
