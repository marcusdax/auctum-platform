/**
 * AUCTUM Maritime & Container Tracking Domain Engine
 *
 * Grounding:
 * - Zero Node-only imports (pure TypeScript FIPS 180-4 SHA-256 + BigInt decimal money via demurrageGuard).
 * - AIS Vessel identification (MMSI 9-digit, IMO 7-digit, Vessel Name)
 * - ISO 6346 container format & check-digit inspection + Master B/L (ShipsGo, Beacon, Flexport Atlas)
 * - Hybrid free embeds (MarineTraffic, VesselFinder, MyShipTracking) + external portals (MarineRadar, ShipFinder, Shipthis)
 * - Automated Port Arrival Logs & Demurrage Guard risk alerts
 * - Zero-PII Lot Origin + Sea Corridor Journey Path resolution
 */

import { evaluateDemurrageAndDetention, type DemurrageResult } from "./demurrageGuard.ts";

export type MaritimeProviderCategory = "ais_map" | "shipment_platform";

export interface MaritimeProviderLink {
  providerKey: string;
  providerName: string;
  category: MaritimeProviderCategory;
  supportsFreeEmbed: boolean;
  embedUrl?: string;
  externalUrl: string;
  apiAdapterReady: boolean;
  statusMessage?: {
    code: string;
    reason: string;
    remedy: string;
  };
}

export type VesselMilestoneStatus =
  | "GATE_OUT_ORIGIN"
  | "LOADED_ON_BOARD"
  | "IN_TRANSIT"
  | "AT_ANCHOR"
  | "BERTHED"
  | "DISCHARGED"
  | "EMPTY_RETURNED";

export interface VesselTrackingTarget {
  containerId?: string;
  iso6346?: string;
  masterBl?: string;
  carrierCode?: string;
  carrierName?: string;
  vesselName: string;
  imoNumber?: string; // 7-digit
  mmsiNumber?: string; // 9-digit
  originUnlocode: string;
  destinationUnlocode: string;
  plannedEtaIso: string;
  observedEtaIso?: string;
  milestoneStatus: VesselMilestoneStatus;
  linkedLotCodes: string[];
  currentLat?: number;
  currentLng?: number;
  speedKnots?: number;
  courseDeg?: number;
  navStatus?: string;
  draughtM?: number;
  voyageProgressPct?: number;
  portCongestionIndex?: number;
  freeDaysAllocated?: number;
  daysInsideTerminal?: number;
  lastAisUpdateIso?: string;
}

export interface MaritimeSightingInput {
  tenantId: string;
  containerId?: string | null;
  lotId?: string | null;
  iso6346?: string;
  imoNumber?: string;
  mmsiNumber?: string;
  providerSource: string;
  milestoneStatus: VesselMilestoneStatus;
  etaDeltaHours: number;
  observedAt: string;
  actorId: string;
}

export interface MaritimeSightingResult {
  id: string;
  tenantId: string;
  containerId: string | null;
  lotId: string | null;
  iso6346: string;
  imoNumber: string;
  mmsiNumber: string;
  providerSource: string;
  milestoneStatus: string;
  etaDeltaHours: number;
  computedDemurrageRiskTier: "ON_TRACK" | "WARNING_48H" | "BREACHED_ESCALATE";
  formulaVersion: "maritime-sighting-eval-v1.0";
  payloadSha256: string;
  recordedByActorId: string;
  recordedAt: string;
  reasonCode: string;
  reason: string;
  remedy: string;
}

export interface PortArrivalLogEntry {
  id: string;
  tenantId: string;
  voyageId: string;
  containerId: string;
  iso6346: string;
  vesselName: string;
  imoNumber: string;
  mmsiNumber: string;
  portUnlocode: string;
  portName: string;
  terminalName: string;
  eventType: "EXPECTED_ARRIVAL" | "PILOT_BOARDED" | "BERTHED" | "DISCHARGED" | "CUSTOMS_RELEASED";
  plannedEtaIso: string;
  observedEtaOrAtaIso: string;
  delayHours: number;
  portCongestionIndex: number;
  freeDaysAllocated: number;
  projectedDaysInsideTerminal: number;
  riskTier: "ON_TRACK" | "WARNING_48H" | "BREACHED_ESCALATE";
  estimatedDemurrageUsd: string;
  projected7dUsd: string;
  adapterMode: "MARINETRAFFIC_LIVE_API" | "HYBRID_AIS_SIMULATED";
  payloadSha256: string;
  code: string;
  reason: string;
  remedy: string;
  recordedAt: string;
}

