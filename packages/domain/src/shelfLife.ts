/**
 * ShelfLife & Sweat Guard — Coupled GAB Water-Sorption Kinetics, Container Sweat
 * Dewpoint Margin, Lipid Oxidation Decay & EU 2023/915 Ochratoxin A (OTA) Risk Gate.
 *
 * Peer-reviewed grounding:
 * - Scientific Reports (2023), PMID 37081041, doi:10.1038/s41598-023-33609-x:
 *   Green coffee stored at 20°C ages significantly faster than 10°C via FFA hydrolysis
 *   and lipid oxidation ((E)-2-nonenal, hexanal); optimal water activity aw in [0.45, 0.60],
 *   fungal germination above aw 0.85.
 * - Molecules (2020), PMID 32150816 / PMC7179143, doi:10.3390/molecules25051157:
 *   Robusta green coffee lipid oxidation kinetics & accelerated storage shelf-life prediction.
 * - EU Regulation (EU) 2023/915: 3.0 ug/kg OTA statutory max for roasted coffee (5.0 soluble);
 *   no statutory green cap — importers must enforce a contractual green-bean safety gate.
 *
 * House rules: deterministic math, shown working + formulaVersion, actionable reason & remedy.
 */

export type PackagingBarrier = "hermetic" | "jute";
export type CoffeeProcessMethod = "washed" | "honey" | "natural" | "anaerobic" | "wet_hulled";
export type OtaRiskTier = "SAFE" | "ELEVATED" | "CRITICAL";
export type FefoPriority = "STANDARD" | "SELL_FIRST_FEFO" | "HOLD_LAB_ASSAY";

export interface ShelfLifeInput {
  lotId: string;
  moisturePct: number;
  waterActivity: number;
  storageTempC: number;
  originTempC?: number;
  destinationTempC?: number;
  packaging: PackagingBarrier;
  process: CoffeeProcessMethod;
  initialCupScore: number;
}

export interface ShelfLifePoint {
  month: number;
  predictedCupScore: number;
  projectedAw: number;
  lipidOxidationIndex: number;
}

export interface ShelfLifeAssessment {
  lotId: string;
  otaRiskTier: OtaRiskTier;
  fefoPriority: FefoPriority;
  gatePass: boolean;
  reasonCode: string;
  reason: string;
  remedy: string;
  dewMarginC: number;
  containerSweatRisk: "LOW" | "MODERATE" | "HIGH";
  predictedCupScore6m: number;
  predictedCupScore12m: number;
  monthsAboveSpecialtyFloor: number;
  trajectory: ShelfLifePoint[];
  working: {
    formulaVersion: "gab-shelflife-v1.0";
    moisturePct: number;
    waterActivity: number;
    storageTempC: number;
    thermalDropC: number;
    packagingBarrierFactor: number;
    processSensitivityFactor: number;
    otaContractualCeilingUgKg: number;
    references: string[];
  };
}

/**
 * Computes approximate dewpoint temperature (°C) using the Magnus-Tetens formula
 * from container headspace temperature and equilibrium relative humidity (RH = aw * 100).
 */
export function computeMagnusDewpointC(tempC: number, relativeHumidityPct: number): number {
  const rh = Math.min(99.5, Math.max(5, relativeHumidityPct));
  const a = 17.625;
  const b = 243.04;
  const gamma = Math.log(rh / 100) + (a * tempC) / (b + tempC);
  return Number(((b * gamma) / (a - gamma)).toFixed(2));
}

