/** Opportunity board data access: everything goes through the security-definer RPCs in 20261217000000_opportunity_board.sql. */
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { lotRequestError, type LotQuote, type LotTier } from "@/lib/lotRequests";
import type { LadderLevel } from "@/lib/ladder";
import type { ApplicationStatus, MinLevel, OpportunityStatus } from "@/lib/opportunities";

export interface FarmerOpportunity {
  id: string;
  roaster: string;
  tier: LotTier;
  kg: number;
  roastTarget: string;
  minLevel: MinLevel;
  note: string | null;
  closesAt: string;
  createdAt: string;
  fee: number;
  platformPct: number;
  ospPerKg: number | null;
  quote: LotQuote | null;
  application: { id: string; status: ApplicationStatus } | null;
  canApply: boolean;
  reason: string | null;
}
export interface MyApplication {
  id: string;
  status: ApplicationStatus;
  opportunityId: string;
  roaster: string;
  tier: LotTier;
  kg: number;
  roastTarget: string;
  customLotId: string | null;
  appliedAt: string;
}
export interface FarmerBoard {
  role: "farmer";
  level: LadderLevel;
  open: FarmerOpportunity[];
  locked: Record<MinLevel, number>;
  mine: MyApplication[];
}
export interface Applicant {
  id: string;
  farmer: string;
  status: ApplicationStatus;
  message: string | null;
  appliedAt: string;
  level: LadderLevel;
  cleanLots: number;
  slot: { starts_on: string; ends_on: string } | null;
}
export interface RoasterOpportunity {
  id: string;
  tier: LotTier;
  kg: number;
  roastTarget: string;
  minLevel: MinLevel;
  note: string | null;
  status: OpportunityStatus;
  closesAt: string;
  createdAt: string;
  customLotId: string | null;
  ospPerKg: number | null;
  protocol: string | null;
  applicants: Applicant[];
}
export interface RoasterBoard {
  role: "roaster";
  maxOpen: number;
  items: RoasterOpportunity[];
}
export type OpportunityBoard = FarmerBoard | RoasterBoard | { role: null };

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(lotRequestError(error));
  return data as T;
}

export function useOpportunityBoard() {
  const { user } = useAuth();
  const [board, setBoard] = useState<OpportunityBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    let alive = true;
    if (!user) return;
    void rpc<OpportunityBoard>("opportunity_board")
      .then((b) => {
        if (!alive) return;
        setBoard(b ?? { role: null });
        setError(null);
      })
      .catch((e: Error) => {
        if (!alive) return;
        setBoard({ role: null });
        setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [user, tick]);
  return { board, error, reload };
}

export const postOpportunity = (p: { protocolVersion: string; kg: number; roastTarget: string; ospPerKg: number; minLevel: MinLevel; days: number; note: string }) =>
  rpc<{ opportunityId: string }>("post_lot_opportunity", { p_protocol_version: p.protocolVersion, p_kg: p.kg, p_roast_target: p.roastTarget, p_osp_per_kg: p.ospPerKg, p_min_level: p.minLevel, p_days: p.days, p_note: p.note || null });
export const closeOpportunity = (id: string) => rpc("close_lot_opportunity", { p_opportunity: id });
export const applyToOpportunity = (id: string, slot: string | null, message: string) =>
  rpc("apply_to_opportunity", { p_opportunity: id, p_slot: slot, p_message: message || null });
export const withdrawApplication = (id: string) => rpc("withdraw_opportunity_application", { p_application: id });
export const selectApplicant = (id: string) => rpc<{ customLotId: string }>("select_opportunity_applicant", { p_application: id });
