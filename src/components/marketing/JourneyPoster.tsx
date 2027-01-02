/**
 * JourneyPoster — Phase 3 of docs/map-surfaces-concept.md
 *
 * A pure SVG poster (portrait, 800×1000) that condenses a lot's shipping
 * journey into a single print-ready asset for Marketing Studio Pro. Zero-PII:
 * the poster never shows a farmer's displayName, phone, ID, wallet, or raw
 * farm GPS. It shows only the public lot code, region label, species, harvest
 * window, cup score, container ISO 6346, vessel name, origin and destination
 * port UN/LOCODEs, the roastery vault, and a QR code back to the shareable
 * provenance page.
 *
 * Rendered identically in:
 *   - The Marketing Studio Pro "Journey Poster" tab (with download buttons).
 *   - The public /share/lot/:code page (as the hero).
 *   - Any future consumer of serializeToString() that needs a standalone SVG
 *     file.
 *
 * The component takes a pre-resolved journey plus optional lot metadata and a
 * QR data URL — keeping I/O out of the renderer so both download paths and
 * SSR render deterministically.
 */
import type { CSSProperties } from "react";
import type { LotJourneyRoute } from "../../../packages/domain/src/index.ts";

export interface JourneyPosterMeta {
  /**
   * Farm or cooperative label (public). Prefer a MapPin.name or a generic
   * region label; NEVER an individual farmer's displayName.
   */
  originLabel?: string;
  species?: string;
  process?: string;
  altitude?: string;
  harvestWindow?: string;
  /** Cup-score center value, e.g. 84.5. */
  cupScore?: number;
  /**
   * Optional data-URL QR code for the public share link. When omitted the
   * poster shows a placeholder rectangle (still prints cleanly).
   */
  qrDataUrl?: string;
}

export interface JourneyPosterProps {
  journey: LotJourneyRoute;
  meta?: JourneyPosterMeta;
  /** Rendered preview size. Defaults to "fit" (width 100%, aspect 4/5). */
  display?: "fit" | "print";
  style?: CSSProperties;
  className?: string;
  /**
   * The string that appears as the "published on" date in the footer. Defaults
   * to today in YYYY-MM-DD. Accept an explicit value so tests and exports can
   * pin it.
   */
  publishedIso?: string;
}

const W = 800;
const H = 1000;

function projectLngLat(lng: number, lat: number, box: { x: number; y: number; w: number; h: number }) {
  // Simple equirectangular projection into the supplied bounding box.
  const x = box.x + ((lng + 180) / 360) * box.w;
  const y = box.y + (1 - (lat + 90) / 180) * box.h;
  return { x, y };
}

function todayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/**
 * Render the poster. The returned <svg> has an explicit xmlns attribute and
 * uses only inline paint values, so serializeToString() yields a standalone
 * file that opens in any SVG viewer or converts cleanly to PNG via
 * drawImage() on a canvas.
 */
