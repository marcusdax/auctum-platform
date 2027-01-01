/**
 * `/` — "Open the box". Signed-out visitors get the top-of-funnel story (adapted from the brochure);
 * signed-in members go straight to their persona home (/app). The previous homepage lives on at /story.
 */
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import QRCode from "qrcode";
import { useAuth } from "@/lib/auth";
import { DOORS, DOOR_INFO, parseDoor, homeRoute, hasStoredSession, signupHref, shareUrl, priceLine, foundingLine, type Door } from "@/lib/openBox";
import { GUIDES } from "@/lib/guides";
import { NewOnAuctum } from "@/components/NewFeatures";
import ReferralClaim from "@/components/ReferralClaim";
import PlatformOverviewBand from "@/components/home/PlatformOverviewBand";
import { DESK_BADGES } from "@/lib/auctumBrandAssets";
import { PERSONA_DESKS, deskById, type PersonaDeskId } from "@/lib/personaDesks";

const IMG: Record<Door | "hero", string> = { hero: "hero-sacks", farmer: "farmer-portrait", roaster: "roaster-cellar", shop: "shop-bar", cupper: "consumer-cup" };
const src = (k: keyof typeof IMG) => ({
  src: `/openbox/${IMG[k]}-1280.webp`,
  srcSet: `/openbox/${IMG[k]}-640.webp 640w, /openbox/${IMG[k]}-1280.webp 1280w`,
});
const kicker = "font-mono text-[11px] uppercase tracking-[0.18em] text-slate";
const btn = "inline-flex min-h-[44px] items-center justify-center px-5 py-3 font-mono text-[12px] uppercase tracking-[0.14em] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2";

const SPECIALIST_DESK_IDS: PersonaDeskId[] = ["collector", "patron", "steward", "warehouse"];

const DOOR_BADGE: Record<Door, string> = {
  farmer: "DOOR 01 · FREE FOREVER",
  roaster: "DOOR 02 · FROM $79/MO",
  shop: "DOOR 03 · FROM $69/LOC/MO",
  cupper: "DOOR 04 · FREE / $19 PRO",
};

const DOOR_INHERITS: Record<Door, string> = {
  farmer: "17 FIELD TOOLS · MOBILE & OFFLINE-FIRST · ZERO FEE",
  roaster: "INHERITS 17 FARMER TOOLS + 19 ROASTER WORKFLOWS = 36",
  shop: "INHERITS 36 FARMER & ROASTER TOOLS + 20 SHOP TOOLS = 56",
  cupper: "RECEIPTS & SCAN-TO-STORY ONLY · NO BUSINESS TOOL BLOAT",
};

function Hero({ onOpen }: { onOpen: () => void }) {
  return (
    <section aria-labelledby="ob-hero" className="bg-fabric-ink relative overflow-hidden border-b border-[var(--hairline)] text-parchment">
      <img {...src("hero")} sizes="100vw" alt="Stacked green-coffee sacks with origin tags" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-r from-[var(--ink)] via-[var(--ink)]/85 to-[var(--ink)]/45" aria-hidden="true" />
      <div className="relative mx-auto max-w-[1296px] px-4 py-16 md:px-8 md:py-28">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--parchment-deep)]">
          AUCTUM.COFFEE · DIRECT-TRADE LEDGER &amp; OPERATIONS
        </p>
        <h1 id="ob-hero" className="statement mt-4 max-w-[15ch] text-[44px] leading-[1.02] md:text-[84px]">
          Your coffee business, <em className="not-italic text-[#E7C98A]">in a box.</em>
        </h1>
        <p className="mt-5 max-w-[58ch] text-lg leading-relaxed text-[var(--parchment-deep)] md:text-xl">
          AUCTUM packs role-specific operations for farms, collectors, warehouses, roasteries, cafés, importers, and cuppers — uniting pricing, compliance, and provenance on one public record.
        </p>

        {/* High-level economic anchors without decorative pill clutter */}
        <dl className="mt-8 grid max-w-3xl gap-px border border-[var(--hairline-dark)] bg-[var(--hairline-dark)] sm:grid-cols-3">
          {[
            ["$3.00/LB FLOOR", "Guaranteed farmgate base, independent of C-market"],
            ["$0 TO FARMERS", "Never gated for growers, collectors, or free cuppers"],
            ["56 WORKFLOWS", "One inheriting ledger from harvest lot to table QR"],
          ].map(([term, desc]) => (
            <div key={term} className="bg-[var(--ink)]/90 px-4 py-3">
              <dt className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E7C98A]">{term}</dt>
              <dd className="mt-1 text-xs leading-snug text-[var(--parchment-deep)]">{desc}</dd>
            </div>
          ))}
        </dl>

        {/* Single Von Restorff primary action + quiet secondary PDF link */}
        <div className="mt-8 flex flex-wrap items-center gap-5">
          <button
            type="button"
            onClick={onOpen}
            className={`${btn} bg-fabric-parchment cursor-pointer font-semibold text-ink transition-opacity hover:opacity-95`}
          >
            Choose your door ↓
          </button>
          <a
            href={GUIDES.brochure.href}
            target="_blank"
            rel="noopener"
            className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--parchment-deep)] underline underline-offset-4 hover:text-parchment"
          >
            Read the brochure (PDF) →
          </a>
        </div>
      </div>
    </section>
  );
}

