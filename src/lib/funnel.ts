/**
 * Sales Funnel (Phase 1) — pure model shared by /app/funnel and its tests.
 *
 * Six stages, each counted from tables that already exist (no new writes in Phase 1):
 *   attract  crm_contacts.stage = 'first_visit'
 *   capture  subscribers not unsubscribed
 *   nurture  campaign_deliveries opened or clicked
 *   convert  crm_contacts.stage in ('regular','wholesale_lead')
 *   retain   loyalty_cards
 *   referral referral_events converted + crm_contacts.stage = 'advocate'
 *
 * Gates are `funnel:*` feature keys carried by the plan catalog (src/lib/plans.ts).
 */
import type { PersonaTier } from "@/lib/fallback-data";

export const FUNNEL_STAGES = ["attract", "capture", "nurture", "convert", "retain", "referral"] as const;
export type FunnelStage = (typeof FUNNEL_STAGES)[number];

/** Feature keys. Board + referral are free for every persona; the rest ride on paid tiers. */
export const FUNNEL_FEATURES = {
  board: "funnel:board",
  referral: "funnel:referral",
  capture: "funnel:capture",
  nurture: "funnel:nurture",
  attribution: "funnel:attribution",
  multiLocation: "funnel:multi-location",
} as const;

/** Which feature unlocks each stage's tools (the counts themselves are always visible on the board). */
export const STAGE_FEATURE: Record<FunnelStage, string> = {
  attract: FUNNEL_FEATURES.board,
  capture: FUNNEL_FEATURES.capture,
  nurture: FUNNEL_FEATURES.nurture,
  convert: FUNNEL_FEATURES.board,
  retain: FUNNEL_FEATURES.board,
  referral: FUNNEL_FEATURES.referral,
};

export const STAGE_LABEL: Record<FunnelStage, string> = {
  attract: "ATTRACT",
  capture: "CAPTURE",
  nurture: "NURTURE",
  convert: "CONVERT",
  retain: "RETAIN",
  referral: "REFERRAL",
};

export interface FunnelSource {
  contactsByStage: Partial<Record<"first_visit" | "regular" | "advocate" | "wholesale_lead", number>>;
  subscribers: number;
  deliveriesEngaged: number;
  loyaltyCards: number;
  referralsConverted: number;
}

export type StageCounts = Record<FunnelStage, number>;

const n = (v: number | undefined) => (Number.isFinite(v) && (v as number) > 0 ? Math.floor(v as number) : 0);

export function stageCounts(s: FunnelSource): StageCounts {
  const c = s.contactsByStage;
  return {
    attract: n(c.first_visit),
    capture: n(s.subscribers),
    nurture: n(s.deliveriesEngaged),
    convert: n(c.regular) + n(c.wholesale_lead),
    retain: n(s.loyaltyCards),
    referral: n(s.referralsConverted) + n(c.advocate),
  };
}

/** Stage-to-stage ratio (0–1), null when the previous stage is empty. */
export function stepRates(c: StageCounts): Record<FunnelStage, number | null> {
  const out = {} as Record<FunnelStage, number | null>;
  FUNNEL_STAGES.forEach((st, i) => {
    if (i === 0) return void (out[st] = null);
    const prev = c[FUNNEL_STAGES[i - 1]];
    out[st] = prev > 0 ? Math.round((c[st] / prev) * 1000) / 1000 : null;
  });
  return out;
}

/** Stage tools per persona, pointing at the existing surfaces they build on. */
export interface StageTool { stage: FunnelStage; title: string; detail: string; to: string }

