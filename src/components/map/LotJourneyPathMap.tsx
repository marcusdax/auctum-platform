import { useEffect, useMemo, useRef, useState } from "react";
import { Anchor, Compass, MapPin, Ship } from "lucide-react";
import type { Map as MlMap, GeoJSONSource } from "maplibre-gl";
import {
  resolveLotShippingJourney,
  type DemurrageGuardAlert,
  type LotJourneyRoute,
  type PortArrivalLogEntry,
  type VesselTrackingTarget,
} from "../../../packages/domain/src/index.ts";
import {
  mapControlTowerAlertsToJourneyOverlays,
  mapPortArrivalLogToJourneyOverlays,
  type ControlTowerAlertMapOptions,
} from "./controlTowerOverlays";

// Overlay interfaces live in a zero-runtime sibling so the control-tower
// adapter can be unit-tested under node --test without pulling maplibre-gl.
import type {
  JourneyOverlayLaneSegment,
  JourneyOverlayPortEvent,
} from "./journeyOverlays.types";
export type {
  JourneyOverlayLaneSegment,
  JourneyOverlayPortEvent,
} from "./journeyOverlays.types";

interface LotJourneyPathMapProps {
  lotCode: string;
  targets?: VesselTrackingTarget[];
  variant?: "full" | "compact";
  accent?: string;
  /** "osm" (default) renders OpenStreetMap base map via MapLibre GL; "archival" forces SVG silhouette. */
  backgroundMode?: "osm" | "archival";
  /** Explicit logistics control-tower port event halos (no PII). */
  portEvents?: JourneyOverlayPortEvent[];
  /** Explicit logistics control-tower advisory lane segments (no PII). */
  laneOverlays?: JourneyOverlayLaneSegment[];
  /**
   * Live demurrage guard alerts from the Steward Logistics Control Tower. The
   * component maps each alert's portUnlocode to this lot's own waypoint
   * coordinates via the zero-PII adapter; alerts for ports outside this
   * journey are dropped rather than geocoded.
   */
  controlTowerAlerts?: ReadonlyArray<DemurrageGuardAlert>;
  /**
   * Live port arrival log entries from the Steward Logistics Control Tower.
   * Same mapping discipline as controlTowerAlerts.
   */
  controlTowerPortArrivals?: ReadonlyArray<PortArrivalLogEntry>;
  /**
   * Options passed to the control-tower adapter (onlyContainerId filter,
   * includeOnTrack toggle). Defaults to { includeOnTrack: false }.
   */
  controlTowerMapOptions?: ControlTowerAlertMapOptions;
}

/**
 * OpenFreeMap "positron" is a minimal, low-ink vector style served from OpenStreetMap-derived
 * data with no API key. It sits under the shipping-route overlay without visual conflict.
 * Liberty is the richer style used on the member map; positron suits card-scale surfaces.
 */
const OSM_STYLE_URL = "https://tiles.openfreemap.org/styles/positron";

/**
 * Simplified low-poly continental silhouette ribbons in equirectangular SVG space
 * (lon -180..180 -> x 0..720, lat 90..-60 -> y 0..300) so the maritime path sits over recognizable geography.
 */
const WORLD_COAST_PATHS = [
  // Europe + Mediterranean + North Africa
  "M342,60 L372,56 L396,64 L408,76 L392,86 L378,88 L368,96 L354,94 L344,86 L338,76 Z",
  // Africa
  "M340,104 L378,104 L414,116 L432,140 L416,184 L394,226 L378,220 L368,186 L356,154 L334,132 Z",
  // Asia + Arabian Peninsula + India + Mainland SE Asia + China/Japan
  "M398,74 L476,68 L560,72 L608,88 L600,118 L576,136 L556,156 L536,144 L518,162 L506,144 L484,148 L468,128 L446,136 L434,118 L416,104 L398,94 Z",
  // Maritime SE Asia (Sumatra / Java / Borneo)
  "M544,168 L576,174 L592,190 L560,192 L538,180 Z",
  // North America
  "M76,72 L176,68 L224,84 L208,116 L176,134 L148,144 L120,126 L88,104 Z",
  // South America
  "M184,158 L224,166 L246,192 L224,236 L202,262 L190,224 L178,184 Z",
];

function supportsWebGL() {
  try {
    if (typeof document === "undefined") return false;
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

function projectPoint(
  lat: number,
  lng: number,
  bounds: { minLng: number; maxLng: number; minLat: number; maxLat: number },
  W: number,
  H: number,
  pad = 28
): [number, number] {
  const xSpan = Math.max(8, bounds.maxLng - bounds.minLng);
  const ySpan = Math.max(6, bounds.maxLat - bounds.minLat);
  const x = pad + ((lng - bounds.minLng) / xSpan) * (W - pad * 2);
  const y = pad + ((bounds.maxLat - lat) / ySpan) * (H - pad * 2);
  return [x, y];
}

/**
 * Sample a point along a polyline at parameter t ∈ [0, 1]. Used to animate the
 * vessel glyph along the completed shipping legs in the compact strip.
 */
function sampleAlongPolyline(
  points: ReadonlyArray<readonly [number, number]>,
  t: number
): [number, number] {
  if (points.length === 0) return [0, 0];
  if (points.length === 1) return [points[0][0], points[0][1]];
  const clamped = Math.max(0, Math.min(1, t));
  // Length-weighted traversal so the ship speed is even across uneven legs.
  const segLens: number[] = [];
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    const dx = points[i][0] - points[i - 1][0];
    const dy = points[i][1] - points[i - 1][1];
    const len = Math.hypot(dx, dy);
    segLens.push(len);
    total += len;
  }
  if (total === 0) return [points[0][0], points[0][1]];
  const target = clamped * total;
  let acc = 0;
  for (let i = 0; i < segLens.length; i += 1) {
    if (acc + segLens[i] >= target) {
      const localT = segLens[i] === 0 ? 0 : (target - acc) / segLens[i];
      const x = points[i][0] + localT * (points[i + 1][0] - points[i][0]);
      const y = points[i][1] + localT * (points[i + 1][1] - points[i][1]);
      return [x, y];
    }
    acc += segLens[i];
  }
  return [points[points.length - 1][0], points[points.length - 1][1]];
}

/**
 * React hook — true when the OS says "reduce motion, please". The compact
 * strip's ship animation stops (but the rendering stays the same) when this
 * flips true, honouring WCAG 2.2 2.3.3 and the AnimatedWebs motion baseline.
 */
function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handler = (ev: MediaQueryListEvent) => setReduced(ev.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);
  return reduced;
}

