/**
 * Total Landed Cost, Incoterms 2020 Risk/Cost Matrix & Cash-to-Cash Working Capital Engine.
 *
 * House Rules:
 * - Zero floating-point currency math: all USD amounts computed via BigInt scaled arithmetic (money.ts).
 * - Weights in integer grams.
 * - Explicit working & formulaVersion, actionable (reasonCode, reason, remedy).
 */

import {
  addMoney,
  computePayoutFromGramsAndRate,
  formatScaledToMoney,
  mulMoneyPct,
  parseMoneyToScaled,
  type DecimalString,
} from "./money.ts";

export type Incoterm2020Code =
  | "EXW"
  | "FCA"
  | "FAS"
  | "FOB"
  | "CFR"
  | "CIF"
  | "CPT"
  | "CIP"
  | "DAP"
  | "DPU"
  | "DDP";

export type FreightMode = "OCEAN_FCL" | "OCEAN_LCL" | "AIR_CARGO" | "RAIL_INTERMODAL";
export type MarineInsuranceClause = "ICC_A_ALL_RISK" | "ICC_B_NAMED" | "ICC_C_MINIMAL" | "UNINSURED";
export type DutyRegime = "EVFTA_PREF_0" | "USMCA_PREF_0" | "RCEP_PREF" | "EU_MFN_ROASTED" | "US_MFN_GREEN_0";

export interface IncotermRuleDescriptor {
  code: Incoterm2020Code;
  name: string;
  modeScope: "ANY_MODE" | "SEA_AND_INLAND_WATERWAY";
  riskTransferPoint: string;
  mainCarriagePaidBy: "BUYER" | "SELLER";
  insuranceObligation: "NONE" | "SELLER_ICC_C_MIN" | "SELLER_ICC_A_MIN";
  importCustomsClearedBy: "BUYER" | "SELLER";
  containerAdvisory: string;
}

