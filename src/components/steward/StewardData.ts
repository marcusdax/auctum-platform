export interface StewardQueueLot {
  id: string;
  lotCode: string;
  province: string;
  altitudeBand: string;
  cultivar: string;
  cupScore: number;
  weightKg: number;
  cherryKg: number;
  paidPerLbUsd: number;
  marketBenchPerLbUsd: number;
  salePricePerLbUsd: number;
  collectorSharePct: number;
  daysToSettle: number;
  eudrDdsRef: string;
  sealCode: string;
  moisturePct: number;
  aw: number;
  overlapPct: number;
  weightVariancePct: number;
  status: "VERIFIED" | "REVIEW" | "FLAGGED";
  exceptionCode: string | null;
  exceptionSummary: string;
  remedyLabel: string;
  collectorHandle: string;
  farmerCount: number;
  viCheckInNote: string;
}

export const STEWARD_QUEUE_LOTS: StewardQueueLot[] = [
  {
    id: "st-2702",
    lotCode: "VN-DL-2702",
    province: "Đắk Lắk, Cư M'gar",
    altitudeBand: "760–880 m",
    cultivar: "TR4 Fine Robusta (Honey)",
    cupScore: 76.4,
    weightKg: 18400,
    cherryKg: 91000,
    paidToFarmerDisplay: undefined as never,
    paidPerLbUsd: 1.72,
    marketBenchPerLbUsd: 1.48,
    salePricePerLbUsd: 2.35,
    collectorSharePct: 16,
    daysToSettle: 9,
    eudrDdsRef: "EU-TRACES-2026-VN8842",
    sealCode: "SEAL-VN-8802",
    moisturePct: 11.7,
    aw: 0.56,
    overlapPct: 11.4,
    weightVariancePct: 0.3,
    status: "FLAGGED",
    exceptionCode: "GAP-3 + POLY-OVERLAP",
    exceptionSummary: "11.4% boundary overlap with adjacent parcel; payout elapsed 9 days (>7d SLA).",
    remedyLabel: "Run geopandas Split + Release Payout",
    collectorHandle: "Cư M'gar Collector #04",
    farmerCount: 42,
    viCheckInNote: "Hồ sơ thu mua 18.4 tấn Robusta mật ong — chờ xác nhận ranh giới thửa #14 trước khi giải ngân ZaloPay.",
  } as StewardQueueLot,
  {
    id: "st-2704",
    lotCode: "VN-GL-2704",
    province: "Gia Lai, Chư Prông",
    altitudeBand: "720–850 m",
    cultivar: "Fine Robusta Washed",
    cupScore: 81.5,
    weightKg: 17910,
    cherryKg: 88200,
    paidPerLbUsd: 3.18,
    marketBenchPerLbUsd: 1.48,
    salePricePerLbUsd: 4.15,
    collectorSharePct: 24,
    daysToSettle: 5,
    eudrDdsRef: "EU-TRACES-2026-VN8844",
    sealCode: "SEAL-VN-8804",
    moisturePct: 12.7,
    aw: 0.61,
    overlapPct: 0,
    weightVariancePct: 1.4,
    status: "REVIEW",
    exceptionCode: "NADE-2.0 + OCR-DELTA",
    exceptionSummary: "Collector retained 24% upside (>20% cap); BoL reads 17,659 kg (-1.4% variance) & 12.7% moisture.",
    remedyLabel: "Rebalance 80/20 Split + Tier-2 Quarantine",
    collectorHandle: "Gia Lai Collective #02",
    farmerCount: 38,
    viCheckInNote: "Đã cân tại kho Chư Prông, độ ẩm hơi cao sau mưa đầu mùa — đề nghị phơi lại 24h.",
  },
  {
    id: "st-2701",
    lotCode: "VN-DL-2701",
    province: "Đắk Lắk, Krông Pắc",
    altitudeBand: "820–980 m",
    cultivar: "Fine Robusta Natural",
    cupScore: 82.75,
    weightKg: 18000,
    cherryKg: 89100,
    paidPerLbUsd: 5.7,
    marketBenchPerLbUsd: 1.48,
    salePricePerLbUsd: 6.45,
    collectorSharePct: 14,
    daysToSettle: 3,
    eudrDdsRef: "EU-TRACES-2026-VN8841",
    sealCode: "SEAL-VN-8801",
    moisturePct: 11.2,
    aw: 0.55,
    overlapPct: 0,
    weightVariancePct: 0.15,
    status: "VERIFIED",
    exceptionCode: null,
    exceptionSummary: "All 5 badges verified. $5.70/lb pilot settlement settled before Tết SLA.",
    remedyLabel: "Issue Sealed Offer Proof",
    collectorHandle: "Karmic Circle Collector #01",
    farmerCount: 54,
    viCheckInNote: "Hoàn tất 18 tấn Robusta 82.75 điểm; biên lai ZaloPay đã gửi tới 54 hộ nông dân.",
  },
  {
    id: "st-2703",
    lotCode: "VN-LD-2703",
    province: "Lâm Đồng, Lạc Dương",
    altitudeBand: "1,480–1,640 m",
    cultivar: "Java Arabica Washed",
    cupScore: 86.0,
    weightKg: 12000,
    cherryKg: 61500,
    paidPerLbUsd: 8.0,
    marketBenchPerLbUsd: 2.38,
    salePricePerLbUsd: 9.4,
    collectorSharePct: 12,
    daysToSettle: 4,
    eudrDdsRef: "EU-TRACES-2026-LD9103",
    sealCode: "SEAL-LD-9103",
    moisturePct: 11.1,
    aw: 0.54,
    overlapPct: 0,
    weightVariancePct: 0.08,
    status: "VERIFIED",
    exceptionCode: null,
    exceptionSummary: "50% upside band unlocked (86+ SCA). Zero-PII Ring 2 offer ready.",
    remedyLabel: "Issue Sealed Offer Proof",
    collectorHandle: "Lạc Dương Highland Co-op",
    farmerCount: 29,
    viCheckInNote: "Lô Java Arabica Lạc Dương đạt 86 điểm; chứng thư EUDR và biên lai sàn $8.00/lb đã khóa chuỗi.",
  },
];

