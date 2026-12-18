// AUCTUM privacy door: the one redactor every model call uses before text leaves AUCTUM.
//
// Pure TypeScript with no imports, so the same file runs in Node (server.ts, services/relay),
// Cloudflare Workers (worker/index.ts) and Deno (Supabase edge functions).
//
// Strips: emails, bank / wallet account ids, Vietnamese CCCD national ids, phone numbers,
// exact GPS coordinates, and (unless asked to keep them) private importer price lines.
// House rule (AGENTS.md): zero personal data crosses the door; every model call goes through the relay.

export interface RedactionReport {
  sanitizedText: string;
  redactedCount: number;
  categories: {
    phoneNumbers: number;
    emails: number;
    bankOrWalletIds: number;
    gpsCoordinates: number;
    nationalIds: number;
    contractPrices: number;
  };
}

export interface EgressBlock {
  code: "AI_EGRESS_RESIDUAL_PII";
  reason: string;
  remedy: string;
}

export type EgressGuard =
  | { allowed: true; sanitizedText: string; redactedCount: number }
  | { allowed: false; redactedCount: number; block: EgressBlock };

export function redactForAiEgress(rawText: string, options?: { preserveRoughPriceBand?: boolean }): RedactionReport {
  let text = String(rawText ?? "");
  const categories = {
    phoneNumbers: 0,
    emails: 0,
    bankOrWalletIds: 0,
    gpsCoordinates: 0,
    nationalIds: 0,
    contractPrices: 0,
  };

  // 1. Email addresses
  text = text.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, () => {
    categories.emails += 1;
    return "[REDACTED_EMAIL]";
  });

  // 2. Bank / wallet accounts prefixed by account cues (before generic phone regex)
  text = text.replace(/\b(?:acct|account|stk|bank|momo|zalopay|iban)\s*[:#-]?\s*[A-Z0-9-]{6,24}\b/gi, () => {
    categories.bankOrWalletIds += 1;
    return "[REDACTED_PAYMENT_ACCOUNT]";
  });

  // 3. Vietnam CCCD (12-digit national IDs) before phone regex
  text = text.replace(/\b0\d{11}\b/g, () => {
    categories.nationalIds += 1;
    return "[REDACTED_NATIONAL_ID]";
  });

  // 4. Phone numbers (VN +84 / international / local mobile formats)
  text = text.replace(/(?:\+\d{1,3}[\s.-]?(?:\(0\)\s*)?|\b0)\d{2,3}[\s.-]?\d{3}[\s.-]?\d{3,4}\b/g, () => {
    categories.phoneNumbers += 1;
    return "[REDACTED_PHONE]";
  });

  // 5. Exact GPS coordinates (4-8 decimal lat/lng pairs)
  text = text.replace(/(-?\d{1,2}\.\d{4,8})\s*[,;\s]\s*(-?\d{1,3}\.\d{4,8})/g, () => {
    categories.gpsCoordinates += 1;
    return "[REDACTED_PLOT_COORDS]";
  });

  // 6. Private importer FOB / landed / margin price lines when shielding Ring 3 commercial books
  if (!options?.preserveRoughPriceBand) {
    text = text.replace(/\b(?:FOB|CIF|landed_cost|margin_usd|importer_buy)\s*[:=]?\s*\$?\d+(?:\.\d{1,2})?(?:\/(?:lb|kg))?/gi, () => {
      categories.contractPrices += 1;
      return "[REDACTED_COMMERCIAL_PRICE]";
    });
  }

  const redactedCount =
    categories.phoneNumbers +
    categories.emails +
    categories.bankOrWalletIds +
    categories.gpsCoordinates +
    categories.nationalIds +
    categories.contractPrices;

  return { sanitizedText: text, redactedCount, categories };
}

const RESIDUAL = /(?:^|[^0-9])(?:0\d{9,11})(?![0-9])|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

/** Redact, then refuse if anything that still looks like a phone, id or email survived. */
export function guardForEgress(rawText: string, options?: { preserveRoughPriceBand?: boolean }): EgressGuard {
  const report = redactForAiEgress(rawText, options);
  if (RESIDUAL.test(report.sanitizedText)) {
    return {
      allowed: false,
      redactedCount: report.redactedCount,
      block: {
        code: "AI_EGRESS_RESIDUAL_PII",
        reason: "A phone number, ID number or email is still in the message, so it was not sent to the AI.",
        remedy: "Remove the personal details, or use the farmer's code instead of their phone or ID, and send again.",
      },
    };
  }
  return { allowed: true, sanitizedText: report.sanitizedText, redactedCount: report.redactedCount };
}

/** Redact every string inside a JSON-like value (used for context objects sent with a prompt). */
export function redactDeep<T>(value: T, options?: { preserveRoughPriceBand?: boolean }): T {
  if (typeof value === "string") return redactForAiEgress(value, options).sanitizedText as unknown as T;
  if (Array.isArray(value)) return value.map((v) => redactDeep(v, options)) as unknown as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = redactDeep(v, options);
    return out as T;
  }
  return value;
}
