/**
 * The physical SCA cupping scorecard — the editable form: all ten grading variables (fragrance/aroma,
 * flavor, aftertaste, acidity, body, balance, overall; uniformity, clean cup, sweetness) plus defects,
 * descriptors and notes, styled like a printed card carrying the Auctum seal. Purely controlled and
 * presentational — the caller owns the score state and decides what to do with it on submit.
 *
 * Shared by the real scoring form on a public cupping table (CuppingGroups.tsx ScoreForm) and a certified
 * cupper's quick solo score from the ledger composer (Feed.tsx) — "the same card, wherever cupping happens."
 */
import WaxSeal from "@/components/WaxSeal";
import { ATTR_LABEL, CUPS, QUALITY, totalOf, type ScoreState } from "@/lib/social/scorecard";

export default function CuppingScorecardForm({
  scores, onChange, descriptors, onDescriptors, notes, onNotes, accent, lotName, cupper, readOnly = false,
}: {
  scores: ScoreState;
  onChange: (s: ScoreState) => void;
  descriptors: string;
  onDescriptors: (v: string) => void;
  notes: string;
  onNotes: (v: string) => void;
  accent: string;
  /** printed in the letterhead, if known */
  lotName?: string;
  cupper?: string;
  readOnly?: boolean;
}) {
  const total = totalOf(scores);
  const set = (k: string, v: number) => !readOnly && onChange({ ...scores, [k]: v });
  return (
    <div className="relative overflow-hidden border border-[var(--hairline)] bg-[var(--parchment)] p-4 md:p-6">
      {/* the seal, printed faint across the card like a watermark on paper stock */}
      <WaxSeal variant="light" size={300} spinning={false} className="pointer-events-none absolute -right-20 -top-20 opacity-[0.05]" />
      <div className="relative">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hairline)] pb-3">
          <div className="flex items-center gap-2.5">
            <WaxSeal variant="light" size={30} spinning={false} />
            <div>
              <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.16em]" style={{ color: accent }}>AUCTUM · SCA CUPPING FORM</p>
              {lotName && <p className="font-display text-base leading-snug text-ink">{lotName}</p>}
            </div>
          </div>
          <div className="text-right">
            <p className="font-serif text-4xl leading-none text-ink">{total.toFixed(2)}</p>
            {cupper && <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.1em] text-slate">{cupper}</p>}
          </div>
        </div>

        <div className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {QUALITY.map((k) => (
            <label key={k} className="block">
              <span className="flex justify-between font-mono text-[10px] uppercase tracking-[0.1em] text-slate">
                <span>{ATTR_LABEL[k]}</span>
                <span className="text-ink">{(scores[k] ?? 0).toFixed(2)}</span>
              </span>
              <input type="range" min={6} max={10} step={0.25} value={scores[k] ?? 6} disabled={readOnly}
                onChange={(e) => set(k, Number(e.target.value))} className="w-full disabled:opacity-60" style={{ accentColor: accent }} aria-label={ATTR_LABEL[k]} />
            </label>
          ))}
          {CUPS.map((k) => (
            <label key={k} className="block">
              <span className="flex justify-between font-mono text-[10px] uppercase tracking-[0.1em] text-slate">
                <span>{ATTR_LABEL[k]} (5 CUPS)</span>
                <span className="text-ink">{scores[k] ?? 0}</span>
              </span>
              <div className="mt-1 flex gap-1">
                {[0, 2, 4, 6, 8, 10].map((v) => (
                  <button key={v} type="button" disabled={readOnly} onClick={() => set(k, v)}
                    className="flex-1 border py-1 font-mono text-[10px] disabled:cursor-default"
                    style={scores[k] === v ? { borderColor: accent, background: accent, color: "var(--parchment)" } : { borderColor: "var(--hairline)", color: "var(--ink)" }}>
                    {v}
                  </button>
                ))}
              </div>
            </label>
          ))}
          <label className="block">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-slate">DEFECTS (TAINT ×2, FAULT ×4)</span>
            <input type="number" min={0} max={40} step={2} value={scores.defects ?? 0} readOnly={readOnly}
              onChange={(e) => set("defects", Math.max(0, Number(e.target.value) || 0))}
              className="mt-1 w-full border border-[var(--hairline)] bg-transparent px-2 py-1 text-ink" aria-label="Defects" />
          </label>
        </div>

        <input value={descriptors} onChange={(e) => !readOnly && onDescriptors(e.target.value)} readOnly={readOnly}
          placeholder="Descriptors, comma separated (jasmine, stone fruit…)"
          className="mt-4 w-full border-b border-[var(--hairline)] bg-transparent py-1 text-[15px] text-ink outline-none" />
        <textarea value={notes} onChange={(e) => !readOnly && onNotes(e.target.value)} readOnly={readOnly} rows={2} maxLength={1000}
          placeholder="Notes (private until the table closes)"
          className="mt-2 w-full border border-[var(--hairline)] bg-transparent p-2 text-[14px] text-ink" />
      </div>
    </div>
  );
}