export interface DemurrageGuardAlert {
  id: string;
  tenantId: string;
  containerId: string;
  iso6346: string;
  vesselName: string;
  portUnlocode: string;
  riskTier: "ON_TRACK" | "WARNING_48H" | "BREACHED_ESCALATE";
  triggerSource: "AIS_ARRIVAL_SYNC" | "OPERATOR_SIGHTING" | "SEED_WATCHDOG";
  delayHours: number;
  freeDaysAllocated: number;
  projectedDaysInTerminal: number;
  accruedUsd: string;
  projected7dUsd: string;
  congestionIndex: number;
  code: string;
  reason: string;
  remedy: string;
  acknowledged: boolean;
  createdAt: string;
}

export interface JourneyWaypoint {
  code: string;
  label: string;
  role: "ORIGIN_PROVINCE" | "INLAND_CY" | "SEA_WAYPOINT" | "VESSEL_LIVE" | "DEST_PORT" | "ROASTERY_VAULT";
  lat: number;
  lng: number;
  completed: boolean;
  timestampIso?: string;
}

export interface LotJourneyRoute {
  lotCode: string;
  regionLabel: string;
  containerId: string;
  iso6346: string;
  masterBl: string;
  vesselName: string;
  imoNumber: string;
  mmsiNumber: string;
  milestoneStatus: VesselMilestoneStatus;
  voyageProgressPct: number;
  mapEngine: "MAPLIBRE_OSM";
  waypoints: JourneyWaypoint[];
  vesselPosition: { lat: number; lng: number; speedKnots: number; courseDeg: number; etaIso: string };
}

/**
 * Pure TypeScript synchronous FIPS 180-4 SHA-256 hex digest over UTF-8 bytes.
 * Identical output to Node's crypto.createHash("sha256").update(str, "utf8").digest("hex"),
 * without importing node:crypto into Vite browser bundles.
 */
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256HexSync(input: string): string {
  const utf8 = new TextEncoder().encode(input);
  const bitLen = utf8.length * 8;
  const paddedLen = Math.ceil((utf8.length + 9) / 64) * 64;
  const bytes = new Uint8Array(paddedLen);
  bytes.set(utf8);
  bytes[utf8.length] = 0x80;
  const dv = new DataView(bytes.buffer);
  dv.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  dv.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  return Array.from(h)
    .map((x) => x.toString(16).padStart(8, "0"))
    .join("");
}

/**
 * ISO 6346 container format & check-digit helper.
 */
const ISO_LETTER_VALUES: Record<string, number> = {
  A: 10, B: 12, C: 13, D: 14, E: 15, F: 16, G: 17, H: 18, I: 19, J: 20, K: 21,
  L: 23, M: 24, N: 25, O: 26, P: 27, Q: 28, R: 29, S: 30, T: 31, U: 32, V: 34,
  W: 35, X: 36, Y: 37, Z: 38,
};

export function computeIso6346CheckDigit(prefix10: string): number {
  const clean = prefix10.trim().toUpperCase();
  if (!/^[A-Z]{4}\d{6}$/.test(clean)) return -1;
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const ch = clean[i];
    const val = i < 4 ? (ISO_LETTER_VALUES[ch] ?? 0) : Number(ch);
    sum += val * (1 << i);
  }
  const rem = sum % 11;
  return rem === 10 ? 0 : rem;
}

export function validateIso6346(raw: string): {
  validFormat: boolean;
  checkDigitMatches: boolean;
  normalized: string;
  expectedCheckDigit: number;
  code?: string;
  reason?: string;
  remedy?: string;
} {
  const normalized = raw.trim().toUpperCase();
  if (!/^[A-Z]{4}\d{7}$/.test(normalized)) {
    return {
      validFormat: false,
      checkDigitMatches: false,
      normalized,
      expectedCheckDigit: -1,
      code: "ISO6346_FORMAT_INVALID",
      reason: `Container ID "${normalized || "EMPTY"}" does not match ISO 6346 (4-letter owner prefix + 7 digits).`,
      remedy: "Enter a standard 11-character container code such as MAEU8841209 or HLXU7749102.",
    };
  }
  const expected = computeIso6346CheckDigit(normalized.slice(0, 10));
  const actual = Number(normalized[10]);
  return {
    validFormat: true,
    checkDigitMatches: expected === actual,
    normalized,
    expectedCheckDigit: expected,
  };
}

/**
 * Curated Demo Vessels, Containers & Port Waypoints
 */
