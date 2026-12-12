/**
 * "Open the box" homepage (/) — the top of the sales funnel for signed-out visitors.
 * Copy is adapted from the brochure (guides/src/build_brochure.py); prices come from plans.ts so they never drift.
 */
import { PLANS, fmtMoney, foundingFor } from "./plans.ts";
import type { GuideKey } from "./guides.ts";

export type Door = "farmer" | "roaster" | "shop" | "cupper";
export const DOORS: Door[] = ["farmer", "roaster", "shop", "cupper"];

/** ?door=<persona> → Door. Accepts a few aliases so shared links are forgiving. */
export function parseDoor(raw: string | null | undefined): Door | null {
  const v = (raw ?? "").trim().toLowerCase();
  if ((DOORS as string[]).includes(v)) return v as Door;
  if (v === "cafe" || v === "café" || v === "bar") return "shop";
  if (v === "consumer" || v === "member") return "cupper";
  if (v === "producer") return "farmer";
  return null;
}

/** Where `/` sends the visitor: signed-in members go to their persona home; while auth loads we wait. */
export function homeRoute(a: { signedIn: boolean; loading: boolean }): "box" | "app" | "wait" {
  if (a.loading) return "wait";
  return a.signedIn ? "app" : "box";
}

/** Synchronous hint that a Supabase session is stored (default key `sb-<ref>-auth-token`), so `/` can skip painting the box for members while auth loads. */
export function hasStoredSession(store: Pick<Storage, "length" | "key"> | null | undefined): boolean {
  if (!store) return false;
  for (let i = 0; i < store.length; i++) if (/^sb-.+-auth-token$/.test(store.key(i) ?? "")) return true;
  return false;
}

/** Sign-up persona value used by /account (cuppers are stored as the consumer tier). */
export const signupPersona = (d: Door) => (d === "cupper" ? "consumer" : d);
export const signupHref = (d: Door) => `/account?mode=signup&persona=${signupPersona(d)}`;
export const guideKey = (d: Door): GuideKey => d;
export const shareUrl = (d: Door, origin = "https://auctum.coffee") => `${origin}/?door=${d}`;

/** Real prices, built from the plan catalog. */
export function priceLine(d: Door): string {
  const tier = signupPersona(d);
  const paid = PLANS.filter((p) => p.persona_tier === tier && p.amount_cents > 0 && !p.founding && p.code !== "cupper_pro").sort((a, b) => a.rank - b.rank);
  if (d === "farmer") return "Free forever";
  if (d === "cupper") {
    const pro = PLANS.find((p) => p.code === "cupper_pro");
    return `Free · Cupper Pro ${fmtMoney(pro!.amount_cents)}/mo`;
  }
  const per = paid[0]?.perLocation ? "/location/mo" : "/mo";
  return paid.map((p) => `${p.name.replace(/^(Roaster|Shop)\s*/i, "")} ${fmtMoney(p.amount_cents)}`).join(" · ") + ` ${per}`;
}

export function foundingLine(d: Door): string | null {
  if (d !== "roaster" && d !== "shop") return null;
  const f = foundingFor(d);
  return f ? `Founding offer: Business at half price, ${fmtMoney(f.amount_cents)}${f.perLocation ? "/location" : ""}/mo for 24 months, first 50 paying members.` : null;
}

export interface DoorInfo { name: string; color: string; img: string; tag: string; tools: string[]; why: string }
export const DOOR_INFO: Record<Door, DoorInfo> = {
  farmer: {
    name: "Farmer", color: "var(--c-farmer)", img: "/plate-farmer-portrait.png",
    tag: "Grow more, sell higher, learn free.",
    tools: ["Harvest Log & Plot Map", "Agronomy Scorecard, Crop Health & Field Intelligence", "Price Benchmark & Floor Tracker", "Listings, Orders & Invoices", "Buyers CRM, buyer updates & Marketing Studio", "Fermentation Lab, Farm Activities, Sensor Readings & Export Readiness"],
    why: "Paid twice: a $3.00/lb True Price Floor, plus a revenue share by cup score. Mobile-first and offline-first, built for the field.",
  },
  roaster: {
    name: "Roaster", color: "var(--c-roaster)", img: "/plate-roaster-cellar.png",
    tag: "Source with proof, roast with confidence, sell with story.",
    tools: ["Lot Verification & Intake QC", "Counterparty Score & RFQ", "Flavor Foundry", "Recipe Versioning & .alog import / export", "Co-op purchase & custom lots", "Marketing Composer, Storefront & Marketing Studio"],
    why: "Buy only from suppliers who can prove it, version every roast, and carry each lot's proof all the way to the customer's scan.",
  },
  shop: {
    name: "Café / Shop", color: "var(--c-shop)", img: "/plate-shop-bar.png",
    tag: "Buy verified, tell the story, keep the margin.",
    tools: ["POS, Inventory & Online Store", "Menu Engineering & margins", "Loyalty, punch cards & reviews", "Campaigns, automations & CRM", "QR Generator, Story Ledger & Marketing Studio", "SEO Pages & Schema Export"],
    why: "From the till to the table QR to the regulars' circle: margin per SKU, regulars written down, and a story tied to real stock.",
  },
  cupper: {
    name: "Cupper", color: "var(--c-consumer)", img: "/plate-consumer-cup.png",
    tag: "Know where it came from, who made it, that it's real.",
    tools: ["Scan-to-story, no login", "Trust home & proof log", "Follow, Feed & Feed camera", "Learn: free cupper credential", "Cupper Pro Circles", "Monthly house box & pickup QR"],
    why: "Cupper Pro: up to 3 sample packages a month from roasters and shops on AUCTUM. Join through a circle link for 15% off your first month.",
  },
};
