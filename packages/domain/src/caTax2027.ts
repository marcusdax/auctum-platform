/**
 * Deterministic California 2027 SaaS Regulatory & Tax Engine.
 *
 * Implements operative rules for:
 * - California SB 122 (Stats. 2026, Ch. 23) & OAL-approved CDTFA Emergency Regulations
 *   (Regs. 1502.2, 1600, 1600.1, 1600.2, 1600.3; amended 1502, 1507, 1699.6, 1802),
 *   operative 2027-01-01 through 2029-01-02 unless readopted or superseded by permanent rules.
 * - California Automatic Renewal Law (ARL, AB 2863, Bus. & Prof. Code §§ 17600-17606).
 *
 * Follows AUCTUM House Rules:
 * - #1 Decimal string money (numeric(14,4)) via ./money.ts (zero floating-point money math).
 * - #4 Actionable blocked states ({ code, reason, remedy }).
 * - #5 Stored formulaVersion & inputs alongside outputs.
 * - #6 DecisionNeeded records for CPA / tax-counsel sign-off over silent assumptions.
 * - #8 Deterministic rules decide; models advise.
 */
import {
  addMoney,
  compareMoney,
  formatScaledToMoney,
  mulMoneyPct,
  parseMoneyToScaled,
  subMoney,
  type DecimalString,
} from "./money.ts";

export const CA_SB122_FORMULA_VERSION = "ca-sb122-emergency-2027.1" as const;

export const CA_SB122_METADATA = {
  statute: "CA SB 122 (Stats. 2026, Ch. 23)",
  oalApprovalDate: "2026-12-10",
  emergencyOperativeDate: "2027-01-01",
  emergencyExpiresDate: "2029-01-02",
  adoptedRegulations: ["1502.2", "1600", "1600.1", "1600.2", "1600.3"] as const,
  amendedRegulations: ["1502", "1507", "1699.6", "1802"] as const,
  economicNexusThresholdUsd: "500000.0000" as DecimalString,
  economicNexusWarningUsd: "400000.0000" as DecimalString,
  directPayThresholdUsd: "5000000.0000" as DecimalString,
  stateBaseRatePct: "7.2500" as DecimalString,
  cautionNote:
    "Emergency regulations expire 2029-01-02 unless readopted or replaced by permanent rulemaking; final tax positions require licensed California SALT CPA/counsel sign-off.",
} as const;

export interface ActionableBlock {
  code: string;
  reason: string;
  remedy: string;
}

export interface DecisionNeededRecord {
  code: string;
  reason: string;
  remedy: string;
  owner: "salt_cpa_or_counsel" | "finance_lead" | "platform_admin";
}

export type SourcingTier =
  | "billing"
  | "shipping_delivery"
  | "payment_instrument_mailing"
  | "mailing"
  | "out_of_state_safe_harbor"
  | "none";

export interface CaAddressInput {
  billingState?: string | null;
  shippingDeliveryState?: string | null;
  paymentInstrumentState?: string | null;
  mailingState?: string | null;
  outOfStateSafeHarborCert?: boolean;
}

export interface CaSourcingResult {
  inCalifornia: boolean;
  matchedTier: SourcingTier;
  resolvedState: string | null;
  safeHarborApplied: boolean;
  useTaxNotice: string | null;
  formulaVersion: typeof CA_SB122_FORMULA_VERSION;
}

function normState(s?: string | null): string | null {
  if (!s) return null;
  const trimmed = s.trim().toUpperCase();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * CDTFA Reg. 1600 strict billing-address-first sourcing hierarchy for remote/electronic digital products:
 * 1) billing -> 2) shipping/delivery -> 3) payment-instrument mailing -> 4) mailing -> outside CA.
 * Out-of-State Use Safe Harbor certificate relieves seller collection when certified solely for use outside CA.
 */