export function JourneyPoster({
  journey,
  meta,
  display = "fit",
  style,
  className,
  publishedIso,
}: JourneyPosterProps) {
  const j = journey;
  const destPort = j.waypoints.find((w) => w.role === "DEST_PORT");
  const vault = j.waypoints.find((w) => w.role === "ROASTERY_VAULT");
  const origin = j.waypoints[0];

  const mapBox = { x: 48, y: 260, w: W - 96, h: 340 };
  const pts = j.waypoints.map((w) => projectLngLat(w.lng, w.lat, mapBox));
  const vesselPt = projectLngLat(j.vesselPosition.lng, j.vesselPosition.lat, mapBox);
  const polyline = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const progress = Math.max(0, Math.min(100, j.voyageProgressPct));
  const published = publishedIso ?? todayIso();

  const containerStyle: CSSProperties =
    display === "print"
      ? { width: `${W}px`, height: `${H}px`, ...style }
      : { width: "100%", height: "auto", aspectRatio: `${W} / ${H}`, ...style };

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${W} ${H}`}
      className={className}
      style={containerStyle}
      role="img"
      aria-label={`Journey brief poster for lot ${j.lotCode}: ${j.regionLabel} to ${
        vault?.label ?? destPort?.label ?? "destination"
      }, ${progress}% of sea leg complete`}
      data-testid="journey-poster-svg"
    >
      <defs>
        <linearGradient id={`poster-sea-${j.lotCode}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0b1220" />
          <stop offset="100%" stopColor="#1a2a44" />
        </linearGradient>
        <radialGradient id={`poster-origin-halo-${j.lotCode}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#a67c3a" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#a67c3a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`poster-vessel-halo-${j.lotCode}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#8c2f22" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#8c2f22" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Parchment backdrop */}
      <rect x="0" y="0" width={W} height={H} fill="#F1F2EA" />
      <rect x="32" y="32" width={W - 64} height={H - 64} fill="none" stroke="#1B1C1F" strokeWidth="1.5" />

      {/* Header: AUCTUM wordmark + "JOURNEY BRIEF" */}
      <text
        x="48"
        y="88"
        fontFamily="ui-serif, Georgia, serif"
        fontSize="36"
        fontWeight="700"
        fill="#1B1C1F"
        letterSpacing="3"
      >
        AUCTUM
      </text>
      <text
        x="48"
        y="118"
        fontFamily="ui-monospace, SFMono-Regular, monospace"
        fontSize="11"
        fill="#536056"
        letterSpacing="2.5"
      >
        JOURNEY BRIEF · ZERO-PII · CHAIN-VERIFIED
      </text>

      {/* Right header: lot code + container */}
      <text
        x={W - 48}
        y="88"
        textAnchor="end"
        fontFamily="ui-monospace, SFMono-Regular, monospace"
        fontSize="22"
        fontWeight="700"
        fill="#1B1C1F"
        letterSpacing="1.5"
      >
        LOT {j.lotCode}
      </text>
      <text
        x={W - 48}
        y="114"
        textAnchor="end"
        fontFamily="ui-monospace, SFMono-Regular, monospace"
        fontSize="11"
        fill="#536056"
        letterSpacing="2"
      >
        {j.iso6346}
      </text>

      <line x1="48" y1="140" x2={W - 48} y2="140" stroke="#1B1C1F" strokeWidth="0.75" />

      {/* Title block: region + origin label */}
      <text
        x="48"
        y="190"
        fontFamily="ui-serif, Georgia, serif"
        fontSize="30"
        fontWeight="700"
        fill="#1B1C1F"
      >
        {j.regionLabel}
      </text>
      {meta?.originLabel && (
        <text
          x="48"
          y="220"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
          fontSize="14"
          fill="#536056"
        >
          {meta.originLabel}
        </text>
      )}

      {/* Map region */}
      <rect
        x={mapBox.x}
        y={mapBox.y}
        width={mapBox.w}
        height={mapBox.h}
        fill={`url(#poster-sea-${j.lotCode})`}
      />
      {/* Origin halo */}
      <circle cx={pts[0]?.x ?? 0} cy={pts[0]?.y ?? 0} r="32" fill={`url(#poster-origin-halo-${j.lotCode})`} />
      {/* Route dashed (full) then solid (completed portion approximated by progress) */}
      <polyline
        points={polyline}
        fill="none"
        stroke="#8fb4ab"
        strokeWidth="1.5"
        strokeDasharray="6,4"
        strokeLinecap="round"
      />
      <polyline
        points={polyline}
        fill="none"
        stroke="#1a6666"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeDasharray={`${(progress / 100) * 800} 9999`}
      />
      {/* Waypoints */}
      {j.waypoints.map((wp, i) => {
        const p = pts[i]!;
        const r = wp.role === "ORIGIN_PROVINCE" || wp.role === "DEST_PORT" || wp.role === "ROASTERY_VAULT" ? 6 : 4;
        const color =
          wp.role === "ORIGIN_PROVINCE"
            ? "#a67c3a"
            : wp.role === "DEST_PORT"
              ? "#8c2f22"
              : wp.role === "ROASTERY_VAULT"
                ? "#315c26"
                : wp.completed
                  ? "#1a6666"
                  : "#536056";
        return (
          <g key={`${wp.code}-${i}`}>
            <circle cx={p.x} cy={p.y} r={r} fill={color} stroke="#F1F2EA" strokeWidth="1.5" />
            {(wp.role === "ORIGIN_PROVINCE" || wp.role === "DEST_PORT" || wp.role === "ROASTERY_VAULT") && (
              <text
                x={p.x}
                y={p.y - 12}
                textAnchor="middle"
                fontFamily="ui-monospace, SFMono-Regular, monospace"
                fontSize="10"
                fontWeight="700"
                fill="#F1F2EA"
                letterSpacing="1"
              >
                {wp.code}
              </text>
            )}
          </g>
        );
      })}
      {/* Vessel */}
      <circle cx={vesselPt.x} cy={vesselPt.y} r="18" fill={`url(#poster-vessel-halo-${j.lotCode})`} />
      <circle cx={vesselPt.x} cy={vesselPt.y} r="5" fill="#8c2f22" stroke="#F1F2EA" strokeWidth="1.5" />

      {/* Progress bar */}
      <rect x="48" y="640" width={W - 96} height="6" fill="#E3E3DB" />
      <rect x="48" y="640" width={((W - 96) * progress) / 100} height="6" fill="#1a6666" />
      <text
        x="48"
        y="670"
        fontFamily="ui-monospace, SFMono-Regular, monospace"
        fontSize="11"
        fill="#1B1C1F"
        letterSpacing="1"
      >
        {origin?.code ?? "ORIGIN"} → {destPort?.code ?? "PORT"} → {vault?.code ?? "VAULT"}
      </text>
      <text
        x={W - 48}
        y="670"
        textAnchor="end"
        fontFamily="ui-monospace, SFMono-Regular, monospace"
        fontSize="11"
        fontWeight="700"
        fill="#1B1C1F"
        letterSpacing="1"
      >
        {progress}% SEA LEG · {j.milestoneStatus.replace(/_/g, " ")}
      </text>

      {/* Metadata grid */}
      <g transform="translate(48, 720)">
        <MetaPair label="SPECIES" value={meta?.species} />
        <MetaPair label="PROCESS" value={meta?.process} offsetX={240} />
        <MetaPair label="ALTITUDE" value={meta?.altitude} offsetX={480} />
        <MetaPair label="HARVEST" value={meta?.harvestWindow} offsetY={60} />
        <MetaPair
          label="CUP SCORE"
          value={meta?.cupScore != null ? meta.cupScore.toFixed(2) : undefined}
          offsetY={60}
          offsetX={240}
        />
        <MetaPair label="VESSEL" value={j.vesselName} offsetY={60} offsetX={480} />
      </g>

      {/* QR + verification strip */}
      <rect x="48" y="870" width={W - 96} height="82" fill="none" stroke="#1B1C1F" strokeWidth="0.75" />
      {meta?.qrDataUrl ? (
        <image
          href={meta.qrDataUrl}
          x="60"
          y="882"
          width="58"
          height="58"
          preserveAspectRatio="xMidYMid meet"
        />
      ) : (
        <rect x="60" y="882" width="58" height="58" fill="#E3E3DB" />
      )}
      <text
        x="134"
        y="902"
        fontFamily="ui-monospace, SFMono-Regular, monospace"
        fontSize="10"
        fontWeight="700"
        fill="#1B1C1F"
        letterSpacing="1.5"
      >
        VERIFIED ORIGIN · MAPPED PLOTS
      </text>
      <text
        x="134"
        y="920"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
        fontSize="10"
        fill="#536056"
      >
        Scan to open /share/lot/{j.lotCode} · chain-verified provenance
      </text>
      <text
        x="134"
        y="936"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
        fontSize="10"
        fill="#536056"
      >
        EU TRACES-NT / EUDR aware · zero PII · no farmer name or wallet disclosed
      </text>

      {/* Footer */}
      <text
        x="48"
        y={H - 22}
        fontFamily="ui-monospace, SFMono-Regular, monospace"
        fontSize="9"
        fill="#536056"
        letterSpacing="1.5"
      >
        AUCTUM.COFFEE · PUBLISHED {published}
      </text>
      <text
        x={W - 48}
        y={H - 22}
        textAnchor="end"
        fontFamily="ui-monospace, SFMono-Regular, monospace"
        fontSize="9"
        fill="#536056"
        letterSpacing="1.5"
      >
        LOT {j.lotCode} · {j.iso6346}
      </text>
    </svg>
  );
}

function MetaPair({
  label,
  value,
  offsetX = 0,
  offsetY = 0,
}: {
  label: string;
  value: string | undefined;
  offsetX?: number;
  offsetY?: number;
}) {
  return (
    <g transform={`translate(${offsetX}, ${offsetY})`}>
      <text
        fontFamily="ui-monospace, SFMono-Regular, monospace"
        fontSize="9"
        fill="#536056"
        letterSpacing="1.5"
      >
        {label}
      </text>
      <text
        y="22"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
        fontSize="15"
        fontWeight="600"
        fill="#1B1C1F"
      >
        {value ?? "—"}
      </text>
    </g>
  );
}

export default JourneyPoster;
