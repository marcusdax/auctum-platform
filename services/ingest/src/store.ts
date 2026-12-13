import crypto from "node:crypto";
import {
  generateDeviceSigningIdentity,
  sealEvidencePacket,
  sha256Hex,
  type SealedPacket,
} from "../../../packages/chain/src/index.ts";
import {
  buildPortArrivalAndDemurrageAssessment,
  DEMO_VESSEL_TARGETS,
  roundSixDecimals,
  validateEudrPlotGeometry,
  type CustodyExceptionItem,
  type DemurrageGuardAlert,
  type DeskPairingPersona,
  type DeviceInboxTopic,
  type FieldActorRole,
  type FieldInstrumentMode,
  type KeyAttestationLevel,
  type MaritimeSightingResult,
  type PortArrivalLogEntry,
  type VesselTrackingTarget,
  type Wgs84Coord,
} from "../../../packages/domain/src/index.ts";
import type { DeskToolFlag } from "../../../packages/contracts/src/index.ts";

export interface DeviceInboxMessage {
  id: string;
  tenantId: string;
  deviceId: string;
  topic: DeviceInboxTopic;
  payload: Record<string, unknown>;
  payloadSha256: string;
  issuedBy: string;
  createdAt: string;
  ackedAt: string | null;
}

export interface TenantDeviceRecord {
  id: string;
  tenantId: string;
  label: string;
  publicKeyEd25519: string;
  publicKeyMlDsa: string | null;
  pairedAt: string;
  revokedAt: string | null;
  actorRole?: FieldActorRole;
  allowedModes?: FieldInstrumentMode[];
  regionShard?: string;
  keyAttestationLevel?: KeyAttestationLevel;
  lastHeartbeatAt?: string | null;
  lastSyncLatencyMs?: number | null;
  outboxPendingCount?: number;
  modelManifestSha256?: string | null;
}

export interface PairingCodeRecord {
  code: string;
  shortCode?: string;
  qrUri?: string;
  tenantId: string;
  createdBy: string;
  issuedByPersona?: DeskPairingPersona;
  actorRole?: FieldActorRole;
  allowedModes?: FieldInstrumentMode[];
  regionShard?: string;
  deviceLabel?: string;
  expiresAt: string;
  usedAt: string | null;
  consumedByDeviceId?: string | null;
}

export interface VaultPlotRecord {
  id: string;
  tenantId: string;
  farmerCode: string;
  countryCode: string;
  areaHa: string;
  geometryType: "Point" | "Polygon";
  coordinates: Wgs84Coord | Wgs84Coord[];
  bbox: [number, number, number, number];
  geometrySha256: string;
  packetRoot: string;
  overlappingPlotIds: string[];
  practice: boolean;
}

export interface VaultLotRecord {
  id: string;
  tenantId: string;
  lotCode: string;
  province: string;
  altitudeBand: string;
  cultivar: string;
  netG: number;
  cherryG: number;
  grade: string;
  cupScore: number;
  moisturePct: number;
  paidUsdPerLb: string;
  marketBenchUsdPerLb: string;
  salePriceUsdPerLb: string;
  farmerDirectUpsidePct: string;
  daysSinceDelivery: number;
  auditOutcome: "pass" | "conditional" | "fail" | "pending";
  documentWeightVariancePct: number;
  sealMismatch: boolean;
  openCanopyAlerts: number;
  plotIds: string[];
  intakeRoot: string;
  euTraceable: boolean;
  collectorCode: string;
  updatedAt: string;
}

export interface VaultContainerRecord {
  id: string;
  tenantId: string;
  iso6346: string;
  sealCode: string;
  scaleG: number;
  lotIds: string[];
  sealRoot: string;
  sealedAt: string;
}

export interface VaultDecisionRecord {
  id: string;
  tenantId: string;
  lotId: string | null;
  containerId: string | null;
  verdict: "ship" | "hold";
  reasons: Array<{ code: string; severity: string; reason: string; remedy: string }>;
  working: Record<string, unknown>;
  decidedBy: string;
  decidedAt: string;
  supersedes: string | null;
  note?: string;
}

export interface VaultFilingRecord {
  id: string;
  tenantId: string;
  containerId: string;
  status: "draft" | "ready" | "submitted" | "accepted" | "rejected";
  tracesReference: string | null;
  payload: Record<string, unknown>;
  payloadSha256: string;
  geojsonSha256: string;
  tracesCsv: string;
  submittedBy: string | null;
  submittedAt: string | null;
  createdAt: string;
}

export interface VaultCanopyAlert {
  id: string;
  tenantId: string;
  plotId: string;
  lossHa: string;
  sceneDates: string[];
  confidence: number;
  status: "open" | "appealed" | "dismissed" | "confirmed";
  summary: string;
  ndviSeries: Array<{ quarter: string; ndvi: number; ndwi: number; baselineCutoff?: boolean }>;
  createdAt: string;
}

