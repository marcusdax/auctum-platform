// Supabase Edge Function: kdense-proxy
// Routes to K-Dense AG-UI SSE endpoint or MASTERNEX MCP tools.
// Env vars: KDENSE_AGUI_ENDPOINT, KDENSE_API_KEY, MASTERNEX_MCP_ENDPOINT, MASTERNEX_API_KEY
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform",
};

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS });
  }

  // Health / readiness probe (never leaks secrets)
  if (req.method === "GET") {
    return jsonRes({
      ok: true,
      kdense_configured: Boolean(Deno.env.get("KDENSE_AGUI_ENDPOINT")),
      masternex_configured: Boolean(Deno.env.get("MASTERNEX_MCP_ENDPOINT")),
    });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonRes({ error: "invalid json" }, 400);
  }

  if (body.health === true) {
    return jsonRes({
      ok: true,
      kdense_configured: Boolean(Deno.env.get("KDENSE_AGUI_ENDPOINT")),
      masternex_configured: Boolean(Deno.env.get("MASTERNEX_MCP_ENDPOINT")),
    });
  }

  // --- MCP tool call route ---
  if (body.mcp_tool) {
    const mcpEndpoint = Deno.env.get("MASTERNEX_MCP_ENDPOINT");
    const mcpKey = Deno.env.get("MASTERNEX_API_KEY");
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

  // --- AG-UI SSE stream route ---
  const aguiEndpoint = Deno.env.get("KDENSE_AGUI_ENDPOINT");
  const aguiKey = Deno.env.get("KDENSE_API_KEY");
  if (!aguiEndpoint) {
    return jsonRes({ error: "KDENSE_AGUI_ENDPOINT is not switched on yet" }, 503);
  }

  let upstream: Response;
  try {
    upstream = await fetch(aguiEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        ...(aguiKey ? { Authorization: `Bearer ${aguiKey}` } : {}),
      },
      body: JSON.stringify({
        message: body.message ?? "",
        skill: body.skill ?? "coffee-omni-expert",
        context: body.context ?? {},
        system_prompt_override: body.system_prompt_override ?? null,
      }),
    });
  } catch (e) {
    return new Response(
      `data: ${JSON.stringify({ type: "error", message: `Upstream fetch failed: ${(e as Error).message}` })}\n\n`,
      { status: 200, headers: { ...CORS, "Content-Type": "text/event-stream", "Cache-Control": "no-cache" } },
    );
  }

  if (!upstream.ok) {
    return new Response(
      `data: ${JSON.stringify({ type: "error", message: `Upstream ${upstream.status}` })}\n\n`,
      { status: 200, headers: { ...CORS, "Content-Type": "text/event-stream", "Cache-Control": "no-cache" } },
    );
  }

  return new Response(upstream.body, {
    headers: { ...CORS, "Content-Type": "text/event-stream", "Cache-Control": "no-cache" },
  });
});