function BoxContents({ door }: { door: Door }) {
  const i = DOOR_INFO[door];
  const reduce = useReducedMotion();
  const founding = foundingLine(door);
  return (
    <motion.div
      key={door}
      id={`box-${door}`}
      role="region"
      aria-label={`${i.name} box`}
      data-testid="box-open"
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduce ? 0.15 : 0.35, ease: [0.2, 0.8, 0.2, 1] }}
      style={{ borderTopColor: i.color }}
      className="bg-burlap-card mt-6 grid gap-0 border border-[var(--hairline)] border-t-2 md:grid-cols-[2fr_3fr]"
    >
      <img {...src(door)} sizes="(min-width: 768px) 40vw, 100vw" loading="lazy" alt="" className="h-52 w-full object-cover md:h-full" />
      <div className="p-5 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className={kicker} style={{ color: i.color }}>{DOOR_BADGE[door]}</p>
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{DOOR_INHERITS[door]}</span>
        </div>
        <h3 className="statement mt-2 text-3xl text-ink md:text-4xl">{i.tag}</h3>

        <ul className="mt-5 grid gap-2 sm:grid-cols-2">
          {i.tools.map((t) => (
            <li
              key={t}
              className="bg-fabric-parchment border border-[var(--hairline)] px-3 py-2 text-[14px] text-ink"
            >
              {t}
            </li>
          ))}
        </ul>

        <div className="mt-5 border-t border-[var(--hairline)] pt-4">
          <p className="font-mono text-[13px] font-medium text-ink">
            <span className={kicker}>Terms · </span>{priceLine(door)}
          </p>
          {founding && <p className="mt-1 text-sm text-oxblood">{founding}</p>}
        </div>

        <p className="bg-fabric-deep mt-4 border border-[var(--hairline)] p-3.5 text-[15px] leading-relaxed text-ink">
          <b>Why it pays: </b>{i.why}
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-4">
          <Link to={signupHref(door)} className={`${btn} font-semibold text-parchment`} style={{ background: i.color }}>
            Sign up as {i.name} →
          </Link>
          <Link to="/pricing" className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink underline underline-offset-4 hover:text-oxblood">
            Compare plans
          </Link>
          <a href={`/guides/${door}.pdf`} target="_blank" rel="noopener" className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate underline underline-offset-4 hover:text-ink">
            {i.name} guide (PDF)
          </a>
        </div>
      </div>
    </motion.div>
  );
}

