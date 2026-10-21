/**
 * Page-local data hooks — thin React wrappers around the guarded fetchers in
 * `@/lib/supabase.ts`. State seeds from the bundled fallback constants so the
 * first paint is never empty; live Supabase rows replace them when they land.
 */
import { useEffect, useState } from "react";
import {
  fetchFeedPosts,
  fetchLots,
  fetchProfiles,
  fetchTools,
  fetchTrustBadges,
} from "@/lib/supabase";
import {
  FALLBACK_FEED_POSTS,
  FALLBACK_LOTS,
  FALLBACK_PROFILES,
  FALLBACK_TOOLS,
  FALLBACK_TRUST_BADGES,
} from "@/lib/fallback-data";
import type { FeedPost, Lot, Profile, Tool, TrustBadge } from "@/lib/fallback-data";

function useGuarded<T>(fetcher: () => Promise<T[]>, fallback: T[]): T[] {
  const [data, setData] = useState<T[]>(fallback);
  useEffect(() => {
    let on = true;
    fetcher()
      .then((rows) => {
        if (on && rows.length > 0) setData(rows);
      })
      .catch(() => {
        /* fallback already in place */
      });
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return data;
}

export function useLots(): Lot[] {
  return useGuarded<Lot>(fetchLots, FALLBACK_LOTS);
}

export function useTrustBadges(): TrustBadge[] {
  return useGuarded<TrustBadge>(fetchTrustBadges, FALLBACK_TRUST_BADGES);
}

export function useTools(): Tool[] {
  return useGuarded<Tool>(fetchTools, FALLBACK_TOOLS);
}

export function useProfiles(): Profile[] {
  return useGuarded<Profile>(fetchProfiles, FALLBACK_PROFILES);
}

export function useFeedPosts(): FeedPost[] {
  return useGuarded<FeedPost>(fetchFeedPosts, FALLBACK_FEED_POSTS);
}

/** Lot + its badges, for TrustStrip-law cards. */
export function useLotWithBadges(lotCode: string): { lot: Lot | null; badges: TrustBadge[] } {
  const lots = useLots();
  const badges = useTrustBadges();
  const lot = lots.find((l) => l.lot_code === lotCode) ?? null;
  return { lot, badges: lot ? badges.filter((b) => b.lot_id === lot.id) : [] };
}
