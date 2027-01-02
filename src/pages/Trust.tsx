import { useEffect, useRef, useState } from "react";
import { motion, useInView, useMotionValueEvent, useScroll, useTransform } from "framer-motion";
import type { Variants } from "framer-motion";
import FolioMark from "@/components/FolioMark";
import GhostButton from "@/components/GhostButton";
import LedgerRow from "@/components/LedgerRow";
import TrustStrip from "@/components/TrustStrip";
import WaxSeal from "@/components/WaxSeal";
import HubDiagram from "@/components/trust/HubDiagram";
import BadgeDrawers from "@/components/trust/BadgeDrawers";
import ReputationLedger from "@/components/trust/ReputationLedger";
import ChainVerifier from "@/components/primitives/ChainVerifier";
import TransparencyLog from "@/components/oss/TransparencyLog";
import LiveBadgeDrawers from "@/components/primitives/LiveBadgeDrawers";
import { fetchTrustBadges } from "@/lib/supabase";
import { SampleNotice } from "@/components/shared/SampleNotice";
import { FALLBACK_TRUST_BADGES } from "@/lib/fallback-data";
import type { BadgeStatus, BadgeType, TrustBadge } from "@/lib/fallback-data";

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

/** Mono number count-up, 1.2s on first reveal (design.md §4). */
function CountUp({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.8 });
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!inView) return;
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / 1200);
      setN(value * p);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, value]);
  return (
    <span ref={ref}>
      {n.toFixed(decimals)}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* S1 — Hub hero (deep navy #0f2244)                                   */
/* ------------------------------------------------------------------ */

function HubHero() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const [depth, setDepth] = useState(0);
  useMotionValueEvent(scrollYProgress, "change", (p) => setDepth(Math.round(p * 120)));

  return (
    <section ref={ref} className="relative bg-[var(--c-trust)] text-parchment" aria-label="Trust — the hub">
      <FolioMark folio="03" section="THE HUB" dark />
      <div className="mx-auto max-w-[1296px] px-4 pb-20 pt-20 md:px-8 md:pt-28">
        <motion.p
          className="kicker kicker-dark"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
        >
          TRUST IS THE HUB
        </motion.p>
        <hr className="rule rule-dark mt-4 mb-8" />
        <h1 className="statement max-w-4xl text-[44px] leading-[1.02] text-parchment md:text-[84px]">
          <WordReveal text="Built Together, Benefits For All." />
        </h1>
        <p className="deck mt-8 max-w-3xl text-xl md:text-2xl !text-[var(--sage)]">
          Verification, traceability, reviews, quality assurance — not a tier you buy, but the ground every tier
          stands on. It sits below all four personas and feeds them all.
        </p>

        <div className="mt-16">
          <HubDiagram />
        </div>

        {/* iceberg + depth readout */}
        <div className="mt-16 flex flex-col items-center">
          <div className="w-full max-w-[320px]">
            <img
              src="/iceberg-line.svg"
              alt="A coffee cup above the waterline; the ledger, faceted like an iceberg, below"
              className="w-full"
              style={{ filter: "invert(0.92) sepia(0.08)" }}
            />
          </div>
          <p className="mt-6 font-mono text-xs uppercase tracking-[0.18em] text-[var(--sage)]" aria-live="polite">
            — {depth}M BELOW THE WATERLINE
          </p>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* S2 — The Verification Strip (anatomy + state specimens)             */
/* ------------------------------------------------------------------ */

const BADGE_ORDER: BadgeType[] = ["origin", "process", "quality", "logistics", "story"];

function mkSpecimen(key: string, statuses: BadgeStatus[]): TrustBadge[] {
  return BADGE_ORDER.map((t, i) => ({
    id: `spec-${key}-${t}`,
    lot_id: `spec-${key}`,
    badge_type: t,
    status: statuses[i],
    hash: `SPEC…${i}${key.toUpperCase()}`,
    prev_hash: `SPEC…${i - 1}${key.toUpperCase()}`,
    evidence: "",
  }));
}

const SPECIMENS: {
  key: string;
  caption: string;
  badges: TrustBadge[];
  dimExceptFlag?: boolean;
  explainers: string[];
}[] = [
  {
    key: "verified",
    caption: "STATE — VERIFIED · 5/5 BADGES",
    badges: mkSpecimen("a", ["verified", "verified", "verified", "verified", "verified"]),
    explainers: [
      "ALL FIVE BADGES VERIFIED — ELIGIBLE FOR MARKET LISTING.",
      "REMEDY: NONE REQUIRED — RE-VERIFICATION RUNS ON SCHEDULE.",
    ],
  },
  {
    key: "in-review",
    caption: "STATE — IN REVIEW · 3 VERIFIED / 2 PENDING",
    badges: mkSpecimen("b", ["verified", "verified", "verified", "in_review", "in_review"]),
    explainers: [
      "EVIDENCE SUBMITTED — PANEL REVIEW WITHIN 5 BUSINESS DAYS.",
      "REMEDY: PUBLISH THE PENDING ARTIFACTS — THE LISTING HOLDS UNTIL THEN.",
    ],
  },
  {
    key: "flagged",
    caption: "EXCEPTION — DISPUTED HANDOFF · REMEDY: RE-VERIFY & PARTITION",
    badges: mkSpecimen("c", ["verified", "verified", "verified", "flagged", "verified"]),
    dimExceptFlag: true,
    explainers: [
      "FLAGGED BLOCKS MARKET TRANSITIONS.",
      "REMEDY: PARTITION THE LOT, RE-VERIFY THE HANDOFF — PHOTO + TIMESTAMP + GPS.",
    ],
  },
];

function Specimen({ spec }: { spec: (typeof SPECIMENS)[number] }) {
  const [step, setStep] = useState(-1);
  return (
    <div className="border border-[var(--hairline-dark)]">
      <div className={`block w-full text-left ${spec.dimExceptFlag ? "[&_button]:grayscale [&_button:has([aria-label*='flagged'])]:grayscale-0" : ""}`}>
        <TrustStrip badges={spec.badges} subjectId="LOT 24-017" dark />
      </div>
      <div className="border-t border-[var(--hairline-dark)] px-3 py-3">
        <p className="caption !text-[var(--sage)]">{spec.caption}</p>
        <button type="button" onClick={() => setStep((s) => (s + 1) % (spec.explainers.length + 1))}
          className="mt-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-parchment underline"
          aria-label={`${spec.caption} — read the remedy`}>
          {step < 0 ? "READ THE REMEDY →" : step >= spec.explainers.length - 1 ? "START AGAIN ↺" : "NEXT STEP →"}
        </button>
        {step >= 0 && (
          <motion.p
            key={step}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: EASE }}
            className="mt-2 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-parchment"
          >
            {spec.explainers[Math.min(step, spec.explainers.length - 1)]}
          </motion.p>
        )}
      </div>
    </div>
  );
}

function StripAnatomy({ demoBadges }: { demoBadges: TrustBadge[] }) {
  return (
    <section className="border-t border-[var(--hairline-dark)] bg-[var(--c-trust)] text-parchment" aria-label="The verification strip">
      <div className="mx-auto max-w-[1296px] border-x border-[var(--hairline-dark)] px-4 py-20 md:px-12 md:py-28">
        <p className="kicker kicker-dark">THE PERSISTENT LAYER</p>
        <hr className="rule rule-dark mt-4 mb-8" />
        <h2 className="statement text-4xl text-parchment md:text-6xl">
          <WordReveal text="On every lot, every party, every transaction." />
        </h2>

        {/* annotated 2× specimen */}
        <div className="mt-20 mb-8 flex justify-center overflow-visible">
          <div style={{ transform: "scale(2)", transformOrigin: "center" }} className="w-[min(560px,50vw)]">
            <TrustStrip badges={demoBadges} subjectId="LOT 24-017" dark />
          </div>
        </div>

        {/* callouts */}
        <ul className="mx-auto mt-20 grid max-w-4xl gap-x-8 gap-y-4 border-t border-[var(--hairline-dark)] pt-8 sm:grid-cols-2">
          {[
            { color: "var(--status-verified)", label: "GREEN CHECK — VERIFIED" },
            { color: "var(--status-review)", label: "AMBER CLOCK — IN REVIEW" },
            {
              color: "var(--status-flagged)",
              label: "OXBLOOD FLAG — FLAGGED",
              sub: "FLAGGED BLOCKS MARKET TRANSITIONS",
            },
            { color: "var(--parchment)", label: "EVERY GLYPH OPENS EVIDENCE — THE STRIP IS NEVER DECORATIVE" },
          ].map((c) => (
            <li key={c.label} className="flex items-start gap-3">
              <span className="mt-1.5 h-2 w-2 shrink-0" style={{ backgroundColor: c.color }} aria-hidden="true" />
              <div>
                <p className="font-mono text-[10px] md:text-[11px] font-medium uppercase tracking-[0.14em] text-parchment">
                  {c.label}
                </p>
                {c.sub && (
                  <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.14em] text-[var(--status-flagged)]">
                    {c.sub}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>

        {/* three state specimens */}
        <div className="mt-16 grid gap-6 lg:grid-cols-3">
          {SPECIMENS.map((s) => (
            <Specimen key={s.key} spec={s} />
          ))}
        </div>
        <p className="caption mt-6 !text-[var(--sage)]">
          CLICK A SPECIMEN — EVERY BLOCK EXPLAINS ITSELF AND STATES ITS REMEDY.
        </p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* S3 — The Five Badges                                                */
/* ------------------------------------------------------------------ */

function BadgeSystem() {
  return (
    <section className="border-t border-[var(--hairline-dark)] bg-[var(--c-trust)] text-parchment" aria-label="The five badges">
      <div className="mx-auto max-w-[1296px] px-4 py-20 md:px-8 md:py-28">
        <p className="kicker kicker-dark">THE BADGE SYSTEM</p>
        <hr className="rule rule-dark mt-4 mb-8" />
        <h2 className="statement text-4xl text-parchment md:text-6xl">
          <WordReveal text="Five proofs. Every one opens its evidence." />
        </h2>
        <LiveBadgeDrawers />
        <BadgeDrawers />
        <p className="mt-10 text-center font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-parchment">
          EVERY LISTING NEEDS A VERIFIED BADGE — THE MOAT.
        </p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* S4 — The Reputation Ledger                                          */
/* ------------------------------------------------------------------ */

function LedgerSection({ badges }: { badges: TrustBadge[] }) {
  return (
    <section className="border-t border-[var(--hairline-dark)] bg-[var(--c-trust)] text-parchment" aria-label="The reputation ledger">
      <div className="mx-auto max-w-[1296px] px-4 py-20 md:px-8 md:py-28">
        <p className="kicker kicker-dark">REPLAYABLE GROUND TRUTH</p>
        <hr className="rule rule-dark mt-4 mb-8" />
        <h2 className="statement text-4xl text-parchment md:text-6xl">
          <WordReveal text="A ledger you cannot quietly edit." />
        </h2>
        <ReputationLedger badges={badges} />
        <ChainVerifier />
        <div className="mt-10">
          <TransparencyLog />
        </div>
        <p className="mt-10 border-t border-[var(--hairline-dark)] pt-4 font-mono text-[10px] uppercase leading-relaxed tracking-[0.14em] text-[var(--sage)]">
          TRANSPARENCY LOG · THE LEDGER IS APPEND-ONLY, WITH MERKLE INCLUSION PROOFS ANYONE CAN VERIFY
          WITHOUT TRUSTING OUR DATABASE.
        </p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* S5 — The Public Profile (ascent: navy → ink → parchment)            */
/* ------------------------------------------------------------------ */

function ProfilePreview({ profileBadges }: { profileBadges: TrustBadge[] }) {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "start 0.15"] });
  const bg = useTransform(scrollYProgress, [0, 0.55, 1], ["#0f2244", "#17231D", "#F1F2EA"]);
  const headingColor = useTransform(scrollYProgress, [0.55, 0.95], ["#F1F2EA", "#17231D"]);
  // small type follows the background too, so it stays readable mid-scroll (oxblood / slate on navy is ~2:1)
  const accentColor = useTransform(scrollYProgress, [0.55, 0.95], ["#F1F2EA", "#8c2f22"]);
  const mutedColor = useTransform(scrollYProgress, [0.55, 0.95], ["#C9CEC6", "#536056"]);

  return (
    <motion.section ref={ref} style={{ backgroundColor: bg }} aria-label="The public profile" className="py-20 md:py-28">
      <div className="mx-auto grid max-w-[1296px] items-start gap-12 px-4 md:px-8 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <motion.p className="kicker" style={{ color: accentColor }}>PUBLIC BY DESIGN</motion.p>
          <hr className="rule mt-4 mb-8" />
          <motion.h2 style={{ color: headingColor }} className="statement text-4xl md:text-6xl">
            <WordReveal text="Every farm, roaster, and shop — on the record." />
          </motion.h2>
          <motion.p
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.7, ease: EASE }}
            style={{ color: headingColor }}
            className="deck mt-6 max-w-xl text-xl md:text-2xl"
          >
            A coffee LinkedIn with receipts — plates, a reputation ledger, and a wall of settled lots. Public, because
            proof that hides is not proof.
          </motion.p>
          <motion.div className="mt-8" style={{ color: accentColor }}>
            <GhostButton to="/p/vuong-family" accent="currentColor">OPEN A PROFILE</GhostButton>
          </motion.div>

          {/* side plate — ledger close-up */}
          <figure className="mt-12 max-w-md">
            <div className="border border-[var(--ink)] bg-burlap-card p-3">
              <img
                src="/plate-ledger-closeup.png"
                alt="Ink ledger with handwritten entries, a brass compass and a red wax seal"
                loading="lazy"
                className="block w-full object-cover"
                style={{ aspectRatio: "3/2" }}
              />
            </div>
            <motion.figcaption className="caption mt-2" style={{ color: mutedColor }}>PLATE VI — THE LEDGER, OPEN</motion.figcaption>
          </figure>
        </div>

        {/* preview profile card */}
        <motion.div
          className="lg:col-span-6"
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.7, ease: EASE }}
        >
          <article className="border border-[var(--ink)] bg-burlap-card">
            <header className="flex items-center justify-between border-b border-[var(--hairline)] px-4 py-3">
              <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate">
                PUBLIC PROFILE — /p/vuong-family
              </span>
              <span
                className="border px-2 py-0.5 font-mono text-[9px] font-medium uppercase tracking-[0.14em]"
                style={{ borderColor: "var(--c-farmer)", color: "var(--c-farmer)" }}
              >
                FARMER
              </span>
            </header>
            <TrustStrip badges={profileBadges} subjectId="PARTY — VUONG-FAMILY" />
            <div className="flex gap-5 p-5">
              <img
                src="/plate-vuong-portrait.png"
                alt="The Vuong family on their high-altitude arabica plot, Lâm Đồng"
                loading="lazy"
                className="h-28 w-24 shrink-0 border border-[var(--hairline)] object-cover"
              />
              <div>
                <h3 className="font-display text-2xl leading-tight text-ink md:text-3xl">Vuong Family — Lạc Dương</h3>
                <p className="deck mt-1 text-base">Java Arabica at altitude. Three generations, one ledger.</p>
                <p className="mt-4 font-mono text-[11px] font-medium tracking-[0.08em] text-ink">
                  CUPPING AVG <CountUp value={86.0} decimals={1} /> · LOTS LEDGERED <CountUp value={14} /> · DISPUTES{" "}
                  <CountUp value={0} /> OPEN
                </p>
              </div>
            </div>
            <footer className="flex items-center justify-between border-t border-[var(--hairline)] px-4 py-3">
              <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-oxblood">
                RECEIPTS (14) →
              </span>
              <WaxSeal variant="light" size={36} />
            </footer>
          </article>
        </motion.div>
      </div>
    </motion.section>
  );
}

/* ------------------------------------------------------------------ */
/* S6 — The Brave Few                                                  */
/* ------------------------------------------------------------------ */

const BRAVE_FEW = [
  { name: "The Meridian Bar", descriptor: "PAID $8.00/LB vs FLOOR $3.00 — LOT 24-031 — VERIFIED RECEIPT" },
  { name: "Lạc Dương Roastery", descriptor: "PAID $6.40/LB vs FLOOR $3.00 — LOT 24-017 — VERIFIED RECEIPT" },
  { name: "Hana Choi", descriptor: "PAID $5.70/LB vs FLOOR $3.00 — LOT 24-017 — VERIFIED RECEIPT" },
  { name: "Five Shops, Pooled", descriptor: "PAID $4.10/LB vs FLOOR $3.00 — GROUP BUY — VERIFIED RECEIPT" },
  { name: "The Register, Entry 0042", descriptor: "PAID $3.42/LB vs FLOOR $3.00 — 1,000 LB @ 84 PTS — VERIFIED RECEIPT" },
];

function BraveFew() {
  return (
    <section className="border-t border-[var(--hairline)]" aria-label="The Brave Few">
      <div className="mx-auto max-w-[1296px] px-4 py-20 md:px-8 md:py-28">
        <p className="kicker">HONOR ROLL</p>
        <hr className="rule mt-4 mb-8" />
        <h2 className="statement text-4xl text-ink md:text-6xl">
          <WordReveal text="The Brave Few pay above the floor — with receipts." />
        </h2>

        <motion.div
          className="mt-12 border-t border-[var(--hairline)]"
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.1 } } }}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.2 }}
        >
          {BRAVE_FEW.map((b, i) => (
            <motion.div
              key={b.name}
              variants={{
                hidden: { opacity: 0, y: 16 },
                show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE } },
              }}
              className="relative"
            >
              {i === 0 && (
                <motion.span
                  className="absolute inset-y-0 left-0 w-[2px] origin-top bg-[var(--gold)]"
                  initial={{ scaleY: 0 }}
                  whileInView={{ scaleY: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.6, ease: EASE, delay: 0.2 }}
                  aria-hidden="true"
                />
              )}
              <LedgerRow index={String(i + 1).padStart(2, "0")} name={b.name} descriptor={b.descriptor} />
            </motion.div>
          ))}
        </motion.div>

        <p className="caption mt-6">GOLD IS EARNED, NEVER DECORATIVE — #1 CARRIES THE FOIL.</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <GhostButton to="/app/market#brave-few">SEE THE FULL REGISTER</GhostButton>
          <GhostButton to="/app/map?persona=farmer&verified=1">SEE VERIFIED ORIGINS ON THE MAP</GhostButton>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* S7 — Consumer note + CTA                                            */
