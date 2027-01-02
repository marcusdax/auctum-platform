/**
 * Influencer & Creator Engagement Engine for Marketing Studio Pro & Spaces.
 *
 * Pure deterministic rules:
 *  - Exact integer-cent USD math (House Rule 1)
 *  - Zero PII on public/attribution links (House Rule 7)
 *  - Deterministic FTC + CA SB 122 disclosure & Ring 4 privacy gate ({ code, reason, remedy })
 */
import { formatCentsToUsd, parseUsdToCents } from "./marketingEngine.ts";

export const CREATOR_GATE_FORMULA_VERSION = "creator-disclosure-2027.1" as const;

export type CreatorTier =
  | "origin_storyteller"
  | "q_grader_host"
  | "roaster_educator"
  | "cupping_host";

export type CreatorDeliverable =
  | "Live Cupping"
  | "Origin Reel"
  | "Brew Guide"
  | "Space AMA"
  | "Tasting Thread";

export type CreatorCollabStatus =
  | "invited"
  | "brief_accepted"
  | "in_review"
  | "live"
  | "completed";

export interface CreatorCollab {
  id: string;
  creator_handle: string;
  creator_tier: CreatorTier;
  space_slug: string;
  lot_code: string;
  deliverable: CreatorDeliverable;
  disclosure_tag: string;
  uses_ai_visuals?: boolean;
  ai_disclosure_included?: boolean;
  compensation_usd: string;
  status: CreatorCollabStatus;
  tracking_code: string;
  notes: string;
}

export interface CreatorGateBlock {
  code: "MISSING_FTC_DISCLOSURE" | "MISSING_SB122_AI_LABEL" | "RING4_PRICE_LEAK" | "MISSING_TRACKING_CODE";
  reason: string;
  remedy: string;
}

export interface CreatorGateVerdict {
  pass: boolean;
  blocks: CreatorGateBlock[];
  formulaVersion: typeof CREATOR_GATE_FORMULA_VERSION;
}

export const CREATOR_TIERS: readonly { value: CreatorTier; label: string; focus: string }[] = [
  { value: "origin_storyteller", label: "Origin Storyteller", focus: "Farm harvest, terroir, and producer documentary threads." },
  { value: "q_grader_host", label: "Q-Grader / Sensory Host", focus: "Blind cupping calibrations and quality radar walkthroughs." },
  { value: "roaster_educator", label: "Roaster & Barista Educator", focus: "Dial-in brew recipes, roast curves, and bar training." },
  { value: "cupping_host", label: "Community Cupping Host", focus: "Live Space tasting circles and fractional group-buy drops." },
];

export const CREATOR_DELIVERABLES: readonly CreatorDeliverable[] = [
  "Live Cupping",
  "Origin Reel",
  "Brew Guide",
  "Space AMA",
  "Tasting Thread",
];

export const DEFAULT_FTC_DISCLOSURE = "#AUCTUMPartner · Paid Partnership / Sample Provided";

export const FALLBACK_CREATOR_COLLABS: CreatorCollab[] = [
  {
    id: "collab-001",
    creator_handle: "@mayacups",
    creator_tier: "q_grader_host",
    space_slug: "oakland-cupping-room",
    lot_code: "25-096B",
    deliverable: "Live Cupping",
    disclosure_tag: "#AUCTUMPartner · Sample Provided",
    uses_ai_visuals: false,
    ai_disclosure_included: false,
    compensation_usd: "150.00",
    status: "live",
    tracking_code: "sp-25096b-maya",
    notes: "Live blind cupping of washed Bourbon lot 25-096B with Q-score calibration.",
  },
  {
    id: "collab-002",
    creator_handle: "@diego_origin",
    creator_tier: "origin_storyteller",
    space_slug: "huila-harvest-circle",
    lot_code: "24-031",
    deliverable: "Origin Reel",
    disclosure_tag: "#AUCTUMPartner · Sponsored Origin Story",
    uses_ai_visuals: false,
    ai_disclosure_included: false,
    compensation_usd: "225.00",
    status: "brief_accepted",
    tracking_code: "sp-24031-diego",
    notes: "Field harvest walk-through and drying patio verification (Rings 1-3 only).",
  },
  {
    id: "collab-003",
    creator_handle: "@brewlab_kai",
    creator_tier: "roaster_educator",
    space_slug: "espresso-dial-in",
    lot_code: "24-017",
    deliverable: "Brew Guide",
    disclosure_tag: "#AUCTUMPartner · Sample Provided",
    uses_ai_visuals: true,
    ai_disclosure_included: true,
    compensation_usd: "0.00",
    status: "invited",
    tracking_code: "sp-24017-kai",
    notes: "Pour-over and espresso extraction dial-in card for group-buy roasters.",
  },
];

