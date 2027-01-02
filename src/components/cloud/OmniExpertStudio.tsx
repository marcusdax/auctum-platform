import { deskFetch } from "@/lib/deskServer";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Play, Square } from "lucide-react";
import { CONSTANTS, parseHundredths, sharePctForScore } from "@/lib/education/policy";
import { speak } from "@/lib/offline";
import {
  computeCanephoraRtdEconomics,
  GLOBAL_HUB_COMPLIANCE_MATRIX,
} from "../../../packages/domain/src/exceptions.ts";

type PillarId = "agronomy" | "fermentation" | "grading" | "trademath" | "compliance" | "hubs";

interface QuizQuestion {
  prompt: string;
  options: string[];
  correctIndex: number;
  rationale: string;
}

interface PillarMeta {
  id: PillarId;
  code: string;
  label: string;
  title: string;
  summary: string;
  narration: string;
  quiz: QuizQuestion;
}

const PILLARS: PillarMeta[] = [
  {
    id: "agronomy",
    code: "01",
    label: "CULTIVATION & AGRONOMY",
    title: "Canopy, Soil pH, Elevation & Pathology Triage",
    summary:
      "Calibrate shade density, soil acidity, and elevation niches while separating Hemileia vastatrix leaf rust from Cercospora leaf spot under Hugging Face ConvNeXt pathology markers.",
    narration:
      "Module one, cultivation and agronomy. Maintain coffee agroforestry shade canopy between thirty and fifty percent to buffer nocturnal respiration below twenty-one degrees Celsius. Distinguish orange powdery urediniospores on the leaf underside, which indicate Hemileia vastatrix leaf rust, from bullseye necrotic rings caused by Cercospora.",
    quiz: {
      prompt:
        "Which visual marker separates Hemileia vastatrix coffee leaf rust from Cercospora leaf spot in field macro photography?",
      options: [
        "Orange powdery spore masses strictly on the abaxial leaf underside with upper yellow chlorotic halos",
        "Concentric tan-gray bullseye lesions bounded by a bright red ring on sun-exposed upper leaves",
        "Silvery webbing along primary lateral branches without foliar lesions",
      ],
      correctIndex: 0,
      rationale:
        "Leaf rust forms powdery orange-yellow urediniospore clusters on the underside of the leaf, whereas Cercospora forms necrotic upper-surface eye spots linked to potassium or nitrogen stress.",
    },
  },
  {
    id: "fermentation",
    code: "02",
    label: "FERMENTATION & DRYING",
    title: "K-Dense Anaerobic Controls & Water Activity Safety",
    summary:
      "Simulate tank pH, initial mucilage Brix, fermentation temperature, and drying water activity to enforce HS-GC-MS volatile halt rules and aw <= 0.60 mold protection.",
    narration:
      "Module two, fermentation and post-harvest engineering. Halt anaerobic fermentation promptly when tank pH crosses three point eight zero or headspace chromatography detects elevated acetic or butyric drift. Target green bean water activity between zero point five three and zero point five eight before parchment storage.",
    quiz: {
      prompt:
        "What maximum water activity (aw) ceiling prevents mold proliferation and preserves green coffee cup stability during long-haul parchment storage?",
      options: [
        "aw <= 0.60 (optimal storage band 0.53 to 0.58)",
        "aw <= 0.72 so green beans stay pliable in transit",
        "aw <= 0.85 during wet-mill conditioning",
      ],
      correctIndex: 0,
      rationale:
        "Maintaining water activity at or below 0.60 stops Aspergillus ochraceus mold growth and prevents rapid phenolic aging.",
    },
  },
  {
    id: "grading",
    code: "03",
    label: "SENSORY & GRADING",
    title: "350g Green Defect Equivalents & SCA Balance",
    summary:
      "Calculate Category 1 and Category 2 green defect counts per 350g sample, check Exhibit A moisture bands, and calibrate cupper variance against the panel average.",
    narration:
      "Module three, sensory and green grading calibration. Weigh three hundred fifty grams of green coffee and count full black, full sour, and pod defects as Category one primary defects. Combine moisture verification inside ten point five to twelve point five percent with standardized SCA cupping scores.",
    quiz: {
      prompt:
        "How many Category 1 (Primary) defects are permitted in a 350g sample of Specialty Grade green Arabica under standardized grading rules?",
      options: [
        "Zero Category 1 defects and at most five total Category 2 equivalents",
        "Up to three Category 1 defects if cup score exceeds 84",
        "Up to eight primary equivalents when moisture is below 11%",
      ],
      correctIndex: 0,
      rationale:
        "Specialty Grade green coffee allows zero Category 1 (Primary) defects and no more than five total full defect equivalents in a 350g sample.",
    },
  },
  {
    id: "trademath",
    code: "04",
    label: "TRUE PRICE & 80/20 MATH",
    title: "AUCTUM $3.00/lb Floor, Cup Ladder & Collector Split",
    summary:
      "Model non-negotiable farm-gate floor payouts, Cup Score Revenue-Share Tiers (50/35/20/10%), and Exhibit C 80/20 Collector pass-through settlement receipts.",
    narration:
      "Module four, true price and eighty-twenty trade math. Every verified lot settles a non-negotiable floor of three dollars per pound green weight regardless of market futures. Verified net surplus flows by cup score tier, and attested collectors pass through at least eighty percent of revenue share directly to the named farmer.",
    quiz: {
      prompt:
        "When an attested Origin Collector aggregates a lot scoring 86.5 SCA points with $1,000 in verified net surplus, how much of that revenue share reaches the farmer?",
      options: [
        "$400.00 (50% Tier 1 share = $500, multiplied by >= 80% collector pass-through)",
        "$200.00 (20% flat collector share paid at harvest)",
        "$100.00 after deducting port handling charges from the floor",
      ],
      correctIndex: 0,
      rationale:
        "A cup score >= 86 earns a 50% revenue share ($500), and Exhibit C requires >= 80% pass-through ($400) to the named farmer while the floor remains 100% protected.",
    },
  },
  {
    id: "compliance",
    code: "05",
    label: "LEGAL TRADE & EUDR",
    title: "Documented EUDR Polygons, Soluble 2.6:1 & HS Tariffs",
    summary:
      "Prepare documented legal compliance dossiers for EU Deforestation Regulation Article 9, TRACES-NT due diligence statements, Dec 30 2027 Soluble Coffee mass-balance, and HS customs codes.",
    narration:
      "Module five, documented legal trade and EU Deforestation Regulation compliance. Capture six-decimal WGS84 perimeter polygons for parcels above four hectares, verify pre-December thirty-first twenty-twenty canopy baselines via Sentinel-2, and maintain documented two point six to one green-bean equivalent mass balance for soluble coffee exports.",
    quiz: {
      prompt:
        "What documented mass-balance conversion ratio applies to EU Deforestation Regulation soluble coffee compliance by December 30, 2027?",
      options: [
        "2.6 kg verified deforestation-free green bean equivalent per 1.0 kg soluble coffee",
        "1.1 kg green bean equivalent per 1.0 kg spray-dried instant powder",
        "5.0 kg green bean equivalent regardless of roast loss",
      ],
      correctIndex: 0,
      rationale:
        "Documented soluble coffee extraction converts 2.6 kg of verified green coffee per 1.0 kg of soluble solids, requiring full Article 9 geolocation dossiers across the mass balance.",
    },
  },
  {
    id: "hubs",
    code: "06",
    label: "IP, CANEPHORA RTD & 7-HUB LEGAL",
    title: "Fermentation IP Safeguards, CANEPHORA RTD & 7-Hub Corridors",
    summary:
      "Protect starter-culture and sensory flavor formulas as trade secrets, model CANEPHORA Fine Robusta RTD unit economics on the $3.00/lb floor, and check documented legal compliance across VN, BR, CO, DE, CH, US, and CN hubs.",
    narration:
      "Module six, intellectual property, Canephora ready-to-drink unit economics, and seven-hub legal corridor compliance. Keep fermentation starter ratios and gas chromatography logs inside encrypted vaults under signed non-disclosure agreements, verify exact bean dosage per can at the three-dollar floor, and prepare complete legal customs dossiers for EU, Swiss, United States, and China ports.",
    quiz: {
      prompt:
        "How does AUCTUM protect proprietary fermentation and flavor IP while proving provenance across international import hubs?",
      options: [
        "Store raw starter logs in private vaults under signed NDAs while publishing SHA-256 batch digests and filing trademarks in Nice Classes 30, 32, and 43",
        "Publish raw starter strain ratios and supplier contact lists on public consumer QR labels",
        "Skip pre-shipment CIFER and TRACES-NT filings until customs inspection",
      ],
      correctIndex: 0,
      rationale:
        "Trade secrets (NDAs plus Ring 3 encrypted starter/VOC vaults) paired with public SHA-256 digests and Nice Class 30/32/43 trademarks preserve formulation IP without weakening legal import documentation.",
    },
  },
];

