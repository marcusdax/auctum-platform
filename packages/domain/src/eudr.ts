/**
 * EUDR Art. 9 deterministic geometry rules (EU Reg 2023/1115 & Amendment 2025/2650).
 * - WGS84 coordinates formatted to exact 6 decimal places.
 * - Area > 4.0000 ha requires closed Polygon ring (>=4 vertices, first == last).
 * - Area <= 4.0000 ha allows Point or Polygon.
 */

export type Wgs84Coord = [number, number]; // [lng, lat]

export interface PlotInput {
  plotId: string;
  farmerCode: string; // Register code only (no farmer PII)
  countryCode: string;
  commodityHsCode?: string;
  areaHa?: number;
  geometryType: "Point" | "Polygon";
  coordinates: Wgs84Coord | Wgs84Coord[];
  packetRoot: string;
  deforestationFreeCutoffOk?: boolean;
}

export interface PlotValidationResult {
  valid: boolean;
  plotId: string;
  areaHa: number;
  geometryRequired: "Point" | "Polygon";
  normalizedCoordinates: Wgs84Coord | Wgs84Coord[];
  bbox: [number, number, number, number];
  code: string;
  reason: string;
  remedy: string;
}

export function roundSixDecimals(val: number): number {
  return Number(val.toFixed(6));
}

export function formatSixDecimals(val: number): string {
  return val.toFixed(6);
}

export function calculatePolygonAreaHa(ring: Wgs84Coord[]): {
  areaHa: number;
  bbox: [number, number, number, number];
} {
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let shoelace = 0;

  for (let i = 0; i < ring.length - 1; i++) {
    const [lng1, lat1] = ring[i];
    const [lng2, lat2] = ring[i + 1];
    minLng = Math.min(minLng, lng1);
    maxLng = Math.max(maxLng, lng1);
    minLat = Math.min(minLat, lat1);
    maxLat = Math.max(maxLat, lat1);
    shoelace += lng1 * lat2 - lng2 * lat1;
  }

  const avgLatRad = (((minLat + maxLat) / 2) * Math.PI) / 180;
  const metersPerDegLat = 111132.92;
  const metersPerDegLng = 111412.84 * Math.cos(avgLatRad);
  const areaM2 = Math.abs(shoelace / 2) * metersPerDegLat * metersPerDegLng;
  const areaHa = Number((areaM2 / 10000).toFixed(4));

  return { areaHa, bbox: [minLng, minLat, maxLng, maxLat] };
}

export function validateEudrPlotGeometry(plot: PlotInput): PlotValidationResult {
  if (plot.geometryType === "Point") {
    const pt = plot.coordinates as Wgs84Coord;
    if (!Array.isArray(pt) || pt.length < 2 || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) {
      return {
        valid: false,
        plotId: plot.plotId,
        areaHa: plot.areaHa ?? 0,
        geometryRequired: "Point",
        normalizedCoordinates: [0, 0],
        bbox: [0, 0, 0, 0],
        code: "INVALID_POINT_COORDINATE",
        reason: `Plot ${plot.plotId} does not provide a valid [lng, lat] coordinate pair.`,
        remedy: "Capture a 6-decimal WGS84 GPS lock at the plot center.",
      };
    }
    const [lng, lat] = pt;
    if (lng < -180 || lng > 180 || lat < -90 || lat > 90) {
      return {
        valid: false,
        plotId: plot.plotId,
        areaHa: plot.areaHa ?? 0,
        geometryRequired: "Point",
        normalizedCoordinates: [lng, lat],
        bbox: [lng, lat, lng, lat],
        code: "OUT_OF_RANGE_WGS84",
        reason: `Coordinates [${lng}, ${lat}] fall outside valid WGS84 bounds.`,
        remedy: "Re-record GPS point in WGS84 decimal degrees.",
      };
    }
    const areaHa = Number((plot.areaHa ?? 1.2).toFixed(4));
    if (areaHa > 4.0) {
      return {
        valid: false,
        plotId: plot.plotId,
        areaHa,
        geometryRequired: "Polygon",
        normalizedCoordinates: [roundSixDecimals(lng), roundSixDecimals(lat)],
        bbox: [roundSixDecimals(lng), roundSixDecimals(lat), roundSixDecimals(lng), roundSixDecimals(lat)],
        code: "POLYGON_REQUIRED_OVER_4HA",
        reason: `Plot ${plot.plotId} is ${areaHa} ha (> 4.0000 ha), so EUDR Art. 9 forbids a single Point.`,
        remedy: "Walk the parcel perimeter in AUCTUM Field Plot Walk to seal a closed WGS84 Polygon.",
      };
    }
    const norm: Wgs84Coord = [roundSixDecimals(lng), roundSixDecimals(lat)];
    return {
      valid: true,
      plotId: plot.plotId,
      areaHa,
      geometryRequired: "Point",
      normalizedCoordinates: norm,
      bbox: [norm[0], norm[1], norm[0], norm[1]],
      code: "EUDR_POINT_VALID",
      reason: `Plot ${plot.plotId} (${areaHa} ha <= 4 ha) carries valid 6-decimal WGS84 Point geometry.`,
      remedy: "None required.",
    };
  }

  const coords = (plot.coordinates as Wgs84Coord[]) || [];
  if (!Array.isArray(coords) || coords.length < 4) {
    return {
      valid: false,
      plotId: plot.plotId,
      areaHa: 0,
      geometryRequired: "Polygon",
      normalizedCoordinates: [],
      bbox: [0, 0, 0, 0],
      code: "INSUFFICIENT_POLYGON_VERTICES",
      reason: `Polygon for ${plot.plotId} requires at least 4 coordinates forming a closed ring.`,
      remedy: "Re-walk parcel corners with at least 4 perimeter fixes and close back to the start vertex.",
    };
  }

  const normCoords: Wgs84Coord[] = coords.map(([lng, lat]) => [
    roundSixDecimals(lng),
    roundSixDecimals(lat),
  ]);
  const first = normCoords[0];
  const last = normCoords[normCoords.length - 1];
  const closed = Math.abs(first[0] - last[0]) <= 1e-6 && Math.abs(first[1] - last[1]) <= 1e-6;
  const closedRing = closed ? normCoords : [...normCoords, first];
  const { areaHa, bbox } = calculatePolygonAreaHa(closedRing);

  if (areaHa <= 0.01) {
    return {
      valid: false,
      plotId: plot.plotId,
      areaHa,
      geometryRequired: areaHa > 4 ? "Polygon" : "Point",
      normalizedCoordinates: closedRing,
      bbox,
      code: "DEGENERATE_SLIVER_POLYGON",
      reason: `Polygon area (${areaHa} ha) is zero or a degenerate sliver.`,
      remedy: "Re-walk plot perimeter without self-intersecting vertices.",
    };
  }

  return {
    valid: true,
    plotId: plot.plotId,
    areaHa,
    geometryRequired: areaHa > 4 ? "Polygon" : "Point",
    normalizedCoordinates: closedRing,
    bbox,
    code: "EUDR_POLYGON_VALID",
    reason: `Closed 6-decimal WGS84 Polygon (${areaHa} ha) satisfies EUDR Art. 9.`,
    remedy: "None required.",
  };
}

