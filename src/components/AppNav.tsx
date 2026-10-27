import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { Settings, ChevronUp, Users } from "lucide-react";
import type { PersonaTier } from "@/lib/fallback-data";
import { usePersona, usePersonaSwitch } from "@/components/app/persona";
import ViewAsPlanSelect from "@/components/app/ViewAsPlanSelect";

const TIER_COLORS: Record<PersonaTier, string> = {
  farmer: "var(--c-farmer)",
  roaster: "var(--c-roaster)",
  shop: "var(--c-shop)",
  consumer: "var(--c-consumer)",
  patron: "var(--c-patron)",
};

const TIER_LABELS: Record<PersonaTier, string> = {
  farmer: "FARMER",
  roaster: "ROASTER",
  shop: "SHOP",
  consumer: "CONSUMER",
  patron: "PATRON",
};

const PRIMITIVES = [
  { key: "feed", label: "FEED", to: "/app/feed", icon: "/icon-feed.svg" },
  { key: "trust", label: "TRUST", to: "/trust", icon: "/icon-trust.svg" },
  { key: "biz", label: "BIZ", to: "/app/biz", icon: "/icon-biz.svg" },
  { key: "market", label: "MARKET", to: "/app/market", icon: "/icon-market.svg" },
  { key: "learn", label: "LEARN", to: "/app/learn", icon: "/icon-learn.svg" },
  { key: "funnel", label: "FUNNEL", to: "/app/funnel", icon: "/icon-funnel.svg" },
] as const;

const PILLAR_BY_PRIMITIVE: Record<string, string> = {
  feed: "PILLAR — SOCIAL & PROFESSIONAL COMMUNITY",
  learn: "PILLAR — SOCIAL & PROFESSIONAL COMMUNITY",
  biz: "PILLAR — SMALL BUSINESS MANAGEMENT",
  market: "PILLAR — SMALL BUSINESS MANAGEMENT",
  funnel: "PILLAR — SMALL BUSINESS MANAGEMENT",
  trust: "PILLAR — BOTH / THE HUB",
};

export function PillarWatermark({ primitive }: { primitive: keyof typeof PILLAR_BY_PRIMITIVE }) {
  return (
    <span className="pointer-events-none fixed bottom-4 right-4 z-40 font-mono text-[9px] uppercase tracking-[0.18em] text-[var(--slate)]">
      {PILLAR_BY_PRIMITIVE[primitive]}
    </span>
  );
}

/**
 * §5.2 AppNav — the five primitives plus SALES FUNNEL (approved 2026-10-24), locked at six icons.
 * Desktop: left rail. Mobile: bottom bar, 56px tall; six equal columns keep each target ≥ 60px wide
 * at 360px, and labels shrink to 7px tracking so FUNNEL fits. Do not add a seventh — nest instead.
 * The persona chip shows the signed-in account's persona; only platform admins
 * can open it as a "View as" switcher (src/lib/persona.ts).
 */
