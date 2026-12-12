import { useState } from "react";
import { SAMPLE_SETS, loadSample, removeSample, type SampleSet } from "@/lib/sampleData";

const btn = "border border-[var(--hairline)] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-slate hover:text-ink disabled:opacity-50";

/** "Load sample data" when the tool has no sample rows; "Remove sample data" (exact: only is_sample rows) when it does. */
export default function SampleData({ set, present, onChange }: { set: SampleSet; present: boolean; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: (s: SampleSet) => Promise<string | null>) => {
    setBusy(true);
    setErr(null);
    const e = await fn(set);
    setBusy(false);
    if (e) setErr(e);
    else onChange();
  };
  const info = SAMPLE_SETS[set];
  return (
    <div data-testid={`sample-${set}`} className="mt-3 flex flex-wrap items-center gap-2">
      {present ? (
        <>
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-oxblood">SAMPLE DATA SHOWN</span>
          <button type="button" disabled={busy} className={btn} onClick={() => void run(removeSample)}>Remove sample data</button>
        </>
      ) : (
        <>
          <button type="button" disabled={busy} className={btn} onClick={() => void run(loadSample)}>Load sample data</button>
          <span className="text-[12px] text-slate">Adds {info.rows}, marked SAMPLE. Remove them in one click; they never reach your public log or checklist.</span>
        </>
      )}
      {err && <span role="alert" className="text-[12px] text-oxblood">{err}</span>}
    </div>
  );
}
