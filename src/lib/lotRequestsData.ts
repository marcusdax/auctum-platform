/** Custom lot request data access: everything goes through the security-definer RPCs in 20261212000000_lot_requests.sql. */
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import type { AcceptCheck, LadderLevel, QcState } from "@/lib/ladder";
import { lotRequestError, type AnyStage, type CuppingResult, type CuppingState, type LotQuote, type LotRole, type LotTier } from "@/lib/lotRequests";

export interface BoardLot {
  id: string;
  title: string;
  stage: AnyStage;
  tier: LotTier;
  kg: number;
  roastTarget: string | null;
  role: LotRole;
  farmer: string;
  roaster: string;
  protocolVersionId: string;
  preferredSlotId: string | null;
  slot: { id: string; starts_on: string; ends_on: string } | null;
  fee: number | null;
  platformPct: number | null;
  /** The farmer's OSP, $/kg, and the full upfront quote computed from it (lot_request_quote). */
  ospPerKg: number | null;
  quote: LotQuote | null;
  cupping: CuppingState;
  results: (CuppingResult & { at: string })[];
  feedbackScore: number | null;
  feedbackNote: string | null;
  /** Phase 6: sent straight to a verified partner, skipping open capacity. */
  direct: boolean;
  /** Phase 6: the pair has an admin-verified relationship right now (shown as a badge on the card). */
  verifiedRelationship: boolean;
  /** Phase 8: the farmer's ladder level, and (for the farmer, on a lot still requested) whether they may accept it. */
  farmerLevel?: LadderLevel;
  acceptCheck?: AcceptCheck | null;
  /** Phase 8: fermentation QC checks on file for a lot that has not shipped. */
  qc?: QcState | null;
  createdAt: string;
  updatedAt: string;
}
export interface FarmerOption {
  id: string;
  name: string;
  level?: LadderLevel;
  slots: { id: string; starts_on: string; ends_on: string; free_kg: number }[];
}
export interface CuppingQueueRow {
  id: string;
  title: string;
  tier: LotTier;
  kg: number;
  round: number;
  farmer: string;
  roaster: string;
  fee: number;
  platformPct: number;
  state: CuppingState;
  mine: boolean;
  eligible: boolean;
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(lotRequestError(error));
  return data as T;
}

export function useLotRequests() {
  const { user } = useAuth();
  const [board, setBoard] = useState<BoardLot[] | null>(null);
  const [queue, setQueue] = useState<CuppingQueueRow[]>([]);
  const [farmers, setFarmers] = useState<FarmerOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    let alive = true;
    if (!user) return;
    void (async () => {
      try {
        const [b, q, f] = await Promise.all([
          rpc<BoardLot[]>("lot_request_board"),
          rpc<CuppingQueueRow[]>("lots_awaiting_cupping"),
          rpc<FarmerOption[]>("lot_request_farmers").catch(() => [] as FarmerOption[]),
        ]);
        if (!alive) return;
        setBoard(b ?? []);
        setQueue(q ?? []);
        setFarmers(f ?? []);
        setError(null);
      } catch (e) {
        if (!alive) return;
        setBoard([]);
        setError((e as Error).message);
      }
    })();
    return () => {
      alive = false;
    };
  }, [user, tick]);
  return { board, queue, farmers, error, reload };
}

export const requestLot = (p: { farmer: string; protocolVersion: string; kg: number; roastTarget: string; ospPerKg: number; slot: string | null }) =>
  rpc<{ customLotId: string }>("request_custom_lot", { p_farmer: p.farmer, p_protocol_version: p.protocolVersion, p_kg: p.kg, p_roast_target: p.roastTarget, p_osp_per_kg: p.ospPerKg, p_slot: p.slot });
export const acceptLot = (lot: string, slot: string, note: string) => rpc("accept_custom_lot", { p_lot: lot, p_slot: slot, p_note: note || null });
export const closeRequest = (lot: string, note: string) => rpc("close_lot_request", { p_lot: lot, p_note: note || null });
export const advanceRequest = (lot: string, stage: string, note: string) => rpc("advance_lot_request", { p_lot: lot, p_stage: stage, p_note: note || null });
export const recordCupping = (lot: string, score: number, notes: string, independent: boolean) =>
  rpc("record_lot_cupping", { p_lot: lot, p_score: score, p_notes: notes || null, p_independent: independent });
export const sendFeedback = (lot: string, score: number, note: string) => rpc("submit_lot_feedback", { p_lot: lot, p_score: score, p_note: note || null });