export const PORT_CATALOG: Record<
  string,
  { name: string; terminalName: string; countryCode: string; lat: number; lng: number }
> = {
  VNSGN: {
    name: "Ho Chi Minh City (Cat Lai)",
    terminalName: "Tan Cang Cat Lai Terminal",
    countryCode: "VN",
    lat: 10.7578,
    lng: 106.7942,
  },
  SGSIN: {
    name: "Singapore PSA Hub",
    terminalName: "Tuas Mega Port Transshipment",
    countryCode: "SG",
    lat: 1.2644,
    lng: 103.822,
  },
  EGSCN: {
    name: "Suez Canal Northbound Convoy",
    terminalName: "Port Said Canal Waiting Area",
    countryCode: "EG",
    lat: 29.9668,
    lng: 32.5498,
  },
  GIGIB: {
    name: "Strait of Gibraltar Transit",
    terminalName: "Algeciras / Med Lane",
    countryCode: "GI",
    lat: 36.1408,
    lng: -5.3536,
  },
  NLRTM: {
    name: "Rotterdam Maasvlakte II",
    terminalName: "APM Terminals Maasvlakte II",
    countryCode: "NL",
    lat: 51.9556,
    lng: 4.0279,
  },
  DEHAM: {
    name: "Hamburg Eurogate",
    terminalName: "Eurogate Container Terminal Hamburg",
    countryCode: "DE",
    lat: 53.5292,
    lng: 9.9144,
  },
  USOAK: {
    name: "Port of Oakland",
    terminalName: "Oakland International Container Terminal",
    countryCode: "US",
    lat: 37.7955,
    lng: -122.2792,
  },
  ITTRS: {
    name: "Trieste Free Port",
    terminalName: "Molo VII Specialty Coffee Quay",
    countryCode: "IT",
    lat: 45.6495,
    lng: 13.7605,
  },
};

export const DEMO_VESSEL_TARGETS: VesselTrackingTarget[] = [
  {
    containerId: "CNT-VN-2026-001",
    iso6346: "MAEU8841209",
    masterBl: "HLCUSGN26019481",
    carrierCode: "MAEU",
    carrierName: "Maersk AE7 String",
    vesselName: "MAERSK MC-KINNEY MOLLER",
    imoNumber: "9632064",
    mmsiNumber: "219023845",
    originUnlocode: "VNSGN",
    destinationUnlocode: "NLRTM",
    plannedEtaIso: "2026-12-18T14:00:00Z",
    observedEtaIso: "2026-12-20T18:00:00Z",
    milestoneStatus: "IN_TRANSIT",
    linkedLotCodes: ["24-017", "24-031", "VN-DL-2701", "VN-LD-2703"],
    currentLat: 29.9668,
    currentLng: 32.5498,
    speedKnots: 18.4,
    courseDeg: 326,
    navStatus: "UNDER_WAY_USING_ENGINE",
    draughtM: 14.2,
    voyageProgressPct: 68,
    portCongestionIndex: 62,
    freeDaysAllocated: 5,
    daysInsideTerminal: 4,
    lastAisUpdateIso: "2026-12-13T10:30:00Z",
  },
  {
    containerId: "CNT-VN-2026-002",
    iso6346: "HLXU7749102",
    masterBl: "HLAGSGN994821",
    carrierCode: "HLAG",
    carrierName: "Hapag-Lloyd FE3 (Gemini)",
    vesselName: "HAPAG-LLOYD AL ZUBARA",
    imoNumber: "9778791",
    mmsiNumber: "211738000",
    originUnlocode: "VNSGN",
    destinationUnlocode: "DEHAM",
    plannedEtaIso: "2026-12-14T10:00:00Z",
    observedEtaIso: "2026-12-14T14:00:00Z",
    milestoneStatus: "BERTHED",
    linkedLotCodes: ["25-096B", "VN-DL-2702"],
    currentLat: 53.5292,
    currentLng: 9.9144,
    speedKnots: 0.2,
    courseDeg: 88,
    navStatus: "MOORED",
    draughtM: 13.6,
    voyageProgressPct: 97,
    portCongestionIndex: 44,
    freeDaysAllocated: 6,
    daysInsideTerminal: 3,
    lastAisUpdateIso: "2026-12-13T10:45:00Z",
  },
  {
    containerId: "CNT-VN-2026-003",
    iso6346: "MSCU9103442",
    masterBl: "MEDUVN8841029",
    carrierCode: "MSCU",
    carrierName: "MSC Pearl Pacific Loop",
    vesselName: "MSC GULSUN",
    imoNumber: "9839430",
    mmsiNumber: "354218000",
    originUnlocode: "VNSGN",
    destinationUnlocode: "USOAK",
    plannedEtaIso: "2026-12-21T08:00:00Z",
    observedEtaIso: "2026-12-26T20:00:00Z",
    milestoneStatus: "AT_ANCHOR",
    linkedLotCodes: ["VN-GL-2704"],
    currentLat: 37.7521,
    currentLng: -122.418,
    speedKnots: 0.4,
    courseDeg: 14,
    navStatus: "AT_ANCHOR",
    draughtM: 15.1,
    voyageProgressPct: 91,
    portCongestionIndex: 82,
    freeDaysAllocated: 4,
    daysInsideTerminal: 6,
    lastAisUpdateIso: "2026-12-13T10:55:00Z",
  },
];