const COLLAB_STATUS_CYCLE: readonly CreatorCollabStatus[] = [
  "invited",
  "brief_accepted",
  "in_review",
  "live",
  "completed",
];

export function nextCollabStatus(current: CreatorCollabStatus): CreatorCollabStatus {
  const idx = COLLAB_STATUS_CYCLE.indexOf(current);
  return COLLAB_STATUS_CYCLE[(idx + 1) % COLLAB_STATUS_CYCLE.length];
}

export function creatorTierLabel(tier: CreatorTier): string {
  return CREATOR_TIERS.find((t) => t.value === tier)?.label ?? tier;
}

/**
 * Deterministic compliance gate for creator/influencer briefs in Spaces:
 *  1. FTC Endorsement Guide material-connection disclosure required.
 *  2. CA SB 122 (eff. Jan 1, 2027) AI-imagery label required whenever AI visuals are used.
 *  3. Four-Ring Data Isolation: Ring 4 confidential farm/supplier cost language is blocked.
 *  4. Zero-PII attribution tracking code required.
 */
export function evaluateCreatorBrief(c: CreatorCollab): CreatorGateVerdict {
  const blocks: CreatorGateBlock[] = [];
  const disc = (c.disclosure_tag ?? "").trim();

  if (!disc || !/(partner|sponsor|ad\b|sample|paid|gifted)/i.test(disc)) {
    blocks.push({
      code: "MISSING_FTC_DISCLOSURE",
      reason: "Creator brief lacks a clear FTC material-connection disclosure (e.g. #AUCTUMPartner or Sample Provided).",
      remedy: `Include "${DEFAULT_FTC_DISCLOSURE}" in the brief before publishing.`,
    });
  }

  if (c.uses_ai_visuals && !c.ai_disclosure_included) {
    blocks.push({
      code: "MISSING_SB122_AI_LABEL",
      reason: "Brief flags AI-generated or AI-altered visuals without a CA SB 122 disclosure label.",
      remedy: "Check the CA SB 122 AI-imagery disclosure box or use real lot photography only.",
    });
  }

  const combinedText = `${c.notes} ${c.disclosure_tag}`;
  if (/(ring\s*4\s*price|private\s*margin|fob\s*cost\s*secret|supplier\s*cost\s*sheet)/i.test(combinedText)) {
    blocks.push({
      code: "RING4_PRICE_LEAK",
      reason: "Brief notes reference Ring 4 private commercial pricing or supplier cost sheets.",
      remedy: "Limit creator briefs to Ring 1-3 provenance, cup score, and public Space links.",
    });
  }

  if (!c.tracking_code || !/^[a-z0-9][a-z0-9_-]{2,40}$/i.test(c.tracking_code.trim())) {
    blocks.push({
      code: "MISSING_TRACKING_CODE",
      reason: "A zero-PII alphanumeric tracking slug (3-41 chars) is required for Space attribution.",
      remedy: "Set a short non-PII slug such as sp-25096b-maya.",
    });
  }

  return {
    pass: blocks.length === 0,
    blocks,
    formulaVersion: CREATOR_GATE_FORMULA_VERSION,
  };
}

export interface CreatorCollabSummary {
  totalCount: number;
  activeCount: number;
  committedUsd: string;
  liveUsd: string;
  disclosurePassPct: number;
  uniqueSpaces: number;
}

export function summarizeCreatorCollabs(collabs: readonly CreatorCollab[]): CreatorCollabSummary {
  let committedCents = 0;
  let liveCents = 0;
  let activeCount = 0;
  let passing = 0;
  const spaces = new Set<string>();

  for (const c of collabs) {
    const cents = parseUsdToCents(c.compensation_usd);
    committedCents += cents;
    if (c.status === "live" || c.status === "brief_accepted" || c.status === "in_review") {
      activeCount += 1;
    }
    if (c.status === "live" || c.status === "completed") {
      liveCents += cents;
    }
    if (evaluateCreatorBrief(c).pass) passing += 1;
    if (c.space_slug.trim()) spaces.add(c.space_slug.trim());
  }

  return {
    totalCount: collabs.length,
    activeCount,
    committedUsd: formatCentsToUsd(committedCents),
    liveUsd: formatCentsToUsd(liveCents),
    disclosurePassPct: collabs.length === 0 ? 100 : Math.round((passing / collabs.length) * 100),
    uniqueSpaces: spaces.size,
  };
}

/** Builds a zero-PII attribution link directly into a Space (with optional lot focus). */
export function buildCreatorAttributionUrl(spaceSlug: string, lotCode: string, trackingCode: string): string {
  const params = new URLSearchParams();
  params.set("tab", "spaces");
  params.set("space", spaceSlug.trim() || "auctum-network");
  if (lotCode.trim()) params.set("lot", lotCode.trim());
  if (trackingCode.trim()) params.set("ref", trackingCode.trim());
  return `https://auctum.coffee/app/feed?${params.toString()}`;
}

