import { useState } from "react";
import WarehousePartnerShowcase from "@/components/warehouse/WarehousePartnerShowcase";
import { useNavigate } from "react-router-dom";
import { DOOR06_BILLING_START, DOOR06_PLANS, FOUNDING, PLANS as CATALOG, fmtMoney, type PlanCode } from "@/lib/plans";
import { supabase } from "@/lib/supabase";
import { motion } from "framer-motion";
import FolioMark from "@/components/FolioMark";
import GhostButton from "@/components/GhostButton";
import WaxSeal from "@/components/WaxSeal";
import AccordionItem from "@/components/proof/Accordion";
import PillarBar from "@/components/proof/PillarBar";
import { CountUp, FadeUp, WordReveal } from "@/components/proof/motion";
import { EASE } from "@/components/proof/utils";
import { NEW_FEATURES } from "@/lib/newFeatures";
import { FUNDING_RULES } from "@/lib/lotFunding";
import { CUPPER_FEE_USD, DESIGN_FEE_CREDITABLE_PCT, DESIGN_FEE_USD, ESCROW_FEE_PCT, FLOOR_PER_KG_USD, PLATFORM_SHARE_PCT, VALUE_SHARE_FARMER_PCT, VALUE_SHARE_PLATFORM_PCT, VALUE_SHARE_ROASTER_PCT, lotRequestQuote } from "@/lib/lotRequests";
import { ROYALTY_SURCHARGE_BPS } from "@/lib/foundry";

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
          AUCTUM earns a subscription and a small marketplace fee on settled card trade, paid by the seller. Flavor Foundry, the private-commission service for custom lots, has
          its own fees, set out in full below. AUCTUM does not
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
    <section className="bg-fabric-deep border-b border-[var(--hairline)]" aria-label="The True Price Floor">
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
          className="bg-burlap-card mx-auto mt-14 max-w-xl border border-[var(--hairline)]"
          initial={{ opacity: 0, y: 32 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.7, ease: EASE }}
        >
          <header className="bg-fabric-ink flex h-8 items-center justify-between px-3">
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-parchment">
              TRUE PRICE RECEIPT — WORKED EXAMPLE
            </span>
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-parchment">AUCTUM.COFFEE</span>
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

/** Card copy per plan code — prices, names and order always come from the catalog (src/lib/plans.ts). */
const HIGHLIGHTS: Partial<Record<PlanCode, { flag?: string; features: string[] }>> = {
  consumer_free: { features: ["TRUST HOME", "SCAN-TO-STORY", "FOLLOW GRAPH", "FEED", "LEARN BASICS"] },
  cupper_pro: { flag: "FOR CERTIFIED CUPPERS", features: ["EVERYTHING IN CUPPER", "UP TO 3 SAMPLE PACKAGES / MONTH", "FROM ROASTERS + SHOPS ON AUCTUM", "REQUIRES A CUPPING CREDENTIAL — FREE IN LEARN"] },
  roaster_pro: { features: ["16 ROASTER TOOLS", "INHERITED 17-TOOL FARMER LAYER", "LOT VERIFICATION + INTAKE QC", "RECIPE VERSIONING + ARTISAN / KAFFELOGIC EXPORT", "EUDR ATTESTATION + AI PROCUREMENT ADVISOR", "ORDER PIPELINE + GROUP BUYING"] },
  roaster_business: { flag: "MOST ROASTERS", features: ["EVERYTHING IN PRO", "EMAIL CAMPAIGNS + AUTOMATIONS", "VERIFIED FARMER RELATIONSHIPS + DE NOVO LOTS", "LICENSE COMPLIANCE (DISTILLERS)", "MULTI-SEAT"] },
  roaster_scale: { flag: "MULTI-FACILITY", features: ["EVERYTHING IN BUSINESS", "SEVERAL FACILITIES, ONE ACCOUNT", "TEAM SEATS", "CUSTOM VOLUME"] },
  roaster_founding: { flag: "FIRST 50 · 24 MONTHS", features: ["ROASTER BUSINESS AT HALF PRICE ($99.50/MO)", "FOUNDING MEMBER BADGE", "LOWER 1.25% SETTLED CARD FEE RATE"] },
  shop_pro: { features: ["ALL 18 SHOP TOOLS", "POS + INVENTORY + ONLINE STORE", "MENU ENGINEERING + RECIPE COSTING", "LOYALTY, PUNCH CARDS, REFERRALS", "EUDR TRANSPARENCY BADGE + AI MENU COPY", "QR PRINT BATCHES + SEO + SCHEMA EXPORT"] },
  shop_business: { flag: "MOST SHOPS", features: ["EVERYTHING IN SHOP PRO", "EMAIL CAMPAIGNS", "AUTOMATIONS", "CRM", "MULTI-LOCATION"] },
  shop_scale: { flag: "GROUPS & FRANCHISES", features: ["EVERYTHING IN BUSINESS", "MULTI-SEAT TEAMS ACROSS LOCATIONS", "CUSTOM PRICING FROM 5 LOCATIONS"] },
  shop_founding: { flag: "FIRST 50 · 24 MONTHS", features: ["SHOP BUSINESS AT HALF PRICE ($89.50/LOC/MO)", "FOUNDING MEMBER BADGE", "LOWER 1.25% SETTLED CARD FEE RATE"] },
};

