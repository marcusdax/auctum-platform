import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import type { OnboardingState } from "@/lib/onboarding";

/** Record a manual checklist step (no data source). Silent no-op when signed out or offline. */
export async function markStep(step: string): Promise<void> {
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    await supabase.from("onboarding_steps").upsert({ user_id: data.session.user.id, step }, { onConflict: "user_id,step", ignoreDuplicates: true });
  } catch {
    /* best effort */
  }
}

export function useOnboarding(): { state: OnboardingState | null; loading: boolean; refresh: () => void } {
  const { user } = useAuth();
  const [state, setState] = useState<OnboardingState | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    if (!user) return;
    void (async () => {
      const { data, error } = await supabase.rpc("my_onboarding");
      if (!live) return;
      setState(error || !data ? null : (data as OnboardingState));
      setLoading(false);
    })();
    return () => { live = false; };
  }, [user, tick]);
  return { state: user ? state : null, loading: user ? loading : false, refresh: useCallback(() => setTick((t) => t + 1), []) };
}
