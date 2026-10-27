/** Shared recipe + recipe_versions loader for the recipe-versioning tabs (Artisan, Croaster, Diff, Flavor Foundry). */
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

export interface Recipe {
  id: string;
  name: string;
  is_sample?: boolean;
}
export interface Version {
  id: string;
  recipe_id: string;
  version: number;
  charge_temp_c: number | null;
  drop_temp_c: number | null;
  duration_s: number | null;
  curve: { t: number; temp: number }[] | null;
  notes: string | null;
  hash: string | null;
  prev_hash: string | null;
  /** Flavor Foundry dial payload (20261125000000_flavor_foundry.sql) */
  foundry?: unknown;
  /** fermentation protocol version this roast was built for (20261210000000_foundry_protocols.sql); legacy rows resolve via protocol_backfill_links */
  protocol_version_id?: string | null;
  localOnly?: boolean;
}


export function useRecipeData() {
  // members see only their own recipes (recipes are publicly readable for the Trust log; Phase 3)
  const { profileId } = useAuth();
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [tick, setTick] = useState(0);
  const reload = () => setTick((t) => t + 1);
  useEffect(() => {
    let cancelled = false;
    if (!profileId) return;
    void (async () => {
      try {
        const r = await supabase.from("recipes").select("id,name,is_sample").eq("owner_id", profileId).order("created_at");
        const ids = ((r.data as Recipe[] | null) ?? []).map((x) => x.id);
        const v = ids.length
          ? await supabase.from("recipe_versions").select("*").in("recipe_id", ids).order("version", { ascending: true })
          : { data: [], error: null };
        if (cancelled) return;
        if (!r.error && r.data) setRecipes(r.data as Recipe[]);
        if (!v.error && v.data) setVersions(v.data as Version[]);
      } catch {
        /* offline: nothing to show */
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profileId, tick]);
  const createRecipe = async (name: string): Promise<string | null> => {
    if (!profileId || !name.trim()) return null;
    const { data, error } = await supabase.from("recipes").insert({ name: name.trim(), owner_id: profileId }).select("id,name").single();
    if (error || !data) return null;
    setRecipes((rs) => [...rs, data as Recipe]);
    return (data as Recipe).id;
  };
  return { recipes, versions, setVersions, loaded, createRecipe, reload, signedIn: !!profileId };
}

