/**
 * `/foundry` — the public Flavor Foundry overview (signed-out first stop, linked from the top nav).
 * Every number on this page is read from the same libraries the app and the database tests use
 * (lotFunding, lotRequests, ladder, opportunities, foundry), so the page cannot drift from the product.
 * Informative only: one sign-up CTA, no links into members-only screens.
 */
import { Link } from "react-router-dom";
import { signupHref } from "@/lib/gate";
import { GUIDES } from "@/lib/guides";
import { LADDER_LEVELS, LEVEL_LABEL, LEVEL_MEANS, PARTNER_SCORE, PROVEN_LOTS } from "@/lib/ladder";
import { CUPPER_FEE_USD, LOT_STAGES, MOQ_KG, PANEL_MIN, PASS_SCORE, PLATFORM_SHARE_PCT, STAGE_ACTOR, STAGE_LABEL } from "@/lib/lotRequests";
import { FUNDING_RULES, floorPerKgCents, quoteFunding } from "@/lib/lotFunding";
import { MAX_DAYS, MAX_OPEN } from "@/lib/opportunities";
import { ROYALTY_SURCHARGE_BPS } from "@/lib/foundry";
import { PLANS } from "@/lib/plans";

const kicker = "font-mono text-[11px] uppercase tracking-[0.18em] text-slate";
const btn = "inline-flex min-h-[44px] items-center justify-center px-5 py-3 font-mono text-[12px] uppercase tracking-[0.14em] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2";
const usd = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const planPrice = (code: string) => `$${(PLANS.find((p) => p.code === code)!.amount_cents / 100).toFixed(0)}`;

const STAGE_LINE: Record<(typeof LOT_STAGES)[number], string> = {
  requested: "The roaster asks one farm for a lot: protocol, kilograms, price per kg.",
  accepted: "The farmer says yes and books a tank slot on their capacity calendar.",
  scheduled: "The slot is confirmed and the fermentation date is on the ledger.",
  fermenting: "The farm runs the Field Manual process; readings and QC forms post as it goes.",
  qc_cupping: "An independent, credentialed cupper scores the lot. A fail sends it back for rework.",
  shipped: "The farm ships with the cupping result attached.",
  delivered: "The roaster confirms the lot arrived.",
  feedback: "The roaster scores the lot and the record closes.",
};

const FEATURES = [
  ["Design", "Set the nine process dials, from fruit ripeness and yeast strain to oxygen and drying, and the roast dials that go with them. The result is a named recipe version, not a spec sheet."],
  ["Ferment", "A farm with the Fermentation Operator credential runs that process in a tank slot it has booked. Each step closes with a QC form, so verification is a procedure, not a promise."],
  ["Roast", "The recipe version travels with the lot. Export the roast to your machine, or follow it by hand, and the cup result goes back on the same record."],
];

const ROUTES = [
  ["Verified relationships", `Already work with a farm? Both sides confirm and an AUCTUM admin verifies the history. You can then send that farm a direct lot request, and both profiles carry a public "Verified relationship" badge. The roaster side needs Roaster Business (${planPrice("roaster_business")}/mo) or higher; farmers are always free.`],
  ["Opportunity board", `Don't know the farm yet? Post an open call: a tier, kilograms, a price and a deadline of 1 to ${MAX_DAYS} days, with a minimum farmer level. Qualified farmers apply, you pick one, and your pick becomes an ordinary lot request. Up to ${MAX_OPEN} open at once. No paid boosts, no ranking: newest first, applicants in the order they applied.`],
  ["Open request", "Browse farms with open tank capacity and request a lot from any one of them. Every lot, however it started, runs the same eight stages with the same gates."],
];

const MACHINES = [
  ["Artisan", ".alog", "Live", "Import an Artisan log as a versioned recipe, curve and all, and export any version back out."],
  ["Kaffelogic", ".kpro", "Live", "Studio profile for the Nano 7, written to match the structure of Kaffelogic's own profiles. Not yet roasted on a Nano 7 or opened in Studio: check the curve and roast a test batch first."],
  ["Aillio RoasTime", "", "Coming soon", "Not available yet. Nothing is promised until it has been checked against a real machine."],
];

