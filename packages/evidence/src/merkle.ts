import { canonicalJson, fromHex, sha256Bytes, toHex, utf8 } from "./sha256.ts";

/**
 * RFC 6962 Merkle tree, synchronous, hex in and hex out. Same tree as src/lib/merkle.ts.
 *
 * packages/chain duplicates an odd trailing leaf, so [a,b,c] and [a,b,c,c] share a root.
 * RFC 6962 splits at the largest power of two below n and never duplicates, and every
 * proof here also binds the tree size.
 */
const join = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};
const nodeHash = (l: string, r: string) => toHex(sha256Bytes(join(Uint8Array.of(1), fromHex(l), fromHex(r))));
const split = (n: number) => { let k = 1; while (k * 2 < n) k *= 2; return k; };

export const leafHash = (record: unknown): string =>
  toHex(sha256Bytes(join(Uint8Array.of(0), utf8(typeof record === "string" ? record : canonicalJson(record)))));

export function merkleRoot(leaves: string[]): string {
  if (leaves.length === 0) return toHex(sha256Bytes(new Uint8Array()));
  if (leaves.length === 1) return leaves[0];
  const k = split(leaves.length);
  return nodeHash(merkleRoot(leaves.slice(0, k)), merkleRoot(leaves.slice(k)));
}

export function inclusionProof(leaves: string[], index: number): string[] {
  const n = leaves.length;
  if (!Number.isInteger(index) || index < 0 || index >= n) throw new Error(`Leaf ${index} is out of range for tree size ${n}`);
  if (n === 1) return [];
  const k = split(n);
  return index < k
    ? [...inclusionProof(leaves.slice(0, k), index), merkleRoot(leaves.slice(k))]
    : [...inclusionProof(leaves.slice(k), index - k), merkleRoot(leaves.slice(0, k))];
}

/** RFC 9162 section 2.1.3.2. */
export function verifyInclusion(leaf: string, index: number, treeSize: number, proof: string[], root: string): boolean {
  if (index < 0 || index >= treeSize) return false;
  let fn = index;
  let sn = treeSize - 1;
  let r = leaf;
  for (const p of proof) {
    if (sn === 0) return false;
    if (fn % 2 === 1 || fn === sn) {
      r = nodeHash(p, r);
      while (fn % 2 === 0 && fn !== 0) { fn = Math.floor(fn / 2); sn = Math.floor(sn / 2); }
    } else {
      r = nodeHash(r, p);
    }
    fn = Math.floor(fn / 2);
    sn = Math.floor(sn / 2);
  }
  return sn === 0 && r === root;
}
