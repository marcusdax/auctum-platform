/**
 * Pure EUDR & EU AI Act Art. 12 helpers (shared by UI tools and unit-tested in scripts/eudrAiAct.test.ts).
 */

export type AttestationStatus = "pending_check" | "valid" | "expiring" | "missing" | "rejected";
export type BlendComponentStatus = AttestationStatus | "unchecked";

export interface PlotValidationResult {
  valid: boolean;
  format: "point-array" | "geojson" | "invalid";
  vertexCount: number;
  closedRing: boolean;
  error?: string;
}

/** Deterministic FNV-1a 32-bit hex digest (sync fallback when SubtleCrypto is unavailable). */
export function fnv32Hex(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** SHA-256 hex digest using Web Crypto (falls back to FNV-1a when SubtleCrypto is unavailable). */
export async function sha256Hex(input: string): Promise<string> {
  try {
    if (typeof crypto !== "undefined" && crypto.subtle) {
      const data = new TextEncoder().encode(input);
      const buf = await crypto.subtle.digest("SHA-256", data);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
  } catch {
    /* fall through */
  }
  return `${fnv32Hex(input)}${fnv32Hex(`sha:${input}`)}`;
}

/** Compute the next link hash in a lot provenance event chain. */
export async function computeProvenanceHash(
  lotId: string,
  eventType: string,
  occurredAt: string,
  prevHash: string | null,
): Promise<string> {
  const payload = `${lotId}|${eventType}|${occurredAt}|${prevHash ?? "GENESIS"}`;
  return sha256Hex(payload);
}

/** Statuses that block a blend from EU export under EUDR Art. 4. */
export function blocksEudrExport(status: BlendComponentStatus): boolean {
  return status !== "valid" && status !== "expiring";
}

/** Evaluate a list of blend component statuses: export is blocked if any component is not cleared. */
export function evaluateBlendExport(statuses: BlendComponentStatus[]): {
  cleared: boolean;
  blockedCount: number;
  expiringCount: number;
} {
  let blockedCount = 0;
  let expiringCount = 0;
  for (const s of statuses) {
    if (blocksEudrExport(s)) blockedCount++;
    else if (s === "expiring") expiringCount++;
  }
  return { cleared: statuses.length > 0 && blockedCount === 0, blockedCount, expiringCount };
}

function validLatLon(lat: unknown, lon: unknown): boolean {
  return (
    typeof lat === "number" &&
    typeof lon === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

/**
 * Validate WGS84 plot coordinates for EUDR Art. 9.
 * Accepts either:
 *   1. An array of `{ lat, lon }` (or `{ lat, lng }`) points, or
 *   2. A GeoJSON Point / Polygon / Feature / FeatureCollection geometry.
 */
export function validatePlotCoordinates(raw: string): PlotValidationResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, format: "invalid", vertexCount: 0, closedRing: false, error: "Enter plot coordinates in WGS84 JSON." };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { valid: false, format: "invalid", vertexCount: 0, closedRing: false, error: "Invalid JSON syntax." };
  }

  // Format 1: [{ lat, lon }] or [{ lat, lng }]
  if (Array.isArray(parsed)) {
    if (parsed.length === 0) {
      return { valid: false, format: "invalid", vertexCount: 0, closedRing: false, error: "Coordinate list is empty." };
    }
    for (let i = 0; i < parsed.length; i++) {
      const pt = parsed[i] as Record<string, unknown> | null;
      const lon = pt ? (pt.lon ?? pt.lng) : undefined;
      if (!pt || !validLatLon(pt.lat, lon)) {
        return {
          valid: false,
          format: "invalid",
          vertexCount: i,
          closedRing: false,
          error: `Point ${i + 1} must have numeric lat (-90..90) and lon (-180..180).`,
        };
      }
    }
    const first = parsed[0] as Record<string, number>;
    const last = parsed[parsed.length - 1] as Record<string, number>;
    const closedRing =
      parsed.length >= 4 &&
      first.lat === last.lat &&
      (first.lon ?? first.lng) === (last.lon ?? last.lng);
    return { valid: true, format: "point-array", vertexCount: parsed.length, closedRing };
  }

  // Format 2: GeoJSON Geometry / Feature / FeatureCollection
  if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    const geom =
      obj.type === "Feature"
        ? (obj.geometry as Record<string, unknown> | null)
        : obj.type === "FeatureCollection" && Array.isArray(obj.features) && obj.features[0]
          ? ((obj.features[0] as Record<string, unknown>).geometry as Record<string, unknown> | null)
          : obj;

    if (geom && geom.type === "Point" && Array.isArray(geom.coordinates)) {
      const [lon, lat] = geom.coordinates as unknown[];
      if (validLatLon(lat, lon)) {
        return { valid: true, format: "geojson", vertexCount: 1, closedRing: false };
      }
      return { valid: false, format: "invalid", vertexCount: 0, closedRing: false, error: "GeoJSON Point coordinates must be [lon, lat] in WGS84." };
    }

    if (geom && geom.type === "Polygon" && Array.isArray(geom.coordinates) && Array.isArray(geom.coordinates[0])) {
      const ring = geom.coordinates[0] as unknown[][];
      if (ring.length < 4) {
        return { valid: false, format: "invalid", vertexCount: ring.length, closedRing: false, error: "GeoJSON Polygon ring requires at least 4 positions." };
      }
      for (let i = 0; i < ring.length; i++) {
        const pair = ring[i];
        if (!Array.isArray(pair) || !validLatLon(pair[1], pair[0])) {
          return { valid: false, format: "invalid", vertexCount: i, closedRing: false, error: `Polygon vertex ${i + 1} must be [lon, lat] in WGS84.` };
        }
      }
      const first = ring[0] as number[];
      const last = ring[ring.length - 1] as number[];
      const closedRing = first[0] === last[0] && first[1] === last[1];
      return { valid: true, format: "geojson", vertexCount: ring.length, closedRing };
    }
  }

  return {
    valid: false,
    format: "invalid",
    vertexCount: 0,
    closedRing: false,
    error: 'Expected [{"lat":8.12,"lon":38.45}] or a GeoJSON Point/Polygon.',
  };
}

