// Supabase Edge Function: kdense-proxy
// Unified AI, MCP, and TRACES-NT proxy reading secrets from Supabase Vault (_shared/settings.ts)
// with function-secret precedence.
//
// AI Stream Cascade:
//   1. KDENSE_AGUI_ENDPOINT (K-Dense BYOK AG-UI 1.0 SSE)
//   2. GEMINI_API_KEY       (Google Gemini API — OpenAI-compatible streaming)
//   3. ANTHROPIC_API_KEY    (Anthropic Messages API)
//   4. FALLBACK_AI_API_KEY  (OpenAI-compatible backup)
//
// Additional routes:
//   - GET / { health: true } -> connector readiness flags (no secrets)
//   - { mcp_tool, mcp_args } -> MASTERNEX MCP endpoint
//   - { traces_dds }         -> Server-side TRACES-NT DDS submission (avoids browser CORS)
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { loadSettings, setting } from "../_shared/settings.ts";
import { guardForEgress, redactDeep } from "../_shared/pii-redact.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform",
};

const DEFAULT_TRACES_SANDBOX = "https://tracesnt.acceptance.dg-sante.ec.europa.eu/tracesnt/api/eudr/v1/dds";
const DEFAULT_GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/openai";
const DEFAULT_SYSTEM_PROMPT =
  "You are the AUCTUM Coffee Omni-Expert. Give grounded, practical, concise advice for coffee farmers, roasters, and shops. Use American spelling, avoid hype or exclamation marks, and never invent prices, lab scores, or compliance verifications.";

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

function sseResponse(stream: ReadableStream<Uint8Array>): Response {
  return new Response(stream, {
    headers: { ...CORS, "Content-Type": "text/event-stream", "Cache-Control": "no-cache" },
  });
}

function healthPayload() {
  const kdense = Boolean(setting("KDENSE_AGUI_ENDPOINT"));
  const gemini = Boolean(setting("GEMINI_API_KEY"));
  const anthropic = Boolean(setting("ANTHROPIC_API_KEY"));
  const fallback = Boolean(setting("FALLBACK_AI_API_KEY"));
  return {
    ok: true,
    kdense_configured: kdense,
    gemini_configured: gemini,
    fallback_ai_configured: gemini || anthropic || fallback,
    masternex_configured: Boolean(setting("MASTERNEX_MCP_ENDPOINT")),
    traces_nt_configured: Boolean(setting("TRACES_NT_ENDPOINT") && setting("TRACES_NT_API_KEY")),
    active_ai_provider: kdense ? "kdense" : gemini ? "gemini" : anthropic ? "anthropic" : fallback ? "fallback" : "none",
  };
}

