/**
 * Deterministic AUCTUM Premier Storage Partner Engine (Warehouse Opt-In Incentives &
 * Fractional Group-Buy Split Settlement).
 *
 * Enforces:
 * - Explicit opt-in with CDPH Processed Food Registration / FDA facility reference.
 * - California 2027 affiliate-nexus gate on Track 2 cash referral payouts (CA RTC § 6203 / AB 147).
 * - Net-of-tax referral reward calculation (never pays commission on collected SB 122 sales tax).
 * - Four-rail unbundled settlement:
 *     Rail 1: Warehouse storage & split-handling fees (0% CA sales tax; bailment/fulfillment service)
 *     Rail 2: Wholesale green coffee (0% CA sales tax with CDTFA-230 Resale Certificate)
 *     Rail 3: Unprepared retail whole-bean coffee (0% CA sales tax under CA RTC § 6359)
 *     Rail 4: AUCTUM SaaS subscription (CA SB 122 taxable separately, billing-address-first)
 * - Exact integer-gram mass-balance conservation and lot-split records. Coffee is not on FDA's Food
 *   Traceability List, so these are voluntary records in the FSMA 204 shape, not a legal duty.
 *
 * Adheres strictly to AUCTUM House Rules (#1 decimal string money, #4 actionable blocks,
 * #5 stored formulaVersion & inputs, #6 DecisionNeeded, #8 deterministic rules).
 */
import {
  addMoney,
  compareMoney,
  computePayoutFromGramsAndRate,
  formatScaledToMoney,
  mulMoneyPct,
  parseMoneyToScaled,
  type DecimalString,
} from "./money.ts";
import type { ActionableBlock, DecisionNeededRecord } from "./caTax2027.ts";

export const WAREHOUSE_PREMIER_FORMULA_VERSION = "warehouse-premier-2027.1" as const;

export type WarehouseIncentiveTrack = "track1_credits" | "track2_cash_bounty";
export type WarehouseFulfillmentRail = "b2b_roaster_shop" | "direct_unprepared_bean";

export interface WarehouseOptInInput {
  facilityName: string;
  facilityState: string;
  incentiveTrack: WarehouseIncentiveTrack;
  acceptedOptInTerms: boolean;
  cdphPfrOrFdaRef: string;
  caAffiliateNexusCleared: boolean;
  auctumCdtfaRegistered: boolean;
}

export interface WarehouseOptInResult {
  eligible: boolean;
  facilityState: string;
  incentiveTrack: WarehouseIncentiveTrack;
  blocked: ActionableBlock | null;
  decisionNeeded: DecisionNeededRecord | null;
  formulaVersion: typeof WAREHOUSE_PREMIER_FORMULA_VERSION;
}

export function evaluateWarehouseOptIn(input: WarehouseOptInInput): WarehouseOptInResult {
  const state = input.facilityState.trim().toUpperCase();

  if (!input.acceptedOptInTerms) {
    return {
      eligible: false,
      facilityState: state,
      incentiveTrack: input.incentiveTrack,
      blocked: {
        code: "WAREHOUSE_OPT_IN_REQUIRED",
        reason: "Warehouses must explicitly opt into the AUCTUM Premier Storage Partner agreement before issuing referral codes or split pools.",
        remedy: "Review and accept the AUCTUM Premier Storage Partner opt-in terms and bailment boundary disclosure.",
      },
      decisionNeeded: null,
      formulaVersion: WAREHOUSE_PREMIER_FORMULA_VERSION,
    };
  }

  if (!input.cdphPfrOrFdaRef.trim()) {
    return {
      eligible: false,
      facilityState: state,
      incentiveTrack: input.incentiveTrack,
      blocked: {
        code: "WAREHOUSE_FACILITY_REGISTRATION_REQUIRED",
        reason: "A valid FDA Food Facility Registration or California CDPH Processed Food Registration reference is required for food-grade storage verification.",
        remedy: "Enter the facility's FDA or CDPH registration number in Warehouse Partner Profile settings.",
      },
      decisionNeeded: null,
      formulaVersion: WAREHOUSE_PREMIER_FORMULA_VERSION,
    };
  }

  // California Track 2 cash referral payouts require CPA affiliate-nexus sign-off or active CDTFA registration
  if (
    state === "CA" &&
    input.incentiveTrack === "track2_cash_bounty" &&
    !(input.caAffiliateNexusCleared || input.auctumCdtfaRegistered)
  ) {
    const notice = {
      code: "CA_WAREHOUSE_AFFILIATE_NEXUS_REVIEW",
      reason:
        "Cash referral payouts to a California warehouse can independently trigger click-through or physical-presence nexus under CA RTC § 6203 before AUCTUM reaches $500,000 in California sales.",
      remedy:
        "Start on Track 1 (non-cash SaaS credits plus 100% of warehouse Split-Handling Fees) until SALT CPA signs off us_ca_warehouse_affiliate_nexus or AUCTUM activates CDTFA registration at M4.",
    };
    return {
      eligible: false,
      facilityState: state,
      incentiveTrack: input.incentiveTrack,
      blocked: notice,
      decisionNeeded: { ...notice, owner: "salt_cpa_or_counsel" },
      formulaVersion: WAREHOUSE_PREMIER_FORMULA_VERSION,
    };
  }

  return {
    eligible: true,
    facilityState: state,
    incentiveTrack: input.incentiveTrack,
    blocked: null,
    decisionNeeded: null,
    formulaVersion: WAREHOUSE_PREMIER_FORMULA_VERSION,
  };
}

