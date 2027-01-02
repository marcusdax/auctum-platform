import { deskFetch } from "@/lib/deskServer";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  buildPortArrivalAndDemurrageAssessment,
  evaluateCorridorEmissionsAndDisruption,
  evaluateCustomsAndTradeReadiness,
  evaluateDemurrageAndDetention,
  evaluateTotalLandedCost,
  INCOTERMS_2020_MATRIX,
  type BillOfLadingType,
  type CorridorId,
  type CustomsJurisdiction,
  type DemurrageGuardAlert,
  type DisruptionScenario,
  type DutyRegime,
  type FreightMode,
  type Incoterm2020Code,
  type MarineFuelClass,
  type MarineInsuranceClause,
} from "../../../packages/domain/src/index.ts";
import VesselContainerTracker from "@/components/steward/VesselContainerTracker";

const AXIS_STYLE = { fontSize: 10, fontFamily: "IBM Plex Mono, monospace", fill: "#536056" };
const GRID_COLOR = "rgba(23, 35, 29, 0.12)";

interface SealedLogisticsReceipt {
  id: string;
  subjectCode: string;
  kind: string;
  formulaVersion: string;
  verdict: string;
  reasonCode: string;
  payloadSha256: string;
  evaluatedBy: string;
  evaluatedAt: string;
}

interface DestinationDrayageResult {
  mode: "GOOGLE_ROUTES_API_LIVE" | "OFFLINE_ESTIMATE";
  mapEngine: string;
  attributionId: string;
  countryCode: string;
  portUnlocode: string;
  destinationLabel: string;
  distanceKm: number;
  durationMinutes: number;
}

const CARRIER_SCORECARD = [
  {
    carrier: "Maersk AE7 (Bio-Methanol Option)",
    lane: "VNSGN -> NLRTM",
    reliabilityPct: "81.4%",
    rollOverPct: "4.2%",
    freeDays: "5d Dem / 7d Det",
    thcUsd: "$600",
    landedDeltaLb: "+$0.012/lb",
  },
  {
    carrier: "Hapag-Lloyd FE3 (Gemini Hub)",
    lane: "VNSGN -> DEHAM",
    reliabilityPct: "84.1%",
    rollOverPct: "3.6%",
    freeDays: "6d Dem / 8d Det",
    thcUsd: "$620",
    landedDeltaLb: "+$0.008/lb",
  },
  {
    carrier: "MSC Lion (Standalone)",
    lane: "VNSGN -> NLRTM",
    reliabilityPct: "73.8%",
    rollOverPct: "8.9%",
    freeDays: "4d Dem / 6d Det",
    thcUsd: "$560",
    landedDeltaLb: "Baseline",
  },
  {
    carrier: "ONE PS3 Trans-Pacific",
    lane: "VNSGN -> USOAK",
    reliabilityPct: "77.5%",
    rollOverPct: "6.4%",
    freeDays: "4d Dem / 5d Det",
    thcUsd: "$710",
    landedDeltaLb: "+$0.019/lb",
  },
];

const DRAYAGE_CORRIDORS = [
  {
    id: "NLRTM_AMS",
    label: "Rotterdam Maasvlakte -> Amsterdam Bonded Roastery (EEA)",
    countryCode: "NL",
    portUnlocode: "NLRTM",
    originLat: 51.9556,
    originLng: 4.0279,
    destLat: 52.3874,
    destLng: 4.8994,
    destinationLabel: "Amsterdam Bonded Green Coffee Vault",
  },
  {
    id: "DEHAM_BRE",
    label: "Hamburg Eurogate -> Bremen Roastery Hub (EEA)",
    countryCode: "DE",
    portUnlocode: "DEHAM",
    originLat: 53.5292,
    originLng: 9.9144,
    destLat: 53.0793,
    destLng: 8.8017,
    destinationLabel: "Bremen Specialty Warehouse",
  },
  {
    id: "USOAK_SFO",
    label: "Port of Oakland -> East Bay Roastery DC (US)",
    countryCode: "US",
    portUnlocode: "USOAK",
    originLat: 37.7955,
    originLng: -122.2792,
    destLat: 37.8651,
    destLng: -122.2998,
    destinationLabel: "Berkeley Bonded Coffee Terminal",
  },
  {
    id: "ITTRS_MIL",
    label: "Trieste Free Port -> Milan Roastery Hub (EEA)",
    countryCode: "IT",
    portUnlocode: "ITTRS",
    originLat: 45.6495,
    originLng: 13.7605,
    destLat: 45.4642,
    destLng: 9.19,
    destinationLabel: "Milan Roastery Logistics Hub",
  },
];

const LITERACY_DRILLS = [
  {
    id: "incoterms",
    title: "Drill 1: Container Risk Gap (FOB vs. FCA at Cat Lai CY)",
    prompt:
      "A 20' FCL of Grade 1 Robusta sits in Cat Lai container yard 36 hours before vessel loading when a gantry crane drops a neighboring box on it. Under FOB Cat Lai, who bears the risk of loss?",
    options: [
      { id: "a", label: "Buyer, because the container left the dry mill." },
      { id: "b", label: "Seller, because FOB risk transfers only once loaded on board the vessel — creating a CY gap FCA eliminates." },
      { id: "c", label: "Carrier exclusively, up to 100% of specialty retail value." },
    ],
    correctId: "b",
    explanation:
      "Under Incoterms 2020, FOB transfers risk at the vessel rail. For containerized FCL cargo handed over inside a CY terminal, ICC recommends FCA (Origin CY) with an on-board B/L clause so custody and risk transfer stay aligned.",
  },
  {
    id: "demurrage",
    title: "Drill 2: Demurrage vs. Detention Clock Split",
    prompt:
      "Your container cleared Rotterdam customs on Day 6 (5 free days) and was out-gated on Day 7, then sat 9 days at the roastery before returning empty to the depot (7 free days). Which fees apply?",
    options: [
      { id: "a", label: "2 days Demurrage (inside terminal) + 2 days Detention (outside terminal equipment hold)." },
      { id: "b", label: "Only Detention, because customs cleared before return." },
      { id: "c", label: "Zero fees if the cargo was shipped under CIF." },
    ],
    correctId: "a",
    explanation:
      "Demurrage accrues inside the terminal gate after free time expires; Detention accrues outside the gate until the empty container returns to the nominated depot. CIF does not waive destination D&D.",
  },
  {
    id: "ucp600",
    title: "Drill 3: UCP 600 Letter of Credit B/L Discrepancy",
    prompt:
      "Your bank L/C specifies 'Full set 3/3 Original Clean On-Board Bills of Lading consigned to order of Issuing Bank'. The forwarder issues an Express Sea Waybill instead. What happens at bank presentation?",
    options: [
      { id: "a", label: "Bank pays automatically because Sea Waybills clear faster." },
      { id: "b", label: "Bank issues a formal UCP 600 discrepancy refusal, delaying payment and triggering discrepancy fees." },
      { id: "c", label: "Customs converts the Sea Waybill into a negotiable title." },
    ],
    correctId: "b",
    explanation:
      "A Sea Waybill is non-negotiable and cannot transfer title to an issuing bank. Under UCP 600 strict compliance, presenting a Sea Waybill against an Original 3/3 B/L clause causes bank rejection.",
  },
];