export const REGULATORY_TIMELINE = [
  { date: "30 Dec 2026", label: "EUDR Large & Medium Operators", scope: "EU customs hard gate (Reg. 2025/2650)" },
  { date: "06 Feb 2027", label: "Pilot Gate 1 (Pre-Tết)", scope: "100% verified 80+ lots settled in 3–7d" },
  { date: "01 Apr 2027", label: "AUCTUM M4 Billing Live", scope: "$499 Exporter / $1,499 Import House" },
  { date: "30 Jun 2027", label: "EUDR Micro & Small Operators", scope: "Deferred smallholder operator deadline" },
  { date: "30 Dec 2027", label: "Soluble Coffee Into EUDR", scope: "Robusta soluble / instant corridor scope" },
];

export const IMPORTER_COVENANT = [
  { clause: "01", title: "We never sell or rent your data", detail: "Zero ads, zero paid ranking, zero broker resale." },
  { clause: "02", title: "We never trade around you", detail: "AUCTUM never solicits an importer's collectors, farms, or roaster book." },
  { clause: "03", title: "Your vault, your keys", detail: "Full Ring 3 export at any time; tenant isolation with cryptographic tombstones." },
  { clause: "04", title: "Map, don't divert", detail: "Collectors keep selling to you; EUDR mapping stays an operational asset." },
  { clause: "05", title: "Fairness stays visible", detail: "Whether the floor was paid stays permanently public under Ring 1." },
];