export interface VaultOfferProof {
  proofId: string;
  offerId: string;
  tenantId: string;
  lotId: string;
  buyerName: string;
  watermarkId: string;
  expiresAt: string;
  openCount: number;
  grants: {
    discloseFarmerCode: boolean;
    discloseExactFarmgate: boolean;
    discloseCupperPanel: boolean;
  };
  claims: Record<string, unknown>;
  payloadSha256: string;
  merkleRoot: string;
  signatureHex: string;
  signerKeyId: string;
  createdAt: string;
}

export interface VaultOutboxEvent {
  eventId: string;
  tenantId: string;
  topic: string;
  payload: Record<string, unknown>;
  createdAt: string;
  publishedAt: string | null;
}

export interface VaultAuditRow {
  id: string;
  tenantId: string;
  action: string;
  actorUid: string;
  targetId: string;
  digestSha256: string;
  prevHash: string;
  leafHash: string;
  createdAt: string;
}

export interface VaultRetainedSample {
  id: string;
  tenantId: string;
  lotId: string;
  containerId: string | null;
  sealCode: string;
  panelBlindCode: string;
  sampleWeightG: number;
  storageTempC: number;
  relativeHumidityPct: number;
  pulledByActorId: string;
  pulledAt: string;
}

export interface VaultKeyRotationEvent {
  id: string;
  tenantId: string;
  deviceId: string;
  reason: "scheduled_rotation" | "suspected_compromise" | "device_decommissioned";
  previousKeySha256: string;
  newPublicKeyEd25519: string;
  newPublicKeyMlDsa: string | null;
  rotatedByActorId: string;
  rotatedAt: string;
}

export interface VaultPasskeyChallenge {
  challenge: string;
  tenantId: string;
  actorUid: string;
  ceremony: "registration" | "authentication";
  rpId: string;
  timeoutMs: number;
  createdAt: string;
  expiresAt: string;
}

export interface VaultScienceEvaluation {
  id: string;
  tenantId: string;
  lotId: string | null;
  plotId: string | null;
  engine: "gab_shelflife_ota" | "speclab_ftnir" | "canopy_sar_optical" | "dual_sided_green_grade";
  formulaVersion: string;
  verdict: string;
  reasonCode: string;
  advisoryOnly: boolean;
  payloadSha256: string;
  evaluatedBy: string;
  evaluatedAt: string;
}

export interface VaultLogisticsEvaluation {
  id: string;
  tenantId: string;
  subjectCode: string;
  kind:
    | "landed_cost"
    | "demurrage"
    | "corridor_carbon"
    | "customs_check"
    | "destination_route"
    | "maritime_sighting"
    | "port_arrival";
  formulaVersion: string;
  verdict: string;
  reasonCode: string;
  payloadSha256: string;
  evaluatedBy: string;
  evaluatedAt: string;
}

export interface TenantState {
  tenantId: string;
  name: string;
  plan: "exporter" | "import_house" | "trading_desk";
  flags: Record<DeskToolFlag, boolean>;
  devices: Map<string, TenantDeviceRecord>;
  pairingCodes: Map<string, PairingCodeRecord>;
  deviceInbox: DeviceInboxMessage[];
  packets: Map<string, { packet: SealedPacket; status: "accepted" | "rejected"; rejectCode?: string; rejectReason?: string; rejectRemedy?: string; receivedAt: string }>;
  plots: Map<string, VaultPlotRecord>;
  lots: Map<string, VaultLotRecord>;
  containers: Map<string, VaultContainerRecord>;
  decisions: VaultDecisionRecord[];
  filings: Map<string, VaultFilingRecord>;
  canopyAlerts: Map<string, VaultCanopyAlert>;
  proofs: Map<string, VaultOfferProof>;
  exceptions: Map<string, CustodyExceptionItem>;
  retainedSamples: Map<string, VaultRetainedSample>;
  keyRotations: VaultKeyRotationEvent[];
  passkeyChallenges: VaultPasskeyChallenge[];
  scienceEvaluations: VaultScienceEvaluation[];
  logisticsEvaluations: VaultLogisticsEvaluation[];
  vesselTargets: Map<string, VesselTrackingTarget>;
  portArrivalLogs: PortArrivalLogEntry[];
  maritimeSightings: MaritimeSightingResult[];
  demurrageAlerts: DemurrageGuardAlert[];
  voiceCheckins: Array<{
    id: string;
    tenantId: string;
    farmerCode: string;
    lotId: string;
    consentGranted: boolean;
    volumeKg: string;
    paidUsd: string;
    transcriptSha256: string;
    language: "vi" | "en";
    createdAt: string;
  }>;
  outbox: VaultOutboxEvent[];
  auditLog: VaultAuditRow[];
}

export const DEFAULT_TENANT_ID = "11111111-1111-4111-8111-111111111111";
export const SECONDARY_TENANT_ID = "22222222-2222-4222-8222-222222222222";
export const DEFAULT_DEVICE_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const tenants = new Map<string, TenantState>();

