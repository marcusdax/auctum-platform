import { useState } from "react";
import { Link } from "react-router-dom";
import { CHECKLISTS, showPartnerList, statusFor, type Checklist } from "@/lib/onboarding";
import { useOnboarding } from "@/lib/onboardingClient";

const KEY = (list: Checklist) => `auctum:onboarding:${list}`;
type View = "open" | "collapsed" | "dismissed";
const read = (list: Checklist): View => {
  try { return (localStorage.getItem(KEY(list)) as View) || "open"; } catch { return "open"; }
};

function Card({ list, title, state }: { list: Checklist; title: string; state: Parameters<typeof statusFor>[1] }) {
  const [view, setView] = useState<View>(() => read(list));
  const set = (v: View) => { setView(v); try { localStorage.setItem(KEY(list), v); } catch { /* private mode */ } };
  const s = statusFor(list, state);
  if (s.complete || view === "dismissed") return null;
  return (
    <section data-testid={`getting-started-${list}`} aria-label={title} className="mb-10 border border-[var(--hairline)] bg-[var(--parchment)] p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">
          {title} — {s.done} OF {s.total}
        </p>
        <span className="flex gap-4 font-mono text-[10px] uppercase tracking-[0.14em] text-slate">
          <button type="button" onClick={() => set(view === "open" ? "collapsed" : "open")} aria-expanded={view === "open"} className="underline">
            {view === "open" ? "COLLAPSE" : "SHOW STEPS"}
          </button>
          <button type="button" onClick={() => set("dismissed")} className="underline">DISMISS</button>
        </span>
      </div>
      <div className="mt-3 h-1 w-full bg-[var(--hairline)]" aria-hidden>
        <div className="h-1 bg-[var(--oxblood)]" style={{ width: `${(s.done / s.total) * 100}%` }} />
      </div>
      {view === "open" && (
        <ol className="mt-4 grid gap-2 md:grid-cols-2">
          {s.steps.map((st) => (
            <li key={st.key} className="flex items-start gap-2 text-sm">
              <span aria-hidden className="mt-0.5 font-mono" style={{ color: st.done ? "var(--status-verified)" : "var(--slate)" }}>{st.done ? "✓" : "○"}</span>
              {st.done ? (
                <span className="text-slate line-through">{st.label}</span>
              ) : (
                <Link to={st.to} className="text-ink underline decoration-[var(--hairline)] underline-offset-2 hover:text-oxblood">{st.label} →</Link>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** Getting-started checklist(s) for the persona home. Ticks come from real activity (see src/lib/onboarding.ts). */
export default function GettingStarted({ persona }: { persona: keyof typeof CHECKLISTS }) {
  const { state, loading } = useOnboarding();
  if (loading || !state) return null;
  return (
    <>
      <Card list={persona as Checklist} title="GETTING STARTED" state={state} />
      {showPartnerList(state) && <Card list="partner" title="PARTNER — GETTING STARTED" state={state} />}
    </>
  );
}
