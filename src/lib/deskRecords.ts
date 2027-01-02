/**
 * Saves desk records to the member's own account (public.desk_saved_records).
 * A record counts as saved only when the database returns the same SHA-256 that this device computed.
 */
import { supabase } from "@/lib/supabase";
import { sha256Hex } from "@/lib/hash";
import { matchSaveResults, type DeskRecord, type SaveOutcome } from "@/lib/deskRecordMatch";

export type { DeskRecord, SaveOutcome } from "@/lib/deskRecordMatch";

const BATCH = 50;

export async function currentMemberId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

export async function saveDeskRecords(records: DeskRecord[]): Promise<Map<string, SaveOutcome>> {
  const out = new Map<string, SaveOutcome>();
  for (let i = 0; i < records.length; i += BATCH) {
    const batch = records.slice(i, i + BATCH);
    const hashes = new Map(await Promise.all(batch.map(async (r) => [r.id, await sha256Hex(r.body)] as const)));
    const { data, error } = await supabase.rpc("save_desk_records", { p_records: batch });
    if (error) {
      const message = error.hint || error.message || "Your account couldn't be reached.";
      for (const r of batch) out.set(r.id, { saved: false, final: false, message });
      continue;
    }
    for (const [id, o] of matchSaveResults(batch, hashes, data)) out.set(id, o);
  }
  return out;
}
