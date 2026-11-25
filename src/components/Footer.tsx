import { Link } from "react-router-dom";
import WaxSeal from "@/components/WaxSeal";
import GhostButton from "@/components/GhostButton";
import InstallPrompt from "@/components/InstallPrompt";

/**
 * §5.13 Footer — ink background, four columns + colophon.
 */
export default function Footer() {
  return (
    <footer className="bg-[var(--ink)] text-parchment">
      <div className="mx-auto max-w-[1296px] px-4 py-16 md:px-8 md:py-24">
        <div className="grid gap-12 md:grid-cols-2 lg:grid-cols-4">
          {/* 1 — brand definition block */}
          <div>
            <p className="font-mono text-xs text-[var(--sage)]">/ˈôk-təm/ — n. [L., fr. augēre, to make greater]</p>
            <ol className="mt-4 space-y-3">
              <li className="deck !text-[var(--sage)] text-base">
                <span className="mr-2 font-mono text-xs not-italic text-parchment">1.</span>
                A platform where farmers, roasters, shops, and drinkers write one ledger together.
              </li>
              <li className="deck !text-[var(--sage)] text-base">
                <span className="mr-2 font-mono text-xs not-italic text-parchment">2.</span>
                Proof, in writing, from origin to cup — verification is a procedure, not a promise.
              </li>
            </ol>
          </div>

          {/* 2 — THE PLATFORM */}
          <nav aria-label="The platform">
            <p className="kicker !text-[var(--sage)]">THE PLATFORM</p>
            <hr className="rule rule-dark mt-3 mb-5" />
            <ul className="space-y-2.5">
              {[
                ["FLAVOR FOUNDRY", "/foundry"],
                ["FEED", "/app/feed"],
                ["TRUST", "/trust"],
                ["PRICING", "/pricing"],
                ["MARKET", "/market"],
                ["LEARN", "/learn"],
                ["SALES FUNNEL", "/funnel"],
                ["CIRCLES", "/circles"],
                ["GET THE APP", "/download"],
                ["USER GUIDES", "/guides"],
                ["OUR STORY", "/story"],
              ].map(([label, to]) => (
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
                ["FARMER", "var(--c-farmer)"],
                ["ROASTER", "var(--c-roaster)"],
                ["SHOP", "var(--c-shop)"],
                ["CONSUMER", "var(--c-consumer)"],
                ["TRUST — THE HUB", "var(--sage)"],
              ].map(([label, color]) => (
                <li key={label}>
                  <Link
                    to={label.startsWith("TRUST") ? "/trust" : `/doors#${label.toLowerCase()}`}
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
            <p className="kicker !text-[var(--sage)]">CORRESPONDENCE</p>
            <hr className="rule rule-dark mt-3 mb-5" />
            <p className="text-sm leading-relaxed text-[var(--sage)]">
              Write to the registry. Every letter is answered in writing.
            </p>
            <div className="mt-5">
              <GhostButton href="/trust" variant="dark">
                CONTACT THE REGISTRY
              </GhostButton>
            </div>
          </div>
        </div>

        <InstallPrompt tone="dark" />
        {/* colophon */}
        <div className="mt-16 flex items-center justify-between gap-6 border-t border-[var(--hairline-dark)] pt-6">
          <p className="font-mono text-[10px] md:text-[11px] uppercase tracking-[0.14em] text-[var(--sage)]">
            © 2026 AUCTUM.COFFEE · VERIFIED, FROM ORIGIN ·{" "}
            <Link to="/legal/terms" className="underline">TERMS</Link> ·{" "}
            <Link to="/legal/privacy" className="underline">PRIVACY</Link> ·{" "}
            <Link to="/legal/subprocessors" className="underline">SUBPROCESSORS</Link> ·{" "}
            <a href="/third-party-notices.txt" className="underline">OPEN-SOURCE NOTICES</a>
          </p>
          <WaxSeal variant="dark" size={44} />
        </div>
      </div>
    </footer>
  );
}