function SpecialistDeskPanel({ specialistId }: { specialistId: PersonaDeskId }) {
  const active = deskById(specialistId);
  const badge =
    specialistId === "collector" || specialistId === "steward" || specialistId === "warehouse"
      ? DESK_BADGES[specialistId]
      : null;
  const specialistGuideHref =
    specialistId === "collector"
      ? GUIDES.collector.href
      : specialistId === "steward"
        ? GUIDES.steward.href
        : specialistId === "warehouse"
          ? GUIDES.warehouse.href
          : specialistId === "patron"
            ? GUIDES.patron.href
            : null;
  const specialistOnePagerHref =
    specialistId === "collector"
      ? GUIDES.onePagerCollector.href
      : specialistId === "steward"
        ? GUIDES.onePagerSteward.href
        : specialistId === "warehouse"
          ? GUIDES.onePagerWarehouse.href
          : null;

  return (
    <motion.div
      key={active.id}
      role="region"
      aria-label={`${active.name} desk`}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      style={{ borderTopColor: active.accent }}
      className="bg-burlap-card mt-6 border border-[var(--hairline)] border-t-2 p-5 md:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em]" style={{ color: active.accent }}>
            {active.doorCode} — {active.name.toUpperCase()}
          </p>
          <span className="mt-1 block font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
            {active.inheritsFrom}
          </span>
        </div>
        {badge && (
          <img
            src={badge.svgHref}
            alt={badge.title}
            width={240}
            height={64}
            className="h-14 w-auto border border-[var(--hairline)]"
          />
        )}
      </div>
      <h3 className="statement mt-3 text-2xl text-ink md:text-4xl">{active.tagline}</h3>
      <p className="mt-3 max-w-3xl text-base leading-relaxed text-ink">{active.description}</p>
      <ul className="mt-5 grid gap-2 sm:grid-cols-2">
        {active.keyTools.map((tool) => (
          <li
            key={tool}
            className="bg-fabric-parchment border border-[var(--hairline)] px-3 py-2 font-mono text-[11px] text-ink"
          >
            {tool}
          </li>
        ))}
      </ul>
      <p className="mt-5 border-t border-[var(--hairline)] pt-4 font-mono text-[13px] font-medium text-ink">
        <span className={kicker}>Terms · </span>{active.pricingLine}
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <Link
          to={active.route}
          className={`${btn} font-semibold text-parchment`}
          style={{ backgroundColor: active.accent }}
        >
          Open {active.shortLabel} Desk →
        </Link>
        <Link
          to={active.signupHref}
          className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink underline underline-offset-4 hover:text-oxblood"
        >
          Sign up as {active.shortLabel}
        </Link>
        {specialistGuideHref && (
          <a
            href={specialistGuideHref}
            target="_blank"
            rel="noopener"
            className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate underline underline-offset-4 hover:text-ink"
          >
            {active.shortLabel} guide (PDF)
          </a>
        )}
        {specialistOnePagerHref && (
          <a
            href={specialistOnePagerHref}
            target="_blank"
            rel="noopener"
            className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate underline underline-offset-4 hover:text-ink"
          >
            One-pager (PDF)
          </a>
        )}
        <Link to="/doors" className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate underline underline-offset-4 hover:text-ink">
          Inspect all doors
        </Link>
      </div>
    </motion.div>
  );
}

