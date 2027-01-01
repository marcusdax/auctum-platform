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
import HashChainBlock from "@/components/HashChainBlock";
import { ECONOMICS } from "@/lib/fallback-data";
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

function FarmerToday({ lots, badges }: { lots: Lot[]; badges: TrustBadge[] }) {
  const accent = TIER_COLORS.farmer;
  // the real on-device queues: ODK harvest submissions and Learn lesson completions
  const [queued] = useState(() => ({ harvest: outboxRead("odk-harvest").length, lessons: outboxRead("edu-lessons").length }));
  const synced = queued.harvest + queued.lessons === 0;
  const lot = lots.find((l) => l.lot_code === "24-017") ?? lots[0];

  const kpis: Kpi[] = [
    { label: "MORE PER KG THAN LAST YEAR", value: 1.14, prefix: "$", decimals: 2, hero: true },
    { label: "FLOOR", value: "$3.00/LB HELD" },
    { label: "PLOT SCORE — AVG", value: 84 },
  ];

  const actions = [
    { label: "LOG HARVEST", icon: Sprout, to: "/app/biz?tool=harvest-log" },
    { label: "PLOT MAP", icon: Map, to: "/app/biz?tool=plot-map" },
    { label: "PRICE CHECK", icon: CloudUpload, to: "/app/biz?tool=price-benchmark" },
    { label: "LEARN (FREE)", icon: BookOpen, tag: "DEFAULT ON FIRST SIGN-IN", to: "/app/learn?first=1" },
  ];

  /* floor tracker geometry — scale $2.50 … $4.50 */
  const pct = (v: number) => `${((v - 2.5) / 2) * 100}%`;
  const realized = ECONOMICS.workedExample.perLb; // $3.42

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

      {/* income-guarantee tracker */}
      <Block title="INCOME-GUARANTEE TRACKER" className="mt-10" delay={0.18}>
        <div className="bg-burlap-card border border-[var(--hairline)] p-4">
          <div className="bg-fabric-deep relative h-10 border border-[var(--hairline)]">
            {/* realized block */}
            <motion.div
              className="absolute inset-y-0 left-0 origin-left"
              style={{ backgroundColor: `color-mix(in srgb, ${accent} 22%, transparent)`, width: pct(realized) }}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.9, delay: 0.3, ease: EASE }}
            />
            {/* floor line */}
            <span
              className="absolute inset-y-0 w-px bg-[var(--oxblood)]"
              style={{ left: pct(ECONOMICS.floorPerLb) }}
              aria-hidden="true"
            />
            <span
              className="absolute -top-5 font-mono text-[9px] font-medium uppercase tracking-[0.12em] text-oxblood"
              style={{ left: pct(ECONOMICS.floorPerLb) }}
            >
              FLOOR $3.00
            </span>
            <span
              className="absolute -bottom-5 font-mono text-[9px] font-medium uppercase tracking-[0.12em]"
              style={{ left: pct(realized), color: accent }}
            >
              REALIZED $3.42
            </span>
          </div>
          <p className="mt-8 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate">
            FLOOR HELD · SETTLED IN 3 BD · NEVER CLAWED BACK EXCEPT CONFIRMED FRAUD
          </p>
        </div>
      </Block>

      {/* today's lot — TrustStrip law */}
      {lot && (
        <Block title="TODAY'S LOT" className="mt-12" delay={0.26}>
          <ReceiptLotCard lot={lot} badges={badges} className="max-w-[380px]" />
        </Block>
      )}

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

const PIPELINE_STAGES = ["OFFER", "CONTRACT", "IN TRANSIT", "CUPPING", "SETTLED"] as const;
type Stage = (typeof PIPELINE_STAGES)[number];

interface Order {
  id: string;
  party: string;
  region: string;
  lotCode: string;
  stage: Stage;
  qtyLb: number;
  pricePerLb: number;
}

