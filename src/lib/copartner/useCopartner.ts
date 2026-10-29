/**
 * The Copartner conversation engine.
 *
 * History is kept in Messages API shape and only ever appended to (assistant turns are stored
 * exactly as returned, thinking blocks included). Each send streams one model turn from the
 * copartner Edge Function; tool calls in that turn run here — read-only ones at once, changes
 * after the member confirms — and all results go back together in a single user message.
 *
 * The server retrieves knowledge for each new question and sends it back first; it is stored in
 * the same spot (just before the member's text) so every later request starts with exactly the
 * same bytes and the conversation stays cached.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type Anthropic from "@anthropic-ai/sdk";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, supabase } from "@/lib/supabase";
import { TOOLS, runTool, type ToolInput } from "@/lib/copartner/tools";

type Msg = Anthropic.Beta.BetaMessageParam;
type Block = Anthropic.Beta.BetaContentBlock;
type ToolUse = Extract<Block, { type: "tool_use" }>;

export type ToolState = { status: "pending" | "running" | "done" | "declined" | "error"; summary: string; result?: string };
export type Phase = "idle" | "thinking" | "writing" | "tool" | "searching" | "awaiting";

const MAX_AUTO_TURNS = 16;
const STORE = (uid: string) => `auctum:copartner:${uid}`;

export interface PageContext { path: string; persona: string; tool?: string | null; tab?: string | null; title?: string }

function contextBlock(c: PageContext): Anthropic.Beta.BetaTextBlockParam {
  return {
    type: "text",
    text: `<auctum_context>\nPage: ${c.path}\nPersona view: ${c.persona}${c.tool ? `\nOpen tool: ${c.tool}${c.tab ? ` (tab ${c.tab})` : ""}` : ""}${c.title ? `\nPage title: ${c.title}` : ""}\nLocal time: ${new Date().toString()}\n</auctum_context>`,
  };
}

/** The member's own words in a user message (context and tool results are not shown). */
export function userText(m: Msg): string | null {
  if (m.role !== "user") return null;
  if (typeof m.content === "string") return m.content;
  const texts = m.content.filter((b) => b.type === "text" && !b.text.startsWith("<auctum_context>") && !b.text.startsWith("<knowledge")).map((b) => (b as { text: string }).text);
  return texts.length ? texts.join("\n") : null;
}

/** Put retrieved knowledge just before the member's text in the newest user turn (mirrors the server). */
function attachKnowledge(messages: Msg[], text: string): Msg[] {
  const last = messages[messages.length - 1];
  if (!last || last.role !== "user") return messages;
  const content = typeof last.content === "string" ? [{ type: "text" as const, text: last.content }] : [...last.content];
  let at = content.length - 1;
  while (at > 0 && content[at].type !== "text") at--;
  content.splice(at, 0, { type: "text", text });
  return [...messages.slice(0, -1), { role: "user", content }];
}