export const INCOTERMS_2020_MATRIX: Record<Incoterm2020Code, IncotermRuleDescriptor> = {
  EXW: {
    code: "EXW",
    name: "Ex Works",
    modeScope: "ANY_MODE",
    riskTransferPoint: "Seller dry mill / factory gate",
    mainCarriagePaidBy: "BUYER",
    insuranceObligation: "NONE",
    importCustomsClearedBy: "BUYER",
    containerAdvisory: "Avoid for cross-border coffee exports: buyer bears origin export license & loading risk.",
  },
  FCA: {
    code: "FCA",
    name: "Free Carrier",
    modeScope: "ANY_MODE",
    riskTransferPoint: "Origin container yard (CY) / first carrier handover",
    mainCarriagePaidBy: "BUYER",
    insuranceObligation: "NONE",
    importCustomsClearedBy: "BUYER",
    containerAdvisory: "ICC preferred rule for containerized FCL/LCL coffee over FOB; aligns risk transfer with CY handover.",
  },
  FAS: {
    code: "FAS",
    name: "Free Alongside Ship",
    modeScope: "SEA_AND_INLAND_WATERWAY",
    riskTransferPoint: "Alongside vessel at port of shipment",
    mainCarriagePaidBy: "BUYER",
    insuranceObligation: "NONE",
    importCustomsClearedBy: "BUYER",
    containerAdvisory: "Breakbulk/bulk vessel only; do not use for containerized green coffee.",
  },
  FOB: {
    code: "FOB",
    name: "Free On Board",
    modeScope: "SEA_AND_INLAND_WATERWAY",
    riskTransferPoint: "On board vessel at origin port (e.g. Cat Lai)",
    mainCarriagePaidBy: "BUYER",
    insuranceObligation: "NONE",
    importCustomsClearedBy: "BUYER",
    containerAdvisory: "Standard in coffee trade contracts, though ICC recommends FCA for CY containers to eliminate terminal gap risk.",
  },
  CFR: {
    code: "CFR",
    name: "Cost and Freight",
    modeScope: "SEA_AND_INLAND_WATERWAY",
    riskTransferPoint: "On board vessel at origin port (cost transfers at destination port)",
    mainCarriagePaidBy: "SELLER",
    insuranceObligation: "NONE",
    importCustomsClearedBy: "BUYER",
    containerAdvisory: "Buyer carries transit & General Average risk from origin vessel rail; bind ICC-A cargo cover before vessel sails.",
  },
  CIF: {
    code: "CIF",
    name: "Cost, Insurance and Freight",
    modeScope: "SEA_AND_INLAND_WATERWAY",
    riskTransferPoint: "On board vessel at origin port",
    mainCarriagePaidBy: "SELLER",
    insuranceObligation: "SELLER_ICC_C_MIN",
    importCustomsClearedBy: "BUYER",
    containerAdvisory: "CIF default mandates only minimal ICC-C cover (excludes condensation/sweat damage); upgrade contract to ICC-A.",
  },
  CPT: {
    code: "CPT",
    name: "Carriage Paid To",
    modeScope: "ANY_MODE",
    riskTransferPoint: "First carrier handover at origin",
    mainCarriagePaidBy: "SELLER",
    insuranceObligation: "NONE",
    importCustomsClearedBy: "BUYER",
    containerAdvisory: "Use for multimodal rail/air/container corridors when buyer holds own open marine insurance policy.",
  },
  CIP: {
    code: "CIP",
    name: "Carriage and Insurance Paid To",
    modeScope: "ANY_MODE",
    riskTransferPoint: "First carrier handover at origin",
    mainCarriagePaidBy: "SELLER",
    insuranceObligation: "SELLER_ICC_A_MIN",
    importCustomsClearedBy: "BUYER",
    containerAdvisory: "Incoterms 2020 raises CIP default to ICC-A All-Risk at 110% value, protecting specialty green coffee moisture/sweat claims.",
  },
  DAP: {
    code: "DAP",
    name: "Delivered at Place",
    modeScope: "ANY_MODE",
    riskTransferPoint: "Named destination roastery/bonded warehouse (ready to unload)",
    mainCarriagePaidBy: "SELLER",
    insuranceObligation: "NONE",
    importCustomsClearedBy: "BUYER",
    containerAdvisory: "Clean door-delivery model when destination importer holds local EORI/customs broker & EUDR Operator license.",
  },
  DPU: {
    code: "DPU",
    name: "Delivered at Place Unloaded",
    modeScope: "ANY_MODE",
    riskTransferPoint: "Unloaded at destination terminal or bonded warehouse",
    mainCarriagePaidBy: "SELLER",
    insuranceObligation: "NONE",
    importCustomsClearedBy: "BUYER",
    containerAdvisory: "Seller bears unloading risk at destination CFS/warehouse; confirm crane/forklift liability clause.",
  },
  DDP: {
    code: "DDP",
    name: "Delivered Duty Paid",
    modeScope: "ANY_MODE",
    riskTransferPoint: "Destination warehouse cleared for import with duties & VAT paid",
    mainCarriagePaidBy: "SELLER",
    insuranceObligation: "NONE",
    importCustomsClearedBy: "SELLER",
    containerAdvisory: "High compliance friction for non-EU exporters under EUDR/VAT; prefer DAP unless seller has EU/US importer of record.",
  },
};

export interface LandedCostInput {
  shipmentCode: string;
  incoterm: Incoterm2020Code;
  mode: FreightMode;
  netWeightGrams: number; // Integer grams (e.g. 19_200_000 for 19.2 MT 20' FCL)
  volumeCbm?: number; // Cubic meters (used for Air volumetric 6,000 cm3/kg or LCL break-even)
  fobPriceUsdPerLb: DecimalString;
  mainCarriageUsd: DecimalString;
  bunkerAndCafUsd: DecimalString;
  originThcUsd: DecimalString;
  destinationThcUsd: DecimalString;
  euEtsSurchargeUsd?: DecimalString;
  insuranceClause: MarineInsuranceClause;
  dutyRegime: DutyRegime;
  customsBrokerageUsd: DecimalString;
  inlandDrayageUsd: DecimalString;
  warehouseHandlingUsd: DecimalString;
  transitAndDwellDays: number;
  workingCapitalAprPct?: number; // Default 7.5% trade finance APR
}