function seedDefaultTenant(): TenantState {
  const identity = generateDeviceSigningIdentity("vn-field-01");
  const now = "2026-12-11T09:00:00.000Z";

  const plotCoords88: Wgs84Coord[] = [
    [roundSixDecimals(108.1124), roundSixDecimals(12.7122)],
    [roundSixDecimals(108.1141), roundSixDecimals(12.7122)],
    [roundSixDecimals(108.1141), roundSixDecimals(12.7138)],
    [roundSixDecimals(108.1124), roundSixDecimals(12.7138)],
    [roundSixDecimals(108.1124), roundSixDecimals(12.7122)],
  ];
  const plotCoords13: Wgs84Coord[] = [
    [roundSixDecimals(108.0422), roundSixDecimals(12.6685)],
    [roundSixDecimals(108.0445), roundSixDecimals(12.6685)],
    [roundSixDecimals(108.0445), roundSixDecimals(12.6708)],
    [roundSixDecimals(108.0422), roundSixDecimals(12.6708)],
    [roundSixDecimals(108.0422), roundSixDecimals(12.6685)],
  ];
  const plotCoords14: Wgs84Coord[] = [
    [roundSixDecimals(108.0412), roundSixDecimals(12.6681)],
    [roundSixDecimals(108.0431), roundSixDecimals(12.6681)],
    [roundSixDecimals(108.0431), roundSixDecimals(12.6699)],
    [roundSixDecimals(108.0412), roundSixDecimals(12.6699)],
    [roundSixDecimals(108.0412), roundSixDecimals(12.6681)],
  ];
  const plotCoords04: Wgs84Coord[] = [
    [roundSixDecimals(108.4201), roundSixDecimals(12.0112)],
    [roundSixDecimals(108.4225), roundSixDecimals(12.0112)],
    [roundSixDecimals(108.4225), roundSixDecimals(12.0138)],
    [roundSixDecimals(108.4201), roundSixDecimals(12.0138)],
    [roundSixDecimals(108.4201), roundSixDecimals(12.0112)],
  ];

  const v88 = validateEudrPlotGeometry({
    plotId: "VN-DL-PLOT-088",
    farmerCode: "FC-DL-088",
    countryCode: "VN",
    geometryType: "Polygon",
    coordinates: plotCoords88,
    packetRoot: "0".repeat(64),
  });
  const v13 = validateEudrPlotGeometry({
    plotId: "VN-DL-PLOT-013",
    farmerCode: "FC-DL-013",
    countryCode: "VN",
    geometryType: "Polygon",
    coordinates: plotCoords13,
    packetRoot: "0".repeat(64),
  });
  const v14 = validateEudrPlotGeometry({
    plotId: "VN-DL-PLOT-014",
    farmerCode: "FC-DL-014",
    countryCode: "VN",
    geometryType: "Polygon",
    coordinates: plotCoords14,
    packetRoot: "0".repeat(64),
  });
  const v04 = validateEudrPlotGeometry({
    plotId: "VN-LD-PLOT-004",
    farmerCode: "FC-LD-004",
    countryCode: "VN",
    geometryType: "Polygon",
    coordinates: plotCoords04,
    packetRoot: "0".repeat(64),
  });

  const samplePacket = sealEvidencePacket({
    tenantId: DEFAULT_TENANT_ID,
    deviceId: DEFAULT_DEVICE_ID,
    kind: "plot.sealed",
    sealedAt: now,
    records: [
      { id: "rec-088", kind: "plot.sealed", tenantId: DEFAULT_TENANT_ID, sealedAt: now, payload: { plotId: "VN-DL-PLOT-088", farmerCode: "FC-DL-088" } },
      { id: "rec-004", kind: "plot.sealed", tenantId: DEFAULT_TENANT_ID, sealedAt: now, payload: { plotId: "VN-LD-PLOT-004", farmerCode: "FC-LD-004" } },
    ],
    identity,
  });

  const state: TenantState = {
    tenantId: DEFAULT_TENANT_ID,
    name: "Nordic & Highlands Coffee Importers",
    plan: "import_house",
    flags: {
      operator_filing_desk: true,
      network_register: true,
      container_seal: true,
      ship_hold_gate: true,
      shipping_doc_reader: true,
      passthrough_monitor: true,
      collector_voice_check: true,
      canopy_watch: true,
      false_forest_appeal: true,
      green_grade_camera: true,
      sealed_offer_proof: true,
      offer_price_band: true,
      ask_the_ledger: true,
    },
    devices: new Map([
      [
        DEFAULT_DEVICE_ID,
        {
          id: DEFAULT_DEVICE_ID,
          tenantId: DEFAULT_TENANT_ID,
          label: "Cư M'gar Field Handset #01",
          publicKeyEd25519: identity.publicKeyPem,
          publicKeyMlDsa: identity.mlDsa87PublicKeySha256 ?? null,
          pairedAt: now,
          revokedAt: null,
          actorRole: "collector",
          allowedModes: ["PLOT_WALK", "HARVEST"],
          regionShard: "vn-central-highlands",
          keyAttestationLevel: "strongbox",
          lastHeartbeatAt: now,
          lastSyncLatencyMs: 118,
          outboxPendingCount: 0,
          modelManifestSha256: null,
        },
      ],
    ]),
    pairingCodes: new Map(),
    deviceInbox: [],
    packets: new Map([[samplePacket.merkleRoot, { packet: samplePacket, status: "accepted", receivedAt: now }]]),
    plots: new Map([
      [
        "VN-DL-PLOT-088",
        {
          id: "VN-DL-PLOT-088",
          tenantId: DEFAULT_TENANT_ID,
          farmerCode: "FC-DL-088",
          countryCode: "VN",
          areaHa: "3.2800",
          geometryType: "Polygon",
          coordinates: plotCoords88,
          bbox: v88.bbox,
          geometrySha256: sha256Hex(plotCoords88),
          packetRoot: samplePacket.merkleRoot,
          overlappingPlotIds: [],
          practice: false,
        },
      ],
      [
        "VN-DL-PLOT-013",
        {
          id: "VN-DL-PLOT-013",
          tenantId: DEFAULT_TENANT_ID,
          farmerCode: "FC-DL-013",
          countryCode: "VN",
          areaHa: "6.4200",
          geometryType: "Polygon",
          coordinates: plotCoords13,
          bbox: v13.bbox,
          geometrySha256: sha256Hex(plotCoords13),
          packetRoot: samplePacket.merkleRoot,
          overlappingPlotIds: ["VN-DL-PLOT-014"],
          practice: false,
        },
      ],
      [
        "VN-DL-PLOT-014",
        {
          id: "VN-DL-PLOT-014",
          tenantId: DEFAULT_TENANT_ID,
          farmerCode: "FC-DL-014",
          countryCode: "VN",
          areaHa: "4.1200",
          geometryType: "Polygon",
          coordinates: plotCoords14,
          bbox: v14.bbox,
          geometrySha256: sha256Hex(plotCoords14),
          packetRoot: samplePacket.merkleRoot,
          overlappingPlotIds: ["VN-DL-PLOT-013"],
          practice: false,
        },
      ],
      [
        "VN-LD-PLOT-004",
        {
          id: "VN-LD-PLOT-004",
          tenantId: DEFAULT_TENANT_ID,
          farmerCode: "FC-LD-004",
          countryCode: "VN",
          areaHa: "7.5400",
          geometryType: "Polygon",
          coordinates: plotCoords04,
          bbox: v04.bbox,
          geometrySha256: sha256Hex(plotCoords04),
          packetRoot: samplePacket.merkleRoot,
          overlappingPlotIds: [],
          practice: false,
        },
      ],
    ]),
    lots: new Map([
      [
        "VN-DL-2701",
        {
          id: "VN-DL-2701",
          tenantId: DEFAULT_TENANT_ID,
          lotCode: "VN-DL-2701",
          province: "Đắk Lắk, Krông Pắc",
          altitudeBand: "820-980 m",
          cultivar: "Fine Robusta Natural",
          netG: 18000000,
          cherryG: 89100000,
          grade: "CQI 82.75 Fine Robusta",
          cupScore: 82.75,
          moisturePct: 11.2,
          paidUsdPerLb: "5.7000",
          marketBenchUsdPerLb: "1.4800",
          salePriceUsdPerLb: "6.4500",
          farmerDirectUpsidePct: "86.0000",
          daysSinceDelivery: 3,
          auditOutcome: "pass",
          documentWeightVariancePct: 0.15,
          sealMismatch: false,
          openCanopyAlerts: 0,
          plotIds: ["VN-DL-PLOT-088"],
          intakeRoot: samplePacket.merkleRoot,
          euTraceable: true,
          collectorCode: "COL-KR-01",
          updatedAt: now,
        },
      ],
      [
        "VN-LD-2703",
        {
          id: "VN-LD-2703",
          tenantId: DEFAULT_TENANT_ID,
          lotCode: "VN-LD-2703",
          province: "Lâm Đồng, Lạc Dương",
          altitudeBand: "1,480-1,640 m",
          cultivar: "Java Arabica Washed",
          netG: 12000000,
          cherryG: 61500000,
          grade: "SCA 86.00 Specialty",
          cupScore: 86.0,
          moisturePct: 11.1,
          paidUsdPerLb: "8.0000",
          marketBenchUsdPerLb: "2.3800",
          salePriceUsdPerLb: "9.4000",
          farmerDirectUpsidePct: "88.0000",
          daysSinceDelivery: 4,
          auditOutcome: "pass",
          documentWeightVariancePct: 0.08,
          sealMismatch: false,
          openCanopyAlerts: 0,
          plotIds: ["VN-LD-PLOT-004"],
          intakeRoot: samplePacket.merkleRoot,
          euTraceable: true,
          collectorCode: "COL-LD-03",
          updatedAt: now,
        },
      ],
      [
        "VN-DL-2702",
        {
          id: "VN-DL-2702",
          tenantId: DEFAULT_TENANT_ID,
          lotCode: "VN-DL-2702",
          province: "Đắk Lắk, Cư M'gar",
          altitudeBand: "760-880 m",
          cultivar: "TR4 Fine Robusta (Honey)",
          netG: 18400000,
          cherryG: 91000000,
          grade: "CQI 76.40 Quality Track",
          cupScore: 76.4,
          moisturePct: 11.7,
          paidUsdPerLb: "1.7200",
          marketBenchUsdPerLb: "1.4800",
          salePriceUsdPerLb: "2.3500",
          farmerDirectUpsidePct: "84.0000",
          daysSinceDelivery: 9,
          auditOutcome: "pass",
          documentWeightVariancePct: 0.3,
          sealMismatch: false,
          openCanopyAlerts: 1,
          plotIds: ["VN-DL-PLOT-014", "VN-DL-PLOT-013"],
          intakeRoot: samplePacket.merkleRoot,
          euTraceable: false,
          collectorCode: "COL-CM-04",
          updatedAt: now,
        },
      ],
      [
        "VN-GL-2704",
        {
          id: "VN-GL-2704",
          tenantId: DEFAULT_TENANT_ID,
          lotCode: "VN-GL-2704",
          province: "Gia Lai, Chư Prông",
          altitudeBand: "720-850 m",
          cultivar: "Fine Robusta Washed",
          netG: 17910000,
          cherryG: 88200000,
          grade: "CQI 81.50 Fine Robusta",
          cupScore: 81.5,
          moisturePct: 12.7,
          paidUsdPerLb: "3.1800",
          marketBenchUsdPerLb: "1.4800",
          salePriceUsdPerLb: "4.1500",
          farmerDirectUpsidePct: "76.0000",
          daysSinceDelivery: 5,
          auditOutcome: "conditional",
          documentWeightVariancePct: 1.4,
          sealMismatch: false,
          openCanopyAlerts: 0,
          plotIds: ["VN-DL-PLOT-088"],
          intakeRoot: samplePacket.merkleRoot,
          euTraceable: true,
          collectorCode: "COL-GL-02",
          updatedAt: now,
        },
      ],
    ]),
    containers: new Map([
      [
        "CNT-VN-2026-001",
        {
          id: "CNT-VN-2026-001",
          tenantId: DEFAULT_TENANT_ID,
          iso6346: "MAEU8841209",
          sealCode: "SEAL-VN-8801",
          scaleG: 30018000, // 18000 kg + 12000 kg = 30,000,000 g + 0.06% variance (within 0.5%)
          lotIds: ["VN-DL-2701", "VN-LD-2703"],
          sealRoot: samplePacket.merkleRoot,
          sealedAt: now,
        },
      ],
      [
        "CNT-VN-2026-002",
        {
          id: "CNT-VN-2026-002",
          tenantId: DEFAULT_TENANT_ID,
          iso6346: "MSCU9103442",
          sealCode: "SEAL-VN-8802",
          scaleG: 18400000,
          lotIds: ["VN-DL-2702"],
          sealRoot: samplePacket.merkleRoot,
          sealedAt: now,
        },
      ],
    ]),
    decisions: [],
    filings: new Map(),
    canopyAlerts: new Map([
      [
        "CA-2026-014",
        {
          id: "CA-2026-014",
          tenantId: DEFAULT_TENANT_ID,
          plotId: "VN-DL-PLOT-014",
          lossHa: "0.2400",
          sceneDates: ["2020-12-18", "2023-03-14", "2026-11-28"],
          confidence: 0.74,
          status: "open",
          summary:
            "Seasonal post-harvest shade-tree pruning detected on 0.24 ha in Cư M'gar; NDVI recovered above 0.78 baseline in Q4. Review-only flag — does not auto-hold shipment.",
          ndviSeries: [
            { quarter: "2019 Q4", ndvi: 0.79, ndwi: 0.31 },
            { quarter: "2020 Q4", ndvi: 0.78, ndwi: 0.29, baselineCutoff: true },
            { quarter: "2021 Q2", ndvi: 0.71, ndwi: 0.24 },
            { quarter: "2023 Q2", ndvi: 0.69, ndwi: 0.21 },
            { quarter: "2024 Q4", ndvi: 0.79, ndwi: 0.30 },
            { quarter: "2026 Q4", ndvi: 0.81, ndwi: 0.31 },
          ],
          createdAt: now,
        },
      ],
    ]),
    proofs: new Map(),
    exceptions: new Map([
      [
        "EX-2702",
        {
          id: "EX-2702",
          tenantId: DEFAULT_TENANT_ID,
          lotId: "VN-DL-2702",
          supplierCode: "COL-CM-04",
          tier: 3,
          code: "GAP-3 + POLY-OVERLAP",
          title: "Boundary Overlap & 9-Day Payout SLA Breach",
          summary: "11.4% boundary overlap between VN-DL-PLOT-014 and VN-DL-PLOT-013; payout elapsed 9 days (>7d SLA).",
          detectedByActorId: "ingest-validator",
          detectedAt: now,
          status: "QUARANTINE_HOLD",
          slaDeadlineAt: "2026-12-13T09:00:00.000Z",
          blindSampleRef: null,
          reviewedByActorId: null,
          reviewedAt: null,
          dispositionAction: null,
          reason: null,
          remedy: null,
          clientMutationId: null,
        },
      ],
      [
        "EX-2704",
        {
          id: "EX-2704",
          tenantId: DEFAULT_TENANT_ID,
          lotId: "VN-GL-2704",
          supplierCode: "COL-GL-02",
          tier: 2,
          code: "NADE-2.0 + OCR-DELTA",
          title: "Collector Split 24% & Moisture/Weight Variance",
          summary: "Collector retained 24% upside (>20% cap); BoL reads -1.4% variance & 12.7% moisture.",
          detectedByActorId: "doc-reader-service",
          detectedAt: now,
          status: "BLIND_PANEL_REQUIRED",
          slaDeadlineAt: "2026-12-14T09:00:00.000Z",
          blindSampleRef: "BLIND-GL-2704-A",
          reviewedByActorId: null,
          reviewedAt: null,
          dispositionAction: null,
          reason: null,
          remedy: null,
          clientMutationId: null,
        },
      ],
    ]),
    retainedSamples: new Map([
      [
        "BLIND-GL-2704-A",
        {
          id: "RS-2704-A",
          tenantId: DEFAULT_TENANT_ID,
          lotId: "VN-GL-2704",
          containerId: null,
          sealCode: "SEAL-VN-8804",
          panelBlindCode: "BLIND-GL-2704-A",
          sampleWeightG: 350,
          storageTempC: 12.0,
          relativeHumidityPct: 51.0,
          pulledByActorId: "intake-clerk-02",
          pulledAt: now,
        },
      ],
    ]),
    keyRotations: [],
    passkeyChallenges: [],
    scienceEvaluations: [],
    logisticsEvaluations: [],
    vesselTargets: new Map(
      DEMO_VESSEL_TARGETS.map((v) => [v.containerId ?? v.iso6346 ?? v.vesselName, { ...v }])
    ),
    portArrivalLogs: (() => {
      const a1 = buildPortArrivalAndDemurrageAssessment({
        tenantId: DEFAULT_TENANT_ID,
        voyageId: "voy-cnt-vn-2026-001",
        containerId: "CNT-VN-2026-001",
        iso6346: "MAEU8841209",
        vesselName: "MAERSK MC-KINNEY MOLLER",
        imoNumber: "9632064",
        mmsiNumber: "219023845",
        carrierName: "Maersk AE7 String",
        portUnlocode: "NLRTM",
        eventType: "EXPECTED_ARRIVAL",
        plannedEtaIso: "2026-12-18T14:00:00Z",
        observedEtaOrAtaIso: "2026-12-20T18:00:00Z",
        delayHours: 52,
        portCongestionIndex: 62,
        freeDaysAllocated: 5,
        baseDaysInsideTerminal: 2,
        customsCleared: true,
        adapterMode: "HYBRID_AIS_SIMULATED",
        triggerSource: "SEED_WATCHDOG",
        recordedAt: now,
      });
      const a2 = buildPortArrivalAndDemurrageAssessment({
        tenantId: DEFAULT_TENANT_ID,
        voyageId: "voy-cnt-vn-2026-003",
        containerId: "CNT-VN-2026-003",
        iso6346: "MSCU9103442",
        vesselName: "MSC GULSUN",
        imoNumber: "9839430",
        mmsiNumber: "354218000",
        carrierName: "MSC Pearl Pacific Loop",
        portUnlocode: "USOAK",
        eventType: "PILOT_BOARDED",
        plannedEtaIso: "2026-12-21T08:00:00Z",
        observedEtaOrAtaIso: "2026-12-26T20:00:00Z",
        delayHours: 132,
        portCongestionIndex: 82,
        freeDaysAllocated: 4,
        baseDaysInsideTerminal: 2,
        customsCleared: false,
        adapterMode: "HYBRID_AIS_SIMULATED",
        triggerSource: "SEED_WATCHDOG",
        recordedAt: now,
      });
      return [a2.arrivalLog, a1.arrivalLog];
    })(),
    maritimeSightings: [],
    demurrageAlerts: (() => {
      const a1 = buildPortArrivalAndDemurrageAssessment({
        tenantId: DEFAULT_TENANT_ID,
        voyageId: "voy-cnt-vn-2026-001",
        containerId: "CNT-VN-2026-001",
        iso6346: "MAEU8841209",
        vesselName: "MAERSK MC-KINNEY MOLLER",
        imoNumber: "9632064",
        mmsiNumber: "219023845",
        carrierName: "Maersk AE7 String",
        portUnlocode: "NLRTM",
        eventType: "EXPECTED_ARRIVAL",
        plannedEtaIso: "2026-12-18T14:00:00Z",
        observedEtaOrAtaIso: "2026-12-20T18:00:00Z",
        delayHours: 52,
        portCongestionIndex: 62,
        freeDaysAllocated: 5,
        baseDaysInsideTerminal: 2,
        customsCleared: true,
        adapterMode: "HYBRID_AIS_SIMULATED",
        triggerSource: "SEED_WATCHDOG",
        recordedAt: now,
      });
      const a2 = buildPortArrivalAndDemurrageAssessment({
        tenantId: DEFAULT_TENANT_ID,
        voyageId: "voy-cnt-vn-2026-003",
        containerId: "CNT-VN-2026-003",
        iso6346: "MSCU9103442",
        vesselName: "MSC GULSUN",
        imoNumber: "9839430",
        mmsiNumber: "354218000",
        carrierName: "MSC Pearl Pacific Loop",
        portUnlocode: "USOAK",
        eventType: "PILOT_BOARDED",
        plannedEtaIso: "2026-12-21T08:00:00Z",
        observedEtaOrAtaIso: "2026-12-26T20:00:00Z",
        delayHours: 132,
        portCongestionIndex: 82,
        freeDaysAllocated: 4,
        baseDaysInsideTerminal: 2,
        customsCleared: false,
        adapterMode: "HYBRID_AIS_SIMULATED",
        triggerSource: "SEED_WATCHDOG",
        recordedAt: now,
      });
      return [a2.alert, a1.alert];
    })(),
    voiceCheckins: [],
    outbox: [],
    auditLog: [],
  };

  return state;
}

