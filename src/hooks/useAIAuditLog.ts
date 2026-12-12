/**
 * EU AI Act Art. 12 — flight-recorder wrapper.
 * Writes an append-only receipt to ai_audit_receipts for every AI-assisted biz tool decision,
 * with local browser fallback when signed out / in demo mode.
 */
import { useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { fnv32Hex } from "@/lib/eudr";

const LOCAL_AUDIT_KEY = "auctum_ai_audit_local";

export interface AIAuditEntry {
  tool_slug: string;
  persona_tier: "farmer" | "roaster" | "shop";
  model: string;
  prompt_hash: string;
  response_hash: string;
  provenance_token: string | null;
  decision_context: Record<string, unknown>;
  human_override?: boolean;
  override_reason?: string;
}

export interface AIAuditReceipt {
  id: string;
  receipt_ref: string | null;
  logged_at: string;
  verified: boolean;
}

export interface StoredAuditRecord extends AIAuditEntry {
  id: string;
  logged_at: string;
  verified: boolean;
}

function readLocalAudit(): StoredAuditRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_AUDIT_KEY);
    return raw ? (JSON.parse(raw) as StoredAuditRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalAudit(rec: StoredAuditRecord) {
  try {
    const next = [rec, ...readLocalAudit()].slice(0, 100);
    localStorage.setItem(LOCAL_AUDIT_KEY, JSON.stringify(next));
  } catch {
    /* quota or private mode */
  }
}

export function hashAuditPayload(value: string): string {
  return fnv32Hex(value);
}

export function useAIAuditLog() {
  const log = useCallback(async (entry: AIAuditEntry): Promise<AIAuditReceipt | null> => {
    try {
      const id = `aar-${fnv32Hex(JSON.stringify(entry))}-${Date.now().toString(36)}`;
      const logged_at = new Date().toISOString();
      const row = {
        tool_slug: entry.tool_slug,
        persona_tier: entry.persona_tier,
        model: entry.model,
        prompt_hash: entry.prompt_hash,
        response_hash: entry.response_hash,
        provenance_token: entry.provenance_token,
        decision_context: entry.decision_context,
        human_override: entry.human_override ?? false,
        override_reason: entry.override_reason ?? null,
        logged_at,
      };
      const { data, error } = await supabase
        .from("ai_audit_receipts")
        .insert(row)
        .select("id,logged_at")
        .single();
      if (error || !data) {
        writeLocalAudit({ ...entry, id, logged_at, verified: false });
        return { id, receipt_ref: null, logged_at, verified: false };
      }
      const d = data as { id: string; logged_at: string };
      return { id: d.id, receipt_ref: id, logged_at: d.logged_at, verified: true };
    } catch {
      return null;
    }
  }, []);

  const listRecent = useCallback(async (toolSlug?: string, limit = 10): Promise<StoredAuditRecord[]> => {
    try {
      let q = supabase
        .from("ai_audit_receipts")
        .select("id,tool_slug,persona_tier,model,prompt_hash,response_hash,provenance_token,decision_context,human_override,override_reason,logged_at")
        .order("logged_at", { ascending: false })
        .limit(limit);
      if (toolSlug) q = q.eq("tool_slug", toolSlug);
      const { data, error } = await q;
      if (!error && data && data.length > 0) {
        return (data as Omit<StoredAuditRecord, "verified">[]).map((r) => ({ ...r, verified: true }));
      }
    } catch {
      /* fall through to local mirror */
    }
    const local = readLocalAudit();
    return (toolSlug ? local.filter((r) => r.tool_slug === toolSlug) : local).slice(0, limit);
  }, []);

  return { log, listRecent };
}
