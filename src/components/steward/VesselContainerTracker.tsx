import { deskFetch } from "@/lib/deskServer";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Anchor, ExternalLink, Map as MapIcon, RefreshCw, ShieldCheck, Ship } from "lucide-react";
import LotJourneyPathMap from "@/components/map/LotJourneyPathMap";
import {
  buildMaritimeProviderLinks,
  buildPortArrivalAndDemurrageAssessment,
  DEMO_VESSEL_TARGETS,
  evaluateMaritimeSighting,
  validateIso6346,
  type DemurrageGuardAlert,
  type MaritimeProviderLink,
  type PortArrivalLogEntry,
  type VesselMilestoneStatus,
  type VesselTrackingTarget,
} from "../../../packages/domain/src/index.ts";

interface VesselContainerTrackerProps {
  accent: string;
  initialContainerId?: string;
  initialIso?: string;
  initialVesselName?: string;
  initialMmsi?: string;
  initialImo?: string;
  initialMasterBl?: string;
  initialLotCode?: string;
  onSyncDemurrage?: (payload: {
    delayHours: number;
    congestionIndex: number;
    portUnlocode: string;
    riskTier: "ON_TRACK" | "WARNING_48H" | "BREACHED_ESCALATE";
    projectedDaysInsideTerminal: number;
    alert?: DemurrageGuardAlert;
    arrivalLog?: PortArrivalLogEntry;
  }) => void;
  /**
   * Live demurrage-guard alerts from the Steward Logistics Control Tower. The
   * tracker forwards these to LotJourneyPathMap, which projects each alert's
   * portUnlocode onto this lot's own waypoints (zero-PII mapping).
   */
  alertsFeed?: ReadonlyArray<DemurrageGuardAlert>;
}

interface TelemetrySummary {
  adapterMode: "MARINETRAFFIC_LIVE_API" | "HYBRID_AIS_SIMULATED";
  keyConfigured: boolean;
  lat: number;
  lng: number;
  speedKnots: number;
  courseDeg: number;
  navStatus: string;
  observedEtaIso: string;
  delayHours: number;
  portCongestionIndex: number;
  observedAt: string;
  note: string;
}

