import { useMemo, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Database,
  Download,
  FlaskConical,
  Sliders,
  Sparkles,
  Thermometer,
} from "lucide-react";
import {
  NATURE_PARAMETER_PRESETS,
  analyzeWithScientificParameters,
  type FermentationTelemetryInput,
  type KDenseStageStatus,
  type ScientificParameters,
} from "@/lib/kdenseWorkflow";
import { useKDenseStream } from "@/hooks/useKDenseStream";
import { enqueueOutboxMutation } from "@/lib/syncOutbox";
import { recordOfflineAudit } from "@/lib/backgroundAuditWorker";

const STATUS_STYLE: Record<KDenseStageStatus, { glyph: string; color: string; bg: string }> = {
  NOMINAL: { glyph: "●", color: "#1F5B3C", bg: "rgba(31,91,60,0.08)" },
  DRIFTING: { glyph: "▲", color: "#8A5A12", bg: "rgba(138,90,18,0.09)" },
  CRITICAL: { glyph: "✖", color: "#8C2F22", bg: "rgba(140,47,34,0.09)" },
};

const TELEMETRY_SCENARIOS: Array<{ label: string; input: FermentationTelemetryInput }> = [
  {
    label: "Huila Pink Bourbon · Washed 36h",
    input: {
      lotCode: "COL-HUI-2601",
      process: "washed",
      brixInitial: 22.1,
      currentPh: 4.38,
      tankTempC: 19.8,
      elapsedHours: 36,
      parchmentMoisturePct: 11.4,
      beanTempC: 33.2,
      ambientRhPct: 62,
      bedDays: 14,
      nightTempC: 17.6,
    },
  },
  {
    label: "Cauca Geisha · Anaerobic 64h (Drifting)",
    input: {
      lotCode: "COL-CAU-2614",
      process: "anaerobic",
      brixInitial: 20.4,
      currentPh: 4.06,
      tankTempC: 25.4,
      elapsedHours: 64,
      parchmentMoisturePct: 12.1,
      beanTempC: 37.2,
      ambientRhPct: 76,
      bedDays: 11,
      nightTempC: 21.8,
    },
  },
  {
    label: "High-Heat Thermal & OTA Risk (Critical)",
    input: {
      lotCode: "BRA-SUL-2609",
      process: "natural",
      brixInitial: 17.2,
      currentPh: 3.84,
      tankTempC: 28.6,
      elapsedHours: 82,
      parchmentMoisturePct: 13.1,
      beanTempC: 40.4,
      ambientRhPct: 84,
      bedDays: 8,
      nightTempC: 24.4,
    },
  },
];

