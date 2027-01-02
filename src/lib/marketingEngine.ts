/**
 * Marketing Engine configuration: per-desk growth playbooks, channel recommendations,
 * AI maturity model, connected-packaging specs, regulatory compliance alerts, and
 * unit-economics formulas.
 *
 * Every desk in the supply chain gets a tailored marketing toolkit. Money is decimal
 * strings per AGENTS.md House Rule 1; no PII leaves the browser (House Rule 7).
 */
import type { DeskTabId } from "@/lib/bizArchitecture";

export type MaturityLevel = 1 | 2 | 3;

export interface MaturityAssessment {
  level: MaturityLevel;
  label: string;
  description: string;
  nextStep: string;
}

export const MATURITY_LEVELS: Record<MaturityLevel, MaturityAssessment> = {
  1: {
    level: 1,
    label: "FIXED TRIGGERS",
    description: "Welcome emails, simple if-then automations, basic drip sequences.",
    nextStep: "Add AI-assisted send-time optimization and segment targeting.",
  },
  2: {
    level: 2,
    label: "AI-ASSISTED RULES",
    description: "AI adapts send times and segments; recommendations inform A/B tests.",
    nextStep: "Deploy autonomous AI agents that plan, compose, and schedule campaigns.",
  },
  3: {
    level: 3,
    label: "AUTONOMOUS AGENTS",
    description: "AI agents plan the work, compose content, and schedule across channels.",
    nextStep: "Expand agent surface area; add cross-channel orchestration and GEO/AEO.",
  },
};

export interface ChannelRecommendation {
  platform: string;
  fit: string;
  priceRange: string;
  useCase: string;
}

export interface GrowthPlaybook {
  deskId: DeskTabId;
  segment: string;
  headline: string;
  kpis: readonly string[];
  channels: readonly ChannelRecommendation[];
  thirtyDayActions: readonly string[];
  connectedPackaging: string;
  complianceNotes: readonly string[];
}

