import { Link } from "react-router-dom";
import type { ReactNode } from "react";

interface LedgerRowProps {
  index: string;
  name: ReactNode;
  descriptor: string;
  to?: string;
  dark?: boolean;
  className?: string;
}

/**
 * §5.12 LedgerRow — mono index → Fraunces name → mono descriptor → right arrow.
 * Hairline separators; hover tint sweep + 4px arrow nudge.
 */
export default function LedgerRow({ index, name, descriptor, to, dark = false, className = "" }: LedgerRowProps) {
  const inner = (
    <>
      <span className={`w-8 shrink-0 font-mono text-xs tracking-[0.14em] ${dark ? "text-[var(--sage)]" : "text-slate"}`}>
        {index}
      </span>
      <span className={`font-display text-lg md:text-xl ${dark ? "text-parchment" : "text-ink"}`}>{name}</span>
      <span
        className={`ml-auto hidden text-right font-mono text-[10px] md:text-[11px] uppercase tracking-[0.14em] sm:block ${
          dark ? "text-[var(--sage)]" : "text-slate"
        }`}
      >
        {descriptor}
      </span>
      <span
        className={`shrink-0 font-mono text-sm transition-transform duration-200 group-hover:translate-x-1 ${
          dark ? "text-parchment" : "text-ink"
        }`}
        aria-hidden="true"
      >
        →
      </span>
    </>
  );
  const classes = `group flex items-center gap-4 border-b px-3 py-4 transition-colors duration-200 ${
    dark
      ? "border-[var(--hairline-dark)] hover:bg-[rgb(241_242_234/0.06)]"
      : "border-[var(--hairline)] hover:bg-[var(--parchment-deep)]"
  } ${className}`;
  if (to) {
    return (
      <Link to={to} className={classes}>
        {inner}
      </Link>
    );
  }
  return <div className={classes}>{inner}</div>;
}