export interface LandedCostWaterfallRow {
  stage: string;
  key: string;
  usd: DecimalString;
  usdPerLb: DecimalString;
  sharePct: number;
  paidBy: "BUYER" | "SELLER";
}

export interface LandedCostResult {
  shipmentCode: string;
  incoterm: Incoterm2020Code;
  incotermDescriptor: IncotermRuleDescriptor;
  mode: FreightMode;
  netWeightGrams: number;
  chargeableWeightKg: number;
  volumetricTriggered: boolean;
  fobTotalUsd: DecimalString;
  insurancePremiumUsd: DecimalString;
  dutyUsd: DecimalString;
  workingCapitalCarryUsd: DecimalString;
  totalLandedCostUsd: DecimalString;
  landedCostPerLbUsd: DecimalString;
  logisticsUpliftOverFobPct: number;
  waterfall: LandedCostWaterfallRow[];
  generalAverageRisk: boolean;
  reasonCode: string;
  reason: string;
  remedy: string;
  working: {
    formulaVersion: "landed-cost-incoterms2020-v1.0";
    dutyRatePct: string;
    insuranceRatePct: string;
    transitAndDwellDays: number;
    workingCapitalAprPct: number;
    lclToFclBreakEvenCbm: number;
  };
}

const INSURANCE_RATE_PCT: Record<MarineInsuranceClause, string> = {
  ICC_A_ALL_RISK: "0.4800", // 0.48% of 110% CIF value
  ICC_B_NAMED: "0.3200",
  ICC_C_MINIMAL: "0.2000",
  UNINSURED: "0.0000",
};

const DUTY_RATE_PCT: Record<DutyRegime, string> = {
  EVFTA_PREF_0: "0.0000",     // HS 0901.11 green coffee Vietnam -> EU 0%
  USMCA_PREF_0: "0.0000",     // HS 0901.11 0%
  US_MFN_GREEN_0: "0.0000",   // HS 0901.11 US MFN 0%
  RCEP_PREF: "2.5000",        // Blended preferential regional schedule
  EU_MFN_ROASTED: "7.5000",   // HS 0901.21 non-preferential roasted MFN
};

function divideUsdByLbs(usdStr: DecimalString, netWeightGrams: number): DecimalString {
  if (netWeightGrams <= 0) return "0.0000";
  const usdScaled = parseMoneyToScaled(usdStr);
  // usdPerLb = usd / (grams / 453.59237) = usd * 45359237 / (grams * 100000)
  const g = BigInt(Math.trunc(netWeightGrams));
  const num = usdScaled * 45359237n;
  const den = g * 100000n;
  const perLb = (num + den / 2n) / den;
  return formatScaledToMoney(perLb);
}

