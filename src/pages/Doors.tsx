import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import type { Variants } from "framer-motion";
import FolioMark from "@/components/FolioMark";
import GhostButton from "@/components/GhostButton";
import InheritedLayerPill from "@/components/InheritedLayerPill";
import LedgerRow from "@/components/LedgerRow";
import PlateFigure from "@/components/PlateFigure";
import DoorSubNav from "@/components/doors/DoorSubNav";
import { CONSUMER_CHIPS, toolsForTier } from "@/components/doors/registry";
import { fetchTools } from "@/lib/supabase";
import { FALLBACK_TOOLS } from "@/lib/fallback-data";
import type { Tool } from "@/lib/fallback-data";
import { DoorNew } from "@/components/NewFeatures";
import { DESK_BADGES } from "@/lib/auctumBrandAssets";
import { GUIDES } from "@/lib/guides";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const wordContainer: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};
const word: Variants = {
  hidden: { y: 24, opacity: 0 },
  show: { y: 0, opacity: 1, transition: { duration: 0.7, ease: EASE } },
};

/** Word-by-word Fraunces statement reveal (design.md §4). */
function WordReveal({ text, className = "" }: { text: string; className?: string }) {
  return (
    <motion.span
      className={className}
      variants={wordContainer}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.8 }}
    >
      <span className="sr-only">{text}</span>
      {text.split(" ").map((w, i) => (
        <motion.span key={i} variants={word} className="inline-block will-change-transform" aria-hidden="true">
          {w}
          {i < text.split(" ").length - 1 ? "\u00A0" : ""}
        </motion.span>
      ))}
    </motion.span>
  );
}

const staggerList: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.1 } },
};
const staggerItem: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } },
};
const chipList: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.05 } },
};
const chipItem: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE } },
};

/* ------------------------------------------------------------------ */
/* S1 — Page header                                                    */
/* ------------------------------------------------------------------ */

const ORIENTATION = [
  { label: "FARMER 17 TOOLS", color: "var(--c-farmer)" },
  { label: "ROASTER +19", color: "var(--c-roaster)" },
  { label: "SHOP +20", color: "var(--c-shop)" },
  { label: "CUPPER TRUST-ONLY", color: "var(--c-consumer)" },
];

function PageHeader() {
  return (
    <section className="relative border-b border-[var(--hairline)]" aria-label="The Four Doors — orientation">
      <FolioMark folio="02" section="THE DOORS" />
      <div className="mx-auto max-w-[1296px] px-4 pb-16 pt-20 md:px-8 md:pt-28">
        <motion.p className="kicker" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
          CHOOSE YOUR TIER
        </motion.p>
        <hr className="rule mt-4 mb-8" />
        <h1 className="statement text-[44px] leading-[1.02] text-ink md:text-[72px]">
          <WordReveal text="Four doors. One ledger." />
        </h1>
        <p className="deck mt-6 max-w-2xl text-xl md:text-2xl">
          There are only four kinds of people here. Each door keeps everything the last one built — and adds.
        </p>

        {/* orientation ledger row — segments light in sequence L→R */}
        <motion.p
          className="mt-10 flex flex-wrap items-center gap-x-3 gap-y-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em]"
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.4 } } }}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.8 }}
          aria-label="FARMER 17 TOOLS → ROASTER +19 → SHOP +20 → CUPPER TRUST-ONLY"
        >
          {ORIENTATION.map((seg, i) => (
            <motion.span
              key={seg.label}
              className="flex items-center gap-3"
              variants={{
                hidden: { opacity: 0.15 },
                show: { opacity: 1, transition: { duration: 0.4, ease: "linear" } },
              }}
            >
              <span style={{ color: seg.color }}>{seg.label}</span>
              {i < ORIENTATION.length - 1 && <span className="text-oxblood" aria-hidden="true">→</span>}
            </motion.span>
          ))}
        </motion.p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Shared chapter furniture                                            */
/* ------------------------------------------------------------------ */

/** 3px accumulating tier strip — wipes L→R on entry, segment by segment. */
function ChapterStrip({ colors }: { colors: string[] }) {
  return (
    <div className="flex h-[3px] w-full" aria-hidden="true">
      {colors.map((c, i) => (
        <motion.span
          key={i}
          className="h-full flex-1 origin-left"
          style={{ backgroundColor: c }}
          initial={{ scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true, amount: 0.9 }}
          transition={{ duration: 0.4, ease: "linear", delay: i * 0.2 }}
        />
      ))}
    </div>
  );
}

interface Benefit {
  name: string;
  evidence: string;
}

