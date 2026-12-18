import { useState } from "react";
import TrustStrip from "@/components/TrustStrip";
import WaxSeal from "@/components/WaxSeal";
import type { Lot, TrustBadge } from "@/lib/fallback-data";
import { LocationLink } from "@/components/map/Location";
import LotJourneyPathMap from "@/components/map/LotJourneyPathMap";

interface ReceiptLotCardProps {
  lot: Lot;
  badges: TrustBadge[];
  onOpenLedger?: (lot: Lot) => void;
  showJourneyPath?: boolean;
  className?: string;
}

/**
 * §5.4 ReceiptLotCard — the reference site's receipt card, promoted to a
 * data component fed by Supabase `lots` + `trust_badges`.
 * Gold-foil seal only when 5/5 badges verified.
 */
export default function ReceiptLotCard({
  lot,
  badges,
  onOpenLedger,
  showJourneyPath = true,
  className = "",
}: ReceiptLotCardProps) {
  const [hover, setHover] = useState(false);
  const lotBadges = badges.filter((b) => b.lot_id === lot.id);
  const allVerified = lotBadges.length === 5 && lotBadges.every((b) => b.status === "verified");

  const specs: [string, string][] = [
    ["PROCESS", lot.process],
    ["ALTITUDE", lot.altitude],
    ["HARVEST WINDOW", lot.harvest_window],
    ["FARMGATE", lot.farmgate_per_lb != null ? `$${lot.farmgate_per_lb.toFixed(2)}/LB` : "IN TRIAL"],
  ];

  return (
    <article
      className={`group relative border border-[var(--hairline)] bg-[var(--parchment)] transition-transform duration-300 ${className}`}
      style={{ transform: hover ? "translateY(-2px)" : "none", transitionTimingFunction: "cubic-bezier(0.22,1,0.36,1)" }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      {/* sage header strip */}
      <header className="flex h-8 items-center justify-between bg-[var(--slate)] px-3">
        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-parchment">
          LOT — {lot.name} — <LocationLink focus={{ kind: "lot", value: lot.id }}>{lot.region}</LocationLink>
        </span>
        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-parchment">AUCTUM.COFFEE</span>
      </header>

      {/* TrustStrip directly under the header */}
      <TrustStrip badges={lotBadges} subjectId={`LOT ${lot.lot_code}`} />

      <div className="px-4 pt-4 pb-3">
        <h3 className="font-display text-2xl leading-tight text-ink">{lot.producer}</h3>
        <p className="deck text-base">
          <em>{lot.species}</em>
        </p>

        {/* mono spec table, dotted separators */}
        <dl className="mt-4">
          {specs.map(([k, v]) => (
            <div
              key={k}
              className="flex items-baseline justify-between gap-3 border-b border-dotted border-[var(--hairline)] py-1.5 last:border-b-0"
            >
              <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate">{k}</dt>
              <dd className="text-right font-mono text-xs text-ink">{v}</dd>
            </div>
          ))}
        </dl>

        {/* giant mono cup score + rotating seal */}
        <div className="mt-4 flex items-end justify-between">
          <div>
            <p className="caption">CUP SCORE</p>
            <p className="font-mono text-[56px] font-semibold leading-none text-ink">
              {lot.cup_score != null ? lot.cup_score : "—"}
            </p>
          </div>
          <span className={hover ? "[&>span]:animate-seal-spin-fast" : ""}>
            <WaxSeal variant={allVerified ? "gold" : "light"} size={52} />
          </span>
        </div>
      </div>

      {/* compact zero-PII origin-to-port journey path strip */}
      {showJourneyPath && <LotJourneyPathMap lotCode={lot.lot_code} variant="compact" />}

      {/* boxed oxblood footer */}
      <footer className="mx-3 mb-3 mt-3 border border-[var(--oxblood)] px-3 py-2 text-center">
        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-oxblood">
          AUCTUM RECEIPT — VERIFIED, FROM ORIGIN
        </span>
      </footer>

      {/* VIEW LEDGER appears on hover */}
      <button
        type="button"
        onClick={() => onOpenLedger?.(lot)}
        className={`absolute right-3 top-10 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-oxblood transition-opacity duration-200 ${
          hover ? "opacity-100" : "opacity-0"
        }`}
      >
        VIEW LEDGER →
      </button>
    </article>
  );
}
