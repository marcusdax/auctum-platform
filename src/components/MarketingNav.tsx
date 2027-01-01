import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Menu, X } from "lucide-react";
import WaxSeal from "@/components/WaxSeal";
import GhostButton from "@/components/GhostButton";
import { useAuth } from "@/lib/auth";

const PRIMARY_LINKS = [
  { to: "/doors", label: "THE DOORS" },
  { to: "/foundry", label: "FLAVOR FOUNDRY" },
  { to: "/trust", label: "TRUST" },
  { to: "/pricing", label: "PRICING" },
  { to: "/market", label: "MARKET" },
];

const ALL_LINKS = [
  ...PRIMARY_LINKS,
  { to: "/learn", label: "LEARN" },
  { to: "/collector", label: "COLLECTOR DESK" },
  { to: "/steward", label: "DOOR 06 · STEWARD" },
  { to: "/warehouse", label: "WAREHOUSE DESK" },
  { to: "/guides", label: "USER GUIDES" },
  { to: "/funnel", label: "SALES FUNNEL" },
  { to: "/circles", label: "CIRCLES" },
  { to: "/download", label: "GET THE APP" },
];

const ADMIN_LINKS = [
  { to: "/brand", label: "OFFICIAL BRAND & PRESS KIT (ADMIN)" },
];

/**
 * §5.1 MarketingNav — sticky top, parchment, hairline bottom border.
 * Left: rotating compass seal + AUCTUM.COFFEE wordmark. Center: 5 buyer-journey mono uppercase tabs.
 * Right: sign-in + ghost button ENTER PLATFORM →. Mobile: full-parchment ledger menu.
 */
export default function MarketingNav() {
  const [openPath, setOpenPath] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const location = useLocation();
  const { user, isAdmin } = useAuth();
  const drawerLinks = isAdmin ? [...ALL_LINKS, ...ADMIN_LINKS] : ALL_LINKS;
  const open = openPath === location.pathname;
  const setOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    setOpenPath((prev) => {
      const cur = prev === location.pathname;
      const resolved = typeof next === "function" ? next(cur) : next;
      return resolved ? location.pathname : null;
    });
  };

  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 50);
    return () => clearTimeout(t);
  }, []);

  return (
    <nav
      className={`bg-fabric-parchment sticky top-0 z-50 pt-safe border-b border-[var(--hairline)] transition-opacity duration-[400ms] ${
        mounted ? "opacity-100" : "opacity-0"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-[1296px] items-center justify-between gap-8 px-4 md:px-8">
        {/* left: official ink compass seal + canonical AUCTUM.COFFEE mark */}
        <Link to="/" className="flex shrink-0 items-center gap-3 whitespace-nowrap" aria-label="AUCTUM — auctum.coffee home">
          <WaxSeal variant="ink" size={34} />
          <span className="whitespace-nowrap font-display text-xl font-semibold tracking-[0.02em] text-ink">AUCTUM.COFFEE</span>
        </Link>

        {/* center: focused mono uppercase links aligned to buyer journey (Hick's law — 5 tabs >=1024px) */}
        <div className="hidden items-center gap-6 lg:flex xl:gap-8">
          {PRIMARY_LINKS.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) =>
                `relative whitespace-nowrap pb-1 font-mono text-[10.5px] font-medium uppercase tracking-[0.14em] transition-colors ${
                  isActive
                    ? "text-oxblood after:absolute after:bottom-0 after:left-1/2 after:h-px after:w-6 after:-translate-x-1/2 after:bg-[var(--oxblood)]"
                    : "text-ink hover:text-oxblood"
                }`
              }
            >
              {l.label}
            </NavLink>
          ))}
        </div>

        {/* right: CTA + hamburger */}
        <div className="flex shrink-0 items-center gap-3">
          <NavLink to="/account" className="hidden whitespace-nowrap font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink hover:text-oxblood md:inline">
            {user ? "ACCOUNT" : "SIGN IN"}
          </NavLink>
          <GhostButton to="/app" className="hidden whitespace-nowrap !px-4 !py-2 md:inline-flex">
            {user ? "OPEN WORKSPACE" : "ENTER PLATFORM"}
          </GhostButton>
          <button
            type="button"
            className="flex h-10 w-10 items-center justify-center text-ink lg:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* mobile: full-parchment ink-typed ledger menu — sign-in/CTA pinned above a scrolling link list so neither is ever clipped off-screen */}
      {open && (
        <div className="bg-fabric-parchment flex max-h-[calc(100dvh-4rem)] flex-col border-t border-[var(--hairline)] lg:hidden">
          <div className="bg-fabric-parchment flex shrink-0 flex-col gap-2 border-b border-[var(--hairline)] px-5 py-4">
            <NavLink
              to="/account"
              className="block w-full py-2 text-center font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-ink hover:text-oxblood"
            >
              {user ? "ACCOUNT" : "SIGN IN"}
            </NavLink>
            <GhostButton to="/app" className="w-full justify-center">
              {user ? "OPEN WORKSPACE" : "ENTER PLATFORM"}
            </GhostButton>
          </div>
          <ul className="min-h-0 overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]">
            {[{ to: "/", label: "HOME" }, ...drawerLinks].map((l, i) => (
              <li key={l.to} className="border-b border-[var(--hairline)] last:border-b-0">
                <NavLink
                  to={l.to}
                  className={({ isActive }) =>
                    `group flex items-center gap-4 px-5 py-4 ${isActive ? "text-oxblood" : "text-ink"}`
                  }
                >
                  <span className="font-mono text-[10px] tracking-[0.14em] text-slate">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="font-display text-xl">{l.label}</span>
                  <span className="ml-auto font-mono text-xs transition-transform duration-200 group-hover:translate-x-1">
                    →
                  </span>
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      )}
    </nav>
  );
}