export default function FoundryOverview() {
  const example = quoteFunding({ pricePerKgCents: 1400, kg: 600, cupperFeeCents: CUPPER_FEE_USD.SEMI * 100, designCreditAvailableCents: FUNDING_RULES.designFeeCents });
  const guide = GUIDES.foundry;
  return (
    <div>
      {/* hero */}
      <section className="relative isolate overflow-hidden bg-ink text-parchment">
        <img src="/plate-drying-beds.png" alt="" aria-hidden="true" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-40" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[var(--ink)] via-[var(--ink)]/80 to-transparent" />
        <div className="mx-auto max-w-[1296px] px-4 py-20 md:px-8 md:py-32">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--parchment-deep)]">Flavor Foundry · fermentation to roast</p>
          <h1 className="statement mt-4 max-w-3xl text-5xl leading-[1.02] md:text-7xl">Author the lot, <span className="text-[#e0a090]">not just the order.</span></h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[var(--parchment-deep)]">
            Flavor Foundry is where a roaster and a farm agree on a fermentation protocol, the farm ferments it in a booked tank, an independent cupper clears it,
            and every stage is written to the public ledger. Farmers pay nothing, ever.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to={signupHref("/app/market?tab=foundry")} className={`${btn} bg-parchment text-ink`}>Sign up free</Link>
            <a href={guide.href} target="_blank" rel="noopener" className={`${btn} border border-[var(--parchment-deep)]`}>Read the guide (PDF)</a>
          </div>
        </div>
      </section>

      {/* what it is */}
      <section className="border-b border-[var(--hairline)] py-16 md:py-24" aria-labelledby="fo-what">
        <div className="mx-auto max-w-[1296px] px-4 md:px-8">
          <p className={kicker}>What it is</p>
          <h2 id="fo-what" className="statement mt-2 text-4xl text-ink md:text-6xl">One lot, from protocol to cup.</h2>
          <p className="mt-3 max-w-[62ch] text-slate">Most green coffee is bought as it happens to be. A Foundry lot is made on purpose: designed with the farm, fermented to a written process, cupped by someone with no stake, and recorded the whole way.</p>
          <ol className="mt-10 grid gap-px border border-[var(--hairline)] bg-[var(--hairline)] md:grid-cols-3">
            {FEATURES.map(([t, d], i) => (
              <li key={t} className="bg-[var(--parchment)] p-6">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-oxblood">{String(i + 1).padStart(2, "0")} · {t}</p>
                <p className="mt-3 text-[15px] text-ink">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* pipeline */}
      <section className="border-b border-[var(--hairline)] py-16 md:py-24" aria-labelledby="fo-pipe">
        <div className="mx-auto max-w-[1296px] px-4 md:px-8">
          <p className={kicker}>The pipeline</p>
          <h2 id="fo-pipe" className="statement mt-2 text-4xl text-ink md:text-6xl">Eight stages, every one on the ledger.</h2>
          <ol className="mt-10 grid gap-px border border-[var(--hairline)] bg-[var(--hairline)] sm:grid-cols-2 lg:grid-cols-4">
            {LOT_STAGES.map((s, i) => (
              <li key={s} className="bg-[var(--parchment)] p-5">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em]" style={{ color: STAGE_ACTOR[s] === "farmer" ? "var(--c-farmer)" : "var(--c-roaster)" }}>
                  {String(i + 1).padStart(2, "0")} · {STAGE_LABEL[s]} · {STAGE_ACTOR[s]}
                </p>
                <p className="mt-2 text-sm text-ink">{STAGE_LINE[s]}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 max-w-[70ch] text-[15px] text-ink">
            <b>The cupping gate.</b> A lot passes at {PASS_SCORE} points or more from an independent cupper holding the Cupper Tier 2 credential. A De Novo lot, a process invented for that harvest, needs {PANEL_MIN} cuppers from a credentialed panel. A fail goes back to fermenting as rework and is cupped again as a new round; nothing ships on a fail.
          </p>
          <p className="mt-3 max-w-[70ch] text-sm text-slate">Minimum lot sizes: House {MOQ_KG.HOUSE} kg, Semi {MOQ_KG.SEMI} kg, De Novo {MOQ_KG["DE NOVO"]} kg.</p>
        </div>
      </section>

      {/* who it's for */}
      <section className="border-b border-[var(--hairline)] py-16 md:py-24" aria-labelledby="fo-who">
        <div className="mx-auto max-w-[1296px] px-4 md:px-8">
          <p className={kicker}>Who it's for</p>
          <h2 id="fo-who" className="statement mt-2 text-4xl text-ink md:text-6xl">Three people, one record.</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              ["Farmers & processors", "var(--c-farmer)", "Free forever", "Run the Fermentation Lab, publish tank capacity, accept lot requests and answer open calls. You are paid at least the True Price Floor and pay no fee on any of it. Finish the free Track G course to become Qualified."],
              ["Roasters & distillers", "var(--c-roaster)", `From Roaster Pro ${planPrice("roaster_pro")}/mo`, `Design a recipe, request a lot, post an open call, version the roast and export it to your machine. Verified relationships and De Novo lots come with Roaster Business (${planPrice("roaster_business")}/mo) and up.`],
              ["Cuppers", "var(--c-consumer)", "Free to qualify", `Earn the Cupper credential free in Learn, then clear Foundry lots as the independent score. You earn the cupper fee: ${usd(CUPPER_FEE_USD.SEMI * 100)} per lot, ${usd(CUPPER_FEE_USD["DE NOVO"] * 100)} for a De Novo panel, less AUCTUM's ${PLATFORM_SHARE_PCT}%.`],
            ].map(([t, c, p, d]) => (
              <div key={t} className="border-t-2 p-5 pt-4" style={{ borderColor: c }}>
                <p className="statement text-2xl" style={{ color: c }}>{t}</p>
                <p className="mt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-slate">{p}</p>
                <p className="mt-3 text-[15px] text-ink">{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* finding each other */}
      <section className="border-b border-[var(--hairline)] py-16 md:py-24" aria-labelledby="fo-find">
        <div className="mx-auto max-w-[1296px] px-4 md:px-8">
          <p className={kicker}>Finding each other</p>
          <h2 id="fo-find" className="statement mt-2 text-4xl text-ink md:text-6xl">Three ways to start a lot.</h2>
          <ul className="mt-10 grid gap-px border border-[var(--hairline)] bg-[var(--hairline)] md:grid-cols-3">
            {ROUTES.map(([t, d]) => (
              <li key={t} className="bg-[var(--parchment)] p-6">
                <p className="statement text-2xl text-ink">{t}</p>
                <p className="mt-3 text-[15px] text-ink">{d}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ladder */}
      <section className="border-b border-[var(--hairline)] py-16 md:py-24" aria-labelledby="fo-ladder">
        <div className="mx-auto max-w-[1296px] px-4 md:px-8">
          <p className={kicker}>The credential ladder</p>
          <h2 id="fo-ladder" className="statement mt-2 text-4xl text-ink md:text-6xl">Earned in lots, not bought.</h2>
          <ol className="mt-10 grid gap-px border border-[var(--hairline)] bg-[var(--hairline)] sm:grid-cols-2 lg:grid-cols-4">
            {LADDER_LEVELS.map((l, i) => (
              <li key={l} className="bg-[var(--parchment)] p-5">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--c-farmer)]">Step {i + 1}</p>
                <p className="statement mt-1 text-2xl text-ink">{LEVEL_LABEL[l]}</p>
                <p className="mt-2 text-sm text-ink">{LEVEL_MEANS[l]}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 max-w-[70ch] text-[15px] text-ink">
            A clean lot reached delivery with no failed cupping round, no dispute and no refund. A level is a badge and a gate on two actions only: Qualified can accept a roaster's request, Proven can accept a De Novo request. It never changes a price, a fee or the order anyone is shown in, and it is not for sale. ({PROVEN_LOTS} clean lots for Proven; a clean lot cupped {PARTNER_SCORE}+ for Partner.)
          </p>
        </div>
      </section>

      {/* machines */}
      <section className="border-b border-[var(--hairline)] py-16 md:py-24" aria-labelledby="fo-machine">
        <div className="mx-auto max-w-[1296px] px-4 md:px-8">
          <p className={kicker}>Roast it on your machine</p>
          <h2 id="fo-machine" className="statement mt-2 text-4xl text-ink md:text-6xl">Your recipe, in your roaster's format.</h2>
          <ul className="mt-10 grid gap-px border border-[var(--hairline)] bg-[var(--hairline)] md:grid-cols-3">
            {MACHINES.map(([n, ext, st, d]) => (
              <li key={n} className="bg-[var(--parchment)] p-6">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-slate">{st}{ext ? ` · ${ext}` : ""}</p>
                <p className="statement mt-1 text-2xl text-ink">{n}</p>
                <p className="mt-2 text-sm text-ink">{d}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* pricing */}
      <section className="border-b border-[var(--hairline)] py-16 md:py-24" aria-labelledby="fo-price">
        <div className="mx-auto max-w-[1296px] px-4 md:px-8">
          <p className={kicker}>What it costs</p>
          <h2 id="fo-price" className="statement mt-2 text-4xl text-ink md:text-6xl">Every fee, written down.</h2>
          <dl className="mt-10 grid gap-px border border-[var(--hairline)] bg-[var(--hairline)] md:grid-cols-2">
            {[
              ["Farmers", "$0. No fee on a lot, a request, an application or a payout."],
              ["Lot fee", `${FUNDING_RULES.feeBps / 100}% of the lot price, paid by the roaster on top. It is never taken out of the farm's price.`],
              ["Design fee", `${usd(FUNDING_RULES.designFeeCents)} for a designed Foundry recipe. It is credited against your lot if one follows within ${FUNDING_RULES.designFeeWindowDays} days, and kept if not.`],
              ["Price floor", `A lot can't be priced under the True Price Floor of $3.00/lb (${usd(floorPerKgCents())}/kg).`],
              ["Cupper fee", `${usd(CUPPER_FEE_USD.SEMI * 100)} for a single cupper, ${usd(CUPPER_FEE_USD["DE NOVO"] * 100)} for a De Novo panel. Paid by the roaster; AUCTUM keeps ${PLATFORM_SHARE_PCT}%, the cupper gets the rest.`],
              ["Cup-score bonus", `A bonus on the lot price, paid to the farm: ${FUNDING_RULES.bonusLadder.map((b) => `${b.minScore}+ earns ${b.pct}%`).join(", ")}.`],
              ["Recipe royalties", `If a recipe's author sets a royalty, the buyer pays it plus ${ROYALTY_SURCHARGE_BPS / 100}% on top. The author keeps 100% of the royalty; AUCTUM keeps the ${ROYALTY_SURCHARGE_BPS / 100}%.`],
              ["Plans", `Lot requests and the opportunity board are open to roasters on any plan. Verified relationships and De Novo lots need Roaster Business (${planPrice("roaster_business")}/mo) or higher.`],
            ].map(([t, d]) => (
              <div key={t} className="bg-[var(--parchment)] p-5">
                <dt className="font-mono text-[11px] uppercase tracking-[0.14em] text-oxblood">{t}</dt>
                <dd className="mt-2 text-[15px] text-ink">{d}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-8 border border-[var(--hairline)] p-5 md:p-6">
            <p className={kicker}>Worked example · illustrative</p>
            <p className="mt-2 text-[15px] text-ink">
              A 600 kg Semi lot at $14.00/kg is {usd(example.lotPriceCents)}. The roaster adds the {usd(example.feeCents)} lot fee and the {usd(example.cupperFeeCents)} cupper fee, and takes the {usd(example.designCreditCents)} design credit off:
              {" "}<b>{usd(example.totalChargeCents)}</b> in all. The farm receives the full {usd(example.lotPriceCents)}, plus any score bonus. The floor for 600 kg is {usd(example.floorCents)}, so the price clears it. The price per kg is always agreed between the roaster and the farm.
            </p>
          </div>
          <p className="mt-6 max-w-[70ch] border-l-2 border-oxblood pl-4 text-[15px] text-ink">
            <b>Payments are coming soon.</b> Funding a lot through AUCTUM, holding the price and releasing it to the farm in four milestones, is built and being tested but is switched off. Today a lot request records the lot and shows these fees; no money moves through AUCTUM until funding goes live, and this page will say so.
          </p>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-ink py-16 text-parchment md:py-24" aria-labelledby="fo-cta">
        <div className="mx-auto max-w-[1296px] px-4 md:px-8">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--parchment-deep)]">Ready?</p>
          <h2 id="fo-cta" className="statement mt-2 text-4xl md:text-6xl">Start your first lot.</h2>
          <p className="mt-3 max-w-[60ch] text-[var(--parchment-deep)]">Farmers and cuppers join free. Roasters pick a plan. Either way you can read the guide first.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to={signupHref("/app/market?tab=foundry")} className={`${btn} bg-parchment text-ink`}>Sign up free</Link>
            <Link to="/pricing" className={`${btn} border border-[var(--parchment-deep)]`}>See all pricing</Link>
            <a href={guide.href} target="_blank" rel="noopener" className={`${btn} border border-[var(--parchment-deep)]`}>Flavor Foundry guide (PDF)</a>
          </div>
          <p className="mt-6 text-sm text-[var(--parchment-deep)]">Already a member? <Link className="underline" to={signupHref("/app/market?tab=foundry", "signin")}>Sign in</Link> and open Market → Flavor Foundry.</p>
        </div>
      </section>
    </div>
  );
}
