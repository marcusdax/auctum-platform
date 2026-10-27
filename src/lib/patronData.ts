/** Patron data access: everything goes through the security-definer RPCs in 20261220000000_patron.sql. */
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import type { FarmerOption } from "@/lib/lotRequestsData";
import { patronError, type AdminApplication, type Delivery, type PatronApplication, type PatronDossier, type RoasterCommission } from "@/lib/patron";

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(patronError(error));
  return data as T;
}

export interface Named { id: string; name: string; credential?: string }

/** The signed-in consumer's own application (latest first), for the status panel. */
export function useMyApplication() {
  const { user } = useAuth();
  const [app, setApp] = useState<PatronApplication | null | undefined>(undefined);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    let alive = true;
    if (!user) return;
    void rpc<PatronApplication | null>("patron_my_application").then((a) => alive && setApp(a ?? null)).catch(() => alive && setApp(null));
    return () => { alive = false; };
  }, [user, tick]);
  return { app: user ? app : null, reload };
}
export const applyForPatron = (p: { organization: string; role: string; website: string; scale: string; intent: string; referral: string }) =>
  rpc("patron_apply", { p_organization: p.organization, p_role_title: p.role || null, p_website: p.website || null, p_scale: p.scale, p_intent: p.intent, p_referral: p.referral || null });
export const withdrawApplication = () => rpc("patron_withdraw_application");

/** A Patron's commissions and the pick lists for a new one. */
export function usePatronWorkspace() {
  const { user } = useAuth();
  const [mine, setMine] = useState<PatronDossier[] | null>(null);
  const [roasters, setRoasters] = useState<Named[]>([]);
  const [farms, setFarms] = useState<FarmerOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    let alive = true;
    if (!user) return;
    void (async () => {
      try {
        const [m, r, f] = await Promise.all([
          rpc<PatronDossier[]>("patron_commissions_mine"),
          rpc<Named[]>("patron_roasters").catch(() => [] as Named[]),
          rpc<FarmerOption[]>("lot_request_farmers").catch(() => [] as FarmerOption[]),
        ]);
        if (!alive) return;
        setMine(m ?? []); setRoasters(r ?? []); setFarms(f ?? []); setError(null);
      } catch (e) {
        if (!alive) return;
        setMine([]); setError((e as Error).message);
      }
    })();
    return () => { alive = false; };
  }, [user, tick]);
  return { mine, roasters, farms, error, reload };
}
export const fetchCuppers = (tier: string) => rpc<Named[]>("patron_cuppers", { p_tier: tier });
export const createCommission = (p: { via: string; roaster: string | null; farmer: string | null; tier: string; kg: number; delivery: Delivery; brief: string; cuppers: string[] }) =>
  rpc<{ id: string }>("patron_commission_create", { p_via: p.via, p_roaster: p.roaster, p_farmer: p.farmer, p_tier: p.tier, p_kg: p.kg, p_delivery: p.delivery, p_brief: p.brief, p_cuppers: p.cuppers });
export const withdrawCommission = (id: string) => rpc("patron_commission_withdraw", { p_commission: id });
export const openCupping = (id: string) => rpc("patron_commission_open_cupping", { p_commission: id });
export const fetchDossier = (id: string) => rpc<PatronDossier>("patron_dossier", { p_commission: id });

/** The roaster's side: addressed, the board, and the ones it holds. */
export function useRoasterCommissions() {
  const { user } = useAuth();
  const [rows, setRows] = useState<RoasterCommission[] | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    let alive = true;
    if (!user) return;
    void rpc<RoasterCommission[]>("patron_commissions_roaster").then((r) => alive && setRows(r ?? [])).catch(() => alive && setRows([]));
    return () => { alive = false; };
  }, [user, tick]);
  return { rows, reload };
}
export const claimCommission = (p: { commission: string; farmer: string; protocolVersion: string; slot: string | null; roastTarget: string; ospPerKg: number }) =>
  rpc("patron_commission_claim", { p_commission: p.commission, p_farmer: p.farmer, p_protocol_version: p.protocolVersion, p_slot: p.slot, p_roast_target: p.roastTarget, p_osp_per_kg: p.ospPerKg });
export const declineCommission = (id: string, note: string) => rpc("patron_commission_decline", { p_commission: id, p_note: note || null });
export const publishRecipe = (id: string, recipe: string) => rpc("patron_commission_recipe", { p_commission: id, p_recipe: recipe });

/** Admin: the application queue. */
export const listApplications = (status: string | null) => rpc<AdminApplication[]>("admin_patron_applications", { p_status: status });
export const decideApplication = (id: string, approve: boolean, note: string) => rpc("admin_patron_decide", { p_id: id, p_approve: approve, p_note: note || null });

/** Farms with open Fermentation Lab capacity, for a roaster taking a commission. */
export function useFarmOptions(enabled: boolean) {
  const [farms, setFarms] = useState<FarmerOption[]>([]);
  useEffect(() => {
    let alive = true;
    if (!enabled) return;
    void rpc<FarmerOption[]>("lot_request_farmers").then((f) => alive && setFarms(f ?? [])).catch(() => undefined);
    return () => { alive = false; };
  }, [enabled]);
  return farms;
}
