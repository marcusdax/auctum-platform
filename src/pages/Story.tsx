import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import type { Variants } from "framer-motion";
import FolioMark from "@/components/FolioMark";
import DefinitionBlock from "@/components/DefinitionBlock";
import PlateFigure from "@/components/PlateFigure";
import ProofTicker from "@/components/ProofTicker";
import GhostButton from "@/components/GhostButton";
import KickerHeader from "@/components/KickerHeader";
import ReceiptLotCard from "@/components/ReceiptLotCard";
import InheritedLayerPill from "@/components/InheritedLayerPill";
import WaxSeal from "@/components/WaxSeal";
import LadderSection from "@/components/home/LadderSection";
import DescentChapter from "@/components/home/DescentChapter";
import { fetchLots, fetchTrustBadges, fetchToolsByTier } from "@/lib/supabase";
import { FALLBACK_LOTS, FALLBACK_TRUST_BADGES, FALLBACK_TOOLS } from "@/lib/fallback-data";
import type { Lot, TrustBadge, Tool } from "@/lib/fallback-data";
import ReferralClaim from "@/components/ReferralClaim";
import { NewOnAuctum } from "@/components/NewFeatures";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const wordContainer: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};
const word: Variants = {
  hidden: { y: 24, opacity: 0 },
  show: { y: 0, opacity: 1, transition: { duration: 0.7, ease: EASE } },
};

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

/* ---------------- S1 — Hero ---------------- */

function Hero() {
  const [typed, setTyped] = useState(0);
  const phonetic = "/ˈôk-təm/ — n. [L., fr. augēre, to make greater]";

  useEffect(() => {
    const start = setTimeout(() => {
      const iv = setInterval(() => {
        setTyped((t) => {
          if (t >= phonetic.length) {
            clearInterval(iv);
            return t;
          }
          return t + 1;
        });
      }, 28);
    }, 900);
    return () => clearTimeout(start);
  }, []);

  return (
    <section className="relative border-b border-[var(--hairline)]" aria-label="AUCTUM — the word">
      <FolioMark folio="01" section="AUCTUM" />
      <div className="mx-auto grid max-w-[1296px] gap-16 px-4 pb-16 pt-20 md:px-8 md:pt-28 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <motion.p
            className="kicker"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
          >
            AUCTUM.COFFEE — DIRECT-TRADE LEDGER &amp; ARCHITECTURE
          </motion.p>
          <hr className="rule mt-4 mb-8" />
          <h1 className="statement text-[52px] leading-[1.02] text-ink md:text-[84px] lg:text-[104px]">
            <WordReveal text="Value is co-created, not extracted." />
          </h1>
          <p className="mt-8 font-mono text-sm md:text-base text-slate" role="note" aria-label={phonetic}>
            <span aria-hidden="true">{phonetic.slice(0, typed)}</span>
            <span className="animate-caret-blink text-oxblood" aria-hidden="true">
              ▌
            </span>
          </p>
          <DefinitionBlock
            className="mt-8 max-w-xl"
            definitions={[
              "A platform where farmers, collectors, warehouses, roasters, shops, importers, and drinkers write one ledger together.",
              "Proof, in writing, from origin to cup — verification is a procedure, not a promise.",
            ]}
          />
        </div>
        <div className="lg:col-span-5">
          <motion.div
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, ease: EASE, delay: 0.5 }}
          >
            <PlateFigure
              src="/plate-hero-sacks.png"
              caption="PLATE I — GREEN LOTS AWAITING LEDGER, ĐẮK LẮK"
              ratio="4/3"
              withSeal
            />
          </motion.div>
        </div>
      </div>
      <div className="flex flex-col items-center gap-2 pb-10">
        <span className="caption">DESCEND</span>
        <span className="block h-12 w-px origin-top animate-cue-line bg-[var(--ink)]" aria-hidden="true" />
      </div>
    </section>
  );
}

/* ---------------- S3 — The Creed ---------------- */