const LOT_ORIGIN_CATALOG: Record<
  string,
  {
    lotCode: string;
    regionLabel: string;
    lat: number;
    lng: number;
    containerId: string;
    roasteryLabel: string;
    roasteryLat: number;
    roasteryLng: number;
  }
> = {
  "24-017": {
    lotCode: "24-017",
    regionLabel: "Đắk Lắk, Central Highlands (VN)",
    lat: 12.7122,
    lng: 108.1124,
    containerId: "CNT-VN-2026-001",
    roasteryLabel: "Amsterdam Bonded Green Vault (NL)",
    roasteryLat: 52.3874,
    roasteryLng: 4.8994,
  },
  "VN-DL-2701": {
    lotCode: "VN-DL-2701",
    regionLabel: "Đắk Lắk, Krông Pắc (VN)",
    lat: 12.7122,
    lng: 108.1124,
    containerId: "CNT-VN-2026-001",
    roasteryLabel: "Amsterdam Bonded Green Vault (NL)",
    roasteryLat: 52.3874,
    roasteryLng: 4.8994,
  },
  "24-031": {
    lotCode: "24-031",
    regionLabel: "Lạc Dương, Lâm Đồng (VN)",
    lat: 12.0112,
    lng: 108.4201,
    containerId: "CNT-VN-2026-001",
    roasteryLabel: "Amsterdam Bonded Green Vault (NL)",
    roasteryLat: 52.3874,
    roasteryLng: 4.8994,
  },
  "VN-LD-2703": {
    lotCode: "VN-LD-2703",
    regionLabel: "Lạc Dương, Lâm Đồng (VN)",
    lat: 12.0112,
    lng: 108.4201,
    containerId: "CNT-VN-2026-001",
    roasteryLabel: "Amsterdam Bonded Green Vault (NL)",
    roasteryLat: 52.3874,
    roasteryLng: 4.8994,
  },
  "25-096B": {
    lotCode: "25-096B",
    regionLabel: "Đà Lạt, Lâm Đồng (VN)",
    lat: 11.9404,
    lng: 108.4583,
    containerId: "CNT-VN-2026-002",
    roasteryLabel: "Bremen Specialty Warehouse (DE)",
    roasteryLat: 53.0793,
    roasteryLng: 8.8017,
  },
  "VN-DL-2702": {
    lotCode: "VN-DL-2702",
    regionLabel: "Cư M'gar, Đắk Lắk (VN)",
    lat: 12.6685,
    lng: 108.0422,
    containerId: "CNT-VN-2026-002",
    roasteryLabel: "Bremen Specialty Warehouse (DE)",
    roasteryLat: 53.0793,
    roasteryLng: 8.8017,
  },
  "VN-GL-2704": {
    lotCode: "VN-GL-2704",
    regionLabel: "Chư Prông, Gia Lai (VN)",
    lat: 13.7582,
    lng: 107.8824,
    containerId: "CNT-VN-2026-003",
    roasteryLabel: "Oakland Roastery Terminal (US)",
    roasteryLat: 37.8651,
    roasteryLng: -122.2998,
  },
};

/**
 * Resolves the full zero-PII geographic + maritime Journey Path for any coffee lot.
 * Routes all origin parcels & sea lanes through MapLibre/OSM (never Google Maps for VN).
 */
