import test from "node:test";
import assert from "node:assert/strict";
import {
  resolveLotShippingJourney,
  type DemurrageGuardAlert,
  type PortArrivalLogEntry,
} from "../packages/domain/src/index.ts";
import {
  buildJourneyPortIndex,
  mapControlTowerAlertsToJourneyOverlays,
  mapPortArrivalLogToJourneyOverlays,
} from "../src/components/map/controlTowerOverlays.ts";

function makeAlert(overrides: Partial<DemurrageGuardAlert> = {}): DemurrageGuardAlert {
  return {
    id: overrides.id ?? "alrt_001",
    tenantId: "t_default",
    containerId: "CNT-VN-2026-001",
    iso6346: "MAEU8841209",
    vesselName: "MAERSK MC-KINNEY MOLLER",
    portUnlocode: "NLRTM",
    riskTier: "WARNING_48H",
    triggerSource: "AIS_ARRIVAL_SYNC",
    delayHours: 52,
    freeDaysAllocated: 5,
    projectedDaysInTerminal: 9,
    accruedUsd: "1250.0000",
    projected7dUsd: "3400.0000",
    congestionIndex: 62,
    code: "DEMURRAGE_WARN_48H",
    reason: "Projected 48h demurrage exposure at NLRTM",
    remedy: "Pre-book chassis appointment at terminal.",
    acknowledged: false,
    createdAt: "2027-01-02T10:00:00Z",
    ...overrides,
  };
}

function makeArrival(overrides: Partial<PortArrivalLogEntry> = {}): PortArrivalLogEntry {
  return {
    id: overrides.id ?? "parr_001",
    tenantId: "t_default",
    voyageId: "voy_001",
    containerId: "CNT-VN-2026-001",
    iso6346: "MAEU8841209",
    vesselName: "MAERSK MC-KINNEY MOLLER",
    imoNumber: "9632064",
    mmsiNumber: "219023845",
    portUnlocode: "NLRTM",
    portName: "Rotterdam Maasvlakte II",
    terminalName: "ECT Delta",
    eventType: "BERTHED",
    plannedEtaIso: "2027-01-01T00:00:00Z",
    observedEtaOrAtaIso: "2027-01-03T08:00:00Z",
    delayHours: 56,
    portCongestionIndex: 62,
    freeDaysAllocated: 5,
    projectedDaysInsideTerminal: 9,
    riskTier: "BREACHED_ESCALATE",
    estimatedDemurrageUsd: "2250.0000",
    projected7dUsd: "7400.0000",
    adapterMode: "HYBRID_AIS_SIMULATED",
    payloadSha256: "0".repeat(64),
    code: "DEMURRAGE_BREACH",
    reason: "Breached free-time window at NLRTM.",
    remedy: "Escalate to Steward and pre-pay next window.",
    recordedAt: "2027-01-03T08:30:00Z",
    ...overrides,
  };
}

test("buildJourneyPortIndex keys every waypoint by upper-case UN/LOCODE", () => {
  const journey = resolveLotShippingJourney("24-017");
  const idx = buildJourneyPortIndex(journey);
  for (const wp of journey.waypoints) {
    if (!wp.code) continue;
    const entry = idx.get(wp.code.toUpperCase());
    assert.ok(entry, `missing index entry for ${wp.code}`);
    assert.equal(entry!.lat, wp.lat);
    assert.equal(entry!.lng, wp.lng);
    assert.equal(entry!.label, wp.label);
  }
});

test("mapControlTowerAlertsToJourneyOverlays projects each alert onto the lot's own waypoint coordinates", () => {
  const journey = resolveLotShippingJourney("24-017");
  const dest = journey.waypoints.find((w) => w.code === "NLRTM");
  assert.ok(dest, "journey must include NLRTM to exercise mapping");
  const overlays = mapControlTowerAlertsToJourneyOverlays(journey, [makeAlert()]);
  assert.equal(overlays.length, 1);
  assert.equal(overlays[0].unlocode, "NLRTM");
  assert.equal(overlays[0].lat, dest!.lat);
  assert.equal(overlays[0].lng, dest!.lng);
  assert.equal(overlays[0].severity, "WARNING_48H");
  assert.match(overlays[0].label, /NLRTM|Rotterdam/i);
});

test("mapControlTowerAlertsToJourneyOverlays drops alerts for ports outside this journey (no geocoding bleed)", () => {
  const journey = resolveLotShippingJourney("24-017");
  const overlays = mapControlTowerAlertsToJourneyOverlays(journey, [
    makeAlert({ id: "alrt_foreign", portUnlocode: "USLAX" }),
  ]);
  assert.deepEqual(overlays, []);
});

test("mapControlTowerAlertsToJourneyOverlays drops ON_TRACK by default and includes it when opted in", () => {
  const journey = resolveLotShippingJourney("24-017");
  const alert = makeAlert({ riskTier: "ON_TRACK", code: "ON_TRACK" });
  const defaultRun = mapControlTowerAlertsToJourneyOverlays(journey, [alert]);
  assert.equal(defaultRun.length, 0, "ON_TRACK alerts should be dropped by default");
  const optedIn = mapControlTowerAlertsToJourneyOverlays(journey, [alert], { includeOnTrack: true });
  assert.equal(optedIn.length, 1);
  assert.equal(optedIn[0].severity, "INFO");
});

test("mapControlTowerAlertsToJourneyOverlays filters by containerId when onlyContainerId is set", () => {
  const journey = resolveLotShippingJourney("24-017");
  const mine = makeAlert({ id: "alrt_mine", containerId: "CNT-VN-2026-001" });
  const neighbor = makeAlert({ id: "alrt_other", containerId: "CNT-NEIGHBOR-001" });
  const overlays = mapControlTowerAlertsToJourneyOverlays(journey, [mine, neighbor], {
    onlyContainerId: "CNT-VN-2026-001",
  });
  assert.equal(overlays.length, 1);
  assert.equal(overlays[0].unlocode, "NLRTM");
});

test("mapControlTowerAlertsToJourneyOverlays preserves zero-PII contract: only UN/LOCODE, coords, severity, label are emitted", () => {
  const journey = resolveLotShippingJourney("24-017");
  const overlays = mapControlTowerAlertsToJourneyOverlays(journey, [makeAlert()]);
  assert.equal(overlays.length, 1);
  const ev = overlays[0];
  assert.deepEqual(Object.keys(ev).sort(), ["label", "lat", "lng", "severity", "unlocode"]);
});

test("mapPortArrivalLogToJourneyOverlays maps BREACHED_ESCALATE entries to severity parity", () => {
  const journey = resolveLotShippingJourney("24-017");
  const overlays = mapPortArrivalLogToJourneyOverlays(journey, [makeArrival()]);
  assert.equal(overlays.length, 1);
  assert.equal(overlays[0].severity, "BREACHED_ESCALATE");
});

test("adapter is pure: repeated calls with identical input return deep-equal output", () => {
  const journey = resolveLotShippingJourney("24-017");
  const alerts = [makeAlert(), makeAlert({ id: "alrt_002", riskTier: "BREACHED_ESCALATE" })];
  const a = mapControlTowerAlertsToJourneyOverlays(journey, alerts);
  const b = mapControlTowerAlertsToJourneyOverlays(journey, alerts);
  assert.deepEqual(a, b);
});
