import { GUIDES, type GuideKey } from "@/lib/guides";

/** Small "Read the guide" link used in empty states. Opens the hosted PDF in a new tab. */
export default function GuideLink({ guide, label }: { guide: GuideKey; label?: string }) {
  const g = GUIDES[guide];
  return (
    <a href={g.href} target="_blank" rel="noopener" data-testid="guide-link"
      className="mt-3 ml-3 inline-block font-mono text-[10px] uppercase tracking-[0.14em] text-slate underline underline-offset-4 hover:text-ink">
      {label ?? `Read the ${g.title.toLowerCase()}`} (PDF) ↗
    </a>
  );
}
