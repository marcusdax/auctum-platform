import { compareMoney, parseMoneyToScaled, formatScaledToMoney } from "./money.ts";

export type ExceptionTier = 1 | 2 | 3;

export type ExceptionStatus =
  | "OPEN"
  | "BLIND_PANEL_REQUIRED"
  | "QUARANTINE_HOLD"
  | "DISPOSED_RELEASED"
  | "DISPOSED_SORT_CLEAN"
  | "DISPOSED_DISCOUNT_ESCROW"
  | "DISPOSED_REJECT_RETURN";

export type DispositionAction =
  | "RELEASE"
  | "SORT_CLEAN"
  | "DISCOUNT_ESCROW"
  | "REJECT_RETURN";

export interface CustodyExceptionItem {
  id: string;
  tenantId: string;
  lotId: string;
  supplierCode: string;
  tier: ExceptionTier;
  code: string;
  title: string;
  summary: string;
  detectedByActorId: string;
  detectedAt: string;
  status: ExceptionStatus;
  slaDeadlineAt: string;
  blindSampleRef: string | null;
  reviewedByActorId: string | null;
  reviewedAt: string | null;
  dispositionAction: DispositionAction | null;
  reason: string | null;
  remedy: string | null;
  clientMutationId: string | null;
}

export interface SupplierScorecardRecord {
  supplierCode: string;
  tenantId: string;
  totalLots: number;
  tier1Count: number;
  tier2Count: number;
  tier3Count: number;
  inspectionFrequencyPct: 10 | 50 | 100;
  holdForPanelRequired: boolean;
  lastIncidentAt: string | null;
}

export interface ExceptionDispositionCheckResult {
  allowed: boolean;
  nextStatus: ExceptionStatus;
  code: string;
  reason: string;
  remedy: string;
}

export function classifyExceptionTier(code: string): ExceptionTier {
  const upper = code.toUpperCase();
  if (
    upper.includes("SEAL") ||
    upper.includes("OVERLAP") ||
    upper.includes("FRAUD") ||
    upper.includes("DEFOREST") ||
    upper.includes("TAMPER")
  ) {
    return 3;
  }
  if (
    upper.includes("MOISTURE") ||
    upper.includes("WEIGHT") ||
    upper.includes("NADE") ||
    upper.includes("OCR") ||
    upper.includes("OTA") ||
    upper.includes("FLOOR")
  ) {
    return 2;
  }
  return 1;
}

export function mapDispositionToStatus(action: DispositionAction): ExceptionStatus {
  switch (action) {
    case "RELEASE":
      return "DISPOSED_RELEASED";
    case "SORT_CLEAN":
      return "DISPOSED_SORT_CLEAN";
    case "DISCOUNT_ESCROW":
      return "DISPOSED_DISCOUNT_ESCROW";
    case "REJECT_RETURN":
      return "DISPOSED_REJECT_RETURN";
  }
}

/**
 * Deterministic 3-Tier Exception Disposition Gate:
 * 1. Detecting/at-fault actor cannot self-dispose an exception (Segregation of Duties).
 * 2. Tier 2 & Tier 3 exceptions require a sealed blind retained-sample reference
 *    for any release or escrow discount, plus Tier 3 RELEASE is blocked unless
 *    explicitly overridden after panel sort/re-verification.
 * 3. Every disposition requires documented reason + remedy strings (>= 8 chars).
 */
