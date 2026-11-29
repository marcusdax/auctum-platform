import { memo } from "react";
import { FALLBACK_LOTS } from "@/lib/fallback-data";

/**
 * Realized-farmgate lines are sourced from the bundled fallback/demo lot
 * ledger (src/lib/fallback-data.ts) — the same demo path that backs the
 * TrustStrip when Supabase is unreachable. They are illustrative example
 * prices from demo content, not live market data.
 */
const REALIZED_FARMGATE_ITEMS = FALLBACK_LOTS.flatMap((lot) =>
  lot.farmgate_per_lb == null || lot.cup_score == null
    ? []
    : [
        `REALIZED FARMGATE $${lot.farmgate_per_lb.toFixed(2)}/LB — ${lot.name.toUpperCase()} — CQI ${lot.cup_score} (DEMO LEDGER)`,
      ],
);

const DEFAULT_ITEMS = [
  "THE FLOOR: $3.00/LB — INDEPENDENT OF THE C-MARKET",
  "≥80% FARMER PASS-THROUGH",
  "WHEN THE MARKET FALLS, THE FLOOR DOES NOT",
  ...REALIZED_FARMGATE_ITEMS,
  "EVERY LISTING NEEDS A VERIFIED BADGE",
];

interface ProofTickerProps {
  items?: string[];
  dark?: boolean;
  className?: string;
}

/**
 * §5.11 TickerMarquee (ProofTicker) — full-width parchment-deep strip,
 * mono uppercase, ◆ separators, 32s linear loop.
 * Carries an inline "Illustrative example prices" label: the realized
 * farmgate figures come from bundled demo ledger data, not a live feed.
 */
function ProofTicker({ items = DEFAULT_ITEMS, dark = false, className = "" }: ProofTickerProps) {
  const line = items.join("  ◆  ") + "  ◆  ";
  return (
    <div
      className={`relative flex w-full items-stretch overflow-hidden border-y ${
        dark
          ? "border-[var(--hairline-dark)] bg-[var(--navy)] text-parchment"
          : "border-[var(--hairline)] bg-[var(--parchment-deep)] text-ink"
      } ${className}`}
      role="marquee"
      aria-label={`Illustrative example prices — ${line}`}
    >
      <span
        className={`z-10 flex shrink-0 items-center border-r px-2 font-mono text-[9px] font-medium uppercase tracking-[0.14em] ${
          dark
            ? "border-[var(--hairline-dark)] bg-[var(--navy)] text-parchment/80"
            : "border-[var(--hairline)] bg-[var(--parchment-deep)] text-ink/70"
        }`}
      >
        Illustrative example prices
      </span>
      <div className="relative flex-1 overflow-hidden py-3">
        <div className="flex w-max animate-marquee whitespace-nowrap">
          {[0, 1].map((n) => (
            <span
              key={n}
              aria-hidden={n === 1}
              className="font-mono text-[11px] md:text-xs font-medium uppercase tracking-[0.18em]"
            >
              {line}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export default memo(ProofTicker);