function Creed() {
  return (
    <section className="py-28 md:py-40" aria-label="The creed">
      <div className="mx-auto grid max-w-[1296px] gap-16 px-4 md:px-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <p className="kicker">THE CREED</p>
          <hr className="rule mt-4 mb-8" />
          <h2 className="statement text-4xl md:text-6xl text-ink">
            <WordReveal text="One law. One standard." />
          </h2>
          <p className="deck mt-6 max-w-2xl text-xl md:text-2xl">
            AUCTUM binds four kinds of people — farmers, roasters, shops, and the people who drink what they make —
            to a single ledger. Two pillars hold it up: a social & professional community, and small-business
            management tools. Trust sits beneath both.
          </p>
        </div>
        <div className="space-y-6 lg:col-span-5">
          {[
            { title: "THE LAW", line: "Value is co-created, not extracted.", link: "READ THE CREED", to: "/trust" },
            { title: "THE STANDARD", line: "Verified, from origin.", link: "READ THE STANDARD", to: "/trust" },
          ].map((c, i) => (
            <motion.div
              key={c.title}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.6 }}
              transition={{ duration: 0.6, ease: EASE, delay: i * 0.15 }}
              className="flex border border-[var(--hairline)]"
            >
              <span className="w-2 shrink-0 bg-[var(--oxblood)]" aria-hidden="true" />
              <div className="px-5 py-5">
                <p className="kicker">{c.title}</p>
                <p className="statement mt-3 text-2xl text-ink">{c.line}</p>
                <a href={c.to} className="mt-3 inline-block font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-oxblood">
                  {c.link} →
                </a>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
      <p className="mx-auto mt-16 max-w-[1296px] px-4 text-center font-mono text-[11px] uppercase tracking-[0.18em] text-slate md:px-8">
        IF YOU DID NOT WRITE IT DOWN, IT DID NOT HAPPEN · NUMBERS BEFORE ADJECTIVES
      </p>
    </section>
  );
}

/* ---------------- S5 — Two Pillars ---------------- */

function TwoPillars() {
  const rows: { pillar: string; items: [string, string][] }[] = [
    {
      pillar: "PILLAR I — SOCIAL & PROFESSIONAL COMMUNITY",
      items: [
        ["FEED", "knowledge bank & storytelling"],
        ["LEARN", "free education, certified courses, mentorship"],
      ],
    },
    {
      pillar: "PILLAR II — SMALL BUSINESS MANAGEMENT TOOLS",
      items: [
        ["BIZ", "inventory, orders, margins, menu, license, recipes, flavor foundry"],
        ["MARKET", "buy/sell, group buying, cherry bulk buy, custom lots from 300 kg, community compositions in 25/50 kg shares"],
      ],
    },
  ];
  return (
    <section className="border-t border-[var(--hairline)] py-28 md:py-40" aria-label="Two pillars, one hub">
      <div className="mx-auto max-w-[1296px] px-4 md:px-8">
        <KickerHeader kicker="THE ARCHITECTURE" statement={<WordReveal text="Two pillars. One hub." />} />
        <div className="mt-14 grid gap-0 md:grid-cols-2">
          {rows.map((col, ci) => (
            <div
              key={col.pillar}
              className={`${ci === 0 ? "md:border-r" : ""} border-[var(--hairline)] px-0 md:px-8 ${ci === 0 ? "md:pl-0" : ""}`}
            >
              <p className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-slate">{col.pillar}</p>
              <div className="mt-6 border-t border-[var(--hairline)]">
                {col.items.map(([name, desc]) => (
                  <div
                    key={name}
                    className="group flex items-center gap-4 border-b border-[var(--hairline)] px-2 py-5 transition-colors duration-200 hover:bg-[var(--parchment-deep)]"
                  >
                    <span className="font-display text-xl md:text-2xl text-ink">{name}</span>
                    <span className="ml-auto text-right font-mono text-[10px] md:text-[11px] uppercase tracking-[0.14em] text-slate">
                      {desc}
                    </span>
                    <span className="font-mono text-sm text-ink transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true">
                      →
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Trust node straddling the split */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.6 }}
          transition={{ duration: 0.6, ease: EASE }}
          className="relative mx-auto mt-4 max-w-md border-2 border-[var(--c-trust)] bg-burlap-card px-6 py-5 text-center md:-mt-6"
        >
          <p className="font-display text-2xl text-[var(--c-trust)]">TRUST — THE HUB</p>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            VERIFICATION · TRACEABILITY · REVIEWS · QUALITY ASSURANCE
          </p>
        </motion.div>
        <p className="mt-8 text-center font-mono text-[11px] uppercase tracking-[0.14em] text-slate">
          NAVIGATION STAYS AT FIVE ICONS. DEPTH LIVES INSIDE BIZ.
        </p>
      </div>
    </section>
  );
}

/* ---------------- S7 — Evidence ---------------- */

function Evidence({ lots, badges }: { lots: Lot[]; badges: TrustBadge[] }) {
  return (
    <section className="border-t border-[var(--hairline)] py-28 md:py-40" aria-label="Evidence — named lots, named prices">
      <div className="mx-auto max-w-[1296px] px-4 md:px-8">
        <KickerHeader
          kicker="EVIDENCE"
          statement={<WordReveal text="Named lots. Named prices." />}
          deck="Each lot is an argument for what coffee can become."
        />
        <div className="mt-14 flex snap-x snap-mandatory gap-6 overflow-x-auto pb-4 md:grid md:grid-cols-3 md:overflow-visible">
          {lots.slice(0, 3).map((lot, i) => (
            <motion.div
              key={lot.id}
              initial={{ opacity: 0, y: 28 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.6, ease: EASE, delay: i * 0.12 }}
              className="w-[85vw] max-w-[340px] shrink-0 snap-center md:w-auto md:max-w-none"
            >
              <ReceiptLotCard lot={lot} badges={badges} />
            </motion.div>
          ))}
        </div>
        <p className="mt-8 text-center font-mono text-[11px] uppercase tracking-[0.18em] text-slate">
          REALIZED FARMGATE — DRAWN FROM THE LEDGER, NOT FROM COPY.
        </p>
        <div className="mt-8 text-center">
          <GhostButton to="/app/market">OPEN THE MARKET</GhostButton>
        </div>
      </div>
    </section>
  );
}

/* ---------------- S8 — Inheritance teaser ---------------- */

function InheritanceTeaser({ farmerTools, roasterTools, shopTools }: { farmerTools: Tool[]; roasterTools: Tool[]; shopTools: Tool[] }) {
  const columns: { label: string; sub: string; rows: { color: string; tools: Tool[] }[] }[] = [
    { label: "FARMER", sub: "6 TOOLS", rows: [{ color: "var(--c-farmer)", tools: farmerTools }] },
    {
      label: "ROASTER",
      sub: "6 + 8",
      rows: [
        { color: "var(--c-farmer)", tools: farmerTools },
        { color: "var(--c-roaster)", tools: roasterTools },
      ],
    },
    {
      label: "SHOP",
      sub: "6 + 8 + 12",
      rows: [
        { color: "var(--c-farmer)", tools: farmerTools },
        { color: "var(--c-roaster)", tools: roasterTools },
        { color: "var(--c-shop)", tools: shopTools },
      ],
    },
    { label: "CONSUMER", sub: "TRUST ONLY", rows: [] },
  ];
  return (
    <section className="border-t border-[var(--hairline)] bg-fabric-deep py-28 md:py-40" aria-label="The inheritance mechanism">
      <div className="mx-auto max-w-[1296px] px-4 md:px-8">
        <KickerHeader kicker="THE MECHANISM" statement={<WordReveal text="The stack grows as you move down the chain." />} />
        <div className="mt-14 grid gap-10 md:grid-cols-4">
          {columns.map((col, ci) => (
            <div key={col.label}>
              <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-ink">
                {col.label} <span className="ml-2 text-slate">{col.sub}</span>
              </p>
              <hr className="rule mt-3 mb-4" />
              {col.rows.length === 0 ? (
                <div className="flex flex-col items-start gap-3">
                  <WaxSeal variant="light" size={40} />
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">TRANSPARENCY, NOT TOOLS</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {col.rows.map((row, ri) => (
                    <div key={ri} className="flex flex-wrap gap-1.5">
                      {row.tools.slice(0, 6).map((t, ti) => (
                        <motion.span
                          key={t.id}
                          initial={{ opacity: 0, x: -10, rotate: ti % 2 === 0 ? -1 : 1 }}
                          whileInView={{ opacity: 1, x: 0, rotate: 0 }}
                          viewport={{ once: true, amount: 0.6 }}
                          transition={{ duration: 0.35, ease: EASE, delay: ci * 0.08 + ri * 0.1 + ti * 0.04 }}
                          className="border px-1.5 py-0.5 font-mono text-[9px] tracking-[0.06em] text-ink"
                          style={{ borderColor: row.color }}
                        >
                          {t.slug}
                        </motion.span>
                      ))}
                      {row.tools.length > 6 && (
                        <span className="px-1.5 py-0.5 font-mono text-[9px] text-slate">+{row.tools.length - 6}</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="mx-auto mt-14 max-w-xl">
          <InheritedLayerPill fromTier="farmer" tools={farmerTools} autoExpandOnce />
        </div>
        <div className="mt-10 text-center">
          <GhostButton to="/doors">SEE THE DOORS</GhostButton>
        </div>
      </div>
    </section>
  );
}

/* ---------------- S9 — Closing CTA ---------------- */

function ClosingCTA() {
  const doors: [string, string][] = [
    ["FARMER", "var(--c-farmer)"],
    ["ROASTER", "var(--c-roaster)"],
    ["SHOP", "var(--c-shop)"],
    ["CONSUMER", "var(--c-consumer)"],
  ];
  return (
    <section className="border-t border-[var(--hairline)] py-28 md:py-40 text-center" aria-label="Enter through your door">
      <div className="mx-auto max-w-[1296px] px-4 md:px-8">
        <h2 className="statement text-4xl md:text-[56px] text-ink">
          <WordReveal text="Enter through your door." />
        </h2>
        <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
          {doors.map(([label, color], i) => (
            <motion.span
              key={label}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.8 }}
              transition={{ duration: 0.5, ease: EASE, delay: i * 0.08 }}
            >
              <GhostButton to={`/app?tier=${label.toLowerCase()}`} accent={color}>
                {label}
              </GhostButton>
            </motion.span>
          ))}
        </div>
        <div className="mt-14 flex items-center justify-center gap-6">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-slate">AUCTUM. VERIFIED, FROM ORIGIN.</p>
          <WaxSeal variant="light" size={48} />
        </div>
      </div>
    </section>
  );
}

/* ---------------- Page ---------------- */

export default function Story() {
  const [lots, setLots] = useState<Lot[]>(FALLBACK_LOTS);
  const [badges, setBadges] = useState<TrustBadge[]>(FALLBACK_TRUST_BADGES);
  const [farmerTools, setFarmerTools] = useState<Tool[]>(FALLBACK_TOOLS.filter((t) => t.owner_tier === "farmer"));
  const [roasterTools, setRoasterTools] = useState<Tool[]>(FALLBACK_TOOLS.filter((t) => t.owner_tier === "roaster"));
  const [shopTools, setShopTools] = useState<Tool[]>(FALLBACK_TOOLS.filter((t) => t.owner_tier === "shop"));

  useEffect(() => {
    let live = true;
    fetchLots().then((d) => live && setLots(d));
    fetchTrustBadges().then((d) => live && setBadges(d));
    fetchToolsByTier("farmer").then((d) => live && setFarmerTools(d));
    fetchToolsByTier("roaster").then((d) => live && setRoasterTools(d));
    fetchToolsByTier("shop").then((d) => live && setShopTools(d));
    return () => {
      live = false;
    };
  }, []);

  return (
    <>
      <Hero />
      <div className="mx-auto max-w-[1296px] px-4 md:px-8">
        <ReferralClaim />
      </div>
      <ProofTicker />
      <Creed />
      <LadderSection />
      <TwoPillars />
      <DescentChapter />
      <Evidence lots={lots} badges={badges} />
      <InheritanceTeaser farmerTools={farmerTools} roasterTools={roasterTools} shopTools={shopTools} />
      <NewOnAuctum />
      <ClosingCTA />
    </>
  );
}
