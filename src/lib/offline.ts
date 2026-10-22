/**
 * Offline-first helpers (learningequality/kolibri pattern):
 *  - service-worker registration for the app shell (production builds)
 *  - lesson packs stored in the Cache API under /offline/learn/<track>.json
 *  - a generic durable outbox for writes made while offline, flushed on
 *    the `online` event
 */
import { useEffect, useState } from "react";

export const LEARN_CACHE = "auctum-learn-v1";

export function registerServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  if (!import.meta.env.PROD) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* offline shell unavailable — app still works online */
    });
  });
}

export function useOnline(): boolean {
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

const hasCaches = () => typeof caches !== "undefined";

export async function savePack(key: string, pack: unknown): Promise<boolean> {
  if (!hasCaches()) return false;
  try {
    const c = await caches.open(LEARN_CACHE);
    await c.put(`/offline/learn/${key}.json`, new Response(JSON.stringify(pack), { headers: { "Content-Type": "application/json" } }));
    return true;
  } catch {
    return false;
  }
}

/** Cache lesson media (audio, images) with a pack so it plays without a connection. Returns bytes cached. */
export async function cacheMedia(urls: string[]): Promise<{ cached: number; bytes: number; failed: number }> {
  if (!hasCaches() || !urls.length) return { cached: 0, bytes: 0, failed: 0 };
  const c = await caches.open(LEARN_CACHE);
  let cached = 0, bytes = 0, failed = 0;
  for (const u of [...new Set(urls)]) {
    try {
      if (await c.match(u)) {
        cached++;
        continue;
      }
      const r = await fetch(u, { mode: "cors" });
      if (!r.ok) throw new Error(String(r.status));
      const blob = await r.clone().blob();
      await c.put(u, r);
      cached++;
      bytes += blob.size;
    } catch {
      failed++;
    }
  }
  return { cached, bytes, failed };
}

export async function loadPack<T>(key: string): Promise<T | null> {
  if (!hasCaches()) return null;
  try {
    const c = await caches.open(LEARN_CACHE);
    const r = await c.match(`/offline/learn/${key}.json`);
    return r ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

export async function removePack(key: string): Promise<void> {
  if (!hasCaches()) return;
  try {
    const c = await caches.open(LEARN_CACHE);
    await c.delete(`/offline/learn/${key}.json`);
  } catch {
    /* ignore */
  }
}

export async function listPacks(): Promise<string[]> {
  if (!hasCaches()) return [];
  try {
    const c = await caches.open(LEARN_CACHE);
    const keys = await c.keys();
    return keys.map((k) => new URL(k.url).pathname.replace("/offline/learn/", "").replace(/\.json$/, ""));
  } catch {
    return [];
  }
}

/* ---------------- durable outbox ---------------- */

const OUTBOX = (name: string) => `auctum:outbox:${name}`;

export function outboxRead<T>(name: string): T[] {
  try {
    return JSON.parse(localStorage.getItem(OUTBOX(name)) ?? "[]") as T[];
  } catch {
    return [];
  }
}

export function outboxWrite<T>(name: string, items: T[]) {
  try {
    localStorage.setItem(OUTBOX(name), JSON.stringify(items));
  } catch {
    /* storage blocked */
  }
}

/** Try each queued item with `send`; keep the ones that still fail. */
export async function outboxFlush<T>(name: string, send: (item: T) => Promise<boolean>): Promise<{ sent: number; left: number }> {
  const items = outboxRead<T>(name);
  const keep: T[] = [];
  let sent = 0;
  for (const it of items) {
    if (await send(it)) sent++;
    else keep.push(it);
  }
  outboxWrite(name, keep);
  return { sent, left: keep.length };
}

/* ---------------- device text-to-speech (works offline) ---------------- */

export function speak(text: string, lang: string, onEnd: () => void): { stop: () => void; usedLang: string } | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const synth = window.speechSynthesis;
  synth.cancel();
  const voices = synth.getVoices();
  const voice = voices.find((v) => v.lang.toLowerCase().startsWith(lang.toLowerCase().slice(0, 2)));
  const u = new SpeechSynthesisUtterance(text);
  u.lang = voice?.lang ?? lang;
  if (voice) u.voice = voice;
  u.rate = 0.92;
  u.onend = onEnd;
  u.onerror = onEnd;
  synth.speak(u);
  return { stop: () => synth.cancel(), usedLang: voice ? voice.lang : `${lang} (no installed voice — browser default)` };
}
