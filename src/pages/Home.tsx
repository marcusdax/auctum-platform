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

const IMG: Record<Door | "hero", string> = { hero: "hero-sacks", farmer: "farmer-portrait", roaster: "roaster-cellar", shop: "shop-bar", cupper: "consumer-cup" };
const src = (k: keyof typeof IMG) => ({
  src: `/openbox/${IMG[k]}-1280.webp`,
  srcSet: `/openbox/${IMG[k]}-640.webp 640w, /openbox/${IMG[k]}-1280.webp 1280w`,
});
const kicker = "font-mono text-[11px] uppercase tracking-[0.18em] text-slate";
const btn = "inline-flex min-h-[44px] items-center justify-center px-5 py-3 font-mono text-[12px] uppercase tracking-[0.14em] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2";

function Hero({ onOpen }: { onOpen: () => void }) {
  return (
    <section aria-labelledby="ob-hero" className="relative overflow-hidden border-b border-[var(--hairline)] bg-ink text-parchment">
      <img {...src("hero")} sizes="100vw" alt="Stacked green-coffee sacks with origin tags" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover opacity-40" />
      <div className="relative mx-auto max-w-[1296px] px-4 py-20 md:px-8 md:py-32">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--parchment-deep)]">AUCTUM · farm · roastery · café · cup</p>
        <h1 id="ob-hero" className="statement mt-5 max-w-[14ch] text-[48px] leading-[1.02] md:text-[88px]">
          Your coffee business, <em className="text-[#d9a08f] not-italic">in a box.</em>
        </h1>
        <p className="mt-6 max-w-[56ch] text-lg text-[var(--parchment-deep)] md:text-xl">
          AUCTUM packs the tools for your part of coffee — growing, roasting, serving or tasting — and connects every box with a public, verifiable record of where the coffee came from.
        </p>
        <div className="mt-9 flex flex-wrap gap-3">
          <button type="button" onClick={onOpen} className={`${btn} bg-parchment text-ink`}>Open your box ↓</button>
          <a href={GUIDES.brochure.href} target="_blank" rel="noopener" className={`${btn} border border-[var(--parchment-deep)] text-parchment`}>Download the brochure (PDF)</a>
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
      initial={reduce ? { opacity: 0 } : { opacity: 0, rotateX: -70, y: -12 }}
      animate={reduce ? { opacity: 1 } : { opacity: 1, rotateX: 0, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduce ? 0.15 : 0.55, ease: [0.2, 0.8, 0.2, 1] }}
      style={{ transformOrigin: "top center", borderColor: i.color }}
      className="bg-fabric-parchment mt-6 grid gap-0 border-2 md:grid-cols-[2fr_3fr]"
    >
      <img {...src(door)} sizes="(min-width: 768px) 40vw, 100vw" loading="lazy" alt="" className="h-48 w-full object-cover md:h-full" />
      <div className="p-5 md:p-8">
        <p className={kicker} style={{ color: i.color }}>What's in your box</p>
        <h3 className="statement mt-2 text-3xl text-ink md:text-4xl">{i.tag}</h3>
        <ul className="mt-5 grid gap-2 sm:grid-cols-2">
          {i.tools.map((t, n) => (
            <motion.li key={t} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduce ? 0 : 0.25 + n * 0.06 }}
              className="flex gap-2 border-l-2 pl-3 text-[15px] text-ink" style={{ borderColor: i.color }}>{t}</motion.li>
          ))}
        </ul>
        <p className="mt-5 font-mono text-[13px] text-ink"><span className={kicker}>Price · </span>{priceLine(door)}</p>
        {founding && <p className="mt-1 text-sm text-slate">{founding}</p>}
        <p className="mt-4 bg-[var(--parchment-deep)]/50 p-3 text-[15px] text-ink" style={{ borderLeft: `3px solid ${i.color}` }}><b>Why it pays: </b>{i.why}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link to={signupHref(door)} className={`${btn} text-parchment`} style={{ background: i.color }}>Sign up as {i.name}</Link>
          <a href={`/guides/${door}.pdf`} target="_blank" rel="noopener" className={`${btn} border border-[var(--hairline)] text-ink`}>{i.name} guide (PDF)</a>
        </div>
      </div>
    </motion.div>
  );
}

