import { Link } from "react-router-dom";
import WaxSeal from "@/components/WaxSeal";
import GhostButton from "@/components/GhostButton";
import InstallPrompt from "@/components/InstallPrompt";
import { openThemeStudio } from "@/lib/fabricTheme";
import { useAuth } from "@/lib/auth";

/**
 * §5.13 Footer — ink background, four columns + colophon.
 */
export default function Footer() {
  const { user, isAdmin } = useAuth();
  const platformLinks: [string, string][] = [
    ["THE DOORS", "/doors"],
    ["FLAVOR FOUNDRY", "/foundry"],
    ["TRUST", "/trust"],
    ["PRICING", "/pricing"],
    ["MARKET", "/market"],
    ["LEARN", "/learn"],
    ["SALES FUNNEL", "/funnel"],
    ["CIRCLES", "/circles"],
    ["GET THE APP", "/download"],
    ["USER GUIDES", "/guides"],
    ["OUR STORY", "/story"],
    ...(isAdmin
      ? [
          ["OFFICIAL BRAND & PRESS KIT", "/brand"] as [string, string],
          ["CLOUD WORKBENCH", "/cloud"] as [string, string],
        ]
      : []),
  ];

  return (
    <footer className="bg-fabric-ink text-parchment">
      <div className="mx-auto max-w-[1296px] px-4 py-16 md:px-8 md:py-24">
        <div className="grid gap-12 md:grid-cols-2 lg:grid-cols-4">
          {/* 1 — official inverse lockup + brand definition block */}
          <div>
            <Link to="/" className="mb-5 inline-block focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" aria-label="AUCTUM.COFFEE home">
              <img
                src="/brand/auctum-lockup-horizontal-inverse.svg"
                alt="AUCTUM.COFFEE — Verified, from origin"
                width={260}
                height={57}
                className="h-auto w-[250px] max-w-full"
              />
            </Link>
            <p className="font-mono text-xs text-[var(--sage)]">/ˈôk-təm/ — n. [L., fr. augēre, to make greater]</p>
            <ol className="mt-4 space-y-3">
              <li className="deck !text-[var(--sage)] text-base">
                <span className="mr-2 font-mono text-xs not-italic text-parchment">1.</span>
                A platform where farmers, collectors, warehouses, roasters, shops, importers, and drinkers write one ledger together.
              </li>
              <li className="deck !text-[var(--sage)] text-base">
                <span className="mr-2 font-mono text-xs not-italic text-parchment">2.</span>
                Verified, from origin — verification is a procedure, not a promise.
              </li>
            </ol>
          </div>

          {/* 2 — THE PLATFORM */}
          <nav aria-label="The platform">
            <p className="kicker !text-[var(--sage)]">THE PLATFORM</p>
            <hr className="rule rule-dark mt-3 mb-5" />
            <ul className="space-y-2.5">
              {platformLinks.map(([label, to]) => (
                <li key={label}>
                  <Link
                    to={to}
                    className="group flex items-center gap-3 font-mono text-xs uppercase tracking-[0.18em] text-parchment hover:text-[var(--sage)]"
                  >
                    {label}
                    <span className="transition-transform duration-200 group-hover:translate-x-1">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* 3 — THE DOORS */}
          <nav aria-label="The doors">
            <p className="kicker !text-[var(--sage)]">THE DOORS</p>
            <hr className="rule rule-dark mt-3 mb-5" />
            <ul className="space-y-2.5">
              {[
                ["01 · FARMER", "var(--c-farmer)", "/doors#farmer"],
                ["PARTNER · COLLECTOR DESK", "var(--c-farmer)", "/collector"],
                ["02 · ROASTER", "var(--c-roaster)", "/doors#roaster"],
                ["03 · SHOP / BAR", "var(--c-shop)", "/doors#shop"],
                ["04 · CUPPER / MEMBER", "var(--c-consumer)", "/doors#consumer"],
                ["05 · PATRON", "var(--c-patron)", "/patron"],
                ["06 · THE STEWARD", "var(--c-steward)", "/steward"],
                ["PARTNER · WAREHOUSE DESK", "var(--c-steward)", "/warehouse"],
                ["TRUST — THE HUB", "var(--sage)", "/trust"],
              ].map(([label, color, to]) => (
                <li key={label}>
                  <Link
                    to={to}
                    className="group flex items-center gap-3 font-mono text-xs uppercase tracking-[0.18em] text-parchment hover:text-[var(--sage)]"
                  >
                    <span className="h-px w-4" style={{ backgroundColor: color }} aria-hidden="true" />
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* 4 — CORRESPONDENCE */}
          <div>
            <p className="kicker !text-[var(--sage)]">{user ? "CORRESPONDENCE & SURFACE" : "CORRESPONDENCE"}</p>
            <hr className="rule rule-dark mt-3 mb-5" />
            <p className="text-sm leading-relaxed text-[var(--sage)]">
              Write to the registry. Every letter is answered in writing.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <GhostButton href="/trust" variant="dark">
                CONTACT THE REGISTRY
              </GhostButton>
              {user && (
                <button
                  type="button"
                  onClick={openThemeStudio}
                  className="cursor-pointer border border-[var(--hairline-dark)] px-4 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-parchment transition-colors hover:border-parchment hover:bg-white/5"
                >
                  PALETTE &amp; WEAVE →
                </button>
              )}
            </div>
          </div>
        </div>

        <InstallPrompt tone="dark" />
        {/* colophon — canonical AUCTUM Brand Architecture attribution (§1) */}
        <div className="mt-16 flex flex-wrap items-center justify-between gap-6 border-t border-[var(--hairline-dark)] pt-6">
          <div className="space-y-1.5">
            <p className="font-mono text-[10px] md:text-[11px] tracking-[0.08em] text-parchment">
              © 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.
            </p>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--sage)]">
              AUCTUM — THE TRUST ENGINE COMPANY ·{" "}
              <Link to="/legal/terms" className="underline">TERMS</Link> ·{" "}
              <Link to="/legal/privacy" className="underline">PRIVACY</Link> ·{" "}
              <Link to="/legal/subprocessors" className="underline">SUBPROCESSORS</Link> ·{" "}
              <a href="/third-party-notices.txt" className="underline">OPEN-SOURCE NOTICES</a>
            </p>
          </div>
          <WaxSeal variant="dark" size={44} />
        </div>
      </div>
    </footer>
  );
}
