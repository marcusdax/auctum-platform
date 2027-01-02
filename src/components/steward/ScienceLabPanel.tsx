import { deskFetch } from "@/lib/deskServer";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  authenticateNirSample,
  disambiguateCanopySeries,
  evaluateDualSidedGreenGrade,
  evaluateShelfLifeAndOta,
  simulateDifferentialExposure,
  validateIso6346ContainerId,
  type CoffeeProcessMethod,
  type DeclaredPhp,
  type DeclaredSpecies,
  type PackagingBarrier,
} from "../../../packages/domain/src/index.ts";

interface SealedScienceReceipt {
  id: string;
  lotId: string | null;
  plotId: string | null;
  engine: string;
  formulaVersion: string;
  verdict: string;
  reasonCode: string;
  advisoryOnly: boolean;
  payloadSha256: string;
  evaluatedBy: string;
  evaluatedAt: string;
}

const AXIS_STYLE = { fontSize: 10, fontFamily: "IBM Plex Mono, monospace", fill: "#536056" };
const GRID_COLOR = "rgba(23, 35, 29, 0.12)";

const CANOPY_PRESETS = {
  false_positive: {
    plotId: "VN-DL-PLOT-088",
    region: "Đắk Lắk, VN",
    label: "VN-DL-PLOT-088 — Shade Pruning (False Positive)",
    hasFieldAuditPhotos: true,
    observations: [
      { period: "2019 Q4", sentinel2Ndvi: 0.78, sentinel1SarIndex: 0.74, cloudCoverPct: 16 },
      { period: "2020 Q4", sentinel2Ndvi: 0.77, sentinel1SarIndex: 0.73, cloudCoverPct: 21 },
      { period: "2022 Q4", sentinel2Ndvi: 0.75, sentinel1SarIndex: 0.72, cloudCoverPct: 29 },
      { period: "2024 Q2", sentinel2Ndvi: 0.56, sentinel1SarIndex: 0.70, cloudCoverPct: 48 },
      { period: "2025 Q4", sentinel2Ndvi: 0.71, sentinel1SarIndex: 0.72, cloudCoverPct: 18 },
      { period: "2026 Q4", sentinel2Ndvi: 0.76, sentinel1SarIndex: 0.74, cloudCoverPct: 14 },
    ],
  },
  compliant: {
    plotId: "VN-DL-PLOT-102",
    region: "Lâm Đồng, VN",
    label: "VN-DL-PLOT-102 — Stable Agroforestry Canopy",
    hasFieldAuditPhotos: true,
    observations: [
      { period: "2019 Q4", sentinel2Ndvi: 0.80, sentinel1SarIndex: 0.76, cloudCoverPct: 12 },
      { period: "2020 Q4", sentinel2Ndvi: 0.79, sentinel1SarIndex: 0.75, cloudCoverPct: 18 },
      { period: "2022 Q4", sentinel2Ndvi: 0.81, sentinel1SarIndex: 0.76, cloudCoverPct: 20 },
      { period: "2024 Q2", sentinel2Ndvi: 0.80, sentinel1SarIndex: 0.76, cloudCoverPct: 24 },
      { period: "2025 Q4", sentinel2Ndvi: 0.80, sentinel1SarIndex: 0.75, cloudCoverPct: 15 },
      { period: "2026 Q4", sentinel2Ndvi: 0.82, sentinel1SarIndex: 0.77, cloudCoverPct: 11 },
    ],
  },
  true_clearing: {
    plotId: "VN-GL-PLOT-519",
    region: "Gia Lai, VN",
    label: "VN-GL-PLOT-519 — Post-2020 Structural Clearing",
    hasFieldAuditPhotos: false,
    observations: [
      { period: "2019 Q4", sentinel2Ndvi: 0.81, sentinel1SarIndex: 0.77, cloudCoverPct: 15 },
      { period: "2020 Q4", sentinel2Ndvi: 0.79, sentinel1SarIndex: 0.76, cloudCoverPct: 19 },
      { period: "2022 Q4", sentinel2Ndvi: 0.34, sentinel1SarIndex: 0.32, cloudCoverPct: 22 },
      { period: "2024 Q2", sentinel2Ndvi: 0.31, sentinel1SarIndex: 0.30, cloudCoverPct: 28 },
      { period: "2025 Q4", sentinel2Ndvi: 0.35, sentinel1SarIndex: 0.31, cloudCoverPct: 17 },
      { period: "2026 Q4", sentinel2Ndvi: 0.38, sentinel1SarIndex: 0.33, cloudCoverPct: 14 },
    ],
  },
};

