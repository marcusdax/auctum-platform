/**
 * `/foundry` — the public Flavor Foundry overview (signed-out first stop, linked from the top nav).
 * Every number on this page is read from the same libraries the app and the database tests use
 * (lotFunding, lotRequests, ladder, opportunities, foundry), so the page cannot drift from the product.
 * Informative only: one sign-up CTA, no links into members-only screens.
 * Voice: private commission house. Precise, restrained, provenance first; no exclamation marks, no invented records, scores or testimonials.
 * See docs/voice-and-terminology.md.
 */
import { Link } from "react-router-dom";
import { signupHref } from "@/lib/gate";
import { GUIDES } from "@/lib/guides";
import { Dial } from "@/components/foundry/Dial";
import { LADDER_LEVELS, LEVEL_LABEL, LEVEL_MEANS, PARTNER_SCORE, PROVEN_LOTS } from "@/lib/ladder";
import { CUPPER_FEE_USD, DESIGN_FEE_CREDITABLE_PCT, DESIGN_FEE_USD, ESCROW_FEE_PCT, LOT_STAGES, MOQ_KG, PANEL_MIN, PASS_SCORE, PLATFORM_SHARE_PCT, STAGE_ACTOR, STAGE_LABEL, VALUE_SHARE_FARMER_PCT, VALUE_SHARE_PLATFORM_PCT, VALUE_SHARE_ROASTER_PCT, lotRequestQuote } from "@/lib/lotRequests";
import { FUNDING_RULES, floorPerKgCents } from "@/lib/lotFunding";
import { MAX_DAYS, MAX_OPEN } from "@/lib/opportunities";
import { PROCESS_DIALS, ROAST_DIALS, ROYALTY_SURCHARGE_BPS, defaultValues } from "@/lib/foundry";
import { PLANS } from "@/lib/plans";

const kicker = "font-mono text-[11px] uppercase tracking-[0.18em] text-slate";
const btn = "inline-flex min-h-[44px] items-center justify-center px-5 py-3 font-mono text-[12px] uppercase tracking-[0.14em] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2";
const usd = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
const planPrice = (code: string) => `$${(PLANS.find((p) => p.code === code)!.amount_cents / 100).toFixed(0)}`;

const STAGE_LINE: Record<(typeof LOT_STAGES)[number], string> = {
  requested: "The roaster commissions one farm: the protocol, the kilograms and the price per kilogram.",
  accepted: "The farmer accepts and reserves a fermentation tank on their capacity calendar.",
  scheduled: "The slot is confirmed and the fermentation date is entered on the ledger.",
  fermenting: "The farm follows the Field Manual process. Readings and QC forms are recorded as the work proceeds.",
  qc_cupping: "An independent cupper holding the Tier 2 credential scores the lot. A failing score returns it for rework.",
  shipped: "The farm ships with the cupping result attached to the record.",
  delivered: "The roaster confirms that the lot has arrived.",
  feedback: "The roaster scores the lot and the record closes.",
};

/** A deliberate partial reveal: four of the nine process dials, at their house (default) position, read-only and
 *  with no tuning guidance shown (Dial's readOnly mode hides the hint). Enough to show the board is real without
 *  handing a non-member the full nine-dial set, the roast dials, the sensory-prediction model or the house values. */
const PREVIEW_DIAL_KEYS = ["ripeness", "temp", "oxygen", "rest"];
const PREVIEW_DIALS = PROCESS_DIALS.filter((d) => PREVIEW_DIAL_KEYS.includes(d.key));
const PREVIEW_HOUSE = defaultValues();

const FEATURES = [
  ["Design", "Set nine process dials, from fruit ripeness and yeast strain to oxygen and drying, together with the roast dials that complete them. The outcome is a named, versioned recipe: a written intention, not a specification sheet."],
  ["Ferment", "A farm holding the Fermentation Operator credential carries out that process in a tank it has reserved. Every step closes with a QC form, so verification is a procedure rather than a promise."],
  ["Roast", "The recipe version travels with the lot. Export the roast to your machine, or follow it by hand, and the cupping result returns to the same record."],
];

