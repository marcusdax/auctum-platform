/**
 * Cupping Log — SCA-style scoring for cuppers (free) and Cupper Pro sessions.
 * Pattern reimplementation of Cafedential / SCA form. Offline-friendly local notes.
 * Scores can be shared to the feed and attached to lots.
 */
import { useMemo, useState } from "react";
import { Cap, Btn, In, Lbl, Sel } from "@/components/oss/kit";

const ATTRS = [
  { id: "fragrance", label: "Fragrance / Aroma" },
  { id: "flavor", label: "Flavor" },
  { id: "aftertaste", label: "Aftertaste" },
  { id: "acidity", label: "Acidity" },
  { id: "body", label: "Body" },
  { id: "balance", label: "Balance" },
  { id: "uniformity", label: "Uniformity (0–10)" },
  { id: "clean", label: "Clean Cup (0–10)" },
  { id: "sweetness", label: "Sweetness (0–10)" },
  { id: "overall", label: "Overall" },
];

const STEPS = [6, 6.25, 6.5, 6.75, 7, 7.25, 7.5, 7.75, 8, 8.25, 8.5, 8.75, 9, 9.25, 9.5, 9.75, 10];

export function CuppingLog() {
  const [sample, setSample] = useState("");
  const [scores, setScores] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState("");
  const [session, setSession] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const total = useMemo(() => {
    const base = ATTRS.reduce((a, attr) => a + (scores[attr.id] ?? 0), 0);
    return Math.round(base * 100) / 100;
  }, [scores]);

  const save = () => {
    const entry = { sample, scores, notes, session, total, at: new Date().toISOString() };
    const key = "cupping-log";
    const prev = JSON.parse(localStorage.getItem(key) || "[]");
    localStorage.setItem(key, JSON.stringify([entry, ...prev].slice(0, 50)));
    setMsg(`Saved · ${sample || "Untitled"} · ${total.toFixed(2)}`);
    setSample("");
    setScores({});
    setNotes("");
  };

  return (
    <div>
      <Cap>CUPPING LOG — SCA STYLE</Cap>
      <p className="mt-1 text-sm text-slate">
        Score a sample using the classic SCA attributes. Free for all cuppers. Cupper Pro can run shared sessions and export.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Lbl label="SAMPLE / LOT">
          <In value={sample} onChange={(e) => setSample(e.target.value)} placeholder="Origin or lot code" />
        </Lbl>
        <Lbl label="SESSION (OPTIONAL)">
          <In value={session} onChange={(e) => setSession(e.target.value)} placeholder="Table or event name" />
        </Lbl>
      </div>

      <div className="mt-4 space-y-3">
        {ATTRS.map((a) => (
          <div key={a.id} className="flex items-center gap-3">
            <span className="w-40 font-mono text-[11px]">{a.label}</span>
            <Sel
              value={scores[a.id] ?? ""}
              onChange={(e) => setScores({ ...scores, [a.id]: Number(e.target.value) })}
              className="w-28"
            >
              <option value="">—</option>
              {STEPS.map((s) => (
                <option key={s} value={s}>{s.toFixed(2)}</option>
              ))}
            </Sel>
          </div>
        ))}
      </div>

      <div className="mt-4">
        <Lbl label="NOTES">
          <In value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Flavor descriptors, defects, context" />
        </Lbl>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <span className="font-mono text-sm font-semibold">TOTAL {total.toFixed(2)}</span>
        <Btn accent="var(--c-shop)" onClick={save} disabled={!sample.trim()}>SAVE CUPPING</Btn>
        {msg && <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate">{msg}</span>}
      </div>

      <p className="mt-4 font-mono text-[9px] uppercase tracking-[0.14em] text-slate">
        SCA-STYLE CUPPING · LOCAL STORAGE · SHARE TO FEED · CUPPER PRO SESSIONS COMING
      </p>
    </div>
  );
}
