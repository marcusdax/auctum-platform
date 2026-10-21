import type { ReactNode } from "react";

interface KickerHeaderProps {
  kicker: string;
  statement: ReactNode;
  deck?: ReactNode;
  /** tier-color override for the kicker (persona surfaces) */
  kickerColor?: string;
  dark?: boolean;
  className?: string;
}

/**
 * §5.8 KickerHeader — the section-opening trio:
 * oxblood mono kicker → hairline rule (ink @14%) → huge Fraunces statement + italic deck.
 */
export default function KickerHeader({
  kicker,
  statement,
  deck,
  kickerColor,
  dark = false,
  className = "",
}: KickerHeaderProps) {
  return (
    <header className={className}>
      <p
        className={`kicker ${dark ? "kicker-dark" : ""}`}
        style={kickerColor ? { color: kickerColor } : undefined}
      >
        {kicker}
      </p>
      <hr className={`rule ${dark ? "rule-dark" : ""} mt-4 mb-8`} />
      <h2
        className={`statement text-4xl md:text-5xl lg:text-6xl text-balance ${
          dark ? "text-parchment" : "text-ink"
        }`}
      >
        {statement}
      </h2>
      {deck && (
        <p className={`deck mt-6 text-xl md:text-2xl max-w-3xl ${dark ? "!text-[var(--sage)]" : ""}`}>
          {deck}
        </p>
      )}
    </header>
  );
}