export function evaluateExceptionDisposition(input: {
  exception: CustodyExceptionItem;
  reviewerActorId: string;
  action: DispositionAction;
  reason: string;
  remedy: string;
  blindSampleRef?: string | null;
}): ExceptionDispositionCheckResult {
  const reviewer = input.reviewerActorId.trim();
  const reason = input.reason.trim();
  const remedy = input.remedy.trim();
  const sampleRef = (input.blindSampleRef ?? input.exception.blindSampleRef ?? "").trim();

  if (!reviewer) {
    return {
      allowed: false,
      nextStatus: input.exception.status,
      code: "REVIEWER_REQUIRED",
      reason: "Disposition blocked: reviewerActorId is missing.",
      remedy: "Sign in or specify an independent steward reviewer ID before closing an exception.",
    };
  }

  if (reviewer.toLowerCase() === input.exception.detectedByActorId.trim().toLowerCase()) {
    return {
      allowed: false,
      nextStatus: input.exception.status,
      code: "SEGREGATED_REVIEWER_REQUIRED",
      reason: `Actor "${reviewer}" detected or submitted this record and cannot close their own Tier ${input.exception.tier} exception.`,
      remedy: "Route disposition to an independent Steward Lead or Q-Grader Panel Lead.",
    };
  }

  if (reason.length < 8 || remedy.length < 8) {
    return {
      allowed: false,
      nextStatus: input.exception.status,
      code: "DISPOSITION_EVIDENCE_REQUIRED",
      reason: "Every exception disposition requires an explicit documented reason and corrective remedy (>= 8 characters).",
      remedy: "Enter both the verified finding reason and corrective remedy before sealing.",
    };
  }

  if (input.exception.tier >= 2 && !sampleRef) {
    return {
      allowed: false,
      nextStatus: "BLIND_PANEL_REQUIRED",
      code: "BLIND_RETAINED_SAMPLE_REQUIRED",
      reason: `Tier ${input.exception.tier} exception requires a blind 350g/60kg retained cold-chain sample pull reference before disposition.`,
      remedy: "Log a blind retained sample pull in /v1/retained-samples and attach its sample code.",
    };
  }

  if (input.exception.tier === 3 && input.action === "RELEASE" && !sampleRef.startsWith("BLIND-")) {
    return {
      allowed: false,
      nextStatus: "QUARANTINE_HOLD",
      code: "TIER3_BLIND_CLEARANCE_REQUIRED",
      reason: "Tier 3 chain/seal/overlap exceptions require a verified BLIND-* panel clearance reference before release.",
      remedy: "Select SORT_CLEAN or REJECT_RETURN, or attach a verified BLIND-* arbitration clearance ID.",
    };
  }

  return {
    allowed: true,
    nextStatus: mapDispositionToStatus(input.action),
    code: "DISPOSITION_SEALED",
    reason,
    remedy,
  };
}

/**
 * Adaptive Supplier Scorecard:
 * Escalates receiving inspection sampling rate automatically as Tier 2/3 incidents accumulate.
 */
export function computeAdaptiveSupplierScorecard(input: {
  supplierCode: string;
  tenantId: string;
  totalLots: number;
  exceptions: CustodyExceptionItem[];
}): SupplierScorecardRecord {
  const supplierRows = input.exceptions.filter((e) => e.supplierCode === input.supplierCode);
  const tier1Count = supplierRows.filter((e) => e.tier === 1).length;
  const tier2Count = supplierRows.filter((e) => e.tier === 2).length;
  const tier3Count = supplierRows.filter((e) => e.tier === 3).length;

  const inspectionFrequencyPct: 10 | 50 | 100 =
    tier3Count >= 1 || tier2Count >= 2 ? 100 : tier2Count === 1 || tier1Count >= 2 ? 50 : 10;

  const sortedDates = supplierRows
    .map((e) => e.detectedAt)
    .sort((a, b) => Date.parse(b) - Date.parse(a));

  return {
    supplierCode: input.supplierCode,
    tenantId: input.tenantId,
    totalLots: Math.max(1, input.totalLots),
    tier1Count,
    tier2Count,
    tier3Count,
    inspectionFrequencyPct,
    holdForPanelRequired: inspectionFrequencyPct === 100,
    lastIncidentAt: sortedDates[0] ?? null,
  };
}

export interface TradeCorridorCompliance {
  corridorId: string;
  originHub: string;
  importHub: string;
  hsCodes: string[];
  regulatoryFramework: string;
  tariffAndDutyNote: string;
  mandatoryDocuments: string[];
  legalComplianceRule: string;
}

