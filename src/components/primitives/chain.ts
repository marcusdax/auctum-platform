/**
 * Trust-badge hash-chain — client-side verification (Trillian pattern).
 *
 * Mirrors the seeded scheme exactly:
 *   row_number  = 1-based position of the badge row for its entity,
 *                 ordered by created_at ascending
 *   hash        = md5(entity_id + badge_type + status + row_number)
 *   prev_hash   = row 1 → "0x0" (genesis)
 *                 row n → md5(entity_id + badge_type + status + (n - 1))
 *
 * Demo-grade MD5 in the seed; production anchors to SHA-256 Merkle
 * inclusion proofs over an append-only log.
 */
import { supabase } from "@/lib/supabase";
import { md5Hex } from "@/components/primitives/md5";

export interface ChainRow {
  id: string;
  entity_type: string;
  entity_id: string;
  badge_type: string;
  status: string;
  hash: string | null;
  prev_hash: string | null;
  created_at: string | null;
}

export interface LinkVerdict {
  row: ChainRow;
  index: number; // 1-based row number
  expectedHash: string;
  expectedPrev: string;
  hashOk: boolean;
  prevOk: boolean;
}

export interface ChainVerdict {
  links: LinkVerdict[];
  broken: LinkVerdict | null;
  verified: number;
  total: number;
  source: "LIVE" | "FALLBACK";
}

/** Expected hash for a row at 1-based position n. */
export function expectedHash(row: Pick<ChainRow, "entity_id" | "badge_type" | "status">, n: number): string {
  return md5Hex(`${row.entity_id}${row.badge_type}${row.status}${n}`);
}

/** Expected prev_hash: genesis "0x0", else the same content at n-1. */
export function expectedPrev(row: Pick<ChainRow, "entity_id" | "badge_type" | "status">, n: number): string {
  if (n <= 1) return "0x0";
  return md5Hex(`${row.entity_id}${row.badge_type}${row.status}${n - 1}`);
}

/** Verify an ordered chain. Returns the first broken link, if any. */
export function verifyChain(rows: ChainRow[], source: "LIVE" | "FALLBACK" = "LIVE"): ChainVerdict {
  const links: LinkVerdict[] = rows.map((row, i) => {
    const n = i + 1;
    const eh = expectedHash(row, n);
    const ep = expectedPrev(row, n);
    return {
      row,
      index: n,
      expectedHash: eh,
      expectedPrev: ep,
      hashOk: (row.hash ?? "").toLowerCase() === eh,
      prevOk: (row.prev_hash ?? "").toLowerCase() === ep,
    };
  });
  const broken = links.find((l) => !l.hashOk || !l.prevOk) ?? null;
  return { links, broken, verified: links.filter((l) => l.hashOk && l.prevOk).length, total: links.length, source };
}

/** Deterministic demo chain when the DB is unreachable — same scheme. */
export function fallbackChainRows(): ChainRow[] {
  const entity = "lot-001";
  const types = ["origin", "process", "quality", "logistics", "story"];
  return types.map((t, i) => {
    const n = i + 1;
    const base = { entity_id: entity, badge_type: t, status: "verified" };
    return {
      id: `fb-${t}`,
      entity_type: "lot",
      entity_id: entity,
      badge_type: t,
      status: "verified",
      hash: expectedHash(base, n),
      prev_hash: expectedPrev(base, n),
      created_at: null,
    };
  });
}

/** Fetch a lot's trust_badges ordered by created_at; graceful fallback. */
export async function fetchChainRows(entityId?: string): Promise<{ rows: ChainRow[]; source: "LIVE" | "FALLBACK" }> {
  if (entityId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(entityId)) return { rows: fallbackChainRows(), source: "FALLBACK" };
  try {
    let q = supabase
      .from("trust_badges")
      .select("id,entity_type,entity_id,badge_type,status,hash,prev_hash,created_at")
      .eq("entity_type", "lot")
      .order("created_at", { ascending: true });
    if (entityId) q = q.eq("entity_id", entityId);
    const { data, error } = await q;
    if (!error && data && data.length >= 2) {
      // keep only the first entity's chain when no entity specified
      const rows = (data as ChainRow[]).filter((r) => r.entity_id === (entityId ?? (data[0] as ChainRow).entity_id));
      if (rows.length >= 2) return { rows, source: "LIVE" };
    }
  } catch {
    /* fall through */
  }
  return { rows: fallbackChainRows(), source: "FALLBACK" };
}
