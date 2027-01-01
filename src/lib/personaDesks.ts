/**
 * AUCTUM 7-Desk Persona Registry & Active Desk Preference.
 * Extends core database tiers (farmer | roaster | shop | consumer | patron) with
 * specialist partner & institutional desks (Origin Collector, Door 06 Steward)
 * without altering SQL persona_tier enums or test invariants.
 */
import { useSyncExternalStore } from "react";
import type { PersonaTier } from "@/lib/fallback-data";

export type PersonaDeskId =
  | "farmer"
  | "collector"
  | "roaster"
  | "shop"
  | "consumer"
  | "patron"
  | "steward"
  | "warehouse";

export type ActiveSpecialistDesk = "standard" | "collector" | "steward" | "warehouse";

export const DESK_STORAGE_KEY = "auctum_active_desk_v1";

export interface PersonaDeskSpec {
  id: PersonaDeskId;
  doorCode: string;
  baseTier: PersonaTier;
  specialistDesk: ActiveSpecialistDesk;
  name: string;
  shortLabel: string;
  audience: string;
  route: string;
  signupHref: string;
  accent: string;
  tagline: string;
  description: string;
  inheritsFrom: string;
  pricingLine: string;
  keyTools: string[];
}

export const PERSONA_DESKS: PersonaDeskSpec[] = [
  {
    id: "farmer",
    doorCode: "DOOR 01",
    baseTier: "farmer",
    specialistDesk: "standard",
    name: "Farmer & Producer",
    shortLabel: "Farmer",
    audience: "Growers, estates & family farms",
    route: "/app",
    signupHref: "/account?mode=signup&persona=farmer",
    accent: "var(--c-farmer)",
    tagline: "Grow more, sell higher, learn free.",
    description:
      "Mobile-first and offline-first pocket ledger. Track WGS84 plot boundaries, log harvests via ODK, protect the $3.00/lb True Price Floor, and earn K-Dense fermentation & agronomy insights.",
    inheritsFrom: "Foundation tier (17 free tools forever)",
    pricingLine: "$0 Free forever · Floor never gated",
    keyTools: [
      "Harvest Log & Offline ODK Sync",
      "Plot Map & EUDR Polygon Readiness",
      "Income-Guarantee Tracker ($3.00/lb)",
      "Fermentation Lab (K-Dense) & NDVI Health",
    ],
  },
  {
    id: "collector",
    doorCode: "PARTNER DESK",
    baseTier: "farmer",
    specialistDesk: "collector",
    name: "Origin Collector & Wet Mill",
    shortLabel: "Collector",
    audience: "Village collectors, station managers & wet mills",
    route: "/collector",
    signupHref: "/account?mode=signup&persona=farmer&desk=collector",
    accent: "var(--c-farmer)",
    tagline: "Aggregate cherry cleanly. Split every upside dollar 80/20.",
    description:
      "Partner desk linking smallholders to regional export stations under AUCTUM's strict 80/20 Register Rule (>=80% revenue share directly to named farmers, collector margin capped <=20%) with instant Zalo/SMS split receipts.",
    inheritsFrom: "Extends Door 01 Farmer Foundation + Partner Settlement",
    pricingLine: "Free Station Desk · 80/20 Pass-Through Register",
    keyTools: [
      "80/20 Split Receipt Generator (Zalo / SMS)",
      "RF-DETR Cherry Ripeness & Green Defect Intake",
      "Moisture, aw & Wet-Mill Lot Aggregation",
      "Multi-Farm WGS84 Plot Overlap Screening",
    ],
  },
  {
    id: "roaster",
    doorCode: "DOOR 02",
    baseTier: "roaster",
    specialistDesk: "standard",
    name: "Roaster & Distiller",
    shortLabel: "Roaster",
    audience: "Coffee roasters, co-ops & craft distillers",
    route: "/app/biz",
    signupHref: "/account?mode=signup&persona=roaster",
    accent: "var(--c-roaster)",
    tagline: "Source with proof, roast with confidence, sell with story.",
    description:
      "Desktop and tablet production desk combining verified green intake QC, hash-chained roast recipes (.alog import/export), Flavor Foundry custom lots, and counterparty risk scoring.",
    inheritsFrom: "Inherits 17 Farmer tools + 19 Roaster & Distiller workflows",
    pricingLine: "Pro $79 · Business $199 · Scale $399 /mo",
    keyTools: [
      "Flavor Foundry (9 Process Dials → RFQ)",
      "Recipe Versioning & .alog Import / Export",
      "Lot Verification, Intake QC & EUDR Blend Check",
      "Counterparty Score & Group Purchasing",
    ],
  },
  {
    id: "shop",
    doorCode: "DOOR 03",
    baseTier: "shop",
    specialistDesk: "standard",
    name: "Café, Shop & Bar",
    shortLabel: "Shop / Bar",
    audience: "Cafés, tasting rooms, multi-location retailers",
    route: "/app/biz",
    signupHref: "/account?mode=signup&persona=shop",
    accent: "var(--c-shop)",
    tagline: "Buy verified, tell the story, keep the margin.",
    description:
      "Full retail operating layer uniting margin-per-SKU dashboards, POS ingestion (Square/Toast/Sapo/KiotViet), automated loyalty circles, and table QR cards tied directly to real lots.",
    inheritsFrom: "Inherits all 36 Farmer + Roaster tools + 20 Shop tools",
    pricingLine: "Pro $69 · Business $179 · Scale $349 /loc/mo",
    keyTools: [
      "SKU Margin Dashboard & Menu Engineering",
      "POS Register & Multi-Location Inventory",
      "Table QR Generator & Story Ledger",
      "Review Sync, SEO Pages & Schema.org Export",
    ],
  },
  {
    id: "consumer",
    doorCode: "DOOR 04",
    baseTier: "consumer",
    specialistDesk: "standard",
    name: "Coffee Drinker & Cupper",
    shortLabel: "Cupper",
    audience: "Drinkers, home brewers & certified cuppers",
    route: "/app/studio",
    signupHref: "/account?mode=signup&persona=consumer",
    accent: "var(--c-consumer)",
    tagline: "Know where it came from, know who made it, know it's real.",
    description:
      "Scan any bag QR without signing in, follow verified producers and roasters, earn free SCA cupping credentials in Learn, and publish blind cupping scorecards to lot ledgers.",
    inheritsFrom: "Inherits Trust Ledger receipts + Table Kit Studio",
    pricingLine: "$0 Free · Cupper Pro $19/mo (3 sample boxes/mo)",
    keyTools: [
      "Scan-to-Story Provenance Check",
      "Blind Public Cupping Tables (Tier 1 / Tier 2)",
      "Table Kit Credential & Tasting Notes",
      "Cupper Pro Monthly Sample Circle",
    ],
  },
  {
    id: "patron",
    doorCode: "DOOR 05",
    baseTier: "patron",
    specialistDesk: "standard",
    name: "Patron Commissions",
    shortLabel: "Patron",
    audience: "Private buyers & bespoke lot commissioners",
    route: "/patron",
    signupHref: "/patron",
    accent: "var(--c-patron)",
    tagline: "Commission a lot. Follow it from the farm to your cup.",
    description:
      "By-application commissioning desk for House, Semi, and 6-18 month De Novo custom research lots. Track every farm milestone, independent panel score, and settlement receipt inside Patron Atelier.",
    inheritsFrom: "Inherits Trust Dossiers + Patron Atelier Studio",
    pricingLine: "$0 Membership · By application (per-lot quote)",
    keyTools: [
      "Patron Atelier & Brief Composer",
      "Live Farm-to-Roast Milestone Dossier",
      "Independent Cupper Clearance Logs",
      "Green or Roasted Delivery Releases",
    ],
  },
  {
    id: "steward",
    doorCode: "DOOR 06",
    baseTier: "roaster",
    specialistDesk: "steward",
    name: "The Steward (Importer / Exporter)",
    shortLabel: "The Steward",
    audience: "Green-coffee importers, EU EUDR Operators & export houses",
    route: "/steward",
    signupHref: "/account?mode=signup&persona=roaster&desk=steward",
    accent: "var(--c-steward)",
    tagline: "Proof without exposure across 4 cryptographic rings.",
    description:
      "Institutional trade desk for EUDR Operators and origin exporters. Generate TRACES-NT DDS packets, issue Ring 2 zero-PII signed summaries with private fields withheld, track container mass balance (including Soluble 2.6:1), and verify farmer floor pass-through.",
    inheritsFrom: "Adds Ring 1-4 Relationship Firewall on top of 56-tool ledger",
    pricingLine: "Exporter $499 · Import House $1,499 · MASTERNEX $2,000 ($0 until Apr 1, 2027)",
    keyTools: [
      "Operator DDS Desk & Offline EU Audit Bundles",
      "Sealed Offer Sheet (Ed25519 Signed Summary)",
      "Sovereign Shield & 4-Ring Disclosure Matrix",
      "PRINCE Federated Corridor & TimesFM VaR Desk",
    ],
  },
  {
    id: "warehouse",
    doorCode: "PARTNER DESK",
    baseTier: "roaster",
    specialistDesk: "warehouse",
    name: "Warehouse Operator (Floor & Release Desk)",
    shortLabel: "Warehouse",
    audience: "Port-adjacent green-coffee warehouses & 3PL consolidation hubs",
    route: "/warehouse",
    signupHref: "/account?mode=signup&persona=roaster&desk=warehouse",
    accent: "var(--c-steward)",
    tagline: "Cleaner 48-hour releases, verified rack climate, and pre-funded split packs.",
    description:
      "Mobile-first, offline-capable floor desk running read-only beside your existing WMS. Enforce fail-closed release gates, track 48-hour release stages, monitor multi-sensor bay climate, triage tail lots, plan consented shared pallets, and approve split-pack pools.",
    inheritsFrom: "Partner Evidence Sidecar + @auctum/evidence Value Receipts",
    pricingLine: "Free Basic Desk · Branded Portal $1,500/mo · Container Receipt $250 (20% share) · $0 until Apr 1, 2027",
    keyTools: [
      "Release Desk & 48-Hour Stage Clock",
      "4-Phase Container Devanning & Value Receipt",
      "Multi-Sensor Bay Climate & ERH Monitor",
      "Tail-Lot Finder, Shared Pallets & Split Packs",
    ],
  },
];