const ORDERS: Order[] = [
  { id: "ORD-2041", party: "Toi Nguyen", region: "Đắk Lắk", lotCode: "24-017", stage: "IN TRANSIT", qtyLb: 600, pricePerLb: 6.4 },
  { id: "ORD-2042", party: "Hieu Vuong & the Vuong family", region: "Lạc Dương", lotCode: "24-031", stage: "CUPPING", qtyLb: 1000, pricePerLb: 9.2 },
  { id: "ORD-2044", party: "Hana Choi — trial desk", region: "Đà Lạt", lotCode: "25-096B", stage: "OFFER", qtyLb: 220, pricePerLb: 7.5 },
  { id: "ORD-2045", party: "The Vuong family", region: "Lâm Đồng", lotCode: "24-031", stage: "CONTRACT", qtyLb: 800, pricePerLb: 8.8 },
  { id: "ORD-2038", party: "Toi Nguyen", region: "Đắk Lắk", lotCode: "24-017", stage: "SETTLED", qtyLb: 400, pricePerLb: 5.7 },
  { id: "ORD-2036", party: "Toi Nguyen", region: "Đắk Lắk", lotCode: "24-017", stage: "SETTLED", qtyLb: 350, pricePerLb: 5.7 },
  { id: "ORD-2046", party: "Lâm Đồng collective", region: "Lâm Đồng", lotCode: "24-031", stage: "OFFER", qtyLb: 500, pricePerLb: 8.4 },
];

function bandFor(score: number | null): { range: string; pct: number } {
  const s = score ?? 0;
  if (s >= 86) return ECONOMICS.revenueShareLadder[0];
  if (s >= 80) return ECONOMICS.revenueShareLadder[1];
  if (s >= 75) return ECONOMICS.revenueShareLadder[2];
  if (s >= 70) return ECONOMICS.revenueShareLadder[3];
  return ECONOMICS.revenueShareLadder[4];
}