export function resolveLotShippingJourney(
  lotCodeOrId: string,
  targets: VesselTrackingTarget[] = DEMO_VESSEL_TARGETS
): LotJourneyRoute {
  const clean = lotCodeOrId.replace(/^lot-/i, "").trim().toUpperCase();
  const origin =
    LOT_ORIGIN_CATALOG[clean] ??
    LOT_ORIGIN_CATALOG[
      clean === "LOT-001" ? "24-017" : clean === "LOT-002" ? "24-031" : clean === "LOT-003" ? "25-096B" : "24-017"
    ] ??
    LOT_ORIGIN_CATALOG["24-017"];

  const vessel =
    targets.find(
      (t) =>
        t.containerId === origin.containerId ||
        t.linkedLotCodes.some((c) => c.toUpperCase() === clean)
    ) ?? targets[0];

  const originPort = PORT_CATALOG[vessel.originUnlocode] ?? PORT_CATALOG.VNSGN;
  const destPort = PORT_CATALOG[vessel.destinationUnlocode] ?? PORT_CATALOG.NLRTM;
  const progress = Math.min(100, Math.max(0, vessel.voyageProgressPct ?? 65));

  const waypoints: JourneyWaypoint[] = [
    {
      code: "ORIGIN",
      label: origin.regionLabel,
      role: "ORIGIN_PROVINCE",
      lat: origin.lat,
      lng: origin.lng,
      completed: true,
    },
    {
      code: vessel.originUnlocode,
      label: `${originPort.name} (${vessel.originUnlocode})`,
      role: "INLAND_CY",
      lat: originPort.lat,
      lng: originPort.lng,
      completed: true,
    },
  ];

  if (vessel.destinationUnlocode === "NLRTM" || vessel.destinationUnlocode === "DEHAM") {
    waypoints.push(
      {
        code: "SGSIN",
        label: "Singapore Transshipment Hub (SGSIN)",
        role: "SEA_WAYPOINT",
        lat: PORT_CATALOG.SGSIN.lat,
        lng: PORT_CATALOG.SGSIN.lng,
        completed: progress >= 28,
      },
      {
        code: "EGSCN",
        label: "Suez Northbound Convoy (EGSCN)",
        role: "SEA_WAYPOINT",
        lat: PORT_CATALOG.EGSCN.lat,
        lng: PORT_CATALOG.EGSCN.lng,
        completed: progress >= 60,
      },
      {
        code: "GIGIB",
        label: "Strait of Gibraltar (GIGIB)",
        role: "SEA_WAYPOINT",
        lat: PORT_CATALOG.GIGIB.lat,
        lng: PORT_CATALOG.GIGIB.lng,
        completed: progress >= 82,
      }
    );
  } else if (vessel.destinationUnlocode === "USOAK") {
    waypoints.push({
      code: "PACIFIC",
      label: "North Pacific Great-Circle Transit",
      role: "SEA_WAYPOINT",
      lat: 34.8,
      lng: 168.5,
      completed: progress >= 55,
    });
  }

  waypoints.push(
    {
      code: vessel.destinationUnlocode,
      label: `${destPort.name} (${vessel.destinationUnlocode})`,
      role: "DEST_PORT",
      lat: destPort.lat,
      lng: destPort.lng,
      completed: progress >= 95 || vessel.milestoneStatus === "DISCHARGED" || vessel.milestoneStatus === "EMPTY_RETURNED",
    },
    {
      code: "VAULT",
      label: origin.roasteryLabel,
      role: "ROASTERY_VAULT",
      lat: origin.roasteryLat,
      lng: origin.roasteryLng,
      completed: vessel.milestoneStatus === "EMPTY_RETURNED",
    }
  );

  return {
    lotCode: origin.lotCode,
    regionLabel: origin.regionLabel,
    containerId: vessel.containerId ?? "CNT-VN-2026-001",
    iso6346: vessel.iso6346 ?? "MAEU8841209",
    masterBl: vessel.masterBl ?? "HLCUSGN26019481",
    vesselName: vessel.vesselName,
    imoNumber: vessel.imoNumber ?? "9632064",
    mmsiNumber: vessel.mmsiNumber ?? "219023845",
    milestoneStatus: vessel.milestoneStatus,
    voyageProgressPct: progress,
    mapEngine: "MAPLIBRE_OSM",
    waypoints,
    vesselPosition: {
      lat: vessel.currentLat ?? PORT_CATALOG.EGSCN.lat,
      lng: vessel.currentLng ?? PORT_CATALOG.EGSCN.lng,
      speedKnots: vessel.speedKnots ?? 18.4,
      courseDeg: vessel.courseDeg ?? 326,
      etaIso: vessel.observedEtaIso ?? vessel.plannedEtaIso,
    },
  };
}

