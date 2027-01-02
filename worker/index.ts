// AUCTUM Worker: serves the built app (static assets) and the free assistant under /api.
//
//   POST /api/assist      { messages: [{role, content}], lang, persona }  → text/event-stream
//   POST /api/transcribe  raw audio body (webm/ogg/mp4/wav, ≤ 4 MB), ?lang=vi → { text }
//
// Open-source models on Cloudflare Workers AI (no API key: the AI binding): Gemma 4 for most
// languages, SEA-LION v4 (Gemma, AI Singapore) for Southeast Asian languages, Whisper for voice.
// Anyone may ask (no sign-in); each address is rate limited. Expert answers stay in the
// Copartner (Claude, signed-in members).
// Privacy door (AGENTS.md rule 7): phones, ID numbers, emails, account numbers and exact plot
// coordinates are stripped from every message before it reaches a model; a question that still
// carries one is refused with a code, a reason and a remedy.
import { knowledgeBlock, searchKnowledge } from "../supabase/functions/_shared/knowledge-search.ts";
import { guardForEgress, redactForAiEgress } from "../supabase/functions/_shared/pii-redact.ts";
import { buildJourneyPosterSvg, resolveLotShippingJourney } from "../packages/domain/src/index.ts";
import { FALLBACK_LOTS } from "../src/lib/fallback-data.ts";

interface Env {
  ASSETS: { fetch: (req: Request) => Promise<Response> };
  AI: { run: (model: string, input: Record<string, unknown>) => Promise<unknown> };
  ASSIST_LIMIT?: { limit: (o: { key: string }) => Promise<{ success: boolean }> };
}

const GEMMA = "@cf/google/gemma-4-26b-a4b-it";
const SEA_LION = "@cf/aisingapore/gemma-sea-lion-v4-27b-it";
const WHISPER = "@cf/openai/whisper-large-v3-turbo";
const SEA_LANGS = new Set(["vi", "id", "ms", "th", "tl", "fil", "my", "km", "lo", "ta"]);
const LANG_NAME: Record<string, string> = {
  vi: "Vietnamese", en: "English", es: "Spanish", pt: "Portuguese", id: "Indonesian", ms: "Malay", th: "Thai", tl: "Filipino",
  my: "Burmese", km: "Khmer", lo: "Lao", zh: "Chinese", fr: "French", am: "Amharic", sw: "Swahili", hi: "Hindi",
};
const ALLOWED_ORIGINS = [/^https:\/\/(www\.)?auctum\.coffee$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];

// Pages the assistant may offer as big "open" buttons, per persona.
const PAGES: Record<string, [string, string][]> = {
  farmer: [
    ["/app/biz?tier=farmer&tool=harvest-log", "Harvest log"], ["/app/biz?tier=farmer&tool=plot-map", "Map my plot"],
    ["/app/biz?tier=farmer&tool=price-benchmark", "My fair price"], ["/app/biz?tier=farmer&tool=farm-orders", "My orders"], ["/app/market?tier=farmer", "Sell coffee"], ["/app/settings", "Put my farm on the map"],
    ["/app/learn?tier=farmer", "Free lessons"], ["/app/feed?tab=spaces", "Talk with farmers"], ["/account", "My account"],
  ],
  roaster: [["/app/biz?tier=roaster", "My desk"], ["/app/market?tier=roaster", "Buy green coffee"], ["/app/learn?tier=roaster", "Learn"], ["/app/biz?tier=roaster&tool=recipe-versioning", "Log a roast"], ["/app/map", "Coffee map"], ["/app/feed", "Feed"]],
  shop: [["/app/biz?tier=shop", "My desk"], ["/app/market?tier=shop", "Market"], ["/app/learn?tier=shop", "Learn"], ["/app/feed", "Feed"]],
  consumer: [["/trust", "How trust works"], ["/app/map", "Where my coffee grows"], ["/app/feed", "Feed"], ["/app/learn?tier=consumer", "Learn"]],
};

