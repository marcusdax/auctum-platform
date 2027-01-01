import { useState, type ReactNode } from "react";

/**
 * Compact "Start Here" orientation strip placed at the top of each Warehouse and
 * Steward Desk tab. Explains in plain language what the tab does, the operator's
 * concrete next step, and why it matters. Collapsible after first read.
 */
export default function DeskTabGuide({
  title,
  whatItDoes,
  nextStep,
  whyItMatters,
  defaultOpen = true,
  extraAction,
}: {
  title: string;
  whatItDoes: ReactNode;
  nextStep: ReactNode;
  whyItMatters: ReactNode;
  defaultOpen?: boolean;
  extraAction?: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section
      aria-label={`${title} guide`}
      className="border border-[var(--hairline)] bg-fabric-parchment px-4 py-3 text-ink"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
            Start here
          </span>
          <h2 className="font-display text-base text-ink">{title}</h2>
          <span className="text-[11px] text-slate">
            Tap any dotted-underlined term for function, next step, and value.
          </span>
        </div>
        <div className="flex items-center gap-2">
          {extraAction}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="min-h-[36px] cursor-pointer border border-[var(--hairline)] bg-burlap-card px-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink hover:border-ink"
          >
            {open ? "Hide guide" : "Show guide"}
          </button>
        </div>
      </div>

      {open && (
        <div className="mt-3 grid gap-3 border-t border-[var(--hairline)] pt-3 text-xs leading-relaxed md:grid-cols-3">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-slate">
              What this tab does
            </p>
            <p className="mt-1 text-ink">{whatItDoes}</p>
          </div>
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-oxblood">
              Your next step
            </p>
            <p className="mt-1 text-ink">{nextStep}</p>
          </div>
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-slate">
              Why it adds value
            </p>
            <p className="mt-1 text-ink">{whyItMatters}</p>
          </div>
        </div>
      )}
    </section>
  );
}
