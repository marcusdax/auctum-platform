/**
 * Offline "Ask AUCTUM": a small open-source model running on the phone with WebLLM (Apache-2.0,
 * WebGPU). Downloaded once (cached by the browser), then it answers without a connection.
 * Loaded only when the member chooses it, in a Web Worker so the page stays responsive.
 */
import type { MLCEngineInterface, InitProgressReport } from "@mlc-ai/web-llm";
import type { SimpleMsg } from "@/lib/assist/simple";

export const OFFLINE_MODELS = [
  { id: "gemma3-1b-it-q4f16_1-MLC", label: "Small", size: "≈ 0.7 GB", note: "most phones with a recent Chrome" },
  { id: "Qwen3-1.7B-q4f16_1-MLC", label: "Better", size: "≈ 1.2 GB", note: "phones with 6 GB+ memory" },
] as const;
export type OfflineModelId = (typeof OFFLINE_MODELS)[number]["id"];

const CHOSEN = "auctum:assist:offline-model";

/** WebGPU is required; budget phones without it keep using the online assistant. */
export async function offlineSupported(): Promise<boolean> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu;
  if (!gpu) return false;
  try {
    return !!(await gpu.requestAdapter());
  } catch {
    return false;
  }
}

export function chosenModel(): OfflineModelId | null {
  try {
    return (localStorage.getItem(CHOSEN) as OfflineModelId | null) ?? null;
  } catch {
    return null;
  }
}

let engine: MLCEngineInterface | null = null;
let loading: Promise<MLCEngineInterface> | null = null;
let loadedId: string | null = null;

type WebLlmModule = typeof import("@mlc-ai/web-llm");

async function importWebLlm(): Promise<WebLlmModule> {
  const localUrl = `${window.location.origin}/vendor/web-llm.js`;
  try {
    return (await import(/* @vite-ignore */ localUrl)) as WebLlmModule;
  } catch {
    const cdnUrl = "https://esm.run/@mlc-ai/web-llm@0.2.86";
    return (await import(/* @vite-ignore */ cdnUrl)) as WebLlmModule;
  }
}

/** Download (first time) and start the model; progress 0–1 with a short status text. */
export function loadOffline(id: OfflineModelId, onProgress: (p: number, text: string) => void): Promise<MLCEngineInterface> {
  if (engine && loadedId === id) return Promise.resolve(engine);
  if (loading) return loading;
  loading = (async () => {
    const { CreateWebWorkerMLCEngine } = await importWebLlm();
    const worker = new Worker(new URL("./webllm.worker.ts", import.meta.url), { type: "module" });
    const e = await CreateWebWorkerMLCEngine(worker, id, {
      initProgressCallback: (r: InitProgressReport) => onProgress(r.progress, r.text),
    });
    engine = e;
    loadedId = id;
    try {
      localStorage.setItem(CHOSEN, id);
    } catch {
      /* the model still works for this visit */
    }
    return e;
  })().finally(() => {
    loading = null;
  });
  return loading;
}

export const offlineReady = () => !!engine;

/** Answer on the device. Uses a little retrieved background when the knowledge index is cached. */
export async function askOffline(messages: SimpleMsg[], langName: string, onText: (t: string) => void): Promise<string> {
  if (!engine) throw new Error("the offline assistant is not downloaded yet");
  const q = messages[messages.length - 1]?.content ?? "";
  const { searchKnowledge } = await import("../../../supabase/functions/_shared/knowledge-search.ts");
  const bg = searchKnowledge(q, { budget: 1200, max: 1, prefer: ["guide:farmer"] }).map((c) => c.x).join("\n");
  const system = `You are "Ask AUCTUM", a kind coffee helper for farmers. Answer in ${langName}, in 2 to 4 short, simple sentences. ` +
    `If unsure, say so and suggest the local extension office. Never invent prices. /no_think` + (bg ? `\nBackground: ${bg}` : "");
  let text = "";
  const chunks = await engine.chat.completions.create({
    messages: [{ role: "system", content: system }, ...messages.slice(-6)],
    stream: true,
    max_tokens: 320,
    temperature: 0.4,
  });
  for await (const c of chunks) {
    text += c.choices[0]?.delta?.content ?? "";
    onText(text.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trimStart());
  }
  return text.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
}
