/**
 * Getting-started checklists (Phase 3, decision 8). Pure — scripts/onboarding.test.ts checks it.
 *
 * Where each tick comes from:
 *   - "fact" steps are derived from real rows by public.my_onboarding() (migration 20261208000000_onboarding.sql).
 *   - "manual" steps have no data source; the tool records them in public.onboarding_steps
 *     (markStep() in src/lib/onboardingClient.ts) — e.g. a price check run, a table QR printed, a partner link copied.
 *   - Collapse/dismiss state is per-browser (localStorage) so it never blocks anyone.
 */
export type Persona = "farmer" | "roaster" | "shop" | "consumer" | "patron";
export type Checklist = Persona | "partner";

export interface Step {
  key: string;
  label: string;
  to: string;
  /** a key in my_onboarding().facts, or a manual step key stored in onboarding_steps */
  source: { fact: string } | { manual: string };
}

const PROFILE: Step = { key: "profile", label: "Complete your profile — bio, location and a photo or logo", to: "/app/settings?section=profile", source: { fact: "profile" } };
const PLAN: Step = { key: "plan", label: "Choose a plan (free tools work without one)", to: "/pricing", source: { fact: "plan" } };
const CIRCLE: Step = { key: "circle", label: "Start your circle and share its link", to: "/app/circle", source: { fact: "circle" } };

export const CHECKLISTS: Record<Checklist, Step[]> = {
  farmer: [
    PROFILE,
    { key: "plot", label: "Add your first plot", to: "/app/biz?tool=plot-map", source: { fact: "plot" } },
    { key: "harvest", label: "Log a harvest", to: "/app/biz?tool=harvest-log", source: { fact: "harvest" } },
    { key: "lot", label: "Create your first lot (and get its QR)", to: "/app/biz?tool=plot-map", source: { fact: "lot" } },
    { key: "price_check", label: "Run a price check", to: "/app/biz?tool=price-benchmark", source: { manual: "price_check" } },
    { key: "learn", label: "Start a free Learn module", to: "/app/learn", source: { fact: "learn" } },
    { key: "map", label: "Put your farm on the map", to: "/app/settings?section=map", source: { fact: "map" } },
  ],
  roaster: [
    PROFILE,
    PLAN,
    { key: "lot", label: "Add a green lot", to: "/app/biz?tool=lot-verify", source: { fact: "lot" } },
    { key: "roast", label: "Import your first roast profile", to: "/app/biz?tool=recipe-versioning", source: { fact: "roast" } },
    { key: "catalog", label: "Add a catalog item", to: "/app/biz?tool=roaster-products", source: { fact: "catalog" } },
    { key: "price_list", label: "Create a wholesale price list", to: "/app/biz?tool=order-pipeline", source: { fact: "price_list" } },
    CIRCLE,
    { key: "stripe", label: "Connect Stripe payouts", to: "/app/settings?section=paid", source: { fact: "stripe" } },
  ],
  shop: [
    PROFILE,
    PLAN,
    { key: "menu", label: "Add your menu items", to: "/app/biz?tool=menu-engineering", source: { fact: "menu" } },
    { key: "customers", label: "Add or import your first customers", to: "/app/biz?tool=customer-feed", source: { fact: "customers" } },
    { key: "loyalty", label: "Set up a loyalty card", to: "/app/biz?tool=loyalty", source: { fact: "loyalty" } },
    { key: "table_qr", label: "Print a table QR", to: "/app/biz?tool=qr-generator", source: { manual: "table_qr" } },
    CIRCLE,
    { key: "campaign", label: "Send your first campaign", to: "/app/biz?tool=customer-feed", source: { fact: "campaign" } },
  ],
  consumer: [
    PROFILE,
    { key: "follow3", label: "Follow 3 producers", to: "/app/map", source: { fact: "follow3" } },
    { key: "post", label: "Make your first feed post", to: "/app/feed", source: { fact: "post" } },
    { key: "scan", label: "Scan or verify a lot", to: "/app/market", source: { manual: "scan" } },
    { key: "joined_circle", label: "Join a circle from a café's link", to: "/circles", source: { fact: "joined_circle" } },
    { key: "credential", label: "Earn a cupping credential", to: "/app/learn", source: { fact: "credential" } },
    { key: "score", label: "Submit your first cupping score", to: "/app/feed?tab=spaces", source: { fact: "score" } },
  ],
  patron: [
    PROFILE,
    { key: "patron_commission", label: "Commission your first Foundry lot", to: "/app/market?tab=commissions", source: { manual: "patron_commission" } },
    { key: "patron_dossier", label: "Open a provenance dossier", to: "/app/market?tab=commissions", source: { manual: "patron_dossier" } },
  ],
  partner: [
    { key: "partner", label: "Get your partner link", to: "/app/settings?section=affiliate", source: { fact: "partner" } },
    { key: "link_copied", label: "Copy and share your link", to: "/app/settings?section=affiliate", source: { manual: "link_copied" } },
    { key: "referral", label: "Your first referral is tracked", to: "/app/settings?section=affiliate", source: { fact: "referral" } },
    { key: "stripe", label: "Set up payouts", to: "/app/settings?section=paid", source: { fact: "stripe" } },
  ],
};

export interface OnboardingState { facts: Record<string, boolean>; manual: string[] }

export interface StepStatus extends Step { done: boolean }

export function statusFor(list: Checklist, s: OnboardingState | null): { steps: StepStatus[]; done: number; total: number; complete: boolean } {
  const steps = CHECKLISTS[list].map((st) => ({
    ...st,
    done: !!s && ("fact" in st.source ? !!s.facts[st.source.fact] : s.manual.includes(st.source.manual)),
  }));
  const done = steps.filter((x) => x.done).length;
  return { steps, done, total: steps.length, complete: done === steps.length };
}

/** The partner card shows only for members with a creator partner row (or an application). */
export const showPartnerList = (s: OnboardingState | null) => !!s && (!!s.facts.partner || !!s.facts.partner_applied);

export const MANUAL_STEPS = Object.values(CHECKLISTS).flat().flatMap((s) => ("manual" in s.source ? [s.source.manual] : []));