export default function AppNav() {
  const [tier, setTier] = usePersona();
  const { canSwitch } = usePersonaSwitch();
  const [personaMenu, setPersonaMenu] = useState(false);
  const accent = TIER_COLORS[tier];

  const items = PRIMITIVES.map((p) => ({
    ...p,
    disabled: p.key === "biz" && (tier === "consumer" || tier === "patron"),
  }));

  const icon = (src: string, active: boolean, disabled: boolean) => (
    <span
      className="block h-5 w-5"
      style={{
        backgroundColor: disabled ? "var(--slate)" : active ? accent : "var(--ink)",
        WebkitMask: `url(${src}) center / contain no-repeat`,
        mask: `url(${src}) center / contain no-repeat`,
        opacity: disabled ? 0.5 : 1,
      }}
      aria-hidden="true"
    />
  );

  const railItem = (p: (typeof items)[number]) =>
    p.disabled ? (
      <span
        key={p.key}
        title="Consumers inherit transparency, not tools."
        className="relative flex cursor-not-allowed flex-col items-center gap-1.5 px-2 py-3 opacity-60"
      >
        {icon(p.icon, false, true)}
        <span className="font-mono text-[9px] font-medium uppercase tracking-[0.18em] text-slate">{p.label}</span>
      </span>
    ) : (
      <NavLink
        key={p.key}
        to={p.to}
        className={({ isActive }) =>
          `relative flex flex-col items-center gap-1.5 border-t-2 px-2 py-3 transition-colors ${
            isActive ? "bg-[var(--parchment-deep)]" : "border-transparent hover:bg-[var(--parchment-deep)]"
          }`
        }
        style={({ isActive }) => ({ borderTopColor: isActive ? accent : "transparent" })}
      >
        {({ isActive }) => (
          <>
            {icon(p.icon, isActive, false)}
            <span
              className="font-mono text-[9px] font-medium uppercase tracking-[0.18em]"
              style={{ color: isActive ? accent : "var(--slate)" }}
            >
              {p.label}
            </span>
          </>
        )}
      </NavLink>
    );

  return (
    <>
      {/* desktop left rail */}
      <nav className="fixed bottom-0 left-0 top-0 z-50 hidden w-[72px] flex-col pt-safe border-r border-[var(--hairline)] bg-[var(--parchment)] md:flex">
        {/* persona chip (account persona); admins can open "View as" */}
        <div className="relative border-b border-[var(--hairline)] p-2">
          <button
            type="button"
            onClick={() => canSwitch && setPersonaMenu((v) => !v)}
            disabled={!canSwitch}
            className="flex w-full flex-col items-center gap-1 px-1 py-2 disabled:cursor-default"
            aria-label={canSwitch ? "Persona — admin view as" : `Persona: ${TIER_LABELS[tier]}`}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: accent }} />
            <span className="font-mono text-[8px] font-medium uppercase tracking-[0.14em] text-ink">
              {TIER_LABELS[tier]}
            </span>
          </button>
          {canSwitch && personaMenu && (
            <div className="absolute left-full top-0 z-50 ml-2 w-44 border border-[var(--hairline)] bg-[var(--parchment)] p-2">
              <p className="caption mb-2">VIEW AS (ADMIN)</p>
              {(Object.keys(TIER_LABELS) as PersonaTier[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTier(t);
                    setPersonaMenu(false);
                  }}
                  className="flex w-full items-center gap-2 px-2 py-1.5 text-left hover:bg-[var(--parchment-deep)]"
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: TIER_COLORS[t] }} />
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink">{TIER_LABELS[t]}</span>
                </button>
              ))}
              <ViewAsPlanSelect className="mt-1 w-full border border-[var(--hairline)]" />
            </div>
          )}
        </div>

        {/* six primitives */}
        <div className="flex flex-1 flex-col justify-center gap-1 px-1">{items.map(railItem)}</div>

        {/* bottom: settings + expand tier */}
        <div className="border-t border-[var(--hairline)] p-2">
          {tier !== "consumer" && tier !== "shop" && (
            <span
              className="mb-1 flex flex-col items-center gap-1 px-1 py-2 font-mono text-[8px] uppercase tracking-[0.12em] text-slate"
              title="Expand tier — keeps your data, your tools, your Trust profile. One account."
            >
              <ChevronUp size={14} style={{ color: accent }} />
              EXPAND
            </span>
          )}
          <NavLink
            to="/app/circle"
            className="flex w-full flex-col items-center gap-1 py-2 font-mono text-[8px] uppercase tracking-[0.12em] text-slate hover:text-ink"
            style={({ isActive }) => ({ color: isActive ? accent : undefined })}
            aria-label="My circle"
            title="My circle"
          >
            <Users size={16} />
            MY CIRCLE
          </NavLink>
          <Link to="/account" className="flex w-full justify-center py-2 text-slate hover:text-ink" aria-label="Account and billing" title="Account and billing">
            <Settings size={16} />
          </Link>
        </div>
      </nav>

      {/* mobile bottom bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 flex pb-safe border-t border-[var(--hairline)] bg-[var(--parchment)] md:hidden">
        {items.map((p) =>
          p.disabled ? (
            <span
              key={p.key}
              title="Consumers inherit transparency, not tools."
              className="flex h-14 min-w-0 flex-1 cursor-not-allowed flex-col items-center justify-center gap-0.5 opacity-50"
            >
              {icon(p.icon, false, true)}
              <span className="font-mono text-[8px] font-medium uppercase tracking-[0.08em] text-slate">{p.label}</span>
            </span>
          ) : (
            <NavLink
              key={p.key}
              to={p.to}
              className="flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 border-t-2"
              style={({ isActive }) => ({ borderTopColor: isActive ? accent : "transparent" })}
            >
              {({ isActive }) => (
                <>
                  {icon(p.icon, isActive, false)}
                  <span
                    className="font-mono text-[8px] font-medium uppercase tracking-[0.08em]"
                    style={{ color: isActive ? accent : "var(--slate)" }}
                  >
                    {p.label}
                  </span>
                </>
              )}
            </NavLink>
          )
        )}
      </nav>
      <MobileMore accent={accent} />
    </>
  );
}

/** Phones: the bottom bar stays at six; everything else (My circle first) sits in a small More sheet. */
const MORE_LINKS: [string, string][] = [
  ["MY CIRCLE", "/app/circle"],
  ["MAP", "/app/map"],
  ["ACCOUNT & BILLING", "/account"],
  ["SETTINGS", "/app/settings"],
  ["PRICING", "/pricing"],
  ["GET THE APP", "/download"],
];
function MobileMore({ accent }: { accent: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="md:hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="mobile-more"
        className="fixed bottom-[calc(3.5rem+env(safe-area-inset-bottom)+8px)] left-3 z-50 border border-[var(--hairline)] bg-[var(--parchment)] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ink shadow-sm"
      >
        {open ? "CLOSE" : "MORE"}
      </button>
      {open && (
        <nav id="mobile-more" aria-label="More" className="fixed bottom-[calc(3.5rem+env(safe-area-inset-bottom)+44px)] left-3 z-50 flex flex-col border border-[var(--hairline)] bg-[var(--parchment)] shadow-md">
          {MORE_LINKS.map(([label, to]) => (
            <Link key={to} to={to} onClick={() => setOpen(false)} className="border-b border-[var(--hairline)] px-4 py-3 font-mono text-[11px] uppercase tracking-[0.14em] last:border-b-0" style={{ color: label === "MY CIRCLE" ? accent : "var(--ink)" }}>
              {label}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
