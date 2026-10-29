/**
 * Flavor Foundry Phase 6 — verified farmer-roaster relationships. Pure rules (no React, no Supabase) that mirror the guards in
 * supabase/migrations/20261215000000_verified_relationships.sql; scripts/relationships.test.ts checks the constants and messages
 * against that file.
 *
 * Lifecycle of one invitation:
 *   invited   the inviter has confirmed; the other side has not
 *   confirmed both sides confirmed; waiting for an AUCTUM admin to verify
 *   verified  an admin has seen proof of a prior verified lot or invoice (the evidence note)
 *   declined / withdrawn / revoked   ended (the invitee said no / the inviter took it back / either party or an admin ended it)
 *
 * What a verified relationship buys: a DIRECT lot request (no open-capacity listing needed, never queued behind the future
 * opportunity board) and a public "Verified relationship" badge on both profiles and on the lot. It buys NO price change: the Farmer OSP
 * floor ($3/lb), the $900 Design & Protocol Fee and the 1.5% Ledger & Escrow Fee are the same on every lot. Farmers are always free; the roaster side needs
 * Roaster Business ($199) or higher, enforced in SQL and mirrored here for the screen.
 */
import { FOUNDRY_FEATURES } from "./plans.ts";

export type RelationshipStatus = "invited" | "confirmed" | "verified" | "declined" | "withdrawn" | "revoked";
export const LIVE_STATUSES: readonly RelationshipStatus[] = ["invited", "confirmed", "verified"];
export const ENDED_STATUSES: readonly RelationshipStatus[] = ["declined", "withdrawn", "revoked"];

export const MESSAGE_MAX = 300;
export const REASON_MAX = 300;
export const EVIDENCE_MIN = 5;
export const EVIDENCE_MAX = 500;
export const MAX_PENDING_INVITES = 20;
export const DIRECTORY_MIN_QUERY = 3;

export const FEATURE_RELATIONSHIPS = FOUNDRY_FEATURES.verifiedRelationships;
export const FEATURE_DE_NOVO = FOUNDRY_FEATURES.deNovo;

/** The refusal copy. SQL raises these exact strings; the screen shows the same words before the call. */
export const PLAN_MESSAGE = {
  relationships:
    "Verified relationships are part of Roaster Business ($199/mo) and up. Farmers are always free; a roaster needs Business to invite, accept or send a direct request.",
  deNovo: "De Novo lots are part of Roaster Business ($199/mo) and up. Upgrade to author or request one; House and Semi lots stay open on every plan.",
} as const;

export const STATUS_LABEL: Record<RelationshipStatus, string> = {
  invited: "INVITED",
  confirmed: "BOTH CONFIRMED · WAITING FOR AUCTUM",
  verified: "VERIFIED RELATIONSHIP",
  declined: "DECLINED",
  withdrawn: "WITHDRAWN",
  revoked: "REVOKED",
};

export type Turn = "you" | "them" | "admin" | null;

export interface RelationshipItem {
  id: string;
  status: RelationshipStatus;
  role: "farmer" | "roaster";
  counterpartId: string;
  counterpart: string;
  initiatedByMe: boolean;
  turn: Turn;
  message: string | null;
  verifiedAt: string | null;
  evidence: string | null;
  endedAt: string | null;
  endedReason: string | null;
  endedByMe: boolean | null;
  createdAt: string;
  updatedAt: string;
}

export const isLive = (s: RelationshipStatus) => LIVE_STATUSES.includes(s);
export const isEnded = (s: RelationshipStatus) => ENDED_STATUSES.includes(s);

/** The one sentence under each row: what has happened and what happens next. */
export function nextStep(i: Pick<RelationshipItem, "status" | "turn" | "counterpart" | "role" | "endedByMe">): string {
  switch (i.status) {
    case "invited":
      return i.turn === "you" ? `${i.counterpart} asked to be verified with you. Accept to confirm your side.` : `Waiting for ${i.counterpart} to confirm. You can withdraw this.`;
    case "confirmed":
      return "You both confirmed. An AUCTUM admin checks a prior verified lot or invoice, then verifies it. Nothing else is needed from you.";
    case "verified":
      return i.role === "roaster" ? "Verified. You can send this farmer a direct lot request, and both profiles show the badge." : "Verified. This roaster can send you direct lot requests, and both profiles show the badge.";
    case "declined":
      return i.endedByMe ? "You declined this invitation." : `${i.counterpart} declined this invitation.`;
    case "withdrawn":
      return i.endedByMe ? "You withdrew this invitation." : `${i.counterpart} withdrew this invitation.`;
    case "revoked":
      return i.endedByMe ? "You ended this relationship." : "This relationship was ended.";
  }
}