export interface WarehouseReferralRewardInput {
  incentiveTrack: WarehouseIncentiveTrack;
  referredPlanCode: string;
  baseMonthlyPlanUsd: DecimalString;
  /** Collected SB 122 / state sales tax — ALWAYS excluded from commissionable base. */
  caSalesTaxCollectedUsd: DecimalString;
  paidInvoicesCount: number;
  activeRetainedTenants: number;
  priorYearCreditedCount: number;
}

export interface WarehouseReferralRewardResult {
  qualified: boolean;
  tier: "standard" | "premier_volume";
  commissionableBaseUsd: DecimalString;
  excludedSalesTaxUsd: DecimalString;
  rewardUsd: DecimalString;
  monthlyRevShareUsd: DecimalString;
  refereeFirstMonthDiscountUsd: DecimalString;
  payoutMode: "saas_billing_credit" | "cash_1099_nec";
  formulaVersion: typeof WAREHOUSE_PREMIER_FORMULA_VERSION;
}

const TRACK1_CAP_USD: DecimalString = "399.0000";
const TRACK2_DOOR06_CAP_USD: DecimalString = "1000.0000";
const REFEREE_DISCOUNT_PCT: DecimalString = "15.0000";
const PREMIER_REV_SHARE_PCT: DecimalString = "10.0000";

function minMoney(a: DecimalString, b: DecimalString): DecimalString {
  return compareMoney(a, b) <= 0 ? a : b;
}

/**
 * Computes warehouse partner referral rewards strictly on net base SaaS plan fees
 * (never on SB 122 sales tax). Matches AUCTUM's approved 2-paid-invoice qualification
 * and 15% first-month referee discount.
 */
export function calculateWarehouseReferralReward(
  input: WarehouseReferralRewardInput,
): WarehouseReferralRewardResult {
  const commissionableBaseUsd = formatScaledToMoney(parseMoneyToScaled(input.baseMonthlyPlanUsd));
  const excludedSalesTaxUsd = formatScaledToMoney(parseMoneyToScaled(input.caSalesTaxCollectedUsd));
  const refereeFirstMonthDiscountUsd = mulMoneyPct(commissionableBaseUsd, REFEREE_DISCOUNT_PCT);
  const qualified = Math.trunc(input.paidInvoicesCount) >= 2;
  const isPremierVolume =
    input.incentiveTrack === "track2_cash_bounty" && Math.trunc(input.activeRetainedTenants) >= 13;
  const tier: WarehouseReferralRewardResult["tier"] = isPremierVolume ? "premier_volume" : "standard";
  const payoutMode: WarehouseReferralRewardResult["payoutMode"] =
    input.incentiveTrack === "track2_cash_bounty" ? "cash_1099_nec" : "saas_billing_credit";

  if (!qualified) {
    return {
      qualified: false,
      tier,
      commissionableBaseUsd,
      excludedSalesTaxUsd,
      rewardUsd: "0.0000",
      monthlyRevShareUsd: "0.0000",
      refereeFirstMonthDiscountUsd,
      payoutMode,
      formulaVersion: WAREHOUSE_PREMIER_FORMULA_VERSION,
    };
  }

  const isDoor06 = input.referredPlanCode.startsWith("steward_");
  const cap =
    input.incentiveTrack === "track2_cash_bounty" && isDoor06 ? TRACK2_DOOR06_CAP_USD : TRACK1_CAP_USD;

  // Track 1 enforces the approved 12-per-calendar-year cap
  const track1AnnualLimitReached =
    input.incentiveTrack === "track1_credits" && Math.trunc(input.priorYearCreditedCount) >= 12;

  const rewardUsd = track1AnnualLimitReached ? "0.0000" : minMoney(commissionableBaseUsd, cap);
  const monthlyRevShareUsd = isPremierVolume
    ? mulMoneyPct(commissionableBaseUsd, PREMIER_REV_SHARE_PCT)
    : "0.0000";

  return {
    qualified: true,
    tier,
    commissionableBaseUsd,
    excludedSalesTaxUsd,
    rewardUsd,
    monthlyRevShareUsd,
    refereeFirstMonthDiscountUsd,
    payoutMode,
    formulaVersion: WAREHOUSE_PREMIER_FORMULA_VERSION,
  };
}