const PARTIES = [
  ["The buyer", "var(--c-roaster)", "Roaster or shop · commissions or commits kilograms", `The roaster who commissions a lot, or the roaster or shop that commits kilograms to one a farm has opened. Every fee is shown before you commit. The farm's price is never reduced to pay ours. Nothing ships on a failed cupping, and the whole record of the lot is public.`],
  ["The farm", "var(--c-farmer)", "Free, always", "Run the Fermentation Lab, publish tank capacity, accept commissions and answer open calls. You receive at least the True Price Floor, plus any cup-score bonus, and pay no fee on any of it. Each clean lot adds to a record that is earned and cannot be bought."],
  ["The independent cupper", "var(--c-consumer)", "Free to qualify", `Hold the Cupper Tier 2 credential and score Foundry lots with no stake in the outcome. The fee is ${usd(CUPPER_FEE_USD.SEMI * 100)} per lot, or ${usd(CUPPER_FEE_USD["DE NOVO"] * 100)} for a De Novo panel; AUCTUM keeps ${PLATFORM_SHARE_PCT}% and the cupper keeps the rest.`],
  ["The recipe author", "var(--c-shop)", "Keeps 100% of the royalty", `When a recipe carries a royalty, the buyer pays it plus ${ROYALTY_SURCHARGE_BPS / 100}% on top. The author keeps the whole royalty; AUCTUM keeps the ${ROYALTY_SURCHARGE_BPS / 100}%. The royalty appears as its own line in the buyer's quote.`],
  ["The roaster", "var(--c-roaster)", `From Roaster Pro ${planPrice("roaster_pro")}/mo`, `Design the recipe, version the roast, export it to your machine and score the lot when it arrives. Verified relationships and De Novo commissions are part of Roaster Business (${planPrice("roaster_business")}/mo) and above.`],
];

const ROUTES = [
  ["Verified relationship", `Already work with a farm? Both parties confirm, and an AUCTUM admin verifies the history. You may then send that farm a direct lot request, and both profiles carry a public Verified relationship badge. Roaster Business (${planPrice("roaster_business")}/mo) or higher is required on the roaster side; farmers are always free.`],
  ["Opportunity board", `Do not know the farm yet? Post an open call: a tier, a quantity, a price and a deadline of 1 to ${MAX_DAYS} days, with a minimum farmer level. Qualified farmers apply, you select one, and your selection becomes an ordinary lot request. Up to ${MAX_OPEN} open calls at a time. Nothing is boosted or ranked: newest first, applicants in the order they applied.`],
  ["Open request", "Browse farms with open tank capacity and commission a lot from any one of them. However a lot begins, it follows the same eight stages through the same gates."],
];

const MACHINES = [
  ["Artisan", ".alog", "Live", "Import an Artisan log as a versioned recipe, curve included, and export any version back out."],
  ["Kaffelogic", ".kpro", "Live", "A Studio profile for the Nano 7, written to match the structure of Kaffelogic's own profiles. It has not yet been roasted on a Nano 7 or opened in Studio: check the curve and roast a test batch first."],
  ["Aillio RoasTime", "", "Coming soon", "Not yet available. Nothing is promised until it has been checked against a real machine."],
];

