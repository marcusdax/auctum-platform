/**
 * Logistics Control Tower → LotJourneyPathMap overlay adapter.
 *
 * Pure, stateless mapping from domain-level control-tower records (demurrage
 * guard alerts, port arrival log entries) onto the spatial coordinates carried
 * by a lot's own journey waypoints. The adapter reads only non-PII fields —
 * UN/LOCODEs, risk tiers, BigInt decimal USD strings, machine-readable codes —
 * so nothing that crosses this boundary can leak farmer identity, phone, ID,
 * wallet, or raw origin farm coordinate (AGENTS.md House Rule #7).
 *
 * The adapter deliberately refuses to geocode ports it does not already have
 * a waypoint for: a demurrage event for a port outside this journey cannot
 * bleed onto this map.
 */
import type {
  DemurrageGuardAlert,
  LotJourneyRoute,
  PortArrivalLogEntry,
} from "../../../packages/domain/src/index.ts";
import type { JourneyOverlayPortEvent } from "./journeyOverlays.types";

export interface ControlTowerAlertMapOptions {
  /**
   * When set, alerts whose containerId does not match are dropped. Use this
   * on a single-lot surface so a neighbor lot's alert cannot paint a halo on
   * this lot's map.
   */
  onlyContainerId?: string;
  /**
   * When true, ON_TRACK alerts are included as INFO halos. Default false —
   * only WARNING_48H and BREACHED_ESCALATE alerts surface on the map.
   */
  includeOnTrack?: boolean;
}

function severityForRiskTier(
  tier: DemurrageGuardAlert["riskTier"]
): JourneyOverlayPortEvent["severity"] {
  if (tier === "BREACHED_ESCALATE") return "BREACHED_ESCALATE";
  if (tier === "WARNING_48H") return "WARNING_48H";
  return "INFO";
}

/**
 * Resolve an UN/LOCODE → waypoint lat/lng lookup table for one journey. Used
 * internally and exposed so callers can short-circuit if a journey does not
 * touch a given port.
 */
export function buildJourneyPortIndex(
  journey: LotJourneyRoute
): ReadonlyMap<string, { lat: number; lng: number; label: string }> {
  const idx = new Map<string, { lat: number; lng: number; label: string }>();
  for (const wp of journey.waypoints) {
    if (!wp.code) continue;
    idx.set(wp.code.toUpperCase(), { lat: wp.lat, lng: wp.lng, label: wp.label });
  }
  return idx;
}

/**
 * Map Logistics Control Tower demurrage alerts to JourneyOverlayPortEvent
 * records positioned at the journey's own waypoints. Alerts for ports outside
 * this journey (or for other containers when onlyContainerId is set) are
 * dropped rather than geocoded from any external source.
 */
export function mapControlTowerAlertsToJourneyOverlays(
  journey: LotJourneyRoute,
  alerts: ReadonlyArray<DemurrageGuardAlert>,
  opts: ControlTowerAlertMapOptions = {}
): JourneyOverlayPortEvent[] {
  if (!alerts.length) return [];
  const index = buildJourneyPortIndex(journey);
  const out: JourneyOverlayPortEvent[] = [];
  for (const alert of alerts) {
    if (!alert) continue;
    if (!opts.includeOnTrack && alert.riskTier === "ON_TRACK") continue;
    if (opts.onlyContainerId && alert.containerId !== opts.onlyContainerId) continue;
    const port = index.get((alert.portUnlocode || "").toUpperCase());
    if (!port) continue;
    out.push({
      unlocode: alert.portUnlocode,
      lat: port.lat,
      lng: port.lng,
      severity: severityForRiskTier(alert.riskTier),
      label: `${port.label} · ${alert.riskTier.replace(/_/g, " ")} · ${alert.code}`,
    });
  }
  return out;
}

/**
 * Same mapping for Port Arrival Log entries. Kept separate so callers can
 * surface arrival events (e.g. BERTHED, DISCHARGED) without implying an
 * active demurrage alert.
 */
export function mapPortArrivalLogToJourneyOverlays(
  journey: LotJourneyRoute,
  entries: ReadonlyArray<PortArrivalLogEntry>,
  opts: ControlTowerAlertMapOptions = {}
): JourneyOverlayPortEvent[] {
  if (!entries.length) return [];
  const index = buildJourneyPortIndex(journey);
  const out: JourneyOverlayPortEvent[] = [];
  for (const entry of entries) {
    if (!entry) continue;
    if (!opts.includeOnTrack && entry.riskTier === "ON_TRACK") continue;
    if (opts.onlyContainerId && entry.containerId !== opts.onlyContainerId) continue;
    const port = index.get((entry.portUnlocode || "").toUpperCase());
    if (!port) continue;
    out.push({
      unlocode: entry.portUnlocode,
      lat: port.lat,
      lng: port.lng,
      severity: severityForRiskTier(entry.riskTier),
      label: `${port.label} · ${entry.eventType.replace(/_/g, " ")} · ${entry.code}`,
    });
  }
  return out;
}