export const DESK_PLAYBOOKS: Record<DeskTabId, GrowthPlaybook> = {
  farmer: {
    deskId: "farmer",
    segment: "Origin Producer",
    headline: "Lot story visibility, buyer discovery, and farm-gate floor protection",
    kpis: [
      "Lot page views per harvest cycle",
      "Buyer inquiry conversion rate",
      "Direct-trade order volume",
      "Farm-gate price vs. ICE C benchmark",
    ],
    channels: [
      { platform: "AUCTUM Feed", fit: "Primary", priceRange: "Free", useCase: "Origin story posts, lot announcements, harvest updates" },
      { platform: "WhatsApp Business", fit: "Primary", priceRange: "Free", useCase: "Buyer relationship nurture, sample request handling" },
      { platform: "Instagram / Meta", fit: "Secondary", priceRange: "$0-50/mo", useCase: "Visual origin storytelling, farm tours, processing highlights" },
    ],
    thirtyDayActions: [
      "Complete brand kit (logo, colors, farm name)",
      "Generate 3 farm gate signs with lot QR codes",
      "Post first origin story to AUCTUM Feed",
      "Share lot provenance link with 2 existing buyers",
    ],
    connectedPackaging: "Farm gate sign with QR linking to verified lot journey, elevation, varietal, and process method.",
    complianceNotes: [
      "Lot claims must match verified chain-of-custody records",
      "Elevation and GPS data are Zone 3 hashed, never raw coordinates (PII rule)",
    ],
  },
  collector: {
    deskId: "collector",
    segment: "Origin Aggregator",
    headline: "Buying-station throughput visibility and farmer trust signaling",
    kpis: [
      "Farmer retention rate",
      "Cherry intake volume per station",
      "Settlement turnaround (days)",
      "80/20 split compliance rate",
    ],
    channels: [
      { platform: "AUCTUM Feed", fit: "Primary", priceRange: "Free", useCase: "Station updates, price postings, farmer acknowledgment" },
      { platform: "SMS / USSD", fit: "Primary", priceRange: "$0-20/mo", useCase: "Settlement confirmations, weigh-slip receipts" },
    ],
    thirtyDayActions: [
      "Publish buying-station profile with QR",
      "Post 2 transparency updates showing farmer payouts",
      "Generate counter sign with daily price board QR",
    ],
    connectedPackaging: "Station QR linking to aggregated lot provenance, farmer count, and fair-price attestation.",
    complianceNotes: [
      "No individual farmer names or payment amounts in public posts",
      "Settlement receipts use hashed farmer IDs only",
    ],
  },
  roaster: {
    deskId: "roaster",
    segment: "Thermal & Sourcing",
    headline: "Wholesale pipeline, DTC retention, and origin-differentiated brand positioning",
    kpis: [
      "Wholesale account acquisition cost",
      "DTC subscriber retention (90-day)",
      "Origin story engagement rate",
      "Subscription revenue per roast batch",
    ],
    channels: [
      { platform: "Klaviyo", fit: "Primary", priceRange: "$20-150/mo", useCase: "Email flows: welcome, reorder nudge, origin story drip, subscription" },
      { platform: "AUCTUM Feed", fit: "Primary", priceRange: "Free", useCase: "Roast releases, cupping notes, lot provenance stories" },
      { platform: "Google AI Max", fit: "Secondary", priceRange: "$50-200/mo", useCase: "Search ads for DTC, Performance Max for wholesale leads" },
      { platform: "Meta Advantage+", fit: "Secondary", priceRange: "$50-200/mo", useCase: "Retargeting DTC visitors, lookalike audiences from subscribers" },
      { platform: "Frase / Surfer", fit: "Tertiary", priceRange: "$39-89/mo", useCase: "GEO/AEO content for origin stories, brew guides, varietal pages" },
    ],
    thirtyDayActions: [
      "Complete brand kit and generate 5 lot cards with provenance QR",
      "Set up Klaviyo welcome flow for new DTC subscribers",
      "Publish 3 origin story posts linking bags to verified lots",
      "Generate first wholesale pitch deck using lot provenance data",
      "Create connected-packaging QR linking each bag to its lot journey",
    ],
    connectedPackaging: "Retail bag QR linking to lot journey: farm, elevation, process, cupping score, roast date, EUDR attestation.",
    complianceNotes: [
      "Cup score claims must reference verified cupping sessions",
      "EUDR transparency badges require valid DDS attestation chain",
      "CA SB 122 (eff. Jan 2027): AI-generated imagery must be labeled",
      "FTC: No unsubstantiated AI capability claims in marketing copy",
    ],
  },
  shop: {
    deskId: "shop",
    segment: "Retail & Bar Operations",
    headline: "Guest retention, table-to-origin traceability, and local discovery",
    kpis: [
      "Guest return rate (90-day)",
      "Table QR scan rate",
      "Review velocity (Google / Yelp)",
      "Email list growth rate",
      "Revenue per guest visit",
    ],
    channels: [
      { platform: "AUCTUM Feed", fit: "Primary", priceRange: "Free", useCase: "Menu updates, origin stories, cupping event announcements" },
      { platform: "Google Business Profile", fit: "Primary", priceRange: "Free", useCase: "Local SEO, review management, posts, Q&A" },
      { platform: "Klaviyo / Mailchimp", fit: "Primary", priceRange: "$0-50/mo", useCase: "Guest nurture: welcome, post-visit, loyalty reward, event invite" },
      { platform: "Instagram / TikTok", fit: "Secondary", priceRange: "$0-50/mo", useCase: "Visual origin stories, latte art, behind-bar content" },
      { platform: "Ocoya", fit: "Tertiary", priceRange: "$29/mo", useCase: "Social scheduling, AI caption generation, multi-platform posting" },
    ],
    thirtyDayActions: [
      "Deploy table QR tent cards linking to lot provenance",
      "Set up welcome email for new loyalty signups",
      "Post 4 origin story cards to Google Business Profile and Instagram",
      "Generate counter poster with seasonal menu QR",
      "Activate review request automation post-visit",
    ],
    connectedPackaging: "Table tent QR linking to current lot on bar: origin, roaster, cupping score, brew recipe.",
    complianceNotes: [
      "Review solicitation must comply with FTC guidelines",
      "CA SB 122: AI-generated menu imagery must be labeled",
      "Email collection requires CAN-SPAM compliant opt-in",
    ],
  },
  consumer: {
    deskId: "consumer",
    segment: "Cupper & Enthusiast",
    headline: "Sensory literacy, origin verification, and community engagement",
    kpis: [
      "Cupping sessions completed",
      "Origin scan verification rate",
      "Circle referral conversions",
    ],
    channels: [
      { platform: "AUCTUM Feed", fit: "Primary", priceRange: "Free", useCase: "Cupping notes, blind table invites, origin discoveries" },
    ],
    thirtyDayActions: [
      "Complete cupper profile with tasting preferences",
      "Join first blind cupping table",
      "Scan 3 bag QR codes and verify lot provenance",
    ],
    connectedPackaging: "Bag scan verifying 5-badge ledger chain, farm-gate pass-through receipt, and deforestation proof.",
    complianceNotes: [
      "Cupping scores are individual evaluations, not product claims",
    ],
  },
  patron: {
    deskId: "patron",
    segment: "Bespoke Commissions",
    headline: "Private atelier cards, commission dossiers, and exclusive lot visibility",
    kpis: [
      "Active commission count",
      "Dossier engagement rate",
      "Referral introductions",
    ],
    channels: [
      { platform: "AUCTUM Patron Atelier", fit: "Primary", priceRange: "Included", useCase: "Provenance cards, commission updates, monogram cards" },
    ],
    thirtyDayActions: [
      "Generate patron atelier cover card",
      "Review active commission dossiers",
      "Share lot provenance card with a colleague",
    ],
    connectedPackaging: "Patron monogram card with QR linking to bespoke lot provenance and Flavor Foundry specs.",
    complianceNotes: [
      "$0 membership fee transparency: every commission itemizes farm payment, cupper fee, ledger fee",
    ],
  },
  steward: {
    deskId: "steward",
    segment: "EUDR & Trade Firewall",
    headline: "Compliance-first trust signaling, DDS transparency, and trade partner communications",
    kpis: [
      "DDS submission success rate",
      "Supplier attestation coverage",
      "Partner portal engagement",
    ],
    channels: [
      { platform: "AUCTUM Feed", fit: "Primary", priceRange: "Free", useCase: "Compliance updates, attestation announcements, trade alerts" },
      { platform: "Apollo", fit: "Secondary", priceRange: "Free tier", useCase: "B2B prospecting for new import/export partners" },
    ],
    thirtyDayActions: [
      "Generate EUDR transparency badge for each active supplier",
      "Publish compliance status update to trade partners",
      "Create DDS attestation summary poster for partner meetings",
    ],
    connectedPackaging: "Container QR linking to EUDR DDS attestation, lot chain, and Merkle proof card.",
    complianceNotes: [
      "EUDR Art. 9 DDS must be substantiated, not aspirational",
      "EU AI Act Art. 12: all AI-assisted compliance decisions logged",
    ],
  },
  warehouse: {
    deskId: "warehouse",
    segment: "Warehouse & Release Gate",
    headline: "Custody continuity, release-clock transparency, and multi-importer coordination",
    kpis: [
      "48h release-clock compliance",
      "Custody continuity score",
      "Split-desk throughput",
    ],
    channels: [
      { platform: "AUCTUM Feed", fit: "Primary", priceRange: "Free", useCase: "Release confirmations, custody updates, facility announcements" },
    ],
    thirtyDayActions: [
      "Generate warehouse gate poster with custody QR",
      "Post release-clock status update",
      "Create split-desk summary cards for importers",
    ],
    connectedPackaging: "Warehouse receipt QR linking to container custody chain, seal verification, and release timestamp.",
    complianceNotes: [
      "Container tolerance must stay within +/-0.5% of declared weight",
      "Multi-importer wave splits must show transparent fee-share proof",
    ],
  },
};

