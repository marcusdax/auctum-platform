// Backup model for the Copartner, used when Claude is unavailable (no key, credit exhausted,
// rate-limited, overloaded or down). Any OpenAI-compatible chat-completions endpoint works;
// presets cover the free tiers that can carry the Copartner:
//
//   FALLBACK_AI_PROVIDER = gemini (default) | groq | openrouter | custom
//   FALLBACK_AI_API_KEY  = the provider's key (required — without it there is no fallback)
//   FALLBACK_AI_MODEL    = optional override of the preset model
//   FALLBACK_AI_BASE_URL = required for custom; optional override otherwise
//
// The conversation stays in Messages API shape: this module converts history and tools to the
// chat-completions format, streams the answer, and returns an assistant turn shaped like
// Claude's (text + tool_use blocks), so the browser and later Claude turns need no changes.
// Claude-only blocks (thinking, web search results, fallback markers) are left out of the
// converted request; the stored history keeps them for Claude.
import { setting } from "./settings.ts";

type Block = Record<string, unknown> & { type: string };
type Msg = { role: "user" | "assistant"; content: string | Block[] };
type Tool = { name: string; description: string; input_schema: Record<string, unknown> };

const PRESETS: Record<string, { baseUrl: string; model: string; label: string; fullKnowledge: boolean }> = {
  // 1M-token context and a generous free quota: carries the full expert knowledge bank
  gemini: { baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-2.5-flash", label: "Gemini Flash", fullKnowledge: true },
  // small free daily token budget: platform guide only
  groq: { baseUrl: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-120b", label: "Groq", fullKnowledge: false },
  openrouter: { baseUrl: "https://openrouter.ai/api/v1", model: "openai/gpt-oss-120b:free", label: "OpenRouter", fullKnowledge: false },
};

export function fallbackConfig() {
  const geminiKey = setting("GEMINI_API_KEY");
  const fallbackKey = setting("FALLBACK_AI_API_KEY");
  if (!geminiKey && !fallbackKey) return null;

  // Dedicated GEMINI_API_KEY powers the chatbot directly unless an explicit backup key overrides it
  if (geminiKey && !fallbackKey) {
    const preset = PRESETS.gemini;
    return {
      key: geminiKey,
      baseUrl: preset.baseUrl,
      provider: "gemini",
      model: setting("GEMINI_MODEL") ?? preset.model,
      label: preset.label,
      fullKnowledge: (Deno.env.get("FALLBACK_AI_FULL_KNOWLEDGE") ?? "true") !== "false",
      maxTokens: Number(Deno.env.get("FALLBACK_AI_MAX_TOKENS") ?? 16000),
    };
  }

  const key = fallbackKey!;
  const provider = (setting("FALLBACK_AI_PROVIDER") ?? "gemini").toLowerCase();
  const preset = PRESETS[provider];
  const baseUrl = (Deno.env.get("FALLBACK_AI_BASE_URL") ?? preset?.baseUrl ?? "").replace(/\/$/, "");
  if (!baseUrl) return null;
  return {
    key, baseUrl, provider,
    model: setting("FALLBACK_AI_MODEL") ?? (provider === "gemini" ? setting("GEMINI_MODEL") : undefined) ?? preset?.model ?? "",
    label: preset?.label ?? provider,
    fullKnowledge: (Deno.env.get("FALLBACK_AI_FULL_KNOWLEDGE") ?? String(preset?.fullKnowledge ?? true)) !== "false",
    maxTokens: Number(Deno.env.get("FALLBACK_AI_MAX_TOKENS") ?? 16000),
  };
}
export type FallbackConfig = NonNullable<ReturnType<typeof fallbackConfig>>;

/** Should this Claude failure hand the turn to the backup model? */
export function claudeUnavailable(status: number | undefined, message: string): boolean {
  if (status === undefined) return true; // network failure
  if (status === 401 || status === 403 || status === 429 || status === 529 || status >= 500) return true;
  return /credit balance|billing|quota|spend limit/i.test(message);
}

// Keep tool schemas within what every compatible endpoint accepts.
function plainSchema(s: unknown): unknown {
  if (Array.isArray(s)) return s.map(plainSchema);
  if (!s || typeof s !== "object") return s;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(s as Record<string, unknown>)) {
    if (k === "additionalProperties" && typeof v === "object") continue;
    if (k === "type" && Array.isArray(v)) out[k] = v[0];
    else out[k] = plainSchema(v);
  }
  return out;
}

function toChat(system: string, messages: Msg[]) {
  const out: Record<string, unknown>[] = [{ role: "system", content: system }];
  // tool_use id -> tool name, so a later tool_result can name what it's a result of
  const toolNames = new Map<string, string>();
  for (const m of messages) {
    if (typeof m.content === "string") {
      out.push({ role: m.role, content: m.content });
      continue;
    }
    if (m.role === "assistant") {
      const text = m.content.filter((b) => b.type === "text").map((b) => b.text as string).join("");
      const calls = m.content.filter((b) => b.type === "tool_use");
      for (const c of calls) toolNames.set(c.id as string, c.name as string);
      // Prior tool calls are summarized as plain text rather than replayed as native function
      // calls: this history is Claude-shaped and carries no Gemini thought_signature, and Gemini's
      // OpenAI-compatible endpoint 400s ("missing a thought_signature in functionCall parts") on
      // any replayed function call that lacks one. A fresh call the model makes this turn is
      // unaffected — only history replay needs a signature.
      const callNote = calls.map((c) => `[Used tool ${c.name as string}(${JSON.stringify(c.input ?? {})})]`).join("\n");
      const combined = [text, callNote].filter(Boolean).join("\n");
      if (combined) out.push({ role: "assistant", content: combined });
      continue;
    }
    for (const b of m.content.filter((x) => x.type === "tool_result")) {
      const c = b.content;
      const body = typeof c === "string" ? c : JSON.stringify(c ?? "");
      const name = toolNames.get(b.tool_use_id as string) ?? "tool";
      out.push({ role: "user", content: `[Result of ${name}]: ${body}` });
    }
    const text = m.content.filter((b) => b.type === "text").map((b) => b.text as string).join("\n\n");
    if (text) out.push({ role: "user", content: text });
  }
  return out;
}

export interface FallbackResult { content: Block[]; stop_reason: string; usage: { input: number; output: number } }

/** Stream one turn from the backup model; `onText` receives text as it arrives. */
export async function fallbackTurn(cfg: FallbackConfig, system: string, messages: Msg[], tools: Tool[], onText: (t: string) => void): Promise<FallbackResult> {
  const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.key}` },
    body: JSON.stringify({
      model: cfg.model,
      max_tokens: cfg.maxTokens,
      stream: true,
      stream_options: { include_usage: true },
      messages: toChat(system, messages),
      tools: tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: plainSchema(t.input_schema) } })),
      tool_choice: "auto",
    }),
  });
  if (!res.ok || !res.body) {
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    throw new Error(`backup model ${res.status}${detail ? `: ${detail}` : ""}`);
  }
  let text = "";
  let finish = "stop";
  const usage = { input: 0, output: 0 };
  const calls: { id: string; name: string; args: string }[] = [];
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") continue;
      let chunk: { choices?: { delta?: { content?: string; tool_calls?: { index?: number; id?: string; function?: { name?: string; arguments?: string } }[] }; finish_reason?: string | null }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
      try {
        chunk = JSON.parse(data);
      } catch {
        continue;
      }
      if (chunk.usage) {
        usage.input = chunk.usage.prompt_tokens ?? usage.input;
        usage.output = chunk.usage.completion_tokens ?? usage.output;
      }
      const choice = chunk.choices?.[0];
      if (!choice) continue;
      if (choice.delta?.content) {
        text += choice.delta.content;
        onText(choice.delta.content);
      }
      for (const tc of choice.delta?.tool_calls ?? []) {
        const i = tc.index ?? calls.length;
        calls[i] ??= { id: "", name: "", args: "" };
        if (tc.id) calls[i].id = tc.id;
        if (tc.function?.name) calls[i].name += tc.function.name;
        if (tc.function?.arguments) calls[i].args += tc.function.arguments;
      }
      if (choice.finish_reason) finish = choice.finish_reason;
    }
  }
  const content: Block[] = [];
  if (text) content.push({ type: "text", text });
  for (const c of calls.filter((x) => x && x.name)) {
    let input: unknown = {};
    try {
      input = c.args ? JSON.parse(c.args) : {};
    } catch {
      input = { __invalid_json: c.args.slice(0, 500) };
    }
    // ids must also be valid for Claude when the conversation returns to it
    const id = /^[A-Za-z0-9_-]{1,64}$/.test(c.id) ? c.id : `toolu_fb_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
    content.push({ type: "tool_use", id, name: c.name, input });
  }
  const hasTools = content.some((b) => b.type === "tool_use");
  const stop_reason = finish === "length" ? "max_tokens" : hasTools ? "tool_use" : "end_turn";
  return { content: content.length ? content : [{ type: "text", text: "(The backup model returned no answer — try again.)" }], stop_reason, usage };
}