/** Stream an OpenAI-compatible chat-completions SSE endpoint as AG-UI 1.0 SSE frames. */
async function streamOpenAICompat(
  baseUrl: string,
  apiKey: string,
  model: string,
  providerTag: string,
  systemPrompt: string,
  userMessage: string,
  context: Record<string, unknown>,
): Promise<Response> {
  const ctxText = Object.keys(context).length > 0 ? `\n\nContext JSON:\n${JSON.stringify(context)}` : "";
  const upstream = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      stream: true,
      temperature: 0.4,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `${userMessage}${ctxText}` },
      ],
    }),
  });

  if (!upstream.ok || !upstream.body) {
    const errText = await upstream.text().catch(() => "");
    return jsonRes({ error: `${providerTag} error (${upstream.status}): ${errText.slice(0, 200)}` }, 502);
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const reader = upstream.body.getReader();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let buf = "";
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const raw = line.slice(6).trim();
            if (!raw || raw === "[DONE]") continue;
            try {
              const parsed = JSON.parse(raw) as { choices?: Array<{ delta?: { content?: string } }> };
              const delta = parsed.choices?.[0]?.delta?.content;
              if (delta) {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "text_delta", delta })}\n\n`));
              }
            } catch {
              /* ignore keepalive chunks */
            }
          }
        }
        const token = `${providerTag}:${model}:${Date.now().toString(36)}`;
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "done", provenance_token: token })}\n\n`));
      } catch (e) {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ type: "error", message: (e as Error).message })}\n\n`),
        );
      } finally {
        controller.close();
      }
    },
  });

  return sseResponse(stream);
}

/** Stream Anthropic Messages API as AG-UI 1.0 SSE frames. */
async function streamAnthropic(
  apiKey: string,
  model: string,
  systemPrompt: string,
  userMessage: string,
  context: Record<string, unknown>,
): Promise<Response> {
  const ctxText = Object.keys(context).length > 0 ? `\n\nContext JSON:\n${JSON.stringify(context)}` : "";
  const upstream = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 1600,
      stream: true,
      system: systemPrompt,
      messages: [{ role: "user", content: `${userMessage}${ctxText}` }],
    }),
  });

  if (!upstream.ok || !upstream.body) {
    const errText = await upstream.text().catch(() => "");
    return jsonRes({ error: `Anthropic error (${upstream.status}): ${errText.slice(0, 200)}` }, 502);
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const reader = upstream.body.getReader();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let buf = "";
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const raw = line.slice(6).trim();
            if (!raw) continue;
            try {
              const ev = JSON.parse(raw) as { type?: string; delta?: { type?: string; text?: string } };
              if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta" && ev.delta.text) {
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({ type: "text_delta", delta: ev.delta.text })}\n\n`),
                );
              }
            } catch {
              /* ignore */
            }
          }
        }
        const token = `anthropic:${model}:${Date.now().toString(36)}`;
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "done", provenance_token: token })}\n\n`));
      } catch (e) {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ type: "error", message: (e as Error).message })}\n\n`),
        );
      } finally {
        controller.close();
      }
    },
  });

  return sseResponse(stream);
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS });
  }

  await loadSettings();

  if (req.method === "GET") {
    return jsonRes(healthPayload());
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonRes({ error: "invalid json" }, 400);
  }

  if (body.health === true) {
    return jsonRes(healthPayload());
  }

  // --- Server-side TRACES-NT DDS submission proxy (avoids browser CORS) ---
  if (body.traces_dds) {
    const endpoint = setting("TRACES_NT_ENDPOINT") ?? DEFAULT_TRACES_SANDBOX;
    const apiKey = setting("TRACES_NT_API_KEY");
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify(body.traces_dds),
      });
      const text = await res.text().catch(() => "");
      return jsonRes({
        forwarded: res.ok,
        status: res.status,
        endpoint,
        sandbox: !setting("TRACES_NT_ENDPOINT"),
        response_preview: text.slice(0, 300),
      });
    } catch (e) {
      return jsonRes({
        forwarded: false,
        status: 0,
        endpoint,
        sandbox: !setting("TRACES_NT_ENDPOINT"),
        error: (e as Error).message,
      });
    }
  }

  // --- MCP tool call route ---
  if (body.mcp_tool) {
    const mcpEndpoint = setting("MASTERNEX_MCP_ENDPOINT");
    const mcpKey = setting("MASTERNEX_API_KEY");
    if (!mcpEndpoint) {
      return jsonRes({ error: "MASTERNEX_MCP_ENDPOINT is not switched on yet" }, 503);
    }
    try {
      const mcpRes = await fetch(mcpEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(mcpKey ? { Authorization: `Bearer ${mcpKey}` } : {}),
        },
        body: JSON.stringify({ tool: body.mcp_tool, args: body.mcp_args ?? {} }),
      });
      if (!mcpRes.ok) {
        return jsonRes({ error: `MASTERNEX upstream error (${mcpRes.status})` }, 502);
      }
      const result = await mcpRes.json();
      return jsonRes(result, 200);
    } catch (e) {
      return jsonRes({ error: (e as Error).message }, 502);
    }
  }

  // --- AG-UI SSE stream route (with automatic Gemini / Anthropic / Fallback AI cascade) ---
  // Privacy door (AGENTS.md rule 7): strip personal data from the message and every string in the
  // context before any provider sees it; refuse when something personal still survives.
  const guard = guardForEgress(String(body.message ?? ""), { preserveRoughPriceBand: true });
  if (!guard.allowed) return jsonRes({ error: guard.block.reason, blocked: guard.block }, 422);
  const message = guard.sanitizedText;
  const context = redactDeep(
    (body.context && typeof body.context === "object" ? body.context : {}) as Record<string, unknown>,
    { preserveRoughPriceBand: true },
  );
  const override = body.system_prompt_override ? redactDeep(String(body.system_prompt_override), { preserveRoughPriceBand: true }) : null;
  const systemPrompt = override || DEFAULT_SYSTEM_PROMPT;

  const aguiEndpoint = setting("KDENSE_AGUI_ENDPOINT");
  const aguiKey = setting("KDENSE_API_KEY");
  if (aguiEndpoint) {
    try {
      const upstream = await fetch(aguiEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
          ...(aguiKey ? { Authorization: `Bearer ${aguiKey}` } : {}),
        },
        body: JSON.stringify({
          message,
          skill: body.skill ?? "coffee-omni-expert",
          context,
          system_prompt_override: override,
        }),
      });
      if (upstream.ok && upstream.body) {
        return sseResponse(upstream.body);
      }
    } catch {
      /* fall through to Gemini / Anthropic / Fallback AI */
    }
  }

  const geminiKey = setting("GEMINI_API_KEY");
  if (geminiKey) {
    const geminiModel = setting("GEMINI_MODEL") ?? "gemini-2.5-flash";
    return streamOpenAICompat(DEFAULT_GEMINI_BASE, geminiKey, geminiModel, "gemini", systemPrompt, message, context);
  }

  const anthropicKey = setting("ANTHROPIC_API_KEY");
  if (anthropicKey) {
    const model = Deno.env.get("COPARTNER_MODEL") ?? "claude-sonnet-4-5";
    return streamAnthropic(anthropicKey, model, systemPrompt, message, context);
  }

  const fallbackKey = setting("FALLBACK_AI_API_KEY");
  if (fallbackKey) {
    const provider = (setting("FALLBACK_AI_PROVIDER") ?? "gemini").toLowerCase();
    const baseMap: Record<string, { url: string; model: string }> = {
      gemini: { url: DEFAULT_GEMINI_BASE, model: "gemini-2.5-flash" },
      groq: { url: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-120b" },
      openrouter: { url: "https://openrouter.ai/api/v1", model: "openai/gpt-oss-120b:free" },
    };
    const preset = baseMap[provider] ?? baseMap.gemini;
    const baseUrl = Deno.env.get("FALLBACK_AI_BASE_URL") ?? preset.url;
    const model = setting("FALLBACK_AI_MODEL") ?? preset.model;
    return streamOpenAICompat(baseUrl, fallbackKey, model, provider, systemPrompt, message, context);
  }

  return jsonRes(
    { error: "No AI key is switched on yet — add GEMINI_API_KEY (or ANTHROPIC_API_KEY / KDENSE_AGUI_ENDPOINT) in Settings → Platform Keys." },
    503,
  );
});
