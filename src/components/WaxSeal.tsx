import { memo } from "react";

interface WaxSealProps {
  /** light = oxblood on parchment; dark = parchment on dark; gold = earned verification foil */
  variant?: "light" | "dark" | "gold";
  size?: number;
  spinning?: boolean;
  className?: string;
}

const COLORS = {
  light: "var(--oxblood)",
  dark: "var(--parchment)",
  gold: "var(--gold)",
} as const;

/**
 * §5.7 WaxSeal — circular dashed-border compass seal.
 * seal-spin 60s. Gold only for 5/5 verified artifacts.
 */
function WaxSeal({ variant = "light", size = 64, spinning = true, className = "" }: WaxSealProps) {
  const c = COLORS[variant];
  return (
    <span
      className={`inline-block ${spinning ? "animate-seal-spin" : ""} ${className}`}
      style={{ width: size, height: size, color: c }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 120 120" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.2">
        <circle cx="60" cy="60" r="56" strokeDasharray="4 5" />
        <circle cx="60" cy="60" r="44" strokeDasharray="2 4" />
        <path
          id={`seal-arc-${variant}`}
          d="M 60,60 m -36,0 a 36,36 0 1,1 72,0 a 36,36 0 1,1 -72,0"
          fill="none"
          stroke="none"
        />
        <text
          fontFamily="'IBM Plex Mono',monospace"
          fontSize="8.5"
          letterSpacing="2.2"
          fill="currentColor"
          stroke="none"
        >
          <textPath href={`#seal-arc-${variant}`} startOffset="0">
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