function StatusTag({ level, label }: { level: "nominal" | "review" | "breach"; label: string }) {
  const map = {
    nominal: { symbol: "●", color: "var(--status-verified)", border: "var(--status-verified)" },
    review: { symbol: "▲", color: "var(--status-review)", border: "var(--status-review)" },
    breach: { symbol: "✖", color: "var(--status-flagged)", border: "var(--status-flagged)" },
  } as const;
  const s = map[level];
  return (
    <span
      className="inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] whitespace-nowrap shrink-0 bg-burlap-card"
      style={{ color: s.color, borderColor: s.border }}
    >
      <span aria-hidden="true">{s.symbol}</span>
      {label}
    </span>
  );
}

export default function OmniExpertStudio({ accent = "var(--oxblood)" }: { accent?: string }) {
  const [activeId, setActiveId] = useState<PillarId>("agronomy");
  const [speakingId, setSpeakingId] = useState<PillarId | null>(null);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const stopAudioRef = useRef<(() => void) | null>(null);

  // Pillar 1: Agronomy state
  const [shadePct, setShadePct] = useState(40);
  const [soilPh, setSoilPh] = useState(5.6);
  const [elevationMasl, setElevationMasl] = useState(1450);

  // Pillar 2: Fermentation state
  const [processMethod, setProcessMethod] = useState<"washed" | "honey" | "anaerobic">("anaerobic");
  const [tankPh, setTankPh] = useState(3.95);
  const [brix, setBrix] = useState(18);
  const [ambientC, setAmbientC] = useState(21);
  const [waterActivity, setWaterActivity] = useState(0.56);

  // Pillar 3: Grading state
  const [cat1Count, setCat1Count] = useState(0);
  const [cat2Count, setCat2Count] = useState(3);
  const [moisturePct, setMoisturePct] = useState(11.2);
  const [cupScore, setCupScore] = useState(86.25);

  // Pillar 4: Trade math state
  const [lotPounds, setLotPounds] = useState(1000);
  const [tradeCupScore, setTradeCupScore] = useState(86);
  const [netSurplusUsd, setNetSurplusUsd] = useState(1500);
  const [channelMode, setChannelMode] = useState<"direct" | "collector">("collector");

  // Pillar 5: Compliance state
  const [checklist, setChecklist] = useState<Record<string, boolean>>({
    wgs84Polygon: true,
    sentinelBaseline: true,
    tenureReceipt: true,
    tracesDds: false,
  });
  const [solubleKg, setSolubleKg] = useState(500);
  const [hsCode, setHsCode] = useState<"0901.11" | "0901.12" | "0901.21" | "2101.11">("0901.11");

  // Pillar 6: IP Safeguards, CANEPHORA RTD & 7-Hub Legal Navigator state
  const [ipChecks, setIpChecks] = useState<Record<string, boolean>>({
    signedNdas: true,
    vaultStarterLogs: true,
    defensiveShaDigest: true,
    trademarkClasses: false,
  });
  const [selectedCorridorId, setSelectedCorridorId] = useState("VN-EU-DE");
  const [rtdGreenUsdPerLb, setRtdGreenUsdPerLb] = useState("3.2500");
  const [rtdCupScore, setRtdCupScore] = useState(82);
  const [rtdExtractionPct, setRtdExtractionPct] = useState(21.0);
  const [rtdTdsPct, setRtdTdsPct] = useState(1.45);
  const [rtdCanMl, setRtdCanMl] = useState(250);
  const [advisorBusy, setAdvisorBusy] = useState(false);
  const [advisorResult, setAdvisorResult] = useState<{
    advisory: string;
    modelUsed: string;
    promptSha256: string;
  } | null>(null);

  // Quiz answers per pillar
  const [quizChoices, setQuizChoices] = useState<Partial<Record<PillarId, number>>>({});

  useEffect(() => {
    return () => {
      stopAudioRef.current?.();
    };
  }, []);

  const currentPillar = PILLARS.find((p) => p.id === activeId) ?? PILLARS[0];

  const toggleListen = (pillar: PillarMeta) => {
    if (speakingId === pillar.id) {
      stopAudioRef.current?.();
      stopAudioRef.current = null;
      setSpeakingId(null);
      return;
    }
    stopAudioRef.current?.();
    setSpeechNotice(null);
    const res = speak(pillar.narration, "en-US", () => {
      setSpeakingId(null);
      stopAudioRef.current = null;
    });
    if (!res) {
      setSpeechNotice("Device speech synthesis is unavailable in this browser; read the protocol card below.");
      return;
    }
    stopAudioRef.current = res.stop;
    setSpeakingId(pillar.id);
    setSpeechNotice(`Speaking via ${res.usedLang}`);
  };

  // --- Computed telemetry ---
  // 1. Agronomy
  const speciesSuitability =
    elevationMasl >= 1200
      ? "Highland Arabica (Bourbon / Typica / Caturra)"
      : elevationMasl >= 700
        ? "Fine Robusta & Mid-Slope Hybrid Canopy"
        : "Lowland Fine Robusta / Liberica Shade System";
  const agronomyStatus: "nominal" | "review" | "breach" =
    soilPh >= 5.0 && soilPh <= 6.2 && shadePct >= 25 && shadePct <= 55
      ? "nominal"
      : soilPh < 4.5 || soilPh > 6.8 || shadePct < 15
        ? "breach"
        : "review";

  // 2. Fermentation
  const fermStatus: "nominal" | "review" | "breach" =
    waterActivity > 0.62 || tankPh < 3.55 || ambientC > 29
      ? "breach"
      : waterActivity > 0.58 || tankPh < 3.8 || ambientC > 25
        ? "review"
        : "nominal";

  // 3. Grading
  const totalDefects = cat1Count + cat2Count;
  const moistureOk = moisturePct >= 10.5 && moisturePct <= 12.5;
  const gradeLabel =
    cat1Count === 0 && totalDefects <= 5 && moistureOk && cupScore >= 80
      ? "SPECIALTY GRADE (CLEAN)"
      : cat1Count <= 3 && totalDefects <= 23 && moistureOk
        ? "PREMIUM COMMERCIAL / HOLD FOR RE-SORT"
        : "BELOW STANDARD / QUARANTINE";
  const gradeStatus: "nominal" | "review" | "breach" =
    cat1Count === 0 && totalDefects <= 5 && moistureOk ? "nominal" : moistureOk ? "review" : "breach";

  // 4. Trade math (derived strictly from policy CONSTANTS)
  const floorPerLb = parseHundredths(CONSTANTS.floorPerLb) / 100;
  const floorTotalUsd = lotPounds * floorPerLb;
  const sharePct = sharePctForScore(tradeCupScore);
  const totalShareUsd = (netSurplusUsd * sharePct) / 100;
  const farmerShareUsd =
    channelMode === "collector"
      ? (totalShareUsd * CONSTANTS.collectorPassThroughPct) / 100
      : totalShareUsd;
  const collectorCapUsd =
    channelMode === "collector"
      ? (totalShareUsd * CONSTANTS.collectorRetainMaxPct) / 100
      : 0;
  const farmerTotalUsd = floorTotalUsd + farmerShareUsd;
  const farmerEffectivePerLb = lotPounds > 0 ? farmerTotalUsd / lotPounds : floorPerLb;

  // 5. EUDR Legal Compliance
  const checkedCount = Object.values(checklist).filter(Boolean).length;
  const greenEqKg = solubleKg * 2.6;
  const complianceStatus: "nominal" | "review" | "breach" =
    checkedCount === 4 ? "nominal" : checkedCount >= 2 ? "review" : "breach";

  // 6. IP Safeguards, CANEPHORA RTD & 7-Hub Legal
  const rtdEconomics = computeCanephoraRtdEconomics({
    greenUsdPerLb: Number.isFinite(Number(rtdGreenUsdPerLb)) ? Number(rtdGreenUsdPerLb).toFixed(4) : "3.2500",
    cupScore: rtdCupScore,
    roastLossPct: 14.5,
    extractionYieldPct: rtdExtractionPct,
    brewStrengthTdsPct: rtdTdsPct,
    canVolumeMl: rtdCanMl,
    packagingAndRetortUsd: "0.4800",
    wholesaleCanPriceUsd: "2.3500",
  });
  const activeCorridor =
    GLOBAL_HUB_COMPLIANCE_MATRIX.find((c) => c.corridorId === selectedCorridorId) ?? GLOBAL_HUB_COMPLIANCE_MATRIX[0];
  const ipReadyCount = Object.values(ipChecks).filter(Boolean).length;
  const hubsStatus: "nominal" | "review" | "breach" =
    !rtdEconomics.floorCompliant ? "breach" : ipReadyCount >= 3 ? "nominal" : "review";

  const requestOmniAdvisor = async () => {
    setAdvisorBusy(true);
    try {
      const res = await deskFetch("/api/ai/omni-advisor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pillar: activeId,
          lotCode: "VN-DL-2701",
          process: processMethod,
          tankPh,
          brix,
          corridorId: selectedCorridorId,
          greenUsdPerLb: Number(rtdGreenUsdPerLb).toFixed(4),
          cupScore: rtdCupScore,
          extractionYieldPct: rtdExtractionPct,
          brewStrengthTdsPct: rtdTdsPct,
          canVolumeMl: rtdCanMl,
        }),
      });
      const json = await res.json();
      if (res.ok && json.advisory) {
        setAdvisorResult({
          advisory: json.advisory,
          modelUsed: json.modelUsed,
          promptSha256: json.promptSha256,
        });
      }
    } finally {
      setAdvisorBusy(false);
    }
  };

  const hsDetails: Record<typeof hsCode, { label: string; filing: string }> = {
    "0901.11": {
      label: "Unroasted coffee, not decaffeinated",
      filing: "Full EUDR Art. 9 polygon dossier + TRACES-NT DDS + green phytosanitary certificate",
    },
    "0901.12": {
      label: "Unroasted coffee, decaffeinated",
      filing: "Original green lot EUDR DDS reference + solvent-free Swiss/CO2 extraction certificate",
    },
    "0901.21": {
      label: "Roasted coffee, not decaffeinated",
      filing: "Linked input DDS reference + roastery shrinkage ledger + GS1 Digital Link lot ID",
    },
    "2101.11": {
      label: "Soluble coffee extracts & concentrates",
      filing: "2.6:1 green-bean equivalent mass-balance ledger required for EU compliance by Dec 30, 2027",
    },
  };

  const quizPicked = quizChoices[currentPillar.id];
  const quizCorrect = quizPicked === currentPillar.quiz.correctIndex;

  return (
    <section
      className="mt-8 border border-[var(--hairline)] bg-burlap-card p-5 md:p-6"
      aria-label="Coffee Omni-Expert Agronomic and Legal Compliance Studio"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--hairline)] pb-4">
        <div className="max-w-3xl">
          <p className="kicker" style={{ color: accent }}>
            COFFEE OMNI-EXPERT STUDIO · SIX-PILLAR INTERACTIVE LAB
          </p>
          <h2 className="statement mt-2 text-2xl text-ink md:text-3xl">
            Agronomy, Fermentation, Grading, 80/20 Math &amp; Documented Legal Trade
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-slate">
            Adjust field parameters below to inspect cultivar suitability, K-Dense fermentation thresholds, 350g green defect rules, collector pass-through settlements, and documented EU Deforestation Regulation filings.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => toggleListen(currentPillar)}
            className="inline-flex items-center gap-2 border border-[var(--ink)] bg-burlap-card px-3.5 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-ink whitespace-nowrap shrink-0 hover:border-[var(--oxblood)]"
          >
            {speakingId === currentPillar.id ? <Square size={12} /> : <Play size={12} />}
            {speakingId === currentPillar.id ? "STOP AUDIO" : "LISTEN TO BRIEF"}
          </button>
        </div>
      </div>

      {speechNotice && (
        <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{speechNotice}</p>
      )}

      {/* Pillar selector bar */}
      <div className="mt-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Curriculum studio modules">
        {PILLARS.map((p) => {
          const active = p.id === activeId;
          return (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveId(p.id)}
              className={`border px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? "border-[var(--ink)] bg-fabric-ink text-[var(--parchment)]"
                  : "border-[var(--hairline)] bg-fabric-deep text-ink hover:border-[var(--ink)]"
              }`}
            >
              {p.code} · {p.label}
            </button>
          );
        })}
      </div>

      {/* Two-zone interactive lab layout */}
      <div className="mt-5 grid gap-5 lg:grid-cols-[1.25fr_1fr]">
        {/* Interactive Simulator Canvas */}
        <div className="border border-[var(--hairline)] bg-fabric-deep p-4 md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
                MODULE {currentPillar.code} INTERACTIVE SIMULATOR
              </p>
              <h3 className="mt-0.5 font-display text-xl text-ink">{currentPillar.title}</h3>
            </div>
            {activeId === "agronomy" && (
              <StatusTag
                level={agronomyStatus}
                label={agronomyStatus === "nominal" ? "CANOPY NOMINAL" : agronomyStatus === "review" ? "TUNE SOIL / SHADE" : "STRESS RISK"}
              />
            )}
            {activeId === "fermentation" && (
              <StatusTag
                level={fermStatus}
                label={fermStatus === "nominal" ? "CURVE NOMINAL" : fermStatus === "review" ? "MONITOR VOC / AW" : "HALT & AERATE"}
              />
            )}
            {activeId === "grading" && (
              <StatusTag
                level={gradeStatus}
                label={gradeStatus === "nominal" ? "SPECIALTY CLEAR" : gradeStatus === "review" ? "RE-SORT QUEUE" : "MOISTURE HOLD"}
              />
            )}
            {activeId === "trademath" && <StatusTag level="nominal" label="FLOOR PROTECTED" />}
            {activeId === "compliance" && (
              <StatusTag
                level={complianceStatus}
                label={complianceStatus === "nominal" ? "DOSSIER READY" : complianceStatus === "review" ? "FILING INCOMPLETE" : "DOCS MISSING"}
              />
            )}
            {activeId === "hubs" && (
              <StatusTag
                level={hubsStatus}
                label={hubsStatus === "nominal" ? "IP & FLOOR READY" : hubsStatus === "review" ? "COMPLETE IP GUARD" : "$3.00 FLOOR BREACH"}
              />
            )}
          </div>

          <p className="mt-3 text-xs leading-relaxed text-slate">{currentPillar.summary}</p>

          {/* 1. AGRONOMY CONTROLS & PATHOLOGY */}
          {activeId === "agronomy" && (
            <div className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block border border-[var(--hairline)] bg-burlap-card p-3">
                  <span className="flex justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                    <span>SHADE CANOPY</span>
                    <strong className="tabular-nums text-ink">{shadePct}%</strong>
                  </span>
                  <input
                    type="range"
                    min={5}
                    max={80}
                    step={5}
                    value={shadePct}
                    onChange={(e) => setShadePct(Number(e.target.value))}
                    className="fabric-range mt-2 w-full"
                  />
                </label>

                <label className="block border border-[var(--hairline)] bg-burlap-card p-3">
                  <span className="flex justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                    <span>SOIL pH</span>
                    <strong className="tabular-nums text-ink">{soilPh.toFixed(1)} pH</strong>
                  </span>
                  <input
                    type="range"
                    min={4.0}
                    max={7.2}
                    step={0.1}
                    value={soilPh}
                    onChange={(e) => setSoilPh(Number(e.target.value))}
                    className="fabric-range mt-2 w-full"
                  />
                </label>

                <label className="block border border-[var(--hairline)] bg-burlap-card p-3">
                  <span className="flex justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                    <span>ELEVATION</span>
                    <strong className="tabular-nums text-ink">{elevationMasl} masl</strong>
                  </span>
                  <input
                    type="range"
                    min={300}
                    max={2200}
                    step={50}
                    value={elevationMasl}
                    onChange={(e) => setElevationMasl(Number(e.target.value))}
                    className="fabric-range mt-2 w-full"
                  />
                </label>
              </div>

              <div className="border border-[var(--hairline)] bg-burlap-card p-3.5 font-mono text-xs">
                <p className="text-[10px] uppercase tracking-[0.12em] text-slate">NICHE READOUT</p>
                <p className="mt-1 font-semibold text-ink">{speciesSuitability}</p>
                <p className="mt-1 text-[11px] text-slate">
                  {soilPh < 5.0
                    ? "Apply agricultural lime to raise soil pH toward 5.4-6.0 for root phosphorus uptake."
                    : soilPh > 6.4
                      ? "Elevated pH reduces iron and zinc availability; mulch organic coffee pulp."
                      : "Soil reaction inside target agroforestry range (5.2-6.2 pH)."}
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="border border-[var(--hairline)] bg-burlap-card p-3">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-oxblood">
                    HEMILEIA VASTATRIX (LEAF RUST)
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-ink">
                    Powdery orange-yellow spore masses strictly on the leaf underside; upper leaf develops pale yellow chlorotic halos. Capture underside macro under diffused shade.
                  </p>
                </div>
                <div className="border border-[var(--hairline)] bg-burlap-card p-3">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em]" style={{ color: "var(--gold)" }}>
                    CERCOSPORA COFFEICOLA (EYE SPOT)
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-ink">
                    Circular gray-brown bullseye lesions bounded by a bright red ring on upper foliage; triggered by intense unshaded sun and low potassium nutrition.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* 2. FERMENTATION & POST-HARVEST */}
          {activeId === "fermentation" && (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap gap-2">
                {(["washed", "honey", "anaerobic"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setProcessMethod(m)}
                    className={`border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] whitespace-nowrap shrink-0 ${
                      processMethod === m
                        ? "border-[var(--ink)] bg-fabric-ink text-[var(--parchment)]"
                        : "border-[var(--hairline)] bg-burlap-card text-ink"
                    }`}
                  >
                    {m} PROTOCOL
                  </button>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block border border-[var(--hairline)] bg-burlap-card p-3">
                  <span className="flex justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                    <span>TANK pH HALT</span>
                    <strong className="tabular-nums text-ink">{tankPh.toFixed(2)} pH</strong>
                  </span>
                  <input
                    type="range"
                    min={3.2}
                    max={6.2}
                    step={0.05}
                    value={tankPh}
                    onChange={(e) => setTankPh(Number(e.target.value))}
                    className="fabric-range mt-2 w-full"
                  />
                </label>

                <label className="block border border-[var(--hairline)] bg-burlap-card p-3">
                  <span className="flex justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                    <span>MUCILAGE SUGAR</span>
                    <strong className="tabular-nums text-ink">{brix} °Brix</strong>
                  </span>
                  <input
                    type="range"
                    min={10}
                    max={26}
                    step={1}
                    value={brix}
                    onChange={(e) => setBrix(Number(e.target.value))}
                    className="fabric-range mt-2 w-full"
                  />
                </label>

                <label className="block border border-[var(--hairline)] bg-burlap-card p-3">
                  <span className="flex justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                    <span>AMBIENT TEMP</span>
                    <strong className="tabular-nums text-ink">{ambientC} °C</strong>
                  </span>
                  <input
                    type="range"
                    min={14}
                    max={34}
                    step={1}
                    value={ambientC}
                    onChange={(e) => setAmbientC(Number(e.target.value))}
                    className="fabric-range mt-2 w-full"
                  />
                </label>

                <label className="block border border-[var(--hairline)] bg-burlap-card p-3">
                  <span className="flex justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                    <span>DRYING WATER ACTIVITY</span>
                    <strong className="tabular-nums text-ink">{waterActivity.toFixed(2)} aw</strong>
                  </span>
                  <input
                    type="range"
                    min={0.45}
                    max={0.75}
                    step={0.01}
                    value={waterActivity}
                    onChange={(e) => setWaterActivity(Number(e.target.value))}
                    className="fabric-range mt-2 w-full"
                  />
                </label>
              </div>

              <div className="border border-[var(--hairline)] bg-burlap-card p-3.5 text-xs">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                  K-DENSE SENSOR VERDICT ({processMethod.toUpperCase()})
                </p>
                <p className="mt-1 font-medium text-ink">
                  {waterActivity > 0.6
                    ? "Mold safety breach: water activity exceeds 0.60 aw. Resume raised-bed solar drying immediately."
                    : tankPh < 3.8
                      ? "Acetic/butyric inflection reached: drain fermentation tank and wash clean to prevent phenolic souring."
                      : `Controlled ${processMethod} conversion (${brix} °Brix starting mucilage at ${ambientC}°C) with shelf-stable ${waterActivity.toFixed(2)} aw.`}
                </p>
              </div>
            </div>
          )}

          {/* 3. SENSORY & GREEN GRADING */}
          {activeId === "grading" && (
            <div className="mt-4 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block border border-[var(--hairline)] bg-burlap-card p-3">
                  <span className="flex justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                    <span>CATEGORY 1 PRIMARY (350g)</span>
                    <strong className="tabular-nums text-ink">{cat1Count}</strong>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={8}
                    step={1}
                    value={cat1Count}
                    onChange={(e) => setCat1Count(Number(e.target.value))}
                    className="fabric-range mt-2 w-full"
                  />
                </label>

                <label className="block border border-[var(--hairline)] bg-burlap-card p-3">
                  <span className="flex justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                    <span>CATEGORY 2 SECONDARY (350g)</span>
                    <strong className="tabular-nums text-ink">{cat2Count}</strong>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={20}
                    step={1}
                    value={cat2Count}
                    onChange={(e) => setCat2Count(Number(e.target.value))}
                    className="fabric-range mt-2 w-full"
                  />
                </label>

                <label className="block border border-[var(--hairline)] bg-burlap-card p-3">
                  <span className="flex justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                    <span>GREEN MOISTURE</span>
                    <strong className="tabular-nums text-ink">{moisturePct.toFixed(1)}%</strong>
                  </span>
                  <input
                    type="range"
                    min={9.0}
                    max={13.5}
                    step={0.1}
                    value={moisturePct}
                    onChange={(e) => setMoisturePct(Number(e.target.value))}
                    className="fabric-range mt-2 w-full"
                  />
                </label>

                <label className="block border border-[var(--hairline)] bg-burlap-card p-3">
                  <span className="flex justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                    <span>SCA CUP SCORE</span>
                    <strong className="tabular-nums text-ink">{cupScore.toFixed(2)} pts</strong>
                  </span>
                  <input
                    type="range"
                    min={74}
                    max={92}
                    step={0.25}
                    value={cupScore}
                    onChange={(e) => setCupScore(Number(e.target.value))}
                    className="fabric-range mt-2 w-full"
                  />
                </label>
              </div>

              <div className="border border-[var(--hairline)] bg-burlap-card p-3.5 font-mono text-xs">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-semibold text-ink">{gradeLabel}</span>
                  <span className="tabular-nums text-slate">
                    {totalDefects} DEFECT EQUIV · BAND ±{cupScore >= 86 ? "1.00" : cupScore >= 80 ? "1.50" : "2.00"} PTS
                  </span>
                </div>
                <p className="mt-1 font-sans text-xs text-slate">
                  Exhibit A moisture rule ({CONSTANTS.moistureMinPct}%-{CONSTANTS.moistureMaxPct}%):{" "}
                  {moistureOk ? "Inside settlement band." : "Outside settlement band; route through Track C adjudication."}
                </p>
              </div>
            </div>
          )}

          {/* 4. TRUE PRICE & 80/20 TRADE MATH */}
          {activeId === "trademath" && (
            <div className="mt-4 space-y-4">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["collector", "ORIGIN COLLECTOR (80/20 PASS-THROUGH)"],
                    ["direct", "DIRECT FARM SETTLEMENT (100%)"],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setChannelMode(mode)}
                    className={`border px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] whitespace-nowrap shrink-0 ${
                      channelMode === mode
                        ? "border-[var(--ink)] bg-fabric-ink text-[var(--parchment)]"
                        : "border-[var(--hairline)] bg-burlap-card text-ink"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block border border-[var(--hairline)] bg-burlap-card p-3">
                  <span className="flex justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                    <span>GREEN WEIGHT</span>
                    <strong className="tabular-nums text-ink">{lotPounds.toLocaleString("en-US")} lb</strong>
                  </span>
                  <input
                    type="range"
                    min={250}
                    max={5000}
                    step={250}
                    value={lotPounds}
                    onChange={(e) => setLotPounds(Number(e.target.value))}
                    className="fabric-range mt-2 w-full"
                  />
                </label>

                <label className="block border border-[var(--hairline)] bg-burlap-card p-3">
                  <span className="flex justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                    <span>CUP SCORE TIER</span>
                    <strong className="tabular-nums text-ink">{tradeCupScore} pts</strong>
                  </span>
                  <input
                    type="range"
                    min={70}
                    max={90}
                    step={1}
                    value={tradeCupScore}
                    onChange={(e) => setTradeCupScore(Number(e.target.value))}
                    className="fabric-range mt-2 w-full"
                  />
                </label>

                <label className="block border border-[var(--hairline)] bg-burlap-card p-3">
                  <span className="flex justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                    <span>NET SURPLUS</span>
                    <strong className="tabular-nums text-ink">${netSurplusUsd.toLocaleString("en-US")}</strong>
                  </span>
                  <input
                    type="range"
                    min={500}
                    max={6000}
                    step={250}
                    value={netSurplusUsd}
                    onChange={(e) => setNetSurplusUsd(Number(e.target.value))}
                    className="fabric-range mt-2 w-full"
                  />
                </label>
              </div>

              <dl className="divide-y divide-dotted divide-[var(--hairline)] border border-[var(--hairline)] bg-burlap-card px-4 py-2 font-mono text-xs">
                <div className="flex justify-between py-2">
                  <dt className="text-slate">PROTECTED FLOOR (${CONSTANTS.floorPerLb}/LB × {lotPounds} LB)</dt>
                  <dd className="tabular-nums font-semibold text-ink">${floorTotalUsd.toLocaleString("en-US", { minimumFractionDigits: 2 })}</dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-slate">CUP LADDER SHARE ({sharePct}% OF ${netSurplusUsd})</dt>
                  <dd className="tabular-nums text-ink">${totalShareUsd.toLocaleString("en-US", { minimumFractionDigits: 2 })}</dd>
                </div>
                {channelMode === "collector" && (
                  <div className="flex justify-between py-2">
                    <dt className="text-slate">COLLECTOR RETENTION CAP (≤ {CONSTANTS.collectorRetainMaxPct}%)</dt>
                    <dd className="tabular-nums text-slate">${collectorCapUsd.toLocaleString("en-US", { minimumFractionDigits: 2 })}</dd>
                  </div>
                )}
                <div className="flex justify-between py-2">
                  <dt className="font-semibold text-ink">NAMED FARMER PAYOUT</dt>
                  <dd className="tabular-nums font-semibold" style={{ color: "var(--c-farmer)" }}>
                    ${farmerTotalUsd.toLocaleString("en-US", { minimumFractionDigits: 2 })} (${farmerEffectivePerLb.toFixed(2)}/lb)
                  </dd>
                </div>
              </dl>
            </div>
          )}

          {/* 5. DOCUMENTED LEGAL TRADE & EUDR COMPLIANCE */}
          {activeId === "compliance" && (
            <div className="mt-4 space-y-4">
              <div className="border border-[var(--hairline)] bg-burlap-card p-3.5">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink">
                  EUDR ARTICLE 9 DOCUMENTED FILING CHECKLIST ({checkedCount}/4)
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {(
                    [
                      ["wgs84Polygon", "6-decimal WGS84 polygon (>4 ha) or centroid"],
                      ["sentinelBaseline", "Pre-Dec 31 2020 Sentinel-2 canopy verification"],
                      ["tenureReceipt", "Producer land tenure & harvest date log"],
                      ["tracesDds", "EU TRACES-NT Due Diligence Statement ID"],
                    ] as const
                  ).map(([key, text]) => (
                    <label key={key} className="flex items-start gap-2 text-xs text-ink">
                      <input
                        type="checkbox"
                        checked={!!checklist[key]}
                        onChange={(e) => setChecklist((prev) => ({ ...prev, [key]: e.target.checked }))}
                        className="mt-0.5"
                      />
                      <span>{text}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block border border-[var(--hairline)] bg-burlap-card p-3">
                  <span className="flex justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                    <span>SOLUBLE OUTPUT (2.6:1 RULE)</span>
                    <strong className="tabular-nums text-ink">{solubleKg.toLocaleString("en-US")} kg</strong>
                  </span>
                  <input
                    type="range"
                    min={100}
                    max={2500}
                    step={100}
                    value={solubleKg}
                    onChange={(e) => setSolubleKg(Number(e.target.value))}
                    className="fabric-range mt-2 w-full"
                  />
                  <span className="mt-2 block font-mono text-[11px] font-semibold text-ink tabular-nums">
                    REQUIRED GREEN BEAN EQ: {greenEqKg.toLocaleString("en-US", { maximumFractionDigits: 1 })} kg
                  </span>
                </label>

                <div className="border border-[var(--hairline)] bg-burlap-card p-3">
                  <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                    HS TARIFF CLASSIFICATION
                  </span>
                  <select
                    aria-label="HS Tariff Code"
                    value={hsCode}
                    onChange={(e) => setHsCode(e.target.value as typeof hsCode)}
                    className="mt-1.5 w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-1.5 font-mono text-xs text-ink"
                  >
                    <option value="0901.11">0901.11 — Unroasted Non-Decaf</option>
                    <option value="0901.12">0901.12 — Unroasted Decaf</option>
                    <option value="0901.21">0901.21 — Roasted Non-Decaf</option>
                    <option value="2101.11">2101.11 — Soluble Coffee Extracts</option>
                  </select>
                  <p className="mt-2 text-xs leading-relaxed text-slate">{hsDetails[hsCode].filing}</p>
                </div>
              </div>
            </div>
          )}

          {/* 6. FERMENTATION / BRAND IP, CANEPHORA RTD & 7-HUB LEGAL */}
          {activeId === "hubs" && (
            <div className="mt-4 space-y-4">
              <div className="border border-[var(--hairline)] bg-burlap-card p-3.5">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink">
                  FERMENTATION / FLAVOR IP &amp; BRAND PROTECTION ({ipReadyCount}/4)
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {(
                    [
                      ["signedNdas", "Signed co-packer & mill NDAs before starter strain transfer"],
                      ["vaultStarterLogs", "Keep starter ratios & HS-GC-MS VOC logs inside Ring 3 vault"],
                      ["defensiveShaDigest", "Publish tamper-evident SHA-256 batch digest only (never formulas)"],
                      ["trademarkClasses", "Register brand & RTD mark across Nice Classes 30, 32, and 43"],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-start gap-2 text-xs text-ink">
                      <input
                        type="checkbox"
                        checked={!!ipChecks[key]}
                        onChange={(e) => setIpChecks((prev) => ({ ...prev, [key]: e.target.checked }))}
                        className="mt-0.5"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="border border-[var(--hairline)] bg-burlap-card p-3.5">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink">
                  CANEPHORA FINE ROBUSTA RTD UNIT ECONOMICS (DECIMAL &amp; GRAM EXACT)
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-4 font-mono text-[11px]">
                  <label>
                    <span className="text-[10px] uppercase text-slate">Green ($/lb)</span>
                    <input
                      type="number"
                      step="0.05"
                      value={rtdGreenUsdPerLb}
                      onChange={(e) => setRtdGreenUsdPerLb(e.target.value)}
                      className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 tabular-nums text-ink"
                    />
                  </label>
                  <label>
                    <span className="text-[10px] uppercase text-slate">CQI Score</span>
                    <input
                      type="number"
                      min={72}
                      max={92}
                      value={rtdCupScore}
                      onChange={(e) => setRtdCupScore(Number(e.target.value))}
                      className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 tabular-nums text-ink"
                    />
                  </label>
                  <label>
                    <span className="text-[10px] uppercase text-slate">EY% / TDS%</span>
                    <div className="mt-1 flex gap-1">
                      <input
                        type="number"
                        step="0.5"
                        value={rtdExtractionPct}
                        onChange={(e) => setRtdExtractionPct(Number(e.target.value))}
                        className="w-1/2 border border-[var(--hairline)] bg-burlap-input px-1.5 py-1 tabular-nums text-ink"
                      />
                      <input
                        type="number"
                        step="0.05"
                        value={rtdTdsPct}
                        onChange={(e) => setRtdTdsPct(Number(e.target.value))}
                        className="w-1/2 border border-[var(--hairline)] bg-burlap-input px-1.5 py-1 tabular-nums text-ink"
                      />
                    </div>
                  </label>
                  <label>
                    <span className="text-[10px] uppercase text-slate">Can (mL)</span>
                    <input
                      type="number"
                      step="10"
                      value={rtdCanMl}
                      onChange={(e) => setRtdCanMl(Math.max(150, Number(e.target.value)))}
                      className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 tabular-nums text-ink"
                    />
                  </label>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--hairline)] pt-2.5 font-mono text-[11px] sm:grid-cols-4">
                  <div>
                    <p className="text-[10px] uppercase text-slate">DOSE / CAN</p>
                    <p className="font-semibold tabular-nums text-ink">{rtdEconomics.beansGramsPerCan} g</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-slate">UNIT COGS</p>
                    <p className="font-semibold tabular-nums text-ink">${rtdEconomics.totalUnitCogsUsd}</p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-slate">WHOLESALE MARGIN</p>
                    <p className="font-semibold tabular-nums" style={{ color: "var(--c-farmer)" }}>
                      ${rtdEconomics.grossMarginUsd} ({rtdEconomics.grossMarginPct}%)
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-slate">80+ FLOOR CHECK</p>
                    <p className="font-semibold" style={{ color: rtdEconomics.floorCompliant ? "var(--status-verified)" : "var(--status-flagged)" }}>
                      {rtdEconomics.floorCompliant ? "FLOOR MET ✓" : "BELOW $3.00"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="border border-[var(--hairline)] bg-burlap-card p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink">
                    7-HUB ORIGIN → IMPORT DOCUMENTED LEGAL CORRIDOR
                  </p>
                  <select
                    aria-label="Global Trade Corridor"
                    value={selectedCorridorId}
                    onChange={(e) => setSelectedCorridorId(e.target.value)}
                    className="border border-[var(--hairline)] bg-burlap-input px-2 py-1 font-mono text-[11px] text-ink"
                  >
                    {GLOBAL_HUB_COMPLIANCE_MATRIX.map((c) => (
                      <option key={c.corridorId} value={c.corridorId}>
                        {c.corridorId} · {c.originHub} → {c.importHub}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="mt-2 font-mono text-[11px] font-semibold text-ink">{activeCorridor.regulatoryFramework}</p>
                <p className="mt-1 text-xs text-slate">{activeCorridor.tariffAndDutyNote}</p>
                <ul className="mt-2 space-y-1 font-mono text-[10px] text-ink">
                  {activeCorridor.mandatoryDocuments.map((doc) => (
                    <li key={doc}>• {doc}</li>
                  ))}
                </ul>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] pt-3">
                  <span className="font-mono text-[10px] text-slate">{activeCorridor.legalComplianceRule}</span>
                  <button
                    type="button"
                    disabled={advisorBusy}
                    onClick={() => void requestOmniAdvisor()}
                    className="border border-[var(--ink)] bg-fabric-ink px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--parchment)]"
                  >
                    {advisorBusy ? "SYNTHESIZING…" : "RUN SOVEREIGN-SHIELDED OMNI BRIEF →"}
                  </button>
                </div>
                {advisorResult && (
                  <div className="mt-3 border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[10px] text-ink">
                    <p className="text-slate">
                      Model: {advisorResult.modelUsed} · Prompt SHA-256: {advisorResult.promptSha256.slice(0, 16)}…
                    </p>
                    <p className="mt-1 font-sans text-xs leading-relaxed text-ink">{advisorResult.advisory}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Knowledge Check Card */}
        <aside className="flex flex-col justify-between border border-[var(--hairline)] bg-fabric-deep p-4 md:p-5 lg:sticky lg:top-24 lg:self-start">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: accent }}>
              KNOWLEDGE CHECK · MODULE {currentPillar.code}
            </p>
            <p className="mt-2 font-display text-lg leading-snug text-ink">{currentPillar.quiz.prompt}</p>

            <div className="mt-4 space-y-2">
              {currentPillar.quiz.options.map((opt, idx) => {
                const selected = quizPicked === idx;
                const isRight = idx === currentPillar.quiz.correctIndex;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setQuizChoices((prev) => ({ ...prev, [currentPillar.id]: idx }))}
                    className={`block w-full border px-3 py-2.5 text-left text-xs leading-relaxed transition-colors ${
                      selected
                        ? isRight
                          ? "border-[var(--status-verified)] bg-burlap-card text-ink"
                          : "border-[var(--oxblood)] bg-burlap-card text-ink"
                        : "border-[var(--hairline)] bg-burlap-card text-slate hover:border-[var(--ink)] hover:text-ink"
                    }`}
                  >
                    <span className="mr-2 font-mono text-[10px] font-semibold">
                      {String.fromCharCode(65 + idx)}.
                    </span>
                    {opt}
                  </button>
                );
              })}
            </div>

            {quizPicked !== undefined && (
              <div className="mt-4 border border-[var(--hairline)] bg-burlap-card p-3">
                <p
                  className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em]"
                  style={{ color: quizCorrect ? "var(--status-verified)" : "var(--oxblood)" }}
                >
                  <CheckCircle2 size={13} />
                  {quizCorrect ? "CALIBRATED VERDICT — PASS" : "RECALIBRATE ANSWER"}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-ink">{currentPillar.quiz.rationale}</p>
              </div>
            )}
          </div>

          <div className="mt-5 border-t border-[var(--hairline)] pt-3 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
            STRICTLY DOCUMENTED LEGAL COMPLIANCE · ZERO EXTERNAL API KEYS REQUIRED FOR LAB SIMULATIONS
          </div>
        </aside>
      </div>
    </section>
  );
}
