/**
 * MASTERNEX MCP tool calls — audit_verify, status_matrix, nade_eval, compliance_audit.
 * Calls the kdense-proxy Supabase Edge Function's MCP route with Supabase auth headers.
 */
import { useCallback, useState } from "react";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, supabase } from "@/lib/supabase";

export interface AuditVerifyResult {
  verified: boolean;
  hash_chain_ok: boolean;
  signature_ok: boolean;
  receipt_id: string | null;
  timestamp: string | null;
  raw: unknown;
}

export interface NadeEvalResult {
  anomaly_score: number;
  is_anomalous: boolean;
  threshold: number;
  features: Record<string, number>;
  raw: unknown;
}

export interface StatusMatrixResult {
  tools: Array<{ name: string; status: "ok" | "degraded" | "offline" }>;
  updated_at: string;
  raw: unknown;
}

export interface ComplianceAuditResult {
  compliant: boolean;
  framework: string;
  findings: Array<{ rule: string; status: "pass" | "warn" | "fail"; detail: string }>;
  raw: unknown;
}

type MCPTool = "audit_verify" | "nade_eval" | "status_matrix" | "compliance_audit";

interface MCPState<T> {
  loading: boolean;
  result: T | null;
  error: string | null;
}

async function callMCP<T>(tool: MCPTool, args: Record<string, unknown>): Promise<T> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token ?? SUPABASE_PUBLISHABLE_KEY;

  const res = await fetch(`${SUPABASE_URL}/functions/v1/kdense-proxy`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ mcp_tool: tool, mcp_args: args }),
  });

  if (!res.ok) {
    const payload = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(payload.error ?? `MCP ${tool} failed: ${res.status}`);
  }
  return (await res.json()) as T;
}

export function useMasternexMCP() {
  const [auditState, setAuditState] = useState<MCPState<AuditVerifyResult>>({ loading: false, result: null, error: null });
  const [nadeState, setNadeState] = useState<MCPState<NadeEvalResult>>({ loading: false, result: null, error: null });
  const [matrixState, setMatrixState] = useState<MCPState<StatusMatrixResult>>({ loading: false, result: null, error: null });
  const [complianceState, setComplianceState] = useState<MCPState<ComplianceAuditResult>>({ loading: false, result: null, error: null });

  const auditVerify = useCallback(async (receiptId: string) => {
    setAuditState({ loading: true, result: null, error: null });
    try {
      const result = await callMCP<AuditVerifyResult>("audit_verify", { receipt_id: receiptId });
      setAuditState({ loading: false, result, error: null });
      return result;
    } catch (err) {
      const msg = (err as Error).message;
      setAuditState({ loading: false, result: null, error: msg });
      return null;
    }
  }, []);

  const nadeEval = useCallback(async (features: Record<string, number>, threshold = 0.65) => {
    setNadeState({ loading: true, result: null, error: null });
    try {
      const result = await callMCP<NadeEvalResult>("nade_eval", { features, threshold });
      setNadeState({ loading: false, result, error: null });
      return result;
    } catch (err) {
      const msg = (err as Error).message;
      setNadeState({ loading: false, result: null, error: msg });
      return null;
    }
  }, []);

  const statusMatrix = useCallback(async (componentFilter?: string) => {
    setMatrixState({ loading: true, result: null, error: null });
    try {
      const result = await callMCP<StatusMatrixResult>(
        "status_matrix",
        componentFilter ? { component_filter: componentFilter } : {},
      );
      setMatrixState({ loading: false, result, error: null });
      return result;
    } catch (err) {
      const msg = (err as Error).message;
      setMatrixState({ loading: false, result: null, error: msg });
      return null;
    }
  }, []);

  const complianceAudit = useCallback(async (framework: string, payload: Record<string, unknown>) => {
    setComplianceState({ loading: true, result: null, error: null });
    try {
      const result = await callMCP<ComplianceAuditResult>("compliance_audit", { framework, ...payload });
      setComplianceState({ loading: false, result, error: null });
      return result;
    } catch (err) {
      const msg = (err as Error).message;
      setComplianceState({ loading: false, result: null, error: msg });
      return null;
    }
  }, []);

  return {
    auditVerify,
    nadeEval,
    statusMatrix,
    complianceAudit,
    auditState,
    nadeState,
    matrixState,
    complianceState,
  };
}
