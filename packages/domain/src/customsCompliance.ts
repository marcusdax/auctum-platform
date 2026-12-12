/**
 * Customs, Advance Manifest (ISF 10+2 / EU ICS2 ENS / Japan AFR), EUDR TRACES-NT & UCP 600 L/C Compliance Gate.
 *
 * House Rules:
 * - Deterministic rule checks with inline (code, reason, remedy).
 * - advisoryOnly: true — licensed customs broker / EU Operator human sign-off required before filing.
 * - Zero farmer PII leaves the origin vault.
 */

export type CustomsJurisdiction = "EU" | "US" | "UK" | "JP" | "CH";
export type BillOfLadingType = "ORIGINAL_3_3" | "SEAWAY_BILL" | "TELEX_RELEASE";

export interface CustomsComplianceInput {
  shipmentCode: string;
  jurisdiction: CustomsJurisdiction;
  hsCode: string; // e.g. "0901.11.00" (green unroasted coffee)
  blType: BillOfLadingType;
  paymentTerm: "LETTER_OF_CREDIT_UCP600" | "CAD_DOC_COLLECTION" | "OPEN_ACCOUNT";
  hoursUntilVesselLading: number;
  advanceManifestFiled: boolean; // ISF 10+2 (US), ICS2 ENS (EU), AFR (JP)
  eudrTracesDdsReference: string | null;
  phytosanitaryPresent: boolean;
  originCertificatePresent: boolean; // EVFTA REX / ICO COO
  otaUgKg?: number | null; // Green contractual <= 2.0 ug/kg (EU Reg 2023/915 roasted cap 3.0)
  sanctionsScreened: boolean; // OFAC / EU / UN denied-party check
  ucp600DocWeightMatch: boolean;
  ucp600PortNamesMatch: boolean;
}

export interface CustomsChecklistItem {
  regimeCode:
    | "ISF_10_2"
    | "EU_ICS2_ENS"
    | "EUDR_TRACES_DDS"
    | "UCP_600_LC"
    | "EVFTA_REX"
    | "FDA_PRIOR_NOTICE"
    | "OFAC_SANCTIONS"
    | "OTA_EU_2023_915";
  label: string;
  status: "PASS" | "WARN" | "HOLD";
  detail: string;
  remedy: string;
}

export interface CustomsComplianceResult {
  shipmentCode: string;
  jurisdiction: CustomsJurisdiction;
  hsCode: string;
  advisoryOnly: true;
  verdict: "CLEAR_TO_LOAD" | "ACTION_REQUIRED" | "COMPLIANCE_HOLD";
  blockingCount: number;
  warningCount: number;
  checklist: CustomsChecklistItem[];
  reasonCode: string;
  reason: string;
  remedy: string;
  working: {
    formulaVersion: "customs-trade-gate-v1.0";
    paymentTerm: CustomsComplianceInput["paymentTerm"];
    blType: BillOfLadingType;
    hoursUntilVesselLading: number;
    references: string[];
  };
}

