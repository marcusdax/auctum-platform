import { GUIDES, type GuideKey } from "@/lib/guides";

const ORDER: GuideKey[] = ["brochure", "farmer", "collector", "steward", "roaster", "foundry", "patron", "shop", "cupper", "partner"];

/** /guides — the customer-facing user guides and overview brochure, as PDFs. */
export default function Guides() {
  return (
    <main className="mx-auto max-w-[960px] px-4 pb-24 pt-16 md:px-8">
      <p className="kicker">USER GUIDES</p>
      <h1 className="mt-3 font-display text-4xl text-ink md:text-6xl">One ledger. Six doors.</h1>
      <p className="deck mt-4 max-w-[640px]">A guide for each door, plus a deep dive on the Flavor Foundry: what every tool is for, how to use it step by step, and what it costs. PDFs, free to read and share.</p>
      <ul className="mt-10 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
        {ORDER.map((k) => (
          <li key={k} className="flex flex-wrap items-baseline justify-between gap-3 py-5">
            <div>
              <a href={GUIDES[k].href} target="_blank" rel="noopener" className="font-display text-2xl text-ink hover:text-oxblood">{GUIDES[k].title}</a>
              <p className="mt-1 text-sm text-slate">{GUIDES[k].for}</p>
            </div>
            <a href={GUIDES[k].href} download className="font-mono text-[11px] uppercase tracking-[0.14em] text-oxblood">Download PDF ↓</a>
          </li>
        ))}
      </ul>
    </main>
  );
}