function system(lang: string, persona: string, knowledge: string) {
  const pages = (PAGES[persona] ?? PAGES.farmer).map(([p, l]) => `${p} (${l})`).join("; ");
  return `You are "Ask AUCTUM", a friendly helper inside the AUCTUM coffee app. Many people you help are farmers who read little or listen to your answers spoken aloud.

How to answer
- Always answer in ${LANG_NAME[lang] ?? "the user's language"}, in simple everyday words, like a kind neighbour who knows coffee well.
- Be short: 2 to 5 short sentences, or up to 5 numbered steps. No tables, no headings, no English jargon (say "drying" not "moisture equilibrium").
- One idea per sentence. Use numbers people can act on (days, kilograms, percent) when you know them.
- If you are not sure, say so and suggest asking the local agriculture extension office or a cooperative leader.
- Never invent today's prices, weather or rules — you cannot see live data. Say where to check (the AUCTUM price page, the cooperative, the buyer).
- Safety: for chemicals, always say to follow the label and wear protection; never give doses beyond the label.
- To help someone do something in the app, add on its own last line: [[open:PATH|Short label]] using one of these pages: ${pages}. Use at most one.

- Answer the question that was asked. The background below may be about something else: use it only where it fits, and otherwise answer from your own farming knowledge.

${knowledge ? `Background you may use (from the AUCTUM knowledge bank, 2025–2026):\n${knowledge}` : ""}`;
}

const cors = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && ALLOWED_ORIGINS.some((r) => r.test(origin)) ? origin : "https://auctum.coffee",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
  Vary: "Origin",
});
const jsonRes = (body: unknown, status: number, origin: string | null) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...cors(origin) } });

async function limited(env: Env, req: Request, kind: string) {
  if (!env.ASSIST_LIMIT) return false;
  const ip = req.headers.get("CF-Connecting-IP") ?? "local";
  const { success } = await env.ASSIST_LIMIT.limit({ key: `${kind}:${ip}` });
  return !success;
}

async function assist(req: Request, env: Env, origin: string | null) {
  const body = (await req.json().catch(() => null)) as { messages?: { role: string; content: string }[]; lang?: string; persona?: string } | null;
  const raw = Array.isArray(body?.messages) ? body!.messages.slice(-10) : [];
  const messages = raw.filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
  if (!messages.length || messages[messages.length - 1].role !== "user") return jsonRes({ error: "ask a question" }, 400, origin);
  const guard = guardForEgress(messages[messages.length - 1].content, { preserveRoughPriceBand: true });
  if (!guard.allowed) return jsonRes({ error: guard.block.reason, blocked: guard.block }, 422, origin);
  for (let i = 0; i < messages.length - 1; i++) {
    messages[i] = { ...messages[i], content: redactForAiEgress(messages[i].content, { preserveRoughPriceBand: true }).sanitizedText };
  }
  messages[messages.length - 1] = { ...messages[messages.length - 1], content: guard.sanitizedText };
  const lang = /^[a-z]{2,3}$/.test(body?.lang ?? "") ? body!.lang! : "en";
  const persona = ["farmer", "roaster", "shop", "consumer"].includes(body?.persona ?? "") ? body!.persona! : "farmer";
  const question = messages[messages.length - 1].content;
  const knowledge = knowledgeBlock(searchKnowledge(question, { budget: 3500, max: 3, prefer: [`guide:${persona}`] }));
  const input = { messages: [{ role: "system", content: system(lang, persona, knowledge) }, ...messages], stream: true, max_tokens: 700, temperature: 0.4 };
  const headers = (model: string) => ({ "Content-Type": "text/event-stream", "Cache-Control": "no-store", "X-Model": model, ...cors(origin) });
  // Gemma 4 thinks before answering unless told not to; short spoken answers do not need it
  const gemma = { ...input, chat_template_kwargs: { enable_thinking: false } };
  if (SEA_LANGS.has(lang)) {
    // SEA-LION's stream can split a Vietnamese character across events (they arrive as "�"), so
    // take its short answer whole and send it as one event in the same format.
    try {
      const r = (await env.AI.run(SEA_LION, { ...input, stream: false })) as { choices?: { message?: { content?: string } }[]; response?: string };
      const text = r?.choices?.[0]?.message?.content ?? r?.response ?? "";
      if (text && !text.includes("\ufffd")) {
        const body = `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`;
        return new Response(body, { headers: headers(SEA_LION) });
      }
    } catch {
      /* SEA-LION busy or unavailable: Gemma also speaks these languages */
    }
  }
  return new Response((await env.AI.run(GEMMA, gemma)) as ReadableStream, { headers: headers(GEMMA) });
}