function RoasterToday({
  lots,
  badges,
  tools,
}: {
  lots: Lot[];
  badges: TrustBadge[];
  tools: import("@/lib/fallback-data").Tool[];
}) {
  const accent = TIER_COLORS.roaster;
  const [selected, setSelected] = useState<Order | null>(null);
  const farmerTools = tools.filter((t) => t.owner_tier === "farmer");

  const kpis: Kpi[] = [
    { label: "OPEN ORDERS", value: 7 },
    { label: "PIPELINE VALUE", value: 18240, prefix: "$" },
    { label: "AVG CUP", value: 84.6, decimals: 1 },
    { label: "COUNTERPARTY RISK", value: "LOW" },
  ];

  const lotByCode = (code: string) => lots.find((l) => l.lot_code === code);
  const badgesFor = (code: string) => {
    const lot = lotByCode(code);
    return lot ? badges.filter((b) => b.lot_id === lot.id) : [];
  };

  const selectedLot = selected ? lotByCode(selected.lotCode) : null;
  const band = bandFor(selectedLot?.cup_score ?? null);
  const settlement = selected
    ? selected.qtyLb *
      (ECONOMICS.floorPerLb + (band.pct / 100) * Math.max(0, selected.pricePerLb - ECONOMICS.floorPerLb))
    : 0;

  return (
    <div>
      <TodayHeader
        tier="roaster"
        greeting="Source with proof, roast with confidence, sell with story."
        kpis={kpis}
      />

      {/* the inheritance banner — pinned under the KPI strip (app.md S3) */}
      <Block className="mt-8" delay={0.08}>
        <motion.div
          initial={{ opacity: 0.35 }}
          animate={{ opacity: [0.35, 1, 0.55, 1] }}
          transition={{ duration: 1.4, ease: EASE }}
        >
          <InheritedLayerPill fromTier="farmer" tools={farmerTools} />
        </motion.div>
      </Block>

      <div className="mt-10 grid gap-10 lg:grid-cols-12">
        {/* main column — order pipeline */}
        <Block title="ORDER PIPELINE" className="lg:col-span-8" delay={0.14}>
          <div className="bg-burlap-card border border-[var(--hairline)]">
            <div className="bg-fabric-deep flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-[var(--hairline)] px-4 py-3">
              {PIPELINE_STAGES.map((s, i) => (
                <span key={s} className="flex items-center gap-2">
                  <span
                    className="font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
                    style={{ color: selected?.stage === s ? accent : "var(--slate)" }}
                  >
                    {s}
                  </span>
                  {i < PIPELINE_STAGES.length - 1 && (
                    <span className="font-mono text-[10px] text-slate" aria-hidden="true">
                      →
                    </span>
                  )}
                </span>
              ))}
            </div>
            <ul className="divide-y divide-[var(--hairline)]">
              {ORDERS.map((o, i) => (
                <motion.li
                  key={o.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.2 + i * 0.06, ease: EASE }}
                >
                  {/* the strip's glyphs are buttons of their own, so it sits beside the row button, not inside it */}
                  <TrustStrip badges={badgesFor(o.lotCode)} subjectId={o.id} />
                  <button
                    type="button"
                    onClick={() => setSelected(o)}
                    aria-label={`Open order ${o.id} — ${o.party}, ${o.stage}`}
                    className="hover:bg-fabric-deep block w-full text-left transition-colors"
                  >
                    <span className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3">
                      <span className="font-mono text-xs text-slate">{o.id}</span>
                      <span className="font-display text-lg text-ink">
                        {o.party} <span className="text-sm text-slate">— {o.region}</span>
                      </span>
                      <span
                        className="ml-auto font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
                        style={{ color: accent }}
                      >
                        {o.stage}
                      </span>
                      <span className="font-mono text-xs text-ink">
                        {o.qtyLb.toLocaleString()} LB · ${o.pricePerLb.toFixed(2)}/LB
                      </span>
                    </span>
                  </button>
                </motion.li>
              ))}
            </ul>
          </div>
        </Block>

        {/* side column */}
        <div className="space-y-10 lg:col-span-4">
          <Block title="LOTS AWAITING YOUR CUP" delay={0.2}>
            <div className="space-y-6">
              {lots.slice(0, 3).map((l) => (
                <ReceiptLotCard key={l.id} lot={l} badges={badges} />
              ))}
            </div>
          </Block>
          <Block title="GROUP BUY ENDING SOON" delay={0.26}>
            <div className="bg-burlap-card border border-[var(--hairline)] p-4">
              <div className="bg-fabric-deep h-2 w-full border border-[var(--hairline)]">
                <motion.div
                  className="h-full bg-[var(--sage)]"
                  initial={{ width: 0 }}
                  animate={{ width: "69%" }}
                  transition={{ duration: 0.9, delay: 0.4, ease: EASE }}
                />
              </div>
              <p className="mt-3 font-mono text-xs text-ink">412/600 LB · CLOSES IN 2D 14H</p>
              <Link
                to="/app/market"
                className="mt-2 inline-block font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
                style={{ color: accent }}
              >
                JOIN THE BUY →
              </Link>
            </div>
          </Block>
          <Block delay={0.32}>
            <div className="bg-burlap-card border border-[var(--status-review)] p-4">
              <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--status-review)]">
                LEARN — CUPPER_TIER_2 RENEWAL DUE IN 21 DAYS
              </p>
            </div>
          </Block>
        </div>
      </div>

      {/* order detail drawer — 320px from right, 0.3s */}
      <AnimatePresence>
        {selected && (
          <>
            <motion.div
              className="bg-fabric-parchment fixed inset-0 z-[60] backdrop-blur-[2px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.82 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setSelected(null)}
            />
            <motion.aside
              className="bg-fabric-parchment fixed bottom-0 right-0 top-0 z-[70] w-[320px] overflow-y-auto border-l border-[var(--ink)]/20 shadow-[0_14px_40px_rgb(23_35_29/0.16)]"
              initial={{ x: 320 }}
              animate={{ x: 0 }}
              exit={{ x: 320 }}
              transition={{ duration: 0.3, ease: EASE }}
              aria-label={`Order ${selected.id} detail`}
            >
              <div className="flex items-center justify-between border-b border-[var(--hairline)] px-4 py-3">
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink">
                  {selected.id} — {selected.stage}
                </p>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="font-mono text-[10px] uppercase tracking-[0.14em] text-oxblood"
                >
                  CLOSE ×
                </button>
              </div>
              <div className="p-4">
                <p className="font-display text-xl text-ink">{selected.party}</p>
                <p className="deck text-base"><LocationLink focus={{ kind: "q", value: selected.region }}>{selected.region}</LocationLink></p>
                <dl className="mt-4">
                  {(
                    [
                      ["LOT", selected.lotCode],
                      ["QTY", `${selected.qtyLb.toLocaleString()} LB`],
                      ["OFFER", `$${selected.pricePerLb.toFixed(2)}/LB`],
                      ["FLOOR", `$${ECONOMICS.floorPerLb.toFixed(2)}/LB`],
                      ["SCORE BAND", `${band.range} → ${band.pct}% SHARE`],
                      ["EST. SETTLEMENT", `$${settlement.toLocaleString(undefined, { maximumFractionDigits: 0 })}`],
                    ] as [string, string][]
                  ).map(([k, v]) => (
                    <div
                      key={k}
                      className="flex items-baseline justify-between gap-3 border-b border-dotted border-[var(--hairline)] py-1.5 last:border-b-0"
                    >
                      <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate">{k}</dt>
                      <dd className="text-right font-mono text-xs text-ink">{v}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                  SETTLED ≤15 BD · REVENUE-SHARE LADDER §8
                </p>
                {selectedLot && (
                  <div className="mt-6">
                    <p className="caption mb-2">HASH CHAIN</p>
                    <HashChainBlock
                      label={`LOT ${selectedLot.lot_code}`}
                      hash={selectedLot.hash}
                      prevHash={selectedLot.prev_hash}
                      chained
                    />
                    <HashChainBlock label={selected.id} hash="D811…3F0A" prevHash={selectedLot.hash} />
                  </div>
                )}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------------------------------------------------------------- SHOP */

interface Sku {
  name: string;
  cogs: number;
  price: number;
  qr: number;
  story: boolean;
  lotCode?: string;
}

const SKUS: Sku[] = [
  { name: "Đắk Lắk Fine Robusta — pour-over", cogs: 1.28, price: 4.5, qr: 61, story: true, lotCode: "24-017" },
  { name: "Lạc Dương Java Arabica — espresso", cogs: 1.62, price: 5.0, qr: 44, story: true, lotCode: "24-031" },
  { name: "Robusta cold brew — bottle", cogs: 0.94, price: 3.8, qr: 18, story: true, lotCode: "24-017" },
  { name: "Liberica 96B — guest shot", cogs: 1.9, price: 6.0, qr: 7, story: false, lotCode: "25-096B" },
  { name: "Arabica batch brew", cogs: 0.88, price: 3.2, qr: 12, story: false },
  { name: "House blend — drip", cogs: 0.72, price: 2.8, qr: 2, story: false },
];

const PROCUREMENT = [
  { id: "PO-0917", party: "Toi Nguyen — Đắk Lắk", lotCode: "24-017", meta: "600 LB · $6.40/LB · 12 FEB" },
  { id: "PO-0904", party: "The Vuong family — Lạc Dương", lotCode: "24-031", meta: "400 LB · $9.20/LB · 28 JAN" },
  { id: "PO-0899", party: "Đà Lạt trial desk", lotCode: "25-096B", meta: "60 LB · $7.50/LB · 19 JAN" },
];

const REVIEW_QUEUE = [
  { id: "RV-311", author: "hana-choi", body: "The ledger matched the truck, the truck matched the sample, the sample matched the cup.", hash: "9F3A…C21B" },
  { id: "RV-312", author: "table-12-guest", body: "Scanned the card at the bar — the farm GPS is right there. Answered every question we had.", hash: "44BE…07F1" },
  { id: "RV-313", author: "morning-regular", body: "Asked why the pour-over costs more. The receipt on the card is the answer.", hash: "9F3A…C21B" },
];

function ShopToday({
  lots,
  badges,
  tools,
}: {
  lots: Lot[];
  badges: TrustBadge[];
  tools: import("@/lib/fallback-data").Tool[];
}) {
  const accent = TIER_COLORS.shop;
  const farmerTools = tools.filter((t) => t.owner_tier === "farmer");
  const roasterTools = tools.filter((t) => t.owner_tier === "roaster");

  const kpis: Kpi[] = [
    { label: "MARGIN PER SKU — AVG", value: 61, suffix: "%", hero: true },
    { label: "QR SCANS TODAY", value: 142 },
    { label: "REVIEWS — AGGREGATE", value: 4.8, decimals: 1 },
    { label: "STORY-LINKED SKUS", value: "23/26" },
  ];

  const rows = SKUS.map((s) => ({ ...s, margin: ((s.price - s.cogs) / s.price) * 100 })).sort(
    (a, b) => b.margin - a.margin
  );
  const fiveOfFive = (code?: string) => {
    const lot = lots.find((l) => l.lot_code === code);
    if (!lot) return false;
    const lb = badges.filter((b) => b.lot_id === lot.id);
    return lb.length === 5 && lb.every((b) => b.status === "verified");
  };
  const topGold = fiveOfFive(rows[0]?.lotCode);
  const badgesForCode = (code: string) => {
    const lot = lots.find((l) => l.lot_code === code);
    return lot ? badges.filter((b) => b.lot_id === lot.id) : [];
  };

  return (
    <div>
      <TodayHeader tier="shop" greeting="Buy verified, tell the story, keep the margin." kpis={kpis} />

      {/* inheritance stack — green over teal, collapsed by default (app.md S4) */}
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
        {/* left — procurement ledger */}
        <Block title="PROCUREMENT LEDGER" className="xl:col-span-3" delay={0.14}>
          <ul className="bg-burlap-card divide-y divide-[var(--hairline)] border border-[var(--hairline)]">
            {PROCUREMENT.map((p, i) => (
              <motion.li
                key={p.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.2 + i * 0.06, ease: EASE }}
              >
                <TrustStrip badges={badgesForCode(p.lotCode)} subjectId={p.id} />
                <div className="px-3 py-3">
                  <p className="font-display text-base leading-snug text-ink">{p.party}</p>
                  <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                    {p.meta}
                  </p>
                </div>
              </motion.li>
            ))}
          </ul>
        </Block>

        {/* main — margin dashboard */}
        <Block title="MARGIN DASHBOARD" className="xl:col-span-6" delay={0.2}>
          <div tabIndex={0} className="bg-burlap-card overflow-x-auto border border-[var(--hairline)]">
            <table className="w-full min-w-[560px] border-collapse">
              <thead>
                <tr className="bg-fabric-deep border-b border-[var(--hairline)]">
                  {["SKU", "COGS", "PRICE", "MARGIN%", "QR SCANS", "STORY"].map((h) => (
                    <th
                      key={h}
                      className="px-3 py-2 text-left font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((s, i) => (
                  <motion.tr
                    key={s.name}
                    className="border-b border-[var(--hairline)] last:border-b-0"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, delay: 0.25 + i * 0.04, ease: EASE }}
                    style={
                      i === 0 && topGold
                        ? { boxShadow: "inset 2px 0 0 var(--gold)" }
                        : undefined
                    }
                  >
                    <td className="px-3 py-2.5 font-display text-base leading-tight text-ink">{s.name}</td>
                    <td className="px-3 py-2.5 font-mono text-xs text-ink">${s.cogs.toFixed(2)}</td>
                    <td className="px-3 py-2.5 font-mono text-xs text-ink">${s.price.toFixed(2)}</td>
                    <td className="px-3 py-2.5 font-mono text-xs font-semibold" style={{ color: accent }}>
                      {s.margin.toFixed(0)}%
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs text-ink">{s.qr}</td>
                    <td className="px-3 py-2.5">
                      {s.story ? (
                        <span className="font-mono text-[9px] font-medium uppercase tracking-[0.12em] text-[var(--status-verified)]">
                          STORY ✓ PUBLISHED
                        </span>
                      ) : (
                        <span className="font-mono text-[9px] font-medium uppercase tracking-[0.12em] text-[var(--status-review)]">
                          UNLINKED
                        </span>
                      )}
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            POS MODE — LANDSCAPE 1024 · STRIP-ONLY VIEW FOR REGISTER
          </p>
        </Block>

        {/* right — reviews + QR generator */}
        <div className="space-y-10 xl:col-span-3">
          <Block title="REVIEWS TO ANSWER" delay={0.26}>
            <ul className="bg-burlap-card divide-y divide-[var(--hairline)] border border-[var(--hairline)]">
              {REVIEW_QUEUE.map((r) => (
                <li key={r.id} className="px-3 py-3">
                  <p className="text-sm leading-relaxed text-ink">“{r.body}”</p>
                  <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                    @{r.author} · HASH {r.hash}
                  </p>
                  <Link
                    to="/app/biz?tool=review-aggregation"
                    className="mt-1 inline-block font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
                    style={{ color: accent }}
                  >
                    ANSWER →
                  </Link>
                </li>
              ))}
            </ul>
          </Block>
          <Block delay={0.32}>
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
        <Block title="WHY SHOULD I TRUST THIS COFFEE?" className="mt-12" delay={0.18}>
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
      <Block title="DISCOVERY — VERIFIED FIRST" className="mt-12" delay={0.34}>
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
          <p className="mt-1 text-xs text-slate">80/20 split receipts, Zalo delivery, and RF-DETR cherry &amp; green grading.</p>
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
          <p className="mt-1 text-xs text-slate">TRACES-NT EUDR DDS, signed Sealed Offer proofs, and 4-Ring Sovereign Shield.</p>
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
          <p className="mt-1 text-xs text-slate">Fermentation lab, NDVI alerts, Omni-Expert curriculum, and WORM Cloud SQL ledger.</p>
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
            {tier === "farmer" && <FarmerToday lots={lots} badges={badges} />}
            {tier === "roaster" && <RoasterToday lots={lots} badges={badges} tools={tools} />}
            {tier === "shop" && <ShopToday lots={lots} badges={badges} tools={tools} />}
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