function BenefitRows({ benefits }: { benefits: Benefit[] }) {
  return (
    <motion.div
      className="mt-10 border-t border-[var(--hairline)]"
      variants={staggerList}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.2 }}
    >
      {benefits.map((b, i) => (
        <motion.div key={b.name} variants={staggerItem}>
          <LedgerRow index={String(i + 1).padStart(2, "0")} name={b.name} descriptor={b.evidence} />
        </motion.div>
      ))}
    </motion.div>
  );
}

/** Mono outline chips in the tier color. */
function ToolChips({ tools, color }: { tools: readonly string[] | Tool[]; color: string }) {
  const slugs = tools.map((t) => (typeof t === "string" ? t : t.slug));
  return (
    <motion.ul
      className="mt-6 flex flex-wrap gap-2"
      variants={chipList}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.3 }}
      aria-label="Native tools"
    >
      {slugs.map((s) => (
        <motion.li
          key={s}
          variants={chipItem}
          className="border px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em]"
          style={{ borderColor: color, color }}
        >
          {s}
        </motion.li>
      ))}
    </motion.ul>
  );
}

/** Native tool cards — hairline card, 2px tier accent strip, mono slug. */
function NativeToolCards({ tools, color, columns = 2 }: { tools: Tool[]; color: string; columns?: 2 | 3 }) {
  return (
    <motion.ul
      className={`mt-4 grid gap-2 ${columns === 3 ? "grid-cols-2 md:grid-cols-3" : "grid-cols-2"}`}
      variants={chipList}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.2 }}
      aria-label="Native tools"
    >
      {tools.map((t) => (
        <motion.li
          key={t.id}
          variants={chipItem}
          className="bg-fabric-parchment border border-[var(--hairline)] px-3 py-2.5"
          style={{ borderTopWidth: 2, borderTopColor: color }}
        >
          <p className="font-mono text-[11px] font-medium text-ink">{t.slug}</p>
          <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">{t.name}</p>
        </motion.li>
      ))}
    </motion.ul>
  );
}

interface ChapterShellProps {
  id: string;
  colors: string[];
  children: React.ReactNode;
  ariaLabel: string;
}

function ChapterShell({ id, colors, children, ariaLabel }: ChapterShellProps) {
  return (
    <section id={id} aria-label={ariaLabel} className="scroll-mt-28">
      <ChapterStrip colors={colors} />
      <div className="mx-auto grid max-w-[1296px] gap-12 px-4 py-16 md:px-8 md:py-24 lg:grid-cols-12 lg:gap-16">
        {children}
      </div>
    </section>
  );
}