export interface UnitEconomicsMetric {
  id: string;
  label: string;
  formula: string;
  benchmark: string;
}

export const DESK_UNIT_ECONOMICS: Record<DeskTabId, readonly UnitEconomicsMetric[]> = {
  farmer: [
    { id: "farm-gate-premium", label: "Farm-Gate Premium", formula: "Actual price - ICE C benchmark", benchmark: ">= $0.30/lb above C" },
    { id: "lot-page-cpl", label: "Cost Per Lot View", formula: "Monthly marketing spend / lot page views", benchmark: "< $0.05 per view" },
    { id: "buyer-cac", label: "Buyer Acquisition Cost", formula: "Total outreach cost / new buyer count", benchmark: "< $50 per new buyer" },
  ],
  collector: [
    { id: "intake-cost", label: "Intake Cost Per Kg", formula: "Station operating cost / total kg intake", benchmark: "< $0.02/kg" },
    { id: "farmer-retention", label: "Farmer Retention", formula: "Returning farmers / total farmers * 100", benchmark: "> 85%" },
  ],
  roaster: [
    { id: "dtc-cac", label: "DTC Customer Acquisition Cost", formula: "Ad spend + content cost / new DTC customers", benchmark: "< $25" },
    { id: "subscriber-ltv", label: "Subscriber LTV (12-mo)", formula: "Avg order value * purchase frequency * 12", benchmark: "> $180" },
    { id: "wholesale-cac", label: "Wholesale Account CAC", formula: "Sales + marketing cost / new wholesale accounts", benchmark: "< $200" },
    { id: "roas", label: "Blended ROAS", formula: "Revenue attributed to ads / ad spend", benchmark: "> 4.0x" },
    { id: "email-rpm", label: "Email Revenue Per Message", formula: "Email-attributed revenue / emails sent", benchmark: "> $0.10" },
  ],
  shop: [
    { id: "guest-cac", label: "Guest Acquisition Cost", formula: "Marketing spend / new guests", benchmark: "< $8" },
    { id: "guest-ltv", label: "Guest LTV (12-mo)", formula: "Avg visit value * visits per year", benchmark: "> $120" },
    { id: "table-qr-rate", label: "Table QR Scan Rate", formula: "Scans / guest visits * 100", benchmark: "> 15%" },
    { id: "review-velocity", label: "Review Velocity", formula: "New reviews per month", benchmark: "> 8/mo" },
    { id: "email-rpm", label: "Email Revenue Per Message", formula: "Email revenue / emails sent", benchmark: "> $0.08" },
  ],
  consumer: [
    { id: "scan-verify-rate", label: "Scan Verification Rate", formula: "Verified scans / total scans * 100", benchmark: "> 90%" },
  ],
  patron: [
    { id: "commission-value", label: "Avg Commission Value", formula: "Total commission revenue / active commissions", benchmark: "Varies by lot type" },
  ],
  steward: [
    { id: "dds-success-rate", label: "DDS Success Rate", formula: "Approved DDS / total DDS submitted * 100", benchmark: "> 95%" },
    { id: "attestation-coverage", label: "Attestation Coverage", formula: "Attested suppliers / total suppliers * 100", benchmark: "100%" },
  ],
  warehouse: [
    { id: "release-compliance", label: "48h Release Compliance", formula: "On-time releases / total releases * 100", benchmark: "> 98%" },
    { id: "custody-score", label: "Custody Continuity Score", formula: "Unbroken chains / total chains * 100", benchmark: "> 99.5%" },
  ],
};

