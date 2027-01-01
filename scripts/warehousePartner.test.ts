/**
 * Deterministic AUCTUM Premier Storage Partner (Warehouse Opt-In Incentive &
 * Fractional Group-Buy Split Engine) tests.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  WAREHOUSE_PREMIER_FORMULA_VERSION,
  calculateWarehouseReferralReward,
  evaluateWarehouseOptIn,
  quoteWarehouseGroupBuySplit,
} from "../packages/domain/src/warehousePartner.ts";

test("warehouse opt-in allows Track 1 credits cleanly and gates California Track 2 cash payouts on CPA sign-off", () => {
  // California warehouse opting into Track 1 (non-cash SaaS credits + split handling fees)
  const caTrack1 = evaluateWarehouseOptIn({
    facilityName: "Oakland Port Coffee Annex",
    facilityState: "CA",
    incentiveTrack: "track1_credits",
    acceptedOptInTerms: true,
    cdphPfrOrFdaRef: "FDA-12345678901",
    caAffiliateNexusCleared: false,
    auctumCdtfaRegistered: false,
  });
  assert.equal(caTrack1.eligible, true);
  assert.equal(caTrack1.blocked, null);
  assert.equal(caTrack1.formulaVersion, WAREHOUSE_PREMIER_FORMULA_VERSION);

  // California warehouse opting into Track 2 cash bounty without CPA clearance or CDTFA registration -> blocked
  const caTrack2Blocked = evaluateWarehouseOptIn({
    facilityName: "Oakland Port Coffee Annex",
    facilityState: "CA",
    incentiveTrack: "track2_cash_bounty",
    acceptedOptInTerms: true,
    cdphPfrOrFdaRef: "FDA-12345678901",
    caAffiliateNexusCleared: false,
    auctumCdtfaRegistered: false,
  });
  assert.equal(caTrack2Blocked.eligible, false);
  assert.equal(caTrack2Blocked.blocked?.code, "CA_WAREHOUSE_AFFILIATE_NEXUS_REVIEW");
  assert.equal(caTrack2Blocked.decisionNeeded?.code, "CA_WAREHOUSE_AFFILIATE_NEXUS_REVIEW");

  // Once CPA clears affiliate nexus or AUCTUM is CDTFA-registered -> Track 2 passes
  const caTrack2Cleared = evaluateWarehouseOptIn({
    facilityName: "Oakland Port Coffee Annex",
    facilityState: "CA",
    incentiveTrack: "track2_cash_bounty",
    acceptedOptInTerms: true,
    cdphPfrOrFdaRef: "FDA-12345678901",
    caAffiliateNexusCleared: true,
    auctumCdtfaRegistered: true,
  });
  assert.equal(caTrack2Cleared.eligible, true);
  assert.equal(caTrack2Cleared.blocked, null);

  // Missing explicit opt-in terms -> blocked
  const noOptIn = evaluateWarehouseOptIn({
    facilityName: "Portland Coffee Storage",
    facilityState: "OR",
    incentiveTrack: "track1_credits",
    acceptedOptInTerms: false,
    cdphPfrOrFdaRef: "FDA-98765432100",
    caAffiliateNexusCleared: false,
    auctumCdtfaRegistered: false,
  });
  assert.equal(noOptIn.eligible, false);
  assert.equal(noOptIn.blocked?.code, "WAREHOUSE_OPT_IN_REQUIRED");
});

test("warehouse referral reward excludes SB 122 sales tax from commissionable base and enforces 2nd paid invoice + cap", () => {
  // Below 2 paid invoices -> not yet qualified ($0 payout)
  const pending = calculateWarehouseReferralReward({
    incentiveTrack: "track1_credits",
    referredPlanCode: "roaster_business",
    baseMonthlyPlanUsd: "199.0000",
    caSalesTaxCollectedUsd: "21.3925",
    paidInvoicesCount: 1,
    activeRetainedTenants: 4,
    priorYearCreditedCount: 2,
  });
  assert.equal(pending.qualified, false);
  assert.equal(pending.rewardUsd, "0.0000");

  // Track 1: qualified on 2nd paid invoice, capped at $399, strictly calculated on net base plan (never tax)
  const track1Qualified = calculateWarehouseReferralReward({
    incentiveTrack: "track1_credits",
    referredPlanCode: "steward_import_house",
    baseMonthlyPlanUsd: "1499.0000",
    caSalesTaxCollectedUsd: "161.1425",
    paidInvoicesCount: 2,
    activeRetainedTenants: 5,
    priorYearCreditedCount: 3,
  });
  assert.equal(track1Qualified.qualified, true);
  assert.equal(track1Qualified.commissionableBaseUsd, "1499.0000");
  assert.equal(track1Qualified.rewardUsd, "399.0000");
  assert.equal(track1Qualified.refereeFirstMonthDiscountUsd, "224.8500"); // 15% of $1,499

  // Track 2 Premier Volume Tier (13+ retained tenants): 10% net monthly rev-share on base plan (excluding tax)
  const track2Premier = calculateWarehouseReferralReward({
    incentiveTrack: "track2_cash_bounty",
    referredPlanCode: "steward_import_house",
    baseMonthlyPlanUsd: "1499.0000",
    caSalesTaxCollectedUsd: "161.1425",
    paidInvoicesCount: 3,
    activeRetainedTenants: 15,
    priorYearCreditedCount: 10,
  });
  assert.equal(track2Premier.qualified, true);
  assert.equal(track2Premier.tier, "premier_volume");
  assert.equal(track2Premier.commissionableBaseUsd, "1499.0000");
  assert.equal(track2Premier.monthlyRevShareUsd, "149.9000");
});

test("group-buy split quote computes exact 4-rail unbundling, integer-gram mass balance, and warehouse revenue lift", () => {
  // 69 kg bag (69,000 g) split into 6 x 11,500 g B2B roaster/shop shares
  const quote = quoteWarehouseGroupBuySplit({
    parentLotId: "LOT-ETH-2027-001",
    parentNetGrams: 69000,
    splitWeightsGrams: [11500, 11500, 11500, 11500, 11500, 11500],
    greenPricePerLbUsd: "5.2500",
    monthlyStoragePerBagUsd: "4.5000",
    splitHandlingFeePerShareUsd: "15.0000",
    fulfillmentRail: "b2b_roaster_shop",
    buyersHaveCdtfa230ResaleCert: true,
    buyerSaasMonthlyFeeUsd: "79.0000",
    caCombinedTaxRatePct: "10.7500",
  });

  assert.equal(quote.blocked, null);
  assert.equal(quote.reservedGrams, 69000);
  assert.equal(quote.remainingGrams, 0);
  assert.equal(quote.poolFilled, true);
  // Rail 1: Warehouse bailment storage + split handling = 0% CA sales tax
  assert.equal(quote.rails.warehouseHandlingTotalUsd, "90.0000");
  assert.equal(quote.rails.warehouseTotalRevenueUsd, "94.5000");
  assert.equal(quote.rails.warehouseCaTaxUsd, "0.0000");
  // Rail 2: Wholesale green coffee with CDTFA-230 = 0% CA sales tax
  assert.equal(quote.rails.coffeeCaTaxUsd, "0.0000");
  // Rail 4: AUCTUM SaaS isolated separately under SB 122 (10.75% of $79.0000 = $8.4925)
  assert.equal(quote.rails.saasCaTaxUsd, "8.4925");
  // FSMA 204 KDEs emitted for every split share
  assert.equal(quote.fsma204SplitKdes.length, 6);
  assert.equal(quote.fsma204SplitKdes[0].parentLotId, "LOT-ETH-2027-001");
  assert.equal(quote.fsma204SplitKdes[0].childNetGrams, 11500);
  assert.equal(quote.formulaVersion, WAREHOUSE_PREMIER_FORMULA_VERSION);

  // Real boxes never divide a 69 kg bag evenly: six 25 lb boxes leave a 960 g tail and still fill the pool.
  const input = { parentLotId: "L", parentNetGrams: 69000, greenPricePerLbUsd: "5.2500", monthlyStoragePerBagUsd: "1.4500", splitHandlingFeePerShareUsd: "15.0000", fulfillmentRail: "b2b_roaster_shop" as const, buyersHaveCdtfa230ResaleCert: true, buyerSaasMonthlyFeeUsd: "0.0000", caCombinedTaxRatePct: "0.0000" };
  const boxes = quoteWarehouseGroupBuySplit({ ...input, splitWeightsGrams: Array(6).fill(11340) });
  assert.equal(boxes.poolFilled, true);
  assert.equal(boxes.remainingGrams, 960);
  assert.equal(quoteWarehouseGroupBuySplit({ ...input, splitWeightsGrams: Array(5).fill(11340) }).poolFilled, false);
  assert.equal(quoteWarehouseGroupBuySplit({ ...input, splitWeightsGrams: [] }).poolFilled, false);
  assert.equal(quoteWarehouseGroupBuySplit({ ...input, splitWeightsGrams: [40000] }).poolFilled, false, "29 kg unsold is not filled");
  assert.equal(quoteWarehouseGroupBuySplit({ ...input, splitWeightsGrams: [25000, 25000] }).poolFilled, false);
});

test("group-buy split rejects over-allocated grams and flags B2B buyers missing CDTFA-230 resale certificates", () => {
  const overAllocated = quoteWarehouseGroupBuySplit({
    parentLotId: "LOT-COL-2027-002",
    parentNetGrams: 69000,
    splitWeightsGrams: [40000, 35000],
    greenPricePerLbUsd: "4.8000",
    monthlyStoragePerBagUsd: "4.5000",
    splitHandlingFeePerShareUsd: "15.0000",
    fulfillmentRail: "b2b_roaster_shop",
    buyersHaveCdtfa230ResaleCert: true,
    buyerSaasMonthlyFeeUsd: "79.0000",
    caCombinedTaxRatePct: "9.6250",
  });
  assert.equal(overAllocated.blocked?.code, "SPLIT_MASS_BALANCE_EXCEEDED");

  const missingResaleCert = quoteWarehouseGroupBuySplit({
    parentLotId: "LOT-COL-2027-002",
    parentNetGrams: 69000,
    splitWeightsGrams: [23000, 23000, 23000],
    greenPricePerLbUsd: "4.8000",
    monthlyStoragePerBagUsd: "4.5000",
    splitHandlingFeePerShareUsd: "15.0000",
    fulfillmentRail: "b2b_roaster_shop",
    buyersHaveCdtfa230ResaleCert: false,
    buyerSaasMonthlyFeeUsd: "79.0000",
    caCombinedTaxRatePct: "9.6250",
  });
  assert.equal(missingResaleCert.decisionNeeded?.code, "CA_CDTFA230_RESALE_CERT_REQUIRED");
});

test("warehouse opt-in migration, rollback, compliance gate, showcase UI, Pricing wiring, and playbook exist", async () => {
  const { existsSync, readFileSync } = await import("node:fs");
  const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

  const mig = read("supabase/migrations/20270101000000_warehouse_partner_opt_in.sql");
  assert.ok(mig.includes("enable row level security"));
  assert.ok(mig.includes("'warehouse'"));
  assert.ok(mig.includes("warehouse_partner_profiles"));
  assert.ok(mig.includes("warehouse_split_pools"));
  assert.ok(mig.includes("numeric(14,4)"));
  assert.ok(mig.includes("warehouse_split_pools_mass_balance_check"));
  assert.ok(mig.includes("us_ca_warehouse_affiliate_nexus"));
  assert.ok(existsSync(new URL("../supabase/migrations/rollbacks/20270101000000_warehouse_partner_opt_in.rollback.sql", import.meta.url)));

  const compliance = read("src/lib/operationalCompliance.ts");
  assert.ok(compliance.includes("us_ca_warehouse_affiliate_nexus"));

  const showcase = read("src/components/warehouse/WarehousePartnerShowcase.tsx");
  assert.ok(showcase.includes("quoteWarehouseGroupBuySplit"));
  assert.ok(showcase.includes("calculateWarehouseReferralReward"));
  assert.ok(showcase.includes("evaluateWarehouseOptIn"));

  const pricing = read("src/pages/Pricing.tsx");
  assert.ok(pricing.includes("WarehousePartnerShowcase"));

  const doc = read("docs/warehouse-premier-partner-program.md");
  assert.ok(doc.includes("CDTFA-230"));
  assert.ok(doc.includes("FSMA 204"));
  assert.ok(doc.includes("SB 122"));
});