export interface Fsma204SplitKde {
  cteType: "transformation_split";
  parentLotId: string;
  childLotCode: string;
  childNetGrams: number;
  shareIndex: number;
}

export interface WarehouseGroupBuySplitInput {
  parentLotId: string;
  parentNetGrams: number;
  splitWeightsGrams: number[];
  /** Smallest pack on offer. Defaults to 5,000 g, the default in warehouse_split_pools. */
  minShareGrams?: number;
  greenPricePerLbUsd: DecimalString;
  monthlyStoragePerBagUsd: DecimalString;
  splitHandlingFeePerShareUsd: DecimalString;
  fulfillmentRail: WarehouseFulfillmentRail;
  buyersHaveCdtfa230ResaleCert: boolean;
  buyerSaasMonthlyFeeUsd: DecimalString;
  caCombinedTaxRatePct: DecimalString;
}

export interface WarehouseGroupBuySplitQuote {
  parentLotId: string;
  parentNetGrams: number;
  reservedGrams: number;
  remainingGrams: number;
  splitCount: number;
  poolFilled: boolean;
  rails: {
    /** Rail 1: Warehouse bailment storage + pick-and-split handling (0% CA sales tax) */
    warehouseStorageUsd: DecimalString;
    warehouseHandlingTotalUsd: DecimalString;
    warehouseTotalRevenueUsd: DecimalString;
    warehouseCaTaxUsd: DecimalString;
    /** Rail 2/3: Coffee value (0% CA sales tax with CDTFA-230 resale or RTC § 6359 food exemption) */
    coffeeSubtotalUsd: DecimalString;
    coffeeCaTaxUsd: DecimalString;
    coffeeTaxBasis: string;
    /** Rail 4: AUCTUM SaaS isolated separately under CA SB 122 */
    buyerSaasMonthlyFeeUsd: DecimalString;
    saasCaTaxUsd: DecimalString;
  };
  fsma204SplitKdes: Fsma204SplitKde[];
  blocked: ActionableBlock | null;
  decisionNeeded: DecisionNeededRecord | null;
  formulaVersion: typeof WAREHOUSE_PREMIER_FORMULA_VERSION;
}

/**
 * Quotes a warehouse-anchored fractional group-buy pool across all four unbundled
 * California 2027 settlement rails with integer-gram mass-balance conservation and
 * FSMA 204 Transformation KDEs.
 */
