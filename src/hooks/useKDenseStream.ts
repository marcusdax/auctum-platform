/**
 * AG-UI 1.0 SSE hook — streams from AUCTUM's GCP /api/ai/kdense Gemini endpoint
 * grounded in Nature.com, Hugging Face agronomy/pathology, K-Dense protocols, and Google Search.
 */
import { deskFetch } from "@/lib/deskServer";
import { useCallback, useEffect, useRef, useState } from "react";
import { fnv32Hex } from "@/lib/eudr";
import { useAIAuditLog } from "@/hooks/useAIAuditLog";
import { supabase } from "@/lib/supabase";

export type KDenseEvent =
  | { type: "text_delta"; delta: string }
  | { type: "tool_call"; name: string; args: unknown }
  | { type: "done"; provenance_token: string | null }
  | { type: "error"; message: string };

export interface KDenseStreamOptions {
  skill?: string;
  systemPromptOverride?: string;
  toolSlug?: string;
  personaTier?: "farmer" | "roaster" | "shop";
  model?: string;
  onEvent?: (event: KDenseEvent) => void;
}

export interface KDenseStreamState {
  streaming: boolean;
  text: string;
  provenanceToken: string | null;
  auditReceiptId: string | null;
  error: string | null;
}

export function useKDenseStream(opts: KDenseStreamOptions = {}) {
  const [state, setState] = useState<KDenseStreamState>({
    streaming: false,
    text: "",
    provenanceToken: null,
    auditReceiptId: null,
    error: null,
  });
  const abortRef = useRef<AbortController | null>(null);
  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  }, [opts]);
  const { log: logAudit } = useAIAuditLog();

  const send = useCallback(
    async (userMessage: string, context?: Record<string, unknown>) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setState({ streaming: true, text: "", provenanceToken: null, auditReceiptId: null, error: null });

      const currentOpts = optsRef.current;
      try {
        const idToken = (await supabase.auth.getSession()).data.session?.access_token;
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (idToken) headers.Authorization = `Bearer ${idToken}`;

        const res = await deskFetch("/api/ai/kdense", {
          method: "POST",
          headers,
          body: JSON.stringify({
            prompt: userMessage,
            tool: currentOpts.toolSlug ?? currentOpts.skill ?? "coffee-omni-expert",
            persona: currentOpts.personaTier ?? "coffee-operator",
            model: currentOpts.model,
            context: {
              ...(context ?? {}),
              ...(currentOpts.systemPromptOverride ? { guidance: currentOpts.systemPromptOverride } : {}),
            },
          }),
          signal: ctrl.signal,
        });

        if (!res.ok) {
          const payload = (await res.json().catch(() => ({}))) as { error?: string };
          const msg = payload.error ?? `K-Dense service error: ${res.status} ${res.statusText}`;
          setState((s) => ({ ...s, streaming: false, error: msg }));
          currentOpts.onEvent?.({ type: "error", message: msg });
          return;
        }

        const reader = res.body?.getReader();
        if (!reader) {
          setState((s) => ({ ...s, streaming: false, error: "No response body" }));
          return;
        }

        const decoder = new TextDecoder();
        let buffer = "";
        let fullText = "";
        let provenanceToken: string | null = `gcp-kdense-${Date.now().toString(36)}`;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const raw = line.slice(6).trim();
            if (!raw || raw === "[DONE]") continue;
            try {
              const ev = JSON.parse(raw) as {
                type: string;
                delta?: string;
                text?: string;
                runId?: string;
                provenance_token?: string | null;
                message?: string;
              };
              if (ev.type === "RUN_STARTED" && ev.runId) {
                provenanceToken = ev.runId;
              } else if (ev.type === "TEXT_MESSAGE_CONTENT" || ev.type === "text_delta" || ev.type === "delta") {
                const delta = ev.delta ?? ev.text ?? "";
                if (delta) {
                  fullText += delta;
                  setState((s) => ({ ...s, text: s.text + delta }));
                  currentOpts.onEvent?.({ type: "text_delta", delta });
                }
              } else if (ev.type === "RUN_FINISHED" || ev.type === "done") {
                if (ev.provenance_token) provenanceToken = ev.provenance_token;
                currentOpts.onEvent?.({ type: "done", provenance_token: provenanceToken });
              } else if (ev.type === "RUN_ERROR" || ev.type === "error") {
                const msg = ev.message ?? "K-Dense stream failed";
                setState((s) => ({ ...s, error: msg }));
                currentOpts.onEvent?.({ type: "error", message: msg });
              }
            } catch {
              /* skip malformed SSE frame */
            }
          }
        }

        let auditReceiptId: string | null = null;
        if (currentOpts.toolSlug && currentOpts.personaTier && fullText) {
          const receipt = await logAudit({
            tool_slug: currentOpts.toolSlug,
            persona_tier: currentOpts.personaTier,
            model: currentOpts.model ?? "gemini-4-hydrogen",
            prompt_hash: fnv32Hex(userMessage),
            response_hash: fnv32Hex(fullText),
            provenance_token: provenanceToken,
            decision_context: context ?? {},
          }).catch(() => null);
          auditReceiptId = receipt?.id ?? null;
        }

        setState((s) => ({ ...s, streaming: false, provenanceToken, auditReceiptId }));
      } catch (err: unknown) {
        if ((err as Error).name === "AbortError") return;
        const msg = (err as Error).message ?? "Stream failed";
        setState((s) => ({ ...s, streaming: false, error: msg }));
        currentOpts.onEvent?.({ type: "error", message: msg });
      }
    },
    [logAudit],
  );

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    setState((s) => ({ ...s, streaming: false }));
  }, []);

  return { ...state, send, cancel };
}