function ChapterHeading({
  color,
  kicker,
  statement,
  deck,
}: {
  color: string;
  kicker: string;
  statement: string;
  deck: string;
}) {
  return (
    <>
      <p className="kicker" style={{ color }}>
        {kicker}
      </p>
      <hr className="rule mt-4 mb-8" />
      <h2 className="statement text-4xl leading-[1.05] text-ink md:text-[56px]">
        <WordReveal text={statement} />
      </h2>
      <p className="deck mt-6 max-w-xl text-lg md:text-xl">{deck}</p>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* S2 — Door 01: Farmers                                               */
/* ------------------------------------------------------------------ */

const FARMER_BENEFITS: Benefit[] = [
  { name: "Higher margins", evidence: 'BIZ: "$X MORE PER KG THAN LAST YEAR" + BENCHMARK' },
  { name: "Free education", evidence: "LEARN: 6 TRACKS, CERTIFIED, VIETNAMESE-FIRST, OFFLINE" },
  { name: "New revenue", evidence: "MARKET: CHERRY BULK BUY, GROUP-BUY" },
  { name: "Better quality", evidence: "TRUST: AGRONOMY SCORECARDS PER PLOT" },
  { name: "A floor that holds", evidence: "BIZ: INCOME-GUARANTEE TRACKER — $3.00/LB" },
];

function FarmerDoor({ tools }: { tools: Tool[] }) {
  const c = "var(--c-farmer)";
  return (
    <ChapterShell id="farmer" colors={[c]} ariaLabel="Door 01 — Farmers">
      <div className="lg:col-span-6">
        <ChapterHeading
          color={c}
          kicker="DOOR 01 — FARMERS · PRODUCERS & GROWERS"
          statement="Grow more, sell higher, learn free."
          deck="Mobile-first, offline-first, one-thumb. The field is the office; the ledger travels in a pocket."
        />
        <BenefitRows benefits={FARMER_BENEFITS} />
        <DoorNew door="farmer" color={c} />
        <ToolChips tools={tools} color={c} />
        <p className="caption mt-6">BUILT FOR 390PX · OFFLINE PRE-CACHE · IDEMPOTENT SYNC</p>
        <div className="mt-8">
          <GhostButton to="/account?mode=signup&persona=farmer" accent={c}>
            ENTER AS FARMER
          </GhostButton>
        </div>
        {/* growth-loop row */}
        <div className="mt-8 border border-[var(--hairline)] p-4 md:p-5">
          <p className="font-display text-xl italic text-ink">Become a processor?</p>
          <p className="mt-2 font-mono text-[10px] md:text-[11px] font-medium uppercase tracking-[0.14em] text-slate">
            <span className="text-oxblood">EXPAND TO ROASTER →</span> — KEEPS YOUR DATA, YOUR TOOLS, YOUR TRUST
            PROFILE. ONE ACCOUNT.
          </p>
        </div>
      </div>
      <div className="lg:col-span-6">
        <motion.div
          initial={{ opacity: 0, y: 32 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.7, ease: EASE }}
        >
          <PlateFigure src="/plate-farmer-portrait.png" caption="PLATE II — PRODUCER, ĐẮK LẮK" ratio="4/5" />
        </motion.div>
      </div>
    </ChapterShell>
  );
}

/* ------------------------------------------------------------------ */
/* S3 — Door 02: Roasters & Distillers                                 */
/* ------------------------------------------------------------------ */

const ROASTER_BENEFITS: Benefit[] = [
  { name: "Author the lot itself", evidence: "FLAVOR FOUNDRY — NINE DIALS → RECIPE VERSION → RFQ" },
  { name: "Diversify the menu", evidence: "CATALOG BUILDER" },
  { name: "Market with proof", evidence: "BRANDED POST COMPOSER" },
  { name: "Buy without fear", evidence: "COUNTERPARTY SCORING — SCAMMER RESISTANT" },
  { name: "Buy together", evidence: "GROUP PURCHASING" },
  { name: "Stay licensed", evidence: "LIQUOR-LICENSE MODULE (DISTILLERS)" },
];

function RoasterDoor({ farmerTools, roasterTools }: { farmerTools: Tool[]; roasterTools: Tool[] }) {
  const c = "var(--c-roaster)";
  return (
    <ChapterShell id="roaster" colors={["var(--c-farmer)", c]} ariaLabel="Door 02 — Roasters & Distillers">
      <div className="lg:col-span-6">
        <ChapterHeading
          color={c}
          kicker="DOOR 02 — ROASTERS & DISTILLERS · PROCESSORS & PRODUCERS"
          statement="Source with proof, roast with confidence, sell with story."
          deck="Desktop and tablet. Everything the farmer had, plus the tools of transformation."
        />
        <BenefitRows benefits={ROASTER_BENEFITS} />
        <DoorNew door="roaster" color={c} />
      </div>
      <div className="lg:col-span-6">
        <motion.div
          initial={{ opacity: 0, y: 32 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.7, ease: EASE }}
        >
          <PlateFigure src="/plate-roaster-cellar.png" caption="PLATE III — THE FERMENTATION CELLAR" ratio="3/2" />
        </motion.div>
        {/* the signature demo — inherited layer renders first, native second */}
        <div className="mt-10">
          <InheritedLayerPill fromTier="farmer" tools={farmerTools} autoExpandOnce />
          <p className="caption mt-6">CORE FOUNDATION LAYER — {roasterTools.length} SPOTLIGHT WORKFLOWS (19 IN FULL DESK)</p>
          <NativeToolCards tools={roasterTools} color={c} />
          {/* Flavor Foundry — what it is, how to use it, what it costs */}
          <div className="mt-8 border border-[var(--hairline)] p-5 md:p-6">
            <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-ink">FLAVOR FOUNDRY — NINE DIALS. ONE AUTHORED LOT.</p>
            <p className="deck mt-4 text-base">
              Inside Recipe Versioning: turn nine process dials — ripeness, mucilage, strain, temperature, time, oxygen, agitation,
              drying, rest — and four roast dials, and watch the predicted cup move across nine sensory families. Save the board as
              the recipe's next hash-chained version, or brief the Foundry and get quotes from verified mills.
            </p>
            <p className="deck mt-3 text-base">
              <strong className="text-ink">HOUSE</strong> from 5 bags / 300 kg · <strong className="text-ink">SEMI</strong> from 10 bags /
              600 kg · <strong className="text-ink">DE NOVO</strong> research lots, 6–18 months. Included with Roaster Pro ($79/mo); lots
              are quoted per kg on the RFQ, with the farmer's $3.00/lb floor as the base. Under the minimum? Join a <strong className="text-ink">Community Composition</strong> —
              25 or 50 kg shares of a pooled lot, priced per kg, or share your own profile for others to join.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <GhostButton to="/app/biz?tool=recipe-versioning&tab=flavor-foundry" accent={c}>
                OPEN THE FOUNDRY
              </GhostButton>
              <GhostButton to="/app/market?tab=community" accent={c}>
                COMMUNITY COMPOSITIONS
              </GhostButton>
              <GhostButton to="/pricing" accent={c}>
                ROASTER PRO
              </GhostButton>
            </div>
          </div>
          <div className="mt-8">
            <GhostButton to="/account?mode=signup&persona=roaster" accent={c}>
              ENTER AS ROASTER
            </GhostButton>
          </div>
        </div>
      </div>
    </ChapterShell>
  );
}

/* ------------------------------------------------------------------ */
/* S4 — Door 03: Shops & Bars                                          */
/* ------------------------------------------------------------------ */

const SHOP_BENEFITS: Benefit[] = [
  { name: "Margin per SKU", evidence: "MARGIN DASHBOARD HERO" },
  { name: "Story tied to stock", evidence: "STORY COMPOSER ↔ PROCUREMENT LEDGER" },
  { name: "Scan-to-story per SKU", evidence: "QR TRACEABILITY" },
  { name: "Reviews that compound", evidence: "AGGREGATION + GOOGLE LINK + SCHEMA.ORG EXPORT" },
];

function ShopDoor({
  farmerTools,
  roasterTools,
  shopTools,
}: {
  farmerTools: Tool[];
  roasterTools: Tool[];
  shopTools: Tool[];
}) {
  const c = "var(--c-shop)";
  return (
    <ChapterShell id="shop" colors={["var(--c-farmer)", "var(--c-roaster)", c]} ariaLabel="Door 03 — Shops & Bars">
      <div className="lg:col-span-6">
        <ChapterHeading
          color={c}
          kicker="DOOR 03 — SHOPS & BARS · RETAILERS & RESELLERS"
          statement="Buy verified, tell the story, keep the margin."
          deck="Desktop, POS, and mobile. Inherits the 36 farm and roaster workflows, plus 20 dedicated shop tools."
        />
        <BenefitRows benefits={SHOP_BENEFITS} />
        <DoorNew door="shop" color={c} />
        <div className="mt-10">
          <GhostButton to="/account?mode=signup&persona=shop" accent={c}>
            ENTER AS SHOP
          </GhostButton>
        </div>
      </div>
      <div className="lg:col-span-6">
        <motion.div
          initial={{ opacity: 0, y: 32 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.7, ease: EASE }}
        >
          <PlateFigure src="/plate-shop-bar.png" caption="PLATE IV — THE COUNTER LEDGER" ratio="3/2" />
        </motion.div>
        {/* stacked accordion demo — the visible stack assembles top-down */}
        <p
          className="mt-10 font-mono text-[11px] font-medium uppercase tracking-[0.18em]"
          style={{ color: c }}
        >
          {farmerTools.length + roasterTools.length} CORE FOUNDATION WORKFLOWS INHERITED (36 TOTAL IN DESK)
        </p>
        <div className="mt-4 space-y-3">
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.6 }}
            transition={{ duration: 0.45, ease: EASE }}
          >
            <InheritedLayerPill fromTier="farmer" tools={farmerTools} />
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.6 }}
            transition={{ duration: 0.45, ease: EASE, delay: 0.15 }}
          >
            <InheritedLayerPill fromTier="roaster" tools={roasterTools} />
          </motion.div>
        </div>
        <p className="caption mt-6">CORE FOUNDATION LAYER — {shopTools.length} SPOTLIGHT WORKFLOWS (20 IN FULL DESK)</p>
        <NativeToolCards tools={shopTools} color={c} columns={3} />
      </div>
    </ChapterShell>
  );
}