function Picker({
  door,
  specialistId,
  onSelectDoor,
  onSelectSpecialist,
}: {
  door: Door;
  specialistId: PersonaDeskId | null;
  onSelectDoor: (d: Door) => void;
  onSelectSpecialist: (id: PersonaDeskId) => void;
}) {
  return (
    <section id="doors" aria-labelledby="ob-doors" className="scroll-mt-16 border-b border-[var(--hairline)] py-16 md:py-24">
      <div className="mx-auto max-w-[1296px] px-4 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className={kicker}>Step 1 · Self-Select Your Desk</p>
            <h2 id="ob-doors" className="statement mt-2 text-4xl text-ink md:text-6xl">Which door is yours?</h2>
            <p className="mt-3 max-w-[62ch] text-slate">
              Inspect the exact workflows, pricing, and inheritance rules for your role in coffee. No blank states or hidden fee schedules.
            </p>
          </div>
          <Link to="/doors" className="font-mono text-[11px] uppercase tracking-[0.16em] text-oxblood underline underline-offset-4">
            COMPARE ALL 56 TOOLS &amp; DOORS →
          </Link>
        </div>

        {/* Core 4 Supply Chain Doors */}
        <div role="tablist" aria-label="Choose your door" className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
          {DOORS.map((d) => {
            const on = specialistId === null && d === door;
            return (
              <button
                key={d}
                type="button"
                role="tab"
                aria-selected={on}
                aria-controls={`box-${d}`}
                onClick={() => onSelectDoor(d)}
                data-door={d}
                className={`group relative min-h-[96px] cursor-pointer border-2 p-4 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ${on ? "" : "bg-burlap-card hover:bg-fabric-deep"}`}
                style={{
                  borderColor: DOOR_INFO[d].color,
                  backgroundColor: on ? DOOR_INFO[d].color : undefined,
                  color: on ? "var(--parchment)" : "var(--ink)",
                }}
              >
                <span className="block font-mono text-[10px] uppercase tracking-[0.14em] opacity-85">
                  {DOOR_BADGE[d]}
                </span>
                <span className="statement mt-1.5 block text-2xl">{DOOR_INFO[d].name}</span>
              </button>
            );
          })}
        </div>

        {/* Specialist & Institutional Strip — shares the same single active detail panel */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--hairline)] pt-4">
          <span className="mr-2 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
            SPECIALIST DESKS:
          </span>
          <div role="tablist" aria-label="Specialist desks" className="flex flex-wrap items-center gap-2">
            {PERSONA_DESKS.filter((d) => SPECIALIST_DESK_IDS.includes(d.id)).map((d) => {
              const selected = specialistId === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => onSelectSpecialist(d.id)}
                  className="cursor-pointer border px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] transition-colors"
                  style={{
                    borderColor: selected ? d.accent : "var(--hairline)",
                    backgroundColor: selected ? d.accent : "var(--parchment)",
                    color: selected ? "var(--parchment)" : "var(--ink)",
                  }}
                >
                  {d.doorCode} · {d.shortLabel.toUpperCase()}
                </button>
              );
            })}
          </div>
        </div>

        {/* Unified Single Active Box/Desk Preview (prevents overlapping drawers & empty-state friction) */}
        <div style={{ perspective: 1200 }}>
          <AnimatePresence mode="wait">
            {specialistId ? (
              <SpecialistDeskPanel key={specialistId} specialistId={specialistId} />
            ) : (
              <BoxContents key={door} door={door} />
            )}
          </AnimatePresence>
        </div>

        <p className="mt-4 text-sm text-slate">
          Refer farms, roasters, or shops?{" "}
          <Link className="underline" to="/pricing#partner">See billing credit terms</Link>{" "}
          or read the <a className="underline" href="/guides/partner.pdf" target="_blank" rel="noopener">Partner / affiliate guide (PDF)</a>.
        </p>
      </div>
    </section>
  );
}

const FLOW = [
  { k: "Farm & Collector", c: "var(--c-farmer)", t: "Logs plots and harvests offline — protected by the $3.00/lb floor and 80/20 station split receipts." },
  { k: "Roastery & Steward", c: "var(--c-roaster)", t: "Verifies green intake, versions roast curves, and enforces EUDR compliance across 4 privacy rings." },
  { k: "Café & Shop", c: "var(--c-shop)", t: "Controls margin per SKU, prints lot-backed table QRs, and retains regulars through local circles." },
  { k: "Cup & Patron", c: "var(--c-consumer)", t: "Scans any bag with no sign-in, earns free cupping credentials, or commissions custom Foundry lots." },
];

const JOURNEY_LINKS: [string, string, string][] = [
  ["Flavor Foundry", "Commission custom 9-dial fermentation lots with independent QC gates", "/foundry"],
  ["Trust Ledger", "Inspect append-only SHA-256 receipts, badges, and farm dossiers", "/trust"],
  ["Live Market", "Browse verified coffee lots, pooled group buys, and schedules", "/market"],
  ["Free Academy", "Earn SCA-aligned cupping and Agronomy certifications offline", "/learn"],
  ["Circles", "Monthly roaster & café pickup clubs tied directly to lot origin", "/circles"],
];