type TowerSection = "landed_dd" | "carbon_customs" | "corridor_literacy" | "vessel_tracking";

export default function LogisticsControlTowerPanel() {
  const incotermTipId = useId();
  const [section, setSection] = useState<TowerSection>("landed_dd");

  // 1. Total Landed Cost & Incoterms 2020 state
  const [incoterm, setIncoterm] = useState<Incoterm2020Code>("FOB");
  const [freightMode, setFreightMode] = useState<FreightMode>("OCEAN_FCL");
  const [dutyRegime, setDutyRegime] = useState<DutyRegime>("EVFTA_PREF_0");
  const [insuranceClause, setInsuranceClause] = useState<MarineInsuranceClause>("ICC_A_ALL_RISK");
  const [fobUsdLb, setFobUsdLb] = useState(3.25);
  const [mainFreightUsd, setMainFreightUsd] = useState(2850);
  const [aprPct, setAprPct] = useState(7.5);

  // 2. Demurrage & Detention state
  const [portCode, setPortCode] = useState("NLRTM");
  const [demFreeDays, setDemFreeDays] = useState(5);
  const [daysInTerminal, setDaysInTerminal] = useState(4);
  const [daysOutGated, setDaysOutGated] = useState(5);
  const [congestionIdx, setCongestionIdx] = useState(46);
  const [customsCleared, setCustomsCleared] = useState(true);

  // 3. GLEC Carbon, EU ETS & Disruption state
  const [corridorId, setCorridorId] = useState<CorridorId>("VNSGN_NLRTM");
  const [fuelClass, setFuelClass] = useState<MarineFuelClass>("VLSFO");
  const [disruption, setDisruption] = useState<DisruptionScenario>("BASELINE_SUEZ");

  // 4. Customs & UCP 600 state
  const [jurisdiction, setJurisdiction] = useState<CustomsJurisdiction>("EU");
  const [paymentTerm, setPaymentTerm] = useState<"LETTER_OF_CREDIT_UCP600" | "CAD_DOC_COLLECTION" | "OPEN_ACCOUNT">(
    "LETTER_OF_CREDIT_UCP600"
  );
  const [blType, setBlType] = useState<BillOfLadingType>("ORIGINAL_3_3");
  const [hoursToLading, setHoursToLading] = useState(30);
  const [advanceManifestFiled, setAdvanceManifestFiled] = useState(true);
  const [eudrDdsPresent, setEudrDdsPresent] = useState(true);
  const [otaUgKg, setOtaUgKg] = useState(1.1);

  // 5. Geo-Compliant Destination Drayage Route Proxy state
  const [selectedDrayId, setSelectedDrayId] = useState(DRAYAGE_CORRIDORS[0].id);
  const [drayBusy, setDrayBusy] = useState(false);
  const [drayResult, setDrayResult] = useState<DestinationDrayageResult | null>(null);
  const [drayGateMsg, setDrayGateMsg] = useState<string | null>(null);

  // 6. Logistics Literacy Drills & Sealed Ledger state
  const [drillAnswers, setDrillAnswers] = useState<Record<string, string>>({});
  const [sealBusy, setSealBusy] = useState<string | null>(null);
  const [sealMsg, setSealMsg] = useState<string | null>(null);
  const [receipts, setReceipts] = useState<SealedLogisticsReceipt[]>([]);

  // 7. Automated Demurrage Guard Alerts from AIS & Port Arrival Watchdog
  const [demurrageAlerts, setDemurrageAlerts] = useState<DemurrageGuardAlert[]>(() => [
    buildPortArrivalAndDemurrageAssessment({
      tenantId: "11111111-1111-4111-8111-111111111111",
      voyageId: "voy-cnt-vn-2026-001",
      containerId: "CNT-VN-2026-001",
      iso6346: "MAEU8841209",
      vesselName: "MAERSK MC-KINNEY MOLLER",
      imoNumber: "9632064",
      mmsiNumber: "219023845",
      carrierName: "Maersk AE7 String",
      portUnlocode: "NLRTM",
      eventType: "EXPECTED_ARRIVAL",
      plannedEtaIso: "2026-12-18T14:00:00Z",
      observedEtaOrAtaIso: "2026-12-20T18:00:00Z",
      delayHours: 52,
      portCongestionIndex: 62,
      freeDaysAllocated: 5,
      baseDaysInsideTerminal: 2,
      customsCleared: true,
      adapterMode: "HYBRID_AIS_SIMULATED",
      triggerSource: "SEED_WATCHDOG",
    }).alert,
  ]);

  const carbon = useMemo(
    () =>
      evaluateCorridorEmissionsAndDisruption({
        corridorId,
        netWeightGrams: freightMode === "AIR_CARGO" ? 120_000 : 19_200_000,
        fuelClass,
        disruptionScenario: disruption,
      }),
    [corridorId, freightMode, fuelClass, disruption]
  );

  const landed = useMemo(
    () =>
      evaluateTotalLandedCost({
        shipmentCode: "CNT-VN-2026-001",
        incoterm,
        mode: freightMode,
        netWeightGrams: freightMode === "AIR_CARGO" ? 120_000 : 19_200_000,
        fobPriceUsdPerLb: fobUsdLb.toFixed(4),
        mainCarriageUsd: mainFreightUsd.toFixed(4),
        bunkerAndCafUsd: (disruption === "RED_SEA_CAPE_DIVERSION" ? 960 : 420).toFixed(4),
        originThcUsd: "240.0000",
        destinationThcUsd: "360.0000",
        euEtsSurchargeUsd: carbon.euEtsSurchargeUsd,
        insuranceClause,
        dutyRegime,
        customsBrokerageUsd: "295.0000",
        inlandDrayageUsd: "680.0000",
        warehouseHandlingUsd: "410.0000",
        transitAndDwellDays: carbon.transitDaysP50 + Math.max(daysInTerminal, 3),
        workingCapitalAprPct: aprPct,
      }),
    [
      incoterm,
      freightMode,
      fobUsdLb,
      mainFreightUsd,
      disruption,
      carbon.euEtsSurchargeUsd,
      carbon.transitDaysP50,
      insuranceClause,
      dutyRegime,
      daysInTerminal,
      aprPct,
    ]
  );

  const demurrage = useMemo(
    () =>
      evaluateDemurrageAndDetention({
        iso6346: "MAEU8841209",
        portUnlocode: portCode,
        carrierName: "Maersk AE7 String",
        demurrageFreeDays: demFreeDays,
        detentionFreeDays: 7,
        daysInsideTerminal: daysInTerminal,
        daysOutGatedWithEquipment: daysOutGated,
        chassisDailyUsd: portCode === "USOAK" ? "45.0000" : "0.0000",
        portCongestionIndex: congestionIdx,
        customsCleared,
      }),
    [portCode, demFreeDays, daysInTerminal, daysOutGated, congestionIdx, customsCleared]
  );

  const customs = useMemo(
    () =>
      evaluateCustomsAndTradeReadiness({
        shipmentCode: "CNT-VN-2026-001",
        jurisdiction,
        hsCode: dutyRegime === "EU_MFN_ROASTED" ? "0901.21.00" : "0901.11.00",
        blType,
        paymentTerm,
        hoursUntilVesselLading: hoursToLading,
        advanceManifestFiled,
        eudrTracesDdsReference: eudrDdsPresent ? "TRACES-NT-2026-00918" : null,
        phytosanitaryPresent: true,
        originCertificatePresent: dutyRegime !== "EU_MFN_ROASTED",
        otaUgKg,
        sanctionsScreened: true,
        ucp600DocWeightMatch: true,
        ucp600PortNamesMatch: true,
      }),
    [jurisdiction, dutyRegime, blType, paymentTerm, hoursToLading, advanceManifestFiled, eudrDdsPresent, otaUgKg]
  );

  const waterfallChartData = useMemo(
    () =>
      landed.waterfall.map((w) => ({
        stage: w.stage.replace(/\s*\([^)]*\)/g, ""),
        usd: Number(w.usd),
        usdPerLb: Number(w.usdPerLb),
      })),
    [landed]
  );

  const loadReceipts = useCallback(async () => {
    try {
      const [evalRes, vesselsRes] = await Promise.all([
        deskFetch("/v1/logistics/evaluations"),
        deskFetch("/v1/logistics/tracking/vessels"),
      ]);
      if (evalRes.ok) {
        const json = (await evalRes.json()) as { evaluations?: SealedLogisticsReceipt[] };
        if (Array.isArray(json.evaluations)) setReceipts(json.evaluations.slice(0, 8));
      }
      if (vesselsRes.ok) {
        const vJson = (await vesselsRes.json()) as { demurrageAlerts?: DemurrageGuardAlert[] };
        if (Array.isArray(vJson.demurrageAlerts) && vJson.demurrageAlerts.length > 0) {
          setDemurrageAlerts(vJson.demurrageAlerts);
        }
      }
    } catch {
      /* offline preview fallback */
    }
  }, []);

  useEffect(() => {
    void loadReceipts();
  }, [loadReceipts]);

  const acknowledgeAlert = async (alertId: string) => {
    setDemurrageAlerts((prev) =>
      prev.map((a) => (a.id === alertId ? { ...a, acknowledged: true } : a))
    );
    try {
      await deskFetch(`/v1/logistics/tracking/alerts/${encodeURIComponent(alertId)}/ack`, {
        method: "POST",
      });
    } catch {
      /* optimistic ack maintained locally */
    }
  };

  const applyAlertToClock = (al: DemurrageGuardAlert) => {
    setPortCode(al.portUnlocode);
    setDaysInTerminal(Math.min(14, Math.max(1, al.projectedDaysInTerminal)));
    setCongestionIdx(Math.min(95, Math.max(10, al.congestionIndex)));
    setDemFreeDays(Math.min(10, Math.max(3, al.freeDaysAllocated)));
    setSection("landed_dd");
  };

  const sealEvaluation = async (kind: "landed" | "demurrage" | "carbon" | "customs") => {
    setSealBusy(kind);
    setSealMsg(null);
    try {
      const url =
        kind === "landed"
          ? "/v1/logistics/landed-cost"
          : kind === "demurrage"
          ? "/v1/logistics/demurrage"
          : kind === "carbon"
          ? "/v1/logistics/corridor-carbon"
          : "/v1/logistics/customs-check";

      const payload =
        kind === "landed"
          ? {
              shipmentCode: "CNT-VN-2026-001",
              incoterm,
              mode: freightMode,
              netWeightGrams: freightMode === "AIR_CARGO" ? 120_000 : 19_200_000,
              fobPriceUsdPerLb: fobUsdLb.toFixed(4),
              mainCarriageUsd: mainFreightUsd.toFixed(4),
              euEtsSurchargeUsd: carbon.euEtsSurchargeUsd,
              insuranceClause,
              dutyRegime,
              transitAndDwellDays: carbon.transitDaysP50 + Math.max(daysInTerminal, 3),
              workingCapitalAprPct: aprPct,
            }
          : kind === "demurrage"
          ? {
              iso6346: "MAEU8841209",
              portUnlocode: portCode,
              demurrageFreeDays: demFreeDays,
              detentionFreeDays: 7,
              daysInsideTerminal: daysInTerminal,
              daysOutGatedWithEquipment: daysOutGated,
              portCongestionIndex: congestionIdx,
              customsCleared,
            }
          : kind === "carbon"
          ? {
              corridorId,
              netWeightGrams: freightMode === "AIR_CARGO" ? 120_000 : 19_200_000,
              fuelClass,
              disruptionScenario: disruption,
            }
          : {
              shipmentCode: "CNT-VN-2026-001",
              jurisdiction,
              hsCode: dutyRegime === "EU_MFN_ROASTED" ? "0901.21.00" : "0901.11.00",
              blType,
              paymentTerm,
              hoursUntilVesselLading: hoursToLading,
              advanceManifestFiled,
              eudrTracesDdsReference: eudrDdsPresent ? "TRACES-NT-2026-00918" : null,
              otaUgKg,
            };

      const res = await deskFetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-actor-uid": "steward-logistics-desk" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { evaluationReceipt?: SealedLogisticsReceipt; detail?: string };
      if (!res.ok || !json.evaluationReceipt) {
        setSealMsg(json.detail || "Could not seal logistics evaluation.");
        return;
      }
      setReceipts((prev) => [json.evaluationReceipt!, ...prev].slice(0, 8));
      setSealMsg(
        `Sealed ${json.evaluationReceipt.kind} [${json.evaluationReceipt.verdict}] · SHA-256 ${json.evaluationReceipt.payloadSha256.slice(0, 14)}…`
      );
    } catch {
      setSealMsg("The desk server couldn't be reached. The numbers on this tab are still worked out on your device; nothing was saved.");
    } finally {
      setSealBusy(null);
    }
  };

  const runDrayageRoute = async (testProhibitedVietnam = false) => {
    setDrayBusy(true);
    setDrayGateMsg(null);
    try {
      const preset = DRAYAGE_CORRIDORS.find((d) => d.id === selectedDrayId) ?? DRAYAGE_CORRIDORS[0];
      const body = testProhibitedVietnam
        ? {
            countryCode: "VN",
            portUnlocode: "VNSGN",
            originLat: 10.7578,
            originLng: 106.7942,
            destLat: 12.7122,
            destLng: 108.1124,
            destinationLabel: "Cư M'gar Origin Mill (VN)",
          }
        : preset;
      const res = await deskFetch("/v1/logistics/destination-route", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-actor-uid": "steward-logistics-desk" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as DestinationDrayageResult & {
        code?: string;
        detail?: string;
        remedy?: string;
        evaluationReceipt?: SealedLogisticsReceipt;
      };
      if (!res.ok) {
        setDrayGateMsg(`[${json.code ?? res.status}] ${json.detail ?? "Blocked"} Remedy: ${json.remedy ?? ""}`);
        return;
      }
      setDrayResult(json);
      if (json.evaluationReceipt) {
        setReceipts((prev) => [json.evaluationReceipt!, ...prev].slice(0, 8));
      }
    } finally {
      setDrayBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Control Tower Sub-Navigation (Modern Web Guidance single-row tablist with non-color underline) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hairline)] pb-3">
        <div
          className="auctum-tower-tablist flex gap-4 overflow-x-auto font-mono text-[11px] uppercase tracking-[0.12em]"
          role="tablist"
          aria-label="Logistics Control Tower views"
        >
          {(
            [
              { id: "landed_dd", label: "1. Landed Cost & Demurrage" },
              { id: "carbon_customs", label: "2. GLEC Carbon, Disruptions & Customs" },
              { id: "corridor_literacy", label: "3. Drayage Corridor, Drills & Ledger" },
              { id: "vessel_tracking", label: "4. Live Vessel AIS, Maps & Arrivals" },
            ] as Array<{ id: TowerSection; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={section === t.id}
              onClick={() => setSection(t.id)}
              className="auctum-tower-tab shrink-0 pb-2 text-slate hover:text-ink"
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
          <span className="border border-[var(--hairline)] bg-fabric-deep px-2.5 py-1 text-ink">
            LANDED: <strong>${landed.landedCostPerLbUsd}/lb</strong>
          </span>
          <span
            className={`border px-2.5 py-1 font-semibold ${
              demurrage.riskTier === "BREACHED_ESCALATE"
                ? "border-[var(--status-alert)] text-[var(--status-alert)]"
                : demurrage.riskTier === "WARNING_48H"
                ? "border-[var(--status-review)] text-[var(--status-review)]"
                : "border-[var(--status-verified)] text-[var(--status-verified)]"
            }`}
          >
            D&amp;D: ${demurrage.totalAccruedUsd}
          </span>
          <span
            className={`border px-2.5 py-1 font-semibold ${
              customs.verdict === "COMPLIANCE_HOLD"
                ? "border-[var(--status-alert)] text-[var(--status-alert)]"
                : customs.verdict === "ACTION_REQUIRED"
                ? "border-[var(--status-review)] text-[var(--status-review)]"
                : "border-[var(--status-verified)] text-[var(--status-verified)]"
            }`}
          >
            CUSTOMS: {customs.verdict}
          </span>
          <button
            type="button"
            onClick={() => setSection("vessel_tracking")}
            className="border border-[var(--c-steward)] bg-fabric-deep px-2.5 py-1 font-semibold text-[var(--c-steward)] hover:bg-[var(--c-steward)] hover:text-[var(--parchment)]"
          >
            AIS ALERTS: {demurrageAlerts.filter((a) => !a.acknowledged && a.riskTier !== "ON_TRACK").length} →
          </button>
        </div>
      </div>

      {/* Automated Demurrage Guard Alert Watchdog Strip */}
      {demurrageAlerts.filter((a) => !a.acknowledged && a.riskTier !== "ON_TRACK").length > 0 && (
        <div
          className="border border-[var(--status-alert)] bg-burlap-card p-3.5 space-y-2"
          data-testid="automated-demurrage-alerts"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--status-alert)]">
              AUTOMATED DEMURRAGE GUARD ALERTS ({demurrageAlerts.filter((a) => !a.acknowledged && a.riskTier !== "ON_TRACK").length} ACTIVE FROM AIS PORT ARRIVAL FEED)
            </span>
            <button
              type="button"
              onClick={() => setSection("vessel_tracking")}
              className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink underline"
            >
              OPEN MARINETRAFFIC TRACKER &amp; ARRIVALS →
            </button>
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            {demurrageAlerts
              .filter((a) => !a.acknowledged && a.riskTier !== "ON_TRACK")
              .slice(0, 2)
              .map((al) => (
                <div
                  key={al.id}
                  className="flex flex-col justify-between gap-2 border border-[var(--hairline)] bg-fabric-deep p-2.5 font-mono text-[10px]"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between gap-2 font-semibold text-ink">
                      <span>
                        [{al.riskTier}] {al.iso6346} · {al.vesselName}
                      </span>
                      <span className="tabular-nums text-[var(--status-alert)]">
                        7d Proj: ${al.projected7dUsd}
                      </span>
                    </div>
                    <p className="text-slate">
                      {al.portUnlocode} (+{al.delayHours}h slip · {al.projectedDaysInTerminal}d / {al.freeDaysAllocated}d free) — {al.reason}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => applyAlertToClock(al)}
                      className="border border-[var(--c-steward)] bg-[var(--c-steward)] px-2 py-1 text-[9px] uppercase text-[var(--parchment)]"
                    >
                      SIMULATE IN BURN CLOCK
                    </button>
                    <button
                      type="button"
                      onClick={() => void acknowledgeAlert(al.id)}
                      className="border border-[var(--hairline)] px-2 py-1 text-[9px] uppercase text-slate hover:text-ink"
                    >
                      ACKNOWLEDGE
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* SECTION 1: Total Landed Cost & Demurrage / Carrier Scorecard */}
      {section === "landed_dd" && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Landed Cost & Incoterms 2020 */}
          <section className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                    TOTAL LANDED COST · INCOTERMS 2020 · EXACT NUMERIC(14,4)
                  </p>
                  <button
                    type="button"
                    popoverTarget={incotermTipId}
                    popoverTargetAction="toggle"
                    aria-label="Explain Incoterms 2020 risk and insurance rules"
                    className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-[var(--hairline)] font-mono text-[10px] text-ink hover:border-[var(--ink)]"
                  >
                    ?
                  </button>
                  <div
                    id={incotermTipId}
                    popover="auto"
                    className="auctum-toggletip max-w-xs border border-[var(--ink)] bg-burlap-card p-3 font-mono text-[11px] text-ink shadow-md"
                  >
                    <strong>Incoterms 2020 Note:</strong> Risk transfers independently of freight payment under C-rules (CFR/CIF/CPT/CIP). CIF requires only minimal ICC-C insurance; CIP 2020 mandates ICC-A All-Risk at 110% value.
                  </div>
                </div>
                <h2 className="mt-1 font-display text-xl text-ink">Door-to-Door Cost Waterfall &amp; Working Capital</h2>
              </div>
              <button
                type="button"
                disabled={sealBusy !== null}
                onClick={() => void sealEvaluation("landed")}
                className="min-h-[36px] border border-[var(--c-steward)] bg-[var(--c-steward)] px-3 py-1 font-mono text-[10px] uppercase text-[var(--parchment)] disabled:opacity-50"
              >
                {sealBusy === "landed" ? "SEALING…" : "SEAL LANDED COST"}
              </button>
            </div>

            <div className="grid gap-3 border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px] sm:grid-cols-2">
              <label className="space-y-1">
                <span>INCOTERM 2020</span>
                <select
                  value={incoterm}
                  onChange={(e) => setIncoterm(e.target.value as Incoterm2020Code)}
                  className="w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
                >
                  {(Object.keys(INCOTERMS_2020_MATRIX) as Incoterm2020Code[]).map((code) => (
                    <option key={code} value={code}>
                      {code} — {INCOTERMS_2020_MATRIX[code].name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span>TRANSPORT MODE</span>
                <select
                  value={freightMode}
                  onChange={(e) => setFreightMode(e.target.value as FreightMode)}
                  className="w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
                >
                  <option value="OCEAN_FCL">Ocean 20&apos; FCL (19.2 MT)</option>
                  <option value="OCEAN_LCL">Ocean LCL Consolidation</option>
                  <option value="RAIL_INTERMODAL">Rail Intermodal Block Train</option>
                  <option value="AIR_CARGO">Air Cargo Sample (120 kg)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span>CARGO INSURANCE</span>
                <select
                  value={insuranceClause}
                  onChange={(e) => setInsuranceClause(e.target.value as MarineInsuranceClause)}
                  className="w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
                >
                  <option value="ICC_A_ALL_RISK">ICC (A) All-Risk (110% CIF)</option>
                  <option value="ICC_B_NAMED">ICC (B) Named Perils</option>
                  <option value="ICC_C_MINIMAL">ICC (C) Minimal (Excludes Sweat)</option>
                  <option value="UNINSURED">Uninsured (General Average Exposed)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span>HS / FTA DUTY REGIME</span>
                <select
                  value={dutyRegime}
                  onChange={(e) => setDutyRegime(e.target.value as DutyRegime)}
                  className="w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
                >
                  <option value="EVFTA_PREF_0">EVFTA Green 0901.11 (0.0%)</option>
                  <option value="US_MFN_GREEN_0">US MFN Green 0901.11 (0.0%)</option>
                  <option value="RCEP_PREF">RCEP Blended (2.5%)</option>
                  <option value="EU_MFN_ROASTED">EU MFN Roasted 0901.21 (7.5%)</option>
                </select>
              </label>
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>FOB GREEN ($/LB)</span>
                  <strong className="tabular-nums">${fobUsdLb.toFixed(2)}</strong>
                </div>
                <input
                  type="range"
                  min={1.8}
                  max={8.5}
                  step={0.05}
                  value={fobUsdLb}
                  onChange={(e) => setFobUsdLb(Number(e.target.value))}
                  className="w-full"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>MAIN FREIGHT ($) · APR {aprPct}%</span>
                  <strong className="tabular-nums">${mainFreightUsd}</strong>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="range"
                    min={900}
                    max={9500}
                    step={50}
                    value={mainFreightUsd}
                    onChange={(e) => setMainFreightUsd(Number(e.target.value))}
                    aria-label="Main Freight USD"
                    className="w-full"
                  />
                  <input
                    type="range"
                    min={2}
                    max={16}
                    step={0.5}
                    value={aprPct}
                    onChange={(e) => setAprPct(Number(e.target.value))}
                    aria-label="Working Capital APR Percent"
                    className="w-full"
                  />
                </div>
              </label>
            </div>

            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={waterfallChartData.slice(1)} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
                  <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" />
                  <XAxis dataKey="stage" tick={AXIS_STYLE} interval={0} angle={-12} textAnchor="end" height={42} />
                  <YAxis tick={AXIS_STYLE} unit="$" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#F1F2EA",
                      borderColor: "rgba(23,35,29,0.25)",
                      fontFamily: "IBM Plex Mono, monospace",
                      fontSize: 11,
                    }}
                  />
                  <Bar dataKey="usd" name="Logistics Cost Component (USD)" fill="#1a6666" />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
              <div className="border border-[var(--hairline)] bg-fabric-deep p-2.5">
                <div className="text-[10px] text-slate">TOTAL LANDED</div>
                <div className="mt-0.5 text-sm font-semibold tabular-nums text-ink">${landed.totalLandedCostUsd}</div>
              </div>
              <div className="border border-[var(--hairline)] bg-fabric-deep p-2.5">
                <div className="text-[10px] text-slate">DELIVERED $/LB</div>
                <div className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--c-steward)]">
                  ${landed.landedCostPerLbUsd}
                </div>
              </div>
              <div className="border border-[var(--hairline)] bg-fabric-deep p-2.5">
                <div className="text-[10px] text-slate">CAPITAL CARRY</div>
                <div className="mt-0.5 text-sm font-semibold tabular-nums text-ink">${landed.workingCapitalCarryUsd}</div>
              </div>
            </div>

            <div className="border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px] space-y-1">
              <div className="text-slate">
                <strong>Risk Transfer ({landed.incoterm}):</strong> {landed.incotermDescriptor.riskTransferPoint} · Main Carriage:{" "}
                <strong>{landed.incotermDescriptor.mainCarriagePaidBy}</strong> · Import Customs:{" "}
                <strong>{landed.incotermDescriptor.importCustomsClearedBy}</strong>
              </div>
              <div className="font-semibold text-ink pt-1">
                {landed.reasonCode}: {landed.reason}
              </div>
              <div className="text-slate">
                <strong>Remedy:</strong> {landed.remedy}
              </div>
            </div>
          </section>

          {/* Demurrage & Detention Burn Clock + Carrier Scorecard */}
          <section className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                  DEMURRAGE &amp; DETENTION GUARD · ARXIV:2510.09844 · SUPERSET SCORECARD
                </p>
                <h2 className="mt-1 font-display text-xl text-ink">Port Free-Time Burn Clock &amp; Carrier Reliability</h2>
              </div>
              <button
                type="button"
                disabled={sealBusy !== null}
                onClick={() => void sealEvaluation("demurrage")}
                className="min-h-[36px] border border-[var(--hairline)] bg-fabric-deep px-3 py-1 font-mono text-[10px] uppercase text-ink hover:border-[var(--c-steward)] disabled:opacity-50"
              >
                {sealBusy === "demurrage" ? "SEALING…" : "SEAL D&D CLOCK"}
              </button>
            </div>

            <div className="grid gap-3 border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px] sm:grid-cols-2">
              <label className="space-y-1">
                <span>DISCHARGE PORT (UN/LOCODE)</span>
                <select
                  value={portCode}
                  onChange={(e) => setPortCode(e.target.value)}
                  className="w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
                >
                  <option value="NLRTM">NLRTM — Rotterdam Maasvlakte</option>
                  <option value="DEHAM">DEHAM — Hamburg Eurogate</option>
                  <option value="USOAK">USOAK — Port of Oakland (+Chassis)</option>
                  <option value="ITTRS">ITTRS — Trieste Free Port</option>
                </select>
              </label>
              <label className="flex items-center justify-between gap-2 border border-[var(--hairline)] px-2.5 py-1.5">
                <span>CUSTOMS CLEARED</span>
                <input
                  type="checkbox"
                  checked={customsCleared}
                  onChange={(e) => setCustomsCleared(e.target.checked)}
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>DAYS INSIDE TERMINAL (DEMURRAGE)</span>
                  <strong className="tabular-nums">{daysInTerminal}d / {demFreeDays}d free</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={14}
                  step={1}
                  value={daysInTerminal}
                  onChange={(e) => setDaysInTerminal(Number(e.target.value))}
                  className="w-full"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>DAYS OUT-GATED (DETENTION)</span>
                  <strong className="tabular-nums">{daysOutGated}d / 7d free</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={14}
                  step={1}
                  value={daysOutGated}
                  onChange={(e) => setDaysOutGated(Number(e.target.value))}
                  className="w-full"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>CONTRACT FREE DAYS</span>
                  <strong className="tabular-nums">{demFreeDays}d</strong>
                </div>
                <input
                  type="range"
                  min={3}
                  max={10}
                  step={1}
                  value={demFreeDays}
                  onChange={(e) => setDemFreeDays(Number(e.target.value))}
                  className="w-full"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>PORT CONGESTION INDEX</span>
                  <strong className="tabular-nums">{congestionIdx}/100</strong>
                </div>
                <input
                  type="range"
                  min={10}
                  max={95}
                  step={5}
                  value={congestionIdx}
                  onChange={(e) => setCongestionIdx(Number(e.target.value))}
                  className="w-full"
                />
              </label>
            </div>

            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={demurrage.burnSeries} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
                  <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" />
                  <XAxis dataKey="day" tick={AXIS_STYLE} unit="d" />
                  <YAxis tick={AXIS_STYLE} unit="$" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#F1F2EA",
                      borderColor: "rgba(23,35,29,0.25)",
                      fontFamily: "IBM Plex Mono, monospace",
                      fontSize: 11,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 10, fontFamily: "IBM Plex Mono, monospace" }} />
                  <Bar dataKey="demurrageUsd" name="Demurrage (Terminal)" stackId="dd" fill="#8c2f22" />
                  <Bar dataKey="detentionUsd" name="Detention (Equipment)" stackId="dd" fill="#b46927" />
                  <Line type="monotone" dataKey="cumulativeUsd" name="Combined Exposure" stroke="#17231d" strokeWidth={2} dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
              <div className="border border-[var(--hairline)] bg-fabric-deep p-2.5">
                <div className="text-[10px] text-slate">ACCRUED NOW</div>
                <div className="mt-0.5 text-sm font-semibold tabular-nums text-ink">${demurrage.totalAccruedUsd}</div>
              </div>
              <div className="border border-[var(--hairline)] bg-fabric-deep p-2.5">
                <div className="text-[10px] text-slate">7-DAY PROJECTION</div>
                <div className="mt-0.5 text-sm font-semibold tabular-nums text-[var(--status-alert)]">
                  ${demurrage.projected7dUsd}
                </div>
              </div>
              <div className="border border-[var(--hairline)] bg-fabric-deep p-2.5">
                <div className="text-[10px] text-slate">ROLL-OVER RISK</div>
                <div className="mt-0.5 text-sm font-semibold tabular-nums text-ink">{demurrage.rollOverRiskPct}%</div>
              </div>
            </div>

            <div className="border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px] space-y-1">
              <div className="font-semibold text-ink">
                {demurrage.reasonCode}: {demurrage.reason}
              </div>
              <div className="text-slate">
                <strong>Remedy:</strong> {demurrage.remedy}
              </div>
              <div className="pt-1 text-[10px] text-slate">
                <strong>Carrier Waiver Draft:</strong> {demurrage.negotiationBrief}
              </div>
            </div>

            {/* Superset-Style Carrier Scorecard */}
            <div className="auctum-table-wrap border border-[var(--hairline)] bg-fabric-deep">
              <table className="auctum-responsive-table w-full text-left font-mono text-[11px]">
                <thead className="border-b border-[var(--hairline)] text-[10px] uppercase text-slate">
                  <tr>
                    <th className="px-2.5 py-2">Carrier String</th>
                    <th className="px-2.5 py-2">On-Time</th>
                    <th className="px-2.5 py-2">Roll-Over</th>
                    <th className="px-2.5 py-2">Free Time</th>
                    <th className="px-2.5 py-2">Δ $/lb</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hairline)]">
                  {CARRIER_SCORECARD.map((row) => (
                    <tr key={row.carrier}>
                      <td data-label="Carrier" className="px-2.5 py-2 font-semibold text-ink">
                        {row.carrier}
                      </td>
                      <td data-label="On-Time" className="px-2.5 py-2 tabular-nums text-[var(--status-verified)]">
                        {row.reliabilityPct}
                      </td>
                      <td data-label="Roll-Over" className="px-2.5 py-2 tabular-nums text-slate">
                        {row.rollOverPct}
                      </td>
                      <td data-label="Free Time" className="px-2.5 py-2 text-ink">
                        {row.freeDays}
                      </td>
                      <td data-label="Delta" className="px-2.5 py-2 tabular-nums text-[var(--c-steward)]">
                        {row.landedDeltaLb}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* SECTION 2: GLEC Carbon, EU ETS, Disruption Playbook & Customs Readiness */}
      {section === "carbon_customs" && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* GLEC / ISO 14083 Carbon & Disruptions */}
          <section className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                  GLEC V3 / ISO 14083 · EU ETS MARITIME 2026 · ARXIV:2611.22705
                </p>
                <h2 className="mt-1 font-display text-xl text-ink">Scope 3 Maritime Carbon &amp; Disruption Playbook</h2>
              </div>
              <button
                type="button"
                disabled={sealBusy !== null}
                onClick={() => void sealEvaluation("carbon")}
                className="min-h-[36px] border border-[var(--c-steward)] bg-[var(--c-steward)] px-3 py-1 font-mono text-[10px] uppercase text-[var(--parchment)] disabled:opacity-50"
              >
                {sealBusy === "carbon" ? "SEALING…" : "SEAL CARBON AUDIT"}
              </button>
            </div>

            <div className="grid gap-3 border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px] sm:grid-cols-3">
              <label className="space-y-1">
                <span>CORRIDOR</span>
                <select
                  value={corridorId}
                  onChange={(e) => setCorridorId(e.target.value as CorridorId)}
                  className="w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
                >
                  <option value="VNSGN_NLRTM">Cat Lai -&gt; Rotterdam</option>
                  <option value="VNSGN_DEHAM">Cat Lai -&gt; Hamburg</option>
                  <option value="VNSGN_USOAK">Cat Lai -&gt; Oakland</option>
                  <option value="EAMBA_ITTRS">Mombasa -&gt; Trieste</option>
                  <option value="VNSGN_AIR_EU">SGN -&gt; AMS (Air Sample)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span>VESSEL FUEL</span>
                <select
                  value={fuelClass}
                  onChange={(e) => setFuelClass(e.target.value as MarineFuelClass)}
                  className="w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
                >
                  <option value="VLSFO">VLSFO (CII-C)</option>
                  <option value="BIO_METHANOL">Green Bio-Methanol (CII-A)</option>
                  <option value="LNG">LNG Dual-Fuel (CII-B)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span>DISRUPTION SCENARIO</span>
                <select
                  value={disruption}
                  onChange={(e) => setDisruption(e.target.value as DisruptionScenario)}
                  className="w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
                >
                  <option value="BASELINE_SUEZ">Baseline Suez Direct</option>
                  <option value="RED_SEA_CAPE_DIVERSION">Red Sea -&gt; Cape (+13d)</option>
                  <option value="PANAMA_DRAFT_CAP">Panama Draft Restriction (+7d)</option>
                  <option value="PORT_STRIKE_REROUTE">Port Strike Diversion (+9d)</option>
                </select>
              </label>
            </div>

            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={carbon.paretoFrontier} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
                  <CartesianGrid stroke={GRID_COLOR} strokeDasharray="3 3" />
                  <XAxis dataKey="option" tick={AXIS_STYLE} interval={0} angle={-10} textAnchor="end" height={42} />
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
                  <Bar dataKey="wtwKgCo2e" name="Scope 3 WTW kg CO2e" fill="#27693b" />
                  <Bar dataKey="transitDaysP90" name="P90 Transit Days" fill="#b46927" />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="grid grid-cols-4 gap-2 font-mono text-[11px]">
              <div className="border border-[var(--hairline)] bg-fabric-deep p-2">
                <div className="text-[10px] text-slate">WTW CO2E</div>
                <div className="mt-0.5 text-xs font-semibold tabular-nums text-ink">{Number(carbon.wtwKgCo2e).toFixed(0)} kg</div>
              </div>
              <div className="border border-[var(--hairline)] bg-fabric-deep p-2">
                <div className="text-[10px] text-slate">EU ETS 2026</div>
                <div className="mt-0.5 text-xs font-semibold tabular-nums text-ink">${carbon.euEtsSurchargeUsd}</div>
              </div>
              <div className="border border-[var(--hairline)] bg-fabric-deep p-2">
                <div className="text-[10px] text-slate">P50 / P90 ETA</div>
                <div className="mt-0.5 text-xs font-semibold tabular-nums text-ink">
                  {carbon.transitDaysP50}d / {carbon.transitDaysP90}d
                </div>
              </div>
              <div className="border border-[var(--hairline)] bg-fabric-deep p-2">
                <div className="text-[10px] text-slate">IMO CII</div>
                <div className="mt-0.5 text-xs font-semibold text-[var(--c-steward)]">GRADE {carbon.imoCiiGrade}</div>
              </div>
            </div>

            <div className="border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px] space-y-2">
              <div className="font-semibold text-ink">
                {carbon.reasonCode}: {carbon.reason}
              </div>
              <ol className="list-decimal space-y-1 pl-4 text-slate">
                {carbon.crisisPlaybookSteps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </div>
          </section>

          {/* Customs, Advance Manifest & UCP 600 Readiness Gate */}
          <section className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                  CUSTOMS, ADVANCE MANIFEST &amp; UCP 600 · ADVISORY ONLY
                </p>
                <h2 className="mt-1 font-display text-xl text-ink">Pre-Lading Trade Compliance Gate</h2>
              </div>
              <button
                type="button"
                disabled={sealBusy !== null}
                onClick={() => void sealEvaluation("customs")}
                className="min-h-[36px] border border-[var(--hairline)] bg-fabric-deep px-3 py-1 font-mono text-[10px] uppercase text-ink hover:border-[var(--c-steward)] disabled:opacity-50"
              >
                {sealBusy === "customs" ? "SEALING…" : "SEAL CUSTOMS GATE"}
              </button>
            </div>

            <div className="grid gap-3 border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px] sm:grid-cols-2">
              <label className="space-y-1">
                <span>IMPORT JURISDICTION</span>
                <select
                  value={jurisdiction}
                  onChange={(e) => setJurisdiction(e.target.value as CustomsJurisdiction)}
                  className="w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
                >
                  <option value="EU">EU (ICS2 ENS + EUDR TRACES-NT)</option>
                  <option value="US">US (CBP ISF 10+2 + FDA + UFLPA)</option>
                  <option value="UK">UK (IPAFFS CHED-PP + ENS)</option>
                  <option value="JP">Japan (AFR 24h Advance Filing)</option>
                  <option value="CH">Switzerland (EUDR-Aligned)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span>B/L &amp; PAYMENT INSTRUMENT</span>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={blType}
                    onChange={(e) => setBlType(e.target.value as BillOfLadingType)}
                    aria-label="Bill of Lading Type"
                    className="w-full border border-[var(--hairline)] bg-burlap-input px-1.5 py-1 text-ink"
                  >
                    <option value="ORIGINAL_3_3">Orig 3/3 B/L</option>
                    <option value="SEAWAY_BILL">Sea Waybill</option>
                    <option value="TELEX_RELEASE">Telex Release</option>
                  </select>
                  <select
                    value={paymentTerm}
                    onChange={(e) =>
                      setPaymentTerm(
                        e.target.value as "LETTER_OF_CREDIT_UCP600" | "CAD_DOC_COLLECTION" | "OPEN_ACCOUNT"
                      )
                    }
                    aria-label="Payment Instrument"
                    className="w-full border border-[var(--hairline)] bg-burlap-input px-1.5 py-1 text-ink"
                  >
                    <option value="LETTER_OF_CREDIT_UCP600">L/C UCP 600</option>
                    <option value="CAD_DOC_COLLECTION">CAD / D/P</option>
                    <option value="OPEN_ACCOUNT">Open Account</option>
                  </select>
                </div>
              </label>
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>HOURS TO LADING</span>
                  <strong className="tabular-nums">{hoursToLading}h</strong>
                </div>
                <input
                  type="range"
                  min={4}
                  max={72}
                  step={2}
                  value={hoursToLading}
                  onChange={(e) => setHoursToLading(Number(e.target.value))}
                  className="w-full"
                />
              </label>
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>COA OCHRATOXIN A (UG/KG)</span>
                  <strong className="tabular-nums">{otaUgKg.toFixed(1)}</strong>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={3.4}
                  step={0.1}
                  value={otaUgKg}
                  onChange={(e) => setOtaUgKg(Number(e.target.value))}
                  className="w-full"
                />
              </label>
              <label className="flex items-center justify-between border border-[var(--hairline)] px-2.5 py-1.5">
                <span>ADVANCE MANIFEST FILED</span>
                <input
                  type="checkbox"
                  checked={advanceManifestFiled}
                  onChange={(e) => setAdvanceManifestFiled(e.target.checked)}
                />
              </label>
              <label className="flex items-center justify-between border border-[var(--hairline)] px-2.5 py-1.5">
                <span>EUDR TRACES-NT DDS LINKED</span>
                <input
                  type="checkbox"
                  checked={eudrDdsPresent}
                  onChange={(e) => setEudrDdsPresent(e.target.checked)}
                />
              </label>
            </div>

            <ul className="divide-y divide-[var(--hairline)] border border-[var(--hairline)] bg-fabric-deep font-mono text-[11px]">
              {customs.checklist.map((item) => (
                <li key={item.regimeCode} className="p-2.5 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-ink">{item.label}</strong>
                    <span
                      className={`border px-2 py-0.5 text-[10px] font-semibold ${
                        item.status === "HOLD"
                          ? "border-[var(--status-alert)] text-[var(--status-alert)]"
                          : item.status === "WARN"
                          ? "border-[var(--status-review)] text-[var(--status-review)]"
                          : "border-[var(--status-verified)] text-[var(--status-verified)]"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <p className="text-slate">{item.detail}</p>
                  {item.status !== "PASS" && (
                    <p className="text-ink">
                      <strong>Remedy:</strong> {item.remedy}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {/* SECTION 3: Geo-Compliant Corridor Drayage, Literacy Drills & Sealed Ledger */}
      {section === "corridor_literacy" && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Geo-Compliant Corridor Map & Google Maps Routes Proxy */}
          <section className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4 lg:col-span-6">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                GEO-COMPLIANT CORRIDOR ROUTER · GMP PROHIBITED TERRITORIES GUARD
              </p>
              <h2 className="mt-1 font-display text-xl text-ink">Destination Port-to-Roastery Drayage Proxy</h2>
              <p className="mt-1 text-xs text-slate">
                Origin-side Vietnam parcels and ocean AIS legs route strictly via{" "}
                <strong className="text-ink">OSM / MapLibre</strong>. Permitted destination corridors (EEA/US/UK/JP)
                use server-proxied <strong className="text-ink">Google Maps Platform Routes API</strong> with{" "}
                <code className="font-mono text-[11px]">gmp_git_agentskills_v1</code> attribution and deterministic
                offline fallback.
              </p>
            </div>

            <div className="space-y-3 border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px]">
              <label className="block space-y-1">
                <span>PERMITTED DESTINATION DRAYAGE CORRIDOR</span>
                <select
                  value={selectedDrayId}
                  onChange={(e) => setSelectedDrayId(e.target.value)}
                  className="w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1.5 text-ink"
                >
                  {DRAYAGE_CORRIDORS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={drayBusy}
                  onClick={() => void runDrayageRoute(false)}
                  className="min-h-[38px] border border-[var(--c-steward)] bg-[var(--c-steward)] px-3 py-1.5 text-[10px] uppercase text-[var(--parchment)] disabled:opacity-50"
                >
                  {drayBusy ? "COMPUTING…" : "COMPUTE DESTINATION DRAYAGE"}
                </button>
                <button
                  type="button"
                  disabled={drayBusy}
                  onClick={() => void runDrayageRoute(true)}
                  className="min-h-[38px] border border-[var(--status-review)] bg-burlap-card px-3 py-1.5 text-[10px] uppercase text-[var(--status-review)] disabled:opacity-50"
                >
                  VERIFY VN TOS GATE (MUST ROUTE TO MAPLIBRE)
                </button>
                <Link
                  to="/app/map"
                  className="inline-flex min-h-[38px] items-center border border-[var(--hairline)] px-3 py-1.5 text-[10px] uppercase text-ink hover:border-[var(--ink)]"
                >
                  OPEN FULL CORRIDOR MAP -&gt;
                </Link>
              </div>
            </div>

            {drayGateMsg && (
              <p className="border border-[var(--status-review)] bg-fabric-deep p-3 font-mono text-[11px] text-ink">
                {drayGateMsg}
              </p>
            )}

            {drayResult && (
              <div className="border border-[var(--status-verified)] bg-fabric-deep p-3 font-mono text-[11px] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-ink">
                    {drayResult.portUnlocode} -&gt; {drayResult.destinationLabel}
                  </strong>
                  <span className="border border-[var(--status-verified)] px-2 py-0.5 text-[10px] text-[var(--status-verified)]">
                    {drayResult.mode}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <div className="text-[10px] text-slate">ROAD DISTANCE</div>
                    <div className="text-sm font-semibold tabular-nums text-ink">{drayResult.distanceKm} km</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate">ETA + GATE DWELL</div>
                    <div className="text-sm font-semibold tabular-nums text-ink">{drayResult.durationMinutes} min</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate">ATTRIBUTION</div>
                    <div className="text-[11px] text-[var(--c-steward)]">{drayResult.attributionId}</div>
                  </div>
                </div>
                <p className="text-[10px] text-slate">
                  30-day max coordinate cache enforced · Zero ML/AI training on Google Maps Content.
                </p>
              </div>
            )}

            {/* Sealed Logistics Evaluation Receipts */}
            <div className="space-y-2 pt-2">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-slate">
                SEALED LOGISTICS EVALUATION LEDGER ({receipts.length})
              </h3>
              <div className="auctum-table-wrap border border-[var(--hairline)] bg-fabric-deep">
                <table className="auctum-responsive-table w-full text-left font-mono text-[11px]">
                  <thead className="border-b border-[var(--hairline)] text-[10px] uppercase text-slate">
                    <tr>
                      <th className="px-2.5 py-2">Kind</th>
                      <th className="px-2.5 py-2">Subject</th>
                      <th className="px-2.5 py-2">Verdict</th>
                      <th className="px-2.5 py-2">SHA-256</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--hairline)]">
                    {receipts.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-2.5 py-4 text-center text-slate">
                          Click any Seal or Compute Drayage action to write a tamper-evident row.
                        </td>
                      </tr>
                    ) : (
                      receipts.map((r) => (
                        <tr key={r.id}>
                          <td data-label="Kind" className="px-2.5 py-2 font-semibold text-ink">
                            {r.kind}
                          </td>
                          <td data-label="Subject" className="px-2.5 py-2 text-slate">
                            {r.subjectCode}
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
            </div>
          </section>

          {/* Logistics Literacy Micro-Curriculum Drills */}
          <section className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-4 lg:col-span-6">
            <div>
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--c-steward)]">
                LOGISTICS LITERACY MICRO-CURRICULUM · STEWARD DESK TRAINING
              </p>
              <h2 className="mt-1 font-display text-xl text-ink">Importer Operations Scenario Drills</h2>
              <p className="mt-1 text-xs text-slate">
                Practical scenario checks for trade coordinators covering Incoterms 2020 container risk, Demurrage vs.
                Detention clocks, and UCP 600 Letter of Credit document discipline.
              </p>
            </div>

            <div className="space-y-3">
              {LITERACY_DRILLS.map((drill) => {
                const chosen = drillAnswers[drill.id];
                const isCorrect = chosen === drill.correctId;
                return (
                  <details
                    key={drill.id}
                    open={drill.id === "incoterms"}
                    className="border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px]"
                  >
                    <summary className="cursor-pointer font-semibold text-ink">{drill.title}</summary>
                    <p className="mt-2 text-slate">{drill.prompt}</p>
                    <div className="mt-2.5 space-y-1.5">
                      {drill.options.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setDrillAnswers((prev) => ({ ...prev, [drill.id]: opt.id }))}
                          className={`block w-full border px-2.5 py-2 text-left ${
                            chosen === opt.id
                              ? opt.id === drill.correctId
                                ? "border-[var(--status-verified)] bg-burlap-card text-[var(--status-verified)]"
                                : "border-[var(--status-alert)] bg-burlap-card text-[var(--status-alert)]"
                              : "border-[var(--hairline)] bg-burlap-input text-ink hover:border-[var(--ink)]"
                          }`}
                        >
                          <strong className="uppercase">{opt.id}.</strong> {opt.label}
                        </button>
                      ))}
                    </div>
                    {chosen && (
                      <p
                        className={`mt-2.5 border p-2 ${
                          isCorrect
                            ? "border-[var(--status-verified)] text-ink"
                            : "border-[var(--status-alert)] text-ink"
                        }`}
                      >
                        <strong>{isCorrect ? "Verified:" : "Review:"}</strong> {drill.explanation}
                      </p>
                    )}
                  </details>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* SECTION 4: Live Vessel AIS, Multi-Map Tracker & Port Arrival Sync */}
      {section === "vessel_tracking" && (
        <VesselContainerTracker
          accent="var(--c-steward)"
          initialContainerId="CNT-VN-2026-001"
          initialIso="MAEU8841209"
          initialVesselName="MAERSK MC-KINNEY MOLLER"
          initialMmsi="219023845"
          initialImo="9632064"
          initialMasterBl="HLCUSGN26019481"
          initialLotCode="24-017"
          alertsFeed={demurrageAlerts}
          onSyncDemurrage={(payload) => {
            setPortCode(payload.portUnlocode);
            setDaysInTerminal(Math.min(14, Math.max(1, payload.projectedDaysInsideTerminal)));
            setCongestionIdx(Math.min(95, Math.max(10, payload.congestionIndex)));
            if (payload.alert) {
              setDemurrageAlerts((prev) => [payload.alert!, ...prev.filter((x) => x.id !== payload.alert!.id)]);
            }
          }}
        />
      )}

      {sealMsg && (
        <p className="border border-[var(--status-verified)] bg-fabric-deep px-3 py-2 font-mono text-xs text-ink">
          {sealMsg}
        </p>
      )}
    </div>
  );
}
