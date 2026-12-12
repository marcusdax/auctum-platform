import { useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { usePersona, usePersonaSwitch, TIER_COLORS, TIER_LABELS, TIER_ORDER } from "@/components/app/persona";
import ViewAsPlanSelect from "@/components/app/ViewAsPlanSelect";
import { getViewAsPlan, setViewAsPlan, subscribeViewAs } from "@/lib/viewAs";
import { planByCode } from "@/lib/plans";

/**
 * Admin-only "View as" persona switcher — mono chips with tier-color dots,
 * pinned top-right of the app canvas. Renders nothing for members and signed-out
 * visitors: their persona comes from their account (src/lib/persona.ts).
 */
export default function PersonaSwitcher({ className = "" }: { className?: string }) {
  const [tier, setTier] = usePersona();
  const { canSwitch } = usePersonaSwitch();
  const stored = useSyncExternalStore(subscribeViewAs, getViewAsPlan, () => null);
  if (!canSwitch) return null;
  return (
    <div
      className={`bg-fabric-parchment z-40 flex flex-wrap items-center gap-1 border border-[var(--hairline)] p-1 ${className}`}
      role="group"
      aria-label="Admin: view as persona"
    >
      <span className="hidden px-2 font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate sm:inline">
        VIEW AS
      </span>
      {TIER_ORDER.map((t) => {
        const active = t === tier;
        return (
          <button
            key={t}
            type="button"
            onClick={() => {
              setTier(t);
              if (stored && planByCode(stored)?.persona_tier !== t) setViewAsPlan(null);
            }}
            aria-pressed={active}
            className="flex items-center gap-1.5 px-2 py-1.5 transition-colors"
            style={{
              backgroundColor: active
                ? `color-mix(in srgb, ${TIER_COLORS[t]} 12%, transparent)`
                : "transparent",
            }}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: TIER_COLORS[t] }}
              aria-hidden="true"
            />
            <span
              className="font-mono text-[9px] font-medium uppercase tracking-[0.14em]"
              style={{ color: active ? TIER_COLORS[t] : "var(--slate)" }}
            >
              {TIER_LABELS[t]}
            </span>
          </button>
        );
      })}
      <Link
        to="/app/collector"
        className="border-l border-[var(--hairline)] px-2 py-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-ink hover:underline"
      >
        COLLECTOR
      </Link>
      <Link
        to="/app/steward"
        className="px-2 py-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-[var(--c-steward)] hover:underline"
      >
        STEWARD
      </Link>
      <ViewAsPlanSelect className="ml-1 border-l border-[var(--hairline)]" />
    </div>
  );
}