function seedSecondaryTenant(): TenantState {
  const s: TenantState = {
    tenantId: SECONDARY_TENANT_ID,
    name: "Alpine Roasters Zurich (Isolated Tenant)",
    plan: "trading_desk",
    flags: {
      operator_filing_desk: true,
      network_register: true,
      container_seal: true,
      ship_hold_gate: true,
      shipping_doc_reader: true,
      passthrough_monitor: true,
      collector_voice_check: false,
      canopy_watch: true,
      false_forest_appeal: true,
      green_grade_camera: true,
      sealed_offer_proof: true,
      offer_price_band: true,
      ask_the_ledger: true,
    },
    devices: new Map(),
    pairingCodes: new Map(),
    deviceInbox: [],
    packets: new Map(),
    plots: new Map([
      [
        "CO-HU-PLOT-999",
        {
          id: "CO-HU-PLOT-999",
          tenantId: SECONDARY_TENANT_ID,
          farmerCode: "SECRET-ZURICH-FARMER-999",
          countryCode: "CO",
          areaHa: "2.1000",
          geometryType: "Point",
          coordinates: [-75.560000, 2.530000],
          bbox: [-75.56, 2.53, -75.56, 2.53],
          geometrySha256: "f".repeat(64),
          packetRoot: "a".repeat(64),
          overlappingPlotIds: [],
          practice: false,
        },
      ],
    ]),
    lots: new Map([
      [
        "CO-HU-999",
        {
          id: "CO-HU-999",
          tenantId: SECONDARY_TENANT_ID,
          lotCode: "CO-HU-999",
          province: "Huila, Pitalito",
          altitudeBand: "1,750 m",
          cultivar: "Pink Bourbon",
          netG: 5000000,
          cherryG: 25000000,
          grade: "SCA 88.25 Private Reserve",
          cupScore: 88.25,
          moisturePct: 11.0,
          paidUsdPerLb: "9.2000",
          marketBenchUsdPerLb: "2.4500",
          salePriceUsdPerLb: "12.5000",
          farmerDirectUpsidePct: "90.0000",
          daysSinceDelivery: 2,
          auditOutcome: "pass",
          documentWeightVariancePct: 0.05,
          sealMismatch: false,
          openCanopyAlerts: 0,
          plotIds: ["CO-HU-PLOT-999"],
          intakeRoot: "a".repeat(64),
          euTraceable: true,
          collectorCode: "SECRET-ZURICH-COL",
          updatedAt: "2026-12-11T09:00:00.000Z",
        },
      ],
    ]),
    containers: new Map(),
    decisions: [],
    filings: new Map(),
    canopyAlerts: new Map(),
    proofs: new Map(),
    exceptions: new Map([
      [
        "EX-ZURICH-999",
        {
          id: "EX-ZURICH-999",
          tenantId: SECONDARY_TENANT_ID,
          lotId: "CO-HU-999",
          supplierCode: "SECRET-ZURICH-COL",
          tier: 1,
          code: "SECRET-DOC-DELTA",
          title: "Confidential Secondary Tenant Notice",
          summary: "Isolated Zurich exception record that must never leak across tenants.",
          detectedByActorId: "zurich-bot",
          detectedAt: "2026-12-11T09:00:00.000Z",
          status: "OPEN",
          slaDeadlineAt: "2026-12-15T09:00:00.000Z",
          blindSampleRef: null,
          reviewedByActorId: null,
          reviewedAt: null,
          dispositionAction: null,
          reason: null,
          remedy: null,
          clientMutationId: null,
        },
      ],
    ]),
    retainedSamples: new Map(),
    keyRotations: [],
    passkeyChallenges: [],
    scienceEvaluations: [],
    logisticsEvaluations: [],
    vesselTargets: new Map(),
    portArrivalLogs: [],
    maritimeSightings: [],
    demurrageAlerts: [],
    voiceCheckins: [],
    outbox: [],
    auditLog: [],
  };
  return s;
}

