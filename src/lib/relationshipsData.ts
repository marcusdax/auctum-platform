/** Verified-relationship data access: everything goes through the security-definer RPCs in 20261215000000_verified_relationships.sql. */
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { relationshipError, type RelationshipItem } from "@/lib/relationships";

export interface DirectPartner {
  relationshipId: string;
  farmerId: string;
  name: string;
  slots: { id: string; starts_on: string; ends_on: string; free_kg: number }[];
}
export interface DirectoryHit {
  id: string;
  name: string;
}
export interface AdminQueueRow {
  id: string;
  status: "confirmed" | "verified";
  farmer: string;
  roaster: string;
  since: string;
  verifiedAt: string | null;
  evidence: string | null;
}
export interface BadgePartner {
  name: string;
  persona: string;
  since: string;
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(relationshipError(error));
  return data as T;
}

export function useRelationships() {
  const { user, isAdmin } = useAuth();
  const [items, setItems] = useState<RelationshipItem[] | null>(null);
  const [canUse, setCanUse] = useState(false);
  const [canDeNovo, setCanDeNovo] = useState(false);
  const [queue, setQueue] = useState<AdminQueueRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    let alive = true;
    if (!user) return;
    void (async () => {
      try {
        const [mine, q] = await Promise.all([
          rpc<{ canUse: boolean; canDeNovo: boolean; items: RelationshipItem[] }>("relationships_mine"),
          isAdmin ? rpc<AdminQueueRow[]>("relationships_admin_queue").catch(() => [] as AdminQueueRow[]) : Promise.resolve([] as AdminQueueRow[]),
        ]);
        if (!alive) return;
        setItems(mine?.items ?? []);
        setCanUse(!!mine?.canUse);
        setCanDeNovo(!!mine?.canDeNovo);
        setQueue(q ?? []);
        setError(null);
      } catch (e) {
        if (!alive) return;
        setItems([]);
        setError((e as Error).message);
      }
    })();
    return () => {
      alive = false;
    };
  }, [user, isAdmin, tick]);
  return { items, canUse, canDeNovo, queue, error, reload };
}

/** Roaster: verified farmers a direct request can go to. Empty on a plan without the feature. */
export function useDirectPartners() {
  const { user, entitlements } = useAuth();
  const [partners, setPartners] = useState<DirectPartner[]>([]);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    let alive = true;
    if (!user || entitlements.persona !== "roaster") return;
    void rpc<DirectPartner[]>("direct_request_partners")
      .then((p) => alive && setPartners(p ?? []))
      .catch(() => alive && setPartners([]));
    return () => {
      alive = false;
    };
  }, [user, entitlements.persona, tick]);
  return { partners, reload };
}

/** Public badge data for one profile page (verified pairs only, names only). */
export function useProfileBadges(profileId: string | null | undefined) {
  const [loaded, setLoaded] = useState<{ id: string; partners: BadgePartner[] } | null>(null);
  useEffect(() => {
    let alive = true;
    if (!profileId) return;
    void supabase.rpc("profile_verified_relationships", { p_profile: profileId }).then(({ data, error }) => {
      if (alive && !error && Array.isArray(data)) setLoaded({ id: profileId, partners: data as BadgePartner[] });
    });
    return () => {
      alive = false;
    };
  }, [profileId]);
  // never show one profile's partners on another while the next load is in flight
  return loaded && loaded.id === profileId ? loaded.partners : [];
}

export const searchDirectory = (q: string) => rpc<DirectoryHit[]>("relationship_directory", { p_query: q });
export const inviteRelationship = (counterpart: string, message: string) => rpc<{ id: string }>("invite_relationship", { p_counterpart: counterpart, p_message: message || null });
export const respondRelationship = (id: string, accept: boolean) => rpc("respond_relationship", { p_id: id, p_accept: accept });
export const withdrawRelationship = (id: string) => rpc("withdraw_relationship", { p_id: id });
export const revokeRelationship = (id: string, reason: string) => rpc("revoke_relationship", { p_id: id, p_reason: reason || null });
export const verifyRelationship = (id: string, evidence: string) => rpc("verify_relationship", { p_id: id, p_evidence: evidence });
export const requestLotDirect = (p: { relationship: string; protocolVersion: string; kg: number; roastTarget: string; ospPerKg: number; slot: string | null }) =>
  rpc<{ customLotId: string }>("request_custom_lot_direct", { p_relationship: p.relationship, p_protocol_version: p.protocolVersion, p_kg: p.kg, p_roast_target: p.roastTarget, p_osp_per_kg: p.ospPerKg, p_slot: p.slot });
