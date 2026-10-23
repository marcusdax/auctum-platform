import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { fmtPrice, planByCode } from "@/lib/plans";
import { motion } from "framer-motion";
import FolioMark from "@/components/FolioMark";
import GhostButton from "@/components/GhostButton";
import WaxSeal from "@/components/WaxSeal";
import AccordionItem from "@/components/proof/Accordion";
import PillarBar from "@/components/proof/PillarBar";
import { CountUp, FadeUp, WordReveal } from "@/components/proof/motion";
import { EASE } from "@/components/proof/utils";

/* ============================== S1 — Header ============================== */

function Header() {
  return (
    <section className="relative border-b border-[var(--hairline)]" aria-label="Pricing — the terms">
      <FolioMark folio="04" section="THE TERMS" />
      <div className="mx-auto max-w-[1296px] px-4 pb-16 pt-20 md:px-8 md:pb-24 md:pt-28">
        <p className="kicker">PRICING</p>
        <hr className="rule mt-4 mb-8" />
        <h1 className="statement text-5xl text-ink md:text-7xl lg:text-[72px]">
          <WordReveal text="No advertising. Ever." />
        </h1>
        <motion.p
          className="deck mt-8 max-w-3xl text-xl md:text-2xl"
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7, delay: 0.4, ease: EASE }}
        >
          Auctum earns a subscription and a small take on settled trade — 1.0–1.5% of GMV. It does not
          sell your attention, and it does not sell rank. Verification cannot be bought; it can only be written.
        </motion.p>
      </div>
    </section>
  );
}

/* ===================== S2 — The Floor (the constitution) ===================== */

const FLOOR_LEDGER_ROWS: [string, string][] = [
  ["01", "SPECIALTY-TRACK FLOORS — $3.50–$4.00/LB"],
  ["02", "SETTLEMENT SLA — 3 / 5 / 7 BUSINESS DAYS BY PARTNER TIER A / B / C"],
  ["03", "CLAWBACK — NEVER, EXCEPT CONFIRMED FRAUD"],
];

function FloorSection() {
  return (
    <section className="border-b border-[var(--hairline)] bg-[var(--parchment-deep)]" aria-label="The True Price Floor">
      <div className="mx-auto max-w-[1296px] px-4 py-24 md:px-8 md:py-32">
        <p className="kicker">THE TRUE PRICE FLOOR</p>
        <hr className="rule mt-4 mb-8" />
        <h2 className="statement max-w-4xl text-4xl text-ink md:text-6xl">
          <WordReveal text="$3.00/lb. Independent of the C-market." />
        </h2>

        <FadeUp delay={0.2} className="mt-12">
          <PillarBar height={64} showTotal interactive />
        </FadeUp>

        <div className="mt-10 border-t border-[var(--hairline)]">
          {FLOOR_LEDGER_ROWS.map(([idx, text], i) => (
            <motion.div
              key={idx}
              className="flex items-baseline gap-4 border-b border-[var(--hairline)] py-3"
              initial={{ opacity: 0, x: -12 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 0.8 }}
              transition={{ duration: 0.4, delay: i * 0.08, ease: EASE }}
            >
              <span className="font-mono text-[10px] tracking-[0.14em] text-slate">{idx}</span>
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink md:text-xs">
                {text}
              </span>
            </motion.div>
          ))}
        </div>

        <p className="deck mt-12 text-2xl md:text-[28px]">
          <WordReveal text="When the market falls, the floor does not." />
        </p>
      </div>
    </section>
  );
}

/* ===================== S3 — The Revenue-Share Ladder ===================== */

const LADDER = [
  { range: "86–100", tier: "PREMIUM SPECIALTY", share: 50, settlement: "≤15 BD" },
  { range: "80–85", tier: "SPECIALTY", share: 35, settlement: "≤15 BD" },
  { range: "75–79", tier: "QUALITY GRADE", share: 20, settlement: "≤15 BD" },
  { range: "70–74", tier: "COMMERCIAL", share: 10, settlement: "≤15 BD" },
  { range: "<70", tier: "BELOW COMMERCIAL", share: 0, settlement: "EXCEPTION REVIEW" },
];

