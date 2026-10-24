/** Shared recipe + recipe_versions loader for the recipe-versioning tabs (Artisan, Croaster, Diff, Flavor Foundry). */
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export interface Recipe {
  id: string;
  name: string;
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
  localOnly?: boolean;
}

const FALLBACK_RECIPES: Recipe[] = [{ id: "f9842538-bf69-4f96-92b2-e0f60c1b59ad", name: "R-23 Cold-Front Honey — Roast Profile" }];

export function useRecipeData() {
  const [recipes, setRecipes] = useState<Recipe[]>(FALLBACK_RECIPES);
  const [versions, setVersions] = useState<Version[]>([]);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [r, v] = await Promise.all([
          supabase.from("recipes").select("id,name"),
          supabase.from("recipe_versions").select("*").order("version", { ascending: true }),
        ]);
        if (cancelled) return;
        if (!r.error && r.data?.length) setRecipes(r.data as Recipe[]);
        if (!v.error && v.data) setVersions(v.data as Version[]);
      } catch {
        /* fallback recipe stands */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  return { recipes, versions, setVersions };
}