export default function ScienceLabPanel() {
  // 1. GAB ShelfLife & OTA Risk state
  const [moisturePct, setMoisturePct] = useState(11.4);
  const [waterActivity, setWaterActivity] = useState(0.56);
  const [storageTempC, setStorageTempC] = useState(18);
  const [packaging, setPackaging] = useState<PackagingBarrier>("hermetic");
  const [process, setProcess] = useState<CoffeeProcessMethod>("washed");

  const shelf = useMemo(
    () =>
      evaluateShelfLifeAndOta({
        lotId: "VN-DL-2601",
        moisturePct,
        waterActivity,
        storageTempC,
        packaging,
        process,
        initialCupScore: 86.5,
      }),
    [moisturePct, waterActivity, storageTempC, packaging, process]
  );

  // 2. SpecLab FT-NIR Chemometrics state
  const [declaredSpecies, setDeclaredSpecies] = useState<DeclaredSpecies>("arabica");
  const [declaredProcess, setDeclaredProcess] = useState<DeclaredPhp>("washed");
  const [caffeinePct, setCaffeinePct] = useState(1.14);
  const [sucrosePct, setSucrosePct] = useState(7.4);
  const [caffeoyltyrosineScore, setCaffeoyltyrosineScore] = useState(0.04);

  const nir = useMemo(
    () =>
      authenticateNirSample({
        lotId: "VN-DL-2601",
        declaredSpecies,
        declaredProcess,
        declaredOrigin: "Đắk Lắk Highlands, VN",
        caffeinePct,
        sucrosePct,
        cga5CqaPct: 5.42,
        trigonellinePct: 1.05,
        caffeoyltyrosineScore,
        ohPeak1925Abs: waterActivity,
      }),
    [declaredSpecies, declaredProcess, caffeinePct, sucrosePct, caffeoyltyrosineScore, waterActivity]
  );

  // 3. Canopy Watch 2.0 SAR + Optical state
  const [canopyPresetKey, setCanopyPresetKey] = useState<keyof typeof CANOPY_PRESETS>("false_positive");
  const canopyPreset = CANOPY_PRESETS[canopyPresetKey];
  const canopy = useMemo(
    () =>
      disambiguateCanopySeries({
        plotId: canopyPreset.plotId,
        region: canopyPreset.region,
        observations: canopyPreset.observations,
        hasFieldAuditPhotos: canopyPreset.hasFieldAuditPhotos,
      }),
    [canopyPreset]
  );

  // 4. Margin Shield VaR + ISO 6346 state
  const [unfixedContainers, setUnfixedContainers] = useState(6);
  const [shockCents, setShockCents] = useState(-20);
  const [hedgeCoveragePct, setHedgeCoveragePct] = useState(35);
  const [isoInput, setIsoInput] = useState("MSKU9070323");

  const stress = useMemo(
    () =>
      simulateDifferentialExposure({
        bookName: "Q1-2027 Vietnam & Ethiopia Book",
        unfixedContainers,
        iceCentsPerLb: 348.5,
        originDifferentialCents: 24,
        shockCentsPerLb: shockCents,
        hedgeCoveragePct,
      }),
    [unfixedContainers, shockCents, hedgeCoveragePct]
  );

  const isoCheck = useMemo(() => validateIso6346ContainerId(isoInput), [isoInput]);

  // 5. Dual-Sided Green Grade Camera 2.0 (Side A + Flip Side B) state
  const [sideACat1, setSideACat1] = useState(0);
  const [sideACat2, setSideACat2] = useState(2);
  const [sideACbb, setSideACbb] = useState(2);
  const [sideAPartialBlack, setSideAPartialBlack] = useState(1);
  const [sideBCat1, setSideBCat1] = useState(0);
  const [sideBCat2, setSideBCat2] = useState(3);
  const [sideBCbb, setSideBCbb] = useState(6);
  const [sideBPartialBlack, setSideBPartialBlack] = useState(3);
  const [qGraderHandEq, setQGraderHandEq] = useState<string>("5.2");

  const dualGrade = useMemo(() => {
    const parsedHand = qGraderHandEq.trim() === "" ? null : Number(qGraderHandEq);
    return evaluateDualSidedGreenGrade({
      sampleCode: "VN-DL-2601-350G",
      sampleWeightGrams: 350,
      sideA: {
        cat1Full: sideACat1,
        cat2Full: sideACat2,
        cbbInsectBeans: sideACbb,
        partialBlackBeans: sideAPartialBlack,
        brokenBeans: 1,
      },
      sideB: {
        cat1Full: sideBCat1,
        cat2Full: sideBCat2,
        cbbInsectBeans: sideBCbb,
        partialBlackBeans: sideBPartialBlack,
        brokenBeans: 2,
      },
      qGraderConfirmedEq: parsedHand !== null && Number.isFinite(parsedHand) ? parsedHand : null,
      moisturePct,
      waterActivity,
    });
  }, [
    sideACat1,
    sideACat2,
    sideACbb,
    sideAPartialBlack,
    sideBCat1,
    sideBCat2,
    sideBCbb,
    sideBPartialBlack,
    qGraderHandEq,
    moisturePct,
    waterActivity,
  ]);

  const dualComparisonData = useMemo(
    () => [
      {
        metric: "Cat 1 Full Eq",
        singleSide: dualGrade.singleSideCat1Eq,
        dualSided: dualGrade.dualSidedCat1Eq,
      },
      {
        metric: "Cat 2 Secondary Eq",
        singleSide: dualGrade.singleSideCat2Eq,
        dualSided: dualGrade.dualSidedCat2Eq,
      },
      {
        metric: "Total Defect Eq",
        singleSide: Number((dualGrade.singleSideCat1Eq + dualGrade.singleSideCat2Eq).toFixed(2)),
        dualSided: dualGrade.totalDefectEquivalents,
      },
    ],
    [dualGrade]
  );

  // 6. Insert-only Sealed Science Evaluation Ledger (/v1/science/evaluations)
  const [sealBusy, setSealBusy] = useState<string | null>(null);
  const [sealMessage, setSealMessage] = useState<string | null>(null);
  const [sealedReceipts, setSealedReceipts] = useState<SealedScienceReceipt[]>([]);

  const loadEvaluations = useCallback(async () => {
    try {
      const res = await deskFetch("/v1/science/evaluations");
      if (!res.ok) return;
      const json = (await res.json()) as { evaluations?: SealedScienceReceipt[] };
      if (Array.isArray(json.evaluations)) {
        setSealedReceipts(json.evaluations.slice(0, 8));
      }
    } catch {
      /* offline or static preview fallback */
    }
  }, []);

  useEffect(() => {
    void loadEvaluations();
  }, [loadEvaluations]);

  const sealScienceEvaluation = async (
    kind: "shelf_life" | "nir" | "canopy" | "dual_grade"
  ) => {
    setSealBusy(kind);
    setSealMessage(null);
    try {
      const endpoint =
        kind === "shelf_life"
          ? "/v1/science/shelf-life"
          : kind === "nir"
          ? "/v1/science/nir-authenticate"
          : kind === "canopy"
          ? "/v1/eo/disambiguate"
          : "/v1/green-grade/dual-sided";

      const payload =
        kind === "shelf_life"
          ? {
              lotId: "VN-DL-2601",
              moisturePct,
              waterActivity,
              storageTempC,
              packaging,
              process,
              initialCupScore: 86.5,
            }
          : kind === "nir"
          ? {
              lotId: "VN-DL-2601",
              declaredSpecies,
              declaredProcess,
              declaredOrigin: "Đắk Lắk Highlands, VN",
              caffeinePct,
              sucrosePct,
              cga5CqaPct: 5.42,
              trigonellinePct: 1.05,
              caffeoyltyrosineScore,
              ohPeak1925Abs: waterActivity,
            }
          : kind === "canopy"
          ? {
              plotId: canopyPreset.plotId,
              region: canopyPreset.region,
              observations: canopyPreset.observations,
              hasFieldAuditPhotos: canopyPreset.hasFieldAuditPhotos,
            }
          : {
              lotId: "VN-DL-2601",
              sampleCode: "VN-DL-2601-350G",
              sampleWeightGrams: 350,
              sideA: {
                cat1Full: sideACat1,
                cat2Full: sideACat2,
                cbbInsectBeans: sideACbb,
                partialBlackBeans: sideAPartialBlack,
                brokenBeans: 1,
              },
              sideB: {
                cat1Full: sideBCat1,
                cat2Full: sideBCat2,
                cbbInsectBeans: sideBCbb,
                partialBlackBeans: sideBPartialBlack,
                brokenBeans: 2,
              },
              qGraderConfirmedEq:
                qGraderHandEq.trim() !== "" && Number.isFinite(Number(qGraderHandEq))
                  ? Number(qGraderHandEq)
                  : null,
              moisturePct,
              waterActivity,
            };

      const res = await deskFetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-actor-uid": "steward-science-lab" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { evaluationReceipt?: SealedScienceReceipt; detail?: string };
      if (!res.ok || !json.evaluationReceipt) {
        setSealMessage(json.detail || "Could not seal science evaluation to ledger.");
        return;
      }
      setSealedReceipts((prev) => [json.evaluationReceipt!, ...prev].slice(0, 8));
      setSealMessage(
        `Sealed ${json.evaluationReceipt.engine} [${json.evaluationReceipt.verdict}] · SHA-256 ${json.evaluationReceipt.payloadSha256.slice(0, 16)}…`
      );
    } catch {
      setSealMessage("The desk server couldn't be reached. The result on this tab is still worked out on your device; nothing was saved.");
    } finally {
      setSealBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Row 1: GAB ShelfLife & OTA Risk + SpecLab FT-NIR */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* GAB ShelfLife */}
        <section className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                SHELFLIFE &amp; SWEAT GUARD · PMID 37081041 · EU REG 2023/915
              </p>
              <h2 className="mt-1 font-display text-xl text-ink">GAB Water-Activity &amp; OTA Risk Kinetics</h2>
            </div>
            <span
              className={`border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase ${
                shelf.otaRiskTier === "CRITICAL"
                  ? "border-[var(--status-alert)] text-[var(--status-alert)]"
                  : shelf.otaRiskTier === "ELEVATED"
                  ? "border-[var(--status-review)] text-[var(--status-review)]"
                  : "border-[var(--status-verified)] text-[var(--status-verified)]"
              }`}
            >
              {shelf.otaRiskTier} · {shelf.fefoPriority}
            </span>
          </div>

          <div className="grid gap-3 border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px] sm:grid-cols-2">
            <label className="space-y-1">
              <div className="flex justify-between">
                <span>MOISTURE (MC%)</span>
                <strong className="tabular-nums">{moisturePct.toFixed(1)}%</strong>
              </div>
              <input
                type="range"
                min={9.0}
                max={14.5}
                step={0.1}
                value={moisturePct}
                onChange={(e) => setMoisturePct(Number(e.target.value))}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between">
                <span>WATER ACTIVITY (aw)</span>
                <strong className="tabular-nums">{waterActivity.toFixed(2)}</strong>
              </div>
              <input
                type="range"
                min={0.42}
                max={0.85}
                step={0.01}
                value={waterActivity}
                onChange={(e) => setWaterActivity(Number(e.target.value))}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between">
                <span>TRANSIT / BAY TEMP</span>
                <strong className="tabular-nums">{storageTempC}°C</strong>
              </div>
              <input
                type="range"
                min={10}
                max={34}
                step={1}
                value={storageTempC}
                onChange={(e) => setStorageTempC(Number(e.target.value))}
                className="w-full"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span>BARRIER</span>
                <select
                  value={packaging}
                  onChange={(e) => setPackaging(e.target.value as PackagingBarrier)}
                  className="w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
                >
                  <option value="hermetic">GrainPro</option>
                  <option value="jute">Jute</option>
                </select>
              </label>
              <label className="space-y-1">
                <span>PROCESS</span>
                <select
                  value={process}
                  onChange={(e) => setProcess(e.target.value as CoffeeProcessMethod)}
                  className="w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
                >
                  <option value="washed">Washed</option>
                  <option value="honey">Honey</option>
                  <option value="natural">Natural</option>
                  <option value="anaerobic">Anaerobic</option>
                </select>
              </label>
            </div>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={shelf.trajectory} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
                <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" />
                <XAxis dataKey="month" tick={AXIS_STYLE} unit="m" />
                <YAxis tick={AXIS_STYLE} domain={[72, 90]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#F1F2EA",
                    borderColor: "rgba(23,35,29,0.25)",
                    fontFamily: "IBM Plex Mono, monospace",
                    fontSize: 11,
                  }}
                />
                <ReferenceLine
                  y={80}
                  stroke="#8c2f22"
                  strokeDasharray="4 4"
                  label={{ value: "80.0 Specialty Floor", fill: "#8c2f22", fontSize: 10, position: "insideTopRight" }}
                />
                <Line
                  type="monotone"
                  dataKey="predictedCupScore"
                  name="Predicted Cup Score"
                  stroke={shelf.otaRiskTier === "SAFE" ? "#27693b" : "#8c2f22"}
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
            <div className="border border-[var(--hairline)] bg-fabric-deep p-2.5">
              <div className="text-[10px] text-slate">6M CUP SCORE</div>
              <div className="mt-0.5 text-sm font-semibold tabular-nums text-ink">{shelf.predictedCupScore6m} pts</div>
            </div>
            <div className="border border-[var(--hairline)] bg-fabric-deep p-2.5">
              <div className="text-[10px] text-slate">DEW MARGIN</div>
              <div className="mt-0.5 text-sm font-semibold tabular-nums text-ink">{shelf.dewMarginC}°C</div>
            </div>
            <div className="border border-[var(--hairline)] bg-fabric-deep p-2.5">
              <div className="text-[10px] text-slate">SWEAT RISK</div>
              <div className="mt-0.5 text-sm font-semibold text-ink">{shelf.containerSweatRisk}</div>
            </div>
          </div>

          <div className="border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px] space-y-1">
            <div className="font-semibold text-ink">{shelf.reasonCode}: {shelf.reason}</div>
            <div className="text-slate"><strong>Remedy:</strong> {shelf.remedy}</div>
          </div>
        </section>

        {/* SpecLab FT-NIR Chemometrics */}
        <section className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                SPECLAB FT-NIR · PMID 37385064 · NPJ SCIENCE OF FOOD 2025
              </p>
              <h2 className="mt-1 font-display text-xl text-ink">Chemometric Origin &amp; Adulteration Screen</h2>
            </div>
            <span
              className={`border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase ${
                nir.status === "ADULTERATION_ALERT"
                  ? "border-[var(--status-alert)] text-[var(--status-alert)]"
                  : nir.status === "PROCESS_MISMATCH"
                  ? "border-[var(--status-review)] text-[var(--status-review)]"
                  : "border-[var(--status-verified)] text-[var(--status-verified)]"
              }`}
            >
              {nir.status} · {nir.originConfidencePct}%
            </span>
          </div>

          <div className="grid gap-3 border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px] sm:grid-cols-2">
            <label className="space-y-1">
              <span>DECLARED SPECIES</span>
              <select
                value={declaredSpecies}
                onChange={(e) => setDeclaredSpecies(e.target.value as DeclaredSpecies)}
                className="w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
              >
                <option value="arabica">Coffea arabica</option>
                <option value="robusta">Coffea canephora (Robusta)</option>
                <option value="stenophylla">Coffea stenophylla</option>
              </select>
            </label>
            <label className="space-y-1">
              <span>DECLARED PHP PROCESS</span>
              <select
                value={declaredProcess}
                onChange={(e) => setDeclaredProcess(e.target.value as DeclaredPhp)}
                className="w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
              >
                <option value="washed">Washed</option>
                <option value="honey">Honey</option>
                <option value="natural">Natural</option>
                <option value="anaerobic">Anaerobic</option>
              </select>
            </label>
            <label className="space-y-1">
              <div className="flex justify-between">
                <span>CAFFEINE %</span>
                <strong className="tabular-nums">{caffeinePct.toFixed(2)}%</strong>
              </div>
              <input
                type="range"
                min={0.8}
                max={2.6}
                step={0.05}
                value={caffeinePct}
                onChange={(e) => setCaffeinePct(Number(e.target.value))}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between">
                <span>N-CAFFEOYLTYROSINE</span>
                <strong className="tabular-nums">{caffeoyltyrosineScore.toFixed(2)}</strong>
              </div>
              <input
                type="range"
                min={0.0}
                max={0.95}
                step={0.05}
                value={caffeoyltyrosineScore}
                onChange={(e) => setCaffeoyltyrosineScore(Number(e.target.value))}
                className="w-full"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <div className="flex justify-between">
                <span>SUCROSE % (Single-Bean Hyperspectral)</span>
                <strong className="tabular-nums">{sucrosePct.toFixed(1)}%</strong>
              </div>
              <input
                type="range"
                min={3.2}
                max={9.2}
                step={0.1}
                value={sucrosePct}
                onChange={(e) => setSucrosePct(Number(e.target.value))}
                className="w-full"
              />
            </label>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={nir.spectrum} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
                <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" />
                <XAxis dataKey="wavelengthNm" tick={AXIS_STYLE} unit="nm" />
                <YAxis tick={AXIS_STYLE} domain={[0.1, 0.9]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#F1F2EA",
                    borderColor: "rgba(23,35,29,0.25)",
                    fontFamily: "IBM Plex Mono, monospace",
                    fontSize: 11,
                  }}
                />
                <ReferenceLine
                  x={1950}
                  stroke="#1a6666"
                  strokeDasharray="4 4"
                  label={{ value: "O-H 1925nm", fill: "#1a6666", fontSize: 10, position: "insideTopRight" }}
                />
                <Line type="monotone" dataKey="referenceAbs" name="Origin Reference" stroke="#536056" strokeDasharray="4 3" dot={false} />
                <Line
                  type="monotone"
                  dataKey="sampleAbs"
                  name="Sample Spectrum"
                  stroke={nir.status === "ADULTERATION_ALERT" ? "#8c2f22" : "#27693b"}
                  strokeWidth={2.2}
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px] space-y-1">
            <div className="flex flex-wrap justify-between gap-2 text-ink">
              <span>Sucrose/Caffeine: <strong>{nir.working.sucroseToCaffeineRatio}</strong></span>
              <span>Est. Robusta Mix: <strong>{nir.estimatedRobustaBlendPct}%</strong></span>
              <span>Green pH: <strong>{nir.predictedGreenPh}</strong></span>
            </div>
            <div className="font-semibold text-ink pt-1">{nir.reasonCode}: {nir.reason}</div>
            <div className="text-slate"><strong>Remedy:</strong> {nir.remedy}</div>
          </div>
        </section>
      </div>

      {/* Row 2: Canopy Watch 2.0 SAR + Optical & Margin Shield VaR + ISO 6346 */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Canopy Watch 2.0 */}
        <section className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                CANOPY WATCH 2.0 · SENTINEL-1 SAR + SENTINEL-2 NDVI · PRITHVI-EO-2.0
              </p>
              <h2 className="mt-1 font-display text-xl text-ink">Agroforestry False-Positive Disambiguator</h2>
            </div>
            <select
              value={canopyPresetKey}
              onChange={(e) => setCanopyPresetKey(e.target.value as keyof typeof CANOPY_PRESETS)}
              className="border border-[var(--hairline)] bg-burlap-input px-2.5 py-1 font-mono text-[11px] text-ink"
            >
              {(Object.keys(CANOPY_PRESETS) as Array<keyof typeof CANOPY_PRESETS>).map((k) => (
                <option key={k} value={k}>
                  {CANOPY_PRESETS[k].label}
                </option>
              ))}
            </select>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={canopyPreset.observations} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
                <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" />
                <XAxis dataKey="period" tick={AXIS_STYLE} />
                <YAxis tick={AXIS_STYLE} domain={[0.2, 0.95]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#F1F2EA",
                    borderColor: "rgba(23,35,29,0.25)",
                    fontFamily: "IBM Plex Mono, monospace",
                    fontSize: 11,
                  }}
                />
                <ReferenceLine
                  x="2020 Q4"
                  stroke="#8c2f22"
                  strokeDasharray="4 4"
                  label={{ value: "EUDR 31 Dec 2020", fill: "#8c2f22", fontSize: 10, position: "insideTopRight" }}
                />
                <Line type="monotone" dataKey="sentinel2Ndvi" name="Sentinel-2 NDVI" stroke="#27693b" strokeWidth={2.4} dot={{ r: 3.5 }} />
                <Line type="monotone" dataKey="sentinel1SarIndex" name="Sentinel-1 SAR (VH/VV)" stroke="#1a6666" strokeWidth={2.2} strokeDasharray="5 3" dot={{ r: 3.5 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px] space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="text-ink">{canopy.classification}</strong>
              <span className="text-[10px] text-[var(--status-verified)]">AUTO-HOLD: FALSE (HUMAN REVIEW)</span>
            </div>
            <p className="text-ink">{canopy.reason}</p>
            <p className="text-slate"><strong>Remedy:</strong> {canopy.remedy}</p>
          </div>
        </section>

        {/* Margin Shield & ISO 6346 */}
        <section className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                MARGIN &amp; C-MARKET SHIELD · EXACT NUMERIC(14,4) + ISO 6346
              </p>
              <h2 className="mt-1 font-display text-xl text-ink">Differential VaR Stress &amp; Container Check-Digit</h2>
            </div>
            <span
              className={`border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase ${
                stress.riskStatus === "ACTION_REQUIRED"
                  ? "border-[var(--status-alert)] text-[var(--status-alert)]"
                  : stress.riskStatus === "WATCH"
                  ? "border-[var(--status-review)] text-[var(--status-review)]"
                  : "border-[var(--status-verified)] text-[var(--status-verified)]"
              }`}
            >
              {stress.riskStatus}
            </span>
          </div>

          <div className="grid gap-3 border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px] sm:grid-cols-3">
            <label className="space-y-1">
              <div className="flex justify-between">
                <span>CONTAINERS</span>
                <strong className="tabular-nums">{unfixedContainers}</strong>
              </div>
              <input
                type="range"
                min={1}
                max={20}
                step={1}
                value={unfixedContainers}
                onChange={(e) => setUnfixedContainers(Number(e.target.value))}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between">
                <span>ICE C SHOCK</span>
                <strong className="tabular-nums">{shockCents >= 0 ? `+${shockCents}¢` : `${shockCents}¢`}</strong>
              </div>
              <input
                type="range"
                min={-45}
                max={45}
                step={5}
                value={shockCents}
                onChange={(e) => setShockCents(Number(e.target.value))}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between">
                <span>HEDGED %</span>
                <strong className="tabular-nums">{hedgeCoveragePct}%</strong>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={hedgeCoveragePct}
                onChange={(e) => setHedgeCoveragePct(Number(e.target.value))}
                className="w-full"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
            <div className="border border-[var(--hairline)] bg-fabric-deep p-2.5">
              <div className="text-[10px] text-slate">UNHEDGED P&amp;L</div>
              <div className="mt-0.5 text-sm font-semibold tabular-nums text-ink">${stress.unhedgedPnlUsd}</div>
            </div>
            <div className="border border-[var(--hairline)] bg-fabric-deep p-2.5">
              <div className="text-[10px] text-slate">MARGIN CALL NEED</div>
              <div className="mt-0.5 text-sm font-semibold tabular-nums text-ink">${stress.estimatedMarginCallUsd}</div>
            </div>
            <div className="border border-[var(--hairline)] bg-fabric-deep p-2.5">
              <div className="text-[10px] text-slate">INSTRUMENT</div>
              <div className="mt-0.5 text-xs font-semibold text-[var(--c-steward)]">{stress.recommendedInstrument}</div>
            </div>
          </div>

          <div className="border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px] space-y-1">
            <div className="text-ink">{stress.reason}</div>
            <div className="text-slate"><strong>Remedy:</strong> {stress.remedy}</div>
          </div>

          {/* ISO 6346 Live Paper Desk Check-Digit Verifier */}
          <div className="border-t border-[var(--hairline)] pt-3 space-y-2 font-mono text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold uppercase text-ink">ISO 6346 Container Check-Digit Verifier</span>
              <span className={isoCheck.valid ? "text-[var(--status-verified)] font-semibold" : "text-[var(--status-alert)] font-semibold"}>
                {isoCheck.reasonCode}
              </span>
            </div>
            <input
              type="text"
              value={isoInput}
              onChange={(e) => setIsoInput(e.target.value)}
              placeholder="MSKU9070323"
              aria-label="ISO 6346 Container Identifier"
              className="w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-1.5 font-mono text-xs uppercase text-ink"
            />
            <p className="text-slate">{isoCheck.reason} — <strong>{isoCheck.remedy}</strong></p>
          </div>
        </section>
      </div>

      {/* Row 3: Dual-Sided Green Grade Camera 2.0 & Sealed Science Audit Ledger */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                DUAL-SIDED GREEN GRADE 2.0 · MDPI AGRICULTURE 2026 · RF-DETR NANO INT8
              </p>
              <h2 className="mt-1 font-display text-xl text-ink">Two-Pass Tray Inspection (Side A + Flip Side B)</h2>
            </div>
            <span
              className={`border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase ${
                dualGrade.gradeBand === "OFF_GRADE_HOLD"
                  ? "border-[var(--status-alert)] text-[var(--status-alert)]"
                  : !dualGrade.calibration.withinLoa95
                  ? "border-[var(--status-review)] text-[var(--status-review)]"
                  : "border-[var(--status-verified)] text-[var(--status-verified)]"
              }`}
            >
              {dualGrade.gradeBand} · ADVISORY ONLY
            </span>
          </div>

          <div className="grid gap-3 border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px] sm:grid-cols-2">
            <fieldset className="space-y-2 border border-[var(--hairline)] p-2.5">
              <legend className="px-1 text-[10px] font-semibold uppercase text-[var(--c-steward)]">
                PASS 1 · SIDE A (350G TRAY)
              </legend>
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span>CAT 1 FULL</span>
                  <strong className="tabular-nums">{sideACat1}</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={6}
                  step={1}
                  value={sideACat1}
                  onChange={(e) => setSideACat1(Number(e.target.value))}
                  className="w-full"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span>CAT 2 SECONDARY</span>
                  <strong className="tabular-nums">{sideACat2}</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={18}
                  step={1}
                  value={sideACat2}
                  onChange={(e) => setSideACat2(Number(e.target.value))}
                  className="w-full"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span>CBB INSECT BEANS</span>
                  <strong className="tabular-nums">{sideACbb}</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={15}
                  step={1}
                  value={sideACbb}
                  onChange={(e) => setSideACbb(Number(e.target.value))}
                  className="w-full"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span>PARTIAL BLACK</span>
                  <strong className="tabular-nums">{sideAPartialBlack}</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={12}
                  step={1}
                  value={sideAPartialBlack}
                  onChange={(e) => setSideAPartialBlack(Number(e.target.value))}
                  className="w-full"
                />
              </label>
            </fieldset>

            <fieldset className="space-y-2 border border-[var(--hairline)] p-2.5">
              <legend className="px-1 text-[10px] font-semibold uppercase text-[var(--c-steward)]">
                PASS 2 · FLIP SIDE B (UNDERSIDE)
              </legend>
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span>CAT 1 FULL</span>
                  <strong className="tabular-nums">{sideBCat1}</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={6}
                  step={1}
                  value={sideBCat1}
                  onChange={(e) => setSideBCat1(Number(e.target.value))}
                  className="w-full"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span>CAT 2 SECONDARY</span>
                  <strong className="tabular-nums">{sideBCat2}</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={18}
                  step={1}
                  value={sideBCat2}
                  onChange={(e) => setSideBCat2(Number(e.target.value))}
                  className="w-full"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span>CBB INSECT BEANS</span>
                  <strong className="tabular-nums">{sideBCbb}</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={15}
                  step={1}
                  value={sideBCbb}
                  onChange={(e) => setSideBCbb(Number(e.target.value))}
                  className="w-full"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span>PARTIAL BLACK</span>
                  <strong className="tabular-nums">{sideBPartialBlack}</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={12}
                  step={1}
                  value={sideBPartialBlack}
                  onChange={(e) => setSideBPartialBlack(Number(e.target.value))}
                  className="w-full"
                />
              </label>
            </fieldset>

            <label className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
              <span>OPTIONAL Q-GRADER HAND COUNT (EQ / 350G FOR BLAND-ALTMAN)</span>
              <input
                type="number"
                step="0.1"
                min={0}
                value={qGraderHandEq}
                onChange={(e) => setQGraderHandEq(e.target.value)}
                aria-label="Q-Grader Hand Defect Equivalents"
                className="w-28 border border-[var(--hairline)] bg-burlap-input px-2 py-1 font-mono text-xs tabular-nums text-ink"
              />
            </label>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dualComparisonData} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
                <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" />
                <XAxis dataKey="metric" tick={AXIS_STYLE} />
                <YAxis tick={AXIS_STYLE} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#F1F2EA",
                    borderColor: "rgba(23,35,29,0.25)",
                    fontFamily: "IBM Plex Mono, monospace",
                    fontSize: 11,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 10, fontFamily: "IBM Plex Mono, monospace" }} />
                <Bar dataKey="singleSide" name="Single-Side (Side A)" fill="#536056" />
                <Bar dataKey="dualSided" name="Dual-Sided (A + Flip B)" fill="#1a6666" />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
            <div className="border border-[var(--hairline)] bg-fabric-deep p-2.5">
              <div className="text-[10px] text-slate">FLIP RECOVERED</div>
              <div className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--c-steward)]">
                +{dualGrade.hiddenDefectsRecoveredByFlip} eq
              </div>
            </div>
            <div className="border border-[var(--hairline)] bg-fabric-deep p-2.5">
              <div className="text-[10px] text-slate">MATCH WITH A GRADER</div>
              <div className="mt-0.5 text-sm font-semibold tabular-nums text-ink">
                NOT MEASURED
              </div>
            </div>
            <div className="border border-[var(--hairline)] bg-fabric-deep p-2.5">
              <div className="text-[10px] text-slate">BLAND-ALTMAN Δ</div>
              <div
                className={`mt-0.5 text-sm font-semibold tabular-nums ${
                  dualGrade.calibration.withinLoa95 ? "text-[var(--status-verified)]" : "text-[var(--status-alert)]"
                }`}
              >
                {dualGrade.calibration.blandAltmanDeltaEq !== null
                  ? `${dualGrade.calibration.blandAltmanDeltaEq > 0 ? "+" : ""}${dualGrade.calibration.blandAltmanDeltaEq} eq`
                  : "UNSEALED"}
              </div>
            </div>
          </div>

          <div className="border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px] space-y-1">
            <div className="font-semibold text-ink">
              {dualGrade.reasonCode}: {dualGrade.reason}
            </div>
            <div className="text-slate">
              <strong>Remedy:</strong> {dualGrade.remedy}
            </div>
          </div>
        </section>

        {/* Insert-Only Sealed Science Evaluation Audit Ledger */}
        <section className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4 lg:col-span-5">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
              INSERT-ONLY AUDIT LEDGER · ZERO POLYMORPHIC FKS · RLS TENANT ISOLATED
            </p>
            <h2 className="mt-1 font-display text-xl text-ink">Seal Science Evaluation Receipts</h2>
            <p className="mt-1 text-xs text-slate">
              Persist any active workbench calculation as a SHA-256 tamper-evident row in{" "}
              <code className="font-mono text-[11px] text-ink">science_evaluation</code> and the tenant audit hash chain.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
            <button
              type="button"
              disabled={sealBusy !== null}
              onClick={() => void sealScienceEvaluation("shelf_life")}
              className="min-h-[40px] border border-[var(--hairline)] bg-fabric-deep px-3 py-2 text-left uppercase hover:border-[var(--c-steward)] disabled:opacity-50"
            >
              {sealBusy === "shelf_life" ? "SEALING…" : "SEAL SHELFLIFE GAB"}
            </button>
            <button
              type="button"
              disabled={sealBusy !== null}
              onClick={() => void sealScienceEvaluation("nir")}
              className="min-h-[40px] border border-[var(--hairline)] bg-fabric-deep px-3 py-2 text-left uppercase hover:border-[var(--c-steward)] disabled:opacity-50"
            >
              {sealBusy === "nir" ? "SEALING…" : "SEAL SPECLAB FT-NIR"}
            </button>
            <button
              type="button"
              disabled={sealBusy !== null}
              onClick={() => void sealScienceEvaluation("canopy")}
              className="min-h-[40px] border border-[var(--hairline)] bg-fabric-deep px-3 py-2 text-left uppercase hover:border-[var(--c-steward)] disabled:opacity-50"
            >
              {sealBusy === "canopy" ? "SEALING…" : "SEAL CANOPY SAR"}
            </button>
            <button
              type="button"
              disabled={sealBusy !== null}
              onClick={() => void sealScienceEvaluation("dual_grade")}
              className="min-h-[40px] border border-[var(--c-steward)] bg-[var(--c-steward)] px-3 py-2 text-left uppercase text-[var(--parchment)] disabled:opacity-50"
            >
              {sealBusy === "dual_grade" ? "SEALING…" : "SEAL DUAL-SIDED GRADE"}
            </button>
          </div>

          {sealMessage && (
            <p className="border border-[var(--status-verified)] bg-fabric-deep px-3 py-2 font-mono text-[11px] text-ink">
              {sealMessage}
            </p>
          )}

          <div className="auctum-table-wrap border border-[var(--hairline)] bg-fabric-deep">
            <table className="auctum-responsive-table w-full text-left font-mono text-[11px]">
              <thead className="border-b border-[var(--hairline)] text-[10px] uppercase text-slate">
                <tr>
                  <th className="px-2.5 py-2">Engine</th>
                  <th className="px-2.5 py-2">Subject</th>
                  <th className="px-2.5 py-2">Verdict</th>
                  <th className="px-2.5 py-2">SHA-256</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--hairline)]">
                {sealedReceipts.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-2.5 py-4 text-center text-slate">
                      No science evaluations sealed in this session yet. Click a seal action above to record one.
                    </td>
                  </tr>
                ) : (
                  sealedReceipts.map((r) => (
                    <tr key={r.id}>
                      <td data-label="Engine" className="px-2.5 py-2 font-semibold text-ink">
                        {r.engine}
                      </td>
                      <td data-label="Subject" className="px-2.5 py-2 text-slate">
                        {r.lotId ?? r.plotId ?? "—"}
                      </td>
                      <td data-label="Verdict" className="px-2.5 py-2 text-ink">
                        {r.verdict}
                      </td>
                      <td data-label="SHA-256" className="px-2.5 py-2 tabular-nums text-[var(--c-steward)]">
                        {r.payloadSha256.slice(0, 12)}…
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