export function resolveCaSourcing(addresses: CaAddressInput): CaSourcingResult {
  if (addresses.outOfStateSafeHarborCert) {
    return {
      inCalifornia: false,
      matchedTier: "out_of_state_safe_harbor",
      resolvedState: null,
      safeHarborApplied: true,
      useTaxNotice:
        "Seller relieved under CDTFA Out-of-State Use Safe Harbor certificate; subsequent use in California creates a purchaser use tax obligation.",
      formulaVersion: CA_SB122_FORMULA_VERSION,
    };
  }

  const ordered: [SourcingTier, string | null][] = [
    ["billing", normState(addresses.billingState)],
    ["shipping_delivery", normState(addresses.shippingDeliveryState)],
    ["payment_instrument_mailing", normState(addresses.paymentInstrumentState)],
    ["mailing", normState(addresses.mailingState)],
  ];

  for (const [tier, state] of ordered) {
    if (state !== null) {
      return {
        inCalifornia: state === "CA",
        matchedTier: tier,
        resolvedState: state,
        safeHarborApplied: false,
        useTaxNotice: null,
        formulaVersion: CA_SB122_FORMULA_VERSION,
      };
    }
  }

  return {
    inCalifornia: false,
    matchedTier: "none",
    resolvedState: null,
    safeHarborApplied: false,
    useTaxNotice: null,
    formulaVersion: CA_SB122_FORMULA_VERSION,
  };
}

export type AuctumLineItemType =
  | "saas_subscription"
  | "custom_software_reg1502_2"
  | "digital_infrastructure"
  | "separately_stated_support"
  | "trade_facilitation_fee"
  | "physical_coffee_samples"
  | "bundled_cupper_pro";

export type TaxabilityStatus = "taxable" | "exempt" | "mixed_review_needed";

export interface SkuTaxabilityResult {
  planCode: string;
  lineItemType: AuctumLineItemType;
  status: TaxabilityStatus;
  statutoryBasis: string;
  decisionNeeded: DecisionNeededRecord | null;
  formulaVersion: typeof CA_SB122_FORMULA_VERSION;
}

const FREE_PLAN_CODES = new Set(["farmer_free", "consumer_free", "collector_free"]);

export function classifySkuTaxability(
  planCode: string,
  lineItemType: AuctumLineItemType,
): SkuTaxabilityResult {
  if (FREE_PLAN_CODES.has(planCode)) {
    return {
      planCode,
      lineItemType,
      status: "exempt",
      statutoryBasis: "No consideration ($0 free-forever tier); outside California sales and use tax.",
      decisionNeeded: null,
      formulaVersion: CA_SB122_FORMULA_VERSION,
    };
  }

  switch (lineItemType) {
    case "saas_subscription":
      return {
        planCode,
        lineItemType,
        status: "taxable",
        statutoryBasis:
          "CA SB 122 & CDTFA Emergency Reg. 1600: prewritten software accessed remotely (including AI-enabled SaaS) is taxable beginning 2027-01-01.",
        decisionNeeded: null,
        formulaVersion: CA_SB122_FORMULA_VERSION,
      };
    case "custom_software_reg1502_2":
      return {
        planCode,
        lineItemType,
        status: "exempt",
        statutoryBasis:
          "CA SB 122 exclusion & CDTFA Emergency Reg. 1502.2: custom computer software prepared to the special order of a single customer is exempt when separately stated.",
        decisionNeeded: null,
        formulaVersion: CA_SB122_FORMULA_VERSION,
      };
    case "digital_infrastructure":
      return {
        planCode,
        lineItemType,
        status: "exempt",
        statutoryBasis:
          "CA SB 122 exclusion: cloud digital infrastructure allowing customers to create, deploy, and manage applications is excluded when separately stated.",
        decisionNeeded: null,
        formulaVersion: CA_SB122_FORMULA_VERSION,
      };
    case "separately_stated_support":
      return {
        planCode,
        lineItemType,
        status: "exempt",
        statutoryBasis:
          "CDTFA Amended Reg. 1502 & Reg. 1600: separately stated optional human support, onboarding, and consulting services are nontaxable.",
        decisionNeeded: null,
        formulaVersion: CA_SB122_FORMULA_VERSION,
      };
    case "trade_facilitation_fee":
      return {
        planCode,
        lineItemType,
        status: "exempt",
        statutoryBasis:
          "Non-software commercial trade-facilitation fee; must be invoiced separately from SaaS subscriptions to avoid bundled digital-product treatment.",
        decisionNeeded: null,
        formulaVersion: CA_SB122_FORMULA_VERSION,
      };
    case "physical_coffee_samples":
      return {
        planCode,
        lineItemType,
        status: "exempt",
        statutoryBasis:
          "CA RTC § 6359: unprepared coffee beans/samples for home consumption are exempt food products when separately stated from software.",
        decisionNeeded: null,
        formulaVersion: CA_SB122_FORMULA_VERSION,
      };
    case "bundled_cupper_pro":
      return {
        planCode,
        lineItemType,
        status: "mixed_review_needed",
        statutoryBasis:
          "Bundled SKU mixes taxable SaaS tools with exempt physical coffee sample packages (RTC § 6359); single-price bundling risks taxing the entire $19.00/mo charge.",
        decisionNeeded: {
          code: "CA_MIXED_BUNDLE_UNBUNDLING_REQUIRED",
          reason:
            "Cupper Pro bundles physical coffee sample packages with SaaS features under one line item, creating avoidable California sales tax leakage.",
          remedy:
            "Unbundle Cupper Pro on invoices into separately stated software access and exempt physical coffee samples, or obtain CPA sign-off on a tax-inclusive allocation.",
          owner: "salt_cpa_or_counsel",
        },
        formulaVersion: CA_SB122_FORMULA_VERSION,
      };
  }
}

