/** Pure rules for the desk outbox, kept apart from the browser and the network so they can be tested. */
export interface DeskRecord {
  id: string;
  kind: string;
  lotCode: string;
  summary: string;
  body: string;
  createdAt: string;
}

export type SaveOutcome =
  | { saved: true; sha256: string }
  /** final: sending the same record again can't help. */
  | { saved: false; final: boolean; message: string };

export function matchSaveResults(batch: DeskRecord[], localHashes: Map<string, string>, reply: unknown): Map<string, SaveOutcome> {
  const rows = new Map<string, { status?: string; sha256?: string; reason?: string }>();
  if (Array.isArray(reply)) for (const row of reply) if (row && typeof row.id === "string") rows.set(row.id, row);
  return new Map(
    batch.map((r): [string, SaveOutcome] => {
      const row = rows.get(r.id);
      if (!row) return [r.id, { saved: false, final: false, message: "The database gave no answer for this record." }];
      if (row.status !== "saved") return [r.id, { saved: false, final: true, message: row.reason || "This record was refused." }];
      if (!row.sha256 || row.sha256 !== localHashes.get(r.id)) {
        return [r.id, { saved: false, final: true, message: "The saved copy doesn't match this device's copy." }];
      }
      return [r.id, { saved: true, sha256: row.sha256 }];
    }),
  );
}

/** The Warehouse Desk runs on invented records, so anything it queued is a sample, flag or no flag. */
const SAMPLE_ONLY_KINDS = new Set(["warehouse_receiving", "moisture_aw_log", "release_scan", "sample_draw", "split_pick_ticket", "warehouse_cycle_count"]);
export const isSampleKind = (kind: string): boolean => SAMPLE_ONLY_KINDS.has(kind);

/** Trims history to `max`, but never drops a record that hasn't been saved yet. */
export function keepForStorage<T extends { status: string }>(rows: T[], max: number): T[] {
  const waiting = rows.filter((r) => r.status !== "synced" && r.status !== "sample").length;
  let room = Math.max(0, max - waiting);
  return rows.filter((r) => {
    if (r.status !== "synced" && r.status !== "sample") return true;
    if (room === 0) return false;
    room -= 1;
    return true;
  });
}