/** Plan check for the roaster side. Farmers are always free; every other persona is not part of this feature. */
export function canUseRelationships(persona: string | null | undefined, can: (feature: string) => boolean): boolean {
  if (persona === "farmer") return true;
  return persona === "roaster" && can(FEATURE_RELATIONSHIPS);
}
export const canAuthorDeNovo = (persona: string | null | undefined, can: (feature: string) => boolean): boolean => persona !== "roaster" || can(FEATURE_DE_NOVO);

export function inviteRefusal(i: { persona: string | null | undefined; can: (feature: string) => boolean; counterpart: string | null; message: string; pending: number }): string | null {
  if (i.persona !== "farmer" && i.persona !== "roaster") return "Relationships are between a farmer and a roaster.";
  if (!canUseRelationships(i.persona, i.can)) return PLAN_MESSAGE.relationships;
  if (!i.counterpart) return i.persona === "farmer" ? "Choose a roaster to invite." : "Choose a farmer to invite.";
  if (i.message.length > MESSAGE_MAX) return `Keep the note under ${MESSAGE_MAX} characters.`;
  if (i.pending >= MAX_PENDING_INVITES) return `You have ${MAX_PENDING_INVITES} invitations waiting. Withdraw one before sending another.`;
  return null;
}

/** A roaster answers (accepts) an invitation only on a plan that includes the feature; a farmer always can. Declining is never gated. */
export function acceptRefusal(persona: string | null | undefined, can: (feature: string) => boolean): string | null {
  return canUseRelationships(persona, can) ? null : PLAN_MESSAGE.relationships;
}

export function evidenceRefusal(evidence: string): string | null {
  const t = evidence.trim();
  if (t.length < EVIDENCE_MIN) return `Record the proof you saw (a prior verified lot or invoice), at least ${EVIDENCE_MIN} characters.`;
  if (t.length > EVIDENCE_MAX) return `Keep the note under ${EVIDENCE_MAX} characters.`;
  return null;
}

export interface DirectRequestInput {
  status: RelationshipStatus | null;
  persona: string | null | undefined;
  can: (feature: string) => boolean;
  tier: "HOUSE" | "SEMI" | "DE NOVO";
}
/** Why a direct request cannot be sent, or null. The kg, roast target and protocol checks are the ordinary requestRefusal ones. */
export function directRequestRefusal(i: DirectRequestInput): string | null {
  if (i.persona !== "roaster") return "Direct requests are for roasters.";
  if (!i.can(FEATURE_RELATIONSHIPS)) return PLAN_MESSAGE.relationships;
  if (i.status !== "verified") return "A direct request needs a verified relationship.";
  if (i.tier === "DE NOVO" && !i.can(FEATURE_DE_NOVO)) return PLAN_MESSAGE.deNovo;
  return null;
}

/** Open (non-direct) request: only the De Novo plan gate is new. */
export function openRequestPlanRefusal(tier: "HOUSE" | "SEMI" | "DE NOVO", can: (feature: string) => boolean): string | null {
  return tier === "DE NOVO" && !can(FEATURE_DE_NOVO) ? PLAN_MESSAGE.deNovo : null;
}

/** Group a list for the screen: what needs you first, then waiting, verified, and ended. */
export function groupRelationships(items: RelationshipItem[]) {
  const live = items.filter((i) => isLive(i.status));
  return {
    needsYou: live.filter((i) => i.status === "invited" && i.turn === "you"),
    waiting: live.filter((i) => (i.status === "invited" && i.turn !== "you") || i.status === "confirmed"),
    verified: live.filter((i) => i.status === "verified"),
    ended: items.filter((i) => isEnded(i.status)),
  };
}

/** Error text for a failed call: a missing function means the migration is not applied yet. */
export function relationshipError(e: { message?: string } | null | undefined): string {
  const m = e?.message ?? "";
  if (/could not find the function|schema cache|does not exist/i.test(m)) return "Verified relationships are not switched on for this workspace yet.";
  return m || "Something went wrong. Try again.";
}

/** True when an error is the plan gate, so the screen can show the upgrade card instead of a bare message. */
export const isPlanError = (msg: string | null | undefined): boolean => !!msg && (msg === PLAN_MESSAGE.relationships || msg === PLAN_MESSAGE.deNovo);