/** Generates a plain-language, Ring 1-3 safe Markdown creator brief for export. */
export function buildCreatorBriefMarkdown(c: CreatorCollab): string {
  const verdict = evaluateCreatorBrief(c);
  const url = buildCreatorAttributionUrl(c.space_slug, c.lot_code, c.tracking_code);
  return [
    `# AUCTUM.COFFEE Creator Brief: ${c.creator_handle}`,
    "",
    `- **Creator Tier:** ${creatorTierLabel(c.creator_tier)}`,
    `- **Target Space:** ${c.space_slug}`,
    `- **Verified Lot Code:** ${c.lot_code || "Network Showcase"}`,
    `- **Deliverable:** ${c.deliverable}`,
    `- **Status:** ${c.status}`,
    `- **Compensation (USD):** $${formatCentsToUsd(parseUsdToCents(c.compensation_usd))}`,
    `- **Mandatory Disclosure:** ${c.disclosure_tag}`,
    `- **Zero-PII Attribution Link:** ${url}`,
    `- **Compliance Gate:** ${verdict.pass ? "PASS" : `HOLD (${verdict.blocks.map((b) => b.code).join(", ")})`} (${verdict.formulaVersion})`,
    "",
    "## Brief Notes (Rings 1-3 Public Provenance Only)",
    c.notes || "Share verified lot provenance, cupping notes, and Space invite link.",
    "",
  ].join("\n");
}

/* ── Zero-PII Space Referral Attribution Analytics ───────────────────────── */

export type SpaceReferralEventType = "space_visit" | "lot_view" | "cupping_join" | "qr_scan";

export interface SpaceReferralEvent {
  id: string;
  tracking_code: string;
  space_slug: string;
  lot_code?: string | null;
  event_type: SpaceReferralEventType;
  occurred_at: string;
}

export function isValidTrackingCode(code: string | null | undefined): boolean {
  if (!code) return false;
  return /^[a-z0-9][a-z0-9_-]{2,47}$/i.test(code.trim());
}

export interface CreatorAttributionRow {
  collabId: string;
  creatorHandle: string;
  trackingCode: string;
  spaceSlug: string;
  visits: number;
  lotViews: number;
  cuppingJoins: number;
  qrScans: number;
  totalTouches: number;
  compensationUsd: string;
  costPerTouchUsd: string;
}

export interface ReferralAttributionSummary {
  totalTouches: number;
  byEventType: Record<SpaceReferralEventType, number>;
  rows: CreatorAttributionRow[];
}

export function rollupReferralAttribution(
  collabs: readonly CreatorCollab[],
  events: readonly SpaceReferralEvent[],
): ReferralAttributionSummary {
  const byEventType: Record<SpaceReferralEventType, number> = {
    space_visit: 0,
    lot_view: 0,
    cupping_join: 0,
    qr_scan: 0,
  };

  const buckets = new Map<string, Record<SpaceReferralEventType, number>>();
  for (const e of events) {
    const code = e.tracking_code.trim().toLowerCase();
    if (!code) continue;
    if (e.event_type in byEventType) {
      byEventType[e.event_type] += 1;
    }
    let b = buckets.get(code);
    if (!b) {
      b = { space_visit: 0, lot_view: 0, cupping_join: 0, qr_scan: 0 };
      buckets.set(code, b);
    }
    if (e.event_type in b) b[e.event_type] += 1;
  }

  const rows: CreatorAttributionRow[] = collabs.map((c) => {
    const b = buckets.get(c.tracking_code.trim().toLowerCase()) ?? {
      space_visit: 0,
      lot_view: 0,
      cupping_join: 0,
      qr_scan: 0,
    };
    const totalTouches = b.space_visit + b.lot_view + b.cupping_join + b.qr_scan;
    const cents = parseUsdToCents(c.compensation_usd);
    const cptCents = totalTouches > 0 ? Math.round(cents / totalTouches) : 0;
    return {
      collabId: c.id,
      creatorHandle: c.creator_handle,
      trackingCode: c.tracking_code,
      spaceSlug: c.space_slug,
      visits: b.space_visit,
      lotViews: b.lot_view,
      cuppingJoins: b.cupping_join,
      qrScans: b.qr_scan,
      totalTouches,
      compensationUsd: formatCentsToUsd(cents),
      costPerTouchUsd: totalTouches > 0 ? formatCentsToUsd(cptCents) : "0.00",
    };
  });

  const totalTouches =
    byEventType.space_visit + byEventType.lot_view + byEventType.cupping_join + byEventType.qr_scan;

  return { totalTouches, byEventType, rows };
}