/* ─── Phase 3: Roast Cost (COGS) Calculator ─────────────────────────────────── */

export interface RoastCogsInput {
  greenCostPerKg: number;
  roastLossPct: number;
  batchGreenKg: number;
  energyPerBatchUsd: number;
  laborPerBatchUsd: number;
  packagingPerKgUsd: number;
  wholesalePricePerKg: number;
  retailPricePerKg: number;
}

export interface RoastCogsResult {
  roastedYieldKg: number;
  greenCostPerRoastedKg: number;
  overheadPerRoastedKg: number;
  totalCostPerRoastedKg: number;
  totalCostPerRoastedLb: number;
  wholesaleMarginPct: number;
  retailMarginPct: number;
}

export function computeRoastCogs(input: RoastCogsInput): RoastCogsResult {
  const loss = Math.min(45, Math.max(0, input.roastLossPct));
  const yieldFactor = Math.max(0.1, 1 - loss / 100);
  const batchGreen = Math.max(0.1, input.batchGreenKg);
  const roastedYieldKg = batchGreen * yieldFactor;
  const greenCostPerRoastedKg = input.greenCostPerKg / yieldFactor;
  const overheadPerRoastedKg =
    (input.energyPerBatchUsd + input.laborPerBatchUsd) / roastedYieldKg + input.packagingPerKgUsd;
  const totalCostPerRoastedKg = greenCostPerRoastedKg + overheadPerRoastedKg;
  const totalCostPerRoastedLb = totalCostPerRoastedKg / 2.20462;
  const wholesaleMarginPct =
    input.wholesalePricePerKg > 0
      ? ((input.wholesalePricePerKg - totalCostPerRoastedKg) / input.wholesalePricePerKg) * 100
      : 0;
  const retailMarginPct =
    input.retailPricePerKg > 0
      ? ((input.retailPricePerKg - totalCostPerRoastedKg) / input.retailPricePerKg) * 100
      : 0;
  return {
    roastedYieldKg: Math.round(roastedYieldKg * 100) / 100,
    greenCostPerRoastedKg: Math.round(greenCostPerRoastedKg * 100) / 100,
    overheadPerRoastedKg: Math.round(overheadPerRoastedKg * 100) / 100,
    totalCostPerRoastedKg: Math.round(totalCostPerRoastedKg * 100) / 100,
    totalCostPerRoastedLb: Math.round(totalCostPerRoastedLb * 100) / 100,
    wholesaleMarginPct: Math.round(wholesaleMarginPct * 10) / 10,
    retailMarginPct: Math.round(retailMarginPct * 10) / 10,
  };
}

/* ─── Phase 4: Local NADE Fallback (z-score anomaly score in [0, 1]) ───────── */

export function computeLocalAnomaly(
  values: number[],
  current: number,
  threshold = 0.65,
): { anomalyScore: number; isAnomalous: boolean; zScore: number } {
  if (values.length < 2) {
    return { anomalyScore: 0, isAnomalous: false, zScore: 0 };
  }
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
  const std = Math.sqrt(variance);
  if (std < 1e-6) {
    const diff = Math.abs(current - mean) > 1e-6 ? 1 : 0;
    return { anomalyScore: diff, isAnomalous: diff >= threshold, zScore: diff ? 9.9 : 0 };
  }
  const z = Math.abs(current - mean) / std;
  const score = Math.min(1, Math.round((1 - Math.exp(-z / 2.2)) * 1000) / 1000);
  return { anomalyScore: score, isAnomalous: score >= threshold, zScore: Math.round(z * 100) / 100 };
}

/* ─── Phase 4: DTA Shapley-Style Cooperative Premium Split ─────────────────── */

export interface PremiumContributor {
  role: string;
  weight: number;
}

export function computeShapleySplit(
  premiumPoolUsd: number,
  contributors: PremiumContributor[],
): Array<{ role: string; sharePct: number; payoutUsd: number }> {
  const totalWeight = contributors.reduce((sum, c) => sum + Math.max(0, c.weight), 0);
  if (totalWeight <= 0 || premiumPoolUsd <= 0) {
    return contributors.map((c) => ({ role: c.role, sharePct: 0, payoutUsd: 0 }));
  }
  return contributors.map((c) => {
    const frac = Math.max(0, c.weight) / totalWeight;
    return {
      role: c.role,
      sharePct: Math.round(frac * 1000) / 10,
      payoutUsd: Math.round(premiumPoolUsd * frac * 100) / 100,
    };
  });
}

/* ─── Phase 1b: Merkle Proof Card Builder ──────────────────────────────────── */

export async function buildMerkleProofCard(
  subject: string,
  items: Array<Record<string, unknown>>,
): Promise<{ schema: string; subject: string; generatedAt: string; leafHashes: string[]; merkleRoot: string; count: number }> {
  const leafHashes = await Promise.all(items.map((it) => sha256Hex(JSON.stringify(it))));
  let level = leafHashes.length > 0 ? [...leafHashes] : [await sha256Hex(`${subject}:empty`)];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1] ?? left;
      next.push(await sha256Hex(`${left}:${right}`));
    }
    level = next;
  }
  return {
    schema: "auctum.merkle.proof-card.v1",
    subject,
    generatedAt: new Date().toISOString(),
    leafHashes,
    merkleRoot: level[0],
    count: items.length,
  };
}

