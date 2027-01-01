/** "New on AUCTUM" blocks. One source list (src/lib/newFeatures.ts), three shapes: hub grid, door list, Today strip. */
import { useState } from "react";
import { Link } from "react-router-dom";
import { NEW_FEATURES, featuresFor, type Door } from "@/lib/newFeatures";

const mono = "font-mono text-[10px] md:text-[11px] font-medium uppercase tracking-[0.14em]";

const FEATURED_HOME_IDS = new Set([
  "flavor-foundry",
  "patron-access",
  "sales-funnel",
  "circles",
  "fermentation-lab",
  "eudr-compliance",
]);

/** Home hub section — curated 6-card highlight with on-demand expansion to all 31 capabilities. */
export function NewOnAuctum() {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll
    ? NEW_FEATURES
    : NEW_FEATURES.filter((f) => FEATURED_HOME_IDS.has(f.id));

  return (
    <section className="border-t border-[var(--hairline)] py-20 md:py-28" aria-label="Platform capabilities on AUCTUM">
      <div className="mx-auto max-w-[1296px] px-4 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="kicker">PLATFORM CAPABILITIES</p>
            <h2 className="mt-3 font-display text-4xl text-ink md:text-5xl">Built, wired, and priced in the open.</h2>
            <p className="deck mt-3 max-w-2xl text-lg">
              Every capability states what it does, which door opens it, and which plan includes it. Nothing promised as live before it is built.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className={`${mono} bg-burlap-card cursor-pointer border border-[var(--ink)]/30 px-4 py-2.5 text-ink transition-colors hover:border-[var(--ink)]`}
          >
            {showAll ? "SHOW FEATURED 6 ▲" : `INSPECT ALL ${NEW_FEATURES.length} CAPABILITIES ▼`}
          </button>
        </div>

        <ul className="mt-10 grid gap-px border border-[var(--hairline)] bg-[var(--hairline)] md:grid-cols-2 lg:grid-cols-3">
          {visible.map((f) => (
            <li key={f.id} className="bg-burlap-card p-5 md:p-6">
              <Link to={f.to} className="group block">
                <p className={`${mono} text-slate`}>{f.doors.map((d) => d.toUpperCase()).join(" · ")}</p>
                <p className="mt-2 font-display text-2xl text-ink group-hover:underline">{f.name}</p>
                <p className="mt-2 text-sm text-ink">{f.line}</p>
                <p className={`${mono} mt-3 text-slate`}>{f.plan}</p>
                {f.note && <p className="mt-1 text-xs text-slate">{f.note}</p>}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Inside a persona door. */
export function DoorNew({ door, color }: { door: Door; color: string }) {
  const list = featuresFor(door);
  if (!list.length) return null;
  return (
    <div className="mt-8 border border-[var(--hairline)] p-4 md:p-5">
      <p className={`${mono}`} style={{ color }}>INCLUDED BEHIND THIS DOOR</p>
      <ul className="mt-3 divide-y divide-[var(--hairline)]">
        {list.map((f) => (
          <li key={f.id} className="py-2">
            <Link to={f.to} className="group flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-sm text-ink group-hover:underline">{f.name}</span>
              <span className={`${mono} text-slate`}>{f.plan}</span>
            </Link>
            <p className="text-xs text-slate">{f.line}{f.note ? ` ${f.note}` : ""}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Today page strip for the active persona. */
export function NewForYou({ tier }: { tier: Door }) {
  const list = featuresFor(tier);
  return (
    <section className="mt-12" aria-label="Included in your workspace">
      <p className="caption mb-3">INCLUDED IN YOUR WORKSPACE</p>
      <div className="flex flex-wrap gap-2">
        {list.map((f) => (
          <Link key={f.id} to={f.to} title={f.line}
            className={`${mono} border border-[var(--hairline)] px-3 py-2 text-ink hover:border-ink`}>
            {f.name} →
          </Link>
        ))}
      </div>
    </section>
  );
}