const ACCENT: Record<string, string> = { consumer: "var(--c-consumer)", roaster: "var(--c-roaster)", shop: "var(--c-shop)", farmer: "var(--c-farmer)" };

interface Card { code: string; name: string; price: string; unit: string; accent: string; to: string; flag?: string; features: string[] }

const CARDS: Card[] = CATALOG.filter((p) => p.persona_tier !== "farmer").map((p) => ({
  code: p.code,
  name: p.name.toUpperCase(),
  price: p.amount_cents === 0 ? "$0" : fmtMoney(p.amount_cents),
  unit: p.amount_cents === 0 ? "FREE" : p.perLocation ? "PER LOCATION / MONTH" : "PER MONTH",
  accent: ACCENT[p.persona_tier],
  to: p.amount_cents === 0 ? `/account?mode=signup&persona=${p.persona_tier}` : `/account?mode=signup&persona=${p.persona_tier}&plan=${p.code}`,
  flag: HIGHLIGHTS[p.code]?.flag,
  features: HIGHLIGHTS[p.code]?.features ?? [p.blurb.toUpperCase()],
}));

/** "AUCTUM Verified / Door 06 waitlist" — institutional brands & importers join a launch queue. */
function BrandWaitlist() {
  const [email, setEmail] = useState("");
  const [org, setOrg] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [err, setErr] = useState<string | null>(null);
  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setState("busy");
    const { error } = await supabase.rpc("join_brand_waitlist", { p_email: email, p_organization: org, p_role: "brand" });
    if (error) {
      setState("idle");
      return setErr(error.message.toUpperCase());
    }
    setState("done");
  };
  return (
    <div id="verified" className="border-t border-[var(--hairline)] pt-4">
      <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink md:text-xs">DOOR 06 STEWARD &amp; INSTITUTIONAL RESERVATION QUEUE (BILLING OFF UNTIL {DOOR06_BILLING_START.toUpperCase()})</p>
      {state === "done" ? (
        <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-oxblood">YOU'RE ON THE LIST — WE'LL WRITE WHEN COMMERCIAL BILLING OPENS.</p>
      ) : (
        <form onSubmit={join} className="mt-2 flex flex-wrap items-center gap-2">
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" aria-label="Email for the Verified waitlist"
            className="bg-burlap-input w-56 border border-[var(--hairline)] px-2 py-1.5 font-mono text-xs text-ink" />
          <input value={org} onChange={(e) => setOrg(e.target.value)} placeholder="Company" aria-label="Company"
            className="bg-burlap-input w-44 border border-[var(--hairline)] px-2 py-1.5 font-mono text-xs text-ink" />
          <button type="submit" disabled={state === "busy"} className="bg-burlap-card border border-[var(--ink)] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ink disabled:opacity-40">
            {state === "busy" ? "JOINING…" : "JOIN THE QUEUE →"}
          </button>
        </form>
      )}
      {err && <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-oxblood">{err}</p>}
    </div>
  );
}