/**
 * Build hybrid provider links and embed URLs for a given tracking target.
 * Respects zero-secret defaults: uses official free embeds when MMSI is present,
 * plus MarineTraffic, VesselFinder, MyShipTracking, MarineRadar, ShipFinder, ShipsGo, Beacon/Flexport, Shipthis.
 */
export function buildMaritimeProviderLinks(target: VesselTrackingTarget): MaritimeProviderLink[] {
  const mmsi = target.mmsiNumber?.trim() || "";
  const imo = target.imoNumber?.trim() || "";
  const container = target.iso6346?.trim().toUpperCase() || target.containerId?.trim().toUpperCase() || "";
  const mbl = target.masterBl?.trim() || "";
  const vName = encodeURIComponent(target.vesselName || "CONTAINER_VESSEL");
  const centerLat = target.currentLat ?? 25.5;
  const centerLng = target.currentLng ?? 32.5;

  const links: MaritimeProviderLink[] = [];

  // 1. MarineTraffic
  const mtEmbed =
    mmsi.length === 9
      ? `https://www.marinetraffic.com/en/ais/embed/zoom:5/centery:${centerLat.toFixed(2)}/centerx:${centerLng.toFixed(2)}/maptype:1/shownames:true/mmsi:${mmsi}`
      : undefined;
  const mtExternal =
    mmsi.length === 9
      ? `https://www.marinetraffic.com/en/ais/details/ships/mmsi:${mmsi}`
      : imo.length === 7
      ? `https://www.marinetraffic.com/en/ais/details/ships/imo:${imo}`
      : `https://www.marinetraffic.com/en/ais/home/search/shipname:${vName}`;

  links.push({
    providerKey: "marinetraffic",
    providerName: "MarineTraffic (Kpler)",
    category: "ais_map",
    supportsFreeEmbed: mmsi.length === 9,
    embedUrl: mtEmbed,
    externalUrl: mtExternal,
    apiAdapterReady: true,
    statusMessage:
      mmsi.length === 9
        ? undefined
        : {
            code: "MMSI_RECOMMENDED_FOR_EMBED",
            reason: `Vessel "${target.vesselName}" lacks a 9-digit MMSI for direct live AIS map embedding.`,
            remedy: "Provide 9-digit MMSI to unlock direct embedded live AIS telemetry, or open the MarineTraffic portal.",
          },
  });

  // 2. VesselFinder
  const vfExternal =
    mmsi.length === 9
      ? `https://www.vesselfinder.com/vessels/details/${mmsi}`
      : `https://www.vesselfinder.com/vessels?name=${vName}`;

  links.push({
    providerKey: "vesselfinder",
    providerName: "VesselFinder",
    category: "ais_map",
    supportsFreeEmbed: mmsi.length === 9,
    embedUrl: mmsi.length === 9 ? `https://www.vesselfinder.com/aismap?mmsi=${mmsi}&zoom=5` : undefined,
    externalUrl: vfExternal,
    apiAdapterReady: true,
  });

  // 3. MyShipTracking
  links.push({
    providerKey: "myshiptracking",
    providerName: "MyShipTracking",
    category: "ais_map",
    supportsFreeEmbed: mmsi.length === 9,
    embedUrl: mmsi.length === 9 ? `https://www.myshiptracking.com/embed?mmsi=${mmsi}&zoom=5` : undefined,
    externalUrl: `https://www.myshiptracking.com/?mmsi=${mmsi || ""}`,
    apiAdapterReady: true,
  });

  // 4. MarineRadar
  links.push({
    providerKey: "marineradar",
    providerName: "MarineRadar",
    category: "ais_map",
    supportsFreeEmbed: false,
    externalUrl: `https://marineradar.com/vessel/${vName}`,
    apiAdapterReady: true,
  });

  // 5. ShipFinder
  links.push({
    providerKey: "shipfinder",
    providerName: "ShipFinder (Pinkfroot)",
    category: "ais_map",
    supportsFreeEmbed: false,
    externalUrl: mmsi.length === 9 ? `https://shipfinder.co/?mmsi=${mmsi}` : `https://shipfinder.co/?q=${vName}`,
    apiAdapterReady: true,
  });

  // 6. ShipsGo (Container & Master B/L)
  const shipsgoUrl = container
    ? `https://shipsgo.com/container-tracking/${container}`
    : mbl
    ? `https://shipsgo.com/bl-tracking/${encodeURIComponent(mbl)}`
    : `https://shipsgo.com/`;

  links.push({
    providerKey: "shipsgo",
    providerName: "ShipsGo Cargo Visibility",
    category: "shipment_platform",
    supportsFreeEmbed: false,
    externalUrl: shipsgoUrl,
    apiAdapterReady: true,
    statusMessage:
      container || mbl
        ? undefined
        : {
            code: "CONTAINER_OR_MBL_REQUIRED",
            reason: "No ISO 6346 container ID or Master Bill of Lading specified for ShipsGo lookup.",
            remedy: "Enter container number (e.g. MAEU8841209) or Master B/L to direct-link shipment milestones.",
          },
  });

  // 7. Beacon / Flexport Atlas
  links.push({
    providerKey: "beacon",
    providerName: "Beacon / Flexport Atlas",
    category: "shipment_platform",
    supportsFreeEmbed: false,
    externalUrl: `https://www.flexport.com/platform/tracking?q=${container || mbl || vName}`,
    apiAdapterReady: true,
  });

  // 8. Shipthis Ocean Freight
  links.push({
    providerKey: "shipthis",
    providerName: "Shipthis Container Suite",
    category: "shipment_platform",
    supportsFreeEmbed: false,
    externalUrl: `https://shipthis.co/container-tracking?container=${container || mbl}`,
    apiAdapterReady: true,
  });

  return links;
}

