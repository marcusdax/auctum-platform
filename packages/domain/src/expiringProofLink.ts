/**
 * Expiring HMAC Proof Links (feature A3).
 *
 * A printed WR# / DO# / split-box label must resolve to a zero-PII proof, and it must
 * expire so a lost label does not leak forever. Each link is an HMAC-SHA-256 over the
 * subject + expiry, so a drayage driver can open it without an AUCTUM account while the
 * signature still proves it was issued by the warehouse.
 *
 * Deterministic. Uses WebCrypto HMAC (async), available in Node, Deno and the browser.
 */

export const PROOF_LINK_FORMULA_VERSION = "expiring-proof-link-2027.1" as const;

export interface ExpiringProofLink {
  subject: string;
  /** Unix epoch seconds after which the link is not honored. */
  exp: number;
  sig: string;
}

const enc = new TextEncoder();

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
  return [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function message(subject: string, exp: number): string {
  return `${subject}\n${exp}`;
}

export async function signExpiringProofLink(secret: string, subject: string, expiresAtEpoch: number): Promise<ExpiringProofLink> {
  if (!Number.isSafeInteger(expiresAtEpoch) || expiresAtEpoch <= 0) throw new Error(`expiresAtEpoch must be a positive whole second; received ${expiresAtEpoch}`);
  if (!subject.trim()) throw new Error("subject is required.");
  return { subject, exp: expiresAtEpoch, sig: await hmacHex(secret, message(subject, expiresAtEpoch)) };
}

export type ProofLinkVerdict =
  | { valid: true }
  | { valid: false; code: "EXPIRED" | "INVALID_SIGNATURE"; reason: string; remedy: string };

export async function verifyExpiringProofLink(secret: string, link: ExpiringProofLink, nowEpoch: number): Promise<ProofLinkVerdict> {
  if (nowEpoch >= link.exp) {
    return { valid: false, code: "EXPIRED", reason: `This proof link expired at ${new Date(link.exp * 1000).toISOString()}.`, remedy: "Ask the warehouse to issue a fresh link." };
  }
  const expected = await hmacHex(secret, message(link.subject, link.exp));
  if (expected !== link.sig) {
    return { valid: false, code: "INVALID_SIGNATURE", reason: "The link's signature does not match.", remedy: "Treat the label as unverified and confirm the record with the warehouse." };
  }
  return { valid: true };
}