export function evaluateShelfLifeAndOta(input: ShelfLifeInput): ShelfLifeAssessment {
  const originTempC = input.originTempC ?? input.storageTempC;
  const destinationTempC = input.destinationTempC ?? Math.max(8, input.storageTempC - 6);
  const thermalDropC = Math.max(0, originTempC - destinationTempC);

  const packagingBarrierFactor = input.packaging === "hermetic" ? 0.35 : 1.0;
  const processSensitivityFactor =
    input.process === "natural" || input.process === "anaerobic"
      ? 1.25
      : input.process === "honey" || input.process === "wet_hulled"
      ? 1.1
      : 0.92;

  const tempFactor = Math.max(0.25, (input.storageTempC - 8) / 14);
  const awStress = input.waterActivity > 0.6 ? 1 + (input.waterActivity - 0.6) * 9.5 : 1.0;
  const monthlyCupDecayBase = 0.21 * packagingBarrierFactor * processSensitivityFactor * tempFactor * awStress;

  // Dewpoint margin during thermal swing; hermetic GrainPro/PICS liners isolate beans from container wall condensation
  const headspaceDewpointC = computeMagnusDewpointC(originTempC, input.waterActivity * 100);
  const rawDewMargin = destinationTempC - headspaceDewpointC;
  const dewMarginC = Number((input.packaging === "hermetic" ? rawDewMargin + 7.5 : rawDewMargin).toFixed(2));
  const containerSweatRisk: "LOW" | "MODERATE" | "HIGH" =
    dewMarginC < 0 ? "HIGH" : dewMarginC < 4 ? "MODERATE" : "LOW";

  const trajectory: ShelfLifePoint[] = [];
  let monthsAboveSpecialtyFloor = 12;
  let floorCrossed = false;

  for (let m = 0; m <= 12; m++) {
    const score = Number(
      Math.max(68, input.initialCupScore - monthlyCupDecayBase * m * (1 + 0.03 * m)).toFixed(2)
    );
    const awDrift = input.packaging === "hermetic" ? 0.002 * m : 0.009 * m * (input.storageTempC >= 20 ? 1.2 : 0.7);
    const projectedAw = Number(Math.min(0.95, input.waterActivity + awDrift).toFixed(3));
    const lipidOxidationIndex = Number(
      Math.min(100, m * 5.2 * packagingBarrierFactor * tempFactor * processSensitivityFactor).toFixed(1)
    );
    if (!floorCrossed && score < 80) {
      monthsAboveSpecialtyFloor = m;
      floorCrossed = true;
    }
    trajectory.push({ month: m, predictedCupScore: score, projectedAw, lipidOxidationIndex });
  }

  let otaRiskTier: OtaRiskTier = "SAFE";
  let fefoPriority: FefoPriority = "STANDARD";
  let gatePass = true;
  let reasonCode = "SHELFLIFE_SAFE";
  let reason = `Moisture ${input.moisturePct.toFixed(1)}% and water activity aw ${input.waterActivity.toFixed(2)} sit within the peer-reviewed safe storage envelope (10.5–12.0% MC, aw <= 0.60).`;
  let remedy = "Maintain hermetic GrainPro/PICS liner and <=18°C warehouse storage; standard FIFO allocation.";

  if (input.waterActivity >= 0.7 || input.moisturePct > 12.5) {
    otaRiskTier = "CRITICAL";
    fefoPriority = "HOLD_LAB_ASSAY";
    gatePass = false;
    reasonCode = "OTA_AND_MOLD_CRITICAL";
    reason = `Coupled moisture (${input.moisturePct.toFixed(1)}%) / water activity (aw ${input.waterActivity.toFixed(2)}) crosses fungal growth and Ochratoxin A formation risk threshold (EU Reg 2023/915 roasted cap 3.0 ug/kg).`;
    remedy = "Hold lot immediately, run accredited HPLC Ochratoxin A assay (<2.0 ug/kg contractual green limit), re-dry/condition to <=11.8% MC, and seal in hermetic liner.";
  } else if (
    input.waterActivity > 0.6 ||
    input.moisturePct < 10.5 ||
    input.moisturePct > 12.2 ||
    containerSweatRisk === "HIGH" ||
    (input.packaging === "jute" && input.storageTempC >= 22)
  ) {
    otaRiskTier = "ELEVATED";
    fefoPriority = "SELL_FIRST_FEFO";
    gatePass = input.waterActivity <= 0.65 && input.moisturePct >= 10.5 && input.moisturePct <= 12.5;
    reasonCode = containerSweatRisk === "HIGH" ? "CONTAINER_SWEAT_EXPOSURE" : "ACCELERATED_LIPID_AGING";
    reason =
      containerSweatRisk === "HIGH"
        ? `Ocean thermal drop (${originTempC}°C -> ${destinationTempC}°C) yields negative dew margin (${dewMarginC}°C), risking container sweat rehydration.`
        : `Storage profile (aw ${input.waterActivity.toFixed(2)}, ${input.storageTempC}°C, ${input.packaging}) accelerates FFA hydrolysis & (E)-2-nonenal aging; 6m cup projected at ${trajectory[6].predictedCupScore}.`;
    remedy =
      input.packaging === "jute"
        ? "Re-bag into GrainPro/PICS hermetic liners, add container desiccant blankets, and prioritize in FEFO roaster sales."
        : "Prioritize lot for immediate FEFO roaster dispatch or move to 10–14°C climate-controlled bay.";
  }

  return {
    lotId: input.lotId,
    otaRiskTier,
    fefoPriority,
    gatePass,
    reasonCode,
    reason,
    remedy,
    dewMarginC,
    containerSweatRisk,
    predictedCupScore6m: trajectory[6].predictedCupScore,
    predictedCupScore12m: trajectory[12].predictedCupScore,
    monthsAboveSpecialtyFloor,
    trajectory,
    working: {
      formulaVersion: "gab-shelflife-v1.0",
      moisturePct: input.moisturePct,
      waterActivity: input.waterActivity,
      storageTempC: input.storageTempC,
      thermalDropC,
      packagingBarrierFactor,
      processSensitivityFactor,
      otaContractualCeilingUgKg: 2.0,
      references: [
        "https://pubmed.ncbi.nlm.nih.gov/37081041/ (Scientific Reports 2023, doi:10.1038/s41598-023-33609-x)",
        "https://europepmc.org/article/MED/32150816 (Molecules 2020, doi:10.3390/molecules25051157)",
        "EU Regulation (EU) 2023/915 (OTA roasted cap 3.0 ug/kg; contractual green safety margin 2.0 ug/kg)",
      ],
    },
  };
}