function PlansSection() {
  const navigate = useNavigate();
  return (
    <section className="border-b border-[var(--hairline)]" aria-label="Subscriptions">
      <div className="mx-auto max-w-[1296px] px-4 py-24 md:px-8 md:py-32">
        <p className="kicker">SUBSCRIPTIONS &amp; DESKS</p>
        <hr className="rule mt-4 mb-8" />
        <h2 className="statement max-w-4xl text-4xl text-ink md:text-6xl">
          <WordReveal text="Tools, priced plainly." />
        </h2>

        {/* Farmer Free Forever + Collector Partner + Patron access anchor strip */}
        <div className="mt-14 grid gap-4 md:grid-cols-3">
          <div className="bg-burlap-card border border-[var(--hairline)] p-6" style={{ borderTopWidth: 2, borderTopColor: "var(--c-farmer)" }}>
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-ink">FARMER — FREE FOREVER</h3>
              <span className="font-mono text-[9px] font-medium uppercase tracking-[0.14em]" style={{ color: "var(--c-farmer)" }}>
                NO FEES · NEVER GATED
              </span>
            </div>
            <p className="mt-3 font-mono text-4xl font-semibold text-ink">$0</p>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">ALL 17 FARMER TOOLS · $3.00/LB FLOOR PROTECTED</p>
            <p className="mt-4 text-xs leading-relaxed text-slate">
              Includes Fermentation Lab (K-Dense protocols), Sentinel-2 NDVI crop-health plots, harvest log with offline sync, buyers CRM, Marketing Studio, and EUDR export readiness.
            </p>
            <button
              type="button"
              onClick={() => navigate("/account?mode=signup&persona=farmer")}
              className="mt-5 inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.18em]"
              style={{ color: "var(--c-farmer)" }}
            >
              START AS FARMER →
            </button>
          </div>

          <div className="bg-burlap-card border border-[var(--hairline)] p-6" style={{ borderTopWidth: 2, borderTopColor: "var(--c-farmer)" }}>
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-ink">COLLECTOR PARTNER DESK</h3>
              <span className="font-mono text-[9px] font-medium uppercase tracking-[0.14em]" style={{ color: "var(--c-farmer)" }}>
                80/20 REGISTER RULE
              </span>
            </div>
            <p className="mt-3 font-mono text-4xl font-semibold text-ink">≤20% Share</p>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">$0 SOFTWARE FEE · ZALO SPLIT RECEIPTS</p>
            <p className="mt-4 text-xs leading-relaxed text-slate">
              Wet mills &amp; village collectors aggregate cherry intake, grade by defect count, and receive up to 20% of above-floor net revenue share while keeping ≥80% with named growers.
            </p>
            <button
              type="button"
              onClick={() => navigate("/collector")}
              className="mt-5 inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.18em]"
              style={{ color: "var(--c-farmer)" }}
            >
              OPEN COLLECTOR DESK →
            </button>
          </div>

          <div className="bg-burlap-card border border-[var(--hairline)] p-6" style={{ borderTopWidth: 2, borderTopColor: "var(--c-patron)" }}>
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-ink">PATRON — PRIVATE COMMISSIONS</h3>
              <span className="font-mono text-[9px] font-medium uppercase tracking-[0.14em]" style={{ color: "var(--c-patron)" }}>
                BY APPLICATION · $0 MEMBERSHIP
              </span>
            </div>
            <p className="mt-3 font-mono text-4xl font-semibold text-ink">Per lot</p>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">FOUNDRY PROTOCOL DOSSIER + PATRON ATELIER</p>
            <p className="mt-4 text-xs leading-relaxed text-slate">
              Commission single House, Semi, or De Novo Foundry lots directly from verified roasters and farms. Patrons pay lot and cupper fees openly per brief — zero recurring subscription.
            </p>
            <button
              type="button"
              onClick={() => navigate("/patron")}
              className="mt-5 inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.18em]"
              style={{ color: "var(--c-patron)" }}
            >
              APPLY FOR PATRON ACCESS →
            </button>
          </div>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {CARDS.map((plan, i) => (
            <motion.button
              key={plan.code}
              type="button"
              onClick={() => navigate(plan.to)}
              className="bg-burlap-card group relative border border-[var(--hairline)] text-left"
              initial={{ opacity: 0, y: 32 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.6, delay: Math.min(i, 5) * 0.08, ease: EASE }}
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
                <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">{plan.unit}</p>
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

        {/* Door 06 — The Steward institutional ladder */}
        <div className="mt-14 border-t border-[var(--hairline)] pt-10">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="kicker" style={{ color: "var(--c-steward)" }}>
                DOOR 06 — THE STEWARD · IMPORTER &amp; EXPORT HOUSE LADDER
              </p>
              <h3 className="mt-2 font-display text-2xl text-ink md:text-3xl">
                4-Ring Cryptography &amp; EUDR Operator Tooling ($0 preview until {DOOR06_BILLING_START}).
              </h3>
              <p className="mt-2 max-w-2xl text-sm text-slate">
                Today this desk is a preview that runs on sample lots. The price floor, plot, document and port-fee checks work. EU filing, sealed
                offers, recorded decisions, photo reading, federated benchmarks and audit export are planned and not connected yet.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/steward")}
              className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] underline"
              style={{ color: "var(--c-steward)" }}
            >
              INSPECT STEWARD WORKBENCH →
            </button>
          </div>
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {DOOR06_PLANS.map((sp) => (
              <div
                key={sp.code}
                className="bg-burlap-card flex flex-col border border-[var(--hairline)] p-6"
                style={{ borderTopWidth: 2, borderTopColor: "var(--c-steward)" }}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em]" style={{ color: "var(--c-steward)" }}>
                    {sp.name}
                  </p>
                  <span className="font-mono text-[9px] uppercase text-slate">
                    TRADE {sp.foundingTradeFeePct}% FOUNDING
                  </span>
                </div>
                <p className="mt-3 font-mono text-3xl font-semibold text-ink tabular-nums">
                  ${sp.monthlyUsd.toLocaleString("en-US")}<span className="text-sm font-normal text-slate">/mo</span>
                </p>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                  ${sp.annualUsd.toLocaleString("en-US")}/YR · {sp.ringIsolation}
                </p>
                <p className="mt-3 text-xs leading-relaxed text-ink">{sp.blurb}</p>
                <ul className="mt-4 space-y-1.5 border-t border-[var(--hairline)] pt-3">
                  {sp.highlights.map((h) => (
                    <li key={h} className="font-mono text-[10px] uppercase tracking-[0.1em] text-slate">
                      {h}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => navigate("/account?mode=signup&persona=roaster&desk=steward")}
                  className="mt-auto pt-5 text-left font-mono text-[10px] font-semibold uppercase tracking-[0.16em]"
                  style={{ color: "var(--c-steward)" }}
                >
                  RESERVE DOOR 06 SEAT →
                </button>
              </div>
            ))}
          </div>
        </div>

        <FadeUp delay={0.15} className="mt-10 space-y-3">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink md:text-xs">
            FARMERS — LEARN FREE FOREVER · FLOOR PAYMENTS NEVER GATED BY A CREDENTIAL
          </p>
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink md:text-xs">
            SHOPS &amp; BARS — FULL TOOL STACK INCLUDED FOR VERIFIED BUYERS ON BUSINESS
          </p>
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink md:text-xs">
            SHOP PRICES ARE PER LOCATION · FOUNDING PLANS: THE FIRST {FOUNDING.seats} PAYING MEMBERS, LOCKED {FOUNDING.lockMonths} MONTHS
          </p>
          <BrandWaitlist />
          <p className="kicker pt-2">
            CARD PAYMENTS — SELLERS PAY A MARKETPLACE FEE ON SETTLED CARD TRADE (FOUNDING MEMBERS AT A LOWER RATE) · FARMERS NEVER PAY AUCTUM FEES, AND BUYERS PAY NONE ON MARKETPLACE TRADE · FLAVOR FOUNDRY LOT FEES ARE LISTED BELOW · NEVER ADVERTISING · NEVER SOLD RANK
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
    "What does a Flavor Foundry commission cost?",
    "FARMERS PAY NOTHING. THE ROASTER PAYS THE FARMER OSP (ITS OWN PRICE, PAID TO THE FARM IN FULL, AT LEAST $3.00/LB OR $6.62/KG), A $900 DESIGN & PROTOCOL FEE PER LOT (50% CREDITABLE TO A LATER LOT), THE CUPPER FEE ($75, OR $300 FOR A DE NOVO PANEL; AUCTUM KEEPS 20% OF IT) AND A 1.5% LEDGER & ESCROW FEE ON THE OSP. EXAMPLE: 300 KG HOUSE AT $8/KG, $3,411 IN ALL. THE POST-SALE VALUE SHARE IS SHOWN, NOT CHARGED. FUNDING THROUGH AUCTUM IS COMING SOON.",
  ],
  [
    "What is not available yet?",
    "DOOR 06 STEWARD (/STEWARD), COLLECTOR FIELD DESK (/COLLECTOR), ARE OPEN AS PREVIEWS TODAY. EU FILING IS NOT CONNECTED YET. COMMERCIAL DOOR 06 BILLING OPENS APRIL 1, 2027 (M4). FLAVOR FOUNDRY LOT FUNDING IS COMING SOON.",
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

/** Partner band — the referral program is not a plan and has no price card (Sales Funnel Phase 2). */
function IncludedNew() {
  return (
    <section className="border-b border-[var(--hairline)]" aria-label="Included platform capabilities by plan">
      <div className="mx-auto max-w-[1296px] px-4 py-12 md:px-8">
        <p className="kicker">INCLUDED CAPABILITIES · NO ADD-ON CARD</p>
        <h2 className="mt-2 font-display text-2xl text-ink md:text-3xl">Every built-in capability is included on the plan it sits on — no separate add-on card.</h2>
        <ul className="mt-6 grid gap-x-8 md:grid-cols-2">
          {NEW_FEATURES.map((f) => (
            <li key={f.id} className="flex items-baseline justify-between gap-4 border-b border-[var(--hairline)] py-2">
              <span className="text-ink">{f.name}</span>
              <span className="text-right font-mono text-[11px] uppercase tracking-[0.12em] text-slate">{f.plan}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function FoundryBand() {
  return (
    <section className="border-b border-[var(--hairline)]" aria-label="Flavor Foundry fees">
      <div className="mx-auto max-w-[1296px] px-4 py-12 md:px-8">
        <p className="kicker">FLAVOR FOUNDRY · COMMISSION TERMS</p>
        <h2 className="mt-2 font-display text-2xl text-ink md:text-3xl">A Foundry commission is priced in the open: farmers pay nothing, and every fee is written down.</h2>
        <dl className="mt-6 grid gap-x-8 md:grid-cols-2">
          {[
            ["Farmer OSP", `Set by the roaster, paid to the farm in full; at least $${FLOOR_PER_KG_USD.toFixed(2)}/kg`],
            ["Design & Protocol Fee", `$${DESIGN_FEE_USD} per lot; ${DESIGN_FEE_CREDITABLE_PCT}% creditable to a later lot`],
            ["Ledger & Escrow Fee", `${ESCROW_FEE_PCT}% of the Farmer OSP, paid by the roaster on top`],
            ["Cupper fee", `$${CUPPER_FEE_USD.SEMI} or $${CUPPER_FEE_USD["DE NOVO"]} for a De Novo panel; AUCTUM keeps ${PLATFORM_SHARE_PCT}%`],
            ["Recipe royalty", `Buyer pays the royalty plus ${ROYALTY_SURCHARGE_BPS / 100}%; the author keeps 100%`],
            ["Price floor", "$3.00/lb minimum on every lot"],
            ["Worked example", `300 kg House at $8/kg: $${lotRequestQuote("HOUSE", 300, 8).totalUpfrontQuote.toLocaleString("en-US")}; 600 kg Semi: $${lotRequestQuote("SEMI", 600, 8).totalUpfrontQuote.toLocaleString("en-US")}`],
            ["Value Share", `Shown after sale, not charged: AUCTUM ${VALUE_SHARE_PLATFORM_PCT}% of gross profit, the rest ${VALUE_SHARE_FARMER_PCT}/${VALUE_SHARE_ROASTER_PCT} farm/roaster`],
            ["Cup-score bonus", FUNDING_RULES.bonusLadder.map((b) => `${b.minScore}+ earns ${b.pct}%`).join(", ") + ", paid to the farm"],
            ["Milestone release", FUNDING_RULES.milestones.map((m) => `${m.pct}%`).join(" / ") + " to the farm across the lot"],
            ["Independent QC", "A Tier 2 cupper clears every lot; a De Novo lot needs a panel"],
            ["Funding", "Coming soon; built and under test, switched off today"],
          ].map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-4 border-b border-[var(--hairline)] py-2">
              <dt className="text-ink">{k}</dt>
              <dd className="text-right font-mono text-[11px] uppercase tracking-[0.12em] text-slate">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-6"><GhostButton to="/foundry">READ THE FLAVOR FOUNDRY OVERVIEW</GhostButton></div>
      </div>
    </section>
  );
}

function PartnerBand() {
  return (
    <section id="partner" className="bg-fabric-deep scroll-mt-24 border-b border-[var(--hairline)]" aria-label="Refer a business">
      <div className="mx-auto flex max-w-[1296px] flex-col gap-4 px-4 py-12 md:flex-row md:items-center md:justify-between md:px-8">
        <div>
          <p className="kicker">NOT A PLAN · INCLUDED ON EVERY PLAN</p>
          <h2 className="mt-2 font-display text-2xl text-ink md:text-3xl">Refer a farm, roaster or shop to AUCTUM.</h2>
          <p className="mt-2 max-w-xl text-slate">Every member gets a referral link from their account. Refer a paying account and earn AUCTUM plan credit equal to one month of their plan, credited after their second paid invoice (capped at $399 per referral, up to 12 per calendar year). The account you refer gets 15% off its first month.</p>
        </div>
        <GhostButton to="/account">GET YOUR REFERRAL LINK</GhostButton>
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
      <FoundryBand />
      <IncludedNew />
      <PartnerBand />
      <WarehousePartnerShowcase />
      <FaqSection />
      <CtaSection />
    </>
  );
}
