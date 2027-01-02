import { useState, type ReactNode } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { GLOSSARY, type GlossaryTermId } from "@/lib/glossary";

/**
 * Inline underlined term trigger that opens a plain-language popout card showing:
 *  1. Function (what it does)
 *  2. Next step (concrete operator action)
 *  3. Why it adds value (commercial, quality, or compliance payoff)
 *
 * Accessible on keyboard (Tab / Enter / Space / Esc) and touch floor tablets.
 */
export default function TermExplain({
  id,
  children,
  className = "",
}: {
  id: GlossaryTermId;
  children?: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const entry = GLOSSARY[id];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Explain ${entry.term}`}
          className={`inline cursor-pointer border-0 bg-transparent p-0 text-left font-inherit text-inherit underline decoration-dotted decoration-[var(--ink)]/70 underline-offset-4 transition-colors hover:decoration-solid hover:text-[var(--oxblood)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)] ${className}`}
        >
          {children ?? entry.term}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={6}
        className="z-[120] w-80 border-[var(--ink)]/30 bg-fabric-parchment p-4 text-ink shadow-[0_14px_40px_rgb(23_35_29/0.18)] sm:w-96"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--hairline)] pb-2.5">
          <div>
            <p className="font-display text-base leading-snug text-ink">{entry.term}</p>
            <p className="mt-0.5 text-xs text-slate">{entry.plainLabel}</p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={`Close ${entry.term} explanation`}
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center border border-[var(--hairline)] font-mono text-xs text-ink hover:border-ink"
          >
            ✕
          </button>
        </div>

        <dl className="mt-3 space-y-2.5 text-xs leading-relaxed">
          <div>
            <dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-slate">
              Function
            </dt>
            <dd className="mt-0.5 text-ink">{entry.whatItDoes}</dd>
          </div>
          <div>
            <dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-oxblood">
              Next step
            </dt>
            <dd className="mt-0.5 text-ink">{entry.nextStep}</dd>
          </div>
          <div>
            <dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-slate">
              Why it adds value
            </dt>
            <dd className="mt-0.5 text-ink">{entry.whyItAddsValue}</dd>
          </div>
        </dl>

        {entry.guideHref && (
          <div className="mt-3 border-t border-[var(--hairline)] pt-2.5">
            <a
              href={entry.guideHref}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-oxblood underline underline-offset-4 hover:text-ink"
            >
              Open field guide PDF
            </a>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