/* ------------------------------------------------------------------ */
/* S5 — Door 04: Consumers                                             */
/* ------------------------------------------------------------------ */

const CONSUMER_BENEFITS: Benefit[] = [
  { name: "Trust as home", evidence: "DEFAULT TAB" },
  { name: "Scan the bag", evidence: "AUCTUM PROVENANCE CHECK QR — NO SIGN-IN" },
  { name: "Follow the farm", evidence: "FOLLOW GRAPH" },
  { name: "Find the real", evidence: "VERIFIED DISCOVERY" },
];

function ConsumerDoor() {
  const c = "var(--c-consumer)";
  return (
    <ChapterShell
      id="consumer"
      colors={["var(--c-farmer)", "var(--c-roaster)", "var(--c-shop)", c]}
      ariaLabel="Door 04 — Consumers"
    >
      <div className="lg:col-span-6">
        <ChapterHeading
          color={c}
          kicker="DOOR 04 — CONSUMERS · END USERS & COMMUNITY"
          statement="Know where it came from, know who made it, know it's real."
          deck="Mobile-first, QR-native. Your first tab is Trust — the answer to 'why should I trust this coffee?'"
        />
        <BenefitRows benefits={CONSUMER_BENEFITS} />
        <DoorNew door="consumer" color={c} />
        <div className="mt-10">
          <GhostButton to="/account?mode=signup&persona=consumer" accent={c}>
            ENTER AS CONSUMER
          </GhostButton>
        </div>
      </div>
      <div className="lg:col-span-6">
        <motion.div
          initial={{ opacity: 0, y: 32 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.7, ease: EASE }}
        >
          <PlateFigure src="/plate-consumer-cup.png" caption="PLATE V — SCAN-TO-STORY" ratio="4/5" />
        </motion.div>
        {/* what consumers inherit — transparency, not tools */}
        <div className="mt-10 border border-[var(--hairline)] p-5 md:p-6">
          <div className="flex items-center gap-3">
            <svg viewBox="0 0 120 120" width="20" height="20" fill="none" stroke={c} strokeWidth="5" aria-hidden="true">
              <circle cx="60" cy="60" r="52" strokeDasharray="10 12" />
              <path d="M60 24 L68 52 L60 60 L52 52 Z" fill={c} stroke="none" />
              <line x1="60" y1="60" x2="60" y2="96" />
            </svg>
            <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-ink">
              TRANSPARENCY, NOT TOOLS.
            </p>
          </div>
          <ToolChips tools={CONSUMER_CHIPS} color={c} />
          <p className="deck mt-5 text-base">
            Consumers never see business tools. They inherit the receipts.
          </p>
        </div>

        {/* cupping — participate, get tagged into the verified record, and Cupper Pro */}
        <div className="mt-6 border border-[var(--hairline)] p-5 md:p-6">
          <div className="flex items-center gap-3">
            <svg viewBox="0 0 120 120" width="20" height="20" fill="none" stroke={c} strokeWidth="5" aria-hidden="true">
              <circle cx="60" cy="60" r="52" strokeDasharray="10 12" />
              <path d="M60 24 L68 52 L60 60 L52 52 Z" fill={c} stroke="none" />
              <line x1="60" y1="60" x2="60" y2="96" />
            </svg>
            <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-ink">
              CUP IT YOURSELF. GET WRITTEN IN.
            </p>
          </div>
          <p className="deck mt-4 text-base">
            Earn a cupping credential free in Learn, and you can convene a public cupping table on any lot — a real,
            scheduled cupping event, open to the other certified cuppers who join it. Scores stay blind until the
            table closes, the same SCA protocol a roaster's own QC desk uses.
          </p>
          <p className="deck mt-3 text-base">
            Closing the table doesn't just score the coffee — it writes it in. The result publishes to the table's
            own space, and once the farmer and the roaster each accept it, it's tagged straight into <em>their</em>{" "}
            verified spaces too. It also lands on the lot's own public ledger: the same scorecard — total, the ten
            SCA attributes, who cupped it — that anyone scanning the bag can read on its page, forever.
          </p>
          <p className="deck mt-3 text-base">
            <strong className="text-ink">Cupper Pro</strong> ($19/mo) is for cuppers who want to taste more:
            everything above, plus up to 3 sample packages a month from roasters and shops on the platform, free
            with the plan.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <GhostButton to="/app/feed?tab=spaces" accent={c}>
              CONVENE A TABLE
            </GhostButton>
            <GhostButton to="/pricing" accent={c}>
              CUPPER PRO
            </GhostButton>
          </div>
        </div>
      </div>
    </ChapterShell>
  );
}