/* -------------------------------------------------------------------------- */
/* Compact-strip hover-to-live-OSM budget                                     */
/* -------------------------------------------------------------------------- */

/**
 * Browsers cap the number of concurrent WebGL contexts at ~16. A Market page
 * grid could request many more if every hovered card tried to mount MapLibre.
 * This module-level counter caps live hover-upgrades at HOVER_OSM_BUDGET so
 * rapid scrolling never exhausts the budget. The counter is read/written only
 * from JourneyCompactHoverOsm.tryReserve / release below.
 */
const HOVER_OSM_BUDGET = 4;
let liveHoverOsmCount = 0;

function tryReserveHoverOsm(): boolean {
  if (liveHoverOsmCount >= HOVER_OSM_BUDGET) return false;
  liveHoverOsmCount += 1;
  return true;
}

function releaseHoverOsm(): void {
  liveHoverOsmCount = Math.max(0, liveHoverOsmCount - 1);
}

/* -------------------------------------------------------------------------- */
/* MapLibre OSM base-map surface                                              */
/* -------------------------------------------------------------------------- */

interface JourneyOsmBaseMapProps {
  journey: LotJourneyRoute;
  portEvents: JourneyOverlayPortEvent[];
  laneOverlays: JourneyOverlayLaneSegment[];
  onUnavailable: () => void;
}

/**
 * Renders the shipping journey on a MapLibre GL canvas over an OpenStreetMap-derived
 * base map. Route, waypoints, vessel position, and optional logistics control-tower
 * port events are added as GeoJSON sources/layers so they can be updated without
 * rebuilding the map. No PII crosses this boundary.
 */