export const PERSONA_TOOLS: Record<PersonaTier, StageTool[]> = {
  farmer: [
    { stage: "attract", title: "Lot-story share kit", detail: "Share a lot's scan page with buyers.", to: "/app/market" },
    { stage: "capture", title: "Buyers CRM", detail: "Log every roaster who asks about a lot.", to: "/app/biz?tool=buyers-crm&tier=farmer" },
    { stage: "nurture", title: "Buyer updates", detail: "Harvest and fermentation updates to your list.", to: "/app/biz?tool=buyers-crm&tier=farmer" },
    { stage: "convert", title: "Farm orders", detail: "Turn interest into a priced order.", to: "/app/biz?tool=farm-orders&tier=farmer" },
    { stage: "retain", title: "Custom Lot pre-sale", detail: "Offer next harvest to repeat buyers first.", to: "/app/market" },
    { stage: "referral", title: "Referral link", detail: "Buyers bring buyers.", to: "/app/funnel?stage=referral&tier=farmer" },
  ],
  roaster: [
    { stage: "attract", title: "Marketing composer", detail: "Posts tied to verified lots.", to: "/app/biz?tool=marketing-composer&tier=roaster" },
    { stage: "capture", title: "Flavor Foundry leads", detail: "Capture briefs from the Foundry wizard.", to: "/app/market" },
    { stage: "nurture", title: "Email campaigns", detail: "Sequences to wholesale prospects.", to: "/app/biz?tool=roaster-customer-feed&tier=roaster" },
    { stage: "convert", title: "Order pipeline & RFQ", detail: "Sample → quote → standing order.", to: "/app/biz?tool=order-pipeline&tier=roaster" },
    { stage: "retain", title: "Cooperative Purchase cycles", detail: "Keep accounts on a buying cadence.", to: "/app/biz?tool=cooperative-purchase&tier=roaster" },
    { stage: "referral", title: "Referral link", detail: "Wholesale accounts refer peers.", to: "/app/funnel?stage=referral&tier=roaster" },
  ],
  shop: [
    { stage: "attract", title: "SEO pages & reviews", detail: "Be found, with lot-level proof.", to: "/app/biz?tool=seo-pages&tier=shop" },
    { stage: "capture", title: "QR print batches", detail: "Table QR to sign-up.", to: "/app/biz?tool=qr-generator&tier=shop" },
    { stage: "nurture", title: "Email campaigns", detail: "Customer Feed campaigns.", to: "/app/biz?tool=customer-feed&tier=shop" },
    { stage: "convert", title: "Online store & POS", detail: "First purchase, attributed to a lot.", to: "/app/biz?tool=online-store&tier=shop" },
    { stage: "retain", title: "Loyalty & punch cards", detail: "Walk-in to regular.", to: "/app/biz?tool=loyalty&tier=shop" },
    { stage: "referral", title: "Referral codes", detail: "Regulars bring friends; stamps auto-convert.", to: "/app/biz?tool=loyalty&tier=shop" },
  ],
  consumer: [
    { stage: "attract", title: "Share a scan", detail: "Share the story behind a cup.", to: "/app/feed" },
    { stage: "capture", title: "Public profile", detail: "Your page on AUCTUM.", to: "/app/settings" },
    { stage: "nurture", title: "Learn", detail: "Earn cupper certification free.", to: "/app/learn" },
    { stage: "convert", title: "Community Compositions", detail: "Invite friends into a composition.", to: "/app/market" },
    { stage: "retain", title: "Follow roasters & shops", detail: "Stay close to coffee you trust.", to: "/app/feed" },
    { stage: "referral", title: "Referral link", detail: "Share AUCTUM with friends.", to: "/app/funnel?stage=referral&tier=consumer" },
  ],
  patron: [
    { stage: "attract", title: "Flavor Foundry", detail: "See what a commissioned lot can be.", to: "/foundry" },
    { stage: "capture", title: "Your brief", detail: "Write the commission once; the roaster takes it from there.", to: "/app/market" },
    { stage: "nurture", title: "Provenance dossier", detail: "Follow the farm, the protocol, the cupping and the roast.", to: "/app/market" },
    { stage: "convert", title: "Commission a lot", detail: "Name a roaster, a farm and a cupper team, or use the board.", to: "/app/market" },
    { stage: "retain", title: "Learn", detail: "Taste with the people who cup your lot.", to: "/app/learn" },
    { stage: "referral", title: "Introduce a colleague", detail: "Patron access is by application; point them to the Foundry.", to: "/foundry" },
  ],
};

/** The weakest step (lowest rate with a non-empty previous stage) — the board's next best action. */
export function weakestStage(c: StageCounts): FunnelStage | null {
  const r = stepRates(c);
  let best: FunnelStage | null = null;
  for (const st of FUNNEL_STAGES) {
    const v = r[st];
    if (v === null) continue;
    if (best === null || v < (r[best] as number)) best = st;
  }
  return best;
}

/** EXAMPLE DATA — shown only in demo mode or when live counts cannot be read. Never real customers. */
export const EXAMPLE_SOURCE: FunnelSource = {
  contactsByStage: { first_visit: 120, regular: 18, advocate: 4, wholesale_lead: 3 },
  subscribers: 64,
  deliveriesEngaged: 29,
  loyaltyCards: 14,
  referralsConverted: 2,
};