function LadderSection() {
  return (
    <section className="border-b border-[var(--hairline)]" aria-label="The revenue-share ladder">
      <div className="mx-auto max-w-[1296px] px-4 py-24 md:px-8 md:py-32">
        <p className="kicker">ABOVE THE FLOOR</p>
        <hr className="rule mt-4 mb-8" />
        <h2 className="statement max-w-4xl text-4xl text-ink md:text-6xl">
          <WordReveal text="The better the cup, the larger the share." />
        </h2>

        <div className="mt-12 overflow-x-auto" tabIndex={0} role="region" aria-label="Plan comparison (scrolls sideways)">
          <div className="min-w-[640px]">
            <div className="grid grid-cols-4 gap-4 border-b border-[var(--ink)] pb-3">
              {["CUP SCORE", "TIER", "SHARE OF NET PROCEEDS", "SETTLEMENT"].map((h) => (
                <span key={h} className="caption">
                  {h}
                </span>
              ))}
            </div>
            {LADDER.map((row, i) => (
              <motion.div
                key={row.range}
                className="grid grid-cols-4 items-baseline gap-4 border-b border-[var(--hairline)] py-4"
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.8 }}
                transition={{ duration: 0.45, delay: i * 0.1, ease: EASE }}
              >
                <span className="font-display text-2xl text-ink md:text-3xl">{row.range}</span>
                <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-slate md:text-xs">
                  {row.tier}
                </span>
                <span className="font-mono text-3xl font-semibold text-ink md:text-4xl">
                  <CountUp to={row.share} duration={0.8} format={(v) => `${Math.round(v)}%`} />
                </span>
                <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate md:text-xs">
                  {row.settlement}
                </span>
              </motion.div>
            ))}
          </div>
        </div>

        <FadeUp delay={0.2} className="mt-8">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate md:text-xs">
            ≥80% OF EVERY REVENUE-SHARE DOLLAR TO THE NAMED FARMER · COLLECTOR MARGIN ≤20% — THE 80/20
            REGISTER RULE
          </p>
        </FadeUp>
      </div>
    </section>
  );
}

/* ===================== S4 — The Worked Example (a receipt) ===================== */

const RECEIPT_ROWS: [string, string][] = [
  ["LOT", "1,000 LB · CUP 84 (SPECIALTY)"],
  ["FLOOR PAYMENT", "$3.00/LB → $3,000"],
  ["FINAL SALE", "$4.50/LB → $4,500"],
  ["DOCUMENTED COSTS", "→ $300"],
  ["NET PROCEEDS", "→ $1,200"],
  ["REVENUE SHARE @35%", "→ $420"],
];

function WorkedReceipt() {
  return (
    <section className="border-b border-[var(--hairline)]" aria-label="The worked example">
      <div className="mx-auto max-w-[1296px] px-4 py-24 md:px-8 md:py-32">
        <p className="kicker">ARITHMETIC, NOT ADJECTIVES</p>
        <hr className="rule mt-4 mb-8" />
        <h2 className="statement max-w-4xl text-4xl text-ink md:text-6xl">
          <WordReveal text="1,000 pounds at 84 points." />
        </h2>

        <motion.article
          className="mx-auto mt-14 max-w-xl border border-[var(--hairline)] bg-[var(--parchment)]"
          initial={{ opacity: 0, y: 32 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.7, ease: EASE }}
        >
          <header className="flex h-8 items-center justify-between bg-[var(--sage)] px-3">
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-parchment">
              TRUE PRICE RECEIPT — WORKED EXAMPLE
            </span>
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-parchment">AUCTUM</span>
          </header>

          <div className="px-5 pt-5">
            {RECEIPT_ROWS.map(([k, v], i) => (
              <motion.div
                key={k}
                className="flex items-baseline justify-between gap-4 border-b border-dotted border-[var(--hairline)] py-2.5"
                initial={{ opacity: 0, x: -16 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.9 }}
                transition={{ duration: 0.35, delay: 0.3 + i * 0.15, ease: EASE }}
              >
                <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate">{k}</span>
                <span className="text-right font-mono text-xs text-ink md:text-sm">{v}</span>
              </motion.div>
            ))}

            {/* boxed total — stamps in with a 1° settle + seal spin */}
            <motion.div
              className="mt-5 flex items-center justify-between gap-4 border border-[var(--ink)] px-4 py-4"
              initial={{ opacity: 0, rotate: 1, scale: 1.02 }}
              whileInView={{ opacity: 1, rotate: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.9 }}
              transition={{ duration: 0.5, delay: 0.3 + RECEIPT_ROWS.length * 0.15, ease: EASE }}
            >
              <div>
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate">
                  TO THE FARMER
                </p>
                <p className="mt-1 font-mono text-2xl font-semibold text-ink md:text-3xl">
                  $3,420 <span className="text-base text-slate md:text-lg">= $3.42/LB</span>
                </p>
              </div>
              <WaxSeal variant="light" size={56} />
            </motion.div>
          </div>

          <footer className="mx-3 mb-3 mt-5 border border-[var(--oxblood)] px-3 py-2 text-center">
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-oxblood">
              AUCTUM TRUE PRICE RECEIPT — VERIFIED, FROM ORIGIN
            </span>
          </footer>
        </motion.article>
      </div>
    </section>
  );
}

