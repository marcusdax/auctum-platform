/** Credential ladder data access: my_ladder() for the signed-in user, profile_ladder() for a public profile page. */
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import type { MyLadder, ProfileLadder } from "@/lib/ladder";

export function useMyLadder() {
  const { user } = useAuth();
  const [ladder, setLadder] = useState<MyLadder | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    let alive = true;
    if (!user) return;
    void supabase.rpc("my_ladder").then(({ data, error }) => {
      if (alive && !error && data) setLadder(data as MyLadder);
    });
    return () => {
      alive = false;
    };
  }, [user, tick]);
  return { ladder, reload };
}

/** Public: a farmer's level and clean-lot count, or a roaster's Buyer Literate mark. Never an e-mail, a score or a lot. */
export function useProfileLadder(profileId: string | null | undefined) {
  const [loaded, setLoaded] = useState<{ id: string; ladder: ProfileLadder | null } | null>(null);
  useEffect(() => {
    let alive = true;
    if (!profileId) return;
    void supabase.rpc("profile_ladder", { p_profile: profileId }).then(({ data, error }) => {
      if (alive && !error) setLoaded({ id: profileId, ladder: (data as ProfileLadder | null) ?? null });
    });
    return () => {
      alive = false;
    };
  }, [profileId]);
  return loaded && loaded.id === profileId ? loaded.ladder : null;
}