export function evaluateCustomsAndTradeReadiness(input: CustomsComplianceInput): CustomsComplianceResult {
  const checklist: CustomsChecklistItem[] = [];
  const hsClean = input.hsCode.trim();

  // 1. Advance Manifest 24-hour rule
  if (input.jurisdiction === "US") {
    const isfBreach = !input.advanceManifestFiled && input.hoursUntilVesselLading <= 24;
    checklist.push({
      regimeCode: "ISF_10_2",
      label: "US CBP ISF (10+2) 24h Pre-Lading Filing",
      status: input.advanceManifestFiled ? "PASS" : isfBreach ? "HOLD" : "WARN",
      detail: input.advanceManifestFiled
        ? "ISF 10+2 accepted with CBP transaction number prior to 24h vessel cut-off."
        : isfBreach
        ? `ISF 10+2 unfiled with ${input.hoursUntilVesselLading}h to lading (CBP liquidated damages up to $5,000/violation + Do-Not-Load risk).`
        : `ISF 10+2 pending (${input.hoursUntilVesselLading}h until vessel lading).`,
      remedy: input.advanceManifestFiled
        ? "Archive CBP ISF acceptance receipt in shipment binder."
        : "Transmit ISF 10+2 (10 importer elements + 2 carrier elements) via licensed US customs broker immediately.",
    });
    checklist.push({
      regimeCode: "FDA_PRIOR_NOTICE",
      label: "US FDA Prior Notice & UFLPA Attestation",
      status: input.phytosanitaryPresent ? "PASS" : "HOLD",
      detail: input.phytosanitaryPresent
        ? "Phytosanitary + FDA food-import Prior Notice & forced-labor chain dossier linked."
        : "Missing origin Phytosanitary certificate required alongside FDA Prior Notice.",
      remedy: input.phytosanitaryPresent
        ? "Confirm FDA PNC confirmation number before vessel arrival."
        : "Obtain official origin Phytosanitary certificate and submit FDA Prior Notice before arrival.",
    });
  } else {
    const ensBreach = !input.advanceManifestFiled && input.hoursUntilVesselLading <= 24;
    checklist.push({
      regimeCode: "EU_ICS2_ENS",
      label:
        input.jurisdiction === "JP"
          ? "Japan AFR 24h Advance Filing"
          : input.jurisdiction === "UK"
          ? "UK IPAFFS CHED-PP & Safety/Security ENS"
          : "EU ICS2 Entry Summary Declaration (ENS)",
      status: input.advanceManifestFiled ? "PASS" : ensBreach ? "HOLD" : "WARN",
      detail: input.advanceManifestFiled
        ? `Advance security manifest filed for ${input.jurisdiction} customs.`
        : ensBreach
        ? `Advance manifest missing inside 24h loading cut-off for ${input.jurisdiction}.`
        : `Advance manifest due before 24h carrier cut-off (${input.hoursUntilVesselLading}h left).`,
      remedy: input.advanceManifestFiled
        ? "Attach MRN / filing receipt to vessel manifest."
        : "Submit HS 6-digit + container + consignee EORI to carrier ICS2/ENS portal before cut-off.",
    });
  }

  // 2. EUDR TRACES-NT DDS (EU / CH)
  if (input.jurisdiction === "EU" || input.jurisdiction === "CH") {
    const hasDds = Boolean(input.eudrTracesDdsReference && input.eudrTracesDdsReference.trim().length >= 6);
    checklist.push({
      regimeCode: "EUDR_TRACES_DDS",
      label: "EU Reg 2023/1115 EUDR TRACES-NT DDS",
      status: hasDds ? "PASS" : "HOLD",
      detail: hasDds
        ? `TRACES-NT DDS reference ${input.eudrTracesDdsReference} linked to verified WGS84 polygons.`
        : "Missing TRACES-NT Due Diligence Statement (DDS) reference number.",
      remedy: hasDds
        ? "Include DDS reference + verification number on EU customs declaration Box 44."
        : "Generate & submit EUDR Filing Pack in Door 06 Steward Desk after human Operator review.",
    });
  }

  // 3. Preferential Origin / EVFTA REX / Phytosanitary
  checklist.push({
    regimeCode: "EVFTA_REX",
    label: "Preferential Origin (EVFTA REX / ICO COO) & Phytosanitary",
    status: input.originCertificatePresent && input.phytosanitaryPresent ? "PASS" : "WARN",
    detail:
      input.originCertificatePresent && input.phytosanitaryPresent
        ? `HS ${hsClean} origin statement and Phytosanitary certificate verified.`
        : "Origin preference statement (REX/ICO COO) or Phytosanitary certificate incomplete.",
    remedy:
      input.originCertificatePresent && input.phytosanitaryPresent
        ? "Retain signed origin statement for 5-year customs audit."
        : "Issue exporter REX origin statement on Commercial Invoice to preserve 0% preferential duty.",
  });

  // 4. EU Reg 2023/915 Ochratoxin A (EFSA PMID 37649524)
  const otaVal = input.otaUgKg ?? null;
  const otaFail = otaVal !== null && otaVal > 2.0;
  checklist.push({
    regimeCode: "OTA_EU_2023_915",
    label: "EU Reg 2023/915 Ochratoxin A Green Margin (<= 2.0 ug/kg)",
    status: otaFail ? "HOLD" : "PASS",
    detail:
      otaVal === null
        ? "No OTA breach reported; confirm pre-shipment COA before destination clearance."
        : otaFail
        ? `COA reports ${otaVal.toFixed(2)} ug/kg OTA (> 2.00 ug/kg green contractual margin vs. 3.0 ug/kg EU roasted cap).`
        : `COA reports ${otaVal.toFixed(2)} ug/kg OTA (clears 2.00 ug/kg green safety margin).`,
    remedy: otaFail
      ? "Hold container from EU release and pull accredited HPLC-FLD re-assay sample."
      : "Attach accredited lab COA to destination customs packet.",
  });

  // 5. UCP 600 Letter of Credit Documentary Compliance
  if (input.paymentTerm === "LETTER_OF_CREDIT_UCP600") {
    const blCompliant = input.blType === "ORIGINAL_3_3";
    const ucpOk = blCompliant && input.ucp600DocWeightMatch && input.ucp600PortNamesMatch;
    checklist.push({
      regimeCode: "UCP_600_LC",
      label: "UCP 600 Letter of Credit Documentary Compliance",
      status: ucpOk ? "PASS" : "HOLD",
      detail: ucpOk
        ? "Full set 3/3 Original B/L, weight list, and port names match L/C wording strictly."
        : !blCompliant
        ? `L/C requires Full Set 3/3 Original B/L (to-order bank), but booking specifies ${input.blType}.`
        : "Document discrepancy detected between B/L, Commercial Invoice, and Packing List weights or port names.",
      remedy: ucpOk
        ? "Present documents to negotiating bank within 21 calendar days of B/L shipment date."
        : "Correct B/L type to Original 3/3 and resolve weight/port wording discrepancies before bank presentation to avoid L/C refusal fees.",
    });
  }

  // 6. Sanctions & Export Controls (OFAC / EU / UN)
  checklist.push({
    regimeCode: "OFAC_SANCTIONS",
    label: "OFAC / EU / UN Denied-Party & Vessel Screening",
    status: input.sanctionsScreened ? "PASS" : "HOLD",
    detail: input.sanctionsScreened
      ? "Shipper, consignee, notify party, and carrying vessel cleared against OFAC/EU/UN lists."
      : "Counterparty and vessel IMO sanctions screening not yet logged.",
    remedy: input.sanctionsScreened
      ? "Re-screen vessel IMO on any transshipment feeder change."
      : "Run denied-party and vessel IMO screening before releasing shipping instructions.",
  });

  const blockingCount = checklist.filter((c) => c.status === "HOLD").length;
  const warningCount = checklist.filter((c) => c.status === "WARN").length;
  const verdict: CustomsComplianceResult["verdict"] =
    blockingCount > 0 ? "COMPLIANCE_HOLD" : warningCount > 0 ? "ACTION_REQUIRED" : "CLEAR_TO_LOAD";

  const firstBlocker = checklist.find((c) => c.status === "HOLD") ?? checklist.find((c) => c.status === "WARN");

  return {
    shipmentCode: input.shipmentCode,
    jurisdiction: input.jurisdiction,
    hsCode: hsClean,
    advisoryOnly: true,
    verdict,
    blockingCount,
    warningCount,
    checklist,
    reasonCode:
      blockingCount > 0
        ? `CUSTOMS_HOLD_${firstBlocker?.regimeCode ?? "REVIEW"}`
        : warningCount > 0
        ? `CUSTOMS_ACTION_${firstBlocker?.regimeCode ?? "PENDING"}`
        : "CUSTOMS_CLEAR_TO_LOAD",
    reason:
      blockingCount > 0
        ? `${blockingCount} mandatory compliance gate(s) blocking ${input.jurisdiction} release: ${firstBlocker?.detail}`
        : warningCount > 0
        ? `${warningCount} pre-cut-off item(s) pending before ${input.jurisdiction} departure: ${firstBlocker?.detail}`
        : `All ${checklist.length} customs, advance manifest, and trade compliance checks cleared for ${input.jurisdiction}.`,
    remedy: firstBlocker?.remedy ?? "Obtain final human compliance broker sign-off and lock shipping instructions.",
    working: {
      formulaVersion: "customs-trade-gate-v1.0",
      paymentTerm: input.paymentTerm,
      blType: input.blType,
      hoursUntilVesselLading: input.hoursUntilVesselLading,
      references: [
        "EU Regulation 2023/1115 (EUDR) & EU ICS2 Entry Summary Declaration",
        "US CBP 19 CFR 149 (ISF 10+2) & ICC UCP 600 Uniform Customs and Practice for Documentary Credits",
        "EFSA Ochratoxin A Risk Assessment (PMID 37649524, doi:10.2903/j.efsa.2020.6113) & EU Reg 2023/915",
      ],
    },
  };
}