export function evaluateTotalLandedCost(input: LandedCostInput): LandedCostResult {
  const netWeightGrams = Math.max(1000, Math.trunc(input.netWeightGrams));
  const actualKg = netWeightGrams / 1000;
  const volumeCbm = Math.max(0.1, input.volumeCbm ?? (actualKg / 680)); // green coffee ~680 kg/m3 stowed
  // IATA Air Cargo standard volumetric divisor: 6,000 cm3/kg -> 166.67 kg/cbm
  const airVolumetricKg = Number((volumeCbm * 166.6667).toFixed(2));
  const chargeableWeightKg =
    input.mode === "AIR_CARGO" ? Number(Math.max(actualKg, airVolumetricKg).toFixed(2)) : Number(actualKg.toFixed(2));
  const volumetricTriggered = input.mode === "AIR_CARGO" && airVolumetricKg > actualKg;

  const fobCalc = computePayoutFromGramsAndRate(netWeightGrams, input.fobPriceUsdPerLb);
  const fobTotalUsd = fobCalc.totalUsd;
  const etsUsd = input.euEtsSurchargeUsd ?? "0.0000";
  const freightAndSurchargesUsd = addMoney(
    addMoney(input.mainCarriageUsd, input.bunkerAndCafUsd),
    addMoney(addMoney(input.originThcUsd, input.destinationThcUsd), etsUsd)
  );

  // Insured value = 110% of CFR (FOB + main carriage + bunker + origin THC)
  const cfrBasisUsd = addMoney(
    fobTotalUsd,
    addMoney(input.mainCarriageUsd, addMoney(input.bunkerAndCafUsd, input.originThcUsd))
  );
  const insuredValue110Usd = mulMoneyPct(cfrBasisUsd, "110.0000");
  const insRatePct = INSURANCE_RATE_PCT[input.insuranceClause];
  const insurancePremiumUsd = mulMoneyPct(insuredValue110Usd, insRatePct);

  // Customs valuation basis (CIF in EU/most markets)
  const cifBasisUsd = addMoney(cfrBasisUsd, insurancePremiumUsd);
  const dutyRatePct = DUTY_RATE_PCT[input.dutyRegime];
  const dutyUsd = mulMoneyPct(cifBasisUsd, dutyRatePct);
  const customsAndInlandUsd = addMoney(
    addMoney(dutyUsd, input.customsBrokerageUsd),
    addMoney(input.inlandDrayageUsd, input.warehouseHandlingUsd)
  );

  // Working capital carrying cost over transit + port dwell days
  const apr = Math.max(0, Math.min(35, input.workingCapitalAprPct ?? 7.5));
  const days = Math.max(1, Math.round(input.transitAndDwellDays));
  const carryPctStr = ((apr * days) / 365).toFixed(4);
  const workingCapitalCarryUsd = mulMoneyPct(cifBasisUsd, carryPctStr);

  const totalLandedCostUsd = addMoney(
    addMoney(fobTotalUsd, freightAndSurchargesUsd),
    addMoney(addMoney(insurancePremiumUsd, customsAndInlandUsd), workingCapitalCarryUsd)
  );
  const landedCostPerLbUsd = divideUsdByLbs(totalLandedCostUsd, netWeightGrams);

  const totalScaled = parseMoneyToScaled(totalLandedCostUsd);
  const fobScaled = parseMoneyToScaled(fobTotalUsd);
  const logisticsUpliftOverFobPct =
    fobScaled > 0n ? Number((((Number(totalScaled - fobScaled)) / Number(fobScaled)) * 100).toFixed(2)) : 0;

  const descriptor = INCOTERMS_2020_MATRIX[input.incoterm];
  const sellerPaysMain = descriptor.mainCarriagePaidBy === "SELLER";
  const sellerPaysImport = descriptor.importCustomsClearedBy === "SELLER";

  const makeRow = (stage: string, key: string, usd: DecimalString, paidBy: "BUYER" | "SELLER"): LandedCostWaterfallRow => {
    const rowScaled = parseMoneyToScaled(usd);
    const sharePct = totalScaled > 0n ? Number(((Number(rowScaled) / Number(totalScaled)) * 100).toFixed(2)) : 0;
    return {
      stage,
      key,
      usd,
      usdPerLb: divideUsdByLbs(usd, netWeightGrams),
      sharePct,
      paidBy,
    };
  };

  const waterfall: LandedCostWaterfallRow[] = [
    makeRow("Origin FOB Coffee", "fob", fobTotalUsd, "BUYER"),
    makeRow("Main Freight + BAF/CAF", "freight", addMoney(input.mainCarriageUsd, input.bunkerAndCafUsd), sellerPaysMain ? "SELLER" : "BUYER"),
    makeRow("Origin/Dest THC + EU ETS", "thc_ets", addMoney(addMoney(input.originThcUsd, input.destinationThcUsd), etsUsd), sellerPaysMain ? "SELLER" : "BUYER"),
    makeRow(`Marine Insurance (${input.insuranceClause})`, "insurance", insurancePremiumUsd, descriptor.insuranceObligation === "NONE" ? "BUYER" : "SELLER"),
    makeRow("Customs Duty & Brokerage", "customs", addMoney(dutyUsd, input.customsBrokerageUsd), sellerPaysImport ? "SELLER" : "BUYER"),
    makeRow("Drayage & Bonded Handling", "inland", addMoney(input.inlandDrayageUsd, input.warehouseHandlingUsd), sellerPaysImport ? "SELLER" : "BUYER"),
    makeRow(`Working Capital Carry (${days}d @ ${apr}%)`, "carry", workingCapitalCarryUsd, "BUYER"),
  ];

  const generalAverageRisk =
    input.insuranceClause === "UNINSURED" || input.insuranceClause === "ICC_C_MINIMAL";
  const fobContainerMismatch = input.incoterm === "FOB" && (input.mode === "OCEAN_FCL" || input.mode === "OCEAN_LCL");

  let reasonCode = "LANDED_COST_OPTIMAL";
  let reason = `Total landed cost is $${totalLandedCostUsd} ($${landedCostPerLbUsd}/lb; +${logisticsUpliftOverFobPct}% over FOB) under ${input.incoterm} 2020.`;
  let remedy = "Lock freight rate validity & marine certificate before vessel cut-off.";

  if (generalAverageRisk) {
    reasonCode = "INSURANCE_COVERAGE_GAP_GENERAL_AVERAGE";
    reason = `${input.insuranceClause} leaves specialty green coffee exposed to container sweat/condensation and maritime General Average contributions.`;
    remedy = "Upgrade cargo policy to Institute Cargo Clauses (A) All-Risk at 110% CIF value (or switch Incoterm to CIP 2020).";
  } else if (input.mode === "OCEAN_LCL" && volumeCbm >= 15) {
    reasonCode = "LCL_TO_FCL_CROSSOVER_EXCEEDED";
    reason = `Stowed volume ${volumeCbm.toFixed(1)} CBM exceeds the 15 CBM LCL/FCL economic crossover threshold and adds CFS co-loading damage risk.`;
    remedy = "Convert booking to a dedicated 20' FCL container with GrainPro hermetic liners to lower per-kg freight and eliminate co-loading contamination.";
  } else if (fobContainerMismatch) {
    reasonCode = "INCOTERMS_FOB_CONTAINER_ADVISORY";
    reason = `FOB transfers risk at the vessel rail while containerized cargo enters carrier custody earlier at the CY terminal.`;
    remedy = "Consider FCA (Origin CY) with an on-board B/L clause under Incoterms 2020 to close the CY-to-rail insurance gap.";
  }

  return {
    shipmentCode: input.shipmentCode,
    incoterm: input.incoterm,
    incotermDescriptor: descriptor,
    mode: input.mode,
    netWeightGrams,
    chargeableWeightKg,
    volumetricTriggered,
    fobTotalUsd,
    insurancePremiumUsd,
    dutyUsd,
    workingCapitalCarryUsd,
    totalLandedCostUsd,
    landedCostPerLbUsd,
    logisticsUpliftOverFobPct,
    waterfall,
    generalAverageRisk,
    reasonCode,
    reason,
    remedy,
    working: {
      formulaVersion: "landed-cost-incoterms2020-v1.0",
      dutyRatePct,
      insuranceRatePct: insRatePct,
      transitAndDwellDays: days,
      workingCapitalAprPct: apr,
      lclToFclBreakEvenCbm: 15,
    },
  };
}