export interface CaNexusInput {
  effectiveDate: string; // YYYY-MM-DD
  ytdCaSaasReceiptsUsd: DecimalString;
  priorYearCaSaasReceiptsUsd: DecimalString;
  /** Third-party seller coffee GMV processed via Stripe Connect direct charges (excluded from AUCTUM sales numerator). */
  directChargeSellerGmvUsd: DecimalString;
  hasPhysicalPresence: boolean;
  hasCaPaidAffiliates: boolean;
}

export interface CaNexusResult {
  hasNexus: boolean;
  saasTaxableByDate: boolean;
  saasTaxCollectionRequired: boolean;
  alertLevel: "clear" | "approaching_80pct" | "crossed";
  measuredReceiptsUsd: DecimalString;
  excludedDirectChargeGmvUsd: DecimalString;
  decisionNeeded: DecisionNeededRecord | null;
  formulaVersion: typeof CA_SB122_FORMULA_VERSION;
}

/**
 * Decouples California nexus from SaaS taxability (AB 147 / RTC § 6203 + SB 122).
 * Excludes third-party seller direct-charge coffee GMV where each connected seller is Merchant of Record.
 */
export function evaluateCaNexus(input: CaNexusInput): CaNexusResult {
  const saasTaxableByDate = input.effectiveDate >= CA_SB122_METADATA.emergencyOperativeDate;
  const maxReceipts =
    compareMoney(input.ytdCaSaasReceiptsUsd, input.priorYearCaSaasReceiptsUsd) >= 0
      ? input.ytdCaSaasReceiptsUsd
      : input.priorYearCaSaasReceiptsUsd;

  const crossedEconomic = compareMoney(maxReceipts, CA_SB122_METADATA.economicNexusThresholdUsd) > 0;
  const approachingEconomic =
    !crossedEconomic && compareMoney(maxReceipts, CA_SB122_METADATA.economicNexusWarningUsd) >= 0;

  const hasNexus = input.hasPhysicalPresence || crossedEconomic;
  const saasTaxCollectionRequired = hasNexus && saasTaxableByDate;

  let alertLevel: CaNexusResult["alertLevel"] = "clear";
  if (hasNexus) alertLevel = "crossed";
  else if (approachingEconomic) alertLevel = "approaching_80pct";

  let decisionNeeded: DecisionNeededRecord | null = null;
  if (input.hasCaPaidAffiliates && !hasNexus) {
    decisionNeeded = {
      code: "CA_AFFILIATE_NEXUS_CPA_REVIEW",
      reason:
        "Paid California referral partners (partner_referrals) can independently trigger physical or click-through nexus below the $500,000 economic threshold.",
      remedy:
        "Obtain California SALT CPA determination on affiliate nexus before enabling M4 billing or compensating California referral partners.",
      owner: "salt_cpa_or_counsel",
    };
  } else if (approachingEconomic) {
    decisionNeeded = {
      code: "CA_NEXUS_APPROACHING_THRESHOLD",
      reason: `California-sourced AUCTUM receipts (${maxReceipts} USD) reached at least 80% of the $500,000 economic nexus threshold.`,
      remedy:
        "Prepare CDTFA seller's permit registration, enable STRIPE_TAX_ENABLED readiness check, and schedule 7-30 day customer tax notices.",
      owner: "finance_lead",
    };
  }

  return {
    hasNexus,
    saasTaxableByDate,
    saasTaxCollectionRequired,
    alertLevel,
    measuredReceiptsUsd: formatScaledToMoney(parseMoneyToScaled(maxReceipts)),
    excludedDirectChargeGmvUsd: formatScaledToMoney(parseMoneyToScaled(input.directChargeSellerGmvUsd)),
    decisionNeeded,
    formulaVersion: CA_SB122_FORMULA_VERSION,
  };
}

