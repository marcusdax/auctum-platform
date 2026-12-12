// Runs the offline model off the main thread (see offline.ts).
type WebLlmWorkerModule = typeof import("@mlc-ai/web-llm");

let handlerPromise: Promise<{ onmessage: (msg: MessageEvent) => void }> | null = null;

function getHandler() {
  if (!handlerPromise) {
    handlerPromise = (async () => {
      const localUrl = `${self.location.origin}/vendor/web-llm.js`;
      let mod: WebLlmWorkerModule;
      try {
        mod = (await import(/* @vite-ignore */ localUrl)) as WebLlmWorkerModule;
      } catch {
        const cdnUrl = "https://esm.run/@mlc-ai/web-llm@0.2.86";
        mod = (await import(/* @vite-ignore */ cdnUrl)) as WebLlmWorkerModule;
      }
      return new mod.WebWorkerMLCEngineHandler();
    })();
  }
  return handlerPromise;
}

self.onmessage = (msg: MessageEvent) => {
  void getHandler().then((handler) => handler.onmessage(msg));
};