function JourneyOsmBaseMap({
  journey,
  portEvents,
  laneOverlays,
  onUnavailable,
}: JourneyOsmBaseMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const ready = useRef(false);

  // Build GeoJSON snapshots as pure values so react-hooks deps stay stable.
  const routeData = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: [
        {
          type: "Feature" as const,
          geometry: {
            type: "LineString" as const,
            coordinates: journey.waypoints.map((w) => [w.lng, w.lat]),
          },
          properties: {},
        },
      ],
    }),
    [journey]
  );

  const completedData = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: journey.waypoints
        .slice(0, -1)
        .map((wp, idx) => {
          const next = journey.waypoints[idx + 1];
          if (!wp.completed || !next) return null;
          return {
            type: "Feature" as const,
            geometry: {
              type: "LineString" as const,
              coordinates: [
                [wp.lng, wp.lat],
                [next.lng, next.lat],
              ],
            },
            properties: { isInland: idx === 0 ? 1 : 0 },
          };
        })
        .filter((f): f is NonNullable<typeof f> => f !== null),
    }),
    [journey]
  );

  const waypointData = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: journey.waypoints.map((wp) => ({
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: [wp.lng, wp.lat] },
        properties: {
          code: wp.code,
          role: wp.role,
          completed: wp.completed ? 1 : 0,
        },
      })),
    }),
    [journey]
  );

  const vesselData = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: [
        {
          type: "Feature" as const,
          geometry: {
            type: "Point" as const,
            coordinates: [journey.vesselPosition.lng, journey.vesselPosition.lat],
          },
          properties: {
            vesselName: journey.vesselName,
            courseDeg: journey.vesselPosition.courseDeg,
          },
        },
      ],
    }),
    [journey]
  );

  const portEventData = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: portEvents.map((ev) => ({
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: [ev.lng, ev.lat] },
        properties: {
          unlocode: ev.unlocode,
          severity: ev.severity,
          label: ev.label,
          color:
            ev.severity === "BREACHED_ESCALATE"
              ? "#8c2f22"
              : ev.severity === "WARNING_48H"
              ? "#b07a1f"
              : "#1a6666",
        },
      })),
    }),
    [portEvents]
  );

  const laneOverlayData = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: laneOverlays.map((ln) => ({
        type: "Feature" as const,
        geometry: { type: "LineString" as const, coordinates: ln.coordinates },
        properties: { id: ln.id, accent: ln.accentHex, label: ln.label ?? "" },
      })),
    }),
    [laneOverlays]
  );

  // Bounds for the initial framing.
  const bounds = useMemo(() => {
    const pts = [
      ...journey.waypoints.map((w) => ({ lat: w.lat, lng: w.lng })),
      { lat: journey.vesselPosition.lat, lng: journey.vesselPosition.lng },
    ];
    const lngs = pts.map((p) => p.lng);
    const lats = pts.map((p) => p.lat);
    return {
      minLng: Math.min(...lngs),
      maxLng: Math.max(...lngs),
      minLat: Math.min(...lats),
      maxLat: Math.max(...lats),
    };
  }, [journey]);

  useEffect(() => {
    if (!container.current) return;
    if (!supportsWebGL()) {
      onUnavailable();
      return;
    }
    let cancelled = false;
    let created: MlMap | null = null;
    void (async () => {
      try {
        const ml = await import("maplibre-gl");
        await import("maplibre-gl/dist/maplibre-gl.css");
        const worker = await import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url");
        ml.setWorkerUrl(worker.default);
        if (cancelled || !container.current) return;
        const m = new ml.Map({
          container: container.current,
          style: OSM_STYLE_URL,
          bounds: [
            [bounds.minLng, bounds.minLat],
            [bounds.maxLng, bounds.maxLat],
          ],
          fitBoundsOptions: { padding: 32, maxZoom: 5.5 },
          attributionControl: { compact: true },
          cooperativeGestures: true,
          interactive: true,
        });
        created = m;
        map.current = m;
        m.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
        let styleFailed = false;
        m.on("error", (e) => {
          const msg = String(e.error?.message ?? "");
          if (!ready.current && /style|tile|glyph/i.test(msg) && !styleFailed) {
            styleFailed = true;
            onUnavailable();
          }
        });
        m.on("load", () => {
          if (cancelled) return;
          ready.current = true;

          // --- Sources
          m.addSource("journey-route-full", { type: "geojson", data: routeData });
          m.addSource("journey-route-completed", { type: "geojson", data: completedData });
          m.addSource("journey-waypoints", { type: "geojson", data: waypointData });
          m.addSource("journey-vessel", { type: "geojson", data: vesselData });
          m.addSource("journey-port-events", { type: "geojson", data: portEventData });
          m.addSource("journey-lane-overlays", { type: "geojson", data: laneOverlayData });

          // --- Full corridor trajectory (dashed pending portions)
          m.addLayer({
            id: "journey-route-full-line",
            type: "line",
            source: "journey-route-full",
            paint: {
              "line-color": "rgba(26, 102, 102, 0.55)",
              "line-width": 2,
              "line-dasharray": [4, 3],
              "line-opacity": 0.85,
            },
          });

          // --- Completed segments (solid teal; inland origin leg in farmer accent)
          m.addLayer({
            id: "journey-route-completed-line",
            type: "line",
            source: "journey-route-completed",
            paint: {
              "line-color": [
                "case",
                ["==", ["get", "isInland"], 1],
                "#a67c3a", // farmer accent
                "#1a6666",
              ],
              "line-width": 3,
              "line-opacity": 0.92,
            },
          });

          // --- Advisory lane overlays (future control-tower input)
          m.addLayer({
            id: "journey-lane-overlays-line",
            type: "line",
            source: "journey-lane-overlays",
            paint: {
              "line-color": ["get", "accent"],
              "line-width": 2.5,
              "line-dasharray": [2, 2],
              "line-opacity": 0.75,
            },
          });

          // --- Waypoints
          m.addLayer({
            id: "journey-waypoint-circle",
            type: "circle",
            source: "journey-waypoints",
            paint: {
              "circle-radius": [
                "case",
                [
                  "any",
                  ["==", ["get", "role"], "ORIGIN_PROVINCE"],
                  ["==", ["get", "role"], "DEST_PORT"],
                  ["==", ["get", "role"], "ROASTERY_VAULT"],
                ],
                6,
                4,
              ],
              "circle-color": [
                "case",
                ["==", ["get", "role"], "ORIGIN_PROVINCE"],
                "#a67c3a",
                ["==", ["get", "role"], "DEST_PORT"],
                "#1a6666",
                ["==", ["get", "role"], "ROASTERY_VAULT"],
                "#1a6666",
                ["==", ["get", "completed"], 1],
                "#1a6666",
                "#536056",
              ],
              "circle-stroke-width": 2,
              "circle-stroke-color": "#F1F2EA",
            },
          });
          m.addLayer({
            id: "journey-waypoint-label",
            type: "symbol",
            source: "journey-waypoints",
            layout: {
              "text-field": ["get", "code"],
              "text-size": 10,
              "text-offset": [0, 1.2],
              "text-anchor": "top",
              "text-allow-overlap": false,
            },
            paint: {
              "text-color": "#17231D",
              "text-halo-color": "#F1F2EA",
              "text-halo-width": 1.4,
            },
          });

          // --- Port-event halos (control tower)
          m.addLayer({
            id: "journey-port-event-halo",
            type: "circle",
            source: "journey-port-events",
            paint: {
              "circle-radius": ["interpolate", ["linear"], ["zoom"], 1, 12, 8, 24],
              "circle-color": ["get", "color"],
              "circle-opacity": 0.22,
            },
          });

          // --- Vessel marker + heading vector
          m.addLayer({
            id: "journey-vessel-halo",
            type: "circle",
            source: "journey-vessel",
            paint: {
              "circle-radius": ["interpolate", ["linear"], ["zoom"], 1, 12, 8, 22],
              "circle-color": "#8c2f22",
              "circle-opacity": 0.22,
            },
          });
          m.addLayer({
            id: "journey-vessel-heading",
            type: "symbol",
            source: "journey-vessel",
            layout: {
              "text-field": "▲",
              "text-size": 14,
              "text-rotate": ["get", "courseDeg"],
              "text-rotation-alignment": "map",
              "text-offset": [0, -1.1],
            },
            paint: {
              "text-color": "#8c2f22",
              "text-halo-color": "#F1F2EA",
              "text-halo-width": 1,
            },
          });
          m.addLayer({
            id: "journey-vessel-point",
            type: "circle",
            source: "journey-vessel",
            paint: {
              "circle-radius": 7,
              "circle-color": "#8c2f22",
              "circle-stroke-width": 2.5,
              "circle-stroke-color": "#F1F2EA",
            },
          });
        });
      } catch {
        onUnavailable();
      }
    })();
    return () => {
      cancelled = true;
      created?.remove();
      map.current = null;
      ready.current = false;
    };
    // Initialize the map once; subsequent data refreshes go through setData below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push data refreshes into existing sources without rebuilding the map.
  useEffect(() => {
    const m = map.current;
    if (!m || !ready.current) return;
    (m.getSource("journey-route-full") as GeoJSONSource | undefined)?.setData(routeData);
    (m.getSource("journey-route-completed") as GeoJSONSource | undefined)?.setData(completedData);
    (m.getSource("journey-waypoints") as GeoJSONSource | undefined)?.setData(waypointData);
    (m.getSource("journey-vessel") as GeoJSONSource | undefined)?.setData(vesselData);
    (m.getSource("journey-port-events") as GeoJSONSource | undefined)?.setData(portEventData);
    (m.getSource("journey-lane-overlays") as GeoJSONSource | undefined)?.setData(laneOverlayData);
  }, [routeData, completedData, waypointData, vesselData, portEventData, laneOverlayData]);

  return (
    <div
      ref={container}
      role="img"
      aria-label={`OpenStreetMap shipping journey for lot ${journey.lotCode} from ${journey.regionLabel}`}
      className="h-[220px] w-full sm:h-[250px]"
      data-testid="lot-journey-osm-basemap"
    />
  );
}

/* -------------------------------------------------------------------------- */
/* SVG archival fallback (original cartographic silhouette)                   */
/* -------------------------------------------------------------------------- */

interface JourneyArchivalBaseMapProps {
  journey: LotJourneyRoute;
  portEvents?: ReadonlyArray<JourneyOverlayPortEvent>;
}

function JourneyArchivalBaseMap({ journey, portEvents = [] }: JourneyArchivalBaseMapProps) {
  const bounds = useMemo(() => {
    const allPts = [
      ...journey.waypoints.map((w) => ({ lat: w.lat, lng: w.lng })),
      { lat: journey.vesselPosition.lat, lng: journey.vesselPosition.lng },
    ];
    const lngs = allPts.map((p) => p.lng);
    const lats = allPts.map((p) => p.lat);
    const minLng = Math.min(...lngs) - 10;
    const maxLng = Math.max(...lngs) + 10;
    const minLat = Math.min(...lats) - 8;
    const maxLat = Math.max(...lats) + 8;
    return { minLng, maxLng, minLat, maxLat };
  }, [journey]);

  const W = 720;
  const H = 260;
  const projected = journey.waypoints.map((w) => ({
    ...w,
    xy: projectPoint(w.lat, w.lng, bounds, W, H, 34),
  }));
  const [vx, vy] = projectPoint(
    journey.vesselPosition.lat,
    journey.vesselPosition.lng,
    bounds,
    W,
    H,
    34
  );
  const worldScale = (x720: number, y300: number): [number, number] => {
    const lng = (x720 / 720) * 360 - 180;
    const lat = 90 - (y300 / 300) * 150;
    return projectPoint(lat, lng, bounds, W, H, 34);
  };

  const projectedCoastPaths = WORLD_COAST_PATHS.map((d) =>
    d.replace(/([ML])(\d+),(\d+)/g, (_m, cmd: string, sx: string, sy: string) => {
      const [px, py] = worldScale(Number(sx), Number(sy));
      return `${cmd}${px.toFixed(1)},${py.toFixed(1)}`;
    })
  );

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-[220px] w-full sm:h-[250px]"
      role="img"
      aria-label={`Archival shipping journey map for lot ${journey.lotCode} from ${journey.regionLabel}`}
    >
      {[0.2, 0.4, 0.6, 0.8].map((t) => (
        <g key={t}>
          <line x1={0} y1={H * t} x2={W} y2={H * t} stroke="rgba(23,35,29,0.08)" strokeDasharray="2 4" />
          <line x1={W * t} y1={0} x2={W * t} y2={H} stroke="rgba(23,35,29,0.08)" strokeDasharray="2 4" />
        </g>
      ))}
      {projectedCoastPaths.map((d, idx) => (
        <path
          key={idx}
          d={d}
          fill="rgba(167, 174, 158, 0.25)"
          stroke="rgba(83, 96, 86, 0.28)"
          strokeWidth={1}
        />
      ))}
      <path
        d={projected.map((p, i) => `${i === 0 ? "M" : "L"}${p.xy[0].toFixed(1)},${p.xy[1].toFixed(1)}`).join(" ")}
        fill="none"
        stroke="rgba(26, 102, 102, 0.35)"
        strokeWidth={2}
        strokeDasharray="6 4"
      />
      {projected.slice(0, -1).map((pt, idx) => {
        const next = projected[idx + 1];
        if (!pt.completed) return null;
        const isInland = idx === 0;
        return (
          <line
            key={pt.code}
            x1={pt.xy[0]}
            y1={pt.xy[1]}
            x2={next.xy[0]}
            y2={next.xy[1]}
            stroke={isInland ? "var(--c-farmer)" : "#1a6666"}
            strokeWidth={2.6}
            strokeDasharray={isInland ? "4 2" : undefined}
          />
        );
      })}
      {/* Control-tower port event halos (SVG fallback) */}
      {portEvents.map((ev) => {
        const [ex, ey] = projectPoint(ev.lat, ev.lng, bounds, W, H, 34);
        const color =
          ev.severity === "BREACHED_ESCALATE"
            ? "#8c2f22"
            : ev.severity === "WARNING_48H"
            ? "#b07a1f"
            : "#1a6666";
        return (
          <g key={`ct-${ev.unlocode}-${ev.severity}`}>
            <circle cx={ex} cy={ey} r={16} fill={color} opacity={0.18} />
            <circle
              cx={ex}
              cy={ey}
              r={10}
              fill="none"
              stroke={color}
              strokeWidth={1.4}
              strokeDasharray="2 2"
            />
          </g>
        );
      })}
      {projected.map((pt, idx) => {
        const isOrigin = pt.role === "ORIGIN_PROVINCE";
        const isDest = pt.role === "DEST_PORT" || pt.role === "ROASTERY_VAULT";
        const fill = isOrigin ? "var(--c-farmer)" : isDest ? "var(--c-steward)" : pt.completed ? "#1a6666" : "#536056";
        const dyLabel = idx % 2 === 0 ? -11 : 17;
        return (
          <g key={`${pt.code}-${idx}`}>
            <circle
              cx={pt.xy[0]}
              cy={pt.xy[1]}
              r={isOrigin || isDest ? 5.5 : 4}
              fill={fill}
              stroke="#F1F2EA"
              strokeWidth={1.6}
            />
            <text
              x={pt.xy[0]}
              y={pt.xy[1] + dyLabel}
              textAnchor="middle"
              fontSize={9}
              fontFamily="IBM Plex Mono, monospace"
              fontWeight={isOrigin || isDest ? "700" : "500"}
              fill="#17231D"
            >
              {pt.code}
            </text>
          </g>
        );
      })}
      <g transform={`translate(${vx.toFixed(1)}, ${vy.toFixed(1)})`}>
        <circle r={12} fill="rgba(140, 47, 34, 0.16)" />
        <polygon points="0,-7 7,0 0,7 -7,0" fill="#8C2F22" stroke="#F1F2EA" strokeWidth={1.8} />
        <text
          x={10}
          y={-6}
          fontSize={9.5}
          fontFamily="IBM Plex Mono, monospace"
          fontWeight="700"
          fill="#8C2F22"
        >
          {journey.vesselName}
        </text>
      </g>
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Compact strip hover-overlay — lazy live OSM tiles                          */
/* -------------------------------------------------------------------------- */

interface JourneyCompactHoverOsmProps {
  journey: LotJourneyRoute;
  onUnavailable: () => void;
}

/**
 * A budget-gated live OpenStreetMap canvas that sits absolutely positioned
 * over the compact strip's SVG when the user hovers or focuses the card. On
 * mount it tries to reserve a slot from the module-level hover-OSM budget; if
 * the budget is exhausted it signals onUnavailable() so the parent can fall
 * back silently to the animated SVG. Releases its slot on unmount.
 *
 * Renders only the essentials at this tiny scale: the route line (dashed),
 * the completed legs (solid tier colors), waypoint dots, and the vessel
 * glyph. Labels are skipped — the strip's own text kickers above/below carry
 * the UN/LOCODE + vessel + container identifiers.
 *
 * Zero-PII — same discipline as JourneyOsmBaseMap: only waypoint coordinates
 * and vessel position cross the boundary.
 */
function JourneyCompactHoverOsm({ journey, onUnavailable }: JourneyCompactHoverOsmProps) {
  const container = useRef<HTMLDivElement>(null);
  const reservedRef = useRef(false);

  const routeData = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: [
        {
          type: "Feature" as const,
          geometry: {
            type: "LineString" as const,
            coordinates: journey.waypoints.map((w) => [w.lng, w.lat]),
          },
          properties: {},
        },
      ],
    }),
    [journey]
  );

  const completedData = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: journey.waypoints
        .slice(0, -1)
        .map((wp, idx) => {
          const next = journey.waypoints[idx + 1];
          if (!wp.completed || !next) return null;
          return {
            type: "Feature" as const,
            geometry: {
              type: "LineString" as const,
              coordinates: [
                [wp.lng, wp.lat],
                [next.lng, next.lat],
              ],
            },
            properties: { isInland: idx === 0 ? 1 : 0 },
          };
        })
        .filter((f): f is NonNullable<typeof f> => f !== null),
    }),
    [journey]
  );

  const waypointData = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: journey.waypoints.map((wp) => ({
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: [wp.lng, wp.lat] },
        properties: {
          role: wp.role,
          completed: wp.completed ? 1 : 0,
        },
      })),
    }),
    [journey]
  );

  const vesselData = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: [
        {
          type: "Feature" as const,
          geometry: {
            type: "Point" as const,
            coordinates: [journey.vesselPosition.lng, journey.vesselPosition.lat],
          },
          properties: {},
        },
      ],
    }),
    [journey]
  );

  const bounds = useMemo(() => {
    const pts = [
      ...journey.waypoints.map((w) => ({ lat: w.lat, lng: w.lng })),
      { lat: journey.vesselPosition.lat, lng: journey.vesselPosition.lng },
    ];
    const lngs = pts.map((p) => p.lng);
    const lats = pts.map((p) => p.lat);
    return {
      minLng: Math.min(...lngs),
      maxLng: Math.max(...lngs),
      minLat: Math.min(...lats),
      maxLat: Math.max(...lats),
    };
  }, [journey]);

  useEffect(() => {
    if (!container.current) return;
    if (!supportsWebGL()) {
      onUnavailable();
      return;
    }
    if (!tryReserveHoverOsm()) {
      onUnavailable();
      return;
    }
    reservedRef.current = true;

    let cancelled = false;
    let created: MlMap | null = null;

    void (async () => {
      try {
        const ml = await import("maplibre-gl");
        await import("maplibre-gl/dist/maplibre-gl.css");
        const worker = await import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url");
        ml.setWorkerUrl(worker.default);
        if (cancelled || !container.current) return;
        const m = new ml.Map({
          container: container.current,
          style: OSM_STYLE_URL,
          bounds: [
            [bounds.minLng, bounds.minLat],
            [bounds.maxLng, bounds.maxLat],
          ],
          fitBoundsOptions: { padding: 4, maxZoom: 5 },
          attributionControl: false,
          interactive: false,
          cooperativeGestures: false,
        });
        created = m;
        m.on("error", (e) => {
          const msg = String(e.error?.message ?? "");
          if (/style|tile|glyph/i.test(msg)) onUnavailable();
        });
        m.on("load", () => {
          if (cancelled) return;
          m.addSource("hover-route-full", { type: "geojson", data: routeData });
          m.addSource("hover-route-completed", { type: "geojson", data: completedData });
          m.addSource("hover-waypoints", { type: "geojson", data: waypointData });
          m.addSource("hover-vessel", { type: "geojson", data: vesselData });

          m.addLayer({
            id: "hover-route-full-line",
            type: "line",
            source: "hover-route-full",
            paint: {
              "line-color": "rgba(26, 102, 102, 0.6)",
              "line-width": 1.6,
              "line-dasharray": [3, 2],
              "line-opacity": 0.9,
            },
          });
          m.addLayer({
            id: "hover-route-completed-line",
            type: "line",
            source: "hover-route-completed",
            paint: {
              "line-color": [
                "case",
                ["==", ["get", "isInland"], 1],
                "#a67c3a",
                "#1a6666",
              ],
              "line-width": 2.4,
              "line-opacity": 0.95,
            },
          });
          m.addLayer({
            id: "hover-waypoint-circle",
            type: "circle",
            source: "hover-waypoints",
            paint: {
              "circle-radius": [
                "case",
                [
                  "any",
                  ["==", ["get", "role"], "ORIGIN_PROVINCE"],
                  ["==", ["get", "role"], "DEST_PORT"],
                  ["==", ["get", "role"], "ROASTERY_VAULT"],
                ],
                4,
                2.6,
              ],
              "circle-color": [
                "case",
                ["==", ["get", "role"], "ORIGIN_PROVINCE"],
                "#a67c3a",
                ["==", ["get", "completed"], 1],
                "#1a6666",
                "#536056",
              ],
              "circle-stroke-width": 1.2,
              "circle-stroke-color": "#F1F2EA",
            },
          });
          m.addLayer({
            id: "hover-vessel-halo",
            type: "circle",
            source: "hover-vessel",
            paint: {
              "circle-radius": 8,
              "circle-color": "#8c2f22",
              "circle-opacity": 0.22,
            },
          });
          m.addLayer({
            id: "hover-vessel-point",
            type: "circle",
            source: "hover-vessel",
            paint: {
              "circle-radius": 4,
              "circle-color": "#8c2f22",
              "circle-stroke-width": 1.4,
              "circle-stroke-color": "#F1F2EA",
            },
          });
        });
      } catch {
        onUnavailable();
      }
    })();

    return () => {
      cancelled = true;
      created?.remove();
      if (reservedRef.current) {
        reservedRef.current = false;
        releaseHoverOsm();
      }
    };
    // Initialize once per mount; the hover lifecycle owns mount/unmount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={container}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
      data-testid="journey-compact-hover-osm"
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Compact strip — the card-scale mini-map                                    */
/* -------------------------------------------------------------------------- */

interface JourneyCompactStripProps {
  journey: LotJourneyRoute;
}

/**
 * The 320×64 mini-map that sits at the foot of every ReceiptLotCard (Market,
 * AppHome, Profile, Story). Renders as an "opensource-maps-style" backdrop
 * without paying the WebGL-context cost per card:
 *   - Water gradient + procedural continental silhouettes (reused from the
 *     archival full-variant fallback) give the strip the read of a real map.
 *   - The completed shipping legs draw in their tier colors (farmer inland
 *     leg, teal sea leg); pending legs stay dashed.
 *   - The vessel glyph eases along the completed polyline on a ~9 s loop,
 *     paused if the OS signals prefers-reduced-motion.
 *   - Completed waypoints carry a soft pulse ring so the eye anchors on the
 *     ports that are already cleared.
 * Zero PII leaves the journey resolver — the strip only renders port UN/LOCODEs
 * and already-public vessel/container identifiers.
 */
function JourneyCompactStrip({ journey }: JourneyCompactStripProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [shipT, setShipT] = useState(0);
  // Hover/focus state drives the lazy live-OSM overlay. `activeHover` is true
  // when a pointer is inside OR the card has keyboard focus; `osmMounted` flips
  // false when the overlay reports WebGL/budget/style failure so we don't retry
  // until the next hover cycle.
  const [activeHover, setActiveHover] = useState(false);
  const [osmUnavailable, setOsmUnavailable] = useState(false);
  const leaveTimer = useRef<number | null>(null);
  const beginHover = () => {
    if (leaveTimer.current !== null) {
      window.clearTimeout(leaveTimer.current);
      leaveTimer.current = null;
    }
    setActiveHover(true);
  };
  const endHover = () => {
    if (leaveTimer.current !== null) window.clearTimeout(leaveTimer.current);
    // 400 ms grace so rapid hover-unhover doesn't thrash the GL context.
    leaveTimer.current = window.setTimeout(() => {
      setActiveHover(false);
      setOsmUnavailable(false);
      leaveTimer.current = null;
    }, 400);
  };
  useEffect(
    () => () => {
      if (leaveTimer.current !== null) window.clearTimeout(leaveTimer.current);
    },
    []
  );

  const W = 320;
  const H = 64;

  const bounds = useMemo(() => {
    const allPts = [
      ...journey.waypoints.map((w) => ({ lat: w.lat, lng: w.lng })),
      { lat: journey.vesselPosition.lat, lng: journey.vesselPosition.lng },
    ];
    const lngs = allPts.map((p) => p.lng);
    const lats = allPts.map((p) => p.lat);
    return {
      minLng: Math.min(...lngs) - 10,
      maxLng: Math.max(...lngs) + 10,
      minLat: Math.min(...lats) - 8,
      maxLat: Math.max(...lats) + 8,
    };
  }, [journey]);

  const projected = useMemo(
    () =>
      journey.waypoints.map((w) => ({
        ...w,
        xy: projectPoint(w.lat, w.lng, bounds, W, H, 16) as [number, number],
      })),
    [journey, bounds]
  );

  // Project the WORLD_COAST_PATHS into the strip's viewport so the backdrop
  // has recognizable continental shapes under the shipping route.
  const projectedCoastPaths = useMemo(() => {
    const worldScale = (x720: number, y300: number): [number, number] => {
      const lng = (x720 / 720) * 360 - 180;
      const lat = 90 - (y300 / 300) * 150;
      return projectPoint(lat, lng, bounds, W, H, 16);
    };
    return WORLD_COAST_PATHS.map((d) =>
      d.replace(/([ML])(\d+),(\d+)/g, (_m, cmd: string, sx: string, sy: string) => {
        const [px, py] = worldScale(Number(sx), Number(sy));
        return `${cmd}${px.toFixed(1)},${py.toFixed(1)}`;
      })
    );
  }, [bounds]);

  const [vx, vy] = projectPoint(
    journey.vesselPosition.lat,
    journey.vesselPosition.lng,
    bounds,
    W,
    H,
    16
  );
  const dAll = projected
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.xy[0].toFixed(1)},${p.xy[1].toFixed(1)}`)
    .join(" ");

  // Points along the animated ship's path: the completed polyline ending at
  // the vessel's current live position. If nothing is completed yet, the ship
  // sits at the first waypoint.
  const animPath = useMemo<ReadonlyArray<readonly [number, number]>>(() => {
    const pts: Array<readonly [number, number]> = [];
    projected.forEach((pt, idx) => {
      if (idx === 0) {
        pts.push([pt.xy[0], pt.xy[1]] as const);
        return;
      }
      if (projected[idx - 1].completed) {
        pts.push([pt.xy[0], pt.xy[1]] as const);
      }
    });
    pts.push([vx, vy] as const);
    return pts;
  }, [projected, vx, vy]);

  useEffect(() => {
    if (reducedMotion) return;
    let raf = 0;
    let start: number | null = null;
    const duration = 9000; // ms per full pass
    const tick = (ts: number) => {
      if (start === null) start = ts;
      const elapsed = (ts - start) % duration;
      setShipT(elapsed / duration);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reducedMotion]);

  const [animVx, animVy] = reducedMotion
    ? [vx, vy]
    : sampleAlongPolyline(animPath, shipT);

  // Stable gradient IDs scoped to this card so multiple strips on the same page
  // never collide (React's useId would add hydration cost; the lot code already
  // uniquely keys the card).
  const gradIdWater = `water-${journey.lotCode}`;
  const gradIdPulse = `pulse-${journey.lotCode}`;

  const showHoverOsm = activeHover && !osmUnavailable;

  return (
    <div
      className="group/strip border-t border-[var(--hairline)] bg-[var(--parchment-deep)] px-3 py-2"
      onMouseEnter={beginHover}
      onMouseLeave={endHover}
      onFocus={beginHover}
      onBlur={endHover}
      tabIndex={0}
      role="region"
      aria-label={`Journey mini-map for lot ${journey.lotCode} — hover or focus to see the live OpenStreetMap base layer`}
    >
      <div className="flex items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
        <span className="truncate">
          PATH: {journey.waypoints[0]?.code} → {journey.waypoints[1]?.code} →{" "}
          {journey.waypoints[journey.waypoints.length - 2]?.code}
        </span>
        <span className="shrink-0 font-semibold text-ink">{journey.iso6346}</span>
      </div>
      <div className="relative mt-1 h-14 w-full pointer-events-none">
        {showHoverOsm && (
          <JourneyCompactHoverOsm
            journey={journey}
            onUnavailable={() => setOsmUnavailable(true)}
          />
        )}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className={`h-14 w-full transition-opacity duration-300 ${
          showHoverOsm ? "opacity-0" : "opacity-100"
        }`}
        role="img"
        aria-label={`Shipping journey mini-map for lot ${journey.lotCode}: ${journey.regionLabel} to ${
          journey.waypoints[journey.waypoints.length - 1]?.label ?? "destination"
        }, ${journey.voyageProgressPct}% of sea leg complete`}
      >
        <defs>
          <linearGradient id={gradIdWater} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E9EFEC" />
            <stop offset="100%" stopColor="#D4DED8" />
          </linearGradient>
          <radialGradient id={gradIdPulse} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#1a6666" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#1a6666" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Water — the default "opensource map" backdrop */}
        <rect x={0} y={0} width={W} height={H} fill={`url(#${gradIdWater})`} />

        {/* Procedural continental silhouettes projected into the card viewport */}
        {projectedCoastPaths.map((d, idx) => (
          <path
            key={idx}
            d={d}
            fill="rgba(167, 174, 158, 0.55)"
            stroke="rgba(83, 96, 86, 0.35)"
            strokeWidth={0.6}
          />
        ))}

        {/* Full corridor — dashed */}
        <path
          d={dAll}
          fill="none"
          stroke="rgba(23,35,29,0.32)"
          strokeWidth={1.2}
          strokeDasharray="3 3"
        />

        {/* Completed legs — solid, tier-colored */}
        {projected.slice(0, -1).map((pt, idx) => {
          const next = projected[idx + 1];
          if (!pt.completed) return null;
          return (
            <line
              key={pt.code}
              x1={pt.xy[0]}
              y1={pt.xy[1]}
              x2={next.xy[0]}
              y2={next.xy[1]}
              stroke={idx === 0 ? "var(--c-farmer)" : "#1a6666"}
              strokeWidth={2.2}
              strokeLinecap="round"
            />
          );
        })}

        {/* Waypoints — completed ports carry a soft pulse ring */}
        {projected.map((pt) => {
          const isAnchor = pt.role === "ORIGIN_PROVINCE" || pt.role === "ROASTERY_VAULT";
          return (
            <g key={pt.code}>
              {pt.completed && (
                <circle
                  cx={pt.xy[0]}
                  cy={pt.xy[1]}
                  r={8}
                  fill={`url(#${gradIdPulse})`}
                />
              )}
              <circle
                cx={pt.xy[0]}
                cy={pt.xy[1]}
                r={isAnchor ? 3.6 : 2.6}
                fill={
                  pt.role === "ORIGIN_PROVINCE"
                    ? "var(--c-farmer)"
                    : pt.completed
                      ? "#1a6666"
                      : "var(--slate)"
                }
                stroke="#F1F2EA"
                strokeWidth={0.9}
              />
            </g>
          );
        })}

        {/* Animated vessel — slides along the completed polyline */}
        <g transform={`translate(${animVx.toFixed(1)}, ${animVy.toFixed(1)})`}>
          <circle r={5.5} fill="rgba(140, 47, 34, 0.18)" />
          <polygon
            points="0,-5 5,0 0,5 -5,0"
            fill="var(--oxblood)"
            stroke="#F1F2EA"
            strokeWidth={1}
          />
        </g>
      </svg>
      </div>
      <div className="flex items-center justify-between font-mono text-[9px] text-slate">
        <span className="truncate">{journey.vesselName}</span>
        <span className="tabular-nums text-ink">
          {journey.voyageProgressPct}% SEA LEG{showHoverOsm ? " · LIVE OSM" : ""}
        </span>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Public component                                                           */
/* -------------------------------------------------------------------------- */

export default function LotJourneyPathMap({
  lotCode,
  targets,
  variant = "full",
  accent = "var(--c-steward)",
  backgroundMode = "osm",
  portEvents = [],
  laneOverlays = [],
  controlTowerAlerts,
  controlTowerPortArrivals,
  controlTowerMapOptions,
}: LotJourneyPathMapProps) {
  const journey: LotJourneyRoute = useMemo(
    () => resolveLotShippingJourney(lotCode, targets),
    [lotCode, targets]
  );

  // Merge explicit overlays with live control-tower records mapped onto this
  // journey's waypoints. Alerts for ports this journey doesn't touch are
  // dropped by the adapter — no external geocoding.
  const effectivePortEvents = useMemo<JourneyOverlayPortEvent[]>(() => {
    if (
      portEvents.length === 0 &&
      (!controlTowerAlerts || controlTowerAlerts.length === 0) &&
      (!controlTowerPortArrivals || controlTowerPortArrivals.length === 0)
    ) {
      return portEvents;
    }
    const alertOverlays = controlTowerAlerts
      ? mapControlTowerAlertsToJourneyOverlays(journey, controlTowerAlerts, controlTowerMapOptions)
      : [];
    const arrivalOverlays = controlTowerPortArrivals
      ? mapPortArrivalLogToJourneyOverlays(journey, controlTowerPortArrivals, controlTowerMapOptions)
      : [];
    // Dedupe by UN/LOCODE + severity so an alert and an arrival at the same
    // port at the same tier collapse into one halo.
    const seen = new Set<string>();
    const merged: JourneyOverlayPortEvent[] = [];
    for (const ev of [...portEvents, ...alertOverlays, ...arrivalOverlays]) {
      const key = `${ev.unlocode.toUpperCase()}::${ev.severity}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(ev);
    }
    return merged;
  }, [portEvents, controlTowerAlerts, controlTowerPortArrivals, controlTowerMapOptions, journey]);

  // If the OSM base map cannot initialize (no WebGL, style fetch fails), flip
  // to the SVG archival rendering for this instance only.
  const [osmUnavailable, setOsmUnavailable] = useState(false);
  const effectiveBackground: "osm" | "archival" =
    backgroundMode === "archival" || osmUnavailable ? "archival" : "osm";

  if (variant === "compact") {
    return <JourneyCompactStrip journey={journey} />;
  }

  return (
    <div className="border border-[var(--hairline)] bg-burlap-card p-4 space-y-3" data-testid="lot-journey-path-map">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--hairline)] pb-2.5">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: accent }}>
            ORIGIN-TO-PORT JOURNEY PATH ·{" "}
            {effectiveBackground === "osm"
              ? "MAPLIBRE/OSM ZERO-PII CORRIDOR"
              : "ARCHIVAL CARTOGRAPHIC FALLBACK"}
          </p>
          <h3 className="font-display text-lg text-ink">
            Lot {journey.lotCode}: {journey.regionLabel} →{" "}
            {journey.waypoints[journey.waypoints.length - 1]?.label}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
          <span className="border border-[var(--hairline)] bg-fabric-deep px-2 py-0.5 text-ink">
            BOX: <strong>{journey.iso6346}</strong>
          </span>
          <span className="border border-[var(--status-verified)] bg-fabric-deep px-2 py-0.5 text-[var(--status-verified)]">
            {journey.milestoneStatus.replace(/_/g, " ")} ({journey.voyageProgressPct}%)
          </span>
        </div>
      </div>

      {/* Base map: OpenStreetMap via MapLibre when available; archival SVG silhouette otherwise. */}
      <div className="relative overflow-hidden border border-[var(--hairline)] bg-[#EAECE2]">
        {effectiveBackground === "osm" ? (
          <JourneyOsmBaseMap
            journey={journey}
            portEvents={effectivePortEvents}
            laneOverlays={laneOverlays}
            onUnavailable={() => setOsmUnavailable(true)}
          />
        ) : (
          <JourneyArchivalBaseMap journey={journey} portEvents={effectivePortEvents} />
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] bg-fabric-deep px-3 py-1.5 font-mono text-[10px] text-slate">
          <span className="inline-flex items-center gap-1.5">
            <MapPin size={11} className="text-[var(--c-farmer)]" />
            <span>
              Origin: <strong className="text-ink">{journey.regionLabel}</strong>
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Ship size={11} className="text-[var(--oxblood)]" />
            <span>
              Sample position:{" "}
              <strong className="text-ink">
                {journey.vesselPosition.lat.toFixed(2)}°, {journey.vesselPosition.lng.toFixed(2)}°
              </strong>{" "}
              · {journey.vesselPosition.speedKnots} kn
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Compass size={11} className="text-[var(--c-steward)]" />
            <span>
              IMO {journey.imoNumber} · MMSI {journey.mmsiNumber}
            </span>
          </span>
        </div>
      </div>

      {/* Step-by-step Journey Checkpoints */}
      <div className="grid gap-1.5 font-mono text-[10px] sm:grid-cols-2 lg:grid-cols-3">
        {journey.waypoints.map((wp) => (
          <div
            key={wp.code}
            className="flex items-center justify-between gap-2 border border-[var(--hairline)] bg-fabric-deep px-2.5 py-1.5"
          >
            <div className="min-w-0">
              <div className="truncate font-semibold text-ink">{wp.label}</div>
              <div className="text-[9px] text-slate">
                {wp.lat.toFixed(2)}°, {wp.lng.toFixed(2)}°
              </div>
            </div>
            <span
              className={`shrink-0 inline-flex items-center gap-1 ${
                wp.completed ? "text-[var(--status-verified)]" : "text-slate"
              }`}
            >
              {wp.completed ? "✓" : <Anchor size={10} />}
              {wp.completed ? "LOGGED" : "NEXT"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