export const GLOBAL_HUB_COMPLIANCE_MATRIX: TradeCorridorCompliance[] = [
  {
    corridorId: "VN-EU-DE",
    originHub: "Đắk Lắk & Lâm Đồng (Vietnam)",
    importHub: "Hamburg / Bremen (Germany · EU)",
    hsCodes: ["0901.11", "0901.21", "2101.11"],
    regulatoryFramework: "EUDR Reg. 2023/1115 (am. 2025/2650) + EU-Vietnam FTA (EVFTA) + LkSG/CSDDD",
    tariffAndDutyNote: "EVFTA 0% preferential duty for green & roasted HS 0901 and soluble HS 2101.11 with REX self-certification.",
    mandatoryDocuments: [
      "TRACES-NT Due Diligence Statement (DDS) with 6-decimal WGS84 polygons (>4 ha)",
      "REX Statement on Origin (EUR.1 / invoice declaration >= EUR 6,000)",
      "Sentinel-2 pre-Dec 31 2020 canopy baseline + Phytosanitary Cert",
      "2.6:1 green-bean equivalent mass-balance ledger for HS 2101.11 (Dec 30 2027)",
    ],
    legalComplianceRule: "Strict documented origin & zero-deforestation proof; no blended untraced lots.",
  },
  {
    corridorId: "VN-CH",
    originHub: "Central Highlands (Vietnam)",
    importHub: "Zurich / Basel (Switzerland)",
    hsCodes: ["0901.11", "0901.21"],
    regulatoryFramework: "Swiss EFTA-VN Free Trade Alignment + EU Transit Equivalence + Swiss Fair-Supply Due Diligence",
    tariffAndDutyNote: "Duty-free green specialty corridor under Swiss-EFTA proof of origin + customs transit bond.",
    mandatoryDocuments: [
      "EUDR-equivalent WGS84 parcel GeoJSON & pre-2020 deforestation-free dossier",
      "Swiss Customs T1/T2 transit manifest + sealed container ISO 6346 weighbridge ticket",
      "SCA / CQI Q-Grader certificate & Ring 2 Sealed Offer Proof",
    ],
    legalComplianceRule: "Full documented chain of custody preserved across EU port transshipment.",
  },
  {
    corridorId: "CO-US",
    originHub: "Huila & Cauca (Colombia)",
    importHub: "Newark / Oakland / Houston (USA)",
    hsCodes: ["0901.11", "0901.21"],
    regulatoryFramework: "US-Colombia TPA + FDA FSMA Section 204 Traceability + Prior Notice + CBP Form 7501",
    tariffAndDutyNote: "0% MFN/TPA green coffee tariff; documented FSMA Key Data Elements (KDE) per lot.",
    mandatoryDocuments: [
      "FDA Food Facility Registration & Prior Notice confirmation number",
      "FSMA Critical Tracking Event (CTE) lot code & cooling/moisture log (<= 12.5%)",
      "FNC Export Certificate & Phytosanitary inspection release",
    ],
    legalComplianceRule: "Documented lot-level KDE/CTE recall readiness within 24 hours for FDA audit.",
  },
  {
    corridorId: "BR-IT",
    originHub: "Sul de Minas & Cerrado (Brazil)",
    importHub: "Trieste / Genoa (Italy · EU)",
    hsCodes: ["0901.11", "0901.12"],
    regulatoryFramework: "EUDR Art. 9 CAR/SICAR Polygon Verification + Italian Customs + Espresso Sensory Protocol",
    tariffAndDutyNote: "0% MFN EU green unroasted duty (HS 0901.11); strict CAR boundary de-duplication.",
    mandatoryDocuments: [
      "CAR/INCRA polygon boundary with zero deforestation overlap post-31 Dec 2020",
      "CECAFÉ Phytosanitary & MAPA quality grading certificate",
      "OTA / Mycotoxin analytical COA (< 5 ppb for roasted, aw <= 0.60 green)",
    ],
    legalComplianceRule: "Verified state-registry geolocation cross-checked against Network Register overlap index.",
  },
  {
    corridorId: "VN-CN",
    originHub: "Đắk Lắk & Gia Lai (Vietnam)",
    importHub: "Shanghai / Kunming / Shenzhen (China)",
    hsCodes: ["0901.11", "2101.11"],
    regulatoryFramework: "GACC Decrees 248 & 249 (CIFER Exporter Registration) + ACFTA Form E + GB Food Safety",
    tariffAndDutyNote: "ACFTA Form E preferential duty (0–5% by tariff line) requires registered wet/dry mill CIFER code.",
    mandatoryDocuments: [
      "GACC CIFER 18-digit overseas manufacturer registration number on inner/outer packs",
      "ASEAN-China FTA Form E Certificate of Origin",
      "CIQ Phytosanitary & Moisture/Mold Certificate (aw <= 0.60)",
    ],
    legalComplianceRule: "Strictly documented mill CIFER registration before vessel departure.",
  },
];