export default function KDenseFermentationWorkbench() {
  const [input, setInput] = useState<FermentationTelemetryInput>(TELEMETRY_SCENARIOS[0].input);
  const [params, setParams] = useState<ScientificParameters>(NATURE_PARAMETER_PRESETS[0]);
  const [showThresholdControls, setShowThresholdControls] = useState(true);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [showKotlin, setShowKotlin] = useState(false);
  const [kotlinSource, setKotlinSource] = useState<string | null>(null);
  const [kotlinLoading, setKotlinLoading] = useState(false);
  const [copiedKotlin, setCopiedKotlin] = useState(false);

  const kdense = useKDenseStream({
    toolSlug: "fermentation-lab",
    personaTier: "farmer",
  });

  const report = useMemo(
    () => analyzeWithScientificParameters(params, input),
    [params, input]
  );
  const overallToken = STATUS_STYLE[report.overallStatus];

  const handleToggleKotlin = async () => {
    const next = !showKotlin;
    setShowKotlin(next);
    if (next && !kotlinSource && !kotlinLoading) {
      setKotlinLoading(true);
      try {
        const res = await fetch("/api/kdense/kotlin-service");
        if (res.ok) {
          const json = (await res.json()) as { source?: string };
          if (json.source) setKotlinSource(json.source);
        }
      } catch {
        setKotlinSource("// Unable to fetch KDenseAnalyticalService.kt from /api/kdense/kotlin-service");
      } finally {
        setKotlinLoading(false);
      }
    }
  };

  const handleCopyKotlin = async () => {
    if (!kotlinSource) return;
    try {
      await navigator.clipboard.writeText(kotlinSource);
      setCopiedKotlin(true);
      setTimeout(() => setCopiedKotlin(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleDownloadKotlin = () => {
    if (!kotlinSource) return;
    const blob = new Blob([kotlinSource], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "KDenseAnalyticalService.kt";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveToOutbox = () => {
    const summary = `K-Dense ${report.overallStatus} [${params.profileId}]: ${input.lotCode} (${input.process}) · TSI ${report.thermalStressIndex.toFixed(2)} · pH ${input.currentPh.toFixed(2)} · ${input.tankTempC.toFixed(1)}°C · est. aw ${report.estimatedWaterActivity.toFixed(3)} · wash in ${report.recommendedWashWindowHours}h`;
    enqueueOutboxMutation({
      entityType: "fermentation_run",
      lotCode: input.lotCode,
      summary,
      payload: {
        ...input,
        profileId: params.profileId,
        thermalStressThresholds: params.thermalStress,
        thermalStressIndex: report.thermalStressIndex,
        overallStatus: report.overallStatus,
        estimatedWaterActivity: report.estimatedWaterActivity,
        recommendedWashWindowHours: report.recommendedWashWindowHours,
        severityTier:
          report.overallStatus === "CRITICAL" ? 2 : report.overallStatus === "DRIFTING" ? 1 : 0,
        protocolId: "KD-FERM-04",
        digestPreview: report.digestPreview,
        notes: summary,
      },
    });
    recordOfflineAudit({
      toolSlug: "fermentation-lab",
      actionType: "KDENSE_SCIENTIFIC_ANALYSIS",
      summary,
      payload: {
        lotCode: input.lotCode,
        profileId: params.profileId,
        overallStatus: report.overallStatus,
        thermalStressIndex: report.thermalStressIndex,
        estimatedWaterActivity: report.estimatedWaterActivity,
        stages: report.stages.map((s) => ({
          id: s.id,
          status: s.status,
          biomarker: s.biomarkerValue,
        })),
      },
    });
    setSavedNotice(
      `Queued ${input.lotCode} structured analysis in Room sync_outbox & audit log (digest ${report.digestPreview.slice(0, 8)}). Click Sync Now in the top telemetry strip to reconcile.`
    );
  };

  const handleGeminiSynthesis = () => {
    void kdense.send(
      `Run a K-Dense Hypothesis -> Biomarker -> Threshold -> Action fermentation & thermal-stress SOP synthesis for lot ${input.lotCode} (${input.process}) using scientific profile "${params.label}". ` +
        `Scientific Thresholds: Tank critical ${params.thermalStress.criticalTankTempC}°C, Bean critical ${params.thermalStress.criticalBeanTempC}°C, Night critical ${params.thermalStress.criticalNightTempC}°C, pH halt ${params.criticalAceticPhFloor}, aw OTA ceiling ${params.criticalOtaWaterActivity}. ` +
        `Live Telemetry: Initial Brix ${input.brixInitial}°, Current pH ${input.currentPh}, Tank Temp ${input.tankTempC}°C at ${input.elapsedHours}h, Night Temp ${input.nightTempC ?? 18.8}°C, Parchment Moisture ${input.parchmentMoisturePct}%, Bean Temp ${input.beanTempC}°C, Ambient RH ${input.ambientRhPct}%, Raised-Bed Day ${input.bedDays}. ` +
        `Calculated TSI=${report.thermalStressIndex}, est. aw=${report.estimatedWaterActivity}, wash window=${report.recommendedWashWindowHours}h, status=${report.overallStatus}.`,
      {
        parametersUsed: params,
        input,
        thermalStressIndex: report.thermalStressIndex,
        estimatedWaterActivity: report.estimatedWaterActivity,
        stages: report.stages,
      }
    );
  };

  // Build SVG polyline points for pH/Ester curve (width 320, height 110)
  const phPoints = report.phCurve
    .map((pt, idx) => {
      const x = 16 + (idx / (report.phCurve.length - 1)) * 288;
      const y = 96 - ((pt.ph - 3.5) / 2.2) * 80;
      return `${x.toFixed(1)},${Math.max(10, Math.min(100, y)).toFixed(1)}`;
    })
    .join(" ");

  const esterPoints = report.phCurve
    .map((pt, idx) => {
      const x = 16 + (idx / (report.phCurve.length - 1)) * 288;
      const y = 96 - (pt.esterIndex / 100) * 80;
      return `${x.toFixed(1)},${Math.max(10, Math.min(100, y)).toFixed(1)}`;
    })
    .join(" ");

  const haltLineY = Math.max(
    14,
    Math.min(96, 96 - ((params.optimalFermentPhMin - 3.5) / 2.2) * 80)
  );

  return (
    <div className="space-y-6">
      {/* Header & Live Status */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--hairline)] pb-4">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
            K-DENSE ANALYTICAL SERVICE · HYPOTHESIS → BIOMARKER → THRESHOLD → ACTION
          </p>
          <h2 className="mt-1 font-display text-2xl text-ink">
            Dynamic Fermentation &amp; Thermal Stress Diagnostic Calculator
          </h2>
          <p className="mt-1 text-xs text-slate">
            Powered by <span className="font-mono text-ink">KDenseAnalyticalService.analyzeWithScientificParameters()</span> grounded in Nature.com thermal stress thresholds, HS-GC-MS volatile ester kinetics, and K-Dense water-activity (<span className="font-mono">aw</span>) isotherms.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className="border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] whitespace-nowrap"
            style={{
              borderColor: overallToken.color,
              color: overallToken.color,
              backgroundColor: overallToken.bg,
            }}
          >
            {overallToken.glyph} STATUS: {report.overallStatus}
          </span>
          <button
            type="button"
            onClick={() => setShowThresholdControls((v) => !v)}
            className="inline-flex items-center gap-1 border border-[var(--hairline)] bg-[var(--parchment)] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-ink hover:border-[var(--ink)]"
          >
            <Sliders size={11} /> {showThresholdControls ? "HIDE THRESHOLDS" : "NATURE.COM THRESHOLDS"}
          </button>
          <button
            type="button"
            onClick={() => void handleToggleKotlin()}
            className="inline-flex items-center gap-1 border border-[var(--hairline)] bg-[var(--parchment)] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-ink hover:border-[var(--ink)]"
          >
            <Code2 size={12} /> {showKotlin ? "HIDE KOTLIN (.KT)" : "KDenseAnalyticalService.kt"}
          </button>
        </div>
      </div>

      {/* Nature.com Scientific Parameter Profile & Thermal Stress Thresholds */}
      <div className="border border-[var(--hairline)] bg-[var(--parchment-deep)]/65 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Thermometer size={13} className="text-oxblood" />
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
              NATURE.COM SCIENTIFIC PARAMETERS &amp; THERMAL STRESS THRESHOLDS
            </span>
          </div>
          <span className="font-mono text-[10px] text-slate tabular-nums">
            PROFILE: {params.profileId} · DIGEST {report.digestPreview.slice(0, 8)}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {NATURE_PARAMETER_PRESETS.map((preset) => {
            const active = params.profileId === preset.profileId;
            return (
              <button
                key={preset.profileId}
                type="button"
                onClick={() => setParams(preset)}
                className={`border px-2.5 py-1 font-mono text-[10px] transition-colors ${
                  active
                    ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--parchment)]"
                    : "border-[var(--hairline)] bg-[var(--parchment)] text-ink hover:border-[var(--ink)]"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {showThresholdControls && (
          <div className="mt-3 grid gap-3 border-t border-[var(--hairline)] pt-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="block">
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                TANK CRIT CEILING (°C)
              </span>
              <input
                type="number"
                step="0.5"
                min={20}
                max={34}
                value={params.thermalStress.criticalTankTempC}
                onChange={(e) =>
                  setParams({
                    ...params,
                    thermalStress: {
                      ...params.thermalStress,
                      criticalTankTempC: Number(e.target.value) || 27.5,
                    },
                  })
                }
                className="mt-1 w-full border border-[var(--hairline)] bg-[var(--parchment)] px-2 py-1 font-mono text-xs tabular-nums text-ink"
              />
            </label>
            <label className="block">
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                PATIO BEAN CRIT (°C)
              </span>
              <input
                type="number"
                step="0.5"
                min={32}
                max={45}
                value={params.thermalStress.criticalBeanTempC}
                onChange={(e) =>
                  setParams({
                    ...params,
                    thermalStress: {
                      ...params.thermalStress,
                      criticalBeanTempC: Number(e.target.value) || 39.5,
                    },
                  })
                }
                className="mt-1 w-full border border-[var(--hairline)] bg-[var(--parchment)] px-2 py-1 font-mono text-xs tabular-nums text-ink"
              />
            </label>
            <label className="block">
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                NIGHT RESPIRATION CRIT (°C)
              </span>
              <input
                type="number"
                step="0.5"
                min={18}
                max={30}
                value={params.thermalStress.criticalNightTempC}
                onChange={(e) =>
                  setParams({
                    ...params,
                    thermalStress: {
                      ...params.thermalStress,
                      criticalNightTempC: Number(e.target.value) || 23.5,
                    },
                  })
                }
                className="mt-1 w-full border border-[var(--hairline)] bg-[var(--parchment)] px-2 py-1 font-mono text-xs tabular-nums text-ink"
              />
            </label>
            <label className="block">
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                VOC PH HALT FLOOR
              </span>
              <input
                type="number"
                step="0.05"
                min={3.7}
                max={4.6}
                value={params.optimalFermentPhMin}
                onChange={(e) =>
                  setParams({
                    ...params,
                    optimalFermentPhMin: Number(e.target.value) || 4.15,
                  })
                }
                className="mt-1 w-full border border-[var(--hairline)] bg-[var(--parchment)] px-2 py-1 font-mono text-xs tabular-nums text-ink"
              />
            </label>
            <label className="block">
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                OTA CRITICAL AW
              </span>
              <input
                type="number"
                step="0.01"
                min={0.55}
                max={0.75}
                value={params.criticalOtaWaterActivity}
                onChange={(e) =>
                  setParams({
                    ...params,
                    criticalOtaWaterActivity: Number(e.target.value) || 0.62,
                  })
                }
                className="mt-1 w-full border border-[var(--hairline)] bg-[var(--parchment)] px-2 py-1 font-mono text-xs tabular-nums text-ink"
              />
            </label>
          </div>
        )}
      </div>

      {/* Telemetry Scenario Loader */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
          LOAD TELEMETRY SCENARIO:
        </span>
        {TELEMETRY_SCENARIOS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              setInput(p.input);
              setSavedNotice(null);
            }}
            className="border border-[var(--hairline)] bg-[var(--parchment-deep)] px-2.5 py-1 font-mono text-[10px] text-ink hover:border-[var(--oxblood)]"
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Main Asymmetric Console: Left Controls, Right Structured Analysis */}
      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        {/* Left: Telemetry Inputs */}
        <div className="space-y-4 border border-[var(--hairline)] bg-[var(--parchment)] p-4">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
            WET-MILL &amp; PATIO SENSORS
          </p>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                LOT CODE
              </span>
              <input
                value={input.lotCode}
                onChange={(e) => setInput({ ...input, lotCode: e.target.value })}
                className="mt-1 w-full border border-[var(--hairline)] bg-transparent px-2 py-1 font-mono text-xs text-ink"
              />
            </label>
            <label className="block">
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                PROCESS
              </span>
              <select
                value={input.process}
                onChange={(e) =>
                  setInput({
                    ...input,
                    process: e.target.value as FermentationTelemetryInput["process"],
                  })
                }
                className="mt-1 w-full border border-[var(--hairline)] bg-transparent px-2 py-1 font-mono text-xs text-ink"
              >
                <option value="washed">Washed</option>
                <option value="honey">Honey</option>
                <option value="natural">Natural</option>
                <option value="anaerobic">Anaerobic</option>
              </select>
            </label>
          </div>

          {(
            [
              ["brixInitial", "INITIAL CHERRY BRIX (°Bx)", 14, 26, 0.1, "°Bx"],
              ["currentPh", "CURRENT TANK pH", 3.5, 5.5, 0.02, "pH"],
              ["tankTempC", "TANK TEMPERATURE (°C)", 12, 34, 0.2, "°C"],
              ["nightTempC", "NIGHT AMBIENT TEMP (°C)", 12, 29, 0.2, "°C"],
              ["elapsedHours", "ELAPSED FERMENTATION (H)", 6, 120, 1, "h"],
              ["parchmentMoisturePct", "PARCHMENT MOISTURE (%)", 9.0, 16.0, 0.1, "%"],
              ["beanTempC", "PATIO BEAN TEMP (°C)", 24, 45, 0.2, "°C"],
              ["ambientRhPct", "AMBIENT RELATIVE HUMIDITY", 40, 95, 1, "%"],
              ["bedDays", "RAISED-BED DRYING DAYS", 1, 28, 1, "d"],
            ] as const
          ).map(([key, label, min, max, step, unit]) => {
            const val = key === "nightTempC" ? (input.nightTempC ?? 18.8) : input[key];
            return (
              <label key={key} className="block">
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="text-slate">{label}</span>
                  <span className="font-semibold text-ink tabular-nums">
                    {val}
                    {unit}
                  </span>
                </div>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={step}
                  value={val}
                  onChange={(e) => setInput({ ...input, [key]: Number(e.target.value) })}
                  className="mt-1 w-full accent-[var(--oxblood)]"
                />
              </label>
            );
          })}

          <div className="flex flex-col gap-2 border-t border-[var(--hairline)] pt-3">
            <button
              type="button"
              onClick={handleSaveToOutbox}
              className="inline-flex items-center justify-center gap-1.5 border border-[var(--ink)] bg-[var(--ink)] px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--parchment)] hover:opacity-90"
            >
              <Database size={12} /> SAVE TO ROOM SYNC_OUTBOX
            </button>
            <button
              type="button"
              onClick={handleGeminiSynthesis}
              disabled={kdense.streaming}
              className="inline-flex items-center justify-center gap-1.5 border border-[var(--oxblood)] bg-[var(--oxblood)] px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--parchment)] disabled:opacity-45"
            >
              <Sparkles size={12} />
              {kdense.streaming ? "RUNNING K-DENSE GEMINI…" : "SYNTHESIZE GEMINI K-DENSE SOP"}
            </button>
          </div>
          {savedNotice && <p className="font-mono text-[10px] text-[#1F5B3C]">{savedNotice}</p>}
        </div>

        {/* Right: Structured Analysis Readouts, 4-Stage Matrix, Curves, Live Kotlin Source */}
        <div className="space-y-4">
          {/* 4-Column Precision Telemetry Readout Strip */}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="border border-[var(--hairline)] bg-[var(--parchment)] p-3">
              <span className="block font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                THERMAL STRESS INDEX
              </span>
              <strong
                className="mt-1 block font-mono text-xl tabular-nums"
                style={{
                  color:
                    report.thermalStressIndex >= 1.0
                      ? "#8C2F22"
                      : report.thermalStressIndex > 0.25
                      ? "#8A5A12"
                      : "#1F5B3C",
                }}
              >
                {report.thermalStressIndex.toFixed(2)} TSI
              </strong>
              <span className="font-mono text-[9px] text-slate">
                CRIT ≥ 1.00 ({params.thermalStress.criticalBeanTempC}°C)
              </span>
            </div>
            <div className="border border-[var(--hairline)] bg-[var(--parchment)] p-3">
              <span className="block font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                EST. WATER ACTIVITY
              </span>
              <strong
                className="mt-1 block font-mono text-xl tabular-nums"
                style={{
                  color:
                    report.estimatedWaterActivity > params.criticalOtaWaterActivity
                      ? "#8C2F22"
                      : report.estimatedWaterActivity > params.optimalWaterActivityMax
                      ? "#8A5A12"
                      : "#1F5B3C",
                }}
              >
                {report.estimatedWaterActivity.toFixed(3)} aw
              </strong>
              <span className="font-mono text-[9px] text-slate">
                SAFE: {params.optimalWaterActivityMin}–{params.optimalWaterActivityMax}
              </span>
            </div>
            <div className="border border-[var(--hairline)] bg-[var(--parchment)] p-3">
              <span className="block font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                WASH WINDOW ETA
              </span>
              <strong className="mt-1 block font-mono text-xl text-oxblood tabular-nums">
                {report.recommendedWashWindowHours === 0
                  ? "FLUSH NOW"
                  : `${report.recommendedWashWindowHours} h`}
              </strong>
              <span className="font-mono text-[9px] text-slate">
                −{report.estimatedPhDropRate.toFixed(3)} pH/h
              </span>
            </div>
            <div className="border border-[var(--hairline)] bg-[var(--parchment)] p-3">
              <span className="block font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                PROJECTED CUP DELTA
              </span>
              <span className="mt-1 block text-xs font-medium leading-snug text-ink">
                {report.projectedCupImpact}
              </span>
            </div>
          </div>

          {/* Hypothesis -> Biomarker -> Threshold -> Action Matrix */}
          <div className="border border-[var(--hairline)] bg-[var(--parchment)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] bg-[var(--parchment-deep)] px-4 py-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink">
                <FlaskConical size={12} className="text-oxblood" />
                HYPOTHESIS → BIOMARKER → THRESHOLD → ACTION ANALYSIS
              </span>
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate tabular-nums">
                {report.stages.length} SCIENTIFIC STAGES · LIVE PARITY
              </span>
            </div>

            <div className="divide-y divide-[var(--hairline)]">
              {report.stages.map((st) => {
                const tok = STATUS_STYLE[st.status];
                return (
                  <div key={st.id} className="grid gap-3 p-4 md:grid-cols-4">
                    <div>
                      <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
                        1 · HYPOTHESIS
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-ink">{st.hypothesis}</p>
                      <p className="mt-1 font-mono text-[9px] text-slate">{st.citation}</p>
                    </div>

                    <div>
                      <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
                        2 · BIOMARKER ({st.biomarkerLabel})
                      </p>
                      <p className="mt-1 font-mono text-xs font-semibold text-ink tabular-nums">
                        {st.biomarkerValue}
                      </p>
                      <p className="mt-1 font-mono text-[9px] text-slate tabular-nums">
                        CONFIDENCE {(st.confidence * 100).toFixed(0)}%
                      </p>
                    </div>

                    <div>
                      <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
                        3 · THRESHOLD &amp; STATE
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-slate tabular-nums">
                        {st.thresholdSpec}
                      </p>
                      <span
                        className="mt-1.5 inline-block border px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.12em]"
                        style={{
                          borderColor: tok.color,
                          color: tok.color,
                          backgroundColor: tok.bg,
                        }}
                      >
                        {tok.glyph} {st.status}
                      </span>
                    </div>

                    <div>
                      <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-oxblood">
                        4 · ACTION PROTOCOL
                      </p>
                      <p className="mt-1 text-xs font-medium leading-relaxed text-ink">
                        {st.actionProtocol}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Inline Telemetry SVG Curve & Drying Schedule */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="border border-[var(--hairline)] bg-[var(--parchment)] p-4">
              <div className="flex items-center justify-between font-mono text-[10px]">
                <span className="font-semibold uppercase tracking-[0.12em] text-ink">
                  PH &amp; VOC ESTER KINETIC CURVE
                </span>
                <span className="text-slate">INK: pH · OXBLOOD: ESTER INDEX</span>
              </div>
              <svg
                viewBox="0 0 320 112"
                className="mt-2 h-28 w-full border border-[var(--hairline)] bg-[var(--parchment-deep)]"
                role="img"
                aria-label="Fermentation pH and volatile ester curve"
              >
                <line
                  x1="16"
                  y1={haltLineY}
                  x2="304"
                  y2={haltLineY}
                  stroke="#8C2F22"
                  strokeDasharray="3 3"
                  strokeOpacity="0.55"
                />
                <text x="20" y={Math.max(12, haltLineY - 4)} fill="#8C2F22" fontSize="7" fontFamily="monospace">
                  pH {params.optimalFermentPhMin.toFixed(2)} HALT LINE
                </text>
                <polyline fill="none" stroke="#17231D" strokeWidth="2" points={phPoints} />
                <polyline
                  fill="none"
                  stroke="#8C2F22"
                  strokeWidth="1.75"
                  strokeDasharray="4 2"
                  points={esterPoints}
                />
              </svg>
            </div>

            <div className="border border-[var(--hairline)] bg-[var(--parchment)] p-4">
              <div className="flex items-center justify-between font-mono text-[10px]">
                <span className="font-semibold uppercase tracking-[0.12em] text-ink">
                  RAISED-BED MOISTURE &amp; AW SCHEDULE
                </span>
                <span className="text-slate">DAYS 0 → 21</span>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-1.5 font-mono text-[10px] tabular-nums">
                {report.dryingCurve.map((pt) => (
                  <div
                    key={pt.day}
                    className="border border-[var(--hairline)] bg-[var(--parchment-deep)] px-2 py-1.5"
                  >
                    <span className="block text-[9px] text-slate">DAY {pt.day}</span>
                    <strong className="text-ink">{pt.moisturePct}%</strong>
                    <span className="block text-[9px] text-[#1F5B3C]">aw {pt.aw.toFixed(2)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Live Gemini K-Dense Stream Output */}
          {(kdense.streaming || kdense.text || kdense.error) && (
            <div className="border border-[var(--oxblood)] bg-[var(--parchment-deep)] p-4">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-oxblood">
                GEMINI K-DENSE SCIENTIFIC SYNTHESIS{" "}
                {kdense.streaming
                  ? "· STREAMING…"
                  : kdense.provenanceToken
                  ? `· ${kdense.provenanceToken}`
                  : ""}
              </p>
              {kdense.error ? (
                <p className="mt-2 font-mono text-xs text-oxblood">{kdense.error}</p>
              ) : (
                <div className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-ink">
                  {kdense.text || "Synthesizing peer-reviewed fermentation protocol…"}
                </div>
              )}
            </div>
          )}

          {/* Live Kotlin KDenseAnalyticalService.kt Source Inspector (fetched from disk, zero stubs) */}
          {showKotlin && (
            <div className="border border-[var(--hairline)] bg-[#17231D] p-4 text-[#F1F2EA]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.14em]">
                  android/app/src/main/java/coffee/auctum/app/kdense/KDenseAnalyticalService.kt
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyKotlin()}
                    disabled={!kotlinSource}
                    className="inline-flex items-center gap-1 border border-white/30 px-2 py-0.5 font-mono text-[10px] uppercase hover:bg-white/10 disabled:opacity-40"
                  >
                    {copiedKotlin ? <Check size={11} /> : <Copy size={11} />}
                    {copiedKotlin ? "COPIED" : "COPY"}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadKotlin}
                    disabled={!kotlinSource}
                    className="inline-flex items-center gap-1 border border-white/30 px-2 py-0.5 font-mono text-[10px] uppercase hover:bg-white/10 disabled:opacity-40"
                  >
                    <Download size={11} /> .KT
                  </button>
                </div>
              </div>
              <pre className="mt-2 max-h-80 overflow-auto font-mono text-[11px] leading-relaxed">
                {kotlinLoading
                  ? "Loading KDenseAnalyticalService.kt from server…"
                  : kotlinSource || "No source loaded."}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
