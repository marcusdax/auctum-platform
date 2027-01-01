/**
 * AUCTUM COPARTNER — the floating expert guide on every page.
 *
 * A coffee-industry expert (seed to cup, the origin and trade-hub knowledge bank) that also
 * knows every AUCTUM page and tool and can operate them for the member: it opens tools, reads
 * the member's own records and proposes changes as cards the member confirms.
 *
 * Long answers get room: the panel widens on its own once an answer runs long, every long answer
 * can open in a full-page reader (copy / download as Markdown), and the composer takes up to
 * 20,000 characters.
 *
 * Two modes: SIMPLE ("Ask AUCTUM": free open-source models, voice first, no sign-in — the default
 * for farmers, consumers and visitors) and EXPERT (Claude, signed-in members; DEEP uses Opus for
 * long deliverables). The launcher can be dragged anywhere and snaps to the nearest side; on wide
 * screens the panel can be dragged by its header.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import type Anthropic from "@anthropic-ai/sdk";
import { useAuth } from "@/lib/auth";
import { TIER_COLOR } from "@/components/primitives/data";
import type { PersonaTier } from "@/lib/fallback-data";
import { CopartnerMarkdown } from "@/lib/copartner/markdown";
import { useCopartner, userText, type Phase, type ToolState } from "@/lib/copartner/useCopartner";
import SimpleAssistant from "@/components/copartner/SimpleAssistant";

const LONG = 1400;
const OPEN_KEY = "auctum:copartner:open";
const POS_KEY = "auctum:copartner:pos";
const MODE_KEY = "auctum:copartner:mode";

type Side = "left" | "right";
interface Pos { side: Side; bottom: number }

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeJSON(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* position is a convenience */
  }
}

/** A launcher you can drag anywhere; it snaps to the nearest side and remembers where it was left. */
function useDraggable(minBottom: number, onTap: () => void) {
  const [pos, setPos] = useState<Pos>(() => readJSON<Pos>(POS_KEY, { side: "right", bottom: minBottom }));
  const [live, setLive] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ x: number; y: number; ox: number; oy: number; moved: boolean } | null>(null);
  const clampBottom = useCallback((b: number) => Math.max(minBottom, Math.min(b, window.innerHeight - 72)), [minBottom]);
  useEffect(() => {
    const fit = () => setPos((p) => ({ ...p, bottom: clampBottom(p.bottom) }));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [clampBottom]);
  const handlers = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      const r = e.currentTarget.getBoundingClientRect();
      start.current = { x: e.clientX, y: e.clientY, ox: e.clientX - r.left, oy: e.clientY - r.top, moved: false };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const s0 = start.current;
      if (!s0) return;
      if (!s0.moved && Math.hypot(e.clientX - s0.x, e.clientY - s0.y) < 6) return;
      s0.moved = true;
      setLive({ x: e.clientX - s0.ox, y: e.clientY - s0.oy });
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const s0 = start.current;
      start.current = null;
      if (!s0) return;
      if (!s0.moved) return onTap();
      const r = e.currentTarget.getBoundingClientRect();
      const next: Pos = { side: e.clientX < window.innerWidth / 2 ? "left" : "right", bottom: clampBottom(window.innerHeight - r.bottom) };
      setPos(next);
      writeJSON(POS_KEY, next);
      setLive(null);
    },
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      // keyboard users can move it too: arrows change side and height
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") { const next = { ...pos, side: (e.key === "ArrowLeft" ? "left" : "right") as Side }; setPos(next); writeJSON(POS_KEY, next); e.preventDefault(); }
      if (e.key === "ArrowUp" || e.key === "ArrowDown") { const next = { ...pos, bottom: clampBottom(pos.bottom + (e.key === "ArrowUp" ? 48 : -48)) }; setPos(next); writeJSON(POS_KEY, next); e.preventDefault(); }
    },
  };
  const style: React.CSSProperties = live
    ? { left: live.x, top: live.y, transition: "none", touchAction: "none" }
    : { [pos.side]: 16, bottom: pos.bottom, touchAction: "none" };
  return { pos, style, handlers, dragging: !!live };
}

/** On wide screens the open panel can be dragged by its header. */
function usePanelDrag() {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ ox: number; oy: number } | null>(null);
  return {
    at,
    reset: () => setAt(null),
    handlers: {
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        if (window.innerWidth < 768 || (e.target as HTMLElement).closest("button,select,a,input,textarea")) return;
        const panel = (e.currentTarget.closest("section") as HTMLElement).getBoundingClientRect();
        start.current = { ox: e.clientX - panel.left, oy: e.clientY - panel.top };
        e.currentTarget.setPointerCapture(e.pointerId);
      },
      onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
        if (!start.current) return;
        setAt({ x: Math.max(8, Math.min(e.clientX - start.current.ox, window.innerWidth - 200)), y: Math.max(8, Math.min(e.clientY - start.current.oy, window.innerHeight - 120)) });
      },
      onPointerUp: () => { start.current = null; },
    },
  };
}