export interface CanephoraRtdEconomicsInput {
  greenUsdPerLb: string;
  cupScore: number;
  roastLossPct: number;
  extractionYieldPct: number;
  brewStrengthTdsPct: number;
  canVolumeMl: number;
  packagingAndRetortUsd: string;
  wholesaleCanPriceUsd: string;
}

export interface CanephoraRtdEconomicsResult {
  floorCompliant: boolean;
  greenCostPerRoastedKgUsd: string;
  beansGramsPerCan: number;
  coffeeInputCostPerCanUsd: string;
  totalUnitCogsUsd: string;
  grossMarginUsd: string;
  grossMarginPct: number;
}

/**
 * Deterministic CANEPHORA Fine Robusta RTD cold-brew / nitro can unit economics
 * using exact decimal arithmetic (numeric(14,4)) and integer-gram dosages.
 */
export function computeCanephoraRtdEconomics(input: CanephoraRtdEconomicsInput): CanephoraRtdEconomicsResult {
  const floorCompliant = input.cupScore >= 80
    ? compareMoney(input.greenUsdPerLb, "3.0000") >= 0
    : true;

  // Convert green $/lb to green $/kg (* 2.20462)
  const greenScaled = parseMoneyToScaled(input.greenUsdPerLb);
  const greenPerKgScaled = (greenScaled * 220462n + 50000n) / 100000n;
  const yieldFactorBp = BigInt(Math.max(5000, Math.round((100 - input.roastLossPct) * 100)));
  const greenPerRoastedKgScaled = (greenPerKgScaled * 10000n + yieldFactorBp / 2n) / yieldFactorBp;

  // Coffee grams per can = (canMl * tdsPct / eyPct)
  const tds = Math.max(0.8, input.brewStrengthTdsPct);
  const ey = Math.max(12, input.extractionYieldPct);
  const beansGramsPerCan = Math.max(1, Math.round((input.canVolumeMl * tds) / ey));

  const coffeePerCanScaled = (greenPerRoastedKgScaled * BigInt(beansGramsPerCan) + 500n) / 1000n;
  const packScaled = parseMoneyToScaled(input.packagingAndRetortUsd);
  const totalCogsScaled = coffeePerCanScaled + packScaled;
  const wholesaleScaled = parseMoneyToScaled(input.wholesaleCanPriceUsd);
  const marginScaled = wholesaleScaled - totalCogsScaled;

  const grossMarginPct = wholesaleScaled > 0n
    ? Number(((Number(marginScaled) / Number(wholesaleScaled)) * 100).toFixed(1))
    : 0;

  return {
    floorCompliant,
    greenCostPerRoastedKgUsd: formatScaledToMoney(greenPerRoastedKgScaled),
    beansGramsPerCan,
    coffeeInputCostPerCanUsd: formatScaledToMoney(coffeePerCanScaled),
    totalUnitCogsUsd: formatScaledToMoney(totalCogsScaled),
    grossMarginUsd: formatScaledToMoney(marginScaled),
    grossMarginPct,
  };
}