export interface DirectPayInput {
  calendarYear: number;
  purchaserEntityId: string;
  ytdTaxableSalesUsd: DecimalString;
  priorYearTaxableSalesUsd: DecimalString;
  currentTransactionUsd: DecimalString;
  hasDirectPayCert: boolean;
  hasCdtfaWaiver: boolean;
}

export interface DirectPayResult {
  purchaserEntityId: string;
  projectedYtdTaxableSalesUsd: DecimalString;
  thresholdExceeded: boolean;
  sellerCollectsTax: boolean;
  blocked: ActionableBlock | null;
  formulaVersion: typeof CA_SB122_FORMULA_VERSION;
}

/**
 * CDTFA Emergency Reg. 1600.1 — $5,000,000 Single-Purchaser Mandatory Direct-Pay Regime.
 * - Measured per distinct legal entity (never aggregated across common ownership).
 * - In 2027: measured against current calendar year; in 2028-2031: current or prior calendar year.
 * - Relief begins with the ENTIRE transaction that causes the $5M threshold to be exceeded.
 */
export function evaluateDirectPayThreshold(input: DirectPayInput): DirectPayResult {
  const projectedYtd = addMoney(input.ytdTaxableSalesUsd, input.currentTransactionUsd);
  const exceedsCurrent = compareMoney(projectedYtd, CA_SB122_METADATA.directPayThresholdUsd) > 0;
  const exceedsPrior =
    input.calendarYear >= 2028 &&
    compareMoney(input.priorYearTaxableSalesUsd, CA_SB122_METADATA.directPayThresholdUsd) > 0;

  const thresholdExceeded = exceedsCurrent || exceedsPrior;

  if (!thresholdExceeded) {
    return {
      purchaserEntityId: input.purchaserEntityId,
      projectedYtdTaxableSalesUsd: projectedYtd,
      thresholdExceeded: false,
      sellerCollectsTax: true,
      blocked: null,
      formulaVersion: CA_SB122_FORMULA_VERSION,
    };
  }

  if (input.hasCdtfaWaiver) {
    return {
      purchaserEntityId: input.purchaserEntityId,
      projectedYtdTaxableSalesUsd: projectedYtd,
      thresholdExceeded: true,
      sellerCollectsTax: true,
      blocked: null,
      formulaVersion: CA_SB122_FORMULA_VERSION,
    };
  }

  if (!input.hasDirectPayCert) {
    return {
      purchaserEntityId: input.purchaserEntityId,
      projectedYtdTaxableSalesUsd: projectedYtd,
      thresholdExceeded: true,
      sellerCollectsTax: false,
      blocked: {
        code: "CA_DIRECT_PAY_CERT_REQUIRED",
        reason: `Purchaser ${input.purchaserEntityId} exceeds California's $5,000,000 SB 122 direct-pay threshold (Reg. 1600.1) on this transaction, shifting tax remittance to the purchaser.`,
        remedy:
          "Collect a California Use Tax Direct Payment Exemption Certificate (or verified CDTFA waiver) from the purchaser before releasing this invoice.",
      },
      formulaVersion: CA_SB122_FORMULA_VERSION,
    };
  }

  return {
    purchaserEntityId: input.purchaserEntityId,
    projectedYtdTaxableSalesUsd: projectedYtd,
    thresholdExceeded: true,
    sellerCollectsTax: false,
    blocked: null,
    formulaVersion: CA_SB122_FORMULA_VERSION,
  };
}