const STARTERS: Record<PersonaTier | "guest", string[]> = {
  farmer: [
    "Lô Robusta của tôi đang lên men 48 giờ — làm sao để đạt 84 điểm?",
    "What does the True Price Floor mean for my next sale?",
    "Generate an 80/20 collector pass-through receipt for my station lot",
    "Walk me through EUDR geo-mapping for my plots",
  ],
  roaster: [
    "Design a fermentation protocol for a lactic Gesha with white peach and jasmine",
    "Build a hedging plan for 20 t of Vietnamese Robusta for Q1",
    "Verify Door 06 Steward TRACES-NT DDS & Ring 2 signed Sealed Offer proofs",
    "Set up an order cycle for my group buy, split evenly across members",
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
  patron: [
    "Walk me through commissioning a De Novo lot, step by step",
    "What does a provenance dossier contain, and when does it fill in?",
    "How does AUCTUM keep the cupping independent of the farm and the roaster?",
    "Who pays for what when I commission a lot?",
  ],
  guest: [
    "What is AUCTUM and who is it for?",
    "How do Door 06 The Steward & Collector Desk work?",
    "What do roasters get on Roaster Pro?",
    "Explain Vietnam's Robusta market in 2026",
  ],
};

const PHASE_TEXT: Record<Phase, string> = {
  idle: "",
  thinking: "Working on it…",
  writing: "Writing…",
  tool: "Working in AUCTUM…",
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
    <div className="fixed inset-0 z-[90] flex p-0 md:p-8" role="dialog" aria-modal="true" aria-label="Copartner answer, full view" onClick={onClose}>
      <div className="bg-fabric-parchment fixed inset-0 opacity-85 backdrop-blur-[2px]" aria-hidden="true" />
      <div className="bg-fabric-parchment relative z-10 mx-auto flex h-full w-full max-w-[920px] flex-col border border-[var(--ink)]/25 shadow-[0_14px_40px_rgb(23_35_29/0.16)]" onClick={(e) => e.stopPropagation()}>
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
  const [deep, setDeep] = useState(false);
  const cp = useCopartner(user?.id ?? null, go, { persona: tierParam ?? "roaster", deep });
  // simple (free, voice) is the default for farmers, consumers and visitors; trade members get the expert
  const [modeOverride, setModeOverride] = useState<"simple" | "expert" | null>(() => readJSON<"simple" | "expert" | null>(MODE_KEY, null));
  const defaultMode: "simple" | "expert" = user && tierParam !== "farmer" && tierParam !== "consumer" ? "expert" : "simple";
  const mode = modeOverride ?? defaultMode;
  const chooseMode = (m: "simple" | "expert") => { setModeOverride(m); writeJSON(MODE_KEY, m); };
  const onAppPage = location.pathname.startsWith("/app");
  const isOperationalDesk = onAppPage || location.pathname.startsWith("/steward") || location.pathname.startsWith("/collector") || location.pathname.startsWith("/cloud");
  const drag = useDraggable(onAppPage && window.innerWidth < 768 ? 76 : 16, () => setOpen(true));
  const panel = usePanelDrag();

  useEffect(() => {
    try {
      sessionStorage.setItem(OPEN_KEY, open ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [open]);

  const effectiveWide = wide || cp.draft.length > LONG;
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
  const panelSide = drag.pos.side === "left" ? "md:left-6" : "md:right-6";

  return (
    <>
      {!open && (
        <button
          type="button"
          {...drag.handlers}
          className={`bg-burlap-card fixed z-[75] flex cursor-grab select-none items-center gap-2 border-2 px-2.5 py-1.5 shadow-[0_6px_22px_rgb(23_35_29/0.18)] active:cursor-grabbing ${drag.dragging ? "scale-105 shadow-[0_14px_40px_rgb(23_35_29/0.28)]" : "transition-all duration-200"}`}
          style={{ borderColor: accent, ...drag.style }}
          aria-label="Open the AUCTUM Copartner (drag to move; arrow keys move it too)"
        >
          <Seal color={accent} size={isOperationalDesk ? 22 : 26} />
          <span className={`text-left ${isOperationalDesk ? "sr-only" : location.pathname === "/" ? "sr-only md:not-sr-only" : ""}`}>
            <span className="block font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ color: accent }}>
              {mode === "simple" ? "ASK AUCTUM" : "COPARTNER"}
            </span>
            {!isOperationalDesk && (
              <span className="hidden font-mono text-[9px] uppercase tracking-[0.12em] text-slate sm:block">
                {mode === "simple" ? "FREE · TAP TO TALK" : "EXPERT GUIDE"}
              </span>
            )}
          </span>
        </button>
      )}

      {open && (
        <section
          aria-label="AUCTUM Copartner"
          className={`bg-fabric-parchment fixed z-[75] flex flex-col border border-[var(--ink)]/25 shadow-[0_18px_60px_rgb(23_35_29/0.25)] inset-0 md:inset-auto ${
            panel.at ? "" : `md:bottom-6 ${panelSide}`} ${effectiveWide && mode === "expert" ? "md:h-[88vh] md:w-[min(1040px,calc(100vw-120px))]" : "md:h-[min(720px,86vh)] md:w-[440px]"
          }`}
          style={panel.at ? { left: panel.at.x, top: panel.at.y } : undefined}
        >
          <div className="flex items-center gap-1 border-b border-[var(--hairline)] px-2 pt-2 md:cursor-move" role="tablist" aria-label="Assistant mode" {...panel.handlers}>
            {([["simple", "ASK · FREE"], ["expert", "EXPERT"]] as const).map(([m, label]) => (
              <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => chooseMode(m)}
                className="-mb-px border-b-2 px-3 py-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em]"
                style={mode === m ? { borderColor: accent, color: accent } : { borderColor: "transparent", color: "var(--slate)" }}>{label}</button>
            ))}
            <button type="button" className="ml-auto px-2 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-slate underline" onClick={() => { setOpen(false); panel.reset(); }} aria-label="Close">CLOSE ×</button>
          </div>
          {mode === "simple" ? (
            <div className="min-h-0 flex-1">
              <SimpleAssistant persona={tierParam ?? (user ? "roaster" : "farmer")} accent={accent} onOpen={(p) => { navigate(p); if (window.innerWidth < 768) setOpen(false); }} onExpert={() => chooseMode("expert")} />
            </div>
          ) : (<>
          <header className="flex cursor-default items-start justify-between gap-2 border-b border-[var(--hairline)] px-4 py-3 md:cursor-move" {...panel.handlers}>
            <div className="flex items-center gap-2.5">
              <Seal color={accent} size={26} />
              <div>
                <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em]" style={{ color: accent }}>AUCTUM COPARTNER</p>
                <p className="text-[13px] leading-tight text-slate">Your expert guide and working partner — seed to cup.</p>
              </div>
            </div>
            <div className="flex shrink-0 gap-3 font-mono text-[10px] uppercase tracking-[0.12em] text-slate">
              <button type="button" className="underline" onClick={() => setDeep((d) => !d)} aria-pressed={deep} title="Deep: the most capable model, for long plans and documents (slower)" style={deep ? { color: accent } : undefined}>{deep ? "DEEP ✓" : "DEEP"}</button>
              <button type="button" className="hidden underline md:inline" onClick={() => setWide((w) => !w)} aria-pressed={wide}>{wide ? "COMPACT" : "EXPAND"}</button>
              {cp.history.length > 0 && <button type="button" className="underline" onClick={cp.reset}>NEW</button>}
            </div>
          </header>

          <div ref={scroller} data-lenis-prevent className="flex-1 overflow-y-auto overscroll-contain px-4 py-4">
            {!user ? (
              <div className="space-y-3 text-[14px] text-ink">
                <p className="font-display text-xl">A coffee expert in every tool.</p>
                <p>Agronomy, fermentation and flavor design, green trading and hedging, EUDR and trade rules, roasting, sensory QA, café economics and brand — plus a guide to every AUCTUM page, who can set things up for you.</p>
                <p className="text-slate">Free with any AUCTUM account, including free farmer and consumer accounts.</p>
                <Link to={`/account?next=${encodeURIComponent(location.pathname + location.search)}`} className="inline-block border px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em]" style={{ borderColor: accent, color: accent }}>
                  SIGN IN TO START →
                </Link>
              </div>
            ) : cp.history.length === 0 ? (
              <div className="space-y-3">
                <p className="font-display text-xl text-ink">What are we working on?</p>
                <p className="text-[13px] text-slate">Ask anything from soil to shelf, or have me set something up in AUCTUM — I'll show each change for your OK first. I answer in your language.</p>
                <div className="grid gap-2">
                  {STARTERS[persona].map((s) => (
                    <button key={s} type="button" onClick={() => cp.send(s, ctx)} className="bg-burlap-card border border-[var(--hairline)] px-3 py-2 text-left text-[13px] text-ink hover:border-current" style={{ color: "var(--ink)" }}>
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
                    <p className="bg-fabric-deep max-w-[85%] whitespace-pre-wrap border border-[var(--hairline)] px-3 py-2 text-[14px] text-ink">{t}</p>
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
                className="bg-burlap-input w-full resize-none border border-[var(--hairline)] px-3 py-2 text-[14px] text-ink focus:outline-none"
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
          </>)}
        </section>
      )}
      {reader && <Reader text={reader} onClose={() => setReader(null)} accent={accent} />}
    </>
  );
}
