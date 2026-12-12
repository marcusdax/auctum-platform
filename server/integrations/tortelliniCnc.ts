/**
 * Isolated External Adapter Boundary — Tortellini CNC Intelligence
 *
 * Status: DISABLED BY DEFAULT (Decision 5, AUCTUM Cross-Stack Plan).
 * The upstream Tortellini CNC specification/endpoint is unverified/unreachable;
 * it is strictly isolated behind this optional adapter interface with zero
 * fabricated data and zero runtime dependency across Sprints 0–9.
 */

export interface TortelliniCncTelemetry {
  roasterId: string;
  batchId: string;
  timestampIso: string;
  rpm: number;
  airflowPa: number;
  drumTempC: number;
}

export interface TortelliniCncAdapterStatus {
  adapter: "tortellini-cnc-intelligence";
  enabled: boolean;
  configured: boolean;
  status: "ISOLATED_DISABLED";
  reason: string;
  fabricatedDataAllowed: false;
}

export class DisabledIntegrationError extends Error {
  readonly code = "INTEGRATION_DISABLED";
  constructor(message: string) {
    super(message);
    this.name = "DisabledIntegrationError";
  }
}

export function getTortelliniCncAdapterStatus(): TortelliniCncAdapterStatus {
  const configured = Boolean(process.env.TORTELLINI_CNC_API_URL && process.env.TORTELLINI_CNC_TOKEN);
  return {
    adapter: "tortellini-cnc-intelligence",
    enabled: false,
    configured,
    status: "ISOLATED_DISABLED",
    reason: "Endpoint unverified/unreachable; isolated without synthetic fallback until authenticated API spec is delivered.",
    fabricatedDataAllowed: false,
  };
}

export async function fetchTortelliniCncBatch(batchId: string): Promise<TortelliniCncTelemetry> {
  throw new DisabledIntegrationError(
    `Tortellini CNC adapter is intentionally disabled for batch "${batchId}" until authenticated API documentation is verified.`
  );
}
