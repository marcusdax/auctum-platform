import { sha256Hex } from "../../../packages/chain/src/index.ts";
import { guardForEgress, redactForAiEgress } from "../../../supabase/functions/_shared/pii-redact.ts";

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
  const guard = guardForEgress(rawPrompt, options);
  if (!guard.allowed) {
    return {
      allowed: false,
      sanitizedPrompt: "",
      redactedCount: guard.redactedCount,
      promptSha256: sha256Hex(redactForAiEgress(rawPrompt, options).sanitizedText),
      blockReason: guard.block.reason,
      remedy: guard.block.remedy,
    };
  }
  return {
    allowed: true,
    sanitizedPrompt: guard.sanitizedText,
    redactedCount: guard.redactedCount,
    promptSha256: sha256Hex(guard.sanitizedText),
  };
}