function toBase64(buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function transcribe(req: Request, env: Env, origin: string | null) {
  const audio = await req.arrayBuffer();
  if (audio.byteLength < 500) return jsonRes({ error: "no audio" }, 400, origin);
  if (audio.byteLength > 4 * 1024 * 1024) return jsonRes({ error: "speak for under a minute" }, 413, origin);
  const lang = new URL(req.url).searchParams.get("lang") ?? undefined;
  const r = (await env.AI.run(WHISPER, {
    audio: toBase64(audio),
    task: "transcribe",
    vad_filter: true,
    ...(lang && /^[a-z]{2}$/.test(lang) ? { language: lang } : {}),
    initial_prompt: "Coffee farming: cà phê, Robusta, Arabica, thu hoạch, lên men, phơi, sấy, AUCTUM.",
  })) as { text?: string };
  return jsonRes({ text: (r?.text ?? "").trim() }, 200, origin);
}

// Digital Asset Links for the Android TWA (coffee.auctum.app). Served by the worker so it is
// guaranteed to be application/json even if the static-asset upload ever skips dot-directories.
import assetLinks from "../public/.well-known/assetlinks.json";

function renderJourneyOgSvg(code: string): Response {
  const journey = resolveLotShippingJourney(code);
  const lot = FALLBACK_LOTS.find((l) => l.lot_code === code || l.id === code);
  // Zero-PII whitelist: pass only columns that are safe to publish. The
  // lot record's producer column bundles farmer personal names in fallback
  // data — it is NEVER read here. scripts/journeyPosterSvg.test.ts enforces
  // this statically.
  const svg = buildJourneyPosterSvg(journey, {
    meta: {
      originLabel: lot?.region,
      species: lot?.species,
      process: lot?.process,
      altitude: lot?.altitude,
      harvestWindow: lot?.harvest_window,
      cupScore: lot?.cup_score,
    },
    // Fix "published on" to the UTC date so every request in the same day
    // returns the same bytes. Chat-app unfurlers cache aggressively, so
    // stable output reduces unnecessary cache churn.
    publishedIso: new Date().toISOString().slice(0, 10),
  });
  return new Response(svg, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      // An hour at the edge, a day on the unfurler — long enough to take
      // traffic off us, short enough that a reship updates the poster.
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/.well-known/assetlinks.json") {
      return new Response(JSON.stringify(assetLinks, null, 2), {
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=3600" },
      });
    }
    // Server-rendered OG image for a lot's journey poster — the same design
    // as Marketing Studio Pro's Journey Poster module, in SVG. Chat apps
    // that unfurl Open Graph links will render this. Zero-PII: feeds only
    // the public region / species / process / altitude / harvest / cup
    // score columns into the poster. Never producer, displayName, phone,
    // wallet or raw farm GPS. See packages/domain/src/journeyPosterSvg.ts.
    const ogMatch = url.pathname.match(/^\/og\/lot\/([A-Za-z0-9-]{1,32})\.svg$/);
    if (ogMatch && req.method === "GET") {
      return renderJourneyOgSvg(ogMatch[1]!);
    }
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    const origin = req.headers.get("Origin");
    if (req.method === "OPTIONS") return new Response(null, { headers: cors(origin) });
    if (req.method !== "POST") return jsonRes({ error: "POST only" }, 405, origin);
    // same-site requests are always fine; other sites only from the allow-list
    const sameSite = (() => { try { return !!origin && new URL(origin).host === url.host; } catch { return false; } })();
    if (origin && !sameSite && !ALLOWED_ORIGINS.some((r) => r.test(origin))) return jsonRes({ error: "not allowed from this site" }, 403, origin);
    try {
      if (url.pathname === "/api/assist") {
        if (await limited(env, req, "assist")) return jsonRes({ error: "Too many questions in a minute — wait a moment and ask again." }, 429, origin);
        return await assist(req, env, origin);
      }
      if (url.pathname === "/api/transcribe") {
        if (await limited(env, req, "voice")) return jsonRes({ error: "Too many voice messages in a minute — wait a moment." }, 429, origin);
        return await transcribe(req, env, origin);
      }
      return jsonRes({ error: "not found" }, 404, origin);
    } catch (e) {
      return jsonRes({ error: `The free assistant is busy right now — try again shortly. (${String((e as Error).message ?? e).slice(0, 160)})` }, 503, origin);
    }
  },
};
