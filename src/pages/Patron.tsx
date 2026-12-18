/**
 * `/patron` — Patron access, the premium way into the Flavor Foundry. Public and informative; the application sits at the foot of the page.
 * A Patron is not a self-signup: a free account applies, an administrator approves, and the account then opens the Patron workspace.
 * Every figure comes from the same libraries the product and the database tests use. No invented records, scores or counts.
 * Voice: private commission house. See docs/voice-and-terminology.md and docs/patron.md.
 */
import { Link } from "react-router-dom";
import PatronApply from "@/components/patron/ApplyForm";
import { WhoPays } from "@/components/patron/Commissions";
import { GUIDES } from "@/lib/guides";
import { MOQ_KG } from "@/lib/lotRequests";
import { PANEL_MIN } from "@/lib/lotRequests";
import { MAX_NAMED_CUPPERS } from "@/lib/patron";

const kicker = "font-mono text-[11px] uppercase tracking-[0.18em] text-slate";
const btn = "inline-flex min-h-[44px] items-center justify-center px-5 py-3 font-mono text-[12px] uppercase tracking-[0.14em] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2";

const STEPS = [
  ["Apply", "Patron access is by application. A free account applies, and an AUCTUM administrator reads it. Approval opens the Patron workspace on that account."],
  ["Commission", `Write the brief and choose the tier. Name a roaster, or post the brief to the board for any roaster to take. Name the cuppers you would like to score the lot, if you wish: up to ${MAX_NAMED_CUPPERS}, or a panel of ${PANEL_MIN} or more for a De Novo lot.`],
  ["Follow", "The roaster requests a farm and a protocol. The farm reserves a tank and ferments to the written protocol. You see each step when it is recorded: the stage and the time."],
  ["Receive", "Independent cuppers score the lot. A lot below the pass mark returns for rework and does not ship. You take the coffee roasted by your roaster, or green to roast yourself."],
] as const;

const DOSSIER = [
  ["Farm", "The farm that fermented the lot."],
  ["Protocol", "Its name, version and tier, fixed by a hash. The settings stay with the roaster."],
  ["Lab slot", "The dates the farm reserved its tank."],
  ["Cupping", "Each round, each credential, each score, and whether the lot passed."],
  ["Roast recipe", "Published by the roaster of record, for a lot you take roasted."],
  ["Release", "Where the lot stands, from waiting for a roaster to released to you."],
] as const;

export default function Patron() {
  const guide = GUIDES.patron;
  return (
    <div>
      <section className="relative isolate overflow-hidden bg-fabric-ink text-parchment">
        <img src="/plate-cupping-table.png" alt="" aria-hidden="true" className="absolute inset-0 -z-10 h-full w-full object-cover" />
        <div className="absolute inset-0 -z-10 bg-[rgb(var(--ink-rgb)/0.72)] md:bg-transparent md:bg-gradient-to-r md:from-[rgb(var(--ink-rgb)/0.96)] md:via-[rgb(var(--ink-rgb)/0.78)] md:to-[rgb(var(--ink-rgb)/0.15)]" />
        <div className="mx-auto max-w-[1296px] px-4 py-20 md:px-8 md:py-32">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--parchment-deep)]">Patron access · by application</p>
          <h1 className="statement mt-4 max-w-3xl text-5xl leading-[1.02] md:text-7xl">Commission the lot you would like <span className="text-[#d9b45a]">to exist.</span></h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[var(--parchment-deep)]">
            A Patron commissions single lots of coffee through the Flavor Foundry: a written fermentation protocol, a farm that makes it, independent cuppers who judge it, and a roaster who finishes it. Everything is recorded, and you can read the record.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#apply" className={`${btn} bg-burlap-card text-ink`}>Apply for Patron access</a>
            <Link to="/foundry" className={`${btn} border border-[var(--parchment-deep)]`}>How the Foundry works</Link>
            {guide && <a href={guide.href} target="_blank" rel="noopener" className={`${btn} border border-[var(--parchment-deep)]`}>Patron guide (PDF)</a>}
          </div>
        </div>
      </section>

      <section className="border-b border-[var(--hairline)] py-16 md:py-24" aria-labelledby="pa-how">
        <div className="mx-auto max-w-[1296px] px-4 md:px-8">
          <p className={kicker}>How it works</p>
          <h2 id="pa-how" className="statement mt-2 text-4xl md:text-5xl">From a brief to a released lot.</h2>
          <ol className="mt-8 grid gap-px border border-[var(--hairline)] bg-[var(--hairline)] md:grid-cols-4">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="bg-fabric-parchment p-5">
                <p className={kicker}>0{i + 1}</p>
                <p className="mt-1 font-display text-2xl text-ink">{t}</p>
                <p className="mt-2 text-sm text-slate">{d}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 max-w-[70ch] text-sm text-slate">
            Minimum lot sizes are the Foundry's own: {MOQ_KG.HOUSE} kg for a House lot, {MOQ_KG.SEMI} kg for a Semi lot and {MOQ_KG["DE NOVO"]} kg for a De Novo lot. AUCTUM does not promise a score or a price.
          </p>
        </div>
      </section>

      <section className="border-b border-[var(--hairline)] py-16 md:py-24" aria-labelledby="pa-dossier">
        <div className="mx-auto max-w-[1296px] px-4 md:px-8">
          <p className={kicker}>The provenance dossier</p>
          <h2 id="pa-dossier" className="statement mt-2 text-4xl md:text-5xl">A record that fills in as the work is done.</h2>
          <dl className="mt-8 grid gap-x-10 md:grid-cols-2">
            {DOSSIER.map(([t, d]) => (
              <div key={t} className="border-t border-[var(--hairline)] py-3">
                <dt className="font-display text-xl text-ink">{t}</dt>
                <dd className="mt-1 text-sm text-slate">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="border-b border-[var(--hairline)] py-16 md:py-24" aria-labelledby="pa-pays">
        <div className="mx-auto max-w-[1296px] px-4 md:px-8">
          <p className={kicker}>Fees</p>
          <h2 id="pa-pays" className="statement mt-2 text-4xl md:text-5xl">No rate, no membership fee. The Patron pays the lot's fees.</h2>
          <div className="mt-6 max-w-3xl"><WhoPays /></div>
          <p className="mt-4 max-w-[70ch] border-l-2 border-oxblood pl-4 text-[15px] text-ink"><b>Funding is coming soon.</b> Today a commission records the lot, its stages and its fees. No money moves through AUCTUM.</p>
        </div>
      </section>

      <section id="apply" className="py-16 md:py-24" aria-labelledby="pa-apply">
        <div className="mx-auto max-w-[880px] px-4 md:px-8">
          <p className={kicker}>Apply</p>
          <h2 id="pa-apply" className="statement mt-2 mb-6 text-4xl md:text-5xl">Tell us what you would like made.</h2>
          <PatronApply accent="var(--c-patron)" />
        </div>
      </section>
    </div>
  );
}