/* =========================== S5 — SaaS Plans =========================== */

interface Plan {
  name: string;
  price: string;
  accent: string;
  /** where SELECT goes: account creation, continuing to checkout for paid plans */
  to: string;
  flag?: string;
  features: string[];
}

// Prices come from the shared catalog (src/lib/plans.ts) — the same rows the billing migration seeds.
const price = (code: string) => fmtPrice(planByCode(code)?.amount_cents ?? 0).toUpperCase();

const PLANS: Plan[] = [
  {
    name: "CUPPER",
    price: "$0",
    accent: "var(--c-consumer)",
    to: "/account?mode=signup&persona=consumer",
    features: ["TRUST HOME", "SCAN-TO-STORY", "FOLLOW GRAPH", "FEED", "LEARN BASICS"],
  },
  {
    name: "ROASTER PRO",
    price: price("roaster_pro"),
    accent: "var(--c-roaster)",
    to: "/account?mode=signup&plan=roaster_pro",
    features: ["7 ROASTER TOOLS", "INHERITED FARMER LAYER", "LOT VERIFICATION + INTAKE QC", "RECIPE VERSIONING + ARTISAN IMPORT", "ORDER PIPELINE + RFQ", "GROUP BUYING + ORDER CYCLES"],
  },
  {
    name: "ROASTER BUSINESS",
    price: price("roaster_business"),
    accent: "var(--c-roaster)",
    to: "/account?mode=signup&plan=roaster_business",
    flag: "FOR DISTILLERS & MULTI-SEAT",
    features: ["EVERYTHING IN PRO", "LICENSE COMPLIANCE (DISTILLERS)", "MULTI-SEAT"],
  },
  {
    name: "SHOP PRO",
    price: price("shop_pro"),
    accent: "var(--c-shop)",
    to: "/account?mode=signup&plan=shop_pro",
    features: ["ALL 12 SHOP TOOLS", "POS + INVENTORY", "MENU ENGINEERING + RECIPE COSTING", "LOYALTY, PUNCH CARDS, REFERRALS", "QR PRINT BATCHES + SEO"],
  },
  {
    name: "SHOP BUSINESS",
    price: price("shop_business"),
    accent: "var(--c-shop)",
    to: "/account?mode=signup&plan=shop_business",
    flag: "MARKETING AUTOMATION",
    features: ["EVERYTHING IN SHOP PRO", "EMAIL CAMPAIGNS", "AUTOMATIONS", "CRM", "MULTI-LOCATION"],
  },
];

function PlansSection() {
  const navigate = useNavigate();
  return (
    <section className="border-b border-[var(--hairline)]" aria-label="Subscriptions">
      <div className="mx-auto max-w-[1296px] px-4 py-24 md:px-8 md:py-32">
        <p className="kicker">SUBSCRIPTIONS</p>
        <hr className="rule mt-4 mb-8" />
        <h2 className="statement max-w-4xl text-4xl text-ink md:text-6xl">
          <WordReveal text="Tools, priced plainly." />
        </h2>

        <div className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {PLANS.map((plan, i) => (
            <motion.button
              key={plan.name}
              type="button"
              onClick={() => navigate(plan.to)}
              className="group relative border border-[var(--hairline)] bg-[var(--parchment)] text-left"
              initial={{ opacity: 0, y: 32 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.6, delay: i * 0.12, ease: EASE }}
              whileHover={{ y: -2 }}
            >
              {/* 2px tier-color top accent */}
              <span
                className="block h-0.5 w-full opacity-70 transition-opacity duration-200 group-hover:opacity-100"
                style={{ backgroundColor: plan.accent }}
                aria-hidden="true"
              />
              <div className="p-6">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-ink">
                    {plan.name}
                  </h3>
                  {plan.flag && (
                    <span className="font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-oxblood">
                      {plan.flag}
                    </span>
                  )}
                </div>
                <p className="mt-4 font-mono text-4xl font-semibold text-ink">{plan.price}</p>
                <ul className="mt-6 space-y-2 border-t border-[var(--hairline)] pt-4">
                  {plan.features.map((f) => (
                    <li
                      key={f}
                      className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-slate md:text-[11px]"
                    >
                      {f}
                    </li>
                  ))}
                </ul>
                <span
                  className="mt-6 inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.18em]"
                  style={{ color: plan.accent }}
                >
                  SELECT <span className="transition-transform duration-200 group-hover:translate-x-1">→</span>
                </span>
              </div>
            </motion.button>
          ))}
        </div>

        <FadeUp delay={0.15} className="mt-10 space-y-3">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink md:text-xs">
            FARMERS — LEARN FREE FOREVER · FLOOR PAYMENTS NEVER GATED BY A CREDENTIAL
          </p>
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink md:text-xs">
            SHOPS &amp; BARS — FULL TOOL STACK INCLUDED FOR VERIFIED BUYERS ON BUSINESS
          </p>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate md:text-[11px]">
            SUPPLY SIDE — EXPORTER $499/MO · IMPORT HOUSE $1,499/MO · ENTERPRISE FROM $4,000/MO
          </p>
          <p className="kicker pt-2">
            TAKE RATE — 1.0–1.5% OF SETTLED GMV · NEVER ADVERTISING · NEVER SOLD RANK
          </p>
        </FadeUp>
      </div>
    </section>
  );
}

