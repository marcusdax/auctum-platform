import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { loadPipeline, type PipelineData } from "@/lib/fermentLab";

/** Live custom-lot pipeline rows for the signed-in party; `reload` re-reads after a write. */
export function usePipeline() {
  const { user } = useAuth();
  const [data, setData] = useState<PipelineData | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    void loadPipeline(user?.id ?? null).then((d) => alive && setData(d)).catch(() => alive && setData(null));
    return () => {
      alive = false;
    };
  }, [user?.id, tick]);
  return { data, reload: () => setTick((t) => t + 1), userId: user?.id ?? null };
}