export function getTenantVault(tenantId: string = DEFAULT_TENANT_ID): TenantState {
  if (!tenants.has(DEFAULT_TENANT_ID)) {
    tenants.set(DEFAULT_TENANT_ID, seedDefaultTenant());
  }
  if (!tenants.has(SECONDARY_TENANT_ID)) {
    tenants.set(SECONDARY_TENANT_ID, seedSecondaryTenant());
  }
  const existing = tenants.get(tenantId);
  if (existing) return existing;
  // Create empty tenant vault when unknown tenant UUID is requested cleanly
  const fresh: TenantState = {
    tenantId,
    name: `Tenant ${tenantId.slice(0, 8)}`,
    plan: "exporter",
    flags: { ...tenants.get(DEFAULT_TENANT_ID)!.flags },
    devices: new Map(),
    pairingCodes: new Map(),
    deviceInbox: [],
    packets: new Map(),
    plots: new Map(),
    lots: new Map(),
    containers: new Map(),
    decisions: [],
    filings: new Map(),
    canopyAlerts: new Map(),
    proofs: new Map(),
    exceptions: new Map(),
    retainedSamples: new Map(),
    keyRotations: [],
    passkeyChallenges: [],
    scienceEvaluations: [],
    logisticsEvaluations: [],
    vesselTargets: new Map(),
    portArrivalLogs: [],
    maritimeSightings: [],
    demurrageAlerts: [],
    voiceCheckins: [],
    outbox: [],
    auditLog: [],
  };
  tenants.set(tenantId, fresh);
  return fresh;
}