export function deskById(id: PersonaDeskId | string | null | undefined): PersonaDeskSpec {
  return PERSONA_DESKS.find((d) => d.id === id) ?? PERSONA_DESKS[0];
}

const listeners = new Set<() => void>();

function readDeskStorage(): ActiveSpecialistDesk {
  if (typeof window === "undefined") return "standard";
  try {
    const raw = window.localStorage.getItem(DESK_STORAGE_KEY);
    return raw === "collector" || raw === "steward" || raw === "warehouse" ? raw : "standard";
  } catch {
    return "standard";
  }
}

let activeDesk: ActiveSpecialistDesk = readDeskStorage();

export function getActiveDesk(): ActiveSpecialistDesk {
  return activeDesk;
}

export function getActiveDeskServerSnapshot(): ActiveSpecialistDesk {
  return "standard";
}

export function setActiveDesk(next: ActiveSpecialistDesk): void {
  activeDesk = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(DESK_STORAGE_KEY, next);
    } catch {
      // ignore storage quota
    }
  }
  listeners.forEach((l) => l());
}

export function subscribeActiveDesk(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useActiveDesk(): [ActiveSpecialistDesk, (next: ActiveSpecialistDesk) => void] {
  const val = useSyncExternalStore(
    subscribeActiveDesk,
    getActiveDesk,
    getActiveDeskServerSnapshot,
  );
  return [val, setActiveDesk];
}
