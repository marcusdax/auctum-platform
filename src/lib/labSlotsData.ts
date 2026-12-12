/** Fermentation Lab scheduling data access (tables in 20261211000000_lab_slots.sql; RLS does the authorising). */
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { scheduleError, weekEnd as weekEndOf, type LabSlot, type LabTank, type SlotStatus, type TankKind } from "@/lib/labSlots";

export interface LabState {
  loaded: boolean;
  tanks: LabTank[];
  slots: LabSlot[];
  /** set when the scheduling tables are missing or unreadable */
  error: string | null;
}

/** The signed-in farmer's tanks and slots; `reload` re-reads after a write. */
export function useLabSlots() {
  const { user } = useAuth();
  const [state, setState] = useState<LabState>({ loaded: false, tanks: [], slots: [], error: null });
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    let alive = true;
    if (!user) return;
    void (async () => {
      const [t, s] = await Promise.all([
        supabase.from("lab_tanks").select("*").eq("account_id", user.id).order("created_at"),
        supabase.from("lab_slots").select("*").eq("account_id", user.id).order("starts_on"),
      ]);
      if (!alive) return;
      const err = t.error ?? s.error;
      setState({ loaded: true, tanks: (t.data as LabTank[] | null) ?? [], slots: (s.data as LabSlot[] | null) ?? [], error: err ? scheduleError(err) : null });
    })();
    return () => {
      alive = false;
    };
  }, [user, tick]);
  return { ...state, reload };
}

const fail = (e: { message?: string; code?: string } | null) => {
  if (e) throw new Error(scheduleError(e));
};

export async function addTank(accountId: string, v: { name: string; kind: TankKind; capacity_kg: number; notes: string }) {
  const { error } = await supabase.from("lab_tanks").insert({ account_id: accountId, name: v.name.trim(), kind: v.kind, capacity_kg: v.capacity_kg, notes: v.notes.trim() || null });
  fail(error);
}
export async function archiveTank(id: string) {
  const { error } = await supabase.from("lab_tanks").update({ archived: true }).eq("id", id);
  fail(error);
}
export async function addSlots(accountId: string, tankId: string, mondays: string[], capacityKg: number, extra: { status?: "open" | "held"; notes?: string | null } = {}) {
  if (!mondays.length) return;
  const rows = mondays.map((m) => ({ account_id: accountId, tank_id: tankId, granularity: "week", starts_on: m, ends_on: weekEndOf(m), capacity_kg: capacityKg, status: extra.status ?? "open", notes: extra.notes ?? null }));
  const { error } = await supabase.from("lab_slots").insert(rows);
  fail(error);
}
export async function updateSlot(id: string, patch: { capacity_kg?: number; booked_kg?: number; status?: SlotStatus; notes?: string | null }) {
  const { error } = await supabase.from("lab_slots").update(patch).eq("id", id);
  fail(error);
}
export async function deleteSlot(id: string) {
  const { error } = await supabase.from("lab_slots").delete().eq("id", id);
  fail(error);
}

