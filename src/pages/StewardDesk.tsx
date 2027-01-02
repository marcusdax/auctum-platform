import { deskFetch, readDesk, type DeskProblem } from "@/lib/deskServer";
import { DeskProblemNotice, NotConnectedNotice, SampleNotice } from "@/components/shared/SampleNotice";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  Lock,
  ShieldCheck,
  Ship,
  XCircle,
} from "lucide-react";
import {
  CanopyWatchChart,
  FermentationRoastTwinChart,
  GreenGradeCalibrationChart,
  MassBalanceBulletChart,
  PassThroughDotPlot,
  ShapleyWaterfallChart,
  TimesFmOfferFanChart,
} from "@/components/steward/StewardCharts";
import {
  IMPORTER_COVENANT,
  POLYGON_PRESETS,
  REGISTERED_NEIGHBOR_BBOXES,
  REGULATORY_TIMELINE,
  STEWARD_QUEUE_LOTS,
  type StewardQueueLot,
} from "@/components/steward/StewardData";
import { DOOR06_BILLING_START, DOOR06_PLANS } from "@/lib/plans";
import { Drawer } from "@/components/primitives/chrome";
import FieldPairingDrawer from "@/components/field-pairing/FieldPairingDrawer";
import ScienceLabPanel from "@/components/steward/ScienceLabPanel";
import LogisticsControlTowerPanel from "@/components/steward/LogisticsControlTowerPanel";
import VesselContainerTracker from "@/components/steward/VesselContainerTracker";
import StewardTabGuide from "@/components/steward/StewardTabGuide";
import { DESK_BADGES } from "@/lib/auctumBrandAssets";
import { GUIDES } from "@/lib/guides";

type StewardTab = "queue" | "seal" | "logistics" | "science" | "passthrough" | "offer" | "commercial";

const TABS: Array<{ id: StewardTab; label: string }> = [
  { id: "queue", label: "QUEUE & NETWORK" },
  { id: "seal", label: "SEAL & DOCUMENT CHECK" },
  { id: "logistics", label: "LOGISTICS CONTROL TOWER" },
  { id: "science", label: "SCIENCE LAB & VAR" },
  { id: "passthrough", label: "PASS-THROUGH & COLLECTORS" },
  { id: "offer", label: "SEALED OFFER & FORECAST" },
  { id: "commercial", label: "COMMERCIAL & BOUNDARIES" },
];

