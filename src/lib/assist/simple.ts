/**
 * "Ask AUCTUM" — the free, open-source assistant for everyone (no sign-in, no API key).
 * Online it uses the AUCTUM Worker (/api/assist: Gemma 4 / SEA-LION on Cloudflare Workers AI;
 * /api/transcribe: Whisper). Offline it can run a small model on the phone (offline.ts).
 * Answers may end with [[open:PATH|Label]], shown as one big button.
 */
export interface SimpleMsg { role: "user" | "assistant"; content: string }

// The Worker serves the app on auctum.coffee; other hosts (local preview, Docker) call it there.
const BASE = ((import.meta as { env?: Record<string, string | undefined> }).env?.VITE_ASSIST_BASE) ??
  (typeof window !== "undefined" && /(^|\.)auctum\.coffee$/.test(window.location.hostname) ? "" : "https://auctum.coffee");

export const LANGS: { code: string; name: string; speech: string }[] = [
  { code: "vi", name: "Tiếng Việt", speech: "vi-VN" },
  { code: "en", name: "English", speech: "en-US" },
  { code: "es", name: "Español", speech: "es-ES" },
  { code: "pt", name: "Português", speech: "pt-BR" },
  { code: "id", name: "Bahasa Indonesia", speech: "id-ID" },
  { code: "th", name: "ไทย", speech: "th-TH" },
  { code: "lo", name: "ລາວ", speech: "lo-LA" },
  { code: "km", name: "ខ្មែរ", speech: "km-KH" },
  { code: "my", name: "မြန်မာ", speech: "my-MM" },
  { code: "zh", name: "中文", speech: "zh-CN" },
  { code: "am", name: "አማርኛ", speech: "am-ET" },
  { code: "sw", name: "Kiswahili", speech: "sw-KE" },
  { code: "fr", name: "Français", speech: "fr-FR" },
];

export function defaultLang(persona: string): string {
  const nav = (typeof navigator !== "undefined" ? navigator.language : "en").slice(0, 2).toLowerCase();
  if (LANGS.some((l) => l.code === nav) && nav !== "en") return nav;
  return persona === "farmer" ? "vi" : "en";
}

/** Split a reply into its text and the optional open-page button. */
export function parseReply(text: string): { text: string; open: { path: string; label: string } | null } {
  const m = text.match(/\[\[open:([^|\]]+)\|([^\]]+)\]\]/);
  const clean = text.replace(/\[\[open:[^\]]*\]\]/g, "").replace(/\[\[[^\]]*$/, "").trim();
  const path = m?.[1]?.trim() ?? "";
  return { text: clean, open: m && path.startsWith("/") && !path.startsWith("//") ? { path, label: m[2].trim() } : null };
}

/** Stream an answer from the free assistant; onText receives the growing text. */
export async function askOnline(messages: SimpleMsg[], lang: string, persona: string, onText: (t: string) => void, signal?: AbortSignal): Promise<string> {
  const res = await fetch(`${BASE}/api/assist`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: messages.slice(-10), lang, persona }),
    signal,
  });
  if (!res.ok || !res.body) {
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(j.error ?? `The free assistant is unavailable (${res.status}).`);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let text = "";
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
      if (!data || data === "[DONE]") continue;
      try {
        const j = JSON.parse(data) as { response?: string; choices?: { delta?: { content?: string | null } }[] };
        const piece = j.choices?.[0]?.delta?.content ?? j.response ?? "";
        if (piece) {
          text += piece;
          onText(text);
        }
      } catch {
        /* keep-alive or partial line */
      }
    }
  }
  return text;
}

/** Speech to text with open-source Whisper on the Worker. */
export async function transcribe(audio: Blob, lang: string): Promise<string> {
  const res = await fetch(`${BASE}/api/transcribe?lang=${encodeURIComponent(lang)}`, { method: "POST", headers: { "Content-Type": audio.type || "audio/webm" }, body: audio });
  const j = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
  if (!res.ok) throw new Error(j.error ?? "could not hear that — try again");
  return j.text ?? "";
}

/* ------------------------------------------------------------------ voice out */

export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

/** Read an answer aloud in the chosen language (the phone's own voices; no download, no key). */
export function speak(text: string, lang: string, onEnd?: () => void) {
  if (!canSpeak()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const tag = LANGS.find((l) => l.code === lang)?.speech ?? lang;
  const voices = synth.getVoices();
  const voice = voices.find((v) => v.lang === tag) ?? voices.find((v) => v.lang.toLowerCase().startsWith(lang));
  // speak sentence by sentence: long single utterances get cut off on some Android phones
  const parts = text.replace(/[*_#`>]/g, "").split(/(?<=[.!?。！？])\s+|\n+/).map((p) => p.trim()).filter(Boolean);
  parts.forEach((p, i) => {
    const u = new SpeechSynthesisUtterance(p);
    u.lang = tag;
    if (voice) u.voice = voice;
    u.rate = 0.95;
    if (i === parts.length - 1 && onEnd) u.onend = onEnd;
    synth.speak(u);
  });
}
export const stopSpeaking = () => canSpeak() && window.speechSynthesis.cancel();

/* ------------------------------------------------------------------ voice in */

export interface Recorder { stop: () => Promise<Blob>; cancel: () => void }

export const canRecord = () => typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";

/** Record from the microphone until stop() (auto-stops after 60 s). */
export async function record(onLevel?: (v: number) => void): Promise<Recorder> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const type = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
  const rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.start(250);
  let raf = 0;
  let ctx: AudioContext | null = null;
  if (onLevel) {
    ctx = new AudioContext();
    const an = ctx.createAnalyser();
    ctx.createMediaStreamSource(stream).connect(an);
    const data = new Uint8Array(an.frequencyBinCount);
    const tick = () => {
      an.getByteTimeDomainData(data);
      let peak = 0;
      for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
      onLevel(Math.min(1, peak / 64));
      raf = requestAnimationFrame(tick);
    };
    tick();
  }
  const cleanup = () => {
    cancelAnimationFrame(raf);
    void ctx?.close();
    stream.getTracks().forEach((t) => t.stop());
  };
  const timer = setTimeout(() => rec.state === "recording" && rec.stop(), 60_000);
  return {
    stop: () => new Promise<Blob>((resolve) => {
      clearTimeout(timer);
      rec.onstop = () => { cleanup(); resolve(new Blob(chunks, { type: rec.mimeType || "audio/webm" })); };
      if (rec.state === "recording") rec.stop(); else rec.onstop?.(new Event("stop"));
    }),
    cancel: () => { clearTimeout(timer); rec.onstop = null; if (rec.state === "recording") rec.stop(); cleanup(); },
  };
}