export default function FoundryOverview() {
  const house = lotRequestQuote("HOUSE", 300, 8);
  const semi = lotRequestQuote("SEMI", 600, 8);
  const d = (n: number) => usd(Math.round(n * 100));
  const guide = GUIDES.foundry;
  const release = FUNDING_RULES.milestones.map((m) => `${m.pct}%`).join(" / ");
  return (
    <div>
      {/* hero */}
      <section className="relative isolate overflow-hidden bg-fabric-ink text-parchment">
        <img src="/plate-drying-beds.png" alt="" aria-hidden="true" className="absolute inset-0 -z-10 h-full w-full object-cover" />
        <div className="absolute inset-0 -z-10 bg-[rgb(var(--ink-rgb)/0.72)] md:bg-transparent md:bg-gradient-to-r md:from-[rgb(var(--ink-rgb)/0.96)] md:via-[rgb(var(--ink-rgb)/0.78)] md:to-[rgb(var(--ink-rgb)/0.15)]" />
        <div className="mx-auto max-w-[1296px] px-4 py-20 md:px-8 md:py-32">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--parchment-deep)]">Flavor Foundry · private commissions</p>
          <h1 className="statement mt-4 max-w-3xl text-5xl leading-[1.02] md:text-7xl">Commission the lot. <span className="text-[#e0a090]">Set the standard.</span></h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[var(--parchment-deep)]">
            Flavor Foundry is a commissioning house for single lots of coffee. A buyer and a farm agree a fermentation protocol in writing; the farm makes it in a reserved tank; an independent cupper with no stake in the result judges it; and every stage is entered on a public ledger. Farmers pay nothing, ever.
          </p>
          <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-[var(--parchment-deep)]">
            It is built for buyers who intend to set records, in cup score and in price. AUCTUM does not promise a score or a price, and quotes no record it has not seen on the ledger. It provides the process: written, witnessed and public.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to={signupHref("/app/market?tab=foundry")} className={`${btn} bg-burlap-card text-ink`}>Begin a commission</Link>
            <a href={guide.href} target="_blank" rel="noopener" className={`${btn} border border-[var(--parchment-deep)]`}>Read the guide (PDF)</a>
            <Link to="/patron" className={`${btn} border border-[#d9b45a] text-[#d9b45a]`}>Apply for Patron access</Link>
          </div>
          <p className="mt-3 text-xs text-[var(--parchment-deep)]">Membership is free. Roasters choose a plan; farmers and cuppers never pay.</p>
        </div>
      </section>

      {/* what it is */}
      <section className="border-b border-[var(--hairline)] py-16 md:py-24" aria-labelledby="fo-what">
        <div className="mx-auto max-w-[1296px] px-4 md:px-8">
          <p className={kicker}>The commission</p>
          <h2 id="fo-what" className="statement mt-2 text-4xl text-ink md:text-6xl">Authored, not sourced.</h2>
          <p className="mt-3 max-w-[62ch] text-slate">Most green coffee is bought as it happens to be. A Foundry lot is authored: designed with the farm, fermented to a written process, judged by someone with no stake in the result, and recorded throughout. What you hold at the end is not only a coffee. It is a coffee with a provenance you can read.</p>
          <ol className="mt-10 grid gap-px border border-[var(--hairline)] bg-[var(--hairline)] md:grid-cols-3">
            {FEATURES.map(([t, d], i) => (
              <li key={t} className="bg-burlap-card p-6">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-oxblood">{String(i + 1).padStart(2, "0")} · {t}</p>
                <p className="mt-3 text-[15px] text-ink">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* dial preview */}
      <section className="border-b border-[var(--hairline)] py-16 md:py-24" aria-labelledby="fo-dials">
        <div className="mx-auto max-w-[1296px] px-4 md:px-8">
          <p className={kicker}>The design surface</p>
          <h2 id="fo-dials" className="statement mt-2 text-4xl text-ink md:text-6xl">Four of the nine. Shown, not tuned.</h2>
          <p className="mt-3 max-w-[62ch] text-slate">Every Foundry process is written as a position on a board of nine process dials, plus four roast dials that complete it. Below is a reading of four, set at their house position — a sense of the instrument, not the instrument itself. The working guidance behind each dial, the full board, and the sensory prediction it drives open once you sign up.</p>
          <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {PREVIEW_DIALS.map((d) => (
              <Dial key={d.key} def={d} value={PREVIEW_HOUSE[d.key]} readOnly accent="var(--c-farmer)" />
            ))}
          </div>
          <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.14em] text-slate">
            + {PROCESS_DIALS.length - PREVIEW_DIALS.length} more process dials and {ROAST_DIALS.length} roast dials inside
          </p>
        </div>
      </section>

      {/* pipeline */}
      <section className="border-b border-[var(--hairline)] py-16 md:py-24" aria-labelledby="fo-pipe">
        <div className="mx-auto max-w-[1296px] px-4 md:px-8">
          <p className={kicker}>The process</p>
          <h2 id="fo-pipe" className="statement mt-2 text-4xl text-ink md:text-6xl">Eight stages, each one witnessed.</h2>
          <ol className="mt-10 grid gap-px border border-[var(--hairline)] bg-[var(--hairline)] sm:grid-cols-2 lg:grid-cols-4">
            {LOT_STAGES.map((s, i) => (
              <li key={s} className="bg-burlap-card p-5">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em]" style={{ color: STAGE_ACTOR[s] === "farmer" ? "var(--c-farmer)" : "var(--c-roaster)" }}>
                  {String(i + 1).padStart(2, "0")} · {STAGE_LABEL[s]} · {STAGE_ACTOR[s]}
                </p>
                <p className="mt-2 text-sm text-ink">{STAGE_LINE[s]}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 max-w-[70ch] text-[15px] text-ink">
            <b>The cupping gate.</b> A lot passes at {PASS_SCORE} points or more from an independent cupper holding the Cupper Tier 2 credential. A De Novo lot, a process devised for one harvest, is judged by a panel of at least {PANEL_MIN} credentialed cuppers. A failing lot returns to fermentation for rework and is cupped again as a new round. Nothing ships on a fail.
          </p>
          <p className="mt-3 max-w-[70ch] text-sm text-slate">Minimum lot sizes: House {MOQ_KG.HOUSE} kg, Semi {MOQ_KG.SEMI} kg, De Novo {MOQ_KG["DE NOVO"]} kg.</p>
        </div>
      </section>

      {/* who it's for */}
      <section className="border-b border-[var(--hairline)] py-16 md:py-24" aria-labelledby="fo-who">
        <div className="mx-auto max-w-[1296px] px-4 md:px-8">
          <p className={kicker}>The parties</p>
          <h2 id="fo-who" className="statement mt-2 text-4xl text-ink md:text-6xl">Five parties, one record.</h2>
          <p className="mt-3 max-w-[62ch] text-slate">Each party is paid, credited or protected by the same written terms. None of it depends on trust in AUCTUM: the record is public, and the fees below are the fees.</p>
          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {PARTIES.map(([t, c, p, d]) => (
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
          <p className={kicker}>Finding your farm</p>
          <h2 id="fo-find" className="statement mt-2 text-4xl text-ink md:text-6xl">Three ways to begin.</h2>
          <ul className="mt-10 grid gap-px border border-[var(--hairline)] bg-[var(--hairline)] md:grid-cols-3">
            {ROUTES.map(([t, d]) => (
              <li key={t} className="bg-burlap-card p-6">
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
          <h2 id="fo-ladder" className="statement mt-2 text-4xl text-ink md:text-6xl">Earned in lots, never bought.</h2>
          <ol className="mt-10 grid gap-px border border-[var(--hairline)] bg-[var(--hairline)] sm:grid-cols-2 lg:grid-cols-4">
            {LADDER_LEVELS.map((l, i) => (
              <li key={l} className="bg-burlap-card p-5">
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--c-farmer)]">Step {i + 1}</p>
                <p className="statement mt-1 text-2xl text-ink">{LEVEL_LABEL[l]}</p>
                <p className="mt-2 text-sm text-ink">{LEVEL_MEANS[l]}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 max-w-[70ch] text-[15px] text-ink">
            A clean lot is one that reached delivery with no failed cupping round, no dispute and no refund. A level is a badge and a gate on two actions only: Qualified may accept a roaster's request, and Proven may accept a De Novo request. It never changes a price, a fee or the order in which anyone is shown, and it is not for sale. ({PROVEN_LOTS} clean lots for Proven; a clean lot cupped at {PARTNER_SCORE} or above for Partner.)
          </p>
        </div>
      </section>

      {/* machines */}
      <section className="border-b border-[var(--hairline)] py-16 md:py-24" aria-labelledby="fo-machine">
        <div className="mx-auto max-w-[1296px] px-4 md:px-8">
          <p className={kicker}>Roast it on your machine</p>
          <h2 id="fo-machine" className="statement mt-2 text-4xl text-ink md:text-6xl">Your recipe, in your roaster's own format.</h2>
          <ul className="mt-10 grid gap-px border border-[var(--hairline)] bg-[var(--hairline)] md:grid-cols-3">
            {MACHINES.map(([n, ext, st, d]) => (
              <li key={n} className="bg-burlap-card p-6">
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
          <p className={kicker}>The terms</p>
          <h2 id="fo-price" className="statement mt-2 text-4xl text-ink md:text-6xl">Every fee, written down.</h2>
          <dl className="mt-10 grid gap-px border border-[var(--hairline)] bg-[var(--hairline)] md:grid-cols-2">
            {[
              ["Farmers", "$0. No fee on a lot, a request, an application or a payout."],
              ["Farmer OSP", `The price per kilogram the roaster offers the farm, agreed before the request is sent and paid to the farm in full. It is never a fee and never reduced to pay ours. No lot may be priced below the True Price Floor of $3.00/lb (${usd(floorPerKgCents())}/kg).`],
              ["Design & Protocol Fee", `$${DESIGN_FEE_USD} per lot, paid by the roaster. ${DESIGN_FEE_CREDITABLE_PCT}% of it ($${(DESIGN_FEE_USD * DESIGN_FEE_CREDITABLE_PCT) / 100}) is credited against the Design & Protocol Fee of a later lot, never the lot it was paid on.`],
              ["Ledger & Escrow Fee", `${ESCROW_FEE_PCT}% of the Farmer OSP, paid by the roaster on top. It covers holding the lot's funds and releasing them through the milestones. It is never taken from the farm's price.`],
              ["Cupper fee", `${usd(CUPPER_FEE_USD.SEMI * 100)} for a single cupper, ${usd(CUPPER_FEE_USD["DE NOVO"] * 100)} for a De Novo panel. Paid by the roaster; AUCTUM keeps ${PLATFORM_SHARE_PCT}% and the cupper receives the rest.`],
              ["Cup-score bonus", `A bonus on the lot price, paid to the farm: ${FUNDING_RULES.bonusLadder.map((b) => `${b.minScore}+ earns ${b.pct}%`).join(", ")}.`],
              ["Milestone release", `When funding is live, the lot price is held and released to the farm in four steps: ${release}, on acceptance, fermentation, delivery and feedback. The cup-score bonus is paid at feedback.`],
              ["Recipe royalties", `When a recipe carries a royalty, the buyer pays it plus ${ROYALTY_SURCHARGE_BPS / 100}% on top. The author keeps 100% of the royalty; AUCTUM keeps the ${ROYALTY_SURCHARGE_BPS / 100}%.`],
              ["Value Share", `After the coffee sells, the record shows an estimate of the lot's gross profit: AUCTUM ${VALUE_SHARE_PLATFORM_PCT}%, and the rest ${VALUE_SHARE_FARMER_PCT}/${VALUE_SHARE_ROASTER_PCT} between the farm and the roaster. It is shown for transparency only and is not charged.`],
              ["Plans", `Lot requests and the opportunity board are open to roasters on any plan. Verified relationships and De Novo lots require Roaster Business (${planPrice("roaster_business")}/mo) or higher.`],
            ].map(([t, d]) => (
              <div key={t} className="bg-burlap-card p-5">
                <dt className="font-mono text-[11px] uppercase tracking-[0.14em] text-oxblood">{t}</dt>
                <dd className="mt-2 text-[15px] text-ink">{d}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-8 border border-[var(--hairline)] p-5 md:p-6">
            <p className={kicker}>Worked example · illustrative</p>
            <p className="mt-2 text-[15px] text-ink">
              A 300 kg House lot at an $8.00/kg Farmer OSP: the farm receives {d(house.ospTotal)} in full. The roaster adds the {d(house.designFee)} Design &amp; Protocol Fee, the {d(house.cupperFee)} cupper fee and the {d(house.escrowFee)} Ledger &amp; Escrow Fee:
              {" "}<b>{d(house.totalUpfrontQuote)}</b> in all. A 600 kg Semi lot at the same price comes to <b>{d(semi.totalUpfrontQuote)}</b>, of which the farm receives {d(semi.ospTotal)}. Both clear the floor of {usd(floorPerKgCents())}/kg. The price per kilogram is always agreed between the roaster and the farm; the figures here are an arithmetic illustration, not a quotation or a benchmark.
            </p>
          </div>
          <p className="mt-6 max-w-[70ch] border-l-2 border-oxblood pl-4 text-[15px] text-ink">
            <b>Funding is coming soon.</b> Funding a lot through AUCTUM, holding the price and releasing it to the farm in four milestones, is built and under test, but it is switched off. Today a lot request records the lot, its stages and its fees; no money moves through AUCTUM until funding goes live, and this page will say when it does.
          </p>
        </div>
      </section>

      {/* patron */}
      <section className="border-b border-[var(--hairline)] py-16 md:py-20" aria-labelledby="fo-patron">
        <div className="mx-auto max-w-[1296px] px-4 md:px-8">
          <p className={kicker}>Patron access · by application</p>
          <h2 id="fo-patron" className="statement mt-2 text-4xl md:text-5xl">For the buyer who commissions the lot.</h2>
          <p className="mt-3 max-w-[64ch] text-[15px] text-slate">
            A Patron commissions a lot from a roaster they choose, or posts the brief to the board, and follows it from the farm to the cup in a provenance dossier. Access is by application and is read by an AUCTUM administrator. A Patron pays no rate and no membership fee.
          </p>
          <div className="mt-6"><Link to="/patron" className={`${btn} border border-ink text-ink`}>Apply for Patron access</Link></div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-fabric-ink py-16 text-parchment md:py-24" aria-labelledby="fo-cta">
        <div className="mx-auto max-w-[1296px] px-4 md:px-8">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[var(--parchment-deep)]">By commission</p>
          <h2 id="fo-cta" className="statement mt-2 text-4xl md:text-6xl">Begin with a written protocol.</h2>
          <p className="mt-3 max-w-[60ch] text-[var(--parchment-deep)]">Farmers and cuppers join free. Roasters choose a plan. Read the guide first if you would like the whole process set out.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to={signupHref("/app/market?tab=foundry")} className={`${btn} bg-burlap-card text-ink`}>Begin a commission</Link>
            <Link to="/pricing" className={`${btn} border border-[var(--parchment-deep)]`}>See all pricing</Link>
            <a href={guide.href} target="_blank" rel="noopener" className={`${btn} border border-[var(--parchment-deep)]`}>Flavor Foundry guide (PDF)</a>
          </div>
          <p className="mt-6 text-sm text-[var(--parchment-deep)]">Already a member? <Link className="underline" to={signupHref("/app/market?tab=foundry", "signin")}>Sign in</Link> and open Market → Flavor Foundry.</p>
        </div>
      </section>
    </div>
  );
}