export type StudioTab =
  | "poster"
  | "playbook"
  | "channels"
  | "packaging"
  | "compliance"
  | "economics"
  | "campaigns"
  | "influencers"
  | "journey";

export const STUDIO_TABS: readonly { id: StudioTab; label: string }[] = [
  { id: "poster", label: "Poster Studio" },
  { id: "journey", label: "Journey Poster" },
  { id: "playbook", label: "Growth Playbook" },
  { id: "channels", label: "Channel Engine" },
  { id: "campaigns", label: "Campaign Planner" },
  { id: "influencers", label: "Influencers & Spaces" },
  { id: "packaging", label: "Connected Packaging" },
  { id: "compliance", label: "Compliance" },
  { id: "economics", label: "Unit Economics" },
];

export type CampaignStatus = "draft" | "active" | "paused" | "completed";
export type CampaignChannel = "email" | "social" | "print" | "qr" | "sms" | "event";

export interface Campaign {
  id: string;
  name: string;
  channel: CampaignChannel;
  status: CampaignStatus;
  start_date: string;
  end_date: string;
  budget: string;
  notes: string;
  lot_code?: string;
}

export const CAMPAIGN_CHANNELS: readonly { value: CampaignChannel; label: string }[] = [
  { value: "email", label: "Email" },
  { value: "social", label: "Social Media" },
  { value: "print", label: "Print / Poster" },
  { value: "qr", label: "QR / Packaging" },
  { value: "sms", label: "SMS" },
  { value: "event", label: "Event / In-Store" },
];

export const CAMPAIGN_STATUSES: readonly { value: CampaignStatus; label: string }[] = [
  { value: "draft", label: "Draft" },
  { value: "active", label: "Active" },
  { value: "paused", label: "Paused" },
  { value: "completed", label: "Completed" },
];

export const FALLBACK_CAMPAIGNS: Campaign[] = [
  {
    id: "camp-001",
    name: "Holiday Blend Launch",
    channel: "email",
    status: "completed",
    start_date: "2026-11-15",
    end_date: "2026-12-31",
    budget: "250.00",
    notes: "Seasonal blend email drip to subscriber list.",
    lot_code: "25-096B",
  },
  {
    id: "camp-002",
    name: "New Year Origin Story",
    channel: "social",
    status: "active",
    start_date: "2027-01-01",
    end_date: "2027-01-31",
    budget: "120.00",
    notes: "Instagram series featuring farm-to-cup provenance for lot 25-096B.",
    lot_code: "25-096B",
  },
  {
    id: "camp-003",
    name: "Counter Card Refresh",
    channel: "print",
    status: "draft",
    start_date: "2027-02-01",
    end_date: "2027-02-28",
    budget: "80.00",
    notes: "Updated tent cards with QR linking to lot quality radar.",
  },
];

