import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { DESK_BADGES } from "@/lib/auctumBrandAssets";
import { GUIDES, guideForTier, type GuideCategory, type GuideKey } from "@/lib/guides";
import { useAuth } from "@/lib/auth";

type GuideDoc = (typeof GUIDES)[GuideKey];
type FilterValue = "all" | GuideCategory;

const ALL_FILTERS: { id: FilterValue; label: string }[] = [
  { id: "all", label: "All Documents" },
  { id: "overview", label: "Overviews & Index" },
  { id: "specialist", label: "Collector, Steward & Warehouse" },
  { id: "door", label: "Doors 01-06 & Partner" },
  { id: "one_pager", label: "1-Page Briefs" },
  { id: "brand", label: "Brand & Press" },
];

const ALL_ORDER: GuideKey[] = [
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

function keysForPersona(tier: string | null | undefined): GuideKey[] {
  const primaryKey = guideForTier(tier ?? "roaster");
  const keys: GuideKey[] = [primaryKey];
  if (primaryKey === "collector") keys.push("onePagerCollector");
  if (primaryKey === "steward") keys.push("onePagerSteward");
  if (primaryKey === "warehouse") keys.push("onePagerWarehouse");
  if (!keys.includes("brochure")) keys.push("brochure");
  return keys;
}

/**
 * /guides: persona-scoped read-only field guides.
 * - Signed-in non-admin users see only the guide(s) for their active persona in a read-only viewer.
 * - Signed-out visitors see the platform overview brochure and a sign-in prompt for their role manual.
 * - Admin accounts see the full 18-document library, Brand & Press Kit, and PDF downloads.
 */
export default function Guides() {
  const { user, isAdmin, entitlements } = useAuth();
  const activePersona = entitlements.persona;
  const [filter, setFilter] = useState<FilterValue>("all");
  const [readerGuide, setReaderGuide] = useState<GuideDoc | null>(null);

  useEffect(() => {
    document.title = "User Guides & Brochures — AUCTUM.COFFEE";
  }, []);

  useEffect(() => {
    if (!readerGuide) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setReaderGuide(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [readerGuide]);

  const personaKeys = user ? keysForPersona(activePersona) : (["brochure"] as GuideKey[]);
  const availableKeys = isAdmin ? ALL_ORDER : personaKeys;
  const visibleKeys =
    isAdmin && filter !== "all"
      ? availableKeys.filter((k) => GUIDES[k].category === filter)
      : availableKeys;

  return (
    <main className="mx-auto max-w-[1120px] px-4 pb-24 pt-14 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[var(--hairline)] pb-10">
        <div>
          <p className="kicker">
            {isAdmin
              ? "ADMIN LIBRARY · ALL 18 GUIDES & BRAND SPECS"
              : user
                ? `YOUR PERSONA GUIDE (${(activePersona ?? "member").toUpperCase()}) · READ-ONLY`
                : "PLATFORM OVERVIEW · READ-ONLY"}
          </p>
          <h1 className="statement mt-3 text-balance text-4xl text-ink md:text-6xl">
            {isAdmin ? "One ledger. Every desk documented." : "Your desk manual, ready to read."}
          </h1>
          <p className="deck mt-4 max-w-[66ch]">
            {isAdmin
              ? "Complete library across all desks, corridor brochures, one-pagers, and admin brand documents."
              : user
                ? "Showing only the field manual matched to your account persona in read-only mode."
                : "Inspect the AUCTUM platform overview below. Sign in to read the operations manual for your assigned desk."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!user && (
            <Link
              to="/account?next=%2Fguides"
              className="inline-flex min-h-[44px] items-center bg-[var(--ink)] px-5 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-parchment whitespace-nowrap shrink-0"
            >
              Sign in for your desk guide
            </Link>
          )}
          {isAdmin && (
            <Link
              to="/brand"
              className="inline-flex min-h-[44px] items-center border border-[var(--ink)] bg-burlap-card px-5 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink hover:bg-[var(--ink)] hover:text-parchment whitespace-nowrap shrink-0"
            >
              Official Brand &amp; Press Kit (Admin)
            </Link>
          )}
        </div>
      </div>

      {/* Featured Specialist Corridor Callout (Admin full view only) */}
      {isAdmin && (
        <section className="mt-10 grid gap-4 md:grid-cols-3" aria-label="Featured Collector, Steward, and Warehouse manuals">
          {(
            [
              { key: "collector" as const, onePager: "onePagerCollector" as const, badge: DESK_BADGES.collector, label: "Read Guide 08", deskTo: "/collector" },
              { key: "steward" as const, onePager: "onePagerSteward" as const, badge: DESK_BADGES.steward, label: "Read Guide 09", deskTo: "/steward" },
              { key: "warehouse" as const, onePager: "onePagerWarehouse" as const, badge: DESK_BADGES.warehouse, label: "Read Guide 10", deskTo: "/warehouse" },
            ]
          ).map((item) => {
            const g = GUIDES[item.key];
            const op = GUIDES[item.onePager];
            return (
              <article key={item.key} className="bg-burlap-card flex flex-col justify-between border border-[var(--hairline)] p-5">
                <div>
                  <img
                    src={item.badge.svgHref}
                    alt={item.badge.title}
                    width={420}
                    height={112}
                    className="h-14 w-auto border border-[var(--hairline)]"
                  />
                  <h2 className="mt-4 font-display text-2xl text-ink">{g.title}</h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate">{g.for}</p>
                </div>
                <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[var(--hairline)] pt-3 font-mono text-[11px] uppercase tracking-[0.14em]">
                  <button
                    type="button"
                    onClick={() => setReaderGuide(g)}
                    className="cursor-pointer border-0 bg-transparent p-0 text-oxblood underline underline-offset-4 hover:text-ink"
                  >
                    {item.label}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReaderGuide(op)}
                    className="cursor-pointer border-0 bg-transparent p-0 text-ink underline underline-offset-4 hover:text-oxblood"
                  >
                    1-Pager
                  </button>
                  <Link to={item.deskTo} className="ml-auto text-slate underline underline-offset-4 hover:text-ink">
                    Desk
                  </Link>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Interactive Category Filter (Admin only) */}
      <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
        {isAdmin ? (
          <div role="tablist" aria-label="Filter user guides" className="flex flex-wrap gap-2">
            {ALL_FILTERS.map((f) => {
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
        ) : (
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate">
            {user ? "Filtered to your active persona" : "Overview document"}
          </span>
        )}
        <span className="font-mono text-[11px] tabular-nums uppercase tracking-[0.14em] text-slate">
          {visibleKeys.length} READ-ONLY GUIDE{visibleKeys.length === 1 ? "" : "S"}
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
                <button
                  type="button"
                  onClick={() => setReaderGuide(g)}
                  className="mt-1 cursor-pointer border-0 bg-transparent p-0 text-left font-display text-2xl text-ink hover:text-oxblood"
                >
                  {g.title}
                </button>
                <p className="mt-1 text-sm text-slate">{g.for}</p>
              </div>
              <div className="flex items-center gap-4 font-mono text-[11px] uppercase tracking-[0.14em]">
                <button
                  type="button"
                  onClick={() => setReaderGuide(g)}
                  className="cursor-pointer border border-[var(--ink)] bg-burlap-card px-3 py-1.5 text-ink hover:bg-[var(--ink)] hover:text-parchment whitespace-nowrap shrink-0"
                >
                  Read Online
                </button>
                {isAdmin && (
                  <a
                    href={g.href}
                    download
                    className="text-oxblood underline underline-offset-4 hover:opacity-80 whitespace-nowrap shrink-0"
                  >
                    Download PDF
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {/* Inline Read-Only PDF Reader Modal */}
      {readerGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Read-only preview: ${readerGuide.title}`}
          onClick={() => setReaderGuide(null)}
        >
          <div
            className="flex h-[88vh] w-full max-w-5xl flex-col border border-[var(--hairline)] bg-fabric-parchment"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hairline)] bg-burlap-card px-4 py-3">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
                  READ-ONLY PREVIEW · {readerGuide.code}
                </p>
                <h2 className="font-display text-lg text-ink">{readerGuide.title}</h2>
              </div>
              <div className="flex items-center gap-2">
                {isAdmin && (
                  <a
                    href={readerGuide.href}
                    download
                    className="min-h-[36px] inline-flex items-center border border-[var(--hairline)] bg-fabric-parchment px-3 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-oxblood hover:border-ink"
                  >
                    Download (Admin)
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setReaderGuide(null)}
                  aria-label="Close guide reader"
                  className="min-h-[36px] cursor-pointer border border-[var(--ink)] bg-[var(--ink)] px-3 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-parchment"
                >
                  Close
                </button>
              </div>
            </div>
            <iframe
              title={readerGuide.title}
              src={`${readerGuide.href}#toolbar=0&navpanes=0&view=FitH`}
              className="h-full w-full flex-1 bg-white"
            />
          </div>
        </div>
      )}
    </main>
  );
}
