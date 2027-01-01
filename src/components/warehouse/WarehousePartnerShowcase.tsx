import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  calculateWarehouseReferralReward,
  evaluateWarehouseOptIn,
  quoteSplitPool,
  quoteWarehouseGroupBuySplit,
  type WarehouseIncentiveTrack,
} from "../../../packages/domain/src/index.ts";

const REFERRED_PLANS = [
  { code: "roaster_pro", label: "Roaster Pro ($79/mo)", baseUsd: "79.0000" },
  { code: "roaster_business", label: "Roaster Business ($199/mo)", baseUsd: "199.0000" },
  { code: "shop_business", label: "Shop Business ($179/loc/mo)", baseUsd: "179.0000" },
  { code: "steward_import_house", label: "Steward Import House ($1,499/mo)", baseUsd: "1499.0000" },
] as const;

const BOX_PRESETS = [
  { id: "25lb", label: "6 × 25 lb boxes (11,340 g each · 760 g tail)", packGrams: 11_340, packs: 6 },
  { id: "22lb", label: "6 × 22 lb boxes (9,979 g each · 8,926 g tail)", packGrams: 9_979, packs: 6 },
  { id: "50lb", label: "3 × 50 lb boxes (22,680 g each · 760 g tail)", packGrams: 22_680, packs: 3 },
] as const;

const FEE_PRESETS = ["10.0000", "15.0000", "20.0000", "25.0000"] as const;

const VALUE_ROWS: { role: string; valueAdd: string; tools: string }[] = [
  {
    role: "Warehouse Operator",
    valueAdd: "Free Basic Warehouse Desk (release gate, 48-hour clock, storage record, tail lots), pre-funded split-pack fees after labor and cartons, and opt-in referral credits on WR# and DO# statements.",
    tools: "Release Gate · 48-Hour Clock · Storage Record · Split Queue",
  },
  {
    role: "Importer (Door 06)",
    valueAdd: "Propose fractional spot pools on stored bags while keeping upstream farm and exporter identities withheld from buyers, and share consolidation pallets only with explicit owner consent.",
    tools: "Signed Summaries · EUDR Art. 9 Packets · Shared Pallet Waves",
  },
  {
    role: "Roasters & Shops (Doors 02–03)",
    valueAdd: "Reserve 22 lb, 25 lb, or 50 lb boxes from lots not carried by national box resellers, inheriting verified green QC, .alog roast versioning, margin dashboards, and print QR cards.",
    tools: "Anonymized Split Board · Lot Verify · Margin Dashboard · QR Labels",
  },
  {
    role: "Consumers & Circles (Door 04)",
    valueAdd: "Join roaster-led local group roasts backed by warehouse micro-lots with verifiable farm-to-cup scan proofs and transparent fee breakdowns.",
    tools: "Scan-to-Story · Local Circles · Blind Cupping Tables",
  },
];

function fmtUsd2(decimalStr: string): string {
  const n = Number(decimalStr);
  if (!Number.isFinite(n)) return "$0.00";
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function normalizeRateInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, "");
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < 0 || n > 500) return "0.0000";
  return n.toFixed(4);
}

/**
 * Interactive economics model and California 2027 4-rail split-lot / referral showcase
 * for the opt-in AUCTUM Premier Storage Partner program.
 */
