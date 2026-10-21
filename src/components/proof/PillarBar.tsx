import { useState } from "react";
import { motion } from "framer-motion";
import { EASE } from "@/components/proof/utils";

/**
 * The True Price Floor — five-pillar stacked bar (pricing.md S2 / scan.md layer 1).
 * Graded sage→ink tints (platform doctrine, never tier colors).
 * Segments wipe L→R in sequence; optional running-total readout counts $0.00 → $3.00.
 */

const PILLARS = [
  { label: "HOUSEHOLD SUBSISTENCE", amount: 1.2, def: "FOOD, HOUSING, SCHOOLING — THE HOUSEHOLD HELD WHOLE." },
  { label: "FARM OPERATING", amount: 0.8, def: "LABOR, INPUTS, HARVEST AND DRYING — THE FARM KEPT RUNNING." },
  { label: "DEBT SERVICING", amount: 0.2, def: "SEASONAL CREDIT RETIRED ON SCHEDULE — NO DEBT SPIRAL." },
  { label: "INFRASTRUCTURE & MARKET ACCESS", amount: 0.3, def: "BEDS, TARPS, TRANSPORT, FEES — THE ROUTE TO MARKET." },
  { label: "RESILIENCE & REINVESTMENT", amount: 0.5, def: "REPLANTING, SAVINGS, BUFFER — NEXT SEASON PAID FOR." },
] as const;

/* graded sage → ink tints */
const TINTS = ["#7B8E7F", "#687B6C", "#57695C", "#45574B", "#17231D"];

export const FLOOR_TOTAL = 3.0;

interface PillarBarProps {
  /** bar height in px (64 on pricing, ~28 mini on scan) */
  height?: number;
  /** show the $3.00/LB total block at the right end */
  showTotal?: boolean;
  /** show mono labels under segments */
  showLabels?: boolean;
  /** hover a segment to isolate its definition (pricing.md interactions) */
  interactive?: boolean;
  /** play the L→R wipe on mount */
  animateIn?: boolean;
  className?: string;
}

export default function PillarBar({
  height = 64,
  showTotal = false,
  showLabels = true,
  interactive = false,
  animateIn = true,
  className = "",
}: PillarBarProps) {
  const [active, setActive] = useState<number | null>(null);

  return (
    <div className={className}>
      <div className="flex w-full items-stretch" style={{ height }} role="img" aria-label="True Price Floor — $3.00 per pound across five pillars">
        {PILLARS.map((p, i) => (
          <motion.div
            key={p.label}
            className={`relative ${interactive ? "cursor-help" : ""}`}
            style={{
              width: `${(p.amount / FLOOR_TOTAL) * 100}%`,
              backgroundColor: TINTS[i],
              transformOrigin: "left",
              opacity: active === null || active === i ? 1 : 0.35,
              transition: "opacity 0.2s ease-out",
            }}
            initial={animateIn ? { scaleX: 0 } : false}
            whileInView={{ scaleX: 1 }}
            viewport={{ once: true, amount: 0.6 }}
            transition={{ duration: 0.3, delay: animateIn ? i * 0.3 : 0, ease: EASE }}
            onMouseEnter={() => interactive && setActive(i)}
            onMouseLeave={() => interactive && setActive(null)}
          >
            {height >= 48 && (
              <span className="absolute left-2 top-1.5 font-mono text-[10px] font-medium tracking-[0.08em] text-parchment">
                ${p.amount.toFixed(2)}
              </span>
            )}
          </motion.div>
        ))}
        {showTotal && (
          <motion.div
            className="flex items-center justify-center border border-[var(--ink)] bg-[var(--parchment)] px-3 md:px-5"
            initial={animateIn ? { opacity: 0 } : false}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.3, delay: animateIn ? PILLARS.length * 0.3 : 0 }}
          >
            <span className="whitespace-nowrap font-mono text-sm md:text-base font-semibold tracking-[0.08em] text-ink">
              $3.00/LB
            </span>
          </motion.div>
        )}
      </div>

      {showLabels && (
        <div className="mt-2 flex w-full flex-wrap gap-x-4 gap-y-1 md:flex-nowrap">
          {PILLARS.map((p, i) => (
            <button
              key={p.label}
              type="button"
              disabled={!interactive}
              onMouseEnter={() => interactive && setActive(i)}
              onMouseLeave={() => interactive && setActive(null)}
              // tap / keyboard: touch screens have no hover
              onClick={() => interactive && setActive((v) => (v === i ? null : i))}
              onFocus={() => interactive && setActive(i)}
              onBlur={() => interactive && setActive(null)}
              aria-pressed={interactive ? active === i : undefined}
              className={`text-left font-mono text-[9px] md:text-[10px] font-medium uppercase tracking-[0.1em] ${
                active === i ? "text-ink" : "text-slate"
              }`}
            >
              {p.label} <span className="text-oxblood">${p.amount.toFixed(2)}</span>
            </button>
          ))}
        </div>
      )}

      {/* hover tooltip — isolate each pillar's definition */}
      <div className="mt-3 min-h-[1.5rem]">
        <p
          className={`font-mono text-[10px] md:text-[11px] uppercase tracking-[0.14em] text-slate transition-opacity duration-200 ${
            active !== null ? "opacity-100" : "opacity-0"
          }`}
          aria-live="polite"
        >
          {active !== null ? `${PILLARS[active].label} — ${PILLARS[active].def}` : "\u00A0"}
        </p>
      </div>
    </div>
  );
}
