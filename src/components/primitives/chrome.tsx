/**
 * Primitives group — shared app-surface chrome for /app/* pages.
 * AppSurface renders the existing <AppNav />, the pillar watermark, a folio
 * mark, and — for platform admins only — a "View as" persona chip row.
 * Members always see their own account persona (src/lib/persona.ts).
 */
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import AppNav from "@/components/AppNav";
import FolioMark from "@/components/FolioMark";
import { TIER_COLOR, TIER_LABEL } from "@/components/primitives/data";
import type { PersonaTier } from "@/components/primitives/data";
import { usePersonaSwitch } from "@/components/app/persona";
import ViewAsPlanSelect from "@/components/app/ViewAsPlanSelect";
import ViewAsBanner from "@/components/app/ViewAsBanner";
import { useAuth } from "@/lib/auth";
import { isBusinessPersona } from "@/lib/identity";
import { signupHref } from "@/lib/gate";
import { Link, useLocation } from "react-router-dom";

/* ---------------- AppSurface ---------------- */

interface AppSurfaceProps {
  folio: string;
  section: string;
  pillar: "biz" | "market" | "learn";
  tier: PersonaTier;
  onTier: (t: PersonaTier) => void;
  children: ReactNode;
}

export default function AppSurface({ folio, section, tier, onTier, children }: AppSurfaceProps) {
  const { canSwitch } = usePersonaSwitch();
  const { user, loading, entitlements } = useAuth();
  const { pathname } = useLocation();
  const showFolio = !user || isBusinessPersona(entitlements.persona);
  const anon = !loading && !user;
  return (
    <div className="bg-fabric-parchment relative min-h-[100dvh]">
      {!anon && <AppNav />}
      {showFolio && <FolioMark folio={folio} section={section} />}
      {!anon && <div className="md:pl-[72px]"><ViewAsBanner /></div>}
      <div className={`px-4 pb-24 pt-12 md:pr-12 md:pt-16 ${anon ? "md:pl-12" : "md:pl-[104px]"}`}>
        <div className="mx-auto max-w-[1296px]">
          {anon && (
            <div data-testid="public-preview" className="bg-burlap-card mb-10 flex flex-wrap items-center justify-between gap-3 border border-[var(--hairline)] p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate md:text-[11px]">
                PUBLIC PREVIEW — READ ONLY. SIGN UP FREE TO BUY, COMMIT, POST AND TRACK PROGRESS.
              </p>
              <span className="flex gap-4 font-mono text-[11px] uppercase tracking-[0.14em]">
                <Link to={signupHref(pathname)} className="text-ink underline">SIGN UP FREE →</Link>
                <Link to={signupHref(pathname, "signin")} className="text-slate underline">SIGN IN</Link>
              </span>
            </div>
          )}
          {/* admin-only "View as" chips — members never see a persona switcher */}
          {canSwitch && (
          <div className="mb-10 flex flex-wrap items-center gap-3">
            <span className="caption">VIEW AS (ADMIN)</span>
            {(["farmer", "roaster", "shop", "consumer", "patron"] as PersonaTier[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onTier(t)}
                className="bg-burlap-card flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em] transition-colors"
                style={{
                  borderColor: tier === t ? TIER_COLOR[t] : "var(--hairline)",
                  color: tier === t ? TIER_COLOR[t] : "var(--slate)",
                  backgroundColor: tier === t ? `color-mix(in srgb, ${TIER_COLOR[t]} 8%, var(--parchment))` : undefined,
                }}
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: TIER_COLOR[t] }} />
                {TIER_LABEL[t]}
              </button>
            ))}
            <Link to="/app/collector" className="bg-burlap-card border border-[var(--hairline)] px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--c-farmer)] hover:border-[var(--ink)]">
              COLLECTOR DESK
            </Link>
            <Link to="/app/steward" className="bg-burlap-card border border-[var(--hairline)] px-2.5 py-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--c-steward)] hover:border-[var(--ink)]">
              DOOR 06 STEWARD
            </Link>
            <ViewAsPlanSelect className="border border-[var(--hairline)]" />
          </div>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}

/* ---------------- CountUp (mono KPIs count up 1.2s) ---------------- */

