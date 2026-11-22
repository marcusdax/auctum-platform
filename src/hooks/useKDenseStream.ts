/**
 * AG-UI 1.0 SSE hook — streams from K-Dense BYOK via the kdense-proxy Supabase Edge Function.
 * EU AI Act Art. 12: optional auto-logging via useAIAuditLog when toolSlug + personaTier are provided.
 */
import { useCallback, useRef, useState } from "react";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, supabase } from "@/lib/supabase";
import { fnv32Hex } from "@/lib/eudr";
import { useAIAuditLog } from "@/hooks/useAIAuditLog";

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
  optsRef.current = opts;
  const { log: logAudit } = useAIAuditLog();

  const send = useCallback(
    async (userMessage: string, context?: Record<string, unknown>) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setState({ streaming: true, text: "", provenanceToken: null, auditReceiptId: null, error: null });

      const currentOpts = optsRef.current;
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token ?? SUPABASE_PUBLISHABLE_KEY;

        const res = await fetch(`${SUPABASE_URL}/functions/v1/kdense-proxy`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: SUPABASE_PUBLISHABLE_KEY,
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            message: userMessage,
            skill: currentOpts.skill ?? "coffee-omni-expert",
            context: context ?? {},
            system_prompt_override: currentOpts.systemPromptOverride,
          }),
          signal: ctrl.signal,
        });

        if (!res.ok) {
          const payload = (await res.json().catch(() => ({}))) as { error?: string };
          const msg = payload.error ?? `K-Dense proxy error: ${res.status} ${res.statusText}`;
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
        let provenanceToken: string | null = null;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            const raw = line.slice(6).trim();
            if (raw === "[DONE]") continue;
            try {
              const event = JSON.parse(raw) as KDenseEvent;
              if (event.type === "text_delta") {
                fullText += event.delta;
                setState((s) => ({ ...s, text: s.text + event.delta }));
              } else if (event.type === "done") {
                provenanceToken = event.provenance_token;
              } else if (event.type === "error") {
                setState((s) => ({ ...s, error: event.message }));
              }
              currentOpts.onEvent?.(event);
            } catch {
              /* malformed SSE line */
            }
          }
        }

        let auditReceiptId: string | null = null;
        if (currentOpts.toolSlug && currentOpts.personaTier && fullText) {
          const receipt = await logAudit({
            tool_slug: currentOpts.toolSlug,
            persona_tier: currentOpts.personaTier,
            model: currentOpts.model ?? currentOpts.skill ?? "k-dense-byok",
            prompt_hash: fnv32Hex(userMessage),
            response_hash: fnv32Hex(fullText),
            provenance_token: provenanceToken,
            decision_context: context ?? {},
          });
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