const STATUS_CYCLE: readonly CampaignStatus[] = ["draft", "active", "paused", "completed"];

export function nextCampaignStatus(current: CampaignStatus): CampaignStatus {
  const idx = STATUS_CYCLE.indexOf(current);
  return STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length];
}

/**
 * Parses a USD decimal string (e.g. "250.00" or "$120.5000") into exact integer cents.
 * Never uses floating-point arithmetic for summation (House Rule 1).
 */
export function parseUsdToCents(raw: string): number {
  const cleaned = raw.trim().replace(/[$,\s]/g, "");
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return 0;
  const [wholePart, fracPart = ""] = cleaned.split(".");
  const dollars = Number.parseInt(wholePart, 10);
  if (!Number.isSafeInteger(dollars) || dollars < 0) return 0;
  const padded = (fracPart + "00").slice(0, 3);
  const baseCents = Number.parseInt(padded.slice(0, 2), 10);
  const roundUp = Number.parseInt(padded.slice(2, 3), 10) >= 5 ? 1 : 0;
  return dollars * 100 + baseCents + roundUp;
}

export function formatCentsToUsd(cents: number): string {
  const safe = Math.max(0, Math.round(cents));
  const dollars = Math.floor(safe / 100);
  const rem = safe % 100;
  return `${dollars}.${String(rem).padStart(2, "0")}`;
}

export interface ChannelBudgetSlice {
  channel: CampaignChannel;
  label: string;
  count: number;
  cents: number;
  usd: string;
}

export interface CampaignBudgetSummary {
  totalCents: number;
  totalUsd: string;
  activeUsd: string;
  draftUsd: string;
  pausedUsd: string;
  completedUsd: string;
  byChannel: ChannelBudgetSlice[];
}

export function summarizeCampaignBudgets(campaigns: readonly Campaign[]): CampaignBudgetSummary {
  let totalCents = 0;
  let activeCents = 0;
  let draftCents = 0;
  let pausedCents = 0;
  let completedCents = 0;

  const channelMap = new Map<CampaignChannel, { count: number; cents: number }>();
  for (const ch of CAMPAIGN_CHANNELS) {
    channelMap.set(ch.value, { count: 0, cents: 0 });
  }

  for (const c of campaigns) {
    const cents = parseUsdToCents(c.budget);
    totalCents += cents;
    if (c.status === "active") activeCents += cents;
    else if (c.status === "draft") draftCents += cents;
    else if (c.status === "paused") pausedCents += cents;
    else if (c.status === "completed") completedCents += cents;

    const bucket = channelMap.get(c.channel);
    if (bucket) {
      bucket.count += 1;
      bucket.cents += cents;
    }
  }

  const byChannel: ChannelBudgetSlice[] = CAMPAIGN_CHANNELS.map((ch) => {
    const b = channelMap.get(ch.value)!;
    return {
      channel: ch.value,
      label: ch.label,
      count: b.count,
      cents: b.cents,
      usd: formatCentsToUsd(b.cents),
    };
  }).filter((s) => s.count > 0);

  return {
    totalCents,
    totalUsd: formatCentsToUsd(totalCents),
    activeUsd: formatCentsToUsd(activeCents),
    draftUsd: formatCentsToUsd(draftCents),
    pausedUsd: formatCentsToUsd(pausedCents),
    completedUsd: formatCentsToUsd(completedCents),
    byChannel,
  };
}

const PROMOTE_LOT_KEY = "auctum_promoted_lot_code_v1";
const PROMOTE_LOT_EVENT = "auctum:promote-lot-code";

export function setPromotedLotCode(lotCode: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROMOTE_LOT_KEY, lotCode.trim());
    window.dispatchEvent(new CustomEvent(PROMOTE_LOT_EVENT, { detail: { lotCode: lotCode.trim() } }));
  } catch {
    /* ignore storage errors */
  }
}

export function readPromotedLotCode(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(PROMOTE_LOT_KEY) ?? "";
  } catch {
    return "";
  }
}

export function subscribePromotedLotCode(cb: (lotCode: string) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onEvent = () => cb(readPromotedLotCode());
  window.addEventListener(PROMOTE_LOT_EVENT, onEvent);
  window.addEventListener("storage", onEvent);
  return () => {
    window.removeEventListener(PROMOTE_LOT_EVENT, onEvent);
    window.removeEventListener("storage", onEvent);
  };
}