export function useCopartner(userId: string | null, navigate: (path: string) => void, opts: { persona: string; deep: boolean }) {
  const [history, setHistory] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [tools, setTools] = useState<Record<string, ToolState>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  /** label of the backup model when the last turn was answered by it, else null */
  const [backup, setBackup] = useState<string | null>(null);
  const decisions = useRef<Record<string, (ok: boolean) => void>>({});
  const abort = useRef<AbortController | null>(null);
  const historyRef = useRef<Msg[]>([]);
  historyRef.current = history;

  // per-member convenience persistence (never relied upon)
  useEffect(() => {
    if (!userId) return setHistory([]);
    try {
      const raw = localStorage.getItem(STORE(userId));
      const saved = raw ? (JSON.parse(raw) as { history: Msg[]; tools: Record<string, ToolState> }) : null;
      setHistory(saved?.history ?? []);
      setTools(saved?.tools ?? {});
    } catch {
      setHistory([]);
    }
  }, [userId]);
  useEffect(() => {
    if (!userId || phase !== "idle") return;
    try {
      localStorage.setItem(STORE(userId), JSON.stringify({ history: history.slice(-80), tools }));
    } catch {
      /* storage full or blocked — the conversation still works in memory */
    }
  }, [history, tools, userId, phase]);

  const optsRef = useRef(opts);
  optsRef.current = opts;

  const streamTurn = useCallback(async (messages: Msg[]): Promise<{ content: Block[]; stop_reason: string | null; knowledge: string | null } | null> => {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) {
      setError("Sign in to work with the Copartner.");
      return null;
    }
    abort.current = new AbortController();
    setDraft("");
    setPhase("thinking");
    const res = await fetch(`${SUPABASE_URL}/functions/v1/copartner`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}` },
      body: JSON.stringify({ messages, persona: optsRef.current.persona, deep: optsRef.current.deep }),
      signal: abort.current.signal,
    }).catch((e: Error) => (e.name === "AbortError" ? null : Promise.reject(e)));
    if (!res) return null;
    if (!res.ok || !res.body) {
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      setError(j.error ?? `The Copartner is unavailable (${res.status}).`);
      return null;
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    let text = "";
    let final: { content: Block[]; stop_reason: string | null; knowledge: string | null } | null = null;
    let knowledge: string | null = null;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        const ev = JSON.parse(line) as { type: string; text?: string; name?: string; content?: Block[]; stop_reason?: string; remaining?: number; error?: string; provider?: string; model?: string };
        if (ev.type === "knowledge") knowledge = ev.text ?? null;
        else if (ev.type === "reset") {
          text = "";
          setDraft("");
        } else if (ev.type === "text") {
          text += ev.text ?? "";
          setDraft(text);
          setPhase("writing");
        } else if (ev.type === "tool") setPhase("tool");
        else if (ev.type === "search") setPhase("searching");
        else if (ev.type === "done") {
          final = { content: ev.content ?? [], stop_reason: ev.stop_reason ?? null, knowledge };
          if (typeof ev.remaining === "number") setRemaining(ev.remaining);
          setBackup(ev.provider === "backup" ? (ev.model ?? "backup model") : null);
        } else if (ev.type === "error") setError(ev.error ?? "The Copartner ran into a problem.");
      }
    }
    // the connection closed before a final answer arrived — the server was killed mid-turn
    // (a timeout on a long Deep/Opus generation is the usual cause) rather than finishing cleanly
    if (!final) setError(text ? "The reply was cut off before it finished — try again, or turn Deep off for a quicker answer." : "The Copartner didn't answer — try again, or turn Deep off for a quicker answer.");
    return final;
  }, []);

  const decide = useCallback((id: string, ok: boolean) => decisions.current[id]?.(ok), []);

  const run = useCallback(async (start: Msg[]) => {
    let messages = start;
    setHistory(messages);
    for (let turn = 0; turn < MAX_AUTO_TURNS; turn++) {
      const out = await streamTurn(messages);
      setDraft("");
      if (!out) break;
      if (out.knowledge) messages = attachKnowledge(messages, out.knowledge);
      const assistant: Msg = { role: "assistant", content: out.content as Msg["content"] };
      messages = [...messages, assistant];
      setHistory(messages);

      if (out.stop_reason === "refusal") {
        setNotice("The Copartner declined that request. Rephrase it, or ask about a different part of the problem.");
        break;
      }
      if (out.stop_reason === "pause_turn") continue; // a long web search: resume the same turn
      const calls = out.content.filter((b): b is ToolUse => b.type === "tool_use");
      if (out.stop_reason === "max_tokens") {
        if (calls.length) setNotice("The answer hit its length limit mid-action, so nothing was run. Ask the Copartner to continue.");
        break;
      }
      if (out.stop_reason !== "tool_use" || !calls.length) break;

      // run every call of this turn; changes wait for the member
      const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
      for (const call of calls) {
        const spec = TOOLS[call.name];
        const input = (call.input ?? {}) as ToolInput;
        const summary = spec ? spec.summary(input) : call.name;
        let ok = true;
        if (spec?.confirm) {
          setTools((t) => ({ ...t, [call.id]: { status: "pending", summary } }));
          setPhase("awaiting");
          ok = await new Promise<boolean>((resolve) => (decisions.current[call.id] = resolve));
          delete decisions.current[call.id];
        }
        if (!ok) {
          setTools((t) => ({ ...t, [call.id]: { status: "declined", summary } }));
          results.push({ type: "tool_result", tool_use_id: call.id, content: "The member declined this action. Do not retry it unless they ask.", is_error: true });
          continue;
        }
        setTools((t) => ({ ...t, [call.id]: { status: "running", summary } }));
        setPhase("tool");
        const r = await runTool(call.name, input, { navigate });
        setTools((t) => ({ ...t, [call.id]: { status: r.is_error ? "error" : "done", summary, result: r.content } }));
        results.push({ type: "tool_result", tool_use_id: call.id, content: r.content, is_error: r.is_error });
      }
      messages = [...messages, { role: "user", content: results }];
      setHistory(messages);
      if (turn === MAX_AUTO_TURNS - 1) setNotice("Paused after many steps in a row — say “continue” to keep going.");
    }
    setPhase("idle");
  }, [streamTurn, navigate]);

  const send = useCallback((text: string, ctx: PageContext) => {
    const t = text.trim();
    if (!t || phase !== "idle") return;
    setError(null);
    setNotice(null);
    // a stopped turn can leave tool calls without results; answer them first (the API requires it)
    const h = historyRef.current;
    const last = h[h.length - 1];
    const open = last?.role === "assistant" && Array.isArray(last.content)
      ? last.content.filter((b) => b.type === "tool_use").map((b) => ({ type: "tool_result" as const, tool_use_id: (b as { id: string }).id, content: "Stopped by the member before this ran.", is_error: true }))
      : [];
    void run([...h, { role: "user", content: [...open, contextBlock(ctx), { type: "text", text: t }] }]);
  }, [phase, run]);

  const stop = useCallback(() => {
    abort.current?.abort();
    for (const resolve of Object.values(decisions.current)) resolve(false);
  }, []);

  const reset = useCallback(() => {
    stop();
    setHistory([]);
    setTools({});
    setDraft("");
    setError(null);
    setNotice(null);
    setBackup(null);
    setPhase("idle");
  }, [stop]);

  return { history, draft, phase, tools, error, notice, remaining, backup, send, decide, stop, reset };
}
