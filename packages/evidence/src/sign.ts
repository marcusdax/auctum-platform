import crypto from "node:crypto";
import { canonicalJson, sha256Bytes, utf8 } from "./sha256.ts";
import type { UnsignedCredential } from "./exports.ts";

/** Data Integrity proof following eddsa-jcs-2022: SHA-256(proof config) || SHA-256(document), signed with Ed25519. */
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function base58(bytes: Uint8Array): string {
  let n = BigInt(`0x${Buffer.from(bytes).toString("hex") || "0"}`);
  let out = "";
  while (n > 0n) { out = B58[Number(n % 58n)] + out; n /= 58n; }
  for (const b of bytes) { if (b !== 0) break; out = `1${out}`; }
  return out;
}
function unbase58(s: string): Buffer {
  let n = 0n;
  for (const c of s) { const i = B58.indexOf(c); if (i < 0) throw new Error("Invalid base58"); n = n * 58n + BigInt(i); }
  const hex = n.toString(16);
  const body = n === 0n ? Buffer.alloc(0) : Buffer.from(hex.length % 2 ? `0${hex}` : hex, "hex");
  return Buffer.concat([Buffer.alloc(/^1*/.exec(s)![0].length), body]);
}
export interface DataIntegrityProof {
  "@context": string[];
  type: "DataIntegrityProof";
  cryptosuite: "eddsa-jcs-2022";
  created: string;
  verificationMethod: string;
  proofPurpose: "assertionMethod";
  proofValue: string;
}
const digest = (config: unknown, doc: unknown) => Buffer.concat([sha256Bytes(utf8(canonicalJson(config))), sha256Bytes(utf8(canonicalJson(doc)))]);

export function signCredential(doc: UnsignedCredential, key: { privateKeyPem: string; verificationMethod: string; created: string }) {
  const config = { "@context": doc["@context"], type: "DataIntegrityProof", cryptosuite: "eddsa-jcs-2022", created: key.created, verificationMethod: key.verificationMethod, proofPurpose: "assertionMethod" } as const;
  const sig = crypto.sign(null, digest(config, doc), crypto.createPrivateKey(key.privateKeyPem));
  return { ...doc, proof: { ...config, proofValue: `z${base58(sig)}` } as DataIntegrityProof };
}
export function verifyCredential(signed: UnsignedCredential & { proof: DataIntegrityProof }, publicKeyPem: string): boolean {
  try {
    const { proof, ...doc } = signed;
    const { proofValue, ...config } = proof;
    if (proof.cryptosuite !== "eddsa-jcs-2022" || !proofValue.startsWith("z")) return false;
    return crypto.verify(null, digest(config, doc), crypto.createPublicKey(publicKeyPem), unbase58(proofValue.slice(1)));
  } catch {
    return false;
  }
}