function Picker({ door, setDoor }: { door: Door | null; setDoor: (d: Door) => void }) {
  return (
    <section id="doors" aria-labelledby="ob-doors" className="scroll-mt-16 border-b border-[var(--hairline)] py-16 md:py-24">
      <div className="mx-auto max-w-[1296px] px-4 md:px-8">
        <p className={kicker}>Step 1</p>
        <h2 id="ob-doors" className="statement mt-2 text-4xl text-ink md:text-6xl">Which door is yours?</h2>
        <p className="mt-3 max-w-[60ch] text-slate">Pick your part of coffee to open your box: key tools across the 56-tool stack, transparent pricing, and why it pays.</p>
        <div role="group" aria-label="Choose your door" className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
          {DOORS.map((d) => {
            const on = d === door;
            return (
              <button key={d} type="button" aria-pressed={on} aria-controls={`box-${d}`} onClick={() => setDoor(d)} data-door={d}
                className="group relative min-h-[88px] border-2 p-4 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
                style={{ borderColor: DOOR_INFO[d].color, background: on ? DOOR_INFO[d].color : "transparent", color: on ? "var(--parchment)" : "var(--ink)" }}>
                <span className="block font-mono text-[11px] uppercase tracking-[0.16em] opacity-80">{d === "farmer" || d === "cupper" ? "Free to join" : "Business plans"}</span>
                <span className="statement mt-1 block text-2xl">{DOOR_INFO[d].name}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-sm text-slate">
          Refer businesses or run a circle? <a className="underline" href="/guides/partner.pdf" target="_blank" rel="noopener">Partner / affiliate guide</a>
        </p>
        <div style={{ perspective: 1200 }}>
          <AnimatePresence mode="wait">{door && <BoxContents door={door} />}</AnimatePresence>
        </div>
      </div>
    </section>
  );
}

const FLOW = [
  { k: "Farm", c: "var(--c-farmer)", t: "Logs the harvest and lists the lot — paid at least the $3.00/lb floor." },
  { k: "Roastery", c: "var(--c-roaster)", t: "Verifies the lot, versions the roast, and carries its proof forward." },
  { k: "Café", c: "var(--c-shop)", t: "Buys verified, prints a table QR, keeps margin and regulars in one place." },
  { k: "Cup", c: "var(--c-consumer)", t: "Scans the QR and sees the whole story — no sign-in needed." },
];
const LINKS = [
  ["Marketplace", "lots and orders move between boxes"],
  ["Feed", "follow the people behind your coffee"],
  ["Learn", "free courses and the cupper credential"],
  ["Circles", "regulars who subscribe through a café or roaster"],
  ["Trust ledger", "every claim recorded and publicly checkable"],
];

function BetterTogether() {
  const reduce = useReducedMotion();
  return (
    <section aria-labelledby="ob-together" className="border-b border-[var(--hairline)] bg-[var(--parchment-deep)]/40 py-16 md:py-24">
      <div className="mx-auto max-w-[1296px] px-4 md:px-8">
        <p className={kicker}>Better together</p>
        <h2 id="ob-together" className="statement mt-2 text-4xl text-ink md:text-6xl">Each box opens onto the next.</h2>
        <ol className="mt-10 grid gap-4 md:grid-cols-4">
          {FLOW.map((s, n) => (
            <motion.li key={s.k} initial={reduce ? false : { opacity: 0, x: -16 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, amount: 0.4 }}
              transition={{ delay: reduce ? 0 : n * 0.18, duration: 0.45 }} className="bg-fabric-parchment relative border-t-4 p-5" style={{ borderColor: s.c }}>
              <span className="font-mono text-[11px] text-slate">0{n + 1}{n < 3 && <span aria-hidden className="ml-2">→</span>}</span>
              <h3 className="statement mt-1 text-2xl" style={{ color: s.c }}>{s.k}</h3>
              <p className="mt-2 text-[15px] text-ink">{s.t}</p>
            </motion.li>
          ))}
        </ol>
        <ul className="mt-8 flex flex-wrap gap-2" aria-label="What connects the boxes">
          {LINKS.map(([k, t]) => (
            <li key={k} className="bg-fabric-parchment border border-[var(--hairline)] px-3 py-2 text-sm text-ink"><b>{k}</b> — {t}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const FACTS = [
  ["$3.00/lb", "True Price Floor for farmers, independent of the C-market and never gated by a plan."],
  ["$0", "to join for farmers and cuppers. Business plans are monthly subscriptions."],
  ["No ads", "Never advertising, never paid rank. Gold seals are earned, never decorative."],
  ["Verifiable", "Origin claims go to an append-only public ledger anyone can check — try /trust."],
];

function Proof() {
  return (
    <section aria-labelledby="ob-proof" className="border-b border-[var(--hairline)] py-16 md:py-24">
      <div className="mx-auto max-w-[1296px] px-4 md:px-8">
        <p className={kicker}>Proof, not promises</p>
        <h2 id="ob-proof" className="statement mt-2 text-4xl text-ink md:text-6xl">Facts you can check.</h2>
        <dl className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {FACTS.map(([k, v]) => (
            <div key={k} className="border-t border-ink pt-4">
              <dt className="statement text-4xl text-oxblood">{k}</dt>
              <dd className="mt-2 text-[15px] text-ink">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 text-sm text-slate"><Link className="underline" to="/trust">See the trust ledger</Link> · <Link className="underline" to="/story">Read the longer story</Link> · <Link className="underline" to="/pricing">All pricing</Link></p>
      </div>
    </section>
  );
}

function Close({ door, setDoor }: { door: Door | null; setDoor: (d: Door) => void }) {
  const d = door ?? "roaster";
  const url = shareUrl(d);
  const [qr, setQr] = useState<string>("");
  const [copied, setCopied] = useState(false);
  useEffect(() => { QRCode.toDataURL(url, { margin: 1, width: 240, color: { dark: "#17231D", light: "#F1F2EA" } }).then(setQr).catch(() => setQr("")); }, [url]);
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: "AUCTUM", text: `The ${DOOR_INFO[d].name} box on AUCTUM`, url });
      else { await navigator.clipboard.writeText(url); setCopied(true); }
    } catch { /* cancelled */ }
  };
  return (
    <section id="start" aria-labelledby="ob-close" className="bg-ink py-16 text-parchment md:py-24">
      <div className="mx-auto grid max-w-[1296px] gap-10 px-4 md:grid-cols-[3fr_2fr] md:px-8">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--parchment-deep)]">Ready?</p>
          <h2 id="ob-close" className="statement mt-2 text-4xl md:text-6xl">Open your {DOOR_INFO[d].name} box.</h2>
          {!door && (
            <p className="mt-3 text-sm text-[var(--parchment-deep)]">Not a roaster?{" "}
              {DOORS.filter((x) => x !== "roaster").map((x) => <button key={x} type="button" onClick={() => setDoor(x)} className="mr-2 underline">{DOOR_INFO[x].name}</button>)}
            </p>
          )}
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to={signupHref(d)} className={`${btn} bg-parchment text-ink`} data-testid="close-signup">Sign up as {DOOR_INFO[d].name}</Link>
            <a href={GUIDES.brochure.href} target="_blank" rel="noopener" className={`${btn} border border-[var(--parchment-deep)]`}>Download the brochure</a>
            <a href={`/guides/${d}.pdf`} target="_blank" rel="noopener" className={`${btn} border border-[var(--parchment-deep)]`}>{DOOR_INFO[d].name} guide (PDF)</a>
          </div>
          <ul className="mt-8 space-y-2 text-[15px] text-[var(--parchment-deep)]">
            <li><Link className="underline" to="/foundry">How Flavor Foundry works</Link></li>
            <li><Link className="underline" to="/funnel">How the sales funnel works</Link></li>
            <li><Link className="underline" to="/circles">How Circles work</Link></li>
            <li><Link className="underline" to="/download">Install the app</Link> (phone or desktop)</li>
            <li><Link className="underline" to="/guides">All user guides</Link></li>
          </ul>
        </div>
        <div className="flex flex-col items-start gap-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--parchment-deep)]">Share this box</p>
          {qr && <img src={qr} width={180} height={180} alt={`QR code for ${url}`} className="border border-[var(--hairline-dark)]" />}
          <code className="break-all font-mono text-sm">{url.replace("https://", "")}</code>
          <button type="button" onClick={share} className={`${btn} border border-[var(--parchment-deep)]`}>{copied ? "Link copied" : "Share link"}</button>
        </div>
      </div>
    </section>
  );
}

export function OpenBox() {
  const [params, setParams] = useSearchParams();
  const door = parseDoor(params.get("door"));
  const pickerRef = useRef<HTMLDivElement>(null);
  const setDoor = (d: Door) => {
    const next = new URLSearchParams(params);
    next.set("door", d);
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const openPicker = () => document.getElementById("doors")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  useEffect(() => {
    document.title = "AUCTUM.COFFEE — Your coffee business, in a box.";
    if (door) document.getElementById("doors")?.scrollIntoView();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={pickerRef} className="pb-20 md:pb-0">
      <Hero onOpen={openPicker} />
      <div className="mx-auto max-w-[1296px] px-4 md:px-8"><ReferralClaim /></div>
      <Picker door={door} setDoor={setDoor} />
      <BetterTogether />
      <Proof />
      <NewOnAuctum />
      <Close door={door} setDoor={setDoor} />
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
