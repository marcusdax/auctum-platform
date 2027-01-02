import { useMemo } from "react";
import { Anchor, Compass, MapPin, Ship } from "lucide-react";
import {
  resolveLotShippingJourney,
  type LotJourneyRoute,
  type VesselTrackingTarget,
} from "../../../packages/domain/src/index.ts";

interface LotJourneyPathMapProps {
  lotCode: string;
  targets?: VesselTrackingTarget[];
  variant?: "full" | "compact";
  accent?: string;
}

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

function projectPoint(lat: number, lng: number, bounds: { minLng: number; maxLng: number; minLat: number; maxLat: number }, W: number, H: number, pad = 28): [number, number] {
  const xSpan = Math.max(8, bounds.maxLng - bounds.minLng);
  const ySpan = Math.max(6, bounds.maxLat - bounds.minLat);
  const x = pad + ((lng - bounds.minLng) / xSpan) * (W - pad * 2);
  const y = pad + ((bounds.maxLat - lat) / ySpan) * (H - pad * 2);
  return [x, y];
}

export default function LotJourneyPathMap({
  lotCode,
  targets,
  variant = "full",
  accent = "var(--c-steward)",
}: LotJourneyPathMapProps) {
  const journey: LotJourneyRoute = useMemo(
    () => resolveLotShippingJourney(lotCode, targets),
    [lotCode, targets]
  );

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

  if (variant === "compact") {
    const W = 320;
    const H = 64;
    const projected = journey.waypoints.map((w) => ({
      ...w,
      xy: projectPoint(w.lat, w.lng, bounds, W, H, 16),
    }));
    const [vx, vy] = projectPoint(
      journey.vesselPosition.lat,
      journey.vesselPosition.lng,
      bounds,
      W,
      H,
      16
    );
    const dAll = projected.map((p, i) => `${i === 0 ? "M" : "L"}${p.xy[0].toFixed(1)},${p.xy[1].toFixed(1)}`).join(" ");

    return (
      <div className="border-t border-[var(--hairline)] bg-[var(--parchment-deep)] px-3 py-2 pointer-events-none">
        <div className="flex items-center justify-between gap-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
          <span className="truncate">
            PATH: {journey.waypoints[0]?.code} → {journey.waypoints[1]?.code} → {journey.waypoints[journey.waypoints.length - 2]?.code}
          </span>
          <span className="shrink-0 font-semibold text-ink">{journey.iso6346}</span>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 h-14 w-full" aria-hidden="true">
          <path d={dAll} fill="none" stroke="rgba(23,35,29,0.22)" strokeWidth={1.5} strokeDasharray="3 3" />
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
                strokeWidth={2}
              />
            );
          })}
          {projected.map((pt) => (
            <circle
              key={pt.code}
              cx={pt.xy[0]}
              cy={pt.xy[1]}
              r={pt.role === "ORIGIN_PROVINCE" || pt.role === "ROASTERY_VAULT" ? 3.5 : 2.5}
              fill={pt.role === "ORIGIN_PROVINCE" ? "var(--c-farmer)" : pt.completed ? "#1a6666" : "var(--slate)"}
            />
          ))}
          <g transform={`translate(${vx.toFixed(1)}, ${vy.toFixed(1)})`}>
            <polygon points="0,-5 5,0 0,5 -5,0" fill="var(--oxblood)" stroke="#F1F2EA" strokeWidth={1} />
          </g>
        </svg>
        <div className="flex items-center justify-between font-mono text-[9px] text-slate">
          <span className="truncate">{journey.vesselName}</span>
          <span className="tabular-nums text-ink">{journey.voyageProgressPct}% SEA LEG</span>
        </div>
      </div>
    );
  }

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

  // Transform coastline ribbon coordinates smoothly to active bounding box
  const projectedCoastPaths = WORLD_COAST_PATHS.map((d) =>
    d.replace(/([ML])(\d+),(\d+)/g, (_m, cmd: string, sx: string, sy: string) => {
      const [px, py] = worldScale(Number(sx), Number(sy));
      return `${cmd}${px.toFixed(1)},${py.toFixed(1)}`;
    })
  );

  return (
    <div className="border border-[var(--hairline)] bg-burlap-card p-4 space-y-3" data-testid="lot-journey-path-map">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--hairline)] pb-2.5">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: accent }}>
            ORIGIN-TO-PORT JOURNEY PATH · MAPLIBRE/OSM ZERO-PII CORRIDOR
          </p>
          <h3 className="font-display text-lg text-ink">
            Lot {journey.lotCode}: {journey.regionLabel} → {journey.waypoints[journey.waypoints.length - 1]?.label}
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

      {/* Archival Cartographic SVG Route Canvas */}
      <div className="relative overflow-hidden border border-[var(--hairline)] bg-[#EAECE2]">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-[220px] w-full sm:h-[250px]"
          role="img"
          aria-label={`Shipping journey map for lot ${journey.lotCode} from ${journey.regionLabel}`}
        >
          {/* Graticule lines */}
          {[0.2, 0.4, 0.6, 0.8].map((t) => (
            <g key={t}>
              <line x1={0} y1={H * t} x2={W} y2={H * t} stroke="rgba(23,35,29,0.08)" strokeDasharray="2 4" />
              <line x1={W * t} y1={0} x2={W * t} y2={H} stroke="rgba(23,35,29,0.08)" strokeDasharray="2 4" />
            </g>
          ))}

          {/* Coastline landmasses */}
          {projectedCoastPaths.map((d, idx) => (
            <path
              key={idx}
              d={d}
              fill="rgba(167, 174, 158, 0.25)"
              stroke="rgba(83, 96, 86, 0.28)"
              strokeWidth={1}
            />
          ))}

          {/* Full corridor trajectory */}
          <path
            d={projected.map((p, i) => `${i === 0 ? "M" : "L"}${p.xy[0].toFixed(1)},${p.xy[1].toFixed(1)}`).join(" ")}
            fill="none"
            stroke="rgba(26, 102, 102, 0.35)"
            strokeWidth={2}
            strokeDasharray="6 4"
          />

          {/* Completed origin inland + maritime path */}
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

          {/* Waypoint nodes & labels */}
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

          {/* Live Vessel AIS Marker */}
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

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] bg-fabric-deep px-3 py-1.5 font-mono text-[10px] text-slate">
          <span className="inline-flex items-center gap-1.5">
            <MapPin size={11} className="text-[var(--c-farmer)]" />
            <span>Origin: <strong className="text-ink">{journey.regionLabel}</strong></span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Ship size={11} className="text-[var(--oxblood)]" />
            <span>
              Sample position: <strong className="text-ink">{journey.vesselPosition.lat.toFixed(2)}°, {journey.vesselPosition.lng.toFixed(2)}°</strong> ·{" "}
              {journey.vesselPosition.speedKnots} kn
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Compass size={11} className="text-[var(--c-steward)]" />
            <span>IMO {journey.imoNumber} · MMSI {journey.mmsiNumber}</span>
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
