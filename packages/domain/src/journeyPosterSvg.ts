/**
 * AUCTUM Journey Poster — pure SVG string builder.
 *
 * Shared by:
 *   - The Cloudflare Worker's /og/lot/:code.svg route (server-side OG image).
 *   - The static-content tests (zero-PII enforcement + deterministic output).
 *
 * The React component at src/components/marketing/JourneyPoster.tsx renders
 * the same design as JSX. Keep the two in visual sync when changing the
 * layout — the React version is used for the in-app preview and for
 * SVG/PNG downloads; this string version is used wherever we need a
 * standalone file (OG image, cached asset, Node script).
 *
 * Zero-PII — House Rule #7. The builder accepts only a resolved journey and
 * a whitelisted meta object. It never reads farmer displayName, phone,
 * national ID, wallet, or raw farm GPS. The scripts/journeyPosterSvg.test.ts
 * suite enforces that statically.
 */
import type { LotJourneyRoute } from "./maritimeTracking.ts";

export interface JourneyPosterSvgMeta {
  /** Farm or cooperative label (public). Never a farmer's personal name. */
  originLabel?: string;
  species?: string;
  process?: string;
  altitude?: string;
  harvestWindow?: string;
  cupScore?: number;
  /**
   * Optional data-URL QR code for the public share link. When omitted the
   * poster shows a placeholder rectangle.
   */
  qrDataUrl?: string;
}

export interface JourneyPosterSvgOptions {
  meta?: JourneyPosterSvgMeta;
  /**
   * "Published on" footer value. Accept explicit so server renders are
   * deterministic across requests (and tests pin it).
   */
  publishedIso?: string;
}

const W = 800;
const H = 1000;

// A tiny set of SVG-safe escapes; the only hostile input here is the lot
// code and region label from a deterministic resolver. Still, belt & braces.
function xmlEscape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function projectLngLat(
  lng: number,
  lat: number,
  box: { x: number; y: number; w: number; h: number }
): { x: number; y: number } {
  const x = box.x + ((lng + 180) / 360) * box.w;
  const y = box.y + (1 - (lat + 90) / 180) * box.h;
  return { x, y };
}

