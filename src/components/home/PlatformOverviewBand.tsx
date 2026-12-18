import { Link } from "react-router-dom";
import { ExternalLink, Download, BookOpen, Compass } from "lucide-react";
import { GUIDES, type GuideMeta } from "@/lib/guides";

const BRIEF_SECTIONS: { title: string; subtitle: string; keys: (keyof typeof GUIDES)[] }[] = [
  {
    title: "01 · Platform Overviews & Master Indices",
    subtitle: "High-level orientation, architectural blueprints, and master reading directory for new participants.",
    keys: ["brochure", "userGuidesIndex", "collectorStewardBrochure"],
  },
  {
    title: "02 · Core Supply Chain Doors (01–04)",
    subtitle: "Role-specific operational manuals covering harvest plots, roasting curves, shop margins, and cupping protocols.",
    keys: ["farmer", "roaster", "shop", "cupper"],
  },
  {
    title: "03 · Specialist & Import Desks (Collector & Steward)",
    subtitle: "Origin wet-mill 80/20 register split, EUDR Art. 9 compliance, 4-ring cryptographic privacy, and maritime AIS tracking.",
    keys: ["collector", "steward", "foundry", "patron", "partner"],
  },
  {
    title: "04 · Brand Identity & Press Kit",
    subtitle: "Official seal geometry, color tokens, typography rules, marketing playbooks, and A4/US Letter letterheads.",
    keys: ["onePagerCollector", "onePagerSteward", "brandGuidelines", "narrativesPlaybook"],
  },
];

export default function PlatformOverviewBand() {
  return (
    <section
      id="platform-overview"
      aria-labelledby="ob-overview"
      className="border-b border-[var(--hairline)] bg-fabric-parchment py-16 md:py-24"
    >
      <div className="mx-auto max-w-[1296px] px-4 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[var(--hairline)] pb-10">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate">
              CORRIDOR COMPENDIUM · ARCHITECTURE &amp; EXECUTIVE BRIEFINGS
            </p>
            <h2 id="ob-overview" className="statement mt-2 max-w-3xl text-balance text-4xl text-ink md:text-6xl">
              From cherry intake to customs seal, inspected in one place.
            </h2>
            <p className="deck mt-4 max-w-[68ch] text-lg">
              Explore the complete library of official AUCTUM briefs, manuals, and architectural guides. Each document is fully inspectable in browser or downloadable for offline field use.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              to="/guides"
              className="inline-flex min-h-[44px] items-center gap-2 bg-[var(--ink)] px-5 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-parchment hover:bg-[var(--oxblood)] whitespace-nowrap shrink-0"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              Open Full 16-Guide Library →
            </Link>
            <Link
              to="/brand"
              className="inline-flex min-h-[44px] items-center gap-2 border border-[var(--hairline)] bg-burlap-card px-5 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink hover:border-ink whitespace-nowrap shrink-0"
            >
              <Compass className="h-4 w-4 text-oxblood" aria-hidden="true" />
              Brand &amp; Press Kit →
            </Link>
          </div>
        </div>

        {/* Scrollable Editorial Compendium Sections */}
        <div className="mt-12 space-y-16">
          {BRIEF_SECTIONS.map((sec) => (
            <div key={sec.title} className="border-b border-[var(--hairline)] pb-12 last:border-b-0 last:pb-0">
              <div className="max-w-2xl">
                <h3 className="font-display text-2xl font-semibold text-ink md:text-3xl">{sec.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate">{sec.subtitle}</p>
              </div>

              <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {sec.keys.map((k) => {
                  const doc: GuideMeta = GUIDES[k];
                  if (!doc) return null;
                  return (
                    <article
                      key={k}
                      className="bg-burlap-card flex flex-col justify-between border border-[var(--hairline)] p-5 transition-colors hover:border-[var(--ink)]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.14em]">
                          <span className="text-oxblood font-semibold">{doc.code}</span>
                          <span className="text-slate">{doc.formatLabel}</span>
                        </div>
                        <h4 className="mt-2.5 font-display text-xl leading-snug text-ink">{doc.title}</h4>
                        <p className="mt-2 text-xs leading-relaxed text-slate">{doc.for}</p>
                      </div>

                      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hairline)] pt-3 font-mono text-[10px] uppercase tracking-[0.14em]">
                        <a
                          href={doc.href}
                          target="_blank"
                          rel="noopener"
                          className="inline-flex items-center gap-1 text-ink underline underline-offset-4 hover:text-oxblood whitespace-nowrap shrink-0"
                        >
                          Open PDF
                          <ExternalLink className="h-3 w-3 text-slate" aria-hidden="true" />
                        </a>
                        <a
                          href={doc.href}
                          download
                          className="inline-flex items-center gap-1 text-oxblood underline underline-offset-4 hover:opacity-85 whitespace-nowrap shrink-0"
                        >
                          <Download className="h-3 w-3" aria-hidden="true" />
                          Download ↓
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
