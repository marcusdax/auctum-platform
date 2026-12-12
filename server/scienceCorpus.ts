export interface ScienceCorpusItem {
  id: string;
  source: "Nature.com" | "Hugging Face" | "K-Dense" | "GitHub OSS" | "masternex.os" | "AUCTUM Lot";
  category: "agronomy" | "pathology" | "fermentation" | "roasting" | "compliance" | "lot";
  title: string;
  citation: string;
  url: string;
  summary: string;
  metrics: string[];
  searchableText: string;
}

export const SCIENCE_CORPUS: ScienceCorpusItem[] = [
  {
    id: "nature-thermal-resilience",
    source: "Nature.com",
    category: "agronomy",
    title: "Thermal Niches, Nighttime Respiration & Sucrose Retention in Coffea arabica",
    citation: "Nature Climate Change / Scientific Reports — Specialty Coffee Thermal Physiology Synthesis",
    url: "https://www.nature.com/search?q=Coffea+arabica+temperature+sucrose",
    summary:
      "Coffea arabica exhibits peak net photosynthetic efficiency between 18°C and 24°C. Sustained nighttime minimums above 21°C accelerate dark respiration, depleting endosperm sucrose precursors and reducing sensory clarity by 1.8–3.2 SCA points unless buffered by 35–45% agroforestry canopy shade.",
    metrics: ["Optimum Day: 18–24°C", "Night Ceiling: <=21°C", "Shade Buffer: 35–45% canopy", "VPD Target: 0.8–1.4 kPa"],
    searchableText:
      "Coffea arabica thermal resilience nighttime respiration sucrose depletion climate adaptation shade agroforestry vapor pressure deficit VPD elevation heat stress leaf stomatal conductance Nature.com",
  },
  {
    id: "nature-fermentation-vocs",
    source: "Nature.com",
    category: "fermentation",
    title: "HS-GC-MS Volatile Organic Compound Evolution in Controlled Coffee Fermentation",
    citation: "Scientific Reports (Nature Portfolio) — Microbial Metabolomics in Anaerobic Coffee Processing",
    url: "https://www.nature.com/search?q=coffee+fermentation+volatile+organic+compounds+HS-GC-MS",
    summary:
      "Inoculated and wild anaerobic lactic fermentations maximize desirable fruit esters (ethyl butyrate, isoamyl acetate) when mucilage pH is halted between 4.15 and 4.45 at 16–20°C. Extending fermentation past pH 3.90 drives acetic acid and phenolic over-fermentation defects.",
    metrics: ["Target pH Halt: 4.15–4.45", "Tank Temp: 16–20°C", "Starting Brix: 20–24°", "Esters Peak: 36–60h"],
    searchableText:
      "coffee fermentation anaerobic lactic carbonic maceration HS-GC-MS volatile organic compounds VOC esters pH 4.2 Brix mucilage yeast Lactobacillus acetic defect washed natural honey processing Nature.com",
  },
  {
    id: "nature-shade-carbon",
    source: "Nature.com",
    category: "agronomy",
    title: "Agroforestry Canopy Diversity, NDVI Stability & Soil Carbon in Smallholder Coffee",
    citation: "Nature Sustainability — Shade-Grown Coffee Carbon & Spectral Vegetation Benchmarks",
    url: "https://www.nature.com/search?q=agroforestry+coffee+NDVI+soil+carbon",
    summary:
      "Multi-strata shade coffee plots maintain Sentinel-2 NDVI values between 0.68 and 0.84 during dry transitions while sequestering 1.4–2.9 tC/ha/yr. NDWI drops below 0.15 signal acute drought stress requiring mulch retention and deficit irrigation.",
    metrics: ["Healthy NDVI: 0.68–0.84", "Drought Alert NDWI: <0.15", "SOC Gain: 1.4–2.9 tC/ha/yr", "EUDR Baseline: Dec 31, 2020"],
    searchableText:
      "Sentinel-2 NDVI NDWI satellite remote sensing coffee farm plot agroforestry shade canopy soil organic carbon drought moisture stress deforestation EUDR Nature Sustainability",
  },
  {
    id: "hf-convnext-pathology",
    source: "Hugging Face",
    category: "pathology",
    title: "7-Class Coffee Leaf Pathology Taxonomy (ixrbhii/coffee-disease-convnext)",
    citation: "Hugging Face Model Card & Benchmark — ConvNeXt Coffee Leaf Disease Classification",
    url: "https://huggingface.co/ixrbhii/coffee-disease-convnext",
    summary:
      "Standardized visual diagnostic rubric covering 7 leaf states: (1) Healthy, (2) Coffee Leaf Rust (Hemileia vastatrix — powdery orange-yellow urediniospores on abaxial underside), (3) Cercospora Leaf Spot (Cercospora coffeicola — brown necrotic rings with yellow chlorotic halo), (4) Phoma Leaf Spot (dark irregular wind-edge necrosis in cool high-altitude mist), (5) Leaf Miner (Leucoptera coffeella — serpentine translucent tunnels), (6) Red Spider Mite (bronzing along midrib in dry spells), and (7) Sooty Mold.",
    metrics: ["7 Diagnostic Classes", "CLR Marker: Abaxial orange spores", "Cercospora: Yellow halo + gray center", "Phoma: Cold wind-edge blight"],
    searchableText:
      "coffee leaf disease pathology visual diagnosis Hemileia vastatrix coffee leaf rust orange spores Cercospora brown eye spot yellow halo Phoma leaf miner spider mite sooty mold Hugging Face ConvNeXt IPM fungicide nutrition",
  },
  {
    id: "hf-coffeeleaf-cross",
    source: "Hugging Face",
    category: "pathology",
    title: "Cross-Region Field Capture & Spectral Leaf Calibration (CoffeeLeaf-Cross)",
    citation: "Hugging Face Agronomy Datasets — Field Smartphone Leaf Diagnostics Under Variable Sunlight",
    url: "https://huggingface.co/datasets?search=coffee+leaf",
    summary:
      "Field-captured coffee leaf imagery requires photographing both adaxial (top) and abaxial (underside) surfaces under diffused shade to prevent specular glare from masking early Hemileia vastatrix chlorotic flecks prior to sporulation.",
    metrics: ["Capture: Diffused shade", "Views: Top + underside leaf", "Early CLR: Translucent yellow fleck", "Action Threshold: >5% incidence"],
    searchableText:
      "smartphone leaf photo diagnosis field capture abaxial underside coffee leaf rust early detection chlorotic spot Hugging Face agronomy dataset IPM threshold",
  },
  {
    id: "kdense-drying-aw",
    source: "K-Dense",
    category: "fermentation",
    title: "K-Dense Protocol: Raised-Bed Drying Curve & Water Activity (aw) Stabilization",
    citation: "K-Dense Multi-Stage Agronomy Protocol KD-DRY-04",
    url: "https://github.com/search?q=coffee+water+activity+drying",
    summary:
      "Stepwise parchment drying over 12–18 days keeping seed temperature below 38°C stabilizes water activity (aw) between 0.53 and 0.58 at 10.6–11.6% moisture. Preventing rapid thermal shock protects cell wall lipids and eliminates premature papery/woody fading in transit.",
    metrics: ["Target Moisture: 10.6–11.6%", "Water Activity aw: 0.53–0.58", "Max Bean Temp: <=38°C", "Resting: 30d GrainPro"],
    searchableText:
      "K-Dense drying curve raised bed parchment moisture percentage water activity aw 0.55 GrainPro hermetic storage lipid oxidation fading green coffee quality",
  },
  {
    id: "kdense-roast-dev",
    source: "K-Dense",
    category: "roasting",
    title: "K-Dense Protocol: Maillard Dynamics, First Crack RoR & Development Time Ratio",
    citation: "K-Dense Roastery Optimization Protocol KD-RST-09",
    url: "https://github.com/artisan-roaster-scope/artisan",
    summary:
      "High-density (>0.72 g/mL) washed mountain Arabicas achieve optimal sweetness and organic acid clarity with 38–44% Maillard phase share, declining Rate of Rise (RoR 6 -> 3°C/min through first crack), and 14.5–17.5% Development Time Ratio (DTR) without RoR flick.",
    metrics: ["Density: >0.72 g/mL", "Maillard: 38–44%", "DTR Filter: 14.5–17.5%", "DTR Espresso: 18–21%"],
    searchableText:
      "roast profile development time ratio DTR rate of rise RoR first crack Maillard caramelization bean density moisture drop temperature filter espresso Agtron K-Dense",
  },
  {
    id: "gh-artisan-scope",
    source: "GitHub OSS",
    category: "roasting",
    title: "Artisan Roaster Scope Open-Source Telemetry & Batch Energy Ledger",
    citation: "GitHub: artisan-roaster-scope/artisan (GPLv3 Reference Integration)",
    url: "https://github.com/artisan-roaster-scope/artisan",
    summary:
      "Open-source roaster logging standard (.alog JSON) capturing ET/BT thermocouple curves, gas/airflow events, charge weight, roast loss percentage (11.5–14.8%), and kWh/kg thermal efficiency for Scope 1/2 roastery carbon reporting.",
    metrics: ["Format: .alog JSON", "Normal Loss: 11.5–14.8%", "Channels: BT / ET / RoR", "Carbon: kWh/kg roasted"],
    searchableText:
      "Artisan roaster scope alog JSON telemetry thermocouple bean temp exhaust temp roast loss percentage energy carbon footprint GitHub open source",
  },
  {
    id: "gh-farmos-eudr",
    source: "GitHub OSS",
    category: "compliance",
    title: "EU Deforestation Regulation (EUDR Art. 9) GeoJSON Polygon & TRACES-NT Validator",
    citation: "EU Regulation 2023/1115 + farmOS / Open-EUDR GeoJSON Schema",
    url: "https://github.com/farmOS/farmOS",
    summary:
      "Plots >= 4 hectares require closed WGS84 GeoJSON Polygon coordinates (>= 6 decimal digits, counter-clockwise exterior ring, no self-intersections); plots < 4 ha may submit a single verified centroid point. All parcels must demonstrate deforestation-free land use since December 31, 2020.",
    metrics: ["Cutoff: Dec 31, 2020", "CRS: WGS84 EPSG:4326", "Precision: >=6 decimals", ">=4 ha: Full Polygon"],
    searchableText:
      "EUDR European Union Deforestation Regulation Article 9 GeoJSON polygon WGS84 TRACES-NT due diligence statement DDS December 31 2020 farmOS compliance GitHub",
  },
  {
    id: "masternex-worm-custody",
    source: "masternex.os",
    category: "compliance",
    title: "6-Domain WORM Chain-of-Custody, Cold-Chain Retained Samples & Tier 1–3 Exception SOPs",
    citation: "masternex.os / AUCTUM Provenance Protocol v2.4",
    url: "https://auctum.coffee/trust",
    summary:
      "Every physical handoff across the 6 custody domains (Farm Harvest -> Wet Mill -> Dry Mill/Export -> Port/Customs -> Roastery Intake -> Retail/Cup) appends a SHA-256 hash-chained record. Retained green samples must be sealed at 10–14°C and <55% RH. Exceptions classify into Tier 1 (Minor documentation variance, 48h cure), Tier 2 (Moisture >12.2% or seal discrepancy, quarantine & re-cup), and Tier 3 (Deforestation/adulteration/below-$3.00 floor breach, immediate lot freeze).",
    metrics: ["6 Custody Domains", "Sample Vault: 10–14°C / <55% RH", "Floor Invariant: >=$3.00/lb USD", "Exception Tiers: 1 / 2 / 3"],
    searchableText:
      "masternex.os WORM SHA-256 hash chain custody handoff cold chain retained sample seal Tier 1 Tier 2 Tier 3 exception SOP quarantine true price floor $3.00/lb audit",
  },
  {
    id: "lot-col-hui-2601",
    source: "AUCTUM Lot",
    category: "lot",
    title: "Lot COL-HUI-2601 — Finca El Mirador Pink Bourbon (Huila, Colombia -> EU/CH)",
    citation: "AUCTUM Direct-Trade Ledger · Verified Producer Settlement $4.85/lb FOB",
    url: "/scan/COL-HUI-2601",
    summary:
      "1,820 masl Pink Bourbon washed lot with 42h submerged oxidation (pH halt 4.25), dried 15 days on solar parabolic beds to 11.1% moisture (aw 0.55). Cupping 88.25: blood orange, panela, jasmine, silky citric finish. EUDR Art. 9 polygon verified (2.8 ha, NDVI 0.79).",
    metrics: ["FOB: $4.85/lb USD", "SCA: 88.25", "Moisture: 11.1% / aw 0.55", "Corridor: COL -> EU/CH"],
    searchableText:
      "COL-HUI-2601 Colombia Huila Pink Bourbon washed 1820m 88.25 blood orange panela jasmine Finca El Mirador direct trade EUDR verified $4.85/lb",
  },
  {
    id: "lot-vnm-dlt-2604",
    source: "AUCTUM Lot",
    category: "lot",
    title: "Lot VNM-DLT-2604 — Cau Dat Fine Robusta & Bourbon Honey (Da Lat, Vietnam -> DE/EU)",
    citation: "AUCTUM Direct-Trade Ledger · Verified Producer Settlement $3.45/lb FOB",
    url: "/scan/VNM-DLT-2604",
    summary:
      "1,540 masl high-altitude Da Lat red honey lot (22.4° Brix cherry pick), slow shade-dried 18 days to 11.3% moisture. CQI Fine Robusta 85.0: cacao nib, toasted hazelnut, tamarind sweetness. Settled above AUCTUM's $3.00/lb USD True Price Floor.",
    metrics: ["FOB: $3.45/lb USD", "CQI: 85.0", "Brix: 22.4°", "Corridor: VNM -> DE/EU"],
    searchableText:
      "VNM-DLT-2604 Vietnam Da Lat Cau Dat Fine Robusta Bourbon red honey 1540m cacao hazelnut tamarind $3.45/lb True Price Floor Germany EU",
  },
  {
    id: "lot-bra-smg-2602",
    source: "AUCTUM Lot",
    category: "lot",
    title: "Lot BRA-SMG-2602 — Fazenda Santa Clara Yellow Catuai Natural (Sul de Minas, Brazil -> US/IT)",
    citation: "AUCTUM Direct-Trade Ledger · Verified Producer Settlement $3.60/lb FOB",
    url: "/scan/BRA-SMG-2602",
    summary:
      "1,280 masl pulped/whole natural Yellow Catuai on raised decks, 11.4% moisture, aw 0.56. Cupping 86.25: milk chocolate, roasted almond, dried fig, syrupy espresso body. Zero-deforestation CAR + EUDR polygon cleared.",
    metrics: ["FOB: $3.60/lb USD", "SCA: 86.25", "Moisture: 11.4%", "Corridor: BRA -> US/IT"],
    searchableText:
      "BRA-SMG-2602 Brazil Sul de Minas Yellow Catuai natural espresso milk chocolate almond fig 1280m $3.60/lb US Italy",
  },
  {
    id: "lot-eth-yrg-2608",
    source: "AUCTUM Lot",
    category: "lot",
    title: "Lot ETH-YRG-2608 — Worka Sakaro Heirloom Washed (Gedeb, Ethiopia -> CH/CN/US)",
    citation: "AUCTUM Direct-Trade Ledger · Verified Producer Settlement $5.20/lb FOB",
    url: "/scan/ETH-YRG-2608",
    summary:
      "2,110 masl Ethiopian landrace (74110/74112) washed 48h in mountain spring water, dried 14 days on African raised beds. Cupping 89.5: bergamot, white peach, honeysuckle, tea-like clarity. Cold-chain retained sample sealed at 12°C.",
    metrics: ["FOB: $5.20/lb USD", "SCA: 89.50", "Elevation: 2,110m", "Corridor: ETH -> CH/CN/US"],
    searchableText:
      "ETH-YRG-2608 Ethiopia Gedeb Yirgacheffe Worka Sakaro heirloom 74110 washed 2110m bergamot white peach honeysuckle floral 89.5 $5.20/lb",
  },
  {
    id: "nature-storage-aw-vocs",
    source: "Nature.com",
    category: "compliance",
    title: "Green & Roasted Coffee Storage Conditions: Water Activity, FFAs & VOC Aging Kinetics",
    citation: "Scientific Reports (Nature Portfolio, 2023) · PMID 37081041 · doi:10.1038/s41598-023-33609-x",
    url: "https://pubmed.ncbi.nlm.nih.gov/37081041/",
    summary:
      "Storage at 20°C accelerates free fatty acid release and lipid oxidation ((E)-2-nonenal, hexanal) compared to 10°C/-10°C. Maintaining water activity aw in [0.45, 0.60] protects sensory longevity and prevents fungal germination (aw >= 0.85) and Ochratoxin A risk.",
    metrics: ["Safe aw: 0.45–0.60", "Fungal Threshold: aw >= 0.85", "Optimal Temp: <=10–14°C", "EU 2023/915 OTA: 3.0 ug/kg roasted"],
    searchableText:
      "green coffee storage water activity aw free fatty acids FFA hexanal 2-nonenal lipid oxidation GrainPro jute ochratoxin A OTA shelf life Scientific Reports PMID 37081041",
  },
  {
    id: "pubmed-nir-origin-isotope",
    source: "K-Dense",
    category: "roasting",
    title: "Near-Infrared Reflectance Spectroscopy for Coffee Isotope, Origin & Green Acidity Traceability",
    citation: "Food Chemistry (2023) PMID 37385064 & J. Sci. Food Agric. (2020) PMID 31960433 & Food Res. Int. (2018) PMC5886291",
    url: "https://pubmed.ncbi.nlm.nih.gov/37385064/",
    summary:
      "Whole-bean FT-NIR with Savitzky-Golay 1st derivative + MSC + PLS-DA predicts geographical origin, isotope/elemental profiles, green pH/acidity, sucrose, caffeine, and trigonelline non-destructively, pairing with npj Science of Food (2025) N-caffeoyltyrosine markers to catch Arabica/Robusta adulteration.",
    metrics: ["Band: 900–2500 nm", "O-H Moisture: 1925 nm", "GI Accuracy: up to 100%", "Robusta Marker: N-caffeoyltyrosine"],
    searchableText:
      "FT-NIR near infrared spectroscopy chemometrics PLS-DA Savitzky-Golay MSC origin traceability sucrose caffeine trigonelline green pH acidity adulteration Robusta Arabica PMID 37385064 PMC5886291",
  },
];

export function formatCorpusContext(limit = 6): string {
  return SCIENCE_CORPUS.slice(0, limit)
    .map((item) => `[${item.source} · ${item.id}] ${item.title}: ${item.summary} (${item.metrics.join(", ")})`)
    .join("\n");
}