function BetterTogether() {
  const reduce = useReducedMotion();
  return (
    <section aria-labelledby="ob-together" className="bg-fabric-deep border-b border-[var(--hairline)] py-16 md:py-24">
      <div className="mx-auto max-w-[1296px] px-4 md:px-8">
        <p className={kicker}>Step 2 · Connected Mechanism</p>
        <h2 id="ob-together" className="statement mt-2 text-4xl text-ink md:text-6xl">Each box opens onto the next.</h2>
        <ol className="mt-10 grid gap-4 md:grid-cols-4">
          {FLOW.map((s, n) => (
            <motion.li
              key={s.k}
              initial={reduce ? false : { opacity: 0, x: -16 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ delay: reduce ? 0 : n * 0.12, duration: 0.4 }}
              className="bg-burlap-card relative border border-[var(--hairline)] border-t-2 p-5"
              style={{ borderTopColor: s.c }}
            >
              <span className="font-mono text-[11px] text-slate">0{n + 1}{n < 3 && <span aria-hidden className="ml-2">→</span>}</span>
              <h3 className="statement mt-1 text-2xl" style={{ color: s.c }}>{s.k}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-ink">{s.t}</p>
            </motion.li>
          ))}
        </ol>

        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5" aria-label="Explore core platform destinations">
          {JOURNEY_LINKS.map(([title, desc, to]) => (
            <Link
              key={to}
              to={to}
              className="bg-burlap-card group border border-[var(--hairline)] p-4 transition-colors hover:border-[var(--ink)]"
            >
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink group-hover:text-oxblood">
                {title} →
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate">{desc}</p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

const FACTS = [
  ["$3.00/lb", "True Price Floor for farmers — never lowered by the C-market or gated by subscription."],
  ["≥80% Share", "Collector 80/20 Register Rule routes at least 80% of above-floor share to the named grower."],
  ["No ads", "Never paid rank, never sponsor boosts. Verification seals are procedure-backed, never bought."],
  ["Verifiable", "Every harvest, cup score, and EUDR plot check hashes into an inspectable public ledger."],
];

function Proof() {
  return (
    <section aria-labelledby="ob-proof" className="border-b border-[var(--hairline)] py-16 md:py-24">
      <div className="mx-auto max-w-[1296px] px-4 md:px-8">
        <p className={kicker}>Step 3 · Proof You Can Audit</p>
        <h2 id="ob-proof" className="statement mt-2 text-4xl text-ink md:text-6xl">Facts you can check.</h2>
        <dl className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {FACTS.map(([k, v]) => (
            <div key={k} className="border-t border-ink pt-4">
              <dt className="statement text-4xl text-oxblood">{k}</dt>
              <dd className="mt-2 text-[15px] leading-relaxed text-ink">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 flex flex-wrap gap-4 font-mono text-[11px] uppercase tracking-[0.14em] text-slate">
          <Link className="underline hover:text-ink" to="/trust">Inspect the trust ledger →</Link>
          <Link className="underline hover:text-ink" to="/pricing">Review subscriptions &amp; fees →</Link>
          <Link className="underline hover:text-ink" to="/story">Read the platform story →</Link>
        </p>
      </div>
    </section>
  );
}

function Close({
  door,
  specialistId,
  onSelectDoor,
}: {
  door: Door;
  specialistId: PersonaDeskId | null;
  onSelectDoor: (d: Door) => void;
}) {
  const activeSpecialist = specialistId ? deskById(specialistId) : null;
  const labelName = activeSpecialist ? activeSpecialist.shortLabel : DOOR_INFO[door].name;
  const ctaHref = activeSpecialist ? activeSpecialist.signupHref : signupHref(door);
  const shareTarget = activeSpecialist
    ? `https://auctum.coffee${activeSpecialist.route}`
    : shareUrl(door);
  const [qr, setQr] = useState<string>("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    QRCode.toDataURL(shareTarget, { margin: 1, width: 240, color: { dark: "#17231D", light: "#F1F2EA" } })
      .then(setQr)
      .catch(() => setQr(""));
  }, [shareTarget]);

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: "AUCTUM", text: `${labelName} on AUCTUM`, url: shareTarget });
      else {
        await navigator.clipboard.writeText(shareTarget);
        setCopied(true);
      }
    } catch { /* cancelled */ }
  };

  return (
    <section id="start" aria-labelledby="ob-close" className="bg-fabric-ink py-16 text-parchment md:py-24">
      <div className="mx-auto grid max-w-[1296px] gap-10 px-4 md:grid-cols-[3fr_2fr] md:px-8">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--parchment-deep)]">Step 4 · Open Your Desk</p>
          <h2 id="ob-close" className="statement mt-2 text-4xl md:text-6xl">Start as {labelName}.</h2>
          <p className="mt-3 text-sm text-[var(--parchment-deep)]">
            Switch door:{" "}
            {DOORS.map((x) => (
              <button
                key={x}
                type="button"
                onClick={() => onSelectDoor(x)}
                className={`mr-3 cursor-pointer underline-offset-4 ${!specialistId && door === x ? "font-semibold text-parchment underline" : "text-[var(--parchment-deep)] hover:underline"}`}
              >
                {DOOR_INFO[x].name}
              </button>
            ))}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-5">
            <Link to={ctaHref} className={`${btn} bg-fabric-parchment font-semibold text-ink`} data-testid="close-signup">
              Create {labelName} account →
            </Link>
            {activeSpecialist ? (
              <a
                href={
                  activeSpecialist.id === "collector"
                    ? GUIDES.collector.href
                    : activeSpecialist.id === "steward"
                      ? GUIDES.steward.href
                      : activeSpecialist.id === "warehouse"
                        ? GUIDES.warehouse.href
                        : GUIDES.patron.href
                }
                target="_blank"
                rel="noopener"
                className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--parchment-deep)] underline underline-offset-4 hover:text-parchment"
              >
                {labelName} guide (PDF)
              </a>
            ) : (
              <a href={`/guides/${door}.pdf`} target="_blank" rel="noopener" className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--parchment-deep)] underline underline-offset-4 hover:text-parchment">
                {DOOR_INFO[door].name} guide (PDF)
              </a>
            )}
            <a href={GUIDES.brochure.href} target="_blank" rel="noopener" className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--parchment-deep)] underline underline-offset-4 hover:text-parchment">
              Brochure (PDF)
            </a>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-[14px] text-[var(--parchment-deep)]">
            <li><Link className="underline hover:text-parchment" to="/foundry">Flavor Foundry</Link></li>
            <li><Link className="underline hover:text-parchment" to="/collector">Collector Desk</Link></li>
            <li><Link className="underline hover:text-parchment" to="/steward">Door 06: The Steward</Link></li>
            <li><Link className="underline hover:text-parchment" to="/warehouse">Warehouse Partner Desk</Link></li>
            <li><Link className="underline hover:text-parchment" to="/download">Install app</Link></li>
            <li><Link className="underline hover:text-parchment" to="/guides">User guides</Link></li>
            <li><Link className="underline hover:text-parchment" to="/brand">Brand &amp; Press Kit</Link></li>
          </ul>
        </div>
        <div className="flex flex-col items-start gap-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--parchment-deep)]">Share this door</p>
          {qr && <img src={qr} width={180} height={180} alt={`QR code for ${shareTarget}`} className="border border-[var(--hairline-dark)]" />}
          <code className="break-all font-mono text-sm">{shareTarget.replace("https://", "")}</code>
          <button type="button" onClick={share} className={`${btn} cursor-pointer border border-[var(--parchment-deep)]`}>{copied ? "Link copied" : "Share link"}</button>
        </div>
      </div>
    </section>
  );
}

