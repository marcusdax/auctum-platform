import { useEffect, useRef, useState } from "react";
import type { Tool } from "@/lib/fallback-data";

interface InheritedLayerPillProps {
  /** upstream tier the tools were inherited from */
  fromTier: "farmer" | "roaster";
  tools: Tool[];
  /** expand once on first reveal, then collapse (home teaser behavior) */
  autoExpandOnce?: boolean;
  className?: string;
}

const TIER_COLORS = {
  farmer: "var(--c-farmer)",
  roaster: "var(--c-roaster)",
} as const;

/**
 * §5.5 InheritedLayerPill — the signature interaction.
 * Outline-only pill (the deliberate Von Restorff exception to the 2px-radius
 * law), tinted at 12% with the upstream tier color. Expands into an accordion
 * of read-only tool rows tagged `INHERITED ≠ OWNED`.
 */
export default function InheritedLayerPill({
  fromTier,
  tools,
  autoExpandOnce = false,
  className = "",
}: InheritedLayerPillProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const played = useRef(false);
  const color = TIER_COLORS[fromTier];

  useEffect(() => {
    if (!autoExpandOnce || played.current) return;
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !played.current) {
          played.current = true;
          setOpen(true);
          const t = setTimeout(() => setOpen(false), 1800);
          io.disconnect();
          return () => clearTimeout(t);
        }
      },
      { threshold: 0.6 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [autoExpandOnce]);

  return (
    <div ref={rootRef} className={className}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 rounded-full border-[1.5px] px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] transition-colors"
        style={{ borderColor: color, color, backgroundColor: `color-mix(in srgb, ${color} 12%, transparent)` }}
      >
        <span>
          INHERITED LAYER — {tools.length} {fromTier.toUpperCase()} TOOLS
        </span>
        <span className="whitespace-nowrap">{open ? "CLOSE ↑" : "VIEW THEM →"}</span>
      </button>
      <div
        className="grid transition-[grid-template-rows] duration-[250ms] ease-out"
        style={{ gridTemplateRows: open ? "1fr" : "0fr" }}
      >
        <div className="overflow-hidden">
          <ul
            className="mt-2 divide-y divide-[var(--hairline)] border border-[var(--hairline)]"
            style={{ backgroundColor: `color-mix(in srgb, ${color} 6%, transparent)` }}
          >
            {tools.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5" style={{ backgroundColor: color }} aria-hidden="true" />
                  <span className="font-mono text-xs text-ink">{t.slug}</span>
                  <span className="hidden text-xs text-slate sm:inline">— {t.name}</span>
                </span>
                <span className="whitespace-nowrap font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
                  INHERITED ≠ OWNED
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