/* ------------------------------------------------------------------ */

function ConsumerNote() {
  return (
    <section className="border-t border-[var(--hairline)]" aria-label="Consumer default home">
      <div className="mx-auto max-w-[1296px] px-4 py-16 md:px-8 md:py-24">
        <p className="kicker">DEFAULT HOME</p>
        <hr className="rule mt-4 mb-8" />
        <h2 className="statement text-3xl text-ink md:text-4xl">
          <WordReveal text="For consumers, this page is not a page. It is home." />
        </h2>
        <p className="mt-6 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-slate">
          CONSUMER ACCOUNTS OPEN HERE: TRUST-FIRST, QR-NATIVE, NO SIGN-IN TO SCAN.
        </p>
        <div className="mt-8">
          <GhostButton to="/scan/LOT-24-017">SCAN A LOT</GhostButton>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function Trust() {
  const [allBadges, setAllBadges] = useState<TrustBadge[]>(FALLBACK_TRUST_BADGES);
  const [profileBadges, setProfileBadges] = useState<TrustBadge[]>(
    FALLBACK_TRUST_BADGES.filter((b) => b.lot_id === "lot-002")
  );

  useEffect(() => {
    let cancelled = false;
    fetchTrustBadges().then((b) => {
      if (!cancelled && b.length) setAllBadges(b);
    });
    fetchTrustBadges("lot-002").then((b) => {
      if (!cancelled && b.length) setProfileBadges(b);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const demoBadges = allBadges.filter((b) => b.lot_id === "lot-001");
  const stripDemo = demoBadges.length ? demoBadges : FALLBACK_TRUST_BADGES.filter((b) => b.lot_id === "lot-001");

  return (
    <>
      <HubHero />
      <div className="mx-auto max-w-[1296px] px-4 py-6 md:px-8">
        <SampleNotice>
          The lots, badges, reviews, scores and payments on this page are examples that show how the record works. They are not real trades. The
          hash checks are real and run in your browser.
        </SampleNotice>
      </div>
      <StripAnatomy demoBadges={stripDemo} />
      <BadgeSystem />
      <LedgerSection badges={allBadges} />
      <ProfilePreview profileBadges={profileBadges} />
      <BraveFew />
      <ConsumerNote />
    </>
  );
}