export function OpenBox() {
  const [params, setParams] = useSearchParams();
  const parsed = parseDoor(params.get("door"));
  const door: Door = parsed ?? "roaster";
  const [specialistId, setSpecialistId] = useState<PersonaDeskId | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);

  const selectDoor = (d: Door) => {
    setSpecialistId(null);
    const next = new URLSearchParams(params);
    next.set("door", d);
    setParams(next, { replace: true, preventScrollReset: true });
  };

  const selectSpecialist = (id: PersonaDeskId) => {
    setSpecialistId((cur) => (cur === id ? null : id));
  };

  const openPicker = () => document.getElementById("doors")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });

  useEffect(() => {
    document.title = "AUCTUM.COFFEE — Your coffee business, in a box.";
    if (parsed) document.getElementById("doors")?.scrollIntoView();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={pickerRef} className="pb-20 md:pb-0">
      <Hero onOpen={openPicker} />
      <div className="mx-auto max-w-[1296px] px-4 md:px-8"><ReferralClaim /></div>
      <Picker door={door} specialistId={specialistId} onSelectDoor={selectDoor} onSelectSpecialist={selectSpecialist} />
      <PlatformOverviewBand />
      <BetterTogether />
      <Proof />
      <NewOnAuctum />
      <Close door={door} specialistId={specialistId} onSelectDoor={selectDoor} />
    </div>
  );
}

export default function Home() {
  const { user, loading } = useAuth();
  const r = homeRoute({ signedIn: !!user, loading });
  if (r === "app") return <Navigate to="/app" replace />;
  if (r === "wait" && hasStoredSession(typeof window === "undefined" ? null : window.localStorage)) return null;
  return <OpenBox />;
}