export function findPlotOverlaps(
  candidateBbox: [number, number, number, number],
  registeredPlots: Array<{ plotId: string; bbox: [number, number, number, number] }>,
  selfPlotId?: string
): string[] {
  const [minLng, minLat, maxLng, maxLat] = candidateBbox;
  const hits: string[] = [];
  for (const existing of registeredPlots) {
    if (selfPlotId && existing.plotId === selfPlotId) continue;
    const [eMinLng, eMinLat, eMaxLng, eMaxLat] = existing.bbox;
    if (minLng < eMaxLng && maxLng > eMinLng && minLat < eMaxLat && maxLat > eMinLat) {
      hits.push(existing.plotId);
    }
  }
  return hits;
}

export function buildFilingGeoJsonFeatureCollection(
  plots: Array<{
    plotId: string;
    farmerCode: string;
    countryCode: string;
    areaHa: number;
    geometryType: "Point" | "Polygon";
    normalizedCoordinates: Wgs84Coord | Wgs84Coord[];
    packetRoot: string;
  }>
) {
  return {
    type: "FeatureCollection" as const,
    features: plots.map((p) => ({
      type: "Feature" as const,
      id: p.plotId,
      properties: {
        plotId: p.plotId,
        farmerCode: p.farmerCode,
        countryCode: p.countryCode,
        areaHa: Number(p.areaHa.toFixed(4)),
        packetRoot: p.packetRoot,
      },
      geometry:
        p.geometryType === "Point"
          ? {
              type: "Point" as const,
              coordinates: p.normalizedCoordinates as Wgs84Coord,
            }
          : {
              type: "Polygon" as const,
              coordinates: [p.normalizedCoordinates as Wgs84Coord[]],
            },
    })),
  };
}

export function formatTracesDdsCsv(rows: Array<{
  referenceNumber: string;
  operatorEori: string;
  hsCode: string;
  scientificName: string;
  countryOfProduction: string;
  containerIso6346: string;
  netMassKg: string;
  plotCount: number;
  geojsonSha256: string;
  merkleRoot: string;
}>): string {
  const header = [
    "reference_number",
    "operator_eori",
    "hs_code",
    "scientific_name",
    "country_of_production",
    "container_iso6346",
    "net_mass_kg",
    "plot_count",
    "geojson_sha256",
    "merkle_root",
  ].join(",");
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = rows.map((r) =>
    [
      r.referenceNumber,
      r.operatorEori,
      r.hsCode,
      r.scientificName,
      r.countryOfProduction,
      r.containerIso6346,
      r.netMassKg,
      r.plotCount,
      r.geojsonSha256,
      r.merkleRoot,
    ]
      .map(esc)
      .join(",")
  );
  return [header, ...lines].join("\n") + "\n";
}