/* ------------------------------------------------------------------ */
/* S6 — The Upgrade Path                                               */
/* ------------------------------------------------------------------ */

const FLOW_NODES = ["FARMER ACCOUNT", "+ ROASTER TIER", "+ SHOP TIER"];

function UpgradePath() {
  return (
    <section id="upgrade" aria-label="The upgrade path" className="bg-fabric-deep scroll-mt-28">
      <div className="mx-auto max-w-[1296px] px-4 py-20 md:px-8 md:py-28">
        <p className="kicker">THE GROWTH LOOP</p>
        <hr className="rule mt-4 mb-8" />
        <h2 className="statement text-4xl text-ink md:text-6xl">
          <WordReveal text="Tiers expand. Nothing is lost." />
        </h2>

        {/* horizontal flow — mono nodes connected by oxblood arrows */}
        <motion.div
          className="mt-12 flex flex-col items-stretch gap-3 md:flex-row md:items-center"
          variants={staggerList}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.4 }}
        >
          {FLOW_NODES.map((n, i) => (
            <motion.div key={n} variants={staggerItem} className="flex flex-col items-stretch gap-3 md:flex-row md:items-center">
              <span className="bg-fabric-parchment border border-[var(--ink)] px-5 py-3 text-center font-mono text-xs font-medium uppercase tracking-[0.18em] text-ink">
                {n}
              </span>
              {i < FLOW_NODES.length - 1 && (
                <span className="self-center font-mono text-lg text-oxblood" aria-hidden="true">
                  <span className="hidden md:inline">→</span>
                  <span className="md:hidden">↓</span>
                </span>
              )}
            </motion.div>
          ))}
        </motion.div>
        <div className="mt-4 overflow-hidden">
          <motion.p
            className="border-b border-[var(--hairline)] pb-2 text-center font-mono text-[10px] md:text-[11px] font-medium uppercase tracking-[0.18em] text-slate"
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.5 }}
          >
            SAME DATA · SAME TOOLS · SAME TRUST PROFILE — ONE ACCOUNT
          </motion.p>
        </div>

        <p className="deck mt-10 max-w-2xl text-xl md:text-2xl">
          A farmer who becomes a roaster keeps every harvest log, every scorecard, every review. The ledger does not
          believe in starting over.
        </p>
        <div className="mt-8">
          <GhostButton onClick={() => document.getElementById("farmer")?.scrollIntoView({ behavior: "smooth" })}>
            BACK TO DOOR 01
          </GhostButton>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

