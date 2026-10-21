import { usePersona, TIER_COLORS, TIER_LABELS, TIER_ORDER } from "@/components/app/persona";

/**
 * Demo persona switcher (design.md §6 / app.md S0) — four mono chips with
 * tier-color dots, pinned top-right of the app canvas.
 */
export default function PersonaSwitcher({ className = "" }: { className?: string }) {
  const [tier, setTier] = usePersona();
  return (
    <div
      className={`z-40 flex items-center gap-1 border border-[var(--hairline)] bg-[var(--parchment)] p-1 ${className}`}
      role="group"
      aria-label="Demo persona switcher"
    >
      <span className="hidden px-2 font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate sm:inline">
        DEMO
      </span>
      {TIER_ORDER.map((t) => {
        const active = t === tier;
        return (
          <button
            key={t}
            type="button"
            onClick={() => setTier(t)}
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
    </div>
  );
}
