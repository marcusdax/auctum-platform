/**
 * The persona studios: Marketing Studio's personalization and background features, branded for the members
 * who are not businesses. Cuppers get the Table Kit, Patrons get the Atelier.
 *
 * The rules here are locked (docs/personas/consumer.md, docs/personas/patron.md):
 *  - Cupper (free): upload a photo or keep the default plate. No generation.
 *  - Cupper Pro: may generate a profile cover only when the server's profile_ai_eligibility allows paid plans.
 *    Nothing generated ever sits behind or beside a cupping score: score cards are drawn from real data only.
 *  - Patron: real photos or the default plate only. No generation anywhere.
 *  - Spaces tied to a Foundry lot or a cupping session take real photos only (space_real_only on the server).
 *  - Anything generated carries the AI-GENERATED label and waits for the creator's approval.
 */
import type { PersonaTier } from "@/lib/fallback-data";

export type StudioKind = "cupper" | "cupper_pro" | "patron";

export type StudioOutput = "cover" | "scorecard" | "invite" | "provenance" | "namecard";

export interface StudioSpec {
  kind: StudioKind;
  /** the page title */
  title: string;
  /** the nav and home label; one word or two, mono caps */
  nav: string;
  line: string;
  /** may the cover editor offer AI drafts at all (the server still decides per account) */
  coverAi: boolean;
  outputs: { key: StudioOutput; label: string }[];
}

export const STUDIOS: Record<StudioKind, StudioSpec> = {
  cupper: {
    kind: "cupper",
    title: "Table Kit",
    nav: "TABLE KIT",
    line: "Your cupper's card, your profile cover and invitations to your table, drawn from your own scores.",
    coverAi: false,
    outputs: [{ key: "cover", label: "PROFILE COVER" }, { key: "scorecard", label: "SCORE CARD" }, { key: "invite", label: "TABLE INVITE" }],
  },
  cupper_pro: {
    kind: "cupper_pro",
    title: "Table Kit · Cupper Pro",
    nav: "TABLE KIT",
    line: "Your credential card, your profile cover and invitations to your table, drawn from your own scores.",
    coverAi: true,
    outputs: [{ key: "cover", label: "PROFILE COVER" }, { key: "scorecard", label: "CREDENTIAL CARD" }, { key: "invite", label: "TABLE INVITE" }],
  },
  patron: {
    kind: "patron",
    title: "Patron Atelier",
    nav: "ATELIER",
    line: "A private provenance card for each commission, your profile cover and a name card, set from real records and real photographs.",
    coverAi: false,
    outputs: [{ key: "cover", label: "PROFILE COVER" }, { key: "provenance", label: "PROVENANCE CARD" }, { key: "namecard", label: "NAME CARD" }],
  },
};

/** Which studio a member sees, or null for business personas (they use Marketing Studio). */
export function studioFor(persona: PersonaTier | null, plans: readonly string[]): StudioSpec | null {
  if (persona === "patron") return STUDIOS.patron;
  if (persona === "consumer") return plans.includes("cupper_pro") ? STUDIOS.cupper_pro : STUDIOS.cupper;
  return null;
}

/** Cards built from scores or commission records: never drawn over or next to an image of any kind. */
export const REAL_DATA_ONLY: readonly StudioOutput[] = ["scorecard", "invite", "provenance", "namecard"];

export const COVER_NOTE: Record<StudioKind, string> = {
  cupper: "Upload a photograph of your table, or keep the default plate.",
  cupper_pro: "Upload a photograph of your table, or keep the default plate. Your plan can also draft a cover; drafts carry the AI-GENERATED label and stay private until you approve one. Generated images never appear on a score card.",
  patron: "A real photograph, or the default plate. Patron pages never carry generated images.",
};
