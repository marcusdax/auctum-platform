/**
 * RFC 6962 Merkle log — the algorithm at the core of Google Trillian /
 * Certificate Transparency, implemented natively over WebCrypto SHA-256.
 *
 *   leaf hash   MTH({d0})      = SHA-256(0x00 || d0)
 *   node hash   MTH(D[n])      = SHA-256(0x01 || MTH(D[0:k]) || MTH(D[k:n]))
 *               where k is the largest power of two < n
 *   empty tree  MTH({})        = SHA-256("")
 *
 * Provides tree heads, inclusion (audit) proofs, consistency proofs, and the
 * verifiers for both (RFC 9162 §2.1.3.2 / §2.1.4.2 algorithms), so anyone can
 * check that a badge is in the log and that the log only ever grew —
 * without trusting Auctum's database.
 */

const enc = new TextEncoder();

export type Hash = Uint8Array;

async function sha256(...parts: Uint8Array[]): Promise<Hash> {
  const len = parts.reduce((a, p) => a + p.length, 0);
  const buf = new Uint8Array(len);
  let o = 0;
  for (const p of parts) {
    buf.set(p, o);
    o += p.length;
  }
  return new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
}

const LEAF = new Uint8Array([0x00]);
const NODE = new Uint8Array([0x01]);

export function toHex(h: Hash): string {
  return [...h].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function fromHex(s: string): Hash {
  const clean = s.replace(/^0x/, "");
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function eq(a: Hash, b: Hash): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

export async function leafHash(data: string | Uint8Array): Promise<Hash> {
  return sha256(LEAF, typeof data === "string" ? enc.encode(data) : data);
}

export async function nodeHash(left: Hash, right: Hash): Promise<Hash> {
  return sha256(NODE, left, right);
}

/** Largest power of two strictly less than n (n ≥ 2). */
function splitPoint(n: number): number {
  let k = 1;
  while (k << 1 < n) k <<= 1;
  return k;
}

/** Merkle tree hash over pre-computed leaf hashes. */
export async function rootOf(leaves: Hash[]): Promise<Hash> {
  if (leaves.length === 0) return sha256();
  if (leaves.length === 1) return leaves[0];
  const k = splitPoint(leaves.length);
  return nodeHash(await rootOf(leaves.slice(0, k)), await rootOf(leaves.slice(k)));
}

/** PATH(m, D[n]) — audit path for leaf index m (0-based). */
export async function inclusionProof(leaves: Hash[], m: number): Promise<Hash[]> {
  const n = leaves.length;
  if (m < 0 || m >= n) throw new Error(`leaf ${m} out of range for tree size ${n}`);
  if (n === 1) return [];
  const k = splitPoint(n);
  if (m < k) return [...(await inclusionProof(leaves.slice(0, k), m)), await rootOf(leaves.slice(k))];
  return [...(await inclusionProof(leaves.slice(k), m - k)), await rootOf(leaves.slice(0, k))];
}

/** SUBPROOF(m, D[n], b) from RFC 6962 §2.1.2. */
async function subproof(m: number, leaves: Hash[], b: boolean): Promise<Hash[]> {
  const n = leaves.length;
  if (m === n) return b ? [] : [await rootOf(leaves)];
  const k = splitPoint(n);
  if (m <= k) return [...(await subproof(m, leaves.slice(0, k), b)), await rootOf(leaves.slice(k))];
  return [...(await subproof(m - k, leaves.slice(k), false)), await rootOf(leaves.slice(0, k))];
}

/** PROOF(m, D[n]) — consistency proof between tree sizes m and n. */
export async function consistencyProof(leaves: Hash[], m: number): Promise<Hash[]> {
  const n = leaves.length;
  if (m < 1 || m > n) throw new Error(`old size ${m} invalid for tree size ${n}`);
  if (m === n) return [];
  return subproof(m, leaves, true);
}

/** RFC 9162 §2.1.3.2 — verify an inclusion proof against a root. */
export async function verifyInclusion(
  leaf: Hash,
  index: number,
  treeSize: number,
  proof: Hash[],
  root: Hash
): Promise<boolean> {
  if (index >= treeSize) return false;
  let fn = index;
  let sn = treeSize - 1;
  let r = leaf;
  for (const p of proof) {
    if (sn === 0) return false;
    if (fn % 2 === 1 || fn === sn) {
      r = await nodeHash(p, r);
      if (fn % 2 === 0) {
        while (fn % 2 === 0 && fn !== 0) {
          fn >>= 1;
          sn >>= 1;
        }
      }
    } else {
      r = await nodeHash(r, p);
    }
    fn >>= 1;
    sn >>= 1;
  }
  return sn === 0 && eq(r, root);
}

/** RFC 9162 §2.1.4.2 — verify a consistency proof between two roots. */
export async function verifyConsistency(
  oldSize: number,
  newSize: number,
  oldRoot: Hash,
  newRoot: Hash,
  proof: Hash[]
): Promise<boolean> {
  if (oldSize > newSize || oldSize < 1) return false;
  if (oldSize === newSize) return proof.length === 0 && eq(oldRoot, newRoot);
  let path = proof;
  // if old size is an exact power of two, the old root is the first node
  if ((oldSize & (oldSize - 1)) === 0) path = [oldRoot, ...proof];
  if (path.length === 0) return false;
  let fn = oldSize - 1;
  let sn = newSize - 1;
  while (fn % 2 === 1) {
    fn >>= 1;
    sn >>= 1;
  }
  let fr = path[0];
  let sr = path[0];
  for (const c of path.slice(1)) {
    if (sn === 0) return false;
    if (fn % 2 === 1 || fn === sn) {
      fr = await nodeHash(c, fr);
      sr = await nodeHash(c, sr);
      if (fn % 2 === 0) {
        while (fn % 2 === 0 && fn !== 0) {
          fn >>= 1;
          sn >>= 1;
        }
      }
    } else {
      sr = await nodeHash(sr, c);
    }
    fn >>= 1;
    sn >>= 1;
  }
  return sn === 0 && eq(fr, oldRoot) && eq(sr, newRoot);
}

/** Canonical leaf serialisation: sorted keys, no whitespace — stable across clients. */
export function canonicalJson(obj: Record<string, unknown>): string {
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${JSON.stringify(obj[k] ?? null)}`).join(",")}}`;
}