export type MpuCertInput =
  | { mode: "percentage"; caAllocationPct: DecimalString }
  | { mode: "locations"; caLocations: number; totalLocations: number };

export interface MpuAllocationResult {
  caAllocationPct: DecimalString;
  caTaxableUsd: DecimalString;
  outOfStateExemptUsd: DecimalString;
  formulaVersion: typeof CA_SB122_FORMULA_VERSION;
}

/**
 * CDTFA Emergency Reg. 1600.2 — Multi-Point-Use (MPU) allocation.
 * Uses exact BigInt scaled decimal arithmetic (no floating-point rounding drift).
 */
export function applyMpuAllocation(
  taxableAmountUsd: DecimalString,
  cert: MpuCertInput,
): MpuAllocationResult {
  let pctStr: DecimalString;
  if (cert.mode === "percentage") {
    const p = parseMoneyToScaled(cert.caAllocationPct);
    if (p < 0n || p > 1000000n) {
      throw new Error(`MPU allocation percentage must be between 0 and 100; received ${cert.caAllocationPct}`);
    }
    pctStr = formatScaledToMoney(p);
  } else {
    const caLoc = Math.trunc(cert.caLocations);
    const totalLoc = Math.trunc(cert.totalLocations);
    if (totalLoc <= 0 || caLoc < 0 || caLoc > totalLoc) {
      throw new Error(`Invalid MPU locations: caLocations=${cert.caLocations}, totalLocations=${cert.totalLocations}`);
    }
    // pct_scaled = round_half_up(caLoc * 100 * 10000 / totalLoc)
    const num = BigInt(caLoc) * 1000000n;
    const den = BigInt(totalLoc);
    const pctScaled = (num + den / 2n) / den;
    pctStr = formatScaledToMoney(pctScaled);
  }

  const caTaxableUsd = mulMoneyPct(taxableAmountUsd, pctStr);
  const outOfStateExemptUsd = subMoney(taxableAmountUsd, caTaxableUsd);

  return {
    caAllocationPct: pctStr,
    caTaxableUsd,
    outOfStateExemptUsd,
    formulaVersion: CA_SB122_FORMULA_VERSION,
  };
}

export interface MultiYearStraddleInput {
  contractAcceptedDate: string; // YYYY-MM-DD
  accessGrantedDate: string; // YYYY-MM-DD
  isRenewal: boolean;
}

export interface MultiYearStraddleResult {
  taxableUnderSb122: boolean;
  basis: string;
  formulaVersion: typeof CA_SB122_FORMULA_VERSION;
}

/**
 * CDTFA Reg. 1600 multi-year contract straddle rule:
 * Fixed pre-2027 contracts accepted and granting access before 2027-01-01 may remain outside SB 122
 * for the initial term; renewals or access granted on/after 2027-01-01 are taxable.
 */
export function evaluateMultiYearStraddle(input: MultiYearStraddleInput): MultiYearStraddleResult {
  const opDate = CA_SB122_METADATA.emergencyOperativeDate;
  if (input.isRenewal) {
    return {
      taxableUnderSb122: input.accessGrantedDate >= opDate,
      basis: "Renewals granting software access on or after 2027-01-01 are taxable under CDTFA Reg. 1600.",
      formulaVersion: CA_SB122_FORMULA_VERSION,
    };
  }
  const preOperative = input.contractAcceptedDate < opDate && input.accessGrantedDate < opDate;
  return {
    taxableUnderSb122: !preOperative,
    basis: preOperative
      ? "Contract accepted and software access granted prior to 2027-01-01; outside SB 122 for initial non-renewed term (subject to CPA verification)."
      : "Contract acceptance or software access grant occurs on or after 2027-01-01; subject to California SB 122.",
    formulaVersion: CA_SB122_FORMULA_VERSION,
  };
}

