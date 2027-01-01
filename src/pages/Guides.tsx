import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { DESK_BADGES } from "@/lib/auctumBrandAssets";
import { GUIDES, type GuideCategory, type GuideKey } from "@/lib/guides";

type FilterValue = "all" | GuideCategory;

const FILTERS: { id: FilterValue; label: string }[] = [
  { id: "all", label: "All Documents" },
  { id: "overview", label: "Overviews & Index" },
  { id: "specialist", label: "Collector, Steward & Warehouse" },
  { id: "door", label: "Doors 01–06 & Partner" },
  { id: "one_pager", label: "1-Page Briefs" },
  { id: "brand", label: "Brand & Press" },
];

const ORDER: GuideKey[] = [
  "brochure",
  "userGuidesIndex",
  "collectorStewardBrochure",
  "collector",
  "steward",
  "warehouse",
  "farmer",
  "roaster",
  "foundry",
  "shop",
  "cupper",
  "patron",
  "partner",
  "onePagerCollector",
  "onePagerSteward",
  "onePagerWarehouse",
  "brandGuidelines",
  "narrativesPlaybook",
];

/** /guides — categorized user guides, corridor brochures, one-pagers, and brand specs as PDFs. */
export default function Guides() {
  const [filter, setFilter] = useState<FilterValue>("all");

  useEffect(() => {
    document.title = "User Guides & Brochures — AUCTUM.COFFEE";
  }, []);

  const visibleKeys = filter === "all" ? ORDER : ORDER.filter((k) => GUIDES[k].category === filter);

  return (
    <main className="mx-auto max-w-[1120px] px-4 pb-24 pt-14 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[var(--hairline)] pb-10">
        <div>
          <p className="kicker">USER GUIDES &amp; OPERATIONS MANUALS</p>
          <h1 className="statement mt-3 text-balance text-4xl text-ink md:text-6xl">
            One ledger. Every desk documented.
          </h1>
          <p className="deck mt-4 max-w-[66ch]">
            Complete PDF guides for every door, including Origin Collector (Guide 08), Door 06 Steward Importer
            (Guide 09), Warehouse Partner Desk (Guide 10), Corridor Brochures, Role One-Pagers, and Master Index.
            Free to inspect, print, and share offline.
          </p>
        </div>

        <Link
          to="/brand"
          className="inline-flex min-h-[44px] items-center border border-[var(--ink)] bg-burlap-card px-5 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink hover:bg-[var(--ink)] hover:text-parchment whitespace-nowrap shrink-0"
        >
          Open Brand &amp; Press Kit →
        </Link>
      </div>

      {/* Featured Specialist Corridor Callout */}
      <section className="mt-10 grid gap-4 md:grid-cols-3" aria-label="Featured Collector, Steward, and Warehouse manuals">
        <article className="bg-burlap-card flex flex-col justify-between border border-[var(--hairline)] p-5">
          <div>
            <img
              src={DESK_BADGES.collector.svgHref}
              alt={DESK_BADGES.collector.title}
              width={420}
              height={112}
              className="h-14 w-auto border border-[var(--hairline)]"
            />
            <h2 className="mt-4 font-display text-2xl text-ink">{GUIDES.collector.title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate">{GUIDES.collector.for}</p>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[var(--hairline)] pt-3 font-mono text-[11px] uppercase tracking-[0.14em]">
            <a href={GUIDES.collector.href} target="_blank" rel="noopener" className="text-oxblood underline underline-offset-4">
              Guide 08 (PDF) ↗
            </a>
            <a href={GUIDES.onePagerCollector.href} target="_blank" rel="noopener" className="text-ink underline underline-offset-4 hover:text-oxblood">
              1-Pager ↗
            </a>
            <Link to="/collector" className="ml-auto text-slate underline underline-offset-4 hover:text-ink">
              Desk →
            </Link>
          </div>
        </article>

        <article className="bg-burlap-card flex flex-col justify-between border border-[var(--hairline)] p-5">
          <div>
            <img
              src={DESK_BADGES.steward.svgHref}
              alt={DESK_BADGES.steward.title}
              width={420}
              height={112}
              className="h-14 w-auto border border-[var(--hairline)]"
            />
            <h2 className="mt-4 font-display text-2xl text-ink">{GUIDES.steward.title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate">{GUIDES.steward.for}</p>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[var(--hairline)] pt-3 font-mono text-[11px] uppercase tracking-[0.14em]">
            <a href={GUIDES.steward.href} target="_blank" rel="noopener" className="text-oxblood underline underline-offset-4">
              Guide 09 (PDF) ↗
            </a>
            <a href={GUIDES.onePagerSteward.href} target="_blank" rel="noopener" className="text-ink underline underline-offset-4 hover:text-oxblood">
              1-Pager ↗
            </a>
            <Link to="/steward" className="ml-auto text-slate underline underline-offset-4 hover:text-ink">
              Desk →
            </Link>
          </div>
        </article>

        <article className="bg-burlap-card flex flex-col justify-between border border-[var(--hairline)] p-5">
          <div>
            <img
              src={DESK_BADGES.warehouse.svgHref}
              alt={DESK_BADGES.warehouse.title}
              width={420}
              height={112}
              className="h-14 w-auto border border-[var(--hairline)]"
            />
            <h2 className="mt-4 font-display text-2xl text-ink">{GUIDES.warehouse.title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate">{GUIDES.warehouse.for}</p>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[var(--hairline)] pt-3 font-mono text-[11px] uppercase tracking-[0.14em]">
            <a href={GUIDES.warehouse.href} target="_blank" rel="noopener" className="text-oxblood underline underline-offset-4">
              Guide 10 (PDF) ↗
            </a>
            <a href={GUIDES.onePagerWarehouse.href} target="_blank" rel="noopener" className="text-ink underline underline-offset-4 hover:text-oxblood">
              1-Pager ↗
            </a>
            <Link to="/warehouse" className="ml-auto text-slate underline underline-offset-4 hover:text-ink">
              Desk →
            </Link>
          </div>
        </article>
      </section>

      {/* Interactive Category Filter */}
      <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
        <div role="tablist" aria-label="Filter user guides" className="flex flex-wrap gap-2">
          {FILTERS.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(f.id)}
                className={`min-h-[40px] cursor-pointer border px-3.5 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? "border-[var(--ink)] bg-[var(--ink)] text-parchment"
                    : "border-[var(--hairline)] bg-burlap-card text-ink hover:border-ink"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
        <span className="font-mono text-[11px] tabular-nums uppercase tracking-[0.14em] text-slate">
          {visibleKeys.length} HOSTED PDF{visibleKeys.length === 1 ? "" : "S"}
        </span>
      </div>

      {/* Document Ledger List */}
      <ul className="mt-6 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
        {visibleKeys.map((k) => {
          const g = GUIDES[k];
          return (
            <li key={k} className="flex flex-wrap items-center justify-between gap-4 py-5">
              <div className="max-w-2xl">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                  {g.code} · {g.formatLabel}
                </p>
                <a
                  href={g.href}
                  target="_blank"
                  rel="noopener"
                  className="mt-1 inline-block font-display text-2xl text-ink hover:text-oxblood"
                >
                  {g.title}
                </a>
                <p className="mt-1 text-sm text-slate">{g.for}</p>
              </div>
              <div className="flex items-center gap-4 font-mono text-[11px] uppercase tracking-[0.14em]">
                <a
                  href={g.href}
                  target="_blank"
                  rel="noopener"
                  className="text-ink underline underline-offset-4 hover:text-oxblood whitespace-nowrap shrink-0"
                >
                  Open PDF ↗
                </a>
                <a
                  href={g.href}
                  download
                  className="text-oxblood underline underline-offset-4 hover:opacity-80 whitespace-nowrap shrink-0"
                >
                  Download ↓
                </a>
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