export function findProofAcrossTenants(proofId: string): VaultOfferProof | null {
  getTenantVault(DEFAULT_TENANT_ID);
  for (const t of tenants.values()) {
    const p = t.proofs.get(proofId);
    if (p) return p;
  }
  return null;
}

export function appendAuditRow(
  tenant: TenantState,
  input: { action: string; actorUid: string; targetId: string; payload: unknown }
): VaultAuditRow {
  const prevHash = tenant.auditLog.length > 0 ? tenant.auditLog[tenant.auditLog.length - 1].leafHash : "0".repeat(64);
  const digestSha256 = sha256Hex(input.payload);
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const leafHash = sha256Hex({ prevHash, id, action: input.action, actorUid: input.actorUid, targetId: input.targetId, digestSha256, createdAt });
  const row: VaultAuditRow = {
    id,
    tenantId: tenant.tenantId,
    action: input.action,
    actorUid: input.actorUid,
    targetId: input.targetId,
    digestSha256,
    prevHash,
    leafHash,
    createdAt,
  };
  tenant.auditLog.push(row);
  return row;
}

export function recordScienceEvaluation(
  tenant: TenantState,
  input: {
    lotId?: string | null;
    plotId?: string | null;
    engine: VaultScienceEvaluation["engine"];
    formulaVersion: string;
    verdict: string;
    reasonCode: string;
    advisoryOnly: boolean;
    payload: unknown;
    evaluatedBy: string;
  }
): VaultScienceEvaluation {
  // Enforce zero-polymorphic-FK XOR parity with Postgres chk_science_subject_xor
  const lotId = input.lotId ?? null;
  const plotId = lotId ? null : input.plotId ?? null;
  const evaluatedAt = new Date().toISOString();
  const payloadSha256 = sha256Hex({
    tenantId: tenant.tenantId,
    lotId,
    plotId,
    engine: input.engine,
    formulaVersion: input.formulaVersion,
    verdict: input.verdict,
    reasonCode: input.reasonCode,
    payload: input.payload,
  });
  const row: VaultScienceEvaluation = {
    id: crypto.randomUUID(),
    tenantId: tenant.tenantId,
    lotId,
    plotId,
    engine: input.engine,
    formulaVersion: input.formulaVersion,
    verdict: input.verdict,
    reasonCode: input.reasonCode,
    advisoryOnly: input.advisoryOnly,
    payloadSha256,
    evaluatedBy: input.evaluatedBy,
    evaluatedAt,
  };
  tenant.scienceEvaluations.push(row);
  return row;
}

export function recordLogisticsEvaluation(
  tenant: TenantState,
  input: {
    subjectCode: string;
    kind: VaultLogisticsEvaluation["kind"];
    formulaVersion: string;
    verdict: string;
    reasonCode: string;
    payload: unknown;
    evaluatedBy: string;
  }
): VaultLogisticsEvaluation {
  const evaluatedAt = new Date().toISOString();
  const payloadSha256 = sha256Hex({
    tenantId: tenant.tenantId,
    subjectCode: input.subjectCode,
    kind: input.kind,
    formulaVersion: input.formulaVersion,
    verdict: input.verdict,
    reasonCode: input.reasonCode,
    payload: input.payload,
  });
  const row: VaultLogisticsEvaluation = {
    id: crypto.randomUUID(),
    tenantId: tenant.tenantId,
    subjectCode: input.subjectCode,
    kind: input.kind,
    formulaVersion: input.formulaVersion,
    verdict: input.verdict,
    reasonCode: input.reasonCode,
    payloadSha256,
    evaluatedBy: input.evaluatedBy,
    evaluatedAt,
  };
  tenant.logisticsEvaluations.push(row);
  return row;
}
