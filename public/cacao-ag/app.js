/**
 * AUCTUM.cacao/ag — Pure EUDR Multi-Commodity Verification & TRACES-NT DDS Engine
 * Shared by the standalone offline PWA (public/cacao-ag/index.html) and Node tests.
 */

export const EUDR_COMMODITIES = {
  cacao: { label: 'Cacao (Cocoa Beans)', hsCode: '1801', defaultFloorUsdKg: 3.10 },
  coffee: { label: 'Specialty Coffee', hsCode: '0901', defaultFloorUsdKg: 4.25 },
  rubber: { label: 'Natural Rubber', hsCode: '4001', defaultFloorUsdKg: 1.85 },
  soy: { label: 'Soya Beans', hsCode: '1201', defaultFloorUsdKg: 0.55 },
  palm_oil: { label: 'Palm Oil', hsCode: '1511', defaultFloorUsdKg: 0.95 },
  timber: { label: 'Timber & Wood', hsCode: '4403', defaultFloorUsdKg: 1.20 },
  cattle: { label: 'Cattle / Beef', hsCode: '0102', defaultFloorUsdKg: 3.80 },
};

export const PRESET_LOTS = {
  ci_cacao_estate: {
    lotId: 'CACAO-CI-2026-001',
    commodity: 'cacao',
    countryIso2: 'CI',
    areaHa: 6.5,
    forestLossPost2020Ha: 0.0,
    farmerPriceUsdKg: 3.45,
    referenceFloorUsdKg: 3.10,
    coordinates: [
      [-5.2104, 6.8102],
      [-5.2041, 6.8102],
      [-5.2041, 6.8165],
      [-5.2104, 6.8165],
      [-5.2104, 6.8102],
    ],
  },
  gh_smallholder: {
    lotId: 'CACAO-GH-2026-042',
    commodity: 'cacao',
    countryIso2: 'GH',
    areaHa: 2.3,
    forestLossPost2020Ha: 0.0,
    farmerPriceUsdKg: 3.25,
    referenceFloorUsdKg: 3.10,
    coordinates: [[-1.6244, 6.6885]],
  },
  deforested_reject: {
    lotId: 'PALM-ID-2026-909',
    commodity: 'palm_oil',
    countryIso2: 'ID',
    areaHa: 12.0,
    forestLossPost2020Ha: 1.35,
    farmerPriceUsdKg: 0.90,
    referenceFloorUsdKg: 0.95,
    coordinates: [
      [113.91, -1.21],
      [113.93, -1.21],
      [113.93, -1.19],
      [113.91, -1.19],
      [113.91, -1.21],
    ],
  },
};

export function canonicalJson(obj) {
  if (obj === null || typeof obj !== 'object') return JSON.stringify(obj);
  if (Array.isArray(obj)) return '[' + obj.map(canonicalJson).join(',') + ']';
  const keys = Object.keys(obj).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(obj[k])).join(',') + '}';
}

export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && cryptoObj.subtle) {
    const hashBuf = await cryptoObj.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  throw new Error('WebCrypto subtle.digest unavailable');
}

export async function verifyEudrLot(input) {
  const commodity = String(input.commodity || 'cacao').toLowerCase().trim();
  const meta = EUDR_COMMODITIES[commodity];
  if (!meta) throw new Error(`Unsupported EUDR commodity: ${commodity}`);

  const areaHa = Number(input.areaHa);
  if (!Number.isFinite(areaHa) || areaHa <= 0) {
    throw new Error('areaHa must be a positive number');
  }

  const coords = Array.isArray(input.coordinates) ? input.coordinates : [];
  const forestLoss = Number(input.forestLossPost2020Ha || 0);
  const farmerPrice = Number(input.farmerPriceUsdKg || 0);
  const floorPrice = Number(input.referenceFloorUsdKg ?? meta.defaultFloorUsdKg);
  const countryIso2 = String(input.countryIso2 || 'CI').toUpperCase().trim();
  const lotId = String(input.lotId || 'LOT-UNSPECIFIED').trim();

  const reasons = [];
  const geometryType = areaHa < 4.0 ? 'Point' : 'Polygon';

  if (areaHa < 4.0) {
    if (coords.length < 1 || !Array.isArray(coords[0]) || coords[0].length !== 2) {
      reasons.append ? reasons.append('INVALID_SMALLHOLDER_POINT') : reasons.push('INVALID_SMALLHOLDER_POINT');
    }
  } else {
    if (coords.length < 4) {
      reasons.push('POLYGON_TOO_FEW_VERTICES');
    } else {
      const first = coords[0];
      const last = coords[coords.length - 1];
      if (!Array.isArray(first) || !Array.isArray(last) || first[0] !== last[0] || first[1] !== last[1]) {
        reasons.push('POLYGON_NOT_CLOSED');
      }
    }
  }

  if (forestLoss > 0) {
    reasons.push('POST_2020_DEFORESTATION_DETECTED');
  }

  const compliant = reasons.length === 0;
  const incomeFloorMet = floorPrice > 0 ? farmerPrice >= floorPrice : true;

  const tracesNtDds = {
    regulation: 'EU-2023-1115',
    lot_id: lotId,
    commodity,
    hs_code: meta.hsCode,
    country_iso2: countryIso2,
    area_ha: Number(areaHa.toFixed(4)),
    geometry_type: geometryType,
    vertex_count: coords.length,
    geojson_geometry:
      geometryType === 'Point'
        ? { type: 'Point', coordinates: coords[0] || [] }
        : { type: 'Polygon', coordinates: [coords] },
    deforestation_free: forestLoss <= 0,
    forest_loss_post_2020_ha: Number(forestLoss.toFixed(4)),
    income_floor_met: incomeFloorMet,
    compliant,
    rejection_reasons: reasons,
  };

  const attestationSha256 = await sha256Hex(canonicalJson(tracesNtDds));

  const spacesProofCard = {
    schema: 'auctum.spaces.proof_card.v1',
    vertical: 'auctum.cacao_ag',
    record_id: lotId,
    status: compliant ? 'EUDR_COMPLIANT' : 'EUDR_REJECTED',
    pii_scrubbed: true,
    metrics: {
      commodity,
      hs_code: meta.hsCode,
      country: countryIso2,
      area_ha: Number(areaHa.toFixed(2)),
      deforestation_free: forestLoss <= 0,
      income_floor_met: incomeFloorMet,
    },
    attestation_sha256: attestationSha256,
    issued_at: Math.floor(Date.now() / 1000),
  };

  const byteSize = new TextEncoder().encode(JSON.stringify(spacesProofCard)).length;
  spacesProofCard.byte_size = byteSize;

  return {
    variant: 'AUCTUM.cacao/ag',
    priority_rank: 1,
    compliant,
    traces_nt_dds: tracesNtDds,
    attestation_sha256: attestationSha256,
    spaces_proof_card: spacesProofCard,
  };
}
