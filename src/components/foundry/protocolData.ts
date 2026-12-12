/** Fermentation protocols + their versions + the legacy-roast mapping, for the Flavor Foundry tabs. */
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import type { ProtocolRow, ProtocolVersionRow } from "@/lib/protocol";

export interface BackfillLink { recipe_version_id: string; protocol_version_id: string }

export function useProtocolData() {
  const { profileId } = useAuth();
  const [protocols, setProtocols] = useState<ProtocolRow[]>([]);
  const [pversions, setPversions] = useState<ProtocolVersionRow[]>([]);
  const [links, setLinks] = useState<BackfillLink[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    if (!profileId) return;
    void (async () => {
      try {
        const p = await supabase.from("fermentation_protocols").select("id,owner_id,name,source_recipe_id,created_at").eq("owner_id", profileId).order("created_at");
        const rows = (p.data as ProtocolRow[] | null) ?? [];
        const ids = rows.map((x) => x.id);
        const v = ids.length ? await supabase.from("protocol_versions").select("*").in("protocol_id", ids).order("version", { ascending: true }) : { data: [], error: null };
        const vids = ((v.data as ProtocolVersionRow[] | null) ?? []).map((x) => x.id);
        const l = vids.length ? await supabase.from("protocol_backfill_links").select("recipe_version_id,protocol_version_id").in("protocol_version_id", vids) : { data: [], error: null };
        if (cancelled) return;
        if (!p.error) setProtocols(rows);
        if (!v.error && v.data) setPversions(v.data as ProtocolVersionRow[]);
        if (!l.error && l.data) setLinks(l.data as BackfillLink[]);
      } catch {
        /* migration not applied / offline: the Process tab starts empty and roast saves fall back to the legacy payload */
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profileId]);
  return { protocols, setProtocols, pversions, setPversions, links, ready };
}