export interface ArlConsentInput {
  planCode: string;
  separateAffirmativeConsent: boolean;
  disclosureVersion: string;
  acceptedAtIso: string;
  terminatedAtIso?: string | null;
}

export interface ArlConsentResult {
  valid: boolean;
  retainUntilDate: string | null;
  blocked: ActionableBlock | null;
  formulaVersion: "ca-arl-ab2863-v1";
}

/**
 * California Automatic Renewal Law (AB 2863, Bus. & Prof. Code §§ 17600-17606):
 * Requires separate express affirmative consent before charging paid auto-renewing plans,
 * retained for at least 3 years from consent or 1 year after contract termination (whichever is later).
 */
export function validateArlConsent(input: ArlConsentInput): ArlConsentResult {
  if (FREE_PLAN_CODES.has(input.planCode)) {
    return { valid: true, retainUntilDate: null, blocked: null, formulaVersion: "ca-arl-ab2863-v1" };
  }

  const acceptedMs = Date.parse(input.acceptedAtIso);
  if (!input.separateAffirmativeConsent || !input.disclosureVersion.trim() || !Number.isFinite(acceptedMs)) {
    return {
      valid: false,
      retainUntilDate: null,
      blocked: {
        code: "CA_ARL_CONSENT_REQUIRED",
        reason:
          "California Automatic Renewal Law (AB 2863) requires separate express affirmative consent to recurring billing terms prior to checkout.",
        remedy:
          "Display clear renewal cadence, price, and 1-click cancellation terms and capture explicit affirmative consent before creating a Stripe Checkout session.",
      },
      formulaVersion: "ca-arl-ab2863-v1",
    };
  }

  const acceptedDate = new Date(acceptedMs);
  const threeYears = new Date(acceptedDate.getTime());
  threeYears.setUTCFullYear(threeYears.getUTCFullYear() + 3);

  let retainDate = threeYears;
  if (input.terminatedAtIso) {
    const termMs = Date.parse(input.terminatedAtIso);
    if (Number.isFinite(termMs)) {
      const oneYearPostTerm = new Date(termMs);
      oneYearPostTerm.setUTCFullYear(oneYearPostTerm.getUTCFullYear() + 1);
      if (oneYearPostTerm > retainDate) retainDate = oneYearPostTerm;
    }
  }

  return {
    valid: true,
    retainUntilDate: retainDate.toISOString().slice(0, 10),
    blocked: null,
    formulaVersion: "ca-arl-ab2863-v1",
  };
}

export interface CaQuoteLineItem {
  planCode: string;
  lineItemType: AuctumLineItemType;
  amountUsd: DecimalString;
}

export interface CaTransactionQuoteInput {
  effectiveDate: string;
  purchaserEntityId: string;
  addresses: CaAddressInput;
  caCombinedRatePct: DecimalString;
  pricingMode: "tax_exclusive" | "tax_inclusive";
  nexus: CaNexusInput;
  directPay: Omit<DirectPayInput, "currentTransactionUsd">;
  mpuCert?: MpuCertInput | null;
  straddle?: MultiYearStraddleInput | null;
  lineItems: CaQuoteLineItem[];
}

export interface CaTransactionQuoteResult {
  subtotalUsd: DecimalString;
  taxableBaseUsd: DecimalString;
  exemptBaseUsd: DecimalString;
  caTaxUsd: DecimalString;
  customerTotalUsd: DecimalString;
  netRevenueUsd: DecimalString;
  sourcing: CaSourcingResult;
  nexus: CaNexusResult;
  directPay: DirectPayResult;
  blocked: ActionableBlock | null;
  decisionsNeeded: DecisionNeededRecord[];
  formulaVersion: typeof CA_SB122_FORMULA_VERSION;
}

