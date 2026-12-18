import { memo, useId } from "react";

interface WaxSealProps {
  /** light = oxblood on parchment; dark = parchment on dark; ink = forest ink on parchment; gold = earned verification foil */
  variant?: "light" | "dark" | "gold" | "ink";
  size?: number;
  spinning?: boolean;
  className?: string;
}

const COLORS = {
  light: "var(--oxblood)",
  dark: "var(--parchment)",
  gold: "var(--gold)",
  ink: "var(--ink)",
} as const;

/**
 * §5.7 WaxSeal — circular dashed-border compass seal harmonized with AUCTUM Brand Logo Kit.
 * seal-spin 60s. Gold strictly reserved for 5/5 verified provenance profiles.
 */
function WaxSeal({ variant = "light", size = 64, spinning = true, className = "" }: WaxSealProps) {
  const c = COLORS[variant];
  const uid = useId().replace(/:/g, "");
  const arcId = `seal-arc-${variant}-${uid}`;
  return (
    <span
      className={`inline-block shrink-0 ${spinning ? "animate-seal-spin" : ""} ${className}`}
      style={{ width: size, height: size, color: c }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 120 120" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.2">
        <circle cx="60" cy="60" r="56" strokeDasharray="4 5" />
        <circle cx="60" cy="60" r="45" strokeDasharray="2 4" />
        <path
          id={arcId}
          d="M 60,60 m -37,0 a 37,37 0 1,1 74,0 a 37,37 0 1,1 -74,0"
          fill="none"
          stroke="none"
        />
        <text
          fontFamily="'IBM Plex Mono', monospace"
          fontSize="6.9"
          fontWeight="500"
          letterSpacing="1.25"
          fill="currentColor"
          stroke="none"
        >
          <textPath href={`#${arcId}`} startOffset="2%">
            AUCTUM · VERIFIED ORIGIN · AUCTUM ·
          </textPath>
        </text>
        <g strokeLinecap="round">
          <line x1="60" y1="38" x2="60" y2="82" />
          <line x1="38" y1="60" x2="82" y2="60" />
          <line x1="45" y1="45" x2="75" y2="75" strokeWidth="0.8" />
          <line x1="75" y1="45" x2="45" y2="75" strokeWidth="0.8" />
        </g>
        <path d="M60 30 L64 54 L60 60 L56 54 Z" fill="currentColor" stroke="none" />
        <path d="M60 90 L56 66 L60 60 L64 66 Z" />
        <circle cx="60" cy="60" r="4" />
      </svg>
    </span>
  );
}

export default memo(WaxSeal);