export default function VesselContainerTracker({
  accent,
  initialContainerId = "CNT-VN-2026-001",
  initialIso = "MAEU8841209",
  initialVesselName = "MAERSK MC-KINNEY MOLLER",
  initialMmsi = "219023845",
  initialImo = "9632064",
  initialMasterBl = "HLCUSGN26019481",
  initialLotCode = "24-017",
  onSyncDemurrage,
  alertsFeed,
}: VesselContainerTrackerProps) {
  const [containerId, setContainerId] = useState(initialContainerId);
  const [isoInput, setIsoInput] = useState(initialIso);
  const [vesselInput, setVesselInput] = useState(initialVesselName);
  const [mmsiInput, setMmsiInput] = useState(initialMmsi);
  const [imoInput, setImoInput] = useState(initialImo);
  const [blInput, setBlInput] = useState(initialMasterBl);
  const [destPort, setDestPort] = useState("NLRTM");
  const [lotCode, setLotCode] = useState(initialLotCode);
  const [milestone, setMilestone] = useState<VesselMilestoneStatus>("IN_TRANSIT");
  const [etaDeltaHours, setEtaDeltaHours] = useState(52);
  const [congestionInput, setCongestionInput] = useState(62);

  const [activeTab, setActiveTab] = useState<"map" | "platforms">("map");
  const [filterLane, setFilterLane] = useState("ALL");
  const [filterStatus, setFilterStatus] = useState("ALL");
  const [selectedProviderKey, setSelectedProviderKey] = useState<string>("auctum_route");
  const [telemetry, setTelemetry] = useState<TelemetrySummary | null>(null);
  const [arrivalLogs, setArrivalLogs] = useState<PortArrivalLogEntry[]>([]);
  const [latestAlert, setLatestAlert] = useState<DemurrageGuardAlert | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [sealBusy, setSealBusy] = useState(false);
  const [sealedReceipt, setSealedReceipt] = useState<{
    id: string;
    sha256: string;
    riskTier: string;
    reason: string;
  } | null>(null);

  const [plannedEtaIso] = useState(() => "2026-12-18T14:00:00Z");

  const isoCheck = useMemo(() => validateIso6346(isoInput), [isoInput]);

  const currentTarget: VesselTrackingTarget = useMemo(() => {
    const matched = DEMO_VESSEL_TARGETS.find((d) => d.iso6346 === isoInput.trim().toUpperCase());
    return {
      containerId,
      iso6346: isoInput.trim().toUpperCase(),
      masterBl: blInput.trim(),
      carrierName: matched?.carrierName ?? "Maersk AE7 String",
      vesselName: vesselInput.trim().toUpperCase(),
      imoNumber: imoInput.trim(),
      mmsiNumber: mmsiInput.trim(),
      originUnlocode: "VNSGN",
      destinationUnlocode: destPort,
      plannedEtaIso,
      observedEtaIso: telemetry?.observedEtaIso ?? plannedEtaIso,
      milestoneStatus: milestone,
      linkedLotCodes: [lotCode],
      currentLat: telemetry?.lat ?? matched?.currentLat ?? 29.9668,
      currentLng: telemetry?.lng ?? matched?.currentLng ?? 32.5498,
      speedKnots: telemetry?.speedKnots ?? matched?.speedKnots ?? 18.4,
      courseDeg: telemetry?.courseDeg ?? matched?.courseDeg ?? 326,
      voyageProgressPct: milestone === "BERTHED" || milestone === "DISCHARGED" ? 98 : 68,
      portCongestionIndex: congestionInput,
    };
  }, [
    containerId,
    isoInput,
    blInput,
    vesselInput,
    imoInput,
    mmsiInput,
    destPort,
    plannedEtaIso,
    telemetry,
    milestone,
    lotCode,
    congestionInput,
  ]);

  const providerLinks = useMemo(() => buildMaritimeProviderLinks(currentTarget), [currentTarget]);

  // Zero-PII control-tower feed for the journey map: merge any cached
  // latestAlert with the parent's live alertsFeed, deduped by alert id.
  const combinedAlertsForMap = useMemo<ReadonlyArray<DemurrageGuardAlert>>(() => {
    const seen = new Set<string>();
    const merged: DemurrageGuardAlert[] = [];
    const push = (a: DemurrageGuardAlert | null | undefined) => {
      if (!a || seen.has(a.id)) return;
      seen.add(a.id);
      merged.push(a);
    };
    if (alertsFeed) for (const a of alertsFeed) push(a);
    push(latestAlert);
    return merged;
  }, [alertsFeed, latestAlert]);

  const activeProvider: MaritimeProviderLink | null = useMemo(() => {
    if (selectedProviderKey === "auctum_route") return null;
    return providerLinks.find((p) => p.providerKey === selectedProviderKey) ?? providerLinks[0];
  }, [providerLinks, selectedProviderKey]);

  const resolveTrackingFromServer = useCallback(async (targetIso: string) => {
    try {
      const res = await deskFetch(
        `/v1/logistics/tracking/resolve?iso6346=${encodeURIComponent(targetIso)}`
      );
      if (!res.ok) return;
      const json = (await res.json()) as {
        telemetry?: TelemetrySummary;
        arrivalLogs?: PortArrivalLogEntry[];
        demurrageAlerts?: DemurrageGuardAlert[];
      };
      if (json.telemetry) setTelemetry(json.telemetry);
      if (Array.isArray(json.arrivalLogs)) setArrivalLogs(json.arrivalLogs);
      if (Array.isArray(json.demurrageAlerts) && json.demurrageAlerts.length > 0) {
        setLatestAlert(json.demurrageAlerts[0]);
      }
    } catch {
      /* fallback cleanly to local domain calculations */
    }
  }, []);

  useEffect(() => {
    void resolveTrackingFromServer(initialIso);
  }, [initialIso, resolveTrackingFromServer]);

  const handlePollMarineTrafficArrival = async (overrideDelayHours?: number, overrideCongestion?: number) => {
    setSyncBusy(true);
    const useDelay = overrideDelayHours ?? etaDeltaHours;
    const useCongestion = overrideCongestion ?? congestionInput;
    try {
      const res = await deskFetch("/v1/logistics/tracking/arrivals/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-actor-uid": "steward-logistics-desk" },
        body: JSON.stringify({
          containerId,
          iso6346: currentTarget.iso6346,
          vesselName: currentTarget.vesselName,
          imoNumber: currentTarget.imoNumber,
          mmsiNumber: currentTarget.mmsiNumber,
          portUnlocode: destPort,
          eventType:
            milestone === "BERTHED"
              ? "BERTHED"
              : milestone === "AT_ANCHOR"
              ? "PILOT_BOARDED"
              : milestone === "DISCHARGED"
              ? "DISCHARGED"
              : "EXPECTED_ARRIVAL",
          injectDelayHours: useDelay,
          injectCongestionIndex: useCongestion,
          freeDaysAllocated: destPort === "USOAK" ? 4 : 5,
          customsCleared: useDelay < 96,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          telemetry: TelemetrySummary;
          arrivalLog: PortArrivalLogEntry;
          demurrageAlert: DemurrageGuardAlert;
        };
        setTelemetry(json.telemetry);
        setArrivalLogs((prev) => [json.arrivalLog, ...prev].slice(0, 6));
        setLatestAlert(json.demurrageAlert);
        onSyncDemurrage?.({
          delayHours: json.telemetry.delayHours,
          congestionIndex: json.telemetry.portCongestionIndex,
          portUnlocode: json.arrivalLog.portUnlocode,
          riskTier: json.demurrageAlert.riskTier,
          projectedDaysInsideTerminal: json.arrivalLog.projectedDaysInsideTerminal,
          alert: json.demurrageAlert,
          arrivalLog: json.arrivalLog,
        });
        setSyncBusy(false);
        return;
      }
    } catch {
      /* deterministic local engine fallback below */
    }

    const local = buildPortArrivalAndDemurrageAssessment({
      tenantId: "11111111-1111-4111-8111-111111111111",
      voyageId: `voy-${containerId.toLowerCase()}`,
      containerId,
      iso6346: currentTarget.iso6346 || "MAEU8841209",
      vesselName: currentTarget.vesselName,
      imoNumber: currentTarget.imoNumber || "9632064",
      mmsiNumber: currentTarget.mmsiNumber || "219023845",
      carrierName: currentTarget.carrierName || "Maersk AE7 String",
      portUnlocode: destPort,
      eventType: milestone === "BERTHED" ? "BERTHED" : "EXPECTED_ARRIVAL",
      plannedEtaIso,
      observedEtaOrAtaIso: new Date(Date.parse(plannedEtaIso) + useDelay * 3600000).toISOString(),
      delayHours: useDelay,
      portCongestionIndex: useCongestion,
      freeDaysAllocated: destPort === "USOAK" ? 4 : 5,
      baseDaysInsideTerminal: 2,
      customsCleared: useDelay < 96,
      adapterMode: "HYBRID_AIS_SIMULATED",
    });
    setArrivalLogs((prev) => [local.arrivalLog, ...prev].slice(0, 6));
    setLatestAlert(local.alert);
    onSyncDemurrage?.({
      delayHours: useDelay,
      congestionIndex: useCongestion,
      portUnlocode: destPort,
      riskTier: local.alert.riskTier,
      projectedDaysInsideTerminal: local.arrivalLog.projectedDaysInsideTerminal,
      alert: local.alert,
      arrivalLog: local.arrivalLog,
    });
    setSyncBusy(false);
  };

  const handleSealSighting = async () => {
    setSealBusy(true);
    setSealedReceipt(null);
    try {
      const res = await deskFetch("/v1/logistics/tracking/sightings", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-actor-uid": "steward-logistics-desk" },
        body: JSON.stringify({
          containerId,
          iso6346: currentTarget.iso6346,
          imoNumber: currentTarget.imoNumber,
          mmsiNumber: currentTarget.mmsiNumber,
          providerSource: selectedProviderKey.toUpperCase(),
          milestoneStatus: milestone,
          etaDeltaHours,
          observedAt: new Date().toISOString(),
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          sighting: { id: string; payloadSha256: string; computedDemurrageRiskTier: "ON_TRACK" | "WARNING_48H" | "BREACHED_ESCALATE"; reason: string };
        };
        setSealedReceipt({
          id: json.sighting.id,
          sha256: json.sighting.payloadSha256,
          riskTier: json.sighting.computedDemurrageRiskTier,
          reason: json.sighting.reason,
        });
        setSealBusy(false);
        void handlePollMarineTrafficArrival(etaDeltaHours, congestionInput);
        return;
      }
    } catch {
      /* deterministic fallback below */
    }

    const result = evaluateMaritimeSighting(
      {
        tenantId: "11111111-1111-4111-8111-111111111111",
        containerId,
        iso6346: currentTarget.iso6346,
        imoNumber: currentTarget.imoNumber,
        mmsiNumber: currentTarget.mmsiNumber,
        providerSource: selectedProviderKey.toUpperCase(),
        milestoneStatus: milestone,
        etaDeltaHours,
        observedAt: new Date().toISOString(),
        actorId: "steward-logistics-desk",
      },
      JSON.stringify(currentTarget) + etaDeltaHours
    );
    setSealedReceipt({
      id: result.id,
      sha256: result.payloadSha256,
      riskTier: result.computedDemurrageRiskTier,
      reason: result.reason,
    });
    setSealBusy(false);
    void handlePollMarineTrafficArrival(etaDeltaHours, congestionInput);
  };

  const applyDemoPreset = (presetIndex: number, forceStormDelay = false) => {
    const target = DEMO_VESSEL_TARGETS[presetIndex] ?? DEMO_VESSEL_TARGETS[0];
    setContainerId(target.containerId ?? "CNT-VN-2026-001");
    setIsoInput(target.iso6346 ?? "MAEU8841209");
    setVesselInput(target.vesselName);
    setMmsiInput(target.mmsiNumber ?? "");
    setImoInput(target.imoNumber ?? "");
    setBlInput(target.masterBl ?? "");
    setDestPort(target.destinationUnlocode);
    setLotCode(target.linkedLotCodes[0] ?? "24-017");

    if (forceStormDelay) {
      setMilestone("AT_ANCHOR");
      setEtaDeltaHours(96);
      setCongestionInput(85);
      void handlePollMarineTrafficArrival(96, 85);
    } else {
      const nextDelay = presetIndex === 0 ? 52 : presetIndex === 1 ? 4 : 132;
      const nextCong = target.portCongestionIndex ?? 62;
      setMilestone(target.milestoneStatus);
      setEtaDeltaHours(nextDelay);
      setCongestionInput(nextCong);
      void handlePollMarineTrafficArrival(nextDelay, nextCong);
    }
  };

  return (
    <div className="border border-[var(--hairline)] bg-burlap-card p-5 space-y-5" data-testid="vessel-container-tracker">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--hairline)] pb-3">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: accent }}>
            SAMPLE SHIPS · DELAY AND PORT-FEE CALCULATOR
          </p>
          <h2 className="mt-1 font-display text-xl text-ink">
            Vessel, Container &amp; Port Arrival Planner
          </h2>
        </div>
        <div className="flex items-center gap-1.5 font-mono text-[10px]">
          <button
            type="button"
            onClick={() => setActiveTab("map")}
            className={`min-h-[36px] border px-3 py-1.5 uppercase transition-colors ${
              activeTab === "map"
                ? "bg-fabric-ink border-ink text-[var(--parchment)]"
                : "border-[var(--hairline)] bg-fabric-deep text-slate"
            }`}
          >
            Shipping Maps ({providerLinks.filter((p) => p.category === "ais_map").length + 1})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("platforms")}
            className={`min-h-[36px] border px-3 py-1.5 uppercase transition-colors ${
              activeTab === "platforms"
                ? "bg-fabric-ink border-ink text-[var(--parchment)]"
                : "border-[var(--hairline)] bg-fabric-deep text-slate"
            }`}
          >
            Shipment Platforms ({providerLinks.filter((p) => p.category === "shipment_platform").length})
          </button>
        </div>
      </div>

      {/* Curated Demo Scenario Bar & Real-Time Maritime Vessel Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[10px]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold uppercase tracking-wider text-ink">DEMO SCENARIOS:</span>
          <button
            type="button"
            onClick={() => applyDemoPreset(0, false)}
            className="min-h-[30px] border border-[var(--c-steward)] bg-burlap-card px-2 py-0.5 text-ink hover:border-[var(--ink)]"
          >
            Lot 24-017 · {DEMO_VESSEL_TARGETS[0].iso6346} (NLRTM)
          </button>
          <button
            type="button"
            onClick={() => applyDemoPreset(0, true)}
            className="min-h-[30px] border border-[var(--status-alert)] bg-burlap-card px-2 py-0.5 text-[var(--status-alert)] hover:border-[var(--ink)]"
          >
            Trigger +96h Congestion Alert
          </button>
          <button
            type="button"
            onClick={() => applyDemoPreset(1, false)}
            className="min-h-[30px] border border-[var(--hairline)] bg-burlap-card px-2 py-0.5 text-ink hover:border-[var(--ink)]"
          >
            Lot 25-096B · HLXU7749102 (DEHAM)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5">
            <span className="text-slate">LANE FILTER:</span>
            <select
              aria-label="Filter vessels by shipping lane"
              value={filterLane}
              onChange={(e) => setFilterLane(e.target.value)}
              className="border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
            >
              <option value="ALL">All Shipping Lanes</option>
              <option value="NLRTM">Asia → Rotterdam (NLRTM)</option>
              <option value="DEHAM">Asia → Hamburg (DEHAM)</option>
              <option value="USOAK">Asia → Oakland (USOAK)</option>
            </select>
          </label>
          <label className="flex items-center gap-1.5">
            <span className="text-slate">ETA STATUS:</span>
            <select
              aria-label="Filter vessels by ETA status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
            >
              <option value="ALL">All Statuses</option>
              <option value="ON_TRACK">On Schedule / Transit</option>
              <option value="WARNING">Warning / Berth Delay</option>
              <option value="ANCHOR">At Anchor / Congested</option>
            </select>
          </label>
        </div>
      </div>

      {/* Identifier Inputs + ISO 6346 Validation */}
      <div className="space-y-2">
        <div className="grid gap-3 border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px] sm:grid-cols-2 lg:grid-cols-5">
          <label className="space-y-1">
            <span className="text-slate">CONTAINER (ISO 6346)</span>
            <input
              type="text"
              maxLength={11}
              value={isoInput}
              onChange={(e) => setIsoInput(e.target.value.toUpperCase())}
              className="w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 uppercase text-ink"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate">VESSEL NAME</span>
            <input
              type="text"
              value={vesselInput}
              onChange={(e) => setVesselInput(e.target.value.toUpperCase())}
              className="w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 uppercase text-ink"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate">AIS MMSI (9 DIGITS)</span>
            <input
              type="text"
              maxLength={9}
              value={mmsiInput}
              onChange={(e) => setMmsiInput(e.target.value)}
              className="w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate">IMO NUMBER (7 DIGITS)</span>
            <input
              type="text"
              maxLength={7}
              value={imoInput}
              onChange={(e) => setImoInput(e.target.value)}
              className="w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate">MASTER B/L · DEST PORT</span>
            <div className="grid grid-cols-[1fr_74px] gap-1">
              <input
                type="text"
                value={blInput}
                onChange={(e) => setBlInput(e.target.value)}
                className="w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
              />
              <select
                aria-label="Destination UN/LOCODE"
                value={destPort}
                onChange={(e) => setDestPort(e.target.value)}
                className="border border-[var(--hairline)] bg-burlap-input px-1 py-1 text-ink"
              >
                <option value="NLRTM">NLRTM</option>
                <option value="DEHAM">DEHAM</option>
                <option value="USOAK">USOAK</option>
                <option value="ITTRS">ITTRS</option>
              </select>
            </div>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
          <span className={isoCheck.validFormat ? "text-[var(--status-verified)]" : "text-[var(--status-alert)]"}>
            {isoCheck.validFormat
              ? `✓ ISO 6346 Syntax Valid (${isoCheck.normalized} · Demo Check Digit ${isoCheck.expectedCheckDigit})`
              : `✖ ${isoCheck.code}: ${isoCheck.reason} ${isoCheck.remedy ?? ""}`}
          </span>
          {telemetry && (
            <span className="text-slate">
              Adapter: <strong className="text-ink">{telemetry.adapterMode}</strong> · Pos{" "}
              <strong className="tabular-nums text-ink">
                {telemetry.lat.toFixed(2)}°, {telemetry.lng.toFixed(2)}°
              </strong>{" "}
              · SOG {telemetry.speedKnots} kn
            </span>
          )}
        </div>
      </div>

      {/* Multiple Shipping Maps & Platforms Selector Bar */}
      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]" role="group" aria-label="Maritime maps and providers">
        {activeTab === "map" && (
          <button
            type="button"
            onClick={() => setSelectedProviderKey("auctum_route")}
            className={`inline-flex min-h-[34px] items-center gap-1.5 border px-3 py-1 uppercase transition-colors ${
              selectedProviderKey === "auctum_route"
                ? "border-ink bg-burlap-card font-semibold text-ink"
                : "border-[var(--hairline)] bg-fabric-deep text-slate hover:text-ink"
            }`}
          >
            <MapIcon size={12} />
            AUCTUM Corridor Map (sample route)
          </button>
        )}
        {providerLinks
          .filter((p) => (activeTab === "map" ? p.category === "ais_map" : p.category === "shipment_platform"))
          .map((p) => (
            <button
              key={p.providerKey}
              type="button"
              onClick={() => setSelectedProviderKey(p.providerKey)}
              className={`min-h-[34px] border px-3 py-1 uppercase transition-colors ${
                selectedProviderKey === p.providerKey
                  ? "border-ink text-ink bg-burlap-card font-semibold"
                  : "border-[var(--hairline)] bg-fabric-deep text-slate hover:text-ink"
              }`}
            >
              {p.providerName}
              {p.supportsFreeEmbed && activeTab === "map" ? " · Embed" : " · Link"}
            </button>
          ))}
      </div>

      {/* Map / Provider View */}
      {activeTab === "map" && (
        <div className="space-y-3">
          {selectedProviderKey === "auctum_route" || !activeProvider ? (
            <LotJourneyPathMap
              lotCode={lotCode}
              targets={[currentTarget]}
              accent={accent}
              controlTowerAlerts={combinedAlertsForMap}
              controlTowerMapOptions={{ onlyContainerId: currentTarget.containerId ?? undefined }}
            />
          ) : (
            <div className="relative h-[360px] w-full border border-[var(--hairline)] bg-fabric-deep overflow-hidden">
              {activeProvider.supportsFreeEmbed && activeProvider.embedUrl ? (
                <div className="relative h-full w-full">
                  <iframe
                    title={activeProvider.providerName}
                    src={activeProvider.embedUrl}
                    className="h-full w-full border-0"
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute bottom-2 right-2 flex items-center gap-2 border border-[var(--hairline)] bg-burlap-card/95 px-2.5 py-1.5 font-mono text-[10px]">
                    <span className="text-slate">Iframe blocked by browser/network?</span>
                    <a
                      href={activeProvider.externalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-oxblood underline"
                    >
                      Open {activeProvider.providerName} <ExternalLink size={10} />
                    </a>
                  </div>
                </div>
              ) : (
                <div className="flex h-full flex-col items-center justify-center p-6 text-center">
                  <Ship size={22} className="text-ink" />
                  <p className="mt-2 font-mono text-xs uppercase tracking-[0.14em] text-ink">
                    {activeProvider.providerName} — External AIS Portal
                  </p>
                  <p className="mt-2 max-w-md text-xs text-slate">
                    {activeProvider.statusMessage?.reason ??
                      `Vessel "${vesselInput}" (${imoInput}) tracked at ${currentTarget.currentLat?.toFixed(2)}°, ${currentTarget.currentLng?.toFixed(2)}°. Open portal directly with MMSI ${mmsiInput || "unassigned"}.`}
                  </p>
                  <a
                    href={activeProvider.externalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-4 inline-flex min-h-[38px] items-center gap-1.5 border border-ink bg-fabric-ink px-4 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--parchment)]"
                  >
                    Open {activeProvider.providerName} Live Map <ExternalLink size={12} />
                  </a>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === "platforms" && (
        <div className="grid gap-3 border border-[var(--hairline)] bg-fabric-deep p-4 sm:grid-cols-3">
          {providerLinks
            .filter((p) => p.category === "shipment_platform")
            .map((p) => (
              <div key={p.providerKey} className="flex flex-col justify-between border border-[var(--hairline)] bg-burlap-card p-3.5 space-y-3">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
                    CONTAINER / MASTER B/L API
                  </p>
                  <h3 className="mt-0.5 font-display text-base text-ink">{p.providerName}</h3>
                  <p className="mt-1 font-mono text-[10px] text-slate">
                    ISO: <strong className="text-ink">{isoInput}</strong> · MBL: {blInput || "N/A"}
                  </p>
                </div>
                <a
                  href={p.externalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[36px] items-center justify-center gap-1.5 border border-ink bg-fabric-ink px-3 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--parchment)]"
                >
                  Open {p.providerName.split(" ")[0]} <ExternalLink size={11} />
                </a>
              </div>
            ))}
        </div>
      )}

      {/* Automated Port Arrival Logs & Demurrage Risk Control */}
      <div className="border-t border-[var(--hairline)] pt-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em]" style={{ color: accent }}>
              AUTOMATED PORT ARRIVAL LOGS &amp; DEMURRAGE RISK GUARD
            </p>
            <h3 className="font-display text-base text-ink">
              Work Out Arrival Delay &amp; Port-Fee Risk
            </h3>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={syncBusy}
              onClick={() => void handlePollMarineTrafficArrival()}
              className="inline-flex min-h-[38px] items-center gap-1.5 border border-[var(--hairline)] bg-fabric-deep px-3.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-ink hover:border-[var(--ink)] disabled:opacity-50"
            >
              <RefreshCw size={12} className={syncBusy ? "animate-spin" : ""} />
              {syncBusy ? "POLLING MARINETRAFFIC…" : "SYNC MARINETRAFFIC ARRIVAL LOG"}
            </button>
            <button
              type="button"
              disabled={sealBusy}
              onClick={() => void handleSealSighting()}
              className="inline-flex min-h-[38px] items-center gap-1.5 border px-4 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] transition-colors disabled:opacity-50"
              style={{ borderColor: accent, backgroundColor: accent, color: "var(--parchment)" }}
            >
              <ShieldCheck size={12} />
              {sealBusy ? "SEALING SIGHTING…" : "SEAL VOYAGE SIGHTING"}
            </button>
          </div>
        </div>

        <div className="grid gap-3 border border-[var(--hairline)] bg-fabric-deep p-3 font-mono text-[11px] sm:grid-cols-3">
          <label className="space-y-1">
            <span className="text-slate">MILESTONE STATUS</span>
            <select
              value={milestone}
              onChange={(e) => setMilestone(e.target.value as VesselMilestoneStatus)}
              className="w-full border border-[var(--hairline)] bg-burlap-input px-2 py-1 text-ink"
            >
              <option value="GATE_OUT_ORIGIN">Gate Out Origin CY</option>
              <option value="LOADED_ON_BOARD">Loaded On Board Vessel</option>
              <option value="IN_TRANSIT">In Transit (Ocean)</option>
              <option value="AT_ANCHOR">At Anchor (Port Waiting)</option>
              <option value="BERTHED">Berthed / Discharging</option>
              <option value="DISCHARGED">Discharged to Terminal</option>
              <option value="EMPTY_RETURNED">Empty Returned to Depot</option>
            </select>
          </label>
          <label className="space-y-1">
            <div className="flex justify-between">
              <span className="text-slate">ETA SLIP / DELAY DELTA</span>
              <strong className="tabular-nums text-ink">{etaDeltaHours}h ({Math.round(etaDeltaHours / 24)}d)</strong>
            </div>
            <input
              type="range"
              min={0}
              max={168}
              step={4}
              value={etaDeltaHours}
              onChange={(e) => setEtaDeltaHours(Number(e.target.value))}
              className="w-full"
            />
          </label>
          <label className="space-y-1">
            <div className="flex justify-between">
              <span className="text-slate">TERMINAL CONGESTION</span>
              <strong className="tabular-nums text-ink">{congestionInput}/100</strong>
            </div>
            <input
              type="range"
              min={10}
              max={95}
              step={5}
              value={congestionInput}
              onChange={(e) => setCongestionInput(Number(e.target.value))}
              className="w-full"
            />
          </label>
        </div>

        {/* Automated Demurrage Alert Card */}
        {latestAlert && (
          <div
            className={`border p-3 font-mono text-[11px] space-y-1 ${
              latestAlert.riskTier === "BREACHED_ESCALATE"
                ? "border-[var(--status-alert)] bg-[rgb(140_47_34/0.06)]"
                : latestAlert.riskTier === "WARNING_48H"
                ? "border-[var(--status-review)] bg-[rgb(180_105_39/0.06)]"
                : "border-[var(--status-verified)] bg-fabric-deep"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                <AlertTriangle
                  size={13}
                  className={
                    latestAlert.riskTier === "BREACHED_ESCALATE"
                      ? "text-[var(--status-alert)]"
                      : latestAlert.riskTier === "WARNING_48H"
                      ? "text-[var(--status-review)]"
                      : "text-[var(--status-verified)]"
                  }
                />
                DEMURRAGE GUARD ALERT [{latestAlert.riskTier}] · {latestAlert.iso6346} @ {latestAlert.portUnlocode}
              </span>
              <span className="tabular-nums font-semibold text-ink">
                Accrued: ${latestAlert.accruedUsd} · 7d Proj: ${latestAlert.projected7dUsd}
              </span>
            </div>
            <p className="text-slate">
              <strong>{latestAlert.code}:</strong> {latestAlert.reason}
            </p>
            <p className="text-ink">
              <strong>Remedy:</strong> {latestAlert.remedy}
            </p>
          </div>
        )}

        {/* Automated Port Arrival Logs Table */}
        <div className="auctum-table-wrap border border-[var(--hairline)] bg-fabric-deep">
          <table className="auctum-responsive-table w-full text-left font-mono text-[11px]">
            <thead className="border-b border-[var(--hairline)] text-[10px] uppercase text-slate">
              <tr>
                <th className="px-2.5 py-2">Event</th>
                <th className="px-2.5 py-2">Vessel / Box</th>
                <th className="px-2.5 py-2">Port</th>
                <th className="px-2.5 py-2">Delay</th>
                <th className="px-2.5 py-2">Risk Tier</th>
                <th className="px-2.5 py-2">7d Exposure</th>
                <th className="px-2.5 py-2">SHA-256</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hairline)]">
              {arrivalLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-2.5 py-4 text-center text-slate">
                    Press the button to work out the arrival and port-fee risk from the delay you entered.
                  </td>
                </tr>
              ) : (
                arrivalLogs.map((log) => (
                  <tr key={log.id}>
                    <td data-label="Event" className="px-2.5 py-2 font-semibold text-ink">
                      <span className="inline-flex items-center gap-1">
                        <Anchor size={11} className="text-[var(--c-steward)]" />
                        {log.eventType}
                      </span>
                    </td>
                    <td data-label="Vessel / Box" className="px-2.5 py-2 text-ink">
                      {log.vesselName} ({log.iso6346})
                    </td>
                    <td data-label="Port" className="px-2.5 py-2 text-slate">
                      {log.portUnlocode} · {log.terminalName}
                    </td>
                    <td data-label="Delay" className="px-2.5 py-2 tabular-nums text-ink">
                      +{log.delayHours}h ({log.projectedDaysInsideTerminal}d / {log.freeDaysAllocated}d)
                    </td>
                    <td
                      data-label="Risk Tier"
                      className={`px-2.5 py-2 font-semibold ${
                        log.riskTier === "BREACHED_ESCALATE"
                          ? "text-[var(--status-alert)]"
                          : log.riskTier === "WARNING_48H"
                          ? "text-[var(--status-review)]"
                          : "text-[var(--status-verified)]"
                      }`}
                    >
                      {log.riskTier}
                    </td>
                    <td data-label="7d Exposure" className="px-2.5 py-2 tabular-nums text-ink">
                      ${log.projected7dUsd}
                    </td>
                    <td data-label="SHA-256" className="px-2.5 py-2 tabular-nums text-[var(--c-steward)]">
                      {log.payloadSha256.slice(0, 12)}…
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {sealedReceipt && (
          <div className="border border-[var(--status-verified)] bg-fabric-deep p-3 font-mono text-[11px] space-y-1">
            <div className="flex items-center justify-between text-[var(--status-verified)] font-semibold">
              <span>CALCULATED ON THIS DEVICE, NOT SAVED — {sealedReceipt.id}</span>
              <span>RISK: {sealedReceipt.riskTier}</span>
            </div>
            <p className="text-slate">{sealedReceipt.reason}</p>
            <p className="text-[10px] text-slate">
              SHA-256 Digest: <span className="font-mono text-ink">{sealedReceipt.sha256}</span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
