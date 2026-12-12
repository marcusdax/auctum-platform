import { sha256Hex, computeMerkleRootAndProofs } from "../../../packages/chain/src/index.ts";
import {
  buildFilingGeoJsonFeatureCollection,
  formatTracesDdsCsv,
  gramsToKgString,
  validateEudrPlotGeometry,
  type PlotInput,
  type Wgs84Coord,
} from "../../../packages/domain/src/index.ts";

export interface FilingPackContainerInput {
  containerId: string;
  iso6346: string;
  operatorEori: string;
  referenceNumber: string;
  hsCode: string;
  scientificName: string;
  lots: Array<{
    lotId: string;
    netGrams: number;
    plots: PlotInput[];
  }>;
}

export interface FilingPackResult {
  valid: boolean;
  blockedReasons: Array<{ code: string; reason: string; remedy: string }>;
  containerId: string;
  iso6346: string;
  totalNetKg: string;
  plotCount: number;
  geojson: ReturnType<typeof buildFilingGeoJsonFeatureCollection>;
  geojsonSha256: string;
  tracesCsv: string;
  csvSha256: string;
  merkleRoot: string;
  packSha256: string;
}

/**
 * Sprint 0 EUDR Filing Pack generator:
 * Turns sealed plot packets and container lots into EUDR GeoJSON + TRACES-NT DDS CSV
 * ready for operator entry on 30 December 2026.
 */
export function buildEudrFilingPack(input: FilingPackContainerInput): FilingPackResult {
  const blockedReasons: Array<{ code: string; reason: string; remedy: string }> = [];
  const validPlots: Array<{
    plotId: string;
    farmerCode: string;
    countryCode: string;
    areaHa: number;
    geometryType: "Point" | "Polygon";
    normalizedCoordinates: Wgs84Coord | Wgs84Coord[];
    packetRoot: string;
  }> = [];

  const leafHashes: string[] = [];
  let totalNetGrams = 0;

  for (const lot of input.lots) {
    if (lot.netGrams <= 0 || !Number.isInteger(lot.netGrams)) {
      blockedReasons.push({
        code: "INVALID_LOT_GRAMS",
        reason: `Lot ${lot.lotId} net weight must be a positive integer in grams (got ${lot.netGrams}).`,
        remedy: "Re-seal intake.graded packet with integer scale grams.",
      });
      continue;
    }
    totalNetGrams += lot.netGrams;
    for (const p of lot.plots) {
      const check = validateEudrPlotGeometry(p);
      if (!check.valid) {
        blockedReasons.push({
          code: check.code,
          reason: check.reason,
          remedy: check.remedy,
        });
        continue;
      }
      validPlots.push({
        plotId: p.plotId,
        farmerCode: p.farmerCode,
        countryCode: p.countryCode,
        areaHa: check.areaHa,
        geometryType: check.geometryRequired,
        normalizedCoordinates: check.normalizedCoordinates,
        packetRoot: p.packetRoot,
      });
      leafHashes.push(sha256Hex({ plotId: p.plotId, packetRoot: p.packetRoot, lotId: lot.lotId }));
    }
  }

  const geojson = buildFilingGeoJsonFeatureCollection(validPlots);
  const geojsonStr = JSON.stringify(geojson, null, 2);
  const geojsonSha256 = sha256Hex(geojsonStr);
  const { root: merkleRoot } = computeMerkleRootAndProofs(leafHashes);
  const totalNetKg = gramsToKgString(totalNetGrams);
  const primaryCountry = validPlots[0]?.countryCode || "VN";

  const tracesCsv = formatTracesDdsCsv([
    {
      referenceNumber: input.referenceNumber,
      operatorEori: input.operatorEori,
      hsCode: input.hsCode,
      scientificName: input.scientificName,
      countryOfProduction: primaryCountry,
      containerIso6346: input.iso6346,
      netMassKg: totalNetKg,
      plotCount: validPlots.length,
      geojsonSha256,
      merkleRoot,
    },
  ]);

  const csvSha256 = sha256Hex(tracesCsv);
  const packSha256 = sha256Hex({ geojsonSha256, csvSha256, merkleRoot, containerId: input.containerId });

  return {
    valid: blockedReasons.length === 0 && validPlots.length > 0,
    blockedReasons,
    containerId: input.containerId,
    iso6346: input.iso6346,
    totalNetKg,
    plotCount: validPlots.length,
    geojson,
    geojsonSha256,
    tracesCsv,
    csvSha256,
    merkleRoot,
    packSha256,
  };
}