const COLLECTOR_BENEFITS: Benefit[] = [
  { name: "80/20 Pass-Through Register", evidence: "≥80% OF REVENUE SHARE TO NAMED FARMER · COLLECTOR MARGIN ≤20%" },
  { name: "Two-language split receipts", evidence: "WEIGHT, FLOOR AND NET PAYMENT, READY TO COPY INTO ZALO OR SMS" },
  { name: "Green grading by count", evidence: "ESTIMATED GRADE FROM THE DEFECTS YOU COUNT · CAMERA GRADING PLANNED" },
  { name: "Multi-farm EUDR overlap screen", evidence: "BOX-AROUND-PLOT CHECK BEFORE STATION AGGREGATION" },
];

const STEWARD_BENEFITS: Benefit[] = [
  { name: "Operator DDS Desk (EUDR)", evidence: "PREVIEW · FILING AND AUDIT EXPORT ARE NOT CONNECTED YET" },
  { name: "Sealed Offer Sheet", evidence: "PLANNED · SIGNED SUMMARY WITH PRIVATE FIELDS WITHHELD" },
  { name: "Sovereign Shield & 4-Ring Firewall", evidence: "SEALS FARMER IDENTITIES & FOB MARGINS INSIDE RING 3" },
  { name: "Container & Soluble mass balance", evidence: "2.6:1 SOLUBLE EXTRACT & CONTAINER SEAL LEDGER CHECKS" },
  { name: "TimesFM & PRINCE federated corridor", evidence: "ILLUSTRATIVE PRICE BAND TODAY · BENCHMARKS PLANNED" },
];

const WAREHOUSE_BENEFITS: Benefit[] = [
  { name: "Fail-closed 48-hour release gate", evidence: "HOLDS MOISTURE ABOVE 12.5%, ERH >=75%, OR COUNT MISMATCHES UNTIL DUAL SIGN-OFF" },
  { name: "Multi-sensor rack ERH & climate log", evidence: "WORST-SENSOR-WINS STRATIFICATION CHECKS · SILENCE IS NEVER PROOF" },
  { name: "Pre-funded fractional bag splits", evidence: "22 / 25 / 50 LB POOLS · FLOOR-VERIFIED BEFORE BUYER BOARD OPENS" },
  { name: "Consent-gated pallet consolidation", evidence: "SAVES PALLETS ACROSS IMPORTERS ONLY WITH EXPLICIT SHARING CONSENT" },
  { name: "Shadow X12 944/945 & EPCIS 2.0", evidence: "ZERO WMS RIP-AND-REPLACE · 90-DAY READ-ONLY SHADOW PILOT" },
];

