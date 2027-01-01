/**
 * What's new on AUCTUM: one list that the home hub, the Doors, the Today page, the footer and Pricing all read,
 * so a feature is described once, in one voice, and only where it is built.
 * Rules: every `to` is a real route in App.tsx (scripts/newFeatures.test.ts checks); never the admin console;
 * anything switched off says so in `note` and is never advertised as available.
 * README.md "What's new" must be updated with every PR.
 */
export type Door = "farmer" | "roaster" | "shop" | "consumer" | "patron";

export interface NewFeature {
  id: string;
  name: string;
  line: string;          // one sentence, platform voice
  doors: Door[];         // persona doors it belongs behind
  to: string;            // in-app route (deep link)
  plan: string;          // what plan includes it, per src/lib/plans.ts
  note?: string;         // honest caveat for anything gated or off
}

export const NEW_FEATURES: NewFeature[] = [
  { id: "flavor-foundry", name: "Flavor Foundry", line: "Commission the lot itself: nine dials become a recipe version, and a written brief to the farms equipped to grow it.",
    doors: ["roaster", "farmer"], to: "/foundry", plan: "Market, every plan" },
  { id: "patron-access", name: "Patron access", line: "Commission a Foundry lot from a roaster you choose, or through the board, and follow it from the farm to the cup in a provenance dossier.",
    doors: ["patron", "consumer", "roaster"], to: "/patron", plan: "By application; no plan", note: "No Patron rate and no membership fee; the Patron pays AUCTUM's fees and the cupper fee on each commission. Funding is coming soon." },
  { id: "community-compositions", name: "Community Compositions", line: "Recipes the network has composed, with menu recipe cards you can cup, brew and pour from.",
    doors: ["roaster", "shop", "consumer"], to: "/app/market?tab=community", plan: "Market, every plan" },
  { id: "artisan-import", name: "Artisan import & roaster export", line: "Drop an Artisan roast log in and it becomes a versioned recipe, curve and all. Send any version back out as an Artisan .alog or a Kaffelogic .kpro.",
    doors: ["roaster"], to: "/app/biz?tool=recipe-versioning&tab=artisan-import", plan: "Roaster Pro and up", note: "Kaffelogic export is not yet tested on a Nano 7; Aillio is coming soon." },
  { id: "co-op-purchase", name: "Co-op purchase & custom lots", line: "Buy a custom lot together with other roasters: the pipeline runs from composition to co-op purchase to delivery.",
    doors: ["roaster"], to: "/app/biz?tool=order-pipeline&tab=custom-lots", plan: "Roaster Pro and up" },
  { id: "fermentation-lab", name: "Fermentation Lab", line: "Run a Field Manual process step by step: readings and camera photos post to the ledger and the feed.",
    doors: ["farmer"], to: "/app/biz?tool=fermentation-lab", plan: "Free for farmers" },
  { id: "lab-capacity", name: "Fermentation capacity calendar", line: "List your tanks and open weekly slots with a kg capacity: roasters see what is free, and you hold or book the rest.",
    doors: ["farmer"], to: "/app/biz?tool=fermentation-lab&lab=capacity", plan: "Free for farmers" },
  { id: "lot-requests", name: "Lot requests", line: "Commission one farm to ferment a lot to your protocol: the farmer accepts into a lab slot, an independent cupper clears the gate, and every stage is on the ledger.",
    doors: ["roaster", "farmer"], to: "/app/market?tab=requests", plan: "Market, every plan", note: "Records the lot and shows the fees; funding is coming soon." },
  { id: "verified-relationships", name: "Verified relationships", line: "Confirm a farm you already work with, have it verified, and send it direct lot requests; both profiles carry a public badge.",
    doors: ["roaster", "farmer"], to: "/app/market?tab=partners", plan: "Roaster Business and up; free for farmers", note: "The badge changes no price or fee." },
  { id: "opportunity-board", name: "Opportunity board", line: "A roaster posts an open lot; qualified farmers apply and the roaster chooses one, which becomes an ordinary lot request. No boosts, no ranking.",
    doors: ["roaster", "farmer"], to: "/app/market?tab=opportunities", plan: "Market, every plan", note: "De Novo calls need Roaster Business." },
  { id: "credential-ladder", name: "Farmer credential ladder", line: "Listed, Qualified, Proven, Partner: earned from your own lots and cupping results, never bought, and it never changes a price.",
    doors: ["farmer", "roaster"], to: "/app/market?tab=requests", plan: "Free for farmers" },
  { id: "qc-sop", name: "QC SOP forms", line: "Each fermentation step closes with a QC form, so the lot's verification is a procedure, not a promise.",
    doors: ["farmer", "roaster"], to: "/app/biz?tool=fermentation-lab", plan: "Free for farmers" },
  { id: "custom-lot-sales", name: "Custom lot sales", line: "A farm opens a sale of a finished custom lot in shares, against a countdown; the clock is on the page.",
    doors: ["farmer", "roaster", "shop"], to: "/app/market?tab=groupsell", plan: "Market, every plan" },
  { id: "track-g", name: "Track G · Fermentation Processing", line: "A free, optional Learn track on Field Manual processes and ledger QC.",
    doors: ["farmer", "roaster"], to: "/app/learn", plan: "Free in Learn" },
  { id: "sales-funnel", name: "Sales Funnel", line: "Attract, capture, nurture, convert, retain, refer: one board for the whole loop.",
    doors: ["farmer", "roaster", "shop"], to: "/funnel", plan: "Board and referral free; capture on Pro; nurture and attribution on Business" },
  { id: "partner-program", name: "Partner program", line: "Refer a business with your link; qualified referrals become credit on your AUCTUM bill.",
    doors: ["farmer", "roaster", "shop", "consumer"], to: "/funnel", plan: "Every plan", note: "Bill credit only; no cash payouts yet." },
  { id: "affiliate-links", name: "Affiliate links & Partner Directory", line: "Show the gear and services you use on your profile, and browse the programs each door already relies on; every link says who earns.",
    doors: ["farmer", "roaster", "shop", "consumer"], to: "/app/settings?section=affiliate", plan: "Every plan",
    note: "AUCTUM earns nothing from directory links. Creator applications open later." },
  { id: "circles", name: "Cupper Pro Circles", line: "A shop location or roastery runs a cupping circle at /c/your-name. Anyone joins; certified cuppers score.",
    doors: ["shop", "roaster", "consumer"], to: "/circles", plan: "Every plan", note: "Credit to the owner's bill only." },
  { id: "house-box", name: "House box", line: "Each month the circle's owner builds a box from its own menu. Members pick it up with a QR code, or pay for shipping themselves.",
    doors: ["shop", "roaster", "consumer"], to: "/circles", plan: "Free for members; the owner covers the coffee" },
  { id: "pickup-scanner", name: "Pickup scanner", line: "Staff scan a member's pickup QR with the device camera, or type the code.",
    doors: ["shop", "roaster"], to: "/circles", plan: "Circle owners and staff" },
  { id: "feed-camera", name: "Feed camera", line: "Take a photo straight into a post, or scan a lot, circle or profile QR to attach it.",
    doors: ["farmer", "roaster", "shop", "consumer"], to: "/app/feed", plan: "Every plan" },
  { id: "android-app", name: "AUCTUM for Android", line: "Download the signed Android app straight from the site, or add AUCTUM to any home screen.",
    doors: ["farmer", "roaster", "shop", "consumer"], to: "/download", plan: "Every plan", note: "Direct APK download; Google Play listing is not live yet." },
  { id: "crop-health", name: "Crop Health", line: "Photograph a leaf and get a same-minute read on rust, leaf miner and three more common problems, with severity.",
    doors: ["farmer"], to: "/app/biz?tool=crop-health", plan: "Free for farmers", note: "20 photos a day; advisory, not a lab diagnosis." },
  { id: "field-intelligence", name: "Field Intelligence", line: "Live weather, growing-degree days, your plot's soil profile and a satellite vegetation reading, read straight from its coordinates.",
    doors: ["farmer"], to: "/app/biz?tool=field-intelligence", plan: "Free for farmers" },
  { id: "farm-management", name: "Farm Activities", line: "Plan field work and track an organic-certification readiness checklist for your own records.",
    doors: ["farmer"], to: "/app/biz?tool=farm-management", plan: "Free for farmers" },
  { id: "sensor-monitor", name: "Sensor Readings", line: "Log soil and weather readings from the field, with a flag when soil moisture runs low.",
    doors: ["farmer"], to: "/app/biz?tool=sensor-monitor", plan: "Free for farmers", note: "Logged by hand today; device ingest is coming soon." },
  { id: "eudr-compliance", name: "Export Readiness", line: "See which of your plots are ready for export and download the record a buyer's paperwork needs.",
    doors: ["farmer"], to: "/app/biz?tool=eudr-compliance", plan: "Free for farmers" },
  { id: "marketing-studio", name: "Marketing Studio", line: "Posters and signs with your logo, your own colors and a scannable link, generated on your device.",
    doors: ["farmer", "roaster", "shop"], to: "/app/biz?tool=marketing-studio", plan: "Free for farmers, roasters and shops" },
  { id: "table-kit", name: "Table Kit", line: "A score card from your own submitted scores, a profile cover and invitations to the cupping sessions you convene.",
    doors: ["consumer"], to: "/app/studio", plan: "Every Cupper plan", note: "Cupper Pro can also draft a cover when AI backgrounds are on; score cards never carry a generated image." },
  { id: "patron-atelier", name: "Patron Atelier", line: "A private provenance card for each commission, a profile cover from your own photograph and a monogram name card.",
    doors: ["patron"], to: "/app/studio", plan: "Every Patron", note: "Real photographs only." },
  { id: "warehouse-desk", name: "Warehouse Partner Desk", line: "Shadow-mode floor operations for green-coffee warehouses: fail-closed 48-hour release gate, moisture and ERH bay records, retained-sample custody, and multi-importer pallet consolidation.",
    doors: ["roaster", "shop"], to: "/warehouse", plan: "Free Basic Warehouse Desk", note: "Runs alongside existing WMS with read-only X12 944/945 ingestion." },
  { id: "warehouse-splits", name: "Fractional Bag Splits & Group Buying", line: "Importer-proposed 22 lb, 25 lb, and 50 lb split pools approved on the warehouse floor, with pre-funded split handling and an anonymized buyer board.",
    doors: ["roaster", "shop"], to: "/pricing", plan: "Included on Roaster & Shop plans", note: "Split handling stays on the warehouse's own statement; billing stays off until April 1, 2027." },
];

export const featuresFor = (door: Door) => NEW_FEATURES.filter((f) => f.doors.includes(door));