export function CountUp({ value, decimals = 0, duration = 1200 }: { value: number; decimals?: number; duration?: number }) {
  const [display, setDisplay] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const played = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries[0].isIntersecting || played.current) return;
        played.current = true;
        const start = performance.now();
        const tick = (now: number) => {
          const p = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - p, 3);
          setDisplay(value * eased);
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        io.disconnect();
      },
      { threshold: 0.4 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [value, duration]);

  return (
    <span ref={ref}>
      {display.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
    </span>
  );
}

/* ---------------- WordReveal (Fraunces greeting, word-by-word) ---------------- */

export function WordReveal({ text, className = "" }: { text: string; className?: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(t);
  }, []);
  return (
    <span className={className}>
      <span className="sr-only">{text}</span>
      {text.split(" ").map((w, i) => (
        <span key={i} className="inline-block overflow-hidden align-bottom" aria-hidden="true">
          <span
            className="inline-block transition-all duration-700"
            style={{
              transform: on ? "translateY(0)" : "translateY(24px)",
              opacity: on ? 1 : 0,
              transitionDelay: `${i * 60}ms`,
              transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)",
            }}
          >
            {w}
            {i < text.split(" ").length - 1 ? " " : ""}
          </span>
        </span>
      ))}
    </span>
  );
}

/* ---------------- Drawer — 640px right drawer / bottom sheet ---------------- */

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  kicker: string;
  accent?: string;
  children: ReactNode;
}

export function Drawer({ open, onClose, kicker, accent = "var(--oxblood)", children }: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <>
      {/* dim layer */}
      <div
        className={`bg-fabric-parchment fixed inset-0 z-[60] backdrop-blur-[2px] transition-opacity duration-300 ${
          open ? "opacity-85" : "pointer-events-none opacity-0"
        }`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={kicker}
        className={`bg-fabric-parchment fixed z-[70] overflow-y-auto border-[var(--ink)]/20 shadow-[0_14px_40px_rgb(23_35_29/0.16)] transition-transform duration-300
          inset-x-0 bottom-0 max-h-[90dvh] rounded-t-sm border-t
          md:inset-x-auto md:bottom-0 md:right-0 md:top-0 md:h-full md:max-h-none md:w-[640px] md:max-w-[92vw] md:border-l md:border-t-0
          ${
            open
              ? "translate-y-0 md:translate-x-0"
              : "pointer-events-none translate-y-full md:translate-y-0 md:translate-x-full"
          }`}
        style={{ transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)" }}
      >
        <header className="bg-fabric-parchment sticky top-0 z-10 flex h-12 box-content pt-safe items-center justify-between border-b border-[var(--hairline)] px-4 md:px-6">
          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.18em]" style={{ color: accent }}>
            {kicker}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-slate hover:text-ink"
          >
            CLOSE ✕
          </button>
        </header>
        <div className="px-4 py-6 md:px-6">{children}</div>
      </aside>
    </>
  );
}

/* ---------------- FullCanvas — tool takes the desk (margin dashboard) ---------------- */

interface FullCanvasProps {
  open: boolean;
  onClose: () => void;
  kicker: string;
  accent?: string;
  children: ReactNode;
}

export function FullCanvas({ open, onClose, kicker, accent = "var(--oxblood)", children }: FullCanvasProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="bg-fabric-parchment fixed inset-0 z-[70] overflow-y-auto">
      <header className="bg-fabric-parchment sticky top-0 z-10 flex h-12 box-content pt-safe items-center justify-between border-b border-[var(--hairline)] px-4 md:px-8">
        <span className="font-mono text-[11px] font-medium uppercase tracking-[0.18em]" style={{ color: accent }}>
          {kicker}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-slate hover:text-ink"
        >
          CLOSE ✕
        </button>
      </header>
      <div className="px-4 py-8 md:px-8">{children}</div>
    </div>
  );
}

/* ---------------- Modal (upgrade / commit) ---------------- */

interface ModalProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  label: string;
}

export function Modal({ open, onClose, children, label }: ModalProps) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      <div className="bg-fabric-parchment fixed inset-0 opacity-85 backdrop-blur-[2px]" aria-hidden="true" />
      <div
        className="bg-fabric-parchment relative z-10 w-full max-w-md border border-[var(--ink)]/25 p-6 shadow-[0_14px_40px_rgb(23_35_29/0.16)]"
        style={{ animation: "modalIn 0.25s cubic-bezier(0.22,1,0.36,1)" }}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
      <style>{`@keyframes modalIn { from { transform: scale(0.96); opacity: 0; } to { transform: scale(1); opacity: 1; } }`}</style>
    </div>
  );
}