function CollectorPartnerDoor() {
  const c = "var(--c-farmer)";
  return (
    <ChapterShell id="collector" colors={[c, "var(--gold)"]} ariaLabel="Partner Desk — Origin Collectors & Wet Mills">
      <div className="lg:col-span-6">
        <ChapterHeading
          color={c}
          kicker="PARTNER DESK — ORIGIN COLLECTORS & WET MILLS"
          statement="Aggregate cherry cleanly. Split every dollar in the open."
          deck="Built for village collectors, buying stations, and wet mills connecting smallholders to verified exporters."
        />
        <BenefitRows benefits={COLLECTOR_BENEFITS} />
        <div className="mt-8 flex flex-wrap gap-3">
          <GhostButton to="/collector" accent={c}>
            OPEN COLLECTOR FIELD DESK
          </GhostButton>
          <GhostButton to="/account?mode=signup&persona=farmer&desk=collector" accent={c}>
            SIGN UP AS COLLECTOR
          </GhostButton>
          <GhostButton href={GUIDES.collector.href} accent={c}>
            GUIDE 08 (PDF)
          </GhostButton>
        </div>
      </div>
      <div className="lg:col-span-6">
        <div className="bg-burlap-card border border-[var(--hairline)] p-6">
          <img
            src={DESK_BADGES.collector.svgHref}
            alt={DESK_BADGES.collector.title}
            width={420}
            height={112}
            className="mb-5 h-auto w-full max-w-[360px] border border-[var(--hairline)]"
          />
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em]" style={{ color: c }}>
            THE 80/20 REGISTER RULE — SETTLEMENT INTEGRITY
          </p>
          <p className="deck mt-3 text-base">
            Collectors do real physical aggregation, moisture sorting, and station hauling. Instead of hiding spread behind opaque farmgate deductions, AUCTUM separates the base $3.00/lb True Price Floor from revenue-share upside: at least 80% routes directly to the named producer and up to 20% pays the station partner.
          </p>
          <ul className="mt-5 grid gap-2 sm:grid-cols-2">
            {[
              "Two-language farmer receipts to copy into Zalo or SMS",
              "Wet-mill cherry-to-parchment yield ledger",
              "Station plot polygon overlap screen",
              "Synced offline-first on 390px phones",
            ].map((item) => (
              <li key={item} className="bg-fabric-parchment border border-[var(--hairline)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink">
                {item}
              </li>
            ))}
          </ul>
          <p className="mt-4 flex flex-wrap gap-4 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            <a href={GUIDES.onePagerCollector.href} target="_blank" rel="noopener" className="underline hover:text-ink">
              Collector One-Pager (PDF) →
            </a>
            <a href={GUIDES.collectorStewardBrochure.href} target="_blank" rel="noopener" className="underline hover:text-ink">
              Collector &amp; Steward Brochure (PDF) →
            </a>
          </p>
        </div>
      </div>
    </ChapterShell>
  );
}