/**
 * Evaluate an operator-sealed maritime sighting event, computing deterministic FIPS SHA-256
 * audit digest and determining whether the ETA slip warrants a Demurrage Guard risk escalation.
 */
export function evaluateMaritimeSighting(
  input: MaritimeSightingInput,
  payloadString: string
): MaritimeSightingResult {
  const payloadSha256 = sha256HexSync(payloadString);

  let riskTier: MaritimeSightingResult["computedDemurrageRiskTier"] = "ON_TRACK";
  let reasonCode = "VESSEL_TRANSIT_ON_SCHEDULE";
  let reason = `Container ${input.iso6346 || "UNKNOWN"} / Vessel AIS sighting recorded with milestone "${input.milestoneStatus}" (ETA delta: ${input.etaDeltaHours}h).`;
  let remedy = "Maintain normal drayage gate booking schedule and verify empty return depot availability.";

  if (input.etaDeltaHours >= 72 || input.milestoneStatus === "AT_ANCHOR") {
    riskTier = "BREACHED_ESCALATE";
    reasonCode = "SEVERE_ETA_SLIP_OR_CONGESTION";
    reason = `Vessel/container transit delayed by ${input.etaDeltaHours} hours at ${input.milestoneStatus}. Demurrage clock exposure active at destination port.`;
    remedy = "File carrier free-time extension request and notify bonded warehouse logistics manager immediately.";
  } else if (input.etaDeltaHours >= 24) {
    riskTier = "WARNING_48H";
    reasonCode = "MODERATE_ETA_SLIP_WARNING";
    reason = `ETA slipped by ${input.etaDeltaHours} hours. Terminal free time buffer reduced.`;
    remedy = "Pre-book container chassis appointment to prevent last free day demurrage compounding.";
  }

  return {
    id: `sighting-${payloadSha256.slice(0, 12)}`,
    tenantId: input.tenantId,
    containerId: input.containerId ?? null,
    lotId: input.lotId ?? null,
    iso6346: (input.iso6346 ?? "MAEU8841209").toUpperCase(),
    imoNumber: input.imoNumber ?? "9632064",
    mmsiNumber: input.mmsiNumber ?? "219023845",
    providerSource: input.providerSource,
    milestoneStatus: input.milestoneStatus,
    etaDeltaHours: input.etaDeltaHours,
    computedDemurrageRiskTier: riskTier,
    formulaVersion: "maritime-sighting-eval-v1.0",
    payloadSha256,
    recordedByActorId: input.actorId,
    recordedAt: input.observedAt || new Date().toISOString(),
    reasonCode,
    reason,
    remedy,
  };
}

/**
 * Automated Port Arrival Log + Demurrage Guard calculation.
 * Translates AIS port-arrival slippage and terminal congestion into exact BigInt decimal exposure
 * and emits actionable DemurrageGuardAlert items inside Steward Logistics Control Tower.
 */
