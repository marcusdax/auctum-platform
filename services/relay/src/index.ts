import { sha256Hex } from "../../../packages/chain/src/index.ts";
import { redactForAiEgress } from "../../../server/sovereignShield.ts";

export interface RelayGuardResult {
  allowed: boolean;
  sanitizedPrompt: string;
  redactedCount: number;
  promptSha256: string;
  blockReason?: string;
  remedy?: string;
}

/**
 * Sovereign Shield AI egress relay:
 * 1. Strips farmer PII, phone numbers, bank accounts, CCCD national IDs, and raw coordinates.
 * 2. Refuses any request that still matches raw PII patterns after scrubbing.
 * 3. Returns prompt SHA-256 digest for append-only AI evidence logging.
 */
export function prepareRelayPrompt(
  rawPrompt: string,
  options?: { preserveRoughPriceBand?: boolean }
): RelayGuardResult {
  const report = redactForAiEgress(rawPrompt, options);
  const residualPii = /\b(?:0\d{9,11}|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/.test(
    report.sanitizedText
  );

  if (residualPii) {
    return {
      allowed: false,
      sanitizedPrompt: "",
      redactedCount: report.redactedCount,
      promptSha256: sha256Hex(report.sanitizedText),
      blockReason: "Residual personal identifier detected after Sovereign Shield pass.",
      remedy: "Replace farmer phone/email/national ID with register farmerCode before calling the AI relay.",
    };
  }

  return {
    allowed: true,
    sanitizedPrompt: report.sanitizedText,
    redactedCount: report.redactedCount,
    promptSha256: sha256Hex(report.sanitizedText),
  };
}
