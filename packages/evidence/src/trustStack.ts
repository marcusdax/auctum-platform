import { block, type Block } from "./blocks.ts";

/**
 * Product trust stack. A layer counts only when a party that is neither AUCTUM
 * nor the subject of the claim has accepted it. AUCTUM vouching for its own
 * record does not move the stack. (Unrelated to QSBS or estate "trust stacking".)
 */
export const TRUST_LAYERS = ["identity", "evidence", "custody", "quality", "settlement", "governance"] as const;
export type TrustLayer = (typeof TRUST_LAYERS)[number];
export interface LayerAttestation {
  layer: TrustLayer;
  claim: string;
  subjectPartyId: string;
  /** Who checked and accepted it. Null means nobody yet. */
  acceptedByPartyId: string | null;
  evidenceSha256: string | null;
  expiresAt: string | null;
}
export type LayerState = "accepted" | "recorded" | "self_vouched" | "expired" | "empty";
export interface TrustStackResult {
  accepted: number;
  of: number;
  layers: { layer: TrustLayer; state: LayerState; claim: string | null; acceptedByPartyId: string | null }[];
  next: Block | null;
  formulaVersion: "trust-stack-v1.0";
}
const RANK: Record<LayerState, number> = { accepted: 4, recorded: 3, self_vouched: 2, expired: 1, empty: 0 };
const REMEDY: Record<TrustLayer, string> = {
  identity: "Ask the partner's administrator to confirm who signs for the site.",
  evidence: "Ask the receiving party to open the sealed record and accept it.",
  custody: "Ask the next holder to confirm count, weight and seal on arrival.",
  quality: "Ask an independent cupper or the buyer's lab to record a result.",
  settlement: "Reconcile the receipt to the payment processor's record.",
  governance: "Have both parties sign the same rule version and dispute process.",
};

export function evaluateTrustStack(attestations: LayerAttestation[], asOf: string, auctumPartyId = "auctum"): TrustStackResult {
  const stateOf = (a: LayerAttestation): LayerState => {
    if (a.expiresAt && Date.parse(a.expiresAt) <= Date.parse(asOf)) return "expired";
    if (!a.acceptedByPartyId || !a.evidenceSha256) return "recorded";
    return a.acceptedByPartyId === auctumPartyId || a.acceptedByPartyId === a.subjectPartyId ? "self_vouched" : "accepted";
  };
  const layers = TRUST_LAYERS.map((layer) => {
    const best = attestations.filter((a) => a.layer === layer).map((a) => ({ a, s: stateOf(a) })).sort((x, y) => RANK[y.s] - RANK[x.s])[0];
    return { layer, state: best?.s ?? ("empty" as const), claim: best?.a.claim ?? null, acceptedByPartyId: best?.a.acceptedByPartyId ?? null };
  });
  const gap = layers.find((l) => l.state !== "accepted");
  return {
    accepted: layers.filter((l) => l.state === "accepted").length,
    of: TRUST_LAYERS.length,
    layers,
    next: gap ? block(`LAYER_${gap.state.toUpperCase()}`, `The ${gap.layer} layer has no independent acceptance.`, REMEDY[gap.layer]) : null,
    formulaVersion: "trust-stack-v1.0",
  };
}
