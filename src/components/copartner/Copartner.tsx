/**
 * AUCTUM COPARTNER — the floating expert guide on every page.
 *
 * A coffee-industry expert (seed to cup, the origin and trade-hub knowledge bank) that also
 * knows every Auctum page and tool and can operate them for the member: it opens tools, reads
 * the member's own records and proposes changes as cards the member confirms.
 *
 * Long answers get room: the panel widens on its own once an answer runs long, every long answer
 * can open in a full-page reader (copy / download as Markdown), and the composer takes up to
 * 20,000 characters.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import type Anthropic from "@anthropic-ai/sdk";
import { useAuth } from "@/lib/auth";
import { TIER_COLOR } from "@/components/primitives/data";
import type { PersonaTier } from "@/lib/fallback-data";
import { CopartnerMarkdown } from "@/lib/copartner/markdown";
import { useCopartner, userText, type Phase, type ToolState } from "@/lib/copartner/useCopartner";

const LONG = 1400;
const OPEN_KEY = "auctum:copartner:open";

const STARTERS: Record<PersonaTier | "guest", string[]> = {
  farmer: [
    "Lô Robusta của tôi đang lên men 48 giờ — làm sao để đạt 84 điểm?",
    "What does the True Price Floor mean for my next sale?",
    "Walk me through EUDR geo-mapping for my plots",
    "Open my Harvest Log and explain the ODK form",
  ],
  roaster: [
    "Design a fermentation protocol for a lactic Gesha with white peach and jasmine",
    "Build a hedging plan for 20 t of Vietnamese Robusta for Q1",
    "Set up an order cycle for my group buy with a 5% coordinator fee",
    "Name and position a double-anaerobic natural as a signature lot",
  ],
  shop: [
    "Set up a win-back automation for regulars who lapse 30 days",
    "Re-price my menu using the margin matrix",
    "Draft a wholesale quote for a hotel ordering 20 kg a week",
    "Write a launch plan for a cold-brew RTD line",
  ],
  consumer: [
    "What do the five trust badges actually prove?",
    "How does a scan page show where my coffee came from?",
    "Explain natural vs washed vs honey in the cup",
    "How much of my bag's price reaches the farmer?",
  ],
  guest: [
    "What is Auctum and who is it for?",
    "How do Auctum's trust badges and transparency log work?",
    "What do roasters get on Roaster Pro?",
    "Explain Vietnam's Robusta market in 2026",
  ],
};

const PHASE_TEXT: Record<Phase, string> = {
  idle: "",
  thinking: "Working on it…",
  writing: "Writing…",
  tool: "Working in Auctum…",
  searching: "Checking current sources…",
  awaiting: "Waiting for your OK on the card above",
};

function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content.filter((b) => b?.type === "text").map((b) => b.text as string).join("");
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Seal({ size = 22, color }: { size?: number; color: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke={color} strokeWidth="1.6">
      <circle cx="12" cy="12" r="10" />
      <path d="M8.5 9.5c1.5-2.8 5.5-2.8 7 0M8.5 14.5c1.5 2.8 5.5 2.8 7 0" strokeLinecap="round" />
      <path d="M12 6.5v11" strokeLinecap="round" />
    </svg>
  );
}

function Reader({ text, onClose, accent }: { text: string; onClose: () => void; accent: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[90] flex bg-[rgb(23_35_29/0.45)] p-0 md:p-8" role="dialog" aria-modal="true" aria-label="Copartner answer, full view">
      <div className="mx-auto flex h-full w-full max-w-[920px] flex-col border border-[var(--hairline)] bg-[var(--parchment)]">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--hairline)] px-4 py-3">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em]" style={{ color: accent }}>COPARTNER — FULL ANSWER</p>
          <div className="flex gap-3 font-mono text-[10px] uppercase tracking-[0.12em]">
            <button type="button" className="underline" onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true)).catch(() => setCopied(false))}>{copied ? "COPIED" : "COPY"}</button>
            <button type="button" className="underline" onClick={() => download(`auctum-copartner-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.md`, text)}>DOWNLOAD .MD</button>
            <button type="button" className="underline" onClick={onClose} aria-label="Close full view">CLOSE ×</button>
          </div>
        </div>
        <div data-lenis-prevent className="flex-1 overflow-y-auto overscroll-contain px-5 py-6 md:px-12 md:py-10">
          <CopartnerMarkdown source={text} className="mx-auto max-w-[72ch] text-[16px] text-ink" />
        </div>
      </div>
    </div>
  );
}

function ToolCard({ id, state, accent, onDecide }: { id: string; state?: ToolState; accent: string; onDecide: (id: string, ok: boolean) => void }) {
  if (!state) return null;
  const color = state.status === "error" ? "var(--oxblood)" : state.status === "done" ? "var(--status-verified)" : state.status === "declined" ? "var(--slate)" : accent;
  const label = { pending: "NEEDS YOUR OK", running: "RUNNING", done: "DONE", declined: "SKIPPED", error: "DIDN'T WORK" }[state.status];
  return (
    <div className="my-2 border px-3 py-2" style={{ borderColor: color }}>
      <p className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em]" style={{ color }}>{label}</p>
      <p className="mt-0.5 text-[13px] text-ink">{state.summary}</p>
      {state.status === "error" && state.result && <p className="mt-1 font-mono text-[10px] text-oxblood">{state.result.slice(0, 300)}</p>}
      {state.status === "pending" && (
        <div className="mt-2 flex gap-2">
          <button type="button" onClick={() => onDecide(id, true)} className="border px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--parchment)]" style={{ background: accent, borderColor: accent }}>
            CONFIRM
          </button>
          <button type="button" onClick={() => onDecide(id, false)} className="border border-[var(--hairline)] px-3 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
            SKIP
          </button>
        </div>
      )}
    </div>
  );
}

export default function Copartner() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const params = new URLSearchParams(location.search);
  const tierParam = params.get("tier") as PersonaTier | null;
  const persona: PersonaTier | "guest" = user ? (tierParam ?? "roaster") : "guest";
  const accent = TIER_COLOR[(tierParam ?? "roaster") as PersonaTier] ?? "var(--ink)";
  const [open, setOpen] = useState(() => {
    try {
      return sessionStorage.getItem(OPEN_KEY) === "1";
    } catch {
      return false;
    }
  });
  const [wide, setWide] = useState(false);
  const [input, setInput] = useState("");
  const [reader, setReader] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const go = useCallback((path: string) => navigate(path), [navigate]);
  const cp = useCopartner(user?.id ?? null, go);

  useEffect(() => {
    try {
      sessionStorage.setItem(OPEN_KEY, open ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [open]);

  // long answers get a wider panel automatically
  useEffect(() => {
    if (cp.draft.length > LONG) setWide(true);
  }, [cp.draft.length]);
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [cp.history.length, cp.draft, cp.phase, open]);

  const ctx = useMemo(() => ({ path: location.pathname + location.search, persona: tierParam ?? "roaster", tool: params.get("tool"), tab: params.get("tab"), title: document.title }), [location.pathname, location.search]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = () => {
    if (!input.trim()) return;
    cp.send(input, ctx);
    setInput("");
  };
  const busy = cp.phase !== "idle";
  const onApp = location.pathname.startsWith("/app");

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`fixed right-4 z-[75] flex items-center gap-2 border bg-[var(--parchment)] px-3.5 py-2.5 shadow-[0_8px_30px_rgb(23_35_29/0.18)] transition-transform hover:-translate-y-0.5 md:bottom-6 md:right-6 ${onApp ? "bottom-[76px]" : "bottom-5"}`}
          style={{ borderColor: accent }}
          aria-label="Open the Auctum Copartner"
        >
          <Seal color={accent} />
          <span className="text-left">
            <span className="block font-mono text-[10px] font-semibold uppercase tracking-[0.16em]" style={{ color: accent }}>COPARTNER</span>
            <span className="hidden font-mono text-[9px] uppercase tracking-[0.12em] text-slate sm:block">EXPERT GUIDE · SEED TO CUP</span>
          </span>
        </button>
      )}

      {open && (
        <section
          aria-label="Auctum Copartner"
          className={`fixed z-[75] flex flex-col border border-[var(--hairline)] bg-[var(--parchment)] shadow-[0_18px_60px_rgb(23_35_29/0.25)] inset-0 md:inset-auto ${
            wide ? "md:bottom-6 md:right-6 md:h-[88vh] md:w-[min(1040px,calc(100vw-120px))]" : "md:bottom-6 md:right-6 md:h-[min(720px,82vh)] md:w-[440px]"
          }`}
        >
          <header className="flex items-start justify-between gap-2 border-b border-[var(--hairline)] px-4 py-3">
            <div className="flex items-center gap-2.5">
              <Seal color={accent} size={26} />
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em]" style={{ color: accent }}>AUCTUM COPARTNER</p>
                <p className="text-[13px] leading-tight text-slate">Your expert guide and working partner — seed to cup.</p>
              </div>
            </div>
            <div className="flex shrink-0 gap-3 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
              <button type="button" className="hidden underline md:inline" onClick={() => setWide((w) => !w)} aria-pressed={wide}>{wide ? "COMPACT" : "EXPAND"}</button>
              {cp.history.length > 0 && <button type="button" className="underline" onClick={cp.reset}>NEW</button>}
              <button type="button" className="underline" onClick={() => setOpen(false)} aria-label="Close the Copartner">CLOSE ×</button>
            </div>
          </header>

          <div ref={scroller} data-lenis-prevent className="flex-1 overflow-y-auto overscroll-contain px-4 py-4">
            {!user ? (
              <div className="space-y-3 text-[14px] text-ink">
                <p className="font-display text-xl">A coffee expert in every tool.</p>
                <p>Agronomy, fermentation and flavor design, green trading and hedging, EUDR and trade rules, roasting, sensory QA, café economics and brand — plus a guide to every Auctum page, who can set things up for you.</p>
                <p className="text-slate">Free with any Auctum account, including free farmer and consumer accounts.</p>
                <Link to={`/account?next=${encodeURIComponent(location.pathname + location.search)}`} className="inline-block border px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ borderColor: accent, color: accent }}>
                  SIGN IN TO START →
                </Link>
              </div>
            ) : cp.history.length === 0 ? (
              <div className="space-y-3">
                <p className="font-display text-xl text-ink">What are we working on?</p>
                <p className="text-[13px] text-slate">Ask anything from soil to shelf, or have me set something up in Auctum — I'll show each change for your OK first. I answer in your language.</p>
                <div className="grid gap-2">
                  {STARTERS[persona].map((s) => (
                    <button key={s} type="button" onClick={() => cp.send(s, ctx)} className="border border-[var(--hairline)] px-3 py-2 text-left text-[13px] text-ink hover:border-current" style={{ color: "var(--ink)" }}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {user && cp.history.map((m, mi) => {
              if (m.role === "user") {
                const t = userText(m);
                if (!t) return null;
                return (
                  <div key={mi} className="my-3 flex justify-end">
                    <p className="max-w-[85%] whitespace-pre-wrap border border-[var(--hairline)] bg-[var(--parchment-deep)] px-3 py-2 text-[14px] text-ink">{t}</p>
                  </div>
                );
              }
              const blocks = (Array.isArray(m.content) ? m.content : []) as Anthropic.Beta.BetaContentBlock[];
              const text = textOf(blocks);
              const long = text.length > LONG;
              return (
                <div key={mi} className="my-3">
                  {text && (
                    <div className="relative">
                      <div className={long && !wide ? "max-h-[340px] overflow-hidden" : ""}>
                        <CopartnerMarkdown source={text} className="text-[14px] text-ink" />
                      </div>
                      {long && !wide && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[var(--parchment)] to-transparent" />}
                    </div>
                  )}
                  {long && (
                    <button type="button" onClick={() => setReader(text)} className="mt-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] underline" style={{ color: accent }}>
                      READ IN FULL · {Math.ceil(text.split(/\s+/).length / 230)} MIN →
                    </button>
                  )}
                  {blocks.filter((b) => b.type === "tool_use").map((b) => (
                    <ToolCard key={(b as { id: string }).id} id={(b as { id: string }).id} state={cp.tools[(b as { id: string }).id]} accent={accent} onDecide={cp.decide} />
                  ))}
                </div>
              );
            })}

            {cp.draft && (
              <div className="my-3">
                <CopartnerMarkdown source={cp.draft} className="text-[14px] text-ink" />
              </div>
            )}
            {busy && cp.phase !== "writing" && (
              <p className="my-2 animate-pulse font-mono text-[10px] uppercase tracking-[0.14em] text-slate">{PHASE_TEXT[cp.phase]}</p>
            )}
            {cp.backup && !busy && (
              <p className="my-2 font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                ANSWERED BY THE BACKUP MODEL ({cp.backup.toUpperCase()}) — THE MAIN MODEL IS UNAVAILABLE RIGHT NOW · NO WEB SEARCH IN THIS MODE
              </p>
            )}
            {cp.notice && <p className="my-2 border-l-2 pl-2 text-[13px] text-slate" style={{ borderColor: accent }}>{cp.notice}</p>}
            {cp.error && <p className="my-2 border-l-2 border-[var(--oxblood)] pl-2 text-[13px] text-oxblood">{cp.error}</p>}
          </div>

          {user && (
            <form
              className="border-t border-[var(--hairline)] p-3"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    submit();
                  }
                }}
                rows={Math.min(8, Math.max(2, input.split("\n").length))}
                maxLength={20000}
                placeholder="Ask the Copartner, or tell it what to set up…"
                aria-label="Message the Copartner"
                className="w-full resize-none border border-[var(--hairline)] bg-transparent px-3 py-2 text-[14px] text-ink focus:outline-none"
              />
              <div className="mt-2 flex items-center justify-between gap-2">
                <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-slate">
                  ENTER TO SEND · SHIFT+ENTER NEW LINE{cp.remaining !== null ? ` · ${cp.remaining} LEFT TODAY` : ""}
                </p>
                {busy ? (
                  <button type="button" onClick={cp.stop} className="border border-[var(--hairline)] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">STOP</button>
                ) : (
                  <button type="submit" disabled={!input.trim()} className="border px-4 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--parchment)] disabled:opacity-40" style={{ background: accent, borderColor: accent }}>
                    SEND
                  </button>
                )}
              </div>
            </form>
          )}
        </section>
      )}
      {reader && <Reader text={reader} onClose={() => setReader(null)} accent={accent} />}
    </>
  );
}
