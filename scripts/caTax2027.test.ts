/**
 * Deterministic California 2027 SaaS Compliance Engine tests (SB 122 / CDTFA Emergency
 * Regs. 1502.2, 1600-1600.3, CA ARL AB 2863, and unbundled SKU P&L quotes).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CA_SB122_FORMULA_VERSION,
  CA_SB122_METADATA,
  applyMpuAllocation,
  classifySkuTaxability,
  evaluateCaNexus,
  evaluateDirectPayThreshold,
  evaluateMultiYearStraddle,
  quoteCaTransaction,
  resolveCaSourcing,
  validateArlConsent,
} from "../packages/domain/src/caTax2027.ts";

test("CDTFA Reg. 1600 sourcing enforces strict billing-address-first hierarchy and out-of-state safe harbor", () => {
  // Billing in CA overrides out-of-state shipping/delivery
  const caBilling = resolveCaSourcing({
    billingState: "CA",
    shippingDeliveryState: "OR",
    paymentInstrumentState: "OR",
    mailingState: "OR",
  });
  assert.equal(caBilling.inCalifornia, true);
  assert.equal(caBilling.matchedTier, "billing");
  assert.equal(caBilling.safeHarborApplied, false);

  // Billing outside CA wins even if delivery address is in CA
  const nonCaBilling = resolveCaSourcing({
    billingState: "NY",
    shippingDeliveryState: "CA",
  });
  assert.equal(nonCaBilling.inCalifornia, false);
  assert.equal(nonCaBilling.matchedTier, "billing");

  // Falls back strictly: shipping_delivery -> payment_instrument_mailing -> mailing -> out_of_state
  const fallbackPayment = resolveCaSourcing({
    paymentInstrumentState: "CA",
    mailingState: "TX",
  });
  assert.equal(fallbackPayment.inCalifornia, true);
  assert.equal(fallbackPayment.matchedTier, "payment_instrument_mailing");

  const noneKnown = resolveCaSourcing({});
  assert.equal(noneKnown.inCalifornia, false);
  assert.equal(noneKnown.matchedTier, "none");

  // Out-of-State Use Safe Harbor certificate relieves seller collection even with CA billing
  const safeHarbor = resolveCaSourcing({
    billingState: "CA",
    outOfStateSafeHarborCert: true,
  });
  assert.equal(safeHarbor.inCalifornia, false);
  assert.equal(safeHarbor.safeHarborApplied, true);
});

test("SKU taxability separates taxable SaaS from exempt unbundled items and flags bundled Cupper Pro", () => {
  assert.equal(classifySkuTaxability("farmer_free", "saas_subscription").status, "exempt");
  assert.equal(classifySkuTaxability("roaster_business", "saas_subscription").status, "taxable");
  assert.equal(classifySkuTaxability("steward_masternex_enterprise", "custom_software_reg1502_2").status, "exempt");
  assert.equal(classifySkuTaxability("steward_masternex_enterprise", "digital_infrastructure").status, "exempt");
  assert.equal(classifySkuTaxability("steward_import_house", "separately_stated_support").status, "exempt");
  assert.equal(classifySkuTaxability("steward_import_house", "trade_facilitation_fee").status, "exempt");
  assert.equal(classifySkuTaxability("cupper_pro", "physical_coffee_samples").status, "exempt");

  // Bundled Cupper Pro (SaaS + coffee samples) raises DecisionNeeded rather than silently taxing exempt food
  const bundled = classifySkuTaxability("cupper_pro", "bundled_cupper_pro");
  assert.equal(bundled.status, "mixed_review_needed");
  assert.equal(bundled.decisionNeeded?.code, "CA_MIXED_BUNDLE_UNBUNDLING_REQUIRED");
  assert.ok(bundled.decisionNeeded?.remedy.length);
});

test("nexus evaluation decouples nexus from SB 122 taxability, enforces $500k threshold, and excludes direct-charge GMV", () => {
  // Pre-2027: crossing $500k creates nexus, NOT SaaS taxability
  const pre2027 = evaluateCaNexus({
    effectiveDate: "2026-12-31",
    ytdCaSaasReceiptsUsd: "525000.0000",
    priorYearCaSaasReceiptsUsd: "0.0000",
    directChargeSellerGmvUsd: "2000000.0000",
    hasPhysicalPresence: false,
    hasCaPaidAffiliates: false,
  });
  assert.equal(pre2027.hasNexus, true);
  assert.equal(pre2027.saasTaxCollectionRequired, false);

  // 2027 remote seller below $400k (even with $2M direct-charge seller GMV) has no nexus
  const belowThreshold = evaluateCaNexus({
    effectiveDate: "2027-04-01",
    ytdCaSaasReceiptsUsd: "180000.0000",
    priorYearCaSaasReceiptsUsd: "0.0000",
    directChargeSellerGmvUsd: "2000000.0000",
    hasPhysicalPresence: false,
    hasCaPaidAffiliates: false,
  });
  assert.equal(belowThreshold.hasNexus, false);
  assert.equal(belowThreshold.saasTaxCollectionRequired, false);
  assert.equal(belowThreshold.alertLevel, "clear");

  // 80% early warning at $420k
  const warning = evaluateCaNexus({
    effectiveDate: "2027-06-01",
    ytdCaSaasReceiptsUsd: "420000.0000",
    priorYearCaSaasReceiptsUsd: "0.0000",
    directChargeSellerGmvUsd: "0.0000",
    hasPhysicalPresence: false,
    hasCaPaidAffiliates: false,
  });
  assert.equal(warning.hasNexus, false);
  assert.equal(warning.alertLevel, "approaching_80pct");
  assert.equal(warning.decisionNeeded?.code, "CA_NEXUS_APPROACHING_THRESHOLD");

  // Crossing $500k in 2027 requires collection
  const crossed = evaluateCaNexus({
    effectiveDate: "2027-09-01",
    ytdCaSaasReceiptsUsd: "500001.0000",
    priorYearCaSaasReceiptsUsd: "0.0000",
    directChargeSellerGmvUsd: "0.0000",
    hasPhysicalPresence: false,
    hasCaPaidAffiliates: false,
  });
  assert.equal(crossed.hasNexus, true);
  assert.equal(crossed.saasTaxCollectionRequired, true);
  assert.equal(crossed.alertLevel, "crossed");

  // Physical presence triggers collection on Day 1 regardless of receipts
  const physical = evaluateCaNexus({
    effectiveDate: "2027-04-01",
    ytdCaSaasReceiptsUsd: "1000.0000",
    priorYearCaSaasReceiptsUsd: "0.0000",
    directChargeSellerGmvUsd: "0.0000",
    hasPhysicalPresence: true,
    hasCaPaidAffiliates: false,
  });
  assert.equal(physical.hasNexus, true);
  assert.equal(physical.saasTaxCollectionRequired, true);

  // Paid CA affiliates raise DecisionNeeded for CPA review
  const affiliates = evaluateCaNexus({
    effectiveDate: "2027-04-01",
    ytdCaSaasReceiptsUsd: "50000.0000",
    priorYearCaSaasReceiptsUsd: "0.0000",
    directChargeSellerGmvUsd: "0.0000",
    hasPhysicalPresence: false,
    hasCaPaidAffiliates: true,
  });
  assert.equal(affiliates.decisionNeeded?.code, "CA_AFFILIATE_NEXUS_CPA_REVIEW");
});

test("CDTFA Reg. 1600.1 $5M single-purchaser direct-pay shift triggers on the entire crossing transaction", () => {
  // Below $5M -> seller collects
  const below = evaluateDirectPayThreshold({
    calendarYear: 2027,
    purchaserEntityId: "entity-roaster-a",
    ytdTaxableSalesUsd: "4800000.0000",
    priorYearTaxableSalesUsd: "0.0000",
    currentTransactionUsd: "100000.0000",
    hasDirectPayCert: false,
    hasCdtfaWaiver: false,
  });
  assert.equal(below.thresholdExceeded, false);
  assert.equal(below.sellerCollectsTax, true);

  // Crossing $5M without cert or waiver -> blocked with actionable code/reason/remedy
  const crossedNoCert = evaluateDirectPayThreshold({
    calendarYear: 2027,
    purchaserEntityId: "entity-roaster-a",
    ytdTaxableSalesUsd: "4950000.0000",
    priorYearTaxableSalesUsd: "0.0000",
    currentTransactionUsd: "100000.0000",
    hasDirectPayCert: false,
    hasCdtfaWaiver: false,
  });
  assert.equal(crossedNoCert.thresholdExceeded, true);
  assert.equal(crossedNoCert.sellerCollectsTax, false);
  assert.equal(crossedNoCert.blocked?.code, "CA_DIRECT_PAY_CERT_REQUIRED");

  // Crossing $5M with valid direct-pay exemption cert -> seller relieved cleanly on entire transaction
  const crossedWithCert = evaluateDirectPayThreshold({
    calendarYear: 2027,
    purchaserEntityId: "entity-roaster-a",
    ytdTaxableSalesUsd: "4950000.0000",
    priorYearTaxableSalesUsd: "0.0000",
    currentTransactionUsd: "100000.0000",
    hasDirectPayCert: true,
    hasCdtfaWaiver: false,
  });
  assert.equal(crossedWithCert.thresholdExceeded, true);
  assert.equal(crossedWithCert.sellerCollectsTax, false);
  assert.equal(crossedWithCert.blocked, null);

  // With CDTFA waiver -> seller continues collecting
  const withWaiver = evaluateDirectPayThreshold({
    calendarYear: 2027,
    purchaserEntityId: "entity-roaster-a",
    ytdTaxableSalesUsd: "5100000.0000",
    priorYearTaxableSalesUsd: "0.0000",
    currentTransactionUsd: "24000.0000",
    hasDirectPayCert: false,
    hasCdtfaWaiver: true,
  });
  assert.equal(withWaiver.sellerCollectsTax, true);
  assert.equal(withWaiver.blocked, null);

  // In 2028+, prior-year > $5M also triggers direct-pay shift
  const priorYear2028 = evaluateDirectPayThreshold({
    calendarYear: 2028,
    purchaserEntityId: "entity-roaster-a",
    ytdTaxableSalesUsd: "0.0000",
    priorYearTaxableSalesUsd: "5200000.0000",
    currentTransactionUsd: "24000.0000",
    hasDirectPayCert: true,
    hasCdtfaWaiver: false,
  });
  assert.equal(priorYear2028.thresholdExceeded, true);
  assert.equal(priorYear2028.sellerCollectsTax, false);
});

test("CDTFA Reg. 1600.2 MPU allocation computes exact decimal-string splits by percentage or location count", () => {
  // Explicit 40% CA allocation on $1,499.0000 Steward Import House
  const byPct = applyMpuAllocation("1499.0000", { mode: "percentage", caAllocationPct: "40.0000" });
  assert.equal(byPct.caTaxableUsd, "599.6000");
  assert.equal(byPct.outOfStateExemptUsd, "899.4000");
  assert.equal(byPct.formulaVersion, CA_SB122_FORMULA_VERSION);

  // Shop Scale: 2 of 5 cafes in California (40%) on $1,745.0000
  const byLoc = applyMpuAllocation("1745.0000", { mode: "locations", caLocations: 2, totalLocations: 5 });
  assert.equal(byLoc.caAllocationPct, "40.0000");
  assert.equal(byLoc.caTaxableUsd, "698.0000");
  assert.equal(byLoc.outOfStateExemptUsd, "1047.0000");
});

test("CDTFA Reg. 1600 multi-year straddle treats pre-2027 granted access as exempt and post-2027 renewals as taxable", () => {
  const pre2027 = evaluateMultiYearStraddle({
    contractAcceptedDate: "2026-12-28",
    accessGrantedDate: "2026-12-30",
    isRenewal: false,
  });
  assert.equal(pre2027.taxableUnderSb122, false);

  const renewal2027 = evaluateMultiYearStraddle({
    contractAcceptedDate: "2026-12-28",
    accessGrantedDate: "2027-04-01",
    isRenewal: true,
  });
  assert.equal(renewal2027.taxableUnderSb122, true);

  const m4Launch = evaluateMultiYearStraddle({
    contractAcceptedDate: "2027-04-01",
    accessGrantedDate: "2027-04-01",
    isRenewal: false,
  });
  assert.equal(m4Launch.taxableUnderSb122, true);
});

test("California ARL (AB 2863) validates separate affirmative consent and computes 3-year retention floor", () => {
  const missing = validateArlConsent({
    planCode: "cupper_pro",
    separateAffirmativeConsent: false,
    disclosureVersion: "2027-ca-arl-v1",
    acceptedAtIso: "2027-04-01T12:00:00Z",
  });
  assert.equal(missing.valid, false);
  assert.equal(missing.blocked?.code, "CA_ARL_CONSENT_REQUIRED");

  const valid = validateArlConsent({
    planCode: "cupper_pro",
    separateAffirmativeConsent: true,
    disclosureVersion: "2027-04-01-v1",
    acceptedAtIso: "2027-04-01T12:00:00Z",
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.retainUntilDate, "2030-04-01");
  assert.equal(valid.blocked, null);

  // Free tier requires no ARL consent
  const freePlan = validateArlConsent({
    planCode: "farmer_free",
    separateAffirmativeConsent: false,
    disclosureVersion: "",
    acceptedAtIso: "",
  });
  assert.equal(freePlan.valid, true);
});

test("quoteCaTransaction computes unbundled enterprise quote with MPU and LA 10.75% rate using decimal strings", () => {
  const quote = quoteCaTransaction({
    effectiveDate: "2027-04-01",
    purchaserEntityId: "la-import-house-01",
    addresses: { billingState: "CA" },
    caCombinedRatePct: "10.7500",
    pricingMode: "tax_exclusive",
    nexus: {
      effectiveDate: "2027-04-01",
      ytdCaSaasReceiptsUsd: "600000.0000",
      priorYearCaSaasReceiptsUsd: "0.0000",
      directChargeSellerGmvUsd: "0.0000",
      hasPhysicalPresence: false,
      hasCaPaidAffiliates: false,
    },
    directPay: {
      calendarYear: 2027,
      purchaserEntityId: "la-import-house-01",
      ytdTaxableSalesUsd: "20000.0000",
      priorYearTaxableSalesUsd: "0.0000",
      hasDirectPayCert: false,
      hasCdtfaWaiver: false,
    },
    mpuCert: { mode: "percentage", caAllocationPct: "50.0000" },
    lineItems: [
      { planCode: "steward_masternex_enterprise", lineItemType: "saas_subscription", amountUsd: "1000.0000" },
      { planCode: "steward_masternex_enterprise", lineItemType: "digital_infrastructure", amountUsd: "500.0000" },
      { planCode: "steward_masternex_enterprise", lineItemType: "separately_stated_support", amountUsd: "500.0000" },
    ],
  });

  // Only $1,000 SaaS is taxable; 50% MPU -> $500 taxable base; 10.75% tax = $53.7500
  assert.equal(quote.subtotalUsd, "2000.0000");
  assert.equal(quote.taxableBaseUsd, "500.0000");
  assert.equal(quote.exemptBaseUsd, "1500.0000");
  assert.equal(quote.caTaxUsd, "53.7500");
  assert.equal(quote.customerTotalUsd, "2053.7500");
  assert.equal(quote.netRevenueUsd, "2000.0000");
  assert.equal(quote.formulaVersion, CA_SB122_FORMULA_VERSION);
  assert.equal(CA_SB122_METADATA.emergencyExpiresDate, "2029-01-02");
});

test("CA 2027 migration, rollback, checkout, release gates, Legal.tsx, and playbook are wired cleanly", async () => {
  const { existsSync, readFileSync } = await import("node:fs");
  const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

  const mig = read("supabase/migrations/20261243000000_ca_2027_compliance_ledgers.sql");
  assert.ok(mig.includes("enable row level security"));
  assert.ok(mig.includes("billing_arl_consents"));
  assert.ok(mig.includes("tax_exemption_certificates"));
  assert.ok(mig.includes("ca_nexus_and_threshold_ledger"));
  assert.ok(mig.includes("numeric(14,4)"));
  assert.ok(mig.includes("us_ca_sb122_salt"));
  assert.ok(mig.includes("us_ca_arl_ab2863"));
  assert.ok(mig.includes("us_ca_cppa_2027"));
  assert.ok(existsSync(new URL("../supabase/migrations/rollbacks/20261243000000_ca_2027_compliance_ledgers.rollback.sql", import.meta.url)));

  const checkout = read("supabase/functions/create-checkout-session/index.ts");
  assert.ok(checkout.includes('billing_address_collection: "required"'));
  assert.ok(checkout.includes('STRIPE_TAX_ENABLED'));
  assert.ok(checkout.includes('billing_arl_consents'));
  assert.ok(checkout.includes('CA_ARL_CONSENT_REQUIRED'));

  const compliance = read("src/lib/operationalCompliance.ts");
  assert.ok(compliance.includes("us_ca_sb122_salt"));
  assert.ok(compliance.includes("us_ca_arl_ab2863"));
  assert.ok(compliance.includes("us_ca_cppa_2027"));

  const legal = read("src/pages/Legal.tsx");
  assert.ok(legal.includes("CALIFORNIA 2027 TAXES (SB 122)"));
  assert.ok(legal.includes("AB 2863"));
  assert.ok(legal.includes("CALIFORNIA CPPA 2027"));

  const playbook = read("docs/california-2027-saas-playbook.md");
  assert.ok(playbook.includes("CDTFA"));
  assert.ok(playbook.includes("Reg. 1600.1"));
  assert.ok(playbook.includes("Reg. 1600.2"));
});