export function quoteWarehouseGroupBuySplit(
  input: WarehouseGroupBuySplitInput,
): WarehouseGroupBuySplitQuote {
  const parentGrams = Math.trunc(input.parentNetGrams);
  if (parentGrams <= 0) {
    throw new Error(`parentNetGrams must be positive; received ${input.parentNetGrams}`);
  }

  let reservedGrams = 0;
  for (const w of input.splitWeightsGrams) {
    const g = Math.trunc(w);
    if (g <= 0) {
      throw new Error(`Every split weight must be a positive integer gram value; received ${w}`);
    }
    reservedGrams += g;
  }

  const splitCount = input.splitWeightsGrams.length;
  const storageUsd = formatScaledToMoney(parseMoneyToScaled(input.monthlyStoragePerBagUsd));
  const feePerShareScaled = parseMoneyToScaled(input.splitHandlingFeePerShareUsd);
  const warehouseHandlingTotalUsd = formatScaledToMoney(feePerShareScaled * BigInt(splitCount));
  const warehouseTotalRevenueUsd = addMoney(storageUsd, warehouseHandlingTotalUsd);
  const saasBase = formatScaledToMoney(parseMoneyToScaled(input.buyerSaasMonthlyFeeUsd));
  const saasCaTaxUsd = mulMoneyPct(saasBase, input.caCombinedTaxRatePct);

  if (reservedGrams > parentGrams) {
    return {
      parentLotId: input.parentLotId,
      parentNetGrams: parentGrams,
      reservedGrams,
      remainingGrams: parentGrams - reservedGrams,
      splitCount,
      poolFilled: false,
      rails: {
        warehouseStorageUsd: storageUsd,
        warehouseHandlingTotalUsd,
        warehouseTotalRevenueUsd,
        warehouseCaTaxUsd: "0.0000",
        coffeeSubtotalUsd: "0.0000",
        coffeeCaTaxUsd: "0.0000",
        coffeeTaxBasis: "Blocked by mass-balance overflow.",
        buyerSaasMonthlyFeeUsd: saasBase,
        saasCaTaxUsd,
      },
      fsma204SplitKdes: [],
      blocked: {
        code: "SPLIT_MASS_BALANCE_EXCEEDED",
        reason: `Requested split weight (${reservedGrams} g) exceeds parent lot net weight (${parentGrams} g).`,
        remedy: "Reduce reserved split weights or attach an additional verified parent bag to this order cycle.",
      },
      decisionNeeded: null,
      formulaVersion: WAREHOUSE_PREMIER_FORMULA_VERSION,
    };
  }

  const coffeeSubtotalUsd =
    reservedGrams > 0
      ? computePayoutFromGramsAndRate(reservedGrams, input.greenPricePerLbUsd).totalUsd
      : "0.0000";

  let decisionNeeded: DecisionNeededRecord | null = null;
  let coffeeTaxBasis = "";

  if (input.fulfillmentRail === "b2b_roaster_shop") {
    if (input.buyersHaveCdtfa230ResaleCert) {
      coffeeTaxBasis = "Exempt wholesale green coffee for resale (California Resale Certificate CDTFA-230 on file).";
    } else {
      coffeeTaxBasis = "B2B wholesale green coffee pending CDTFA-230 Resale Certificate collection.";
      decisionNeeded = {
        code: "CA_CDTFA230_RESALE_CERT_REQUIRED",
        reason:
          "B2B wholesale green coffee splits in California require a valid CDTFA-230 Resale Certificate on file for each roaster or shop buyer.",
        remedy:
          "Collect and store each buyer's CDTFA-230 Resale Certificate in tax_exemption_certificates before releasing the warehouse split pick ticket.",
        owner: "finance_lead",
      };
    }
  } else {
    coffeeTaxBasis = "Exempt unprepared whole-bean coffee for home consumption (CA RTC § 6359); confirm CDPH repackaging scope.";
    decisionNeeded = {
      code: "CA_DIRECT_CONSUMER_REPACKAGING_REVIEW",
      reason:
        "Direct warehouse-to-consumer micro-lot fulfillment requires verifying CDPH food repackaging permits and California Marketplace Facilitator rules.",
      remedy:
        "Route consumer circles through licensed Roaster/Shop fulfillment (b2b_roaster_shop) or record food-safety & tax counsel sign-off.",
      owner: "salt_cpa_or_counsel",
    };
  }

  const fsma204SplitKdes: Fsma204SplitKde[] = input.splitWeightsGrams.map((w, idx) => ({
    cteType: "transformation_split",
    parentLotId: input.parentLotId,
    childLotCode: `${input.parentLotId}-S${String(idx + 1).padStart(2, "0")}`,
    childNetGrams: Math.trunc(w),
    shareIndex: idx + 1,
  }));

  return {
    parentLotId: input.parentLotId,
    parentNetGrams: parentGrams,
    reservedGrams,
    remainingGrams: parentGrams - reservedGrams,
    splitCount,
    // Real boxes (22, 25, 50 lb) never divide a bag evenly. What is left closes the pool only when it is
    // smaller than the smallest pack on offer, never because one large share was sold.
    poolFilled: splitCount > 0 && parentGrams - reservedGrams < (input.minShareGrams ?? 5000),
    rails: {
      warehouseStorageUsd: storageUsd,
      warehouseHandlingTotalUsd,
      warehouseTotalRevenueUsd,
      warehouseCaTaxUsd: "0.0000",
      coffeeSubtotalUsd,
      coffeeCaTaxUsd: "0.0000",
      coffeeTaxBasis,
      buyerSaasMonthlyFeeUsd: saasBase,
      saasCaTaxUsd,
    },
    fsma204SplitKdes,
    blocked: null,
    decisionNeeded,
    formulaVersion: WAREHOUSE_PREMIER_FORMULA_VERSION,
  };
}