/* =============================== S6 — FAQ =============================== */

const FAQ: [string, string][] = [
  [
    "Can the floor be clawed back?",
    "NEVER — EXCEPT CONFIRMED FRAUD. NO CREDENTIAL MAY GATE A FLOOR PAYMENT.",
  ],
  [
    "Who keeps the revenue share?",
    "≥80% TO THE NAMED FARMER · COLLECTOR ≤20% · AUCTUM'S FEE IS SEPARATE, NEVER DEDUCTED FROM THE FARMER SHARE.",
  ],
  [
    "What if the cup score is disputed?",
    "SECOND EVALUATION RIGHT WITHIN 5 BD · PANEL OF 3+ (≥1 LICENSED Q-GRADER) · A LOWER SCORE NEVER REVERSES A SUBSISTENCE FLOOR ALREADY PAID.",
  ],
  ["Do you sell ads or placement?", "NO. RANK IS WRITTEN BY EVIDENCE, NOT BOUGHT."],
  [
    "What is Phase 2?",
    "EUDR OFFICER TOOLING, EXPORTER/IMPORTER CONSOLES, ENTERPRISE COMPLIANCE — NOT IN THIS RELEASE.",
  ],
];

function FaqSection() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section className="border-b border-[var(--hairline)]" aria-label="Questions, answered in writing">
      <div className="mx-auto max-w-[1296px] px-4 py-24 md:px-8 md:py-32">
        <p className="kicker">QUESTIONS, ANSWERED IN WRITING</p>
        <hr className="rule mt-4 mb-8" />
        <h2 className="statement text-4xl text-ink md:text-[44px]">
          <WordReveal text="Ask the ledger." />
        </h2>

        <FadeUp delay={0.15} className="mt-12 max-w-3xl border-t border-[var(--hairline)]">
          {FAQ.map(([q, a], i) => (
            <AccordionItem
              key={q}
              open={open === i}
              onToggle={() => setOpen(open === i ? null : i)}
              header={<span className="font-display text-xl text-ink md:text-2xl">{q}</span>}
            >
              <p className="font-mono text-[11px] uppercase leading-relaxed tracking-[0.12em] text-slate md:text-xs">
                {a}
              </p>
            </AccordionItem>
          ))}
        </FadeUp>
      </div>
    </section>
  );
}

/* =========================== S7 — CTA (Footer via Layout) =========================== */

const DOORS: [string, string][] = [
  ["FARMERS", "var(--c-farmer)"],
  ["ROASTERS", "var(--c-roaster)"],
  ["SHOPS & BARS", "var(--c-shop)"],
  ["CONSUMERS", "var(--c-consumer)"],
];

function CtaSection() {
  return (
    <section aria-label="Pick a door">
      <div className="mx-auto max-w-[1296px] px-4 py-24 text-center md:px-8 md:py-32">
        <h2 className="statement text-4xl text-ink md:text-5xl lg:text-[48px]">
          <WordReveal text="Pick a door. The terms travel with you." />
        </h2>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
          {DOORS.map(([label, color], i) => (
            <motion.span
              key={label}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: i * 0.08, ease: EASE }}
            >
              <GhostButton to={`/doors#${label.split(" ")[0].toLowerCase().replace(/s$/, "")}`} accent={color}>
                {label}
              </GhostButton>
            </motion.span>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function Pricing() {
  return (
    <>
      <Header />
      <FloorSection />
      <LadderSection />
      <WorkedReceipt />
      <PlansSection />
      <FaqSection />
      <CtaSection />
    </>
  );
}
