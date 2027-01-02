/**
 * The Copartner conversation engine — upgraded to AUCTUM's GCP /api/ai/chat Gemini SSE backend.
 * Uses gemini-4-carbon when Deep mode is enabled and gemini-4-hydrogen for fast everyday turns,
 * grounded in Nature.com, Hugging Face, K-Dense, GitHub OSS, and Google Search.
 */
import { deskFetch } from "@/lib/deskServer";
import { useCallback, useEffect, useRef, useState } from "react";
import type Anthropic from "@anthropic-ai/sdk";
import { supabase } from "@/lib/supabase";

type Msg = Anthropic.Beta.BetaMessageParam;
type Block = Anthropic.Beta.BetaContentBlock;

export type ToolState = { status: "pending" | "running" | "done" | "declined" | "error"; summary: string; result?: string };
export type Phase = "idle" | "thinking" | "writing" | "tool" | "searching" | "awaiting";

const STORE = (uid: string) => `auctum:copartner:${uid}`;

export interface PageContext { path: string; persona: string; tool?: string | null; tab?: string | null; title?: string }

function contextBlock(c: PageContext): Anthropic.Beta.BetaTextBlockParam {
  return {
    type: "text",
    text: `<auctum_context>\nPage: ${c.path}\nPersona view: ${c.persona}${c.tool ? `\nOpen tool: ${c.tool}${c.tab ? ` (tab ${c.tab})` : ""}` : ""}${c.title ? `\nPage title: ${c.title}` : ""}\nLocal time: ${new Date().toString()}\n</auctum_context>`,
  };
}

export function userText(m: Msg): string | null {
  if (m.role !== "user") return null;
  if (typeof m.content === "string") return m.content;
  const texts = m.content
    .filter((b) => b.type === "text" && !b.text.startsWith("<auctum_context>") && !b.text.startsWith("<knowledge"))
    .map((b) => (b as { text: string }).text);
  return texts.length ? texts.join("\n") : null;
}

function flattenMsgText(m: Msg): string {
  if (typeof m.content === "string") return m.content;
  return m.content
    .filter((b) => b.type === "text")
    .map((b) => (b as { text: string }).text)
    .join("\n");
}

function readSavedCopartner(userId: string | null): { history: Msg[]; tools: Record<string, ToolState> } {
  const key = userId || "guest";
  try {
    const raw = localStorage.getItem(STORE(key));
    const saved = raw ? (JSON.parse(raw) as { history: Msg[]; tools: Record<string, ToolState> }) : null;
    return { history: saved?.history ?? [], tools: saved?.tools ?? {} };
  } catch {
    return { history: [], tools: {} };
  }
}

export function useCopartner(userId: string | null, _navigate: (path: string) => void, opts: { persona: string; deep: boolean }) {
  const [history, setHistory] = useState<Msg[]>(() => readSavedCopartner(userId).history);
  const [draft, setDraft] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [tools, setTools] = useState<Record<string, ToolState>>(() => readSavedCopartner(userId).tools);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [remaining] = useState<number | null>(null);
  const [backup, setBackup] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const historyRef = useRef<Msg[]>(history);
  const optsRef = useRef(opts);

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    optsRef.current = opts;
  }, [opts]);

  useEffect(() => {
    if (phase !== "idle") return;
    const key = userId || "guest";
    try {
      localStorage.setItem(STORE(key), JSON.stringify({ history: history.slice(-60), tools }));
    } catch {
      /* ignore storage quota */
    }
  }, [history, tools, userId, phase]);

  const streamTurn = useCallback(async (messages: Msg[]): Promise<Block[] | null> => {
    abort.current = new AbortController();
    setDraft("");
    setPhase("thinking");

    const idToken = (await supabase.auth.getSession()).data.session?.access_token;
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (idToken) headers.Authorization = `Bearer ${idToken}`;

    const selectedModel = optsRef.current.deep ? "gemini-4-carbon" : "gemini-4-hydrogen";
    const apiMessages = messages.map((m) => ({
      role: m.role === "user" ? "user" : "assistant",
      content: flattenMsgText(m),
    }));

    const res = await deskFetch("/api/ai/chat", {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: selectedModel,
        thinkingLevel: optsRef.current.deep ? "HIGH" : "MEDIUM",
        useSearch: true,
        persona: optsRef.current.persona,
        messages: apiMessages,
      }),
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
    let citations: { title: string; uri: string }[] = [];

    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        const raw = line.slice(6).trim();
        if (!raw) continue;
        try {
          const ev = JSON.parse(raw) as {
            type: string;
            text?: string;
            model?: string;
            citations?: { title: string; uri: string }[];
            message?: string;
          };
          if (ev.type === "delta" && ev.text) {
            text += ev.text;
            setDraft(text);
            setPhase("writing");
          } else if (ev.type === "done") {
            if (Array.isArray(ev.citations)) citations = ev.citations;
            setBackup(null);
          } else if (ev.type === "error") {
            setError(ev.message ?? "The Copartner ran into a problem.");
          }
        } catch {
          /* skip malformed SSE chunk */
        }
      }
    }

    if (!text) {
      setError("The Copartner returned an empty response. Try again.");
      return null;
    }

    const finalText =
      citations.length > 0
        ? `${text}\n\n---\n**Sources:** ${citations.map((c) => `[${c.title}](${c.uri})`).join(" · ")}`
        : text;

    return [{ type: "text", text: finalText } as Block];
  }, []);

  const decide = useCallback((id: string, ok: boolean) => {
    void id;
    void ok;
  }, []);

  const send = useCallback(
    (text: string, ctx: PageContext) => {
      const t = text.trim();
      if (!t || phase !== "idle") return;
      setError(null);
      setNotice(null);
      const nextHistory: Msg[] = [
        ...historyRef.current,
        { role: "user", content: [contextBlock(ctx), { type: "text", text: t }] },
      ];
      setHistory(nextHistory);
      void (async () => {
        const blocks = await streamTurn(nextHistory);
        setDraft("");
        if (blocks) {
          setHistory((prev) => [...prev, { role: "assistant", content: blocks as Msg["content"] }]);
        }
        setPhase("idle");
      })();
    },
    [phase, streamTurn]
  );

  const stop = useCallback(() => {
    abort.current?.abort();
    setPhase("idle");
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