function todayIsoUtc(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function buildJourneyPosterSvg(
  journey: LotJourneyRoute,
  options: JourneyPosterSvgOptions = {}
): string {
  const { meta = {}, publishedIso } = options;
  const j = journey;
  const destPort = j.waypoints.find((w) => w.role === "DEST_PORT");
  const vault = j.waypoints.find((w) => w.role === "ROASTERY_VAULT");
  const origin = j.waypoints[0];

  const mapBox = { x: 48, y: 260, w: W - 96, h: 340 };
  const pts = j.waypoints.map((w) => projectLngLat(w.lng, w.lat, mapBox));
  const vesselPt = projectLngLat(j.vesselPosition.lng, j.vesselPosition.lat, mapBox);
  const polyline = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const progress = Math.max(0, Math.min(100, j.voyageProgressPct));
  const published = publishedIso ?? todayIsoUtc();

  const esc = xmlEscape;
  const lotCode = esc(j.lotCode);

  const waypoints = j.waypoints
    .map((wp, i) => {
      const p = pts[i]!;
      const isAnchor =
        wp.role === "ORIGIN_PROVINCE" ||
        wp.role === "DEST_PORT" ||
        wp.role === "ROASTERY_VAULT";
      const r = isAnchor ? 6 : 4;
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
      const label = isAnchor
        ? `<text x="${p.x}" y="${p.y - 12}" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, monospace" font-size="10" font-weight="700" fill="#F1F2EA" letter-spacing="1">${esc(wp.code)}</text>`
        : "";
      return `<circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${color}" stroke="#F1F2EA" stroke-width="1.5"/>${label}`;
    })
    .join("");

  const qrBlock = meta.qrDataUrl
    ? `<image href="${meta.qrDataUrl}" x="60" y="882" width="58" height="58" preserveAspectRatio="xMidYMid meet"/>`
    : `<rect x="60" y="882" width="58" height="58" fill="#E3E3DB"/>`;

  const metaPair = (label: string, value: string | undefined, dx: number, dy: number) => {
    const v = value && value.length > 0 ? esc(value) : "—";
    return `<g transform="translate(${dx}, ${dy})"><text font-family="ui-monospace, SFMono-Regular, monospace" font-size="9" fill="#536056" letter-spacing="1.5">${esc(label)}</text><text y="22" font-family="ui-sans-serif, system-ui, sans-serif" font-size="15" font-weight="600" fill="#1B1C1F">${v}</text></g>`;
  };

  const metaBlock = [
    metaPair("SPECIES", meta.species, 0, 0),
    metaPair("PROCESS", meta.process, 240, 0),
    metaPair("ALTITUDE", meta.altitude, 480, 0),
    metaPair("HARVEST", meta.harvestWindow, 0, 60),
    metaPair(
      "CUP SCORE",
      meta.cupScore != null ? meta.cupScore.toFixed(2) : undefined,
      240,
      60
    ),
    metaPair("VESSEL", j.vesselName, 480, 60),
  ].join("");

  const accessibleLabel = esc(
    `Journey brief poster for lot ${j.lotCode}: ${j.regionLabel} to ${
      vault?.label ?? destPort?.label ?? "destination"
    }, ${progress}% of sea leg complete`
  );

  const originLabelLine =
    meta.originLabel && meta.originLabel.length > 0
      ? `<text x="48" y="220" font-family="ui-sans-serif, system-ui, sans-serif" font-size="14" fill="#536056">${esc(meta.originLabel)}</text>`
      : "";

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${accessibleLabel}">` +
    `<defs>` +
    `<linearGradient id="poster-sea-${lotCode}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0b1220"/><stop offset="100%" stop-color="#1a2a44"/></linearGradient>` +
    `<radialGradient id="poster-origin-halo-${lotCode}" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#a67c3a" stop-opacity="0.38"/><stop offset="100%" stop-color="#a67c3a" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="poster-vessel-halo-${lotCode}" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#8c2f22" stop-opacity="0.45"/><stop offset="100%" stop-color="#8c2f22" stop-opacity="0"/></radialGradient>` +
    `</defs>` +
    `<rect x="0" y="0" width="${W}" height="${H}" fill="#F1F2EA"/>` +
    `<rect x="32" y="32" width="${W - 64}" height="${H - 64}" fill="none" stroke="#1B1C1F" stroke-width="1.5"/>` +
    // Header
    `<text x="48" y="88" font-family="ui-serif, Georgia, serif" font-size="36" font-weight="700" fill="#1B1C1F" letter-spacing="3">AUCTUM</text>` +
    `<text x="48" y="118" font-family="ui-monospace, SFMono-Regular, monospace" font-size="11" fill="#536056" letter-spacing="2.5">JOURNEY BRIEF · ZERO-PII · CHAIN-VERIFIED</text>` +
    `<text x="${W - 48}" y="88" text-anchor="end" font-family="ui-monospace, SFMono-Regular, monospace" font-size="22" font-weight="700" fill="#1B1C1F" letter-spacing="1.5">LOT ${lotCode}</text>` +
    `<text x="${W - 48}" y="114" text-anchor="end" font-family="ui-monospace, SFMono-Regular, monospace" font-size="11" fill="#536056" letter-spacing="2">${esc(j.iso6346)}</text>` +
    `<line x1="48" y1="140" x2="${W - 48}" y2="140" stroke="#1B1C1F" stroke-width="0.75"/>` +
    // Title
    `<text x="48" y="190" font-family="ui-serif, Georgia, serif" font-size="30" font-weight="700" fill="#1B1C1F">${esc(j.regionLabel)}</text>` +
    originLabelLine +
    // Map
    `<rect x="${mapBox.x}" y="${mapBox.y}" width="${mapBox.w}" height="${mapBox.h}" fill="url(#poster-sea-${lotCode})"/>` +
    `<circle cx="${pts[0]?.x ?? 0}" cy="${pts[0]?.y ?? 0}" r="32" fill="url(#poster-origin-halo-${lotCode})"/>` +
    `<polyline points="${polyline}" fill="none" stroke="#8fb4ab" stroke-width="1.5" stroke-dasharray="6,4" stroke-linecap="round"/>` +
    `<polyline points="${polyline}" fill="none" stroke="#1a6666" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="${((progress / 100) * 800).toFixed(0)} 9999"/>` +
    waypoints +
    `<circle cx="${vesselPt.x}" cy="${vesselPt.y}" r="18" fill="url(#poster-vessel-halo-${lotCode})"/>` +
    `<circle cx="${vesselPt.x}" cy="${vesselPt.y}" r="5" fill="#8c2f22" stroke="#F1F2EA" stroke-width="1.5"/>` +
    // Progress bar
    `<rect x="48" y="640" width="${W - 96}" height="6" fill="#E3E3DB"/>` +
    `<rect x="48" y="640" width="${(((W - 96) * progress) / 100).toFixed(1)}" height="6" fill="#1a6666"/>` +
    `<text x="48" y="670" font-family="ui-monospace, SFMono-Regular, monospace" font-size="11" fill="#1B1C1F" letter-spacing="1">${esc(origin?.code ?? "ORIGIN")} → ${esc(destPort?.code ?? "PORT")} → ${esc(vault?.code ?? "VAULT")}</text>` +
    `<text x="${W - 48}" y="670" text-anchor="end" font-family="ui-monospace, SFMono-Regular, monospace" font-size="11" font-weight="700" fill="#1B1C1F" letter-spacing="1">${progress}% SEA LEG · ${esc(j.milestoneStatus.replace(/_/g, " "))}</text>` +
    // Meta grid
    `<g transform="translate(48, 720)">${metaBlock}</g>` +
    // QR strip
    `<rect x="48" y="870" width="${W - 96}" height="82" fill="none" stroke="#1B1C1F" stroke-width="0.75"/>` +
    qrBlock +
    `<text x="134" y="902" font-family="ui-monospace, SFMono-Regular, monospace" font-size="10" font-weight="700" fill="#1B1C1F" letter-spacing="1.5">VERIFIED ORIGIN · MAPPED PLOTS</text>` +
    `<text x="134" y="920" font-family="ui-sans-serif, system-ui, sans-serif" font-size="10" fill="#536056">Scan to open /share/lot/${lotCode} · chain-verified provenance</text>` +
    `<text x="134" y="936" font-family="ui-sans-serif, system-ui, sans-serif" font-size="10" fill="#536056">EU TRACES-NT / EUDR aware · zero PII · no farmer name or wallet disclosed</text>` +
    // Footer
    `<text x="48" y="${H - 22}" font-family="ui-monospace, SFMono-Regular, monospace" font-size="9" fill="#536056" letter-spacing="1.5">AUCTUM.COFFEE · PUBLISHED ${esc(published)}</text>` +
    `<text x="${W - 48}" y="${H - 22}" text-anchor="end" font-family="ui-monospace, SFMono-Regular, monospace" font-size="9" fill="#536056" letter-spacing="1.5">LOT ${lotCode} · ${esc(j.iso6346)}</text>` +
    `</svg>`
  );
}
