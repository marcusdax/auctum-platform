import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  calculateWarehouseReferralReward,
  evaluateWarehouseOptIn,
  quoteWarehouseGroupBuySplit,
  type WarehouseIncentiveTrack,
} from "../../../packages/domain/src/index.ts";

const REFERRED_PLANS = [
  { code: "roaster_pro", label: "Roaster Pro ($79/mo)", baseUsd: "79.0000" },
  { code: "roaster_business", label: "Roaster Business ($199/mo)", baseUsd: "199.0000" },
  { code: "shop_business", label: "Shop Business ($179/loc/mo)", baseUsd: "179.0000" },
  { code: "steward_import_house", label: "Steward Import House ($1,499/mo)", baseUsd: "1499.0000" },
] as const;

const SPLIT_PRESETS = [
  { count: 3, label: "3 splits × 23.0 kg" },
  { count: 6, label: "6 splits × 11.5 kg" },
  { count: 10, label: "10 splits × 6.9 kg" },
  { count: 12, label: "12 splits × 5.75 kg" },
] as const;

const FEE_PRESETS = ["10.0000", "15.0000", "20.0000", "25.0000"] as const;

const VALUE_ROWS: { role: string; valueAdd: string; tools: string }[] = [
  {
    role: "Warehouse Operator",
    valueAdd: "Zero-cost Warehouse Desk, pre-funded split-bag handling fees, automated FSMA 204 lot-split KDE logs, and recurring opt-in referral incentives on WR# and DO# receipts.",
    tools: "Demurrage Guard · Shelf-Life Log · Consolidated Pick-and-Split Queue",
  },
  {
    role: "Importer (Door 06)",
    valueAdd: "Move spot inventory faster through fractional group-buy pools while keeping upstream farm and exporter identities isolated inside the 4-Ring Sovereign Shield.",
    tools: "Sealed Offer Sheets · EUDR Art. 9 Inheritance · Landed Cost",
  },
  {
    role: "Roasters & Shops (Doors 02–03)",
    valueAdd: "Pool rare micro-lots in smaller weights without 10-bag minimums, inheriting verified green QC, .alog roast versioning, margin dashboards, and print QR cards.",
    tools: "Cooperative Purchase · Lot Verify · Margin Dashboard · QR Batches",
  },
  {
    role: "Consumers & Circles (Door 04)",
    valueAdd: "Join roaster-led local group roasts backed by warehouse micro-lots with lower unit costs and tamper-evident farm-to-cup scan proofs.",
    tools: "Scan-to-Story · Local Circles · Blind Cupping Tables",
  },
];

