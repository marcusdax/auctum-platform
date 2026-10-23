import { memo } from "react";

const DEFAULT_ITEMS = [
  "THE FLOOR: $3.00/LB — INDEPENDENT OF THE C-MARKET",
  "≥80% FARMER PASS-THROUGH",
  "WHEN THE MARKET FALLS, THE FLOOR DOES NOT",
  "REALIZED FARMGATE $5.70/LB — FINE ROBUSTA — CQI 82.75",
  "REALIZED FARMGATE $8.00/LB — JAVA ARABICA — CQI 86",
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
 */
function ProofTicker({ items = DEFAULT_ITEMS, dark = false, className = "" }: ProofTickerProps) {
  const line = items.join("  ◆  ") + "  ◆  ";
  return (
    <div
      className={`relative w-full overflow-hidden border-y py-3 ${
        dark
          ? "border-[var(--hairline-dark)] bg-[var(--navy)] text-parchment"
          : "border-[var(--hairline)] bg-[var(--parchment-deep)] text-ink"
      } ${className}`}
      role="marquee"
      aria-label={line}
    >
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
  );
}

export default memo(ProofTicker);