export function buildPortArrivalAndDemurrageAssessment(input: {
  tenantId: string;
  voyageId: string;
  containerId: string;
  iso6346: string;
  vesselName: string;
  imoNumber: string;
  mmsiNumber: string;
  carrierName: string;
  portUnlocode: string;
  eventType: PortArrivalLogEntry["eventType"];
  plannedEtaIso: string;
  observedEtaOrAtaIso: string;
  delayHours: number;
  portCongestionIndex: number;
  freeDaysAllocated: number;
  baseDaysInsideTerminal: number;
  customsCleared: boolean;
  adapterMode: PortArrivalLogEntry["adapterMode"];
  triggerSource?: DemurrageGuardAlert["triggerSource"];
  recordedAt?: string;
}): {
  arrivalLog: PortArrivalLogEntry;
  demurrage: DemurrageResult;
  alert: DemurrageGuardAlert;
} {
  const portMeta = PORT_CATALOG[input.portUnlocode.toUpperCase()] ?? {
    name: input.portUnlocode.toUpperCase(),
    terminalName: `${input.portUnlocode.toUpperCase()} Container Terminal`,
    countryCode: "NL",
    lat: 51.9556,
    lng: 4.0279,
  };

  const extraDwellDays = Math.max(0, Math.round(input.delayHours / 24));
  const projectedDaysInsideTerminal = Math.max(1, input.baseDaysInsideTerminal + extraDwellDays);

  const demurrage = evaluateDemurrageAndDetention({
    iso6346: input.iso6346,
    portUnlocode: input.portUnlocode,
    carrierName: input.carrierName,
    demurrageFreeDays: input.freeDaysAllocated,
    detentionFreeDays: 7,
    daysInsideTerminal: projectedDaysInsideTerminal,
    daysOutGatedWithEquipment: 4,
    chassisDailyUsd: input.portUnlocode === "USOAK" ? "45.0000" : "0.0000",
    portCongestionIndex: input.portCongestionIndex,
    customsCleared: input.customsCleared,
  });

  const recordedAt = input.recordedAt || new Date().toISOString();
  const canonicalPayload = JSON.stringify({
    tenantId: input.tenantId,
    containerId: input.containerId,
    iso6346: input.iso6346,
    portUnlocode: input.portUnlocode,
    eventType: input.eventType,
    delayHours: input.delayHours,
    projectedDaysInsideTerminal,
    totalAccruedUsd: demurrage.totalAccruedUsd,
    riskTier: demurrage.riskTier,
  });
  const payloadSha256 = sha256HexSync(canonicalPayload);

  const arrivalLog: PortArrivalLogEntry = {
    id: `arr-${payloadSha256.slice(0, 12)}`,
    tenantId: input.tenantId,
    voyageId: input.voyageId,
    containerId: input.containerId,
    iso6346: input.iso6346.toUpperCase(),
    vesselName: input.vesselName.toUpperCase(),
    imoNumber: input.imoNumber,
    mmsiNumber: input.mmsiNumber,
    portUnlocode: input.portUnlocode.toUpperCase(),
    portName: portMeta.name,
    terminalName: portMeta.terminalName,
    eventType: input.eventType,
    plannedEtaIso: input.plannedEtaIso,
    observedEtaOrAtaIso: input.observedEtaOrAtaIso,
    delayHours: input.delayHours,
    portCongestionIndex: input.portCongestionIndex,
    freeDaysAllocated: input.freeDaysAllocated,
    projectedDaysInsideTerminal,
    riskTier: demurrage.riskTier,
    estimatedDemurrageUsd: demurrage.totalAccruedUsd,
    projected7dUsd: demurrage.projected7dUsd,
    adapterMode: input.adapterMode,
    payloadSha256,
    code: demurrage.reasonCode,
    reason: demurrage.reason,
    remedy: demurrage.remedy,
    recordedAt,
  };

  const alert: DemurrageGuardAlert = {
    id: `alert-${payloadSha256.slice(0, 12)}`,
    tenantId: input.tenantId,
    containerId: input.containerId,
    iso6346: input.iso6346.toUpperCase(),
    vesselName: input.vesselName.toUpperCase(),
    portUnlocode: input.portUnlocode.toUpperCase(),
    riskTier: demurrage.riskTier,
    triggerSource: input.triggerSource ?? "AIS_ARRIVAL_SYNC",
    delayHours: input.delayHours,
    freeDaysAllocated: input.freeDaysAllocated,
    projectedDaysInTerminal: projectedDaysInsideTerminal,
    accruedUsd: demurrage.totalAccruedUsd,
    projected7dUsd: demurrage.projected7dUsd,
    congestionIndex: input.portCongestionIndex,
    code: demurrage.reasonCode,
    reason: demurrage.reason,
    remedy: demurrage.remedy,
    acknowledged: false,
    createdAt: recordedAt,
  };

  return { arrivalLog, demurrage, alert };
}