export default function StewardDesk({ embedded = false }: { embedded?: boolean } = {}) {
  const [deskProblem, setDeskProblem] = useState<DeskProblem | null>(null);
  /** Reads a reply. Without an answer, the desk says why and returns null, so no panel draws a half-empty result. */
  const answer = async <T,>(res: Response): Promise<T | null> => {
    const { data, problem } = await readDesk<T>(res);
    setDeskProblem(problem);
    return data;
  };
  const [activeTab, setActiveTab] = useState<StewardTab>("queue");
  const [lots, setLots] = useState<StewardQueueLot[]>(STEWARD_QUEUE_LOTS);
  const [queueFilter, setQueueFilter] = useState<"ALL" | "EXCEPTIONS" | "VERIFIED">("ALL");
  const [searchText, setSearchText] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [containerTrackerOpen, setContainerTrackerOpen] = useState(false);
  const filterInputRef = useRef<HTMLInputElement | null>(null);

  // Polygon overlap & False-Forest Appeal state
  const [polyBusy, setPolyBusy] = useState(false);
  const [polyResult, setPolyResult] = useState<{
    plotCode: string;
    valid: boolean;
    areaHa: number;
    overlaps: string[];
    reasonCode: string;
    message: string;
    eudrCutoffBaseline: string;
    appealReady: boolean;
  } | null>(null);

  // Logistics OCR state
  const [ocrDocType, setOcrDocType] = useState<"BOL" | "CMR" | "PHYTOSANITARY" | "COO" | "COA">("BOL");
  const [ocrWeightKg, setOcrWeightKg] = useState(17659);
  const [ocrSealCode, setOcrSealCode] = useState("SEAL-VN-8804");
  const [ocrMoisture, setOcrMoisture] = useState(12.7);
  const [ocrDocText, setOcrDocText] = useState(
    "Carrier BL #VN-9941 | Farmer Nguyen Van An (+84 912 345 678, MoMo:0912345678) | Net Green: 17,659 kg | Seal: SEAL-VN-8804 | FOB:$3.18/lb"
  );
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrResult, setOcrResult] = useState<{
    lotCode: string;
    docType: string;
    disposition: string;
    sealMatch: boolean;
    weightDeltaKg: number;
    weightDeltaPct: number;
    recoveryPct: number;
    moistureOk: boolean;
    exceptions: string[];
    shieldRedactions: number;
    sanitizedPreview: string;
    attestationDigest: string;
  } | null>(null);

  // Floor & Pass-Through Evaluator state
  const [evalCupScore, setEvalCupScore] = useState(76.4);
  const [evalMarketBench, setEvalMarketBench] = useState(1.48);
  const [evalSalePrice, setEvalSalePrice] = useState(2.35);
  const [evalPaidFarmer, setEvalPaidFarmer] = useState(1.72);
  const [evalCollectorPct, setEvalCollectorPct] = useState(16);
  const [evalDays, setEvalDays] = useState(4);
  const [floorEvalBusy, setFloorEvalBusy] = useState(false);
  const [floorEvalResult, setFloorEvalResult] = useState<{
    track: string;
    requiredFloorPerLbUsd: number;
    upsideSharePct: number;
    producerUpsidePoolPerLb: number;
    farmerDirectUpsidePct: number;
    compliant: boolean;
    flags: Array<{ code: string; severity: string; message: string }>;
  } | null>(null);

  // Sealed Offer & Disclosure Grants state
  const [buyerName, setBuyerName] = useState("Nordhavn Roastery Copenhagen");
  const [discloseFarmerName, setDiscloseFarmerName] = useState(false);
  const [discloseExactFarmgate, setDiscloseExactFarmgate] = useState(false);
  const [discloseCupperNames, setDiscloseCupperNames] = useState(true);
  const [offerBusy, setOfferBusy] = useState(false);
  const [offerProof, setOfferProof] = useState<{
    proof: Record<string, unknown>;
    payloadHash: string;
    signerKeyId: string;
    signatureHex: string;
    payloadBytes: number;
  } | null>(null);

  // TimesFM Offer Forecast state
  const [forecastOrigin, setForecastOrigin] = useState<
    "Vietnam Robusta 80+" | "Vietnam Arabica 80+" | "Vietnam Robusta 75-79" | "Colombia Huila 84+"
  >("Vietnam Robusta 80+");
  const [forecastTonnes, setForecastTonnes] = useState(36);
  const [forecastData, setForecastData] = useState<{
    series: Array<{ horizon: string; p10: number; p50: number; p90: number; floorUsd: number }>;
    varScenarios: Array<{ scenario: string; varUsd: number; hedgeCoveragePct: number }>;
    recommendedMinimumOfferUsdPerLb: number;
  } | null>(null);
  const [corridorBenchmark, setCorridorBenchmark] = useState<{
    enclaveMode: string;
    rawBooksExposed: number;
    corridorScaleNote: string;
    provinces: Array<{
      province: string;
      participatingCoOps: number;
      verifiedPolygonsPct: number;
      meanCqi80PlusSharePct: number;
      medianSettlementDays: number;
      eudrOverlapRatePct: number;
    }>;
    tortelliniAdapter: { status: string; enabled: boolean; reason: string };
  } | null>(null);

  useEffect(() => {
    let alive = true;
    void deskFetch("/api/steward/corridor-benchmark")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (alive && json) setCorridorBenchmark(json);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  // Soluble EUDR (Dec 30, 2027), Retained Sample Disposition, Audit Bundle, & Tombstone state
  const [solubleOutKg, setSolubleOutKg] = useState(5000);
  const [solubleGreenInKg, setSolubleGreenInKg] = useState(13200);
  const [solubleResult, setSolubleResult] = useState<{
    solubleLotCode: string;
    eudrScopeDate: string;
    requiredGreenInputKg: number;
    surplusOrDeficitKg: number;
    massBalanceCompliant: boolean;
    verdict: string;
  } | null>(null);
  const [sampleDisposition, setSampleDisposition] = useState<"RELEASE" | "SORT_CLEAN" | "DISCOUNT_ESCROW" | "REJECT_RETURN">("SORT_CLEAN");

  // Sprint 9: 3-Tier Exception State Machine, Blind Retained Samples & Adaptive Supplier Scorecard
  const [exceptions, setExceptions] = useState<
    Array<{
      id: string;
      lotId: string;
      supplierCode: string;
      tier: 1 | 2 | 3;
      code: string;
      title: string;
      summary: string;
      detectedByActorId: string;
      status: string;
      slaDeadlineAt: string;
      blindSampleRef: string | null;
      reviewedByActorId: string | null;
      dispositionAction: string | null;
    }>
  >([]);
  const [retainedSamples, setRetainedSamples] = useState<
    Array<{
      id: string;
      lotId: string;
      sealCode: string;
      panelBlindCode: string;
      sampleWeightG: number;
      storageTempC: number;
      relativeHumidityPct: number;
      pulledAt: string;
    }>
  >([]);
  const [scorecards, setScorecards] = useState<
    Array<{
      supplierCode: string;
      totalLots: number;
      tier1Count: number;
      tier2Count: number;
      tier3Count: number;
      inspectionFrequencyPct: 10 | 50 | 100;
      holdForPanelRequired: boolean;
    }>
  >([]);
  const [reviewerActorId, setReviewerActorId] = useState("steward-lead-02");
  const [blindSampleRef, setBlindSampleRef] = useState("BLIND-GL-2704-A");
  const [dispositionReason, setDispositionReason] = useState("Independent panel & geopandas verification completed.");
  const [dispositionRemedy, setDispositionRemedy] = useState("Cleared boundary overlap and rebalanced 82% direct share.");
  const [dispositionBusy, setDispositionBusy] = useState(false);
  const [dispositionProblem, setDispositionProblem] = useState<{ code: string; detail: string; remedy: string } | null>(null);
  const [sampleSealCode, setSampleSealCode] = useState("COLD-LOCK-2704");
  const [sampleWeightG, setSampleWeightG] = useState(350);
  const [sampleLogBusy, setSampleLogBusy] = useState(false);
  const [sampleLogNotice, setSampleLogNotice] = useState<string | null>(null);

  // Sprint 9: Key Rotation & WebAuthn Passkey Readiness state
  const [keyRotateDeviceId, setKeyRotateDeviceId] = useState("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  const [keyRotateReason, setKeyRotateReason] = useState<"scheduled_rotation" | "suspected_compromise" | "device_decommissioned">("scheduled_rotation");
  const [keyRotateConfirm, setKeyRotateConfirm] = useState(true);
  const [securityBusy, setSecurityBusy] = useState(false);
  const [keyRotateReceipt, setKeyRotateReceipt] = useState<{ rotated: boolean; revoked: boolean; eventId: string; previousKeySha256: string } | null>(null);
  const [passkeyChallenge, setPasskeyChallenge] = useState<{ challenge: string; rpId: string; expiresAt: string } | null>(null);

  const [tombstoneJurisdiction, setTombstoneJurisdiction] = useState<"VN_DECREE13_LAW91" | "GDPR_ART17" | "CCPA_DELETE">("VN_DECREE13_LAW91");
  const [tombstoneSubject, setTombstoneSubject] = useState("farmer-plot-14-daklak");
  const [tombstoneResult, setTombstoneResult] = useState<{
    erasedSubjectDigest: string;
    tombstoneLeafHash: string;
    personalDataStatus: string;
    floorPaidProofPreserved: boolean;
    chainContinuityVerified: boolean;
  } | null>(null);

  const [auditBundleBusy, setAuditBundleBusy] = useState(false);
  const [auditBundleSummary, setAuditBundleSummary] = useState<{
    schema: string;
    cliParityCommand: string;
    eudrRetentionYears: number;
    signerKeyId: string;
    chainValid: boolean;
    totalRecords: number;
  } | null>(null);

  // Corridor Economics calculator state
  const [corridorFarms, setCorridorFarms] = useState(50000);
  const [corridorContainers, setCorridorContainers] = useState(1500);

  // /v1 Live Monorepo API State: Ship/Hold Gate, TRACES Filing Desk, Canopy Watch, Proof Link, Ask the Ledger
  const [liveGate, setLiveGate] = useState<{
    verdict: "ship" | "hold";
    reasons: Array<{ code: string; severity: string; reason: string; remedy: string }>;
    decisionNeeded: string | null;
    decisions: Array<{ id: string; verdict: string; decidedAt: string; supersedes: string | null }>;
    problem?: { code: string; detail: string; remedy: string } | null;
  } | null>(null);
  const [decisionBusy, setDecisionBusy] = useState(false);

  const [containerSummary, setContainerSummary] = useState<{
    container: { id: string; iso6346: string; sealCode: string; scaleKg: string; sealRoot: string };
    massBalance: { withinTolerance: boolean; variancePct: number; reason: string; code: string };
  } | null>(null);
  const [filingDraft, setFilingDraft] = useState<{
    id: string;
    status: string;
    tracesReference: string | null;
    payloadSha256: string;
    tracesCsv: string;
  } | null>(null);
  const [humanConfirmFiling, setHumanConfirmFiling] = useState(false);
  const [filingBusy, setFilingBusy] = useState(false);

  const [canopyAlerts, setCanopyAlerts] = useState<
    Array<{ id: string; plotId: string; lossHa: string; confidence: number; status: string; summary: string; sceneDates: string[] }>
  >([]);
  const [appealResult, setAppealResult] = useState<{ appealId: string; packetSha256: string; summaryText: string } | null>(null);

  const [mintedProofLink, setMintedProofLink] = useState<{
    proofId: string;
    proofUrl: string;
    watermarkId: string;
    expiresAt: string;
  } | null>(null);

  const [askOpen, setAskOpen] = useState(false);
  const [askInput, setAskInput] = useState("Which lots are on hold or have open canopy alerts?");
  const [askBusy, setAskBusy] = useState(false);
  const [askResult, setAskResult] = useState<{
    answer: string;
    sql: string;
    readOnlyRole: string;
    rows: Array<Record<string, unknown>>;
  } | null>(null);

  const filteredLots = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return lots.filter((l) => {
      if (queueFilter === "EXCEPTIONS" && !l.exceptionCode) return false;
      if (queueFilter === "VERIFIED" && l.exceptionCode) return false;
      if (!q) return true;
      return (
        l.lotCode.toLowerCase().includes(q) ||
        l.province.toLowerCase().includes(q) ||
        l.cultivar.toLowerCase().includes(q) ||
        (l.exceptionCode || "").toLowerCase().includes(q)
      );
    });
  }, [lots, queueFilter, searchText]);

  const activeLot = filteredLots[selectedIndex] ?? filteredLots[0] ?? lots[0];

  useEffect(() => {
    let alive = true;
    deskFetch("/v1/canopy/alerts")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (alive && Array.isArray(j?.alerts)) setCanopyAlerts(j.alerts);
      })
      .catch(() => undefined);
    deskFetch("/v1/containers/CNT-VN-2026-001")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (alive && j?.container) setContainerSummary(j);
      })
      .catch(() => undefined);
    deskFetch("/v1/exceptions")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!alive || !j) return;
        if (Array.isArray(j.exceptions)) setExceptions(j.exceptions);
        if (Array.isArray(j.retainedSamples)) setRetainedSamples(j.retainedSamples);
        if (Array.isArray(j.scorecards)) setScorecards(j.scorecards);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!activeLot) return;
    let alive = true;
    deskFetch(`/v1/lots/${encodeURIComponent(activeLot.lotCode)}/gate`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (alive && j?.evaluation) {
          setLiveGate({
            ...j.evaluation,
            decisions: j.decisions ?? [],
            problem: null,
          });
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [activeLot]);

  // Keyboard shortcuts: j / k row traversal, / filter focus
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT");
      if (e.key === "/" && !inInput) {
        e.preventDefault();
        filterInputRef.current?.focus();
        return;
      }
      if (inInput) return;
      if (e.key === "j" && filteredLots.length > 0) {
        setSelectedIndex((i) => Math.min(filteredLots.length - 1, i + 1));
      } else if (e.key === "k" && filteredLots.length > 0) {
        setSelectedIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [filteredLots.length]);

  const activeException = useMemo(
    () => exceptions.find((ex) => ex.lotId === activeLot?.lotCode) ?? null,
    [exceptions, activeLot]
  );

  const refreshExceptionsAndGate = async (lotCode: string) => {
    const [exRes, gateRes] = await Promise.all([
      deskFetch("/v1/exceptions"),
      deskFetch(`/v1/lots/${encodeURIComponent(lotCode)}/gate`),
    ]);
    if (exRes.ok) {
      const exJson = await exRes.json();
      if (Array.isArray(exJson.exceptions)) setExceptions(exJson.exceptions);
      if (Array.isArray(exJson.retainedSamples)) setRetainedSamples(exJson.retainedSamples);
      if (Array.isArray(exJson.scorecards)) setScorecards(exJson.scorecards);
    }
    if (gateRes.ok) {
      const gJson = await gateRes.json();
      if (gJson?.evaluation) {
        setLiveGate({ ...gJson.evaluation, decisions: gJson.decisions ?? [], problem: null });
      }
    }
  };

  const disposeLotException = async (
    exceptionId: string,
    action: "RELEASE" | "SORT_CLEAN" | "DISCOUNT_ESCROW" | "REJECT_RETURN",
    lotCodeForRow?: string
  ) => {
    setDispositionBusy(true);
    setDispositionProblem(null);
    try {
      const res = await deskFetch(`/v1/exceptions/${encodeURIComponent(exceptionId)}/disposition`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          reviewerActorId,
          reason: dispositionReason,
          remedy: dispositionRemedy,
          blindSampleRef: blindSampleRef.trim() || null,
          clientMutationId: `disp-${exceptionId}-${action}-${reviewerActorId}`,
        }),
      });
      const { problem } = await readDesk(res);
      if (problem) {
        setDispositionProblem(problem);
        setDeskProblem(problem);
        return;
      }
      const targetLot = lotCodeForRow || activeLot?.lotCode || "";
      if (action === "RELEASE" || action === "SORT_CLEAN") {
        setLots((prev) =>
          prev.map((l) =>
            l.lotCode === targetLot
              ? {
                  ...l,
                  status: "VERIFIED",
                  exceptionCode: null,
                  overlapPct: 0,
                  weightVariancePct: 0.12,
                  collectorSharePct: Math.min(18, l.collectorSharePct),
                  daysToSettle: Math.min(4, l.daysToSettle),
                  moisturePct: 11.4,
                  exceptionSummary: `Disposed (${action}) by ${reviewerActorId} · Verified via /v1/exceptions.`,
                }
              : l
          )
        );
      }
      if (targetLot) await refreshExceptionsAndGate(targetLot);
    } finally {
      setDispositionBusy(false);
    }
  };

  const sealRetainedSample = async () => {
    if (!activeLot) return;
    setSampleLogBusy(true);
    setSampleLogNotice(null);
    try {
      const res = await deskFetch("/v1/retained-samples", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lotId: activeLot.lotCode,
          sealCode: sampleSealCode,
          sampleWeightG,
          storageTempC: 15.5,
          relativeHumidityPct: 58,
        }),
      });
      const json = await answer<{ sample: (typeof retainedSamples)[number] }>(res);
      if (json?.sample) {
        setBlindSampleRef(json.sample.panelBlindCode);
        setSampleLogNotice(`Sealed ${json.sample.panelBlindCode} (${json.sample.sampleWeightG} g at ${json.sample.storageTempC}°C).`);
        await refreshExceptionsAndGate(activeLot.lotCode);
      }
    } finally {
      setSampleLogBusy(false);
    }
  };

  const runKeyRotationTest = async () => {
    setSecurityBusy(true);
    try {
      const randomHex = Array.from(crypto.getRandomValues(new Uint8Array(16)))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
      const res = await deskFetch("/v1/admin/keys/rotate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceId: keyRotateDeviceId,
          reason: keyRotateReason,
          newPublicKeyEd25519: `-----BEGIN PUBLIC KEY-----\nROTATED-${randomHex}\n-----END PUBLIC KEY-----`,
          confirmOperatorReview: keyRotateConfirm,
        }),
      });
      const json = await answer<{ rotated: boolean; revoked: boolean; rotationEvent: { id: string; previousKeySha256: string } }>(res);
      if (json?.rotationEvent) {
        setKeyRotateReceipt({
          rotated: Boolean(json.rotated),
          revoked: Boolean(json.revoked),
          eventId: json.rotationEvent.id,
          previousKeySha256: json.rotationEvent.previousKeySha256,
        });
      }
    } finally {
      setSecurityBusy(false);
    }
  };

  const requestPasskeyChallenge = async () => {
    setSecurityBusy(true);
    try {
      const res = await deskFetch("/v1/auth/passkey/options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorUid: reviewerActorId,
          displayName: "AUCTUM Steward Lead",
          ceremony: "authentication",
        }),
      });
      const json = await answer<{ publicKeyOptions: { challenge: string; rp: { id: string } }; expiresAt: string }>(res);
      if (json?.publicKeyOptions) {
        setPasskeyChallenge({
          challenge: json.publicKeyOptions.challenge,
          rpId: json.publicKeyOptions.rp.id,
          expiresAt: json.expiresAt,
        });
      }
    } finally {
      setSecurityBusy(false);
    }
  };

  const runPolygonCheck = async (mode: "clean" | "overlap") => {
    setPolyBusy(true);
    try {
      const preset = POLYGON_PRESETS[mode];
      const res = await deskFetch("/api/steward/validate-polygon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plotCode: preset.plotCode,
          coords: preset.coords,
          existingPolygons: REGISTERED_NEIGHBOR_BBOXES,
        }),
      });
      setPolyResult(await answer<NonNullable<typeof polyResult>>(res));
    } finally {
      setPolyBusy(false);
    }
  };

  const runLogisticsOcr = async () => {
    setOcrBusy(true);
    try {
      const res = await deskFetch("/api/steward/document-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lotCode: activeLot.lotCode,
          docType: ocrDocType,
          extractedNetWeightKg: ocrWeightKg,
          extractedSealCode: ocrSealCode,
          extractedMoisturePct: ocrMoisture,
          manifestCherryKg: activeLot.cherryKg,
          manifestGreenKg: activeLot.weightKg,
          manifestSealCode: activeLot.sealCode,
          documentText: ocrDocText,
        }),
      });
      setOcrResult(await answer<NonNullable<typeof ocrResult>>(res));
    } finally {
      setOcrBusy(false);
    }
  };

  const runFloorEval = async () => {
    setFloorEvalBusy(true);
    try {
      const res = await deskFetch("/api/steward/floor-eval", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cupScore: evalCupScore,
          weightKg: 1000,
          marketBenchPerLbUsd: evalMarketBench,
          salePricePerLbUsd: evalSalePrice,
          paidToFarmerPerLbUsd: evalPaidFarmer,
          collectorShareOfUpsidePct: evalCollectorPct,
          daysSinceDelivery: evalDays,
        }),
      });
      setFloorEvalResult(await answer<NonNullable<typeof floorEvalResult>>(res));
    } finally {
      setFloorEvalBusy(false);
    }
  };

  const runOfferProof = async () => {
    setOfferBusy(true);
    try {
      const [res, linkRes] = await Promise.all([
        deskFetch("/api/steward/verify-offer", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lotCode: activeLot.lotCode,
            buyerName,
            province: activeLot.province,
            altitudeBand: activeLot.altitudeBand,
            cupScore: activeLot.cupScore,
            floorPaid: true,
            ddsReference: activeLot.eudrDdsRef,
            discloseFarmerName,
            discloseExactFarmgate,
            discloseCupperNames,
            farmerName: "Nguyen Van An (Co-op Plot #14)",
            farmgateUsdPerLb: activeLot.paidPerLbUsd,
            cuppers: ["Hana Choi (Q-Grader)", "Minh Tran (CQI)", "S. Lindqvist"],
          }),
        }),
        deskFetch("/v1/offers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lotId: activeLot.lotCode,
            buyerName,
            expiresHours: 168,
            discloseFarmerCode: discloseFarmerName,
            discloseExactFarmgate,
            discloseCupperPanel: discloseCupperNames,
          }),
        }),
      ]);
      setOfferProof(await answer<NonNullable<typeof offerProof>>(res));
      if (linkRes.ok) {
        const linkJson = await linkRes.json();
        setMintedProofLink({
          proofId: linkJson.proofId,
          proofUrl: linkJson.proofUrl,
          watermarkId: linkJson.watermarkId,
          expiresAt: linkJson.expiresAt,
        });
      }
    } finally {
      setOfferBusy(false);
    }
  };

  const recordLotDecision = async (verdict: "ship" | "hold") => {
    if (!activeLot) return;
    setDecisionBusy(true);
    try {
      const res = await deskFetch(`/v1/lots/${encodeURIComponent(activeLot.lotCode)}/decisions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verdict, note: `Recorded via Door 06 Steward queue (${activeLot.lotCode})` }),
      });
      const { data: json, problem } = await readDesk<{ decision: { id: string; verdict: "ship" | "hold"; decidedAt: string; supersedes: string | null } }>(res);
      if (problem) {
        setDeskProblem(problem);
        setLiveGate((prev) => (prev ? { ...prev, problem } : prev));
        return;
      }
      setLiveGate((prev) =>
        prev
          ? { ...prev, verdict: json.decision.verdict, decisions: [...prev.decisions, json.decision], problem: null }
          : prev
      );
    } finally {
      setDecisionBusy(false);
    }
  };

  const draftContainerFiling = async () => {
    setFilingBusy(true);
    try {
      const res = await deskFetch("/v1/containers/CNT-VN-2026-001/filings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operatorEori: "DK9988776655", hsCode: "0901.11.00" }),
      });
      const json = await answer<{ filing: NonNullable<typeof filingDraft> }>(res);
      if (json?.filing) setFilingDraft(json.filing);
    } finally {
      setFilingBusy(false);
    }
  };

  const submitContainerFiling = async () => {
    if (!filingDraft || !humanConfirmFiling) return;
    setFilingBusy(true);
    try {
      const res = await deskFetch(`/v1/filings/${encodeURIComponent(filingDraft.id)}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmHumanReview: true }),
      });
      const json = await answer<{ filing: NonNullable<typeof filingDraft> }>(res);
      if (json?.filing) setFilingDraft(json.filing);
    } finally {
      setFilingBusy(false);
    }
  };

  const generateAppealPacket = async (alertId: string, plotId: string) => {
    const res = await deskFetch("/v1/canopy/appeals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ alertId, plotId }),
    });
    const json = await answer<{ appeal: NonNullable<typeof appealResult> }>(res);
    if (json?.appeal) {
      setAppealResult(json.appeal);
      setCanopyAlerts((prev) => prev.map((a) => (a.id === alertId ? { ...a, status: "appealed" } : a)));
    }
  };

  const runAskLedger = async () => {
    if (!askInput.trim()) return;
    setAskBusy(true);
    try {
      const res = await deskFetch("/v1/assistant/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: askInput }),
      });
      const json = await answer<NonNullable<typeof askResult>>(res);
      if (json) setAskResult(json);
    } finally {
      setAskBusy(false);
    }
  };

  const runSolubleCheck = async () => {
    const res = await deskFetch("/api/steward/soluble-balance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        solubleLotCode: `${activeLot.lotCode}-SOL`,
        solubleOutputKg: solubleOutKg,
        verifiedGreenInputKg: solubleGreenInKg,
      }),
    });
    setSolubleResult(await answer<NonNullable<typeof solubleResult>>(res));
  };

  const runTombstone = async () => {
    const res = await deskFetch("/api/steward/tombstone-erasure", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subjectHandle: tombstoneSubject,
        lotCode: activeLot.lotCode,
        jurisdiction: tombstoneJurisdiction,
      }),
    });
    setTombstoneResult(await answer<NonNullable<typeof tombstoneResult>>(res));
  };

  const exportAuditBundle = async () => {
    setAuditBundleBusy(true);
    try {
      const res = await deskFetch("/api/steward/offline-audit-bundle");
      const json = await answer<{
        schema: string;
        cliParityCommand: string;
        eudrRetentionYears?: number;
        signer?: { keyId: string };
        verification?: { chainValid: boolean; totalRecords: number };
      }>(res);
      if (!json) return;
      setAuditBundleSummary({
        schema: json.schema,
        cliParityCommand: json.cliParityCommand,
        eudrRetentionYears: json.eudrRetentionYears ?? 5,
        signerKeyId: json.signer?.keyId ?? "ed25519",
        chainValid: Boolean(json.verification?.chainValid),
        totalRecords: Number(json.verification?.totalRecords ?? 0),
      });
      const blob = new Blob([JSON.stringify(json, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `masternex-eu-audit-${activeLot.lotCode.toLowerCase()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setAuditBundleBusy(false);
    }
  };

  useEffect(() => {
    let alive = true;
    const spot =
      forecastOrigin === "Colombia Huila 84+"
        ? 3.65
        : forecastOrigin === "Vietnam Arabica 80+"
        ? 3.1
        : forecastOrigin === "Vietnam Robusta 80+"
        ? 2.55
        : 1.55;
    const floor = forecastOrigin === "Vietnam Robusta 75-79" ? 1.72 : 3.0;
    void deskFetch("/api/steward/forecast", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        origin: forecastOrigin,
        spotPriceUsdPerLb: spot,
        floorCommitmentUsdPerLb: floor,
        volumeTonnes: forecastTonnes,
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (alive && json) setForecastData(json);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [forecastOrigin, forecastTonnes]);

  const exceptionCount = lots.filter((l) => l.exceptionCode).length;
  const verifiedCount = lots.length - exceptionCount;
  const totalTonnes = (lots.reduce((acc, l) => acc + l.weightKg, 0) / 1000).toFixed(1);

  const mappingSavings = corridorFarms * (45 - 6);
  const disputeSavings = Math.round(corridorContainers * 0.03 * 0.6 * 5500);
  const totalCorridorSavings = mappingSavings + disputeSavings;
  const roiMultiple = (totalCorridorSavings / 288000).toFixed(1);

  return (
    <div
      className={
        embedded
          ? "border border-[var(--hairline)] bg-fabric-parchment pb-10 text-ink"
          : "min-h-screen bg-fabric-parchment pb-20 text-ink"
      }
    >
      {/* Header Band */}
      <header className="border-b border-[var(--hairline)] bg-burlap-card">
        <div className={embedded ? "px-4 py-6 md:px-6" : "mx-auto max-w-[1296px] px-4 py-8 md:px-8"}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <img
                  src={DESK_BADGES.steward.svgHref}
                  alt={DESK_BADGES.steward.title}
                  width={260}
                  height={69}
                  className="h-14 w-auto border border-[var(--hairline)]"
                />
                <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
                  <p className="font-semibold text-[var(--c-steward)]">IMPORTER&apos;S LEDGER · EUDR OPERATOR</p>
                  <p className="mt-1 flex flex-wrap gap-3">
                    <a href={GUIDES.steward.href} target="_blank" rel="noopener" className="text-ink underline underline-offset-4 hover:text-oxblood">
                      Guide 09 (PDF) ↗
                    </a>
                    <a href={GUIDES.onePagerSteward.href} target="_blank" rel="noopener" className="text-ink underline underline-offset-4 hover:text-oxblood">
                      1-Pager (PDF) ↗
                    </a>
                    <a href={GUIDES.collectorStewardBrochure.href} target="_blank" rel="noopener" className="text-ink underline underline-offset-4 hover:text-oxblood">
                      Corridor Brochure (PDF) ↗
                    </a>
                  </p>
                </div>
              </div>
              <h1 className="statement pt-1 text-3xl text-ink md:text-5xl">
                Proof without exposure.
              </h1>
              <p className="deck max-w-2xl text-lg">
                AUCTUM publishes the proof, never the importer&apos;s map. Designed to isolate supplier rosters, collector
                routes, and FOB margins inside Ring 3 while keeping Ring 1 fairness and EUDR Art. 9 proofs verifiable.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
              <FieldPairingDrawer
                deskPersona="steward_admin"
                allowPersonaSwitch
                triggerClassName="inline-flex items-center gap-1.5 border border-[var(--status-verified)] bg-burlap-card px-3 py-2 uppercase tracking-[0.14em] text-ink hover:bg-fabric-deep"
              />
              {embedded ? (
                <Link
                  to="/app/steward"
                  className="border border-[var(--c-steward)] bg-burlap-card px-3 py-2 uppercase tracking-[0.14em] text-[var(--c-steward)] hover:bg-fabric-deep"
                >
                  FULL SCREEN DOOR 06 →
                </Link>
              ) : (
                <Link
                  to="/collector"
                  className="border border-[var(--c-farmer)] px-3 py-2 uppercase tracking-[0.14em] text-[var(--c-farmer)] hover:bg-fabric-deep"
                >
                  COLLECTOR FIELD DESK →
                </Link>
              )}
              <Link
                to="/scan/lot-001?ring=sealed"
                className="border border-[var(--c-steward)] px-3 py-2 uppercase tracking-[0.14em] text-[var(--c-steward)] hover:bg-fabric-deep"
              >
                PREVIEW SEALED QR SCAN →
              </Link>
              {!embedded && (
                <Link
                  to="/app/cloud"
                  className="border border-[var(--hairline)] px-3 py-2 uppercase tracking-[0.14em] text-ink hover:border-ink"
                >
                  SCIENTIFIC CLOUD →
                </Link>
              )}
            </div>
          </div>

          <div className="mt-6">
            <SampleNotice>
              Every lot, farm, importer, container, ship and filing number on this desk is invented so you can try it. None of it comes
              from a real shipment. The price floor, plot overlap, document and soluble coffee checks are real calculations that run on your device.
            </SampleNotice>
          </div>

          {/* Tabular KPI Strip */}
          <div className="mt-6 grid grid-cols-2 border border-[var(--hairline)] bg-burlap-card md:grid-cols-4">
            <div className="border-b border-r border-[var(--hairline)] p-4 md:border-b-0">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">SHIP-READY LOTS</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--c-steward)]">
                {verifiedCount} / {lots.length}
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-slate">{exceptionCount} pinned exceptions</p>
            </div>
            <div className="border-b border-[var(--hairline)] p-4 md:border-b-0 md:border-r">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">CORRIDOR VOLUME</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink">{totalTonnes} t</p>
              <p className="mt-0.5 font-mono text-[10px] text-slate">Đắk Lắk · Gia Lai · Lạc Dương</p>
            </div>
            <div className="border-r border-[var(--hairline)] p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">EUDR HARD GATE</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink">30 DEC 2026</p>
              <p className="mt-0.5 font-mono text-[10px] text-slate">Large/Medium · Pre-Tết 06 Feb</p>
            </div>
            <div className="p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">OUTBOUND AI PII</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--status-verified)]">0% EGRESS</p>
              <p className="mt-0.5 font-mono text-[10px] text-slate">Sovereign Shield · SHA-256 Digest</p>
            </div>
          </div>

          {/* Regulatory Clocks Strip */}
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {REGULATORY_TIMELINE.map((m) => (
              <div key={m.date} className="border border-[var(--hairline)] bg-fabric-deep px-3 py-2 font-mono">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--c-steward)]">{m.date}</p>
                <p className="mt-0.5 text-[11px] font-medium text-ink">{m.label}</p>
                <p className="text-[10px] text-slate">{m.scope}</p>
              </div>
            ))}
          </div>

          {/* Sub-Navigation */}
          <nav aria-label="Steward Workbench Sections" className="mt-6 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3">
            <div className="flex flex-wrap gap-1">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`border px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] transition-colors ${
                    activeTab === t.id
                      ? "border-[var(--c-steward)] bg-[var(--c-steward)] text-[var(--parchment)]"
                      : "border-[var(--hairline)] bg-burlap-card text-slate hover:text-ink"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setAskOpen((v) => !v)}
              className="border border-[var(--ink)] bg-fabric-deep px-3 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-ink"
            >
              {askOpen ? "CLOSE ASK THE LEDGER ×" : "ASK THE LEDGER (AG-UI) →"}
            </button>
          </nav>

          {askOpen && (
            <div className="mt-4 border border-[var(--c-steward)] bg-fabric-deep p-4 font-mono text-[11px]">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                ASK THE LEDGER · READ-ONLY TENANT-RLS AG-UI QUERY
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <input
                  type="text"
                  value={askInput}
                  onChange={(e) => setAskInput(e.target.value)}
                  className="min-w-[260px] flex-1 border border-[var(--hairline)] bg-burlap-input px-3 py-1.5 text-ink"
                />
                <button
                  type="button"
                  disabled={askBusy}
                  onClick={() => void runAskLedger()}
                  className="border border-[var(--c-steward)] bg-[var(--c-steward)] px-4 py-1.5 uppercase text-[var(--parchment)]"
                >
                  {askBusy ? "QUERYING…" : "RUN TENANT QUERY →"}
                </button>
              </div>
              {askResult && (
                <div className="mt-3 space-y-2 border-t border-[var(--hairline)] pt-2">
                  <p className="text-ink">{askResult.answer}</p>
                  <p className="text-[10px] text-slate">
                    Role: {askResult.readOnlyRole} · SQL: <code>{askResult.sql}</code>
                  </p>
                  <pre className="max-h-36 overflow-auto border border-[var(--hairline)] bg-burlap-card p-2 text-[10px] text-ink">
                    {JSON.stringify(askResult.rows, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      <main className={embedded ? "space-y-8 px-4 pt-6 md:px-6" : "mx-auto max-w-[1296px] space-y-8 px-4 pt-8 md:px-8"}>
        <div className="space-y-3">
          <NotConnectedNotice>
            These steps need the desk server, which this site doesn&apos;t run yet: recording a ship or hold decision, sealing a sample,
            clearing an exception, drafting or submitting an EU filing, minting a sealed offer, rotating keys, erasing a person&apos;s data,
            exporting the audit file and Ask the Ledger. They will tell you so and change nothing.
          </NotConnectedNotice>
          <DeskProblemNotice problem={deskProblem} onClose={() => setDeskProblem(null)} />
        </div>
        <StewardTabGuide activeTab={activeTab} />

        {/* TAB 1: QUEUE & NETWORK REGISTER */}
        {activeTab === "queue" && (
          <>
            <section className="border border-[var(--hairline)] bg-burlap-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                    EXCEPTION-FIRST SHIP / HOLD QUEUE & NETWORK REGISTER
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-slate">
                    Use <kbd className="border border-[var(--hairline)] px-1">j</kbd> /{" "}
                    <kbd className="border border-[var(--hairline)] px-1">k</kbd> to step lots ·{" "}
                    <kbd className="border border-[var(--hairline)] px-1">/</kbd> to filter
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
                  {(["ALL", "EXCEPTIONS", "VERIFIED"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => {
                        setQueueFilter(f);
                        setSelectedIndex(0);
                      }}
                      className={`border px-2.5 py-1 uppercase tracking-[0.12em] ${
                        queueFilter === f
                          ? "border-[var(--c-steward)] bg-fabric-deep text-ink"
                          : "border-[var(--hairline)] text-slate"
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                  <input
                    ref={filterInputRef}
                    type="search"
                    value={searchText}
                    onChange={(e) => {
                      setSearchText(e.target.value);
                      setSelectedIndex(0);
                    }}
                    placeholder="Filter lot, province, flag…"
                    className="border border-[var(--hairline)] bg-burlap-input px-2.5 py-1 text-[11px] text-ink focus:border-[var(--c-steward)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-4 overflow-x-auto border-t border-[var(--hairline)]">
                <table className="w-full text-left font-mono text-[11px] tabular-nums">
                  <thead>
                    <tr className="border-b border-[var(--hairline)] text-[10px] uppercase tracking-[0.12em] text-slate">
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Lot</th>
                      <th className="py-2 pr-3">Origin & Farmers</th>
                      <th className="py-2 pr-3 text-right">CQI</th>
                      <th className="py-2 pr-3 text-right">Net kg</th>
                      <th className="py-2 pr-3 text-right">Paid / lb</th>
                      <th className="py-2 pr-3">Exception / Disposition</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLots.map((row, idx) => {
                      const selected = row.id === activeLot?.id;
                      const icon =
                        row.status === "VERIFIED" ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[var(--status-verified)]" aria-hidden="true" />
                        ) : row.status === "REVIEW" ? (
                          <AlertTriangle className="h-3.5 w-3.5 text-[var(--status-review)]" aria-hidden="true" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 text-[var(--status-flagged)]" aria-hidden="true" />
                        );
                      return (
                        <tr
                          key={row.id}
                          onClick={() => setSelectedIndex(idx)}
                          className={`cursor-pointer border-b border-[var(--hairline)] transition-colors ${
                            selected ? "bg-fabric-deep" : "hover:bg-fabric-deep/50"
                          }`}
                        >
                          <td className="py-2.5 pr-3">
                            <span className="inline-flex items-center gap-1.5 font-medium">
                              {icon}
                              <span>{row.status}</span>
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 font-semibold text-ink">{row.lotCode}</td>
                          <td className="py-2.5 pr-3 text-slate">
                            {row.province} ({row.farmerCount} farms)
                          </td>
                          <td className="py-2.5 pr-3 text-right">{row.cupScore.toFixed(2)}</td>
                          <td className="py-2.5 pr-3 text-right">{row.weightKg.toLocaleString()}</td>
                          <td className="py-2.5 pr-3 text-right font-semibold">${row.paidPerLbUsd.toFixed(2)}</td>
                          <td className="py-2.5 pr-3">
                            {row.exceptionCode ? (
                              <span className="text-[var(--status-flagged)]">{row.exceptionCode}</span>
                            ) : (
                              <span className="text-[var(--status-verified)]">CLEARED FOR RELEASE</span>
                            )}
                          </td>
                          <td className="py-2.5 text-right">
                            {row.exceptionCode ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedIndex(idx);
                                  const matchedEx = exceptions.find((ex) => ex.lotId === row.lotCode && !ex.dispositionAction);
                                  if (matchedEx) {
                                    void disposeLotException(matchedEx.id, "SORT_CLEAN", row.lotCode);
                                  }
                                }}
                                className="border border-[var(--c-steward)] px-2 py-1 text-[10px] uppercase tracking-[0.1em] text-[var(--c-steward)] hover:bg-[var(--c-steward)] hover:text-[var(--parchment)]"
                              >
                                DISPOSE EXCEPTION →
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedIndex(idx);
                                  setActiveTab("offer");
                                }}
                                className="border border-[var(--hairline)] px-2 py-1 text-[10px] uppercase tracking-[0.1em] text-ink hover:border-ink"
                              >
                                SEAL OFFER →
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {activeLot && (
                <div className="mt-4 space-y-3 border border-[var(--hairline)] bg-fabric-deep p-4">
                  <div className="grid gap-4 md:grid-cols-3">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">ACTIVE INSPECTION LOT</p>
                      <p className="mt-1 font-mono text-sm font-semibold text-ink">
                        {activeLot.lotCode} · {activeLot.cultivar}
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-slate">{activeLot.exceptionSummary}</p>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">TRACES-NT & SEAL</p>
                      <p className="mt-1 font-mono text-xs text-ink">{activeLot.eudrDdsRef}</p>
                      <p className="mt-1 font-mono text-[11px] text-slate">
                        Seal {activeLot.sealCode} · Moisture {activeLot.moisturePct}% · aw {activeLot.aw}
                      </p>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">VIETNAM ORIGIN VOICE LOG</p>
                      <p className="mt-1 font-sans text-xs italic text-ink">&ldquo;{activeLot.viCheckInNote}&rdquo;</p>
                      <p className="mt-1 font-mono text-[10px] text-slate">Collector: {activeLot.collectorHandle}</p>
                    </div>
                  </div>

                  {liveGate && (
                    <div className="border-t border-[var(--hairline)] pt-3 font-mono text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-ink">
                          DETERMINISTIC SHIP / HOLD GATE:{" "}
                          <span className={liveGate.verdict === "ship" ? "text-[var(--status-verified)]" : "text-[var(--status-flagged)]"}>
                            {liveGate.verdict.toUpperCase()}
                          </span>
                          {liveGate.decisions.length > 0 && ` · ${liveGate.decisions.length} IMMUTABLE DECISION(S)`}
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={decisionBusy}
                            onClick={() => void recordLotDecision("ship")}
                            className="border border-[var(--status-verified)] px-2.5 py-1 text-[10px] uppercase text-[var(--status-verified)]"
                          >
                            RECORD SHIP DECISION
                          </button>
                          <button
                            type="button"
                            disabled={decisionBusy}
                            onClick={() => void recordLotDecision("hold")}
                            className="border border-[var(--status-flagged)] px-2.5 py-1 text-[10px] uppercase text-[var(--status-flagged)]"
                          >
                            RECORD HOLD DECISION
                          </button>
                        </div>
                      </div>
                      {liveGate.reasons.length > 0 && (
                        <ul className="mt-2 space-y-1 text-[10px] text-[var(--status-flagged)]">
                          {liveGate.reasons.map((r) => (
                            <li key={r.code}>
                              [{r.code}] {r.reason} — Remedy: <span className="text-ink">{r.remedy}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {liveGate.problem && (
                        <p className="mt-2 border border-[var(--status-flagged)] bg-burlap-card p-2 text-[10px] text-[var(--status-flagged)]">
                          Blocked [{liveGate.problem.code}]: {liveGate.problem.detail} · Remedy: {liveGate.problem.remedy}
                        </p>
                      )}
                    </div>
                  )}

                  {activeException && (
                    <div className="border-t border-[var(--hairline)] pt-3 font-mono text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-ink">
                          TIER {activeException.tier} EXCEPTION ({activeException.id} · {activeException.code}) · STATUS:{" "}
                          <span className={activeException.dispositionAction ? "text-[var(--status-verified)]" : "text-[var(--status-flagged)]"}>
                            {activeException.status}
                          </span>
                        </p>
                        <span className="text-[10px] text-slate">
                          Detected by: {activeException.detectedByActorId} · SLA {new Date(activeException.slaDeadlineAt).toLocaleDateString()}
                        </span>
                      </div>

                      <div className="mt-2 grid gap-2 sm:grid-cols-4">
                        <label className="text-[10px]">
                          <span className="uppercase text-slate">Independent Reviewer Actor</span>
                          <select
                            value={reviewerActorId}
                            onChange={(e) => setReviewerActorId(e.target.value)}
                            className="mt-1 w-full border border-[var(--hairline)] bg-burlap-card px-2 py-1 text-ink"
                          >
                            <option value="steward-lead-02">steward-lead-02 (Segregated Reviewer)</option>
                            <option value="q-grader-panel-lead">q-grader-panel-lead (Blind Panel)</option>
                            <option value="ingest-validator">ingest-validator (Same Detector — Blocked Test)</option>
                          </select>
                        </label>
                        <label className="text-[10px]">
                          <span className="uppercase text-slate">Blind Sample Ref (Tier 2/3)</span>
                          <input
                            type="text"
                            value={blindSampleRef}
                            onChange={(e) => setBlindSampleRef(e.target.value)}
                            placeholder="BLIND-2704-..."
                            className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
                          />
                        </label>
                        <label className="text-[10px]">
                          <span className="uppercase text-slate">Documented Finding Reason</span>
                          <input
                            type="text"
                            value={dispositionReason}
                            onChange={(e) => setDispositionReason(e.target.value)}
                            className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
                          />
                        </label>
                        <label className="text-[10px]">
                          <span className="uppercase text-slate">Documented Remedy</span>
                          <input
                            type="text"
                            value={dispositionRemedy}
                            onChange={(e) => setDispositionRemedy(e.target.value)}
                            className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
                          />
                        </label>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-2">
                        {(["RELEASE", "SORT_CLEAN", "DISCOUNT_ESCROW", "REJECT_RETURN"] as const).map((act) => (
                          <button
                            key={act}
                            type="button"
                            disabled={dispositionBusy}
                            onClick={() => void disposeLotException(activeException.id, act, activeLot.lotCode)}
                            className="border border-[var(--c-steward)] px-2.5 py-1 text-[10px] uppercase text-[var(--c-steward)] hover:bg-[var(--c-steward)] hover:text-[var(--parchment)]"
                          >
                            {act.replace("_", " ")}
                          </button>
                        ))}
                      </div>

                      {dispositionProblem && (
                        <p className="mt-2 border border-[var(--status-flagged)] bg-burlap-card p-2 text-[10px] text-[var(--status-flagged)]">
                          Blocked [{dispositionProblem.code}]: {dispositionProblem.detail} · Remedy: {dispositionProblem.remedy}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              {scorecards.length > 0 && (
                <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {scorecards.map((sc) => (
                    <div key={sc.supplierCode} className="border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[10px]">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-ink">{sc.supplierCode}</span>
                        <span className={sc.holdForPanelRequired ? "text-[var(--status-flagged)]" : "text-[var(--status-verified)]"}>
                          {sc.inspectionFrequencyPct}% SAMPLING
                        </span>
                      </div>
                      <p className="mt-1 text-slate">
                        T1: {sc.tier1Count} · T2: {sc.tier2Count} · T3: {sc.tier3Count} ·{" "}
                        {sc.holdForPanelRequired ? "HOLD FOR PANEL" : "ADAPTIVE CLEAR"}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Geopandas Polygon Validator + False-Forest Appeal Builder */}
            <section className="grid gap-6 lg:grid-cols-12">
              <div className="border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-5">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                  GEOPANDAS OVERLAP GATE & FALSE-FOREST APPEAL
                </p>
                <p className="mt-1 text-sm text-slate">
                  Over 10% of origin polygons carry boundary overlaps or sliver errors. Validate WGS84 rings against the{" "}
                  <strong className="text-ink">31 Dec 2020</strong> baseline before committing to an EU DDS.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={polyBusy}
                    onClick={() => void runPolygonCheck("overlap")}
                    className="border border-[var(--status-flagged)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--status-flagged)] hover:bg-fabric-deep"
                  >
                    TEST OVERLAPPING PARCEL (#014)
                  </button>
                  <button
                    type="button"
                    disabled={polyBusy}
                    onClick={() => void runPolygonCheck("clean")}
                    className="border border-[var(--c-steward)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--c-steward)] hover:bg-fabric-deep"
                  >
                    TEST CLEAN PARCEL (#088)
                  </button>
                </div>

                {polyResult && (
                  <div className="mt-4 border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-ink">{polyResult.plotCode}</span>
                      <span
                        className={
                          polyResult.valid ? "text-[var(--status-verified)]" : "text-[var(--status-flagged)]"
                        }
                      >
                        {polyResult.valid ? "✓ TOPOLOGY VERIFIED" : `✖ ${polyResult.reasonCode}`}
                      </span>
                    </div>
                    <p className="mt-1 text-slate">{polyResult.message}</p>
                    <p className="mt-2 text-[10px] text-ink">
                      Area: {polyResult.areaHa} ha · Cutoff: {polyResult.eudrCutoffBaseline} · Overlaps:{" "}
                      {polyResult.overlaps.length > 0 ? polyResult.overlaps.join(", ") : "0"}
                    </p>
                    {polyResult.appealReady && (
                      <p className="mt-1 text-[10px] text-[var(--status-verified)]">
                        ✓ Copernicus False-Forest Agroforestry Appeal packet ready for TRACES-NT attachment.
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-7">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                  CANOPY WATCH · SENTINEL-2 2019→PRESENT &amp; 31 DEC 2020 CUTOFF
                </p>
                <p className="mt-1 text-xs text-slate">
                  2σ seasonal shade-pruning ribbon isolates benign agroforestry maintenance from forest clearing (review queue only — never auto-holds).
                </p>
                <div className="mt-3">
                  <CanopyWatchChart />
                </div>
                {canopyAlerts.length > 0 && (
                  <div className="mt-3 space-y-2 border-t border-[var(--hairline)] pt-3 font-mono text-[10px]">
                    {canopyAlerts.map((alert) => (
                      <div key={alert.id} className="flex flex-wrap items-center justify-between gap-2 bg-fabric-deep p-2.5">
                        <div>
                          <span className="font-semibold text-ink">{alert.plotId}</span> · {alert.lossHa} ha · Status:{" "}
                          <span className="text-[var(--status-review)]">{alert.status.toUpperCase()}</span>
                          <p className="mt-0.5 text-slate">{alert.summary}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void generateAppealPacket(alert.id, alert.plotId)}
                          className="border border-[var(--c-steward)] px-2.5 py-1 uppercase text-[var(--c-steward)]"
                        >
                          GENERATE APPEAL PACKET →
                        </button>
                      </div>
                    ))}
                    {appealResult && (
                      <p className="text-[var(--status-verified)]">
                        ✓ Appeal {appealResult.appealId} ready (SHA-256 {appealResult.packetSha256.slice(0, 14)}…): {appealResult.summaryText}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* Green Grade Camera RF-DETR Bland-Altman */}
            <section className="border border-[var(--hairline)] bg-burlap-card p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                GREEN GRADE · DEFECT COUNTS AND HOW THEY COMPARE WITH A GRADER
              </p>
              <p className="mt-1 text-xs text-slate">
                Five invented lots show what this comparison will look like. Agreement with licensed graders has not been measured yet.
              </p>
              <div className="mt-4">
                <GreenGradeCalibrationChart />
              </div>
            </section>
          </>
        )}

        {/* TAB 2: CONTAINER SEAL & LOGISTICS OCR */}
        {activeTab === "seal" && (
          <section className="grid gap-6 lg:grid-cols-12">
            <div className="border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-6">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                SHIPPING DOCUMENT CHECK
              </p>
              <p className="mt-1 text-sm text-slate">
                Reconciles Bill of Lading, CMR, Phytosanitary, or COA against lot cherry-to-green recovery (18–22%
                target) and ±0.5% weight tolerance and removes phone and account numbers from the text. Type the values yourself: reading them from a photo isn&apos;t connected yet.
              </p>

              <div className="mt-4 grid grid-cols-2 gap-3 font-mono text-[11px]">
                <label className="block">
                  <span className="text-[10px] uppercase tracking-[0.12em] text-slate">Document Type</span>
                  <select
                    value={ocrDocType}
                    onChange={(e) => setOcrDocType(e.target.value as typeof ocrDocType)}
                    className="mt-1 w-full border border-[var(--hairline)] bg-burlap-card px-2.5 py-1.5 text-ink"
                  >
                    <option value="BOL">Bill of Lading (BoL)</option>
                    <option value="CMR">CMR Waybill</option>
                    <option value="PHYTOSANITARY">Phytosanitary Cert</option>
                    <option value="COO">Certificate of Origin</option>
                    <option value="COA">Lab COA</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[10px] uppercase tracking-[0.12em] text-slate">Net Weight on Document (kg)</span>
                  <input
                    type="number"
                    value={ocrWeightKg}
                    onChange={(e) => setOcrWeightKg(Number(e.target.value))}
                    className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-1.5 tabular-nums text-ink"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] uppercase tracking-[0.12em] text-slate">Extracted Seal Code</span>
                  <input
                    type="text"
                    value={ocrSealCode}
                    onChange={(e) => setOcrSealCode(e.target.value)}
                    className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-1.5 text-ink"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] uppercase tracking-[0.12em] text-slate">COA Moisture (%)</span>
                  <input
                    type="number"
                    step="0.1"
                    value={ocrMoisture}
                    onChange={(e) => setOcrMoisture(Number(e.target.value))}
                    className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-1.5 tabular-nums text-ink"
                  />
                </label>
              </div>

              <label className="mt-3 block font-mono text-[11px]">
                <span className="text-[10px] uppercase tracking-[0.12em] text-slate">
                  Raw Document Snippet (Test Sovereign Shield PII Strip)
                </span>
                <textarea
                  rows={2}
                  value={ocrDocText}
                  onChange={(e) => setOcrDocText(e.target.value)}
                  className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input p-2 text-xs text-ink"
                />
              </label>

              <button
                type="button"
                disabled={ocrBusy}
                onClick={() => void runLogisticsOcr()}
                className="mt-4 border border-[var(--c-steward)] bg-[var(--c-steward)] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--parchment)]"
              >
                {ocrBusy ? "RECONCILING…" : "RECONCILE AGAINST CONTAINER LEDGER →"}
              </button>

              {ocrResult && (
                <div className="mt-4 border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-ink">
                      {ocrResult.lotCode} · {ocrResult.docType}
                    </span>
                    <span
                      className={
                        ocrResult.disposition === "TIER_0_RELEASE"
                          ? "text-[var(--status-verified)]"
                          : "text-[var(--status-flagged)]"
                      }
                    >
                      {ocrResult.disposition}
                    </span>
                  </div>
                  <p className="mt-1 text-slate">
                    Weight Δ: {ocrResult.weightDeltaKg} kg ({ocrResult.weightDeltaPct}%) · Recovery:{" "}
                    {ocrResult.recoveryPct}% · Shield Redactions: {ocrResult.shieldRedactions}
                  </p>
                  {ocrResult.exceptions.length > 0 && (
                    <ul className="mt-2 space-y-1 text-[var(--status-flagged)]">
                      {ocrResult.exceptions.map((ex) => (
                        <li key={ex}>✖ {ex}</li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-2 text-[10px] text-slate">Shielded text: {ocrResult.sanitizedPreview}</p>
                </div>
              )}
            </div>

            <div className="border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-6">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                CONTAINER SEAL &amp; SPRINT 0 TRACES-NT FILING DESK
              </p>
              <p className="mt-1 text-xs text-slate">
                Verifies integer-gram container mass balance (±0.5%) and drafts EUDR GeoJSON + TRACES-NT DDS CSV before human operator confirmation.
              </p>
              <div className="mt-4">
                <MassBalanceBulletChart lots={lots} />
              </div>

              {containerSummary && (
                <div className="mt-4 space-y-3 border-t border-[var(--hairline)] pt-3 font-mono text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-fabric-deep p-2.5">
                    <span>
                      <strong>{containerSummary.container.id}</strong> ({containerSummary.container.iso6346}) · Scale{" "}
                      {containerSummary.container.scaleKg} kg
                    </span>
                    <span className={containerSummary.massBalance.withinTolerance ? "text-[var(--status-verified)]" : "text-[var(--status-flagged)]"}>
                      {containerSummary.massBalance.code} ({containerSummary.massBalance.variancePct}%)
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setContainerTrackerOpen(true)}
                      className="inline-flex items-center gap-1.5 border border-[var(--ink)] bg-fabric-ink px-3 py-1.5 text-[10px] uppercase text-[var(--parchment)]"
                    >
                      <Ship size={12} />
                      TRACK VESSEL &amp; CONTAINER (AIS) →
                    </button>
                    <button
                      type="button"
                      disabled={filingBusy}
                      onClick={() => void draftContainerFiling()}
                      className="border border-[var(--c-steward)] bg-[var(--c-steward)] px-3 py-1.5 text-[10px] uppercase text-[var(--parchment)]"
                    >
                      {filingBusy ? "BUILDING PACK…" : "1. DRAFT EUDR FILING PACK →"}
                    </button>
                    {filingDraft && filingDraft.status !== "submitted" && (
                      <>
                        <label className="inline-flex items-center gap-1.5 text-[10px] text-ink">
                          <input
                            type="checkbox"
                            checked={humanConfirmFiling}
                            onChange={(e) => setHumanConfirmFiling(e.target.checked)}
                          />
                          Confirm Legal Operator Review
                        </label>
                        <button
                          type="button"
                          disabled={!humanConfirmFiling || filingBusy}
                          onClick={() => void submitContainerFiling()}
                          className="border border-[var(--ink)] bg-fabric-ink px-3 py-1.5 text-[10px] uppercase text-[var(--parchment)] disabled:opacity-40"
                        >
                          2. RECORD TRACES SUBMISSION ✓
                        </button>
                      </>
                    )}
                  </div>

                  {filingDraft && (
                    <div className="border border-[var(--hairline)] bg-fabric-deep p-2.5 text-[10px]">
                      <p className="font-semibold text-[var(--status-verified)]">
                        Status: {filingDraft.status.toUpperCase()} · Payload SHA-256: {filingDraft.payloadSha256.slice(0, 18)}…
                        {filingDraft.tracesReference ? ` · Ref: ${filingDraft.tracesReference}` : ""}
                      </p>
                      <pre className="mt-1.5 max-h-24 overflow-auto text-[10px] text-slate">{filingDraft.tracesCsv}</pre>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Soluble EUDR Dec 30 2027 & Retained 60kg Sample 4-Disposition Desk */}
            <div className="border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-6">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                EUDR SOLUBLE COFFEE MASS-BALANCE (IN SCOPE 30 DEC 2027 · 2.6:1)
              </p>
              <p className="mt-1 text-xs text-slate">
                Reconciles finished HS 2101.11 soluble exports against EUDR-cleared green coffee inputs.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-3 font-mono text-[11px]">
                <label>
                  <span className="text-[10px] uppercase text-slate">Soluble Output (kg)</span>
                  <input
                    type="number"
                    step={250}
                    value={solubleOutKg}
                    onChange={(e) => setSolubleOutKg(Number(e.target.value))}
                    className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-1.5 tabular-nums"
                  />
                </label>
                <label>
                  <span className="text-[10px] uppercase text-slate">Cleared Green Input (kg)</span>
                  <input
                    type="number"
                    step={500}
                    value={solubleGreenInKg}
                    onChange={(e) => setSolubleGreenInKg(Number(e.target.value))}
                    className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-1.5 tabular-nums"
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={() => void runSolubleCheck()}
                className="mt-3 border border-[var(--ink)] bg-fabric-ink px-3 py-1.5 font-mono text-[10px] uppercase text-[var(--parchment)]"
              >
                VALIDATE SOLUBLE MASS BALANCE →
              </button>
              {solubleResult && (
                <p className={`mt-3 border border-[var(--hairline)] p-2.5 font-mono text-[11px] ${solubleResult.massBalanceCompliant ? "text-[var(--status-verified)]" : "text-[var(--status-flagged)]"}`}>
                  {solubleResult.verdict} · Required Green: {solubleResult.requiredGreenInputKg} kg · Delta:{" "}
                  {solubleResult.surplusOrDeficitKg} kg
                </p>
              )}
            </div>

            <div className="border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-6">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                INTAKE &amp; EXCEPTION DESK · BLIND 350G/60KG RETAINED SAMPLE CUSTODY
              </p>
              <p className="mt-1 text-xs text-slate">
                Seal blind cold-chain arbitration pulls via POST /v1/retained-samples before closing Tier 2/3 receiving disputes.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-[11px]">
                <label>
                  <span className="text-[10px] uppercase text-slate">Cold-Chain Seal Code</span>
                  <input
                    type="text"
                    value={sampleSealCode}
                    onChange={(e) => setSampleSealCode(e.target.value)}
                    className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
                  />
                </label>
                <label>
                  <span className="text-[10px] uppercase text-slate">Sample Weight (g)</span>
                  <input
                    type="number"
                    min={100}
                    step={50}
                    value={sampleWeightG}
                    onChange={(e) => setSampleWeightG(Math.max(50, Number(e.target.value)))}
                    className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 tabular-nums text-ink"
                  />
                </label>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={sampleLogBusy}
                  onClick={() => void sealRetainedSample()}
                  className="border border-[var(--ink)] bg-fabric-ink px-3 py-1.5 font-mono text-[10px] uppercase text-[var(--parchment)]"
                >
                  {sampleLogBusy ? "SEALING…" : `SEAL BLIND SAMPLE (${activeLot.lotCode}) →`}
                </button>
                <span className="font-mono text-[10px] text-slate">
                  Logged pulls: {retainedSamples.length} · Active Blind Code: <strong className="text-ink">{blindSampleRef || "none"}</strong>
                </span>
              </div>
              {sampleLogNotice && (
                <p className="mt-2 font-mono text-[10px] text-[var(--status-verified)]">{sampleLogNotice}</p>
              )}

              <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-[10px]">
                {(
                  [
                    ["RELEASE", "01. Release Full Lot ✓"],
                    ["SORT_CLEAN", "02. Sort / Reclean At Mill"],
                    ["DISCOUNT_ESCROW", "03. Apply QC Escrow Delta"],
                    ["REJECT_RETURN", "04. Reject & Retain 60-kg Proof"],
                  ] as const
                ).map(([code, label]) => (
                  <button
                    key={code}
                    type="button"
                    disabled={dispositionBusy}
                    onClick={() => {
                      setSampleDisposition(code);
                      if (activeException) {
                        void disposeLotException(activeException.id, code, activeLot.lotCode);
                      }
                    }}
                    className={`border px-2.5 py-2 text-left uppercase ${
                      sampleDisposition === code
                        ? "border-[var(--c-steward)] bg-[var(--c-steward)] text-[var(--parchment)]"
                        : "border-[var(--hairline)] text-ink"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="mt-3 font-mono text-[11px] text-slate">
                Active lot <strong className="text-ink">{activeLot.lotCode}</strong> disposition:{" "}
                <strong className="text-ink">{activeException?.dispositionAction ?? sampleDisposition}</strong>
                {activeException ? ` (Tier ${activeException.tier} · Reviewer: ${reviewerActorId})` : ""}.
              </p>
              {dispositionProblem && (
                <p className="mt-2 border border-[var(--status-flagged)] bg-fabric-deep p-2 font-mono text-[10px] text-[var(--status-flagged)]">
                  Blocked [{dispositionProblem.code}]: {dispositionProblem.detail} · Remedy: {dispositionProblem.remedy}
                </p>
              )}
            </div>

            {/* Chart 5: Synchronized Fermentation & Artisan Roast Kinetics Twin */}
            <div className="border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-12">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                CHART 5 · FERMENTATION &amp; ROAST KINETICS TWIN (K-DENSE PH/TEMP + ARTISAN .ALOG)
              </p>
              <p className="mt-1 text-xs text-slate">
                Verifies pH 3.80 anaerobic drain halt, 0.53–0.58 drying water activity ceiling, First Crack onset, and 14.5–17% DTR development band.
              </p>
              <div className="mt-4">
                <FermentationRoastTwinChart lotCode={activeLot.lotCode} />
              </div>
            </div>
          </section>
        )}

        {/* TAB 3: PASS-THROUGH MONITOR & VIETNAM COLLECTOR DESK */}
        {activeTab === "passthrough" && (
          <section className="grid gap-6 lg:grid-cols-12">
            <div className="border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-6">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                80+ SPECIALTY FLOOR vs 70–79 MARKET+15% EVALUATOR
              </p>
              <p className="mt-1 text-sm text-slate">
                Applying $3.00/lb unconditionally to 76-pt Robusta loses ~$2,800/t against Đắk Lắk bulk pricing. Test
                deterministic floor routing, GAP-3 SLA (&gt;7d), and NADE-2.0 (&lt;80% direct farmer share).
              </p>

              <div className="mt-4 grid grid-cols-2 gap-3 font-mono text-[11px] sm:grid-cols-3">
                <label>
                  <span className="text-[10px] uppercase text-slate">Cup Score</span>
                  <input
                    type="number"
                    step="0.25"
                    value={evalCupScore}
                    onChange={(e) => setEvalCupScore(Number(e.target.value))}
                    className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 tabular-nums"
                  />
                </label>
                <label>
                  <span className="text-[10px] uppercase text-slate">Market $/lb</span>
                  <input
                    type="number"
                    step="0.05"
                    value={evalMarketBench}
                    onChange={(e) => setEvalMarketBench(Number(e.target.value))}
                    className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 tabular-nums"
                  />
                </label>
                <label>
                  <span className="text-[10px] uppercase text-slate">Sale Price $/lb</span>
                  <input
                    type="number"
                    step="0.05"
                    value={evalSalePrice}
                    onChange={(e) => setEvalSalePrice(Number(e.target.value))}
                    className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 tabular-nums"
                  />
                </label>
                <label>
                  <span className="text-[10px] uppercase text-slate">Farmer Paid $/lb</span>
                  <input
                    type="number"
                    step="0.05"
                    value={evalPaidFarmer}
                    onChange={(e) => setEvalPaidFarmer(Number(e.target.value))}
                    className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 tabular-nums"
                  />
                </label>
                <label>
                  <span className="text-[10px] uppercase text-slate">Collector Split %</span>
                  <input
                    type="number"
                    value={evalCollectorPct}
                    onChange={(e) => setEvalCollectorPct(Number(e.target.value))}
                    className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 tabular-nums"
                  />
                </label>
                <label>
                  <span className="text-[10px] uppercase text-slate">Days Since Delivery</span>
                  <input
                    type="number"
                    value={evalDays}
                    onChange={(e) => setEvalDays(Number(e.target.value))}
                    className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 tabular-nums"
                  />
                </label>
              </div>

              <button
                type="button"
                disabled={floorEvalBusy}
                onClick={() => void runFloorEval()}
                className="mt-4 border border-[var(--c-steward)] bg-[var(--c-steward)] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--parchment)]"
              >
                {floorEvalBusy ? "EVALUATING…" : "EVALUATE FLOOR & PASS-THROUGH →"}
              </button>

              {floorEvalResult && (
                <div className="mt-4 border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px]">
                  <p className="font-semibold text-ink">
                    {floorEvalResult.track} · Required Floor: ${floorEvalResult.requiredFloorPerLbUsd.toFixed(2)}/lb
                  </p>
                  <p className="mt-1 text-slate">
                    Upside Pool Share: {floorEvalResult.upsideSharePct}% · Farmer Direct:{" "}
                    {floorEvalResult.farmerDirectUpsidePct}% (≥80% target)
                  </p>
                  {floorEvalResult.flags.length === 0 ? (
                    <p className="mt-2 text-[var(--status-verified)]">✓ COVENANT & SLA COMPLIANT</p>
                  ) : (
                    <ul className="mt-2 space-y-1 text-[var(--status-flagged)]">
                      {floorEvalResult.flags.map((f) => (
                        <li key={f.code}>
                          ✖ [{f.code}] {f.message}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-6">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                CORRIDOR PASS-THROUGH DOT PLOT & PRE-TẾT COLLECTOR DESK
              </p>
              <div className="mt-3">
                <PassThroughDotPlot lots={lots} />
              </div>
              <div className="mt-4 border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[10px]">
                <p className="font-semibold uppercase tracking-[0.12em] text-ink">
                  KARMIC CIRCLE PILOT GATE 1 (PAID BEFORE TẾT · 06 FEB 2027)
                </p>
                <p className="mt-1 text-slate">
                  6–10 collectors · 150–300 farmers · 20–40t at 80+ CQI. ThunderPhone VI voice intake logs separate
                  coffee proceeds from fertilizer advances on instant Zalo/SMS receipts.
                </p>
              </div>
            </div>
          </section>
        )}

        {/* TAB 4: SEALED OFFER SHEET & TIMESFM FORECAST */}
        {activeTab === "offer" && (
          <section className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-6">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                    SEALED OFFER SHEET · 4-RING DISCLOSURE GRANT MATRIX
                  </p>
                  <ShieldCheck className="h-4 w-4 text-[var(--c-steward)]" aria-hidden="true" />
                </div>

                <label className="mt-3 block font-mono text-[11px]">
                  <span className="text-[10px] uppercase tracking-[0.12em] text-slate">Buyer Counterparty (Ring 2)</span>
                  <input
                    type="text"
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-1.5 text-ink"
                  />
                </label>

                <div className="mt-4 space-y-2 border-t border-[var(--hairline)] pt-3 font-mono text-[11px]">
                  {/* Hard Brass-Locked Clause 5 Row */}
                  <div className="flex items-center justify-between border border-[var(--c-steward)] bg-fabric-deep px-3 py-2">
                    <span className="inline-flex items-center gap-2 font-semibold text-ink">
                      <Lock className="h-3.5 w-3.5 text-[var(--c-steward)]" aria-hidden="true" />
                      Ring 1 — Floor Paid Proof & Share Band (Clause 5)
                    </span>
                    <span className="text-[10px] uppercase text-[var(--status-verified)]">LOCKED PUBLIC ✓</span>
                  </div>

                  <label className="flex cursor-pointer items-center justify-between border border-[var(--hairline)] px-3 py-2">
                    <span>Ring 4 → 2: Disclose Named Farmer & Story</span>
                    <input
                      type="checkbox"
                      checked={discloseFarmerName}
                      onChange={(e) => setDiscloseFarmerName(e.target.checked)}
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between border border-[var(--hairline)] px-3 py-2">
                    <span>Ring 3 → 2: Disclose Exact Farmgate $/lb</span>
                    <input
                      type="checkbox"
                      checked={discloseExactFarmgate}
                      onChange={(e) => setDiscloseExactFarmgate(e.target.checked)}
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between border border-[var(--hairline)] px-3 py-2">
                    <span>Ring 2: Disclose Q-Grader Panel Identities</span>
                    <input
                      type="checkbox"
                      checked={discloseCupperNames}
                      onChange={(e) => setDiscloseCupperNames(e.target.checked)}
                    />
                  </label>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={offerBusy}
                    onClick={() => void runOfferProof()}
                    className="border border-[var(--c-steward)] bg-[var(--c-steward)] px-4 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--parchment)]"
                  >
                    {offerBusy ? "SIGNING ED25519…" : "ISSUE ZERO-PII SEALED OFFER PROOF →"}
                  </button>
                  <Link
                    to={discloseFarmerName && discloseExactFarmgate ? "/scan/lot-001" : "/scan/lot-001?ring=sealed"}
                    className="border border-[var(--hairline)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-ink hover:border-ink"
                  >
                    OPEN BUYER /SCAN PREVIEW →
                  </Link>
                </div>
              </div>

              <div className="border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-6">
                <div className="flex items-center justify-between">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                    SIGNED SEALED OFFER PROOF PAYLOAD (&lt;5 KB)
                  </p>
                  <FileCheck2 className="h-4 w-4 text-[var(--c-steward)]" aria-hidden="true" />
                </div>
                {mintedProofLink && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border border-[var(--status-verified)] bg-fabric-deep p-2.5 font-mono text-[10px]">
                    <span className="text-ink">
                      Watermark: <strong>{mintedProofLink.watermarkId}</strong> · Expires {new Date(mintedProofLink.expiresAt).toLocaleDateString()}
                    </span>
                    <Link
                      to={mintedProofLink.proofUrl}
                      className="border border-[var(--c-steward)] bg-[var(--c-steward)] px-2.5 py-1 uppercase text-[var(--parchment)]"
                    >
                      OPEN PUBLIC PROOF LINK →
                    </Link>
                  </div>
                )}
                {offerProof ? (
                  <div className="mt-3 space-y-2 font-mono text-[10px]">
                    <p className="text-[var(--status-verified)]">
                      ✓ Ed25519 Signed ({offerProof.signerKeyId}) · {offerProof.payloadBytes} bytes · SHA-256{" "}
                      {offerProof.payloadHash.slice(0, 18)}…
                    </p>
                    <pre className="max-h-60 overflow-auto border border-[var(--hairline)] bg-fabric-deep p-3 text-[10px] leading-relaxed text-ink">
                      {JSON.stringify(offerProof.proof, null, 2)}
                    </pre>
                  </div>
                ) : (
                  <p className="mt-4 font-mono text-xs text-slate">
                    Configure Ring 2 disclosure grants and click &ldquo;Issue Zero-PII Sealed Offer Proof&rdquo; to mint an
                    off-ledger buyer proof card recorded in the AI Flight Recorder.
                  </p>
                )}
              </div>
            </div>

            {/* Offline EU Audit Bundle + Ring 4 Cryptographic Erasure Tombstone */}
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-6">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                  OFFLINE EU AUDIT BUNDLE (MASTERNEX AUDIT-VERIFY PARITY)
                </p>
                <p className="mt-1 text-xs text-slate">
                  Exports digest-only chain records and Ed25519 Merkle proofs so EU inspectors verify provenance offline without
                  database access (5-year EUDR dossier archive).
                </p>
                <button
                  type="button"
                  disabled={auditBundleBusy}
                  onClick={() => void exportAuditBundle()}
                  className="mt-3 border border-[var(--ink)] bg-fabric-ink px-4 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--parchment)]"
                >
                  {auditBundleBusy ? "BUILDING DOSSIER..." : "EXPORT & VERIFY OFFLINE EU AUDIT BUNDLE ↓"}
                </button>
                {auditBundleSummary && (
                  <div className="mt-3 border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[10px] text-ink">
                    <p className="text-[var(--status-verified)]">
                      ✓ {auditBundleSummary.schema} · Chain Valid: {String(auditBundleSummary.chainValid)} ·{" "}
                      {auditBundleSummary.totalRecords} record(s)
                    </p>
                    <p className="mt-1 text-slate">$ {auditBundleSummary.cliParityCommand}</p>
                  </div>
                )}
              </div>

              <div className="border border-[var(--hairline)] bg-burlap-card p-5 lg:col-span-6">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                  RING 4 CRYPTOGRAPHIC ERASURE TOMBSTONE (GDPR / DECREE 13 vs EUDR)
                </p>
                <p className="mt-1 text-xs text-slate">
                  Erases personal data off-ledger while sealing an immutable tombstone leaf hash so the 5-year EUDR chain and
                  Floor Paid ✓ status stay intact.
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2 font-mono text-[11px]">
                  <input
                    type="text"
                    value={tombstoneSubject}
                    onChange={(e) => setTombstoneSubject(e.target.value)}
                    className="border border-[var(--hairline)] bg-burlap-input px-2.5 py-1.5"
                  />
                  <select
                    value={tombstoneJurisdiction}
                    onChange={(e) => setTombstoneJurisdiction(e.target.value as typeof tombstoneJurisdiction)}
                    className="border border-[var(--hairline)] bg-burlap-card px-2.5 py-1.5"
                  >
                    <option value="VN_DECREE13_LAW91">Vietnam Decree 13 / Law 91</option>
                    <option value="GDPR_ART17">EU GDPR Art. 17</option>
                    <option value="CCPA_DELETE">US CCPA Delete</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => void runTombstone()}
                  className="mt-3 border border-[var(--c-steward)] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--c-steward)]"
                >
                  SEAL CRYPTOGRAPHIC ERASURE TOMBSTONE →
                </button>
                {tombstoneResult && (
                  <p className="mt-3 border border-[var(--hairline)] bg-fabric-deep p-2.5 font-mono text-[10px] text-ink">
                    ✓ {tombstoneResult.personalDataStatus} · Tombstone {tombstoneResult.tombstoneLeafHash.slice(0, 16)}… · Floor Paid Preserved:{" "}
                    {String(tombstoneResult.floorPaidProofPreserved)}
                  </p>
                )}
              </div>
            </div>

            <div className="border border-[var(--hairline)] bg-burlap-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                    TIMESFM OFFER CORRIDOR & COUNTERPARTY VAR
                  </p>
                  {forecastData && (
                    <p className="mt-0.5 font-mono text-xs text-ink">
                      Recommended Minimum Sealed Offer:{" "}
                      <strong className="tabular-nums text-[var(--c-steward)]">
                        ${forecastData.recommendedMinimumOfferUsdPerLb.toFixed(2)}/lb FOB
                      </strong>
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                  <select
                    value={forecastOrigin}
                    onChange={(e) => setForecastOrigin(e.target.value as typeof forecastOrigin)}
                    className="border border-[var(--hairline)] bg-burlap-card px-2.5 py-1 text-ink"
                  >
                    <option value="Vietnam Robusta 80+">Vietnam Robusta 80+ ($3.00 floor)</option>
                    <option value="Vietnam Arabica 80+">Vietnam Arabica 80+ ($3.00 floor)</option>
                    <option value="Vietnam Robusta 75-79">Vietnam Robusta 75–79 (Mkt+15%)</option>
                    <option value="Colombia Huila 84+">Colombia Huila 84+ ($3.00 floor)</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={forecastTonnes}
                    onChange={(e) => setForecastTonnes(Math.max(1, Number(e.target.value)))}
                    className="w-20 border border-[var(--hairline)] bg-burlap-input px-2 py-1 tabular-nums text-ink"
                  />
                  <span className="text-[10px] text-slate">tonnes</span>
                </div>
              </div>
              {forecastData && (
                <div className="mt-4">
                  <TimesFmOfferFanChart series={forecastData.series} varScenarios={forecastData.varScenarios} />
                </div>
              )}
            </div>

            <div className="border border-[var(--hairline)] bg-burlap-card p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                6-ACTOR SHAPLEY MARGIN WATERFALL ($18/LB EQUIVALENT · $0.00/LB UNDISCLOSED)
              </p>
              <div className="mt-3">
                <ShapleyWaterfallChart />
              </div>
            </div>
          </section>
        )}

        {/* TAB 5: COMMERCIAL LADDER, CORRIDOR ROI & SYSTEM BOUNDARIES */}
        {activeTab === "commercial" && (
          <section className="space-y-6">
            <div className="grid gap-4 md:grid-cols-3">
              {DOOR06_PLANS.map((plan) => (
                <div key={plan.code} className="border border-[var(--hairline)] bg-burlap-card p-5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--c-steward)]">
                    BILLING PREVIEW · {DOOR06_BILLING_START}
                  </p>
                  <h2 className="mt-1 font-display text-2xl text-ink">{plan.name}</h2>
                  <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-ink">
                    ${plan.monthlyUsd.toLocaleString()}/mo
                  </p>
                  <p className="font-mono text-[10px] text-slate">
                    ${plan.annualUsd.toLocaleString()}/yr · {plan.tradeFeePct}% trade fee ({plan.foundingTradeFeePct}%
                    founding · $0 farmers)
                  </p>
                  <p className="mt-3 text-sm text-slate">{plan.blurb}</p>
                  <p className="mt-2 border-t border-[var(--hairline)] pt-2 font-mono text-[10px] text-ink">
                    {plan.ringIsolation}
                  </p>
                  <ul className="mt-3 space-y-1 font-mono text-[10px] text-slate">
                    {plan.highlights.map((h) => (
                      <li key={h}>✓ {h}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            {/* 50,000-Farm Illustrative Corridor Model */}
            <div className="border border-[var(--hairline)] bg-burlap-card p-5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                ILLUSTRATIVE CORRIDOR SCENARIO MODEL (NOT REALIZED CUSTOMER REVENUE)
              </p>
              <div className="mt-3 grid gap-4 md:grid-cols-3 font-mono">
                <label className="text-[11px]">
                  <span className="text-[10px] uppercase text-slate">Mapped Farms ($45 manual → $6 offline)</span>
                  <input
                    type="number"
                    step={1000}
                    value={corridorFarms}
                    onChange={(e) => setCorridorFarms(Math.max(100, Number(e.target.value)))}
                    className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-1.5 tabular-nums"
                  />
                </label>
                <label className="text-[11px]">
                  <span className="text-[10px] uppercase text-slate">Containers / Yr (3% × 60% dispute reduction)</span>
                  <input
                    type="number"
                    step={50}
                    value={corridorContainers}
                    onChange={(e) => setCorridorContainers(Math.max(10, Number(e.target.value)))}
                    className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-1.5 tabular-nums"
                  />
                </label>
                <div className="border border-[var(--hairline)] bg-fabric-deep p-3">
                  <p className="text-[10px] uppercase text-slate">MODELED YEAR-1 SAVINGS vs $288K DESK</p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--c-steward)]">
                    ${totalCorridorSavings.toLocaleString()} ({roiMultiple}×)
                  </p>
                </div>
              </div>
            </div>

            {/* Five Promises & Honest System Boundaries */}
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="border border-[var(--hairline)] bg-burlap-card p-5">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                  THE 5-CLAUSE IMPORTER COVENANT
                </p>
                <dl className="mt-3 space-y-2 border-t border-[var(--hairline)] pt-3">
                  {IMPORTER_COVENANT.map((c) => (
                    <div key={c.clause} className="border-b border-dotted border-[var(--hairline)] pb-2">
                      <dt className="font-mono text-[11px] font-semibold text-ink">
                        {c.clause}. {c.title}
                      </dt>
                      <dd className="text-xs text-slate">{c.detail}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div className="border border-[var(--hairline)] bg-burlap-card p-5 font-mono text-[11px]">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--status-review)]">
                  HONEST SYSTEM BOUNDARIES & EXCLUSIONS
                </p>
                <ul className="mt-3 space-y-2 text-slate">
                  <li>
                    • <strong className="text-ink">Legal Operator:</strong> AUCTUM prepares geolocation dossiers and
                    TRACES-NT artifacts; the EU importer remains the legal Operator.
                  </li>
                  <li>
                    • <strong className="text-ink">Assurance Posture:</strong> Controls are <em>designed to</em> isolate
                    Ring 3 tenant data; pre-SOC 2 Type II independent audit.
                  </li>
                  <li>
                    • <strong className="text-ink">Billing &amp; Revenue:</strong> Billing remains off ($0 baseline) until
                    M4 (April 1, 2027), pending 20+ importer conversations &amp; 3 pilot LOIs.
                  </li>
                  <li>
                    • <strong className="text-ink">Tortellini CNC Intelligence:</strong>{" "}
                    {corridorBenchmark
                      ? `${corridorBenchmark.tortelliniAdapter.status} (${corridorBenchmark.tortelliniAdapter.reason})`
                      : "Explicitly excluded behind an unverified adapter boundary with zero fabricated telemetry."}
                  </li>
                </ul>
              </div>
            </div>

            {/* PRINCE Federated Enclave & Tenant-RLS Benchmark (Sprints 8-9) */}
            {corridorBenchmark && (
              <div className="border border-[var(--hairline)] bg-burlap-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                    PRINCE FEDERATED ENCLAVE · SUPERSET TENANT-RLS CORRIDOR BENCHMARK
                  </p>
                  <p className="font-mono text-[10px] uppercase text-[var(--status-verified)]">
                    RAW TENANT BOOKS EXPOSED: {corridorBenchmark.rawBooksExposed}
                  </p>
                </div>
                <p className="mt-1 text-xs text-slate">{corridorBenchmark.corridorScaleNote}</p>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full border-collapse text-left font-mono text-[11px]">
                    <thead>
                      <tr className="border-b border-[var(--hairline)] text-[10px] uppercase text-slate">
                        <th className="py-2 pr-3">Central Highlands Corridor</th>
                        <th className="py-2 pr-3 text-right">Co-Ops</th>
                        <th className="py-2 pr-3 text-right">Polygons Verified</th>
                        <th className="py-2 pr-3 text-right">80+ Lot Share</th>
                        <th className="py-2 pr-3 text-right">Median Settlement</th>
                        <th className="py-2 text-right">Overlap Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--hairline)]">
                      {corridorBenchmark.provinces.map((p) => (
                        <tr key={p.province}>
                          <td className="py-2 pr-3 text-ink">{p.province}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">{p.participatingCoOps}</td>
                          <td className="py-2 pr-3 text-right tabular-nums text-[var(--status-verified)]">
                            {p.verifiedPolygonsPct}%
                          </td>
                          <td className="py-2 pr-3 text-right tabular-nums">{p.meanCqi80PlusSharePct}%</td>
                          <td className="py-2 pr-3 text-right tabular-nums">{p.medianSettlementDays}d</td>
                          <td className="py-2 text-right tabular-nums">{p.eudrOverlapRatePct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Sprint 9: Device Key Rotation, Compromised Revocation & WebAuthn Passkey Readiness */}
            <div className="border border-[var(--hairline)] bg-burlap-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                  DEVICE KEY ROTATION, REVOCATION &amp; WEBAUTHN PASSKEY READINESS
                </p>
                <span className="font-mono text-[10px] uppercase text-slate">
                  Runbook: docs/runbooks/key-rotation-and-oncall.md
                </span>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-3 font-mono text-[11px]">
                <label>
                  <span className="text-[10px] uppercase text-slate">Paired Handset UUID</span>
                  <input
                    type="text"
                    value={keyRotateDeviceId}
                    onChange={(e) => setKeyRotateDeviceId(e.target.value)}
                    className="mt-1 w-full border border-[var(--hairline)] bg-burlap-input px-2.5 py-1.5 text-ink"
                  />
                </label>
                <label>
                  <span className="text-[10px] uppercase text-slate">Rotation / Revocation Reason</span>
                  <select
                    value={keyRotateReason}
                    onChange={(e) => setKeyRotateReason(e.target.value as typeof keyRotateReason)}
                    className="mt-1 w-full border border-[var(--hairline)] bg-burlap-card px-2.5 py-1.5 text-ink"
                  >
                    <option value="scheduled_rotation">Scheduled 90-Day Key Rotation</option>
                    <option value="suspected_compromise">Suspected Handset Compromise (Immediate Revoke)</option>
                    <option value="device_decommissioned">Device Decommissioned (Revoke)</option>
                  </select>
                </label>
                <label className="flex items-end gap-2 pb-1.5 text-[10px] text-ink">
                  <input
                    type="checkbox"
                    checked={keyRotateConfirm}
                    onChange={(e) => setKeyRotateConfirm(e.target.checked)}
                  />
                  Confirm Admin Passkey Step-Up Review
                </label>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={securityBusy}
                  onClick={() => void runKeyRotationTest()}
                  className="border border-[var(--c-steward)] bg-[var(--c-steward)] px-3 py-1.5 font-mono text-[10px] uppercase text-[var(--parchment)]"
                >
                  ROTATE / REVOKE HANDSET KEY →
                </button>
                <button
                  type="button"
                  disabled={securityBusy}
                  onClick={() => void requestPasskeyChallenge()}
                  className="border border-[var(--ink)] bg-fabric-ink px-3 py-1.5 font-mono text-[10px] uppercase text-[var(--parchment)]"
                >
                  ISSUE WEBAUTHN PASSKEY CHALLENGE →
                </button>
              </div>
              {keyRotateReceipt && (
                <p className="mt-3 border border-[var(--hairline)] bg-fabric-deep p-2.5 font-mono text-[10px] text-ink">
                  ✓ Key Event {keyRotateReceipt.eventId.slice(0, 12)} · Rotated: {String(keyRotateReceipt.rotated)} · Revoked:{" "}
                  {String(keyRotateReceipt.revoked)} · Prev SHA-256: {keyRotateReceipt.previousKeySha256.slice(0, 16)}…
                </p>
              )}
              {passkeyChallenge && (
                <p className="mt-2 border border-[var(--hairline)] bg-fabric-deep p-2.5 font-mono text-[10px] text-ink">
                  ✓ WebAuthn Passkey Challenge issued for RP {passkeyChallenge.rpId}: {passkeyChallenge.challenge.slice(0, 20)}… (Expires{" "}
                  {new Date(passkeyChallenge.expiresAt).toLocaleTimeString()})
                </p>
              )}
            </div>
          </section>
        )}

        {activeTab === "logistics" && <LogisticsControlTowerPanel />}
        {activeTab === "science" && <ScienceLabPanel />}
      </main>

      <Drawer
        open={containerTrackerOpen}
        onClose={() => setContainerTrackerOpen(false)}
        kicker={`SHIP TRACKER · SAMPLE · ${containerSummary?.container.id ?? "CNT-VN-2026-001"} (${containerSummary?.container.iso6346 ?? "MAEU8841209"})`}
        accent="var(--c-steward)"
      >
        <VesselContainerTracker
          accent="var(--c-steward)"
          initialContainerId={containerSummary?.container.id ?? "CNT-VN-2026-001"}
          initialIso={containerSummary?.container.iso6346 ?? "MAEU8841209"}
          initialVesselName="MAERSK MC-KINNEY MOLLER"
          initialMmsi="219023845"
          initialImo="9632064"
          initialMasterBl="HLCUSGN26019481"
          initialLotCode="24-017"
        />
      </Drawer>
    </div>
  );
}