export default function WarehousePartnerShowcase() {
  const [boxPresetId, setBoxPresetId] = useState<(typeof BOX_PRESETS)[number]["id"]>("25lb");
  const [handlingFeeUsd, setHandlingFeeUsd] = useState<string>("15.0000");
  const [siteTariffInput, setSiteTariffInput] = useState<string>("3.00");
  const [planIndex, setPlanIndex] = useState<number>(1);
  const [track, setTrack] = useState<WarehouseIncentiveTrack>("track1_credits");

  const selectedPlan = REFERRED_PLANS[planIndex] ?? REFERRED_PLANS[1];
  const selectedBox = BOX_PRESETS.find((b) => b.id === boxPresetId) ?? BOX_PRESETS[0];

  const { optIn, reward, splitQuote, deskQuote } = useMemo(() => {
    const weights = Array.from({ length: selectedBox.packs }, () => selectedBox.packGrams);
    const tariffDecimal = normalizeRateInput(siteTariffInput);

    const opt = evaluateWarehouseOptIn({
      facilityName: "California Specialty Coffee Warehouse",
      facilityState: "CA",
      incentiveTrack: track,
      acceptedOptInTerms: true,
      cdphPfrOrFdaRef: "FDA-DEMO-2027",
      caAffiliateNexusCleared: false,
      auctumCdtfaRegistered: false,
    });

    const sq = quoteWarehouseGroupBuySplit({
      parentLotId: "LOT-CA-2027-POOL",
      parentNetGrams: 69000,
      splitWeightsGrams: weights,
      minShareGrams: selectedBox.packGrams,
      greenPricePerLbUsd: "5.2500",
      monthlyStoragePerBagUsd: tariffDecimal,
      splitHandlingFeePerShareUsd: handlingFeeUsd,
      fulfillmentRail: "b2b_roaster_shop",
      buyersHaveCdtfa230ResaleCert: true,
      buyerSaasMonthlyFeeUsd: selectedPlan.baseUsd,
      caCombinedTaxRatePct: "10.7500",
    });

    const dq = quoteSplitPool({
      parentNetGrams: 69_000,
      packGrams: selectedBox.packGrams,
      packsReserved: selectedBox.packs,
      lossGrams: 200,
      feePerPackUsd: handlingFeeUsd,
      setupMinutes: 12,
      minutesPerPack: 6,
      laborPerHourUsd: "32.0000",
      packagingPerPackUsd: "3.5000",
    });

    const rew = calculateWarehouseReferralReward({
      incentiveTrack: track,
      referredPlanCode: selectedPlan.code,
      baseMonthlyPlanUsd: selectedPlan.baseUsd,
      caSalesTaxCollectedUsd: sq.rails.saasCaTaxUsd,
      paidInvoicesCount: 2,
      activeRetainedTenants: track === "track2_cash_bounty" ? 14 : 4,
      priorYearCreditedCount: 2,
    });

    return { optIn: opt, reward: rew, splitQuote: sq, deskQuote: dq };
  }, [selectedBox, handlingFeeUsd, siteTariffInput, selectedPlan, track]);

  return (
    <section
      id="warehouse-partners"
      aria-labelledby="wh-premier-heading"
      className="border-b border-[var(--hairline)] bg-fabric-parchment py-14 md:py-20"
    >
      <div className="mx-auto max-w-[1296px] px-4 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[var(--hairline)] pb-8">
          <div className="max-w-3xl">
            <p className="kicker">OPT-IN LOGISTICS NETWORK · WAREHOUSE DESK</p>
            <h2 id="wh-premier-heading" className="statement mt-2 text-3xl text-ink md:text-5xl">
              Faster daily releases first, then pre-funded split packs.
            </h2>
            <p className="deck mt-3 max-w-[68ch] text-base">
              Opt-in specialty warehouses get the Basic AUCTUM Warehouse Desk at $0 software cost (48-hour release
              gate, rack storage records, and tail-lot tracking) running read-only beside their existing WMS. Add
              importer-proposed bag splits and referral credits without bundling storage or coffee onto California SB
              122 SaaS invoices.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/warehouse"
              className="inline-flex min-h-[44px] items-center bg-[var(--ink)] px-5 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-parchment hover:bg-[var(--oxblood)] whitespace-nowrap shrink-0"
            >
              Open Warehouse Desk →
            </Link>
            <Link
              to="/account?intent=warehouse-opt-in"
              className="inline-flex min-h-[44px] items-center border border-[var(--hairline)] bg-burlap-card px-5 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink hover:border-ink whitespace-nowrap shrink-0"
            >
              Request Opt-In →
            </Link>
          </div>
        </div>

        {/* Interactive Split-Lot & Referral Economics Calculator */}
        <div className="mt-10 grid gap-6 lg:grid-cols-[1.05fr_1.25fr]">
          <div className="bg-burlap-card border border-[var(--hairline)] p-6">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-oxblood">
              REAL BOX ECONOMICS · 69 KG SPECIALTY MICRO-LOT BAG
            </p>
            <h3 className="mt-1.5 font-display text-2xl text-ink">
              Model net split margin &amp; vendor referral credits
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate">
              Calculated with AUCTUM&apos;s deterministic decimal-string engines ({deskQuote.formulaVersion} +{" "}
              {splitQuote.formulaVersion}). Time five real splits at your facility and replace the illustrative labor
              and storage tariff inputs before quoting rates.
            </p>

            <div className="mt-5 space-y-4">
              <div>
                <label htmlFor="wh-splits" className="block font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                  Real Box Size (69,000 g Bag · 200 g Measured Sweep Loss)
                </label>
                <select
                  id="wh-splits"
                  value={boxPresetId}
                  onChange={(e) => setBoxPresetId(e.target.value as (typeof BOX_PRESETS)[number]["id"])}
                  className="mt-1.5 w-full border border-[var(--hairline)] bg-fabric-parchment px-3 py-2 font-mono text-xs text-ink"
                >
                  {BOX_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="wh-tariff" className="block font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                    Your Site Storage Tariff ($/bag/mo · Illustrative)
                  </label>
                  <input
                    id="wh-tariff"
                    type="text"
                    inputMode="decimal"
                    value={siteTariffInput}
                    onChange={(e) => setSiteTariffInput(e.target.value)}
                    placeholder="Enter your tariff"
                    className="mt-1.5 w-full border border-[var(--hairline)] bg-fabric-parchment px-3 py-2 font-mono text-xs text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="wh-fee" className="block font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                    Split Handling Fee per Box
                  </label>
                  <div id="wh-fee" className="mt-1.5 grid grid-cols-4 gap-1.5">
                    {FEE_PRESETS.map((fee) => {
                      const active = handlingFeeUsd === fee;
                      return (
                        <button
                          key={fee}
                          type="button"
                          onClick={() => setHandlingFeeUsd(fee)}
                          className={`min-h-[38px] cursor-pointer border font-mono text-xs transition-colors ${
                            active
                              ? "border-[var(--ink)] bg-[var(--ink)] text-parchment"
                              : "border-[var(--hairline)] bg-fabric-parchment text-ink hover:border-ink"
                          }`}
                        >
                          ${Number(fee).toFixed(0)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="wh-plan" className="block font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                  Referred Tenant AUCTUM Plan (15% Off Month 1 for Vendor)
                </label>
                <select
                  id="wh-plan"
                  value={planIndex}
                  onChange={(e) => setPlanIndex(Number(e.target.value))}
                  className="mt-1.5 w-full border border-[var(--hairline)] bg-fabric-parchment px-3 py-2 font-mono text-xs text-ink"
                >
                  {REFERRED_PLANS.map((p, idx) => (
                    <option key={p.code} value={idx}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                  Opt-In Incentive Track (California 2027 Posture)
                </span>
                <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setTrack("track1_credits")}
                    className={`cursor-pointer border p-2.5 text-left font-mono text-[11px] transition-colors ${
                      track === "track1_credits"
                        ? "border-[var(--ink)] bg-[var(--ink)] text-parchment"
                        : "border-[var(--hairline)] bg-fabric-parchment text-ink hover:border-ink"
                    }`}
                  >
                    <div className="font-semibold uppercase tracking-[0.1em]">Track 1 · Credits</div>
                    <div className="mt-0.5 text-[10px] opacity-85">Credits only until CA tax adviser sign-off</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTrack("track2_cash_bounty")}
                    className={`cursor-pointer border p-2.5 text-left font-mono text-[11px] transition-colors ${
                      track === "track2_cash_bounty"
                        ? "border-[var(--ink)] bg-[var(--ink)] text-parchment"
                        : "border-[var(--hairline)] bg-fabric-parchment text-ink hover:border-ink"
                    }`}
                  >
                    <div className="font-semibold uppercase tracking-[0.1em]">Track 2 · Cash Bounty</div>
                    <div className="mt-0.5 text-[10px] opacity-85">Gated by CA affiliate-nexus sign-off</div>
                  </button>
                </div>
              </div>
            </div>

            {optIn.blocked && (
              <div className="mt-4 border border-[var(--oxblood)] bg-fabric-parchment p-3 text-xs text-ink">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
                  DECISION NEEDED · {optIn.blocked.code}
                </p>
                <p className="mt-1 leading-relaxed text-slate">{optIn.blocked.reason}</p>
                <p className="mt-1 leading-relaxed text-ink">{optIn.blocked.remedy}</p>
              </div>
            )}
          </div>

          {/* Outputs: Net Split Margin + Four-Rail Tax Separation */}
          <div className="flex flex-col justify-between gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <article className="bg-burlap-card border border-[var(--hairline)] p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                  NET SPLIT MARGIN PER BAG (BEFORE OVERHEAD)
                </p>
                <p className="mt-2 font-display text-4xl tabular-nums text-ink">
                  {fmtUsd2(deskQuote.marginUsd)}
                </p>
                <p className="mt-1 font-mono text-[11px] text-oxblood">
                  Gross {fmtUsd2(deskQuote.feesUsd)} minus {fmtUsd2(deskQuote.laborUsd)} labor &amp;{" "}
                  {fmtUsd2(deskQuote.packagingUsd)} cartons
                </p>
                <p className="mt-2 text-xs leading-relaxed text-slate">
                  Break-even: <strong>{deskQuote.breakEvenFeeUsd ? fmtUsd2(deskQuote.breakEvenFeeUsd) : "$0.00"}/box</strong>.
                  Mass balance: {deskQuote.packsPossible} boxes + {deskQuote.tailGrams.toLocaleString()} g tail +{" "}
                  {deskQuote.lossGrams} g sweep loss = 69,000 g. Voluntary lot-split records (not FSMA 204 mandated).
                </p>
              </article>

              <article className="bg-burlap-card border border-[var(--hairline)] p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                  VENDOR REFERRAL REWARD (NET OF TAX)
                </p>
                <p className="mt-2 font-display text-4xl tabular-nums text-ink">
                  {fmtUsd2(reward.rewardUsd)}
                </p>
                <p className="mt-1 font-mono text-[11px] text-oxblood">
                  {reward.payoutMode === "saas_billing_credit"
                    ? "AUCTUM SaaS Credit (after 2nd paid invoice)"
                    : `Cash 1099-NEC + ${fmtUsd2(reward.monthlyRevShareUsd)}/mo Premier rev-share`}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-slate">
                  Referred vendor receives {fmtUsd2(reward.refereeFirstMonthDiscountUsd)} off Month 1. Calculated strictly
                  on {fmtUsd2(reward.commissionableBaseUsd)} base SaaS, never on SB 122 sales tax.
                </p>
              </article>
            </div>

            <div className="bg-burlap-card border border-[var(--hairline)] p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-ink">
                CALIFORNIA 2027 FOUR-RAIL UNBUNDLED SETTLEMENT (SB 122 FIREWALL)
              </p>
              <dl className="mt-3 divide-y divide-[var(--hairline)] text-xs">
                <div className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                  <dt className="text-ink">Rail 1 · Warehouse Storage + Split Handling (Merchant: Warehouse)</dt>
                  <dd className="font-mono tabular-nums text-ink">
                    {fmtUsd2(splitQuote.rails.warehouseTotalRevenueUsd)} ·{" "}
                    <strong>Storage untaxed; repacking labor: CA adviser review</strong>
                  </dd>
                </div>
                <div className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                  <dt className="text-ink">Rail 2/3 · Wholesale Green Coffee (CDTFA-230) / Whole Bean (RTC § 6359)</dt>
                  <dd className="font-mono tabular-nums text-ink">
                    {fmtUsd2(splitQuote.rails.coffeeSubtotalUsd)} · <strong>$0.00 CA tax</strong>
                  </dd>
                </div>
                <div className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                  <dt className="text-ink">Rail 4 · AUCTUM SaaS Plan ({selectedPlan.code}, isolated SB 122 line)</dt>
                  <dd className="font-mono tabular-nums text-ink">
                    {fmtUsd2(splitQuote.rails.buyerSaasMonthlyFeeUsd)} +{" "}
                    <strong>{fmtUsd2(splitQuote.rails.saasCaTaxUsd)} CA tax (10.75%)</strong>
                  </dd>
                </div>
              </dl>
              <p className="mt-2.5 text-[11px] leading-relaxed text-slate">
                <strong>California Tax Note (CDTFA Annotation 435.0900):</strong> California treats convenience storage
                as untaxed, while mixing or repacking labor can be taxable unless separately stated and cleared for
                coffee by a California tax adviser. AUCTUM never takes title to coffee and keeps billing off until
                April 1, 2027.
              </p>
            </div>
          </div>
        </div>

        {/* Stakeholder Value Matrix */}
        <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {VALUE_ROWS.map((row) => (
            <article key={row.role} className="bg-burlap-card flex flex-col justify-between border border-[var(--hairline)] p-5">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
                  {row.role}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-ink">{row.valueAdd}</p>
              </div>
              <p className="mt-4 border-t border-[var(--hairline)] pt-2.5 font-mono text-[10px] uppercase tracking-[0.1em] text-slate">
                {row.tools}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