function StewardDoor() {
  const c = "var(--c-steward)";
  return (
    <ChapterShell
      id="steward"
      colors={["var(--c-farmer)", "var(--c-roaster)", "var(--c-shop)", c]}
      ariaLabel="Door 06 — The Steward"
    >
      <div className="lg:col-span-6">
        <ChapterHeading
          color={c}
          kicker="DOOR 06 — THE STEWARD · GREEN-COFFEE IMPORTERS & EXPORT HOUSES"
          statement="Proof without exposure."
          deck="Importers are the legal EUDR Operator between hundreds of farms and hundreds of roasters — proving compliance and floor pass-through without leaking supplier lists."
        />
        <BenefitRows benefits={STEWARD_BENEFITS} />
        <div className="mt-8 flex flex-wrap gap-3">
          <GhostButton to="/steward" accent={c}>
            OPEN THE STEWARD DESK
          </GhostButton>
          <GhostButton to="/account?mode=signup&persona=roaster&desk=steward" accent={c}>
            SIGN UP AS STEWARD
          </GhostButton>
          <GhostButton href={GUIDES.steward.href} accent={c}>
            GUIDE 09 (PDF)
          </GhostButton>
          <GhostButton to="/scan/lot-001?ring=sealed" accent={c}>
            INSPECT RING 2 SEALED QR
          </GhostButton>
        </div>
      </div>
      <div className="lg:col-span-6">
        <div className="bg-burlap-card border border-[var(--hairline)] p-6">
          <img
            src={DESK_BADGES.steward.svgHref}
            alt={DESK_BADGES.steward.title}
            width={420}
            height={112}
            className="mb-5 h-auto w-full max-w-[360px] border border-[var(--hairline)]"
          />
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em]" style={{ color: c }}>
            4-RING CRYPTOGRAPHIC RELATIONSHIP FIREWALL
          </p>
          <div className="mt-4 space-y-2">
            {[
              ["RING 1 · PUBLIC CONSUMER QR", "Lot story, farm region, roast curve & verified seals — zero buyer PII."],
              ["RING 2 · SEALED OFFER SHEET", "Signed Ed25519 summary proofs confirming EUDR & $3.00/lb floor while withholding vendor identities."],
              ["RING 3 · IMPORTER / EXPORTER VAULT", "Encrypted contracts, customs mass-balance (2.6:1 soluble rule) & per-buyer grant matrix."],
              ["RING 4 · IN-COUNTRY DATA NODE", "Geopandas WGS84 farm polygons & tombstone erasure controls at origin."],
            ].map(([ring, desc]) => (
              <div key={ring} className="bg-fabric-parchment border border-[var(--hairline)] p-3">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em]" style={{ color: c }}>
                  {ring}
                </p>
                <p className="mt-1 text-xs text-ink">{desc}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            DOOR 06 LADDER: EXPORTER $499/MO · IMPORT HOUSE $1,499/MO · MASTERNEX $2,000/MO — BILLING OFF UNTIL APRIL 1, 2027 (M4)
          </p>
          <p className="mt-3 flex flex-wrap gap-4 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            <a href={GUIDES.onePagerSteward.href} target="_blank" rel="noopener" className="underline hover:text-ink">
              Steward One-Pager (PDF) →
            </a>
            <a href={GUIDES.collectorStewardBrochure.href} target="_blank" rel="noopener" className="underline hover:text-ink">
              Collector &amp; Steward Brochure (PDF) →
            </a>
          </p>
        </div>
      </div>
    </ChapterShell>
  );
}

function WarehousePartnerDoor() {
  const c = "var(--c-steward)";
  return (
    <ChapterShell
      id="warehouse"
      colors={[c, "var(--c-roaster)", "var(--oxblood)"]}
      ariaLabel="Partner Desk — Green-Coffee Warehouses & 3PL Hubs"
    >
      <div className="lg:col-span-6">
        <ChapterHeading
          color={c}
          kicker="PARTNER DESK — GREEN-COFFEE WAREHOUSES & 3PL HUBS"
          statement="Verify custody, condition, and authority before every release."
          deck="Purpose-built for port-adjacent green coffee storage and distribution facilities protecting a 48-hour release buffer across multiple importers."
        />
        <BenefitRows benefits={WAREHOUSE_BENEFITS} />
        <div className="mt-8 flex flex-wrap gap-3">
          <GhostButton to="/warehouse" accent={c}>
            OPEN WAREHOUSE DESK
          </GhostButton>
          <GhostButton to="/pricing#warehouse-partners" accent={c}>
            MODEL SPLIT ECONOMICS
          </GhostButton>
          <GhostButton href={GUIDES.warehouse.href} accent={c}>
            GUIDE 10 (PDF)
          </GhostButton>
        </div>
      </div>
      <div className="lg:col-span-6">
        <div className="bg-burlap-card border border-[var(--hairline)] p-6">
          <img
            src={DESK_BADGES.warehouse.svgHref}
            alt={DESK_BADGES.warehouse.title}
            width={420}
            height={112}
            className="mb-5 h-auto w-full max-w-[360px] border border-[var(--hairline)]"
          />
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em]" style={{ color: c }}>
            FIVE JOINT REVENUE STREAMS · ZERO WMS RIP-AND-REPLACE
          </p>
          <p className="deck mt-3 text-base">
            Run a 90-day read-only shadow pilot beside your existing WMS. Warehouses keep 100% of storage and split-handling revenue on their own WR#/DO# statements while earning opt-in Track 1 AUCTUM plan credits when tenants subscribe.
          </p>
          <ul className="mt-5 grid gap-2 sm:grid-cols-2">
            {[
              "48-hour release clock & 10 AM PST cutoff",
              "Multi-sensor ERH 75% quality-ceiling guard",
              "6 × 25 lb split pools ($7.77/box break-even)",
              "Retained-sample integer-gram custody log",
            ].map((item) => (
              <li key={item} className="bg-fabric-parchment border border-[var(--hairline)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink">
                {item}
              </li>
            ))}
          </ul>
          <p className="mt-4 flex flex-wrap gap-4 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            <a href={GUIDES.onePagerWarehouse.href} target="_blank" rel="noopener" className="underline hover:text-ink">
              Warehouse One-Pager (PDF) →
            </a>
            <a href={GUIDES.warehouse.href} target="_blank" rel="noopener" className="underline hover:text-ink">
              Guide 10 Manual (PDF) →
            </a>
          </p>
        </div>
      </div>
    </ChapterShell>
  );
}

export default function Doors() {
  const [liveTools, setLiveTools] = useState<Tool[]>(FALLBACK_TOOLS);

  /* honor /doors#<chapter> deep links (e.g. from the pricing CTA chips) */
  useEffect(() => {
    const id = window.location.hash.replace(/^#/, "");
    if (!id) return;
    const t = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
    }, 350);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchTools().then((t) => {
      if (!cancelled) setLiveTools(t);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const farmerTools = toolsForTier(liveTools, "farmer");
  const roasterTools = toolsForTier(liveTools, "roaster");
  const shopTools = toolsForTier(liveTools, "shop");

  return (
    <>
      <PageHeader />
      <DoorSubNav />
      <FarmerDoor tools={farmerTools} />
      <CollectorPartnerDoor />
      <RoasterDoor farmerTools={farmerTools} roasterTools={roasterTools} />
      <ShopDoor farmerTools={farmerTools} roasterTools={roasterTools} shopTools={shopTools} />
      <ConsumerDoor />
      <StewardDoor />
      <WarehousePartnerDoor />
      <UpgradePath />
    </>
  );
}