export const CANOPY_WATCH_SERIES = [
  { quarter: "2019 Q2", ndvi: 0.77, ndwi: 0.28, shadeBandLow: 0.69, shadeBandHigh: 0.84 },
  { quarter: "2019 Q4", ndvi: 0.79, ndwi: 0.31, shadeBandLow: 0.70, shadeBandHigh: 0.85 },
  { quarter: "2020 Q2", ndvi: 0.75, ndwi: 0.26, shadeBandLow: 0.68, shadeBandHigh: 0.83 },
  { quarter: "2020 Q4", ndvi: 0.78, ndwi: 0.29, shadeBandLow: 0.70, shadeBandHigh: 0.85 },
  { quarter: "2021 Q2", ndvi: 0.74, ndwi: 0.24, shadeBandLow: 0.67, shadeBandHigh: 0.82 },
  { quarter: "2022 Q1", ndvi: 0.80, ndwi: 0.32, shadeBandLow: 0.71, shadeBandHigh: 0.86 },
  { quarter: "2023 Q2", ndvi: 0.72, ndwi: 0.22, shadeBandLow: 0.67, shadeBandHigh: 0.82 },
  { quarter: "2024 Q4", ndvi: 0.79, ndwi: 0.30, shadeBandLow: 0.70, shadeBandHigh: 0.85 },
  { quarter: "2025 Q4", ndvi: 0.78, ndwi: 0.28, shadeBandLow: 0.69, shadeBandHigh: 0.84 },
  { quarter: "2026 Q4", ndvi: 0.81, ndwi: 0.31, shadeBandLow: 0.71, shadeBandHigh: 0.86 },
];

export const GREEN_GRADE_CALIBRATION = [
  { lot: "VN-DL-2701", cat1Defects: 0, cat2Defects: 3, cameraScore: 82.9, graderScore: 82.75 },
  { lot: "VN-DL-2702", cat1Defects: 2, cat2Defects: 9, cameraScore: 76.8, graderScore: 76.4 },
  { lot: "VN-LD-2703", cat1Defects: 0, cat2Defects: 2, cameraScore: 85.8, graderScore: 86.0 },
  { lot: "VN-GL-2704", cat1Defects: 1, cat2Defects: 6, cameraScore: 81.1, graderScore: 81.5 },
  { lot: "CO-HU-2705", cat1Defects: 0, cat2Defects: 1, cameraScore: 87.2, graderScore: 87.0 },
];

export const SHAPLEY_6_ACTOR_DATA = [
  { actor: "Farmgate Floor + Share", usdPerLb: 3.42, sharePct: 19.0 },
  { actor: "Collector Service (≤20%)", usdPerLb: 0.24, sharePct: 1.3 },
  { actor: "Dry Mill & Export Freight", usdPerLb: 1.38, sharePct: 7.7 },
  { actor: "Steward / Importer Margin", usdPerLb: 1.85, sharePct: 10.3 },
  { actor: "Roaster Transformation", usdPerLb: 5.41, sharePct: 30.1 },
  { actor: "Retail / Cafe Extraction", usdPerLb: 5.7, sharePct: 31.6 },
];

export const POLYGON_PRESETS = {
  clean: {
    plotCode: "VN-DL-PLOT-088",
    coords: [
      [108.1124, 12.7122],
      [108.1141, 12.7122],
      [108.1141, 12.7138],
      [108.1124, 12.7138],
      [108.1124, 12.7122],
    ] as Array<[number, number]>,
  },
  overlap: {
    plotCode: "VN-DL-PLOT-014",
    coords: [
      [108.0412, 12.6681],
      [108.0431, 12.6681],
      [108.0431, 12.6699],
      [108.0412, 12.6699],
      [108.0412, 12.6681],
    ] as Array<[number, number]>,
  },
};

export const REGISTERED_NEIGHBOR_BBOXES: Array<{ plotCode: string; bbox: [number, number, number, number] }> = [
  { plotCode: "VN-DL-PLOT-013", bbox: [108.0422, 12.6685, 108.0445, 12.6708] },
  { plotCode: "VN-LD-PLOT-004", bbox: [108.4201, 12.0112, 108.4225, 12.0138] },
];
