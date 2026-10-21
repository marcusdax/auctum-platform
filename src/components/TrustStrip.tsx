import { useEffect, useState } from "react";
import type { BadgeStatus, BadgeType, TrustBadge } from "@/lib/fallback-data";

const GLYPH_PATHS: Record<BadgeType, string[]> = {
  origin: [
    "M12 3.5c-3.3 0-5.5 2.3-5.5 5.2 0 3.6 5.5 9.3 5.5 9.3s5.5-5.7 5.5-9.3c0-2.9-2.2-5.2-5.5-5.2Z",
    "M3.5 20.5c2-1.2 4-1.8 5.5-2M20.5 20.5c-2-1.2-4-1.8-5.5-2M6 21.5c3.5-1.4 8.5-1.4 12 0",
  ],
  process: [
    "M9.5 3h5M10.5 3v3.2c0 .5-.2 1-.6 1.4C7.6 9.9 7 11.9 7 13.5c0 4 2.2 7 5 7s5-3 5-7c0-1.6-.6-3.6-2.9-5.9-.4-.4-.6-.9-.6-1.4V3",
    "M7.5 13.5h9",
  ],
  quality: [
    "M4 10h12v4a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5v-4Z",
    "M16 11h1.5a2.5 2.5 0 0 1 0 5H16",
    "M18.5 3.5l.7 1.4 1.4.7-1.4.7-.7 1.4-.7-1.4-1.4-.7 1.4-.7.7-1.4Z",
  ],
  logistics: ["M3 7h13v12H3z", "M3 12h13M9.5 7v12", "M17.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM17.5 5.5v2l1.4 1"],
  story: [
    "M12 6c-1.8-1.4-4-2-7-2v13c3 0 5.2.6 7 2 1.8-1.4 4-2 7-2V4c-3 0-5.2.6-7 2Z",
    "M12 6v13",
    "M16.5 11.3a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6Z",
  ],
};

const STATUS_COLORS: Record<BadgeStatus, string> = {
  verified: "var(--status-verified)",
  in_review: "var(--status-review)",
  flagged: "var(--status-flagged)",
};

export function BadgeGlyph({ type, status, size = 14 }: { type: BadgeType; status: BadgeStatus; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke={STATUS_COLORS[status]}
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-label={`${type} badge — ${status.replace("_", " ")}`}
      role="img"
    >
      {GLYPH_PATHS[type].map((d, i) => (
        <path key={i} d={d} />
      ))}
      {type === "origin" && <circle cx="12" cy="8.7" r="1.8" />}
      {status === "verified" && <path d="M19 19l2 2" strokeWidth="1.6" />}
    </svg>
  );
}

interface TrustStripProps {
  /** Badges for this lot/party. Empty array → UNVERIFIED state. */
  badges: TrustBadge[];
  /** mono lot or party ID shown on the strip */
  subjectId: string;
  dark?: boolean;
  onOpenEvidence?: (badge: TrustBadge) => void;
}

/**
 * §5.3 TrustStrip — the hub, made persistent.
 * 28px strip pinned to the top of every Lot / Party / Transaction card.
 * Status colors wipe in L→R on load (strip sweep, 0.4s).
 */
export default function TrustStrip({ badges, subjectId, dark = false, onOpenEvidence }: TrustStripProps) {
  const [swept, setSwept] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setSwept(true));
    return () => cancelAnimationFrame(t);
  }, []);

  const ordered = [...badges].sort((a, b) => {
    const order: BadgeType[] = ["origin", "process", "quality", "logistics", "story"];
    return order.indexOf(a.badge_type) - order.indexOf(b.badge_type);
  });

  return (
    <div
      className={`relative flex h-7 items-center gap-2 overflow-hidden border-b px-2 ${
        dark ? "border-[var(--hairline-dark)] bg-[var(--c-trust)]" : "border-[var(--hairline)] bg-[var(--parchment)]"
      }`}
      role="status"
      aria-label={badges.length === 0 ? "Unverified — no badges" : `Trust strip — ${badges.filter((b) => b.status === "verified").length} of ${badges.length} badges verified`}
    >
      {/* strip sweep — status colors wipe L→R 0.4s */}
      <span
        className="pointer-events-none absolute inset-y-0 left-0 bg-[var(--parchment-deep)] transition-transform duration-[400ms] ease-linear"
        style={{ width: "100%", transform: swept ? "translateX(100%)" : "translateX(0)" }}
        aria-hidden="true"
      />
      {/* seal glyph */}
      <svg viewBox="0 0 120 120" width="12" height="12" fill="none" stroke={dark ? "var(--parchment)" : "var(--oxblood)"} strokeWidth="8" aria-hidden="true">
        <circle cx="60" cy="60" r="52" strokeDasharray="10 12" />
        <path d="M60 24 L68 52 L60 60 L52 52 Z" fill={dark ? "var(--parchment)" : "var(--oxblood)"} stroke="none" />
        <line x1="60" y1="60" x2="60" y2="96" />
      </svg>
      {ordered.length === 0 ? (
        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em]" style={{ color: "var(--status-review)" }}>
          UNVERIFIED — NO BADGES
        </span>
      ) : (
        <span className="flex items-center gap-1.5">
          {ordered.slice(0, 5).map((b) => (
            <button
              key={b.id}
              type="button"
              className="flex items-center"
              title={`${b.badge_type.toUpperCase()} — ${b.status.replace("_", " ").toUpperCase()} — ${b.evidence}`}
              onClick={() => onOpenEvidence?.(b)}
            >
              <BadgeGlyph type={b.badge_type} status={b.status} />
            </button>
          ))}
        </span>
      )}
      <span className={`font-mono text-[10px] tracking-[0.08em] ${dark ? "text-[var(--sage)]" : "text-slate"}`}>
        {subjectId}
      </span>
      <span className="ml-auto">
        <button
          type="button"
          className={`font-mono text-[10px] font-medium uppercase tracking-[0.14em] ${
            dark ? "text-parchment" : "text-oxblood"
          }`}
          onClick={() => ordered[0] && onOpenEvidence?.(ordered[0])}
        >
          EVIDENCE →
        </button>
      </span>
    </div>
  );
}