function fmtUsd2(decimalStr: string): string {
  const n = Number(decimalStr);
  if (!Number.isFinite(n)) return "$0.00";
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * Interactive showcase and California 2027 4-rail split-lot / referral economics model
 * for the opt-in AUCTUM Premier Storage Partner program.
 */
export default function WarehousePartnerShowcase() {
  const [splitCount, setSplitCount] = useState<number>(6);
  const [handlingFeeUsd, setHandlingFeeUsd] = useState<string>("15.0000");
  const [planIndex, setPlanIndex] = useState<number>(1);
  const [track, setTrack] = useState<WarehouseIncentiveTrack>("track1_credits");

  const selectedPlan = REFERRED_PLANS[planIndex] ?? REFERRED_PLANS[1];

  const { optIn, reward, splitQuote } = useMemo(() => {
    const shareGrams = Math.floor(69000 / splitCount);
    const weights = Array.from({ length: splitCount }, (_, i) =>
      i === splitCount - 1 ? 69000 - shareGrams * (splitCount - 1) : shareGrams,
    );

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
      greenPricePerLbUsd: "5.2500",
      monthlyStoragePerBagUsd: "4.5000",
      splitHandlingFeePerShareUsd: handlingFeeUsd,
      fulfillmentRail: "b2b_roaster_shop",
      buyersHaveCdtfa230ResaleCert: true,
      buyerSaasMonthlyFeeUsd: selectedPlan.baseUsd,
      caCombinedTaxRatePct: "10.7500",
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

    return { optIn: opt, reward: rew, splitQuote: sq };
  }, [splitCount, handlingFeeUsd, selectedPlan, track]);

  return (
    <section
      id="warehouse-partners"
      aria-labelledby="wh-premier-heading"
      className="border-b border-[var(--hairline)] bg-fabric-parchment py-14 md:py-20"
    >
      <div className="mx-auto max-w-[1296px] px-4 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6 border-b border-[var(--hairline)] pb-8">
          <div className="max-w-3xl">
            <p className="kicker">OPT-IN LOGISTICS NETWORK · PREMIER STORAGE PARTNER</p>
            <h2 id="wh-premier-heading" className="statement mt-2 text-3xl text-ink md:text-5xl">
              Turn stored green coffee into a fractional group-buy hub.
            </h2>
            <p className="deck mt-3 max-w-[68ch] text-base">
              Opt-in specialty warehouses receive the AUCTUM Premier Storage Partner desk at $0 software cost, promote
              AUCTUM subscriptions on Warehouse Receipts (WR#) and Delivery Orders (DO#), and convert small-lot bag
              splits into pre-funded, zero-bad-debt handling margin—while keeping warehousing, wholesale coffee, and
              California SB 122 SaaS tax rails strictly unbundled.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/account?intent=warehouse-opt-in"
              className="inline-flex min-h-[44px] items-center bg-[var(--ink)] px-5 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-parchment hover:bg-[var(--oxblood)] whitespace-nowrap shrink-0"
            >
              Request Warehouse Opt-In →
            </Link>
            <Link
              to="/steward"
              className="inline-flex min-h-[44px] items-center border border-[var(--hairline)] bg-burlap-card px-5 py-2.5 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink hover:border-ink whitespace-nowrap shrink-0"
            >
              Door 06 Steward Desk →
            </Link>
          </div>
        </div>

        {/* Interactive Split-Lot & Referral Economics Calculator */}
        <div className="mt-10 grid gap-6 lg:grid-cols-[1.05fr_1.25fr]">
          <div className="bg-burlap-card border border-[var(--hairline)] p-6">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-oxblood">
              LIVE ECONOMICS MODEL · 69 KG SPECIALTY MICRO-LOT BAG
            </p>
            <h3 className="mt-1.5 font-display text-2xl text-ink">
              Model split-bag revenue &amp; vendor referral incentives
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate">
              Calculated with AUCTUM&apos;s deterministic decimal-string engine ({splitQuote.formulaVersion}) using
              California&apos;s April 1, 2027 Los Angeles / Oakland 10.75% combined rate on isolated SaaS fees.
            </p>

            <div className="mt-5 space-y-4">
              <div>
                <label htmlFor="wh-splits" className="block font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                  Fractional Group-Buy Splits (69,000 g Bag)
                </label>
                <select
                  id="wh-splits"
                  value={splitCount}
                  onChange={(e) => setSplitCount(Number(e.target.value))}
                  className="mt-1.5 w-full border border-[var(--hairline)] bg-fabric-parchment px-3 py-2 font-mono text-xs text-ink"
                >
                  {SPLIT_PRESETS.map((p) => (
                    <option key={p.count} value={p.count}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="wh-fee" className="block font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                  Warehouse Split-Handling Fee per Share (0% CA Tax Bailment Service)
                </label>
                <div id="wh-fee" className="mt-1.5 grid grid-cols-4 gap-2">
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
                        {fmtUsd2(fee)}
                      </button>
                    );
                  })}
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
                    <div className="mt-0.5 text-[10px] opacity-85">Default CA safe-harbor opt-in</div>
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
                    <div className="mt-0.5 text-[10px] opacity-85">CPA CA nexus gate required</div>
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

          {/* Outputs: Warehouse Lift + Four-Rail Tax Separation */}
          <div className="flex flex-col justify-between gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <article className="bg-burlap-card border border-[var(--hairline)] p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                  WAREHOUSE PER-BAG REVENUE (RAIL 1)
                </p>
                <p className="mt-2 font-display text-4xl tabular-nums text-ink">
                  {fmtUsd2(splitQuote.rails.warehouseTotalRevenueUsd)}
                </p>
                <p className="mt-1 font-mono text-[11px] text-oxblood">
                  vs. {fmtUsd2(splitQuote.rails.warehouseStorageUsd)} passive storage · {fmtUsd2(splitQuote.rails.warehouseCaTaxUsd)} CA tax
                </p>
                <p className="mt-2 text-xs leading-relaxed text-slate">
                  100% pre-funded across {splitQuote.splitCount} pooled shares ({splitQuote.fsma204SplitKdes.length} FSMA
                  204 KDE split records + Ed25519 QR labels generated automatically).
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
                  on {fmtUsd2(reward.commissionableBaseUsd)} base SaaS—never on SB 122 sales tax.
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
                    {fmtUsd2(splitQuote.rails.warehouseTotalRevenueUsd)} · <strong>$0.00 CA tax</strong>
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
                AUCTUM never takes title to coffee and never bundles warehouse storage or coffee GMV onto SaaS invoices,
                protecting nontaxable bailment fees and exempt coffee from SB 122 software tax contamination.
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
