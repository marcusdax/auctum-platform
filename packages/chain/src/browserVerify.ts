export function canonicalJsonBrowser(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJsonBrowser(item)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJsonBrowser(obj[k])}`).join(",")}}`;
}

export async function sha256HexBrowser(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function hashLeafInBrowser(record: unknown): Promise<string> {
  const payload = typeof record === "string" ? record : canonicalJsonBrowser(record);
  const payloadBytes = new TextEncoder().encode(payload);
  const framed = new Uint8Array(payloadBytes.length + 1);
  framed[0] = 0x00;
  framed.set(payloadBytes, 1);
  const digest = await crypto.subtle.digest("SHA-256", framed);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function verifyHashInBrowser(payload: unknown, expectedHex: string): Promise<boolean> {
  const serialized = typeof payload === "string" ? payload : canonicalJsonBrowser(payload);
  const actual = await sha256HexBrowser(serialized);
  return actual.toLowerCase() === expectedHex.toLowerCase();
}