/**
 * End-to-end deterministic California 2027 quote engine combining sourcing, nexus,
 * straddle transition, unbundled SKU classification, MPU allocation, $5M direct-pay shift,
 * and tax-exclusive vs. tax-inclusive net revenue math.
 */
export function quoteCaTransaction(input: CaTransactionQuoteInput): CaTransactionQuoteResult {
  const sourcing = resolveCaSourcing(input.addresses);
  const nexus = evaluateCaNexus(input.nexus);
  const straddle = input.straddle ? evaluateMultiYearStraddle(input.straddle) : null;

  const decisionsNeeded: DecisionNeededRecord[] = [];
  if (nexus.decisionNeeded) decisionsNeeded.push(nexus.decisionNeeded);

  let subtotalUsd: DecimalString = "0.0000";
  let rawTaxableUsd: DecimalString = "0.0000";
  let rawExemptUsd: DecimalString = "0.0000";

  for (const item of input.lineItems) {
    subtotalUsd = addMoney(subtotalUsd, item.amountUsd);
    const cls = classifySkuTaxability(item.planCode, item.lineItemType);
    if (cls.decisionNeeded) decisionsNeeded.push(cls.decisionNeeded);
    if (cls.status === "exempt") {
      rawExemptUsd = addMoney(rawExemptUsd, item.amountUsd);
    } else {
      // Conservative default: mixed_review_needed is counted in taxable exposure until unbundled
      rawTaxableUsd = addMoney(rawTaxableUsd, item.amountUsd);
    }
  }

  let effectiveTaxableBaseUsd: DecimalString = "0.0000";
  const inScopeForCaTax =
    sourcing.inCalifornia &&
    nexus.saasTaxCollectionRequired &&
    (straddle ? straddle.taxableUnderSb122 : true);

  if (inScopeForCaTax && compareMoney(rawTaxableUsd, "0.0000") > 0) {
    if (input.mpuCert) {
      const mpu = applyMpuAllocation(rawTaxableUsd, input.mpuCert);
      effectiveTaxableBaseUsd = mpu.caTaxableUsd;
    } else {
      effectiveTaxableBaseUsd = rawTaxableUsd;
    }
  }

  const directPay = evaluateDirectPayThreshold({
    ...input.directPay,
    currentTransactionUsd: effectiveTaxableBaseUsd,
  });

  const exemptBaseUsd = subMoney(subtotalUsd, effectiveTaxableBaseUsd);

  let caTaxUsd: DecimalString = "0.0000";
  let customerTotalUsd: DecimalString = subtotalUsd;
  let netRevenueUsd: DecimalString = subtotalUsd;

  if (inScopeForCaTax && directPay.sellerCollectsTax && compareMoney(effectiveTaxableBaseUsd, "0.0000") > 0) {
    if (input.pricingMode === "tax_exclusive") {
      caTaxUsd = mulMoneyPct(effectiveTaxableBaseUsd, input.caCombinedRatePct);
      customerTotalUsd = addMoney(subtotalUsd, caTaxUsd);
      netRevenueUsd = subtotalUsd;
    } else {
      // Tax-inclusive absorption: tax = base - base / (1 + rate/100)
      const baseScaled = parseMoneyToScaled(effectiveTaxableBaseUsd);
      const rateScaled = parseMoneyToScaled(input.caCombinedRatePct);
      const denom = 1000000n + rateScaled; // (100 + rate) * 10000
      const num = baseScaled * 1000000n;
      const netTaxableScaled = (num + denom / 2n) / denom;
      const taxScaled = baseScaled - netTaxableScaled;
      caTaxUsd = formatScaledToMoney(taxScaled);
      customerTotalUsd = subtotalUsd;
      netRevenueUsd = subMoney(subtotalUsd, caTaxUsd);
    }
  }

  return {
    subtotalUsd,
    taxableBaseUsd: effectiveTaxableBaseUsd,
    exemptBaseUsd,
    caTaxUsd,
    customerTotalUsd,
    netRevenueUsd,
    sourcing,
    nexus,
    directPay,
    blocked: directPay.blocked,
    decisionsNeeded,
    formulaVersion: CA_SB122_FORMULA_VERSION,
  };
}
