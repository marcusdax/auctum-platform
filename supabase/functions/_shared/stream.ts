// Cloudflare Stream client shared by the media and profile-ai functions. The browser never sees the token.
import { setting } from "./settings.ts";

export type StreamClient = { call: (method: string, path: string, body?: unknown) => Promise<any>; token: string }; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Stream client, or null until a platform admin adds CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_STREAM_TOKEN (call loadSettings() first). */
export function stream(): StreamClient | null {
  const account = setting("CLOUDFLARE_ACCOUNT_ID");
  const token = setting("CLOUDFLARE_STREAM_TOKEN");
  if (!account || !token) return null;
  // CLOUDFLARE_API_BASE exists only for the local mock; never set it on a hosted project
  const base = (Deno.env.get("CLOUDFLARE_API_BASE") ?? "https://api.cloudflare.com/client/v4").replace(/\/$/, "");
  const call = async (method: string, path: string, body?: unknown) => {
    const r = await fetch(`${base}/accounts/${account}/stream${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || data?.success === false) {
      const msg = data?.errors?.[0]?.message ?? `Cloudflare Stream answered ${r.status}`;
      throw Object.assign(new Error(msg), { status: r.status });
    }
    return data?.result ?? data;
  };
  return { call, token };
}

export const originOf = (url: string | undefined | null) => {
  try {
    return url ? new URL(url).origin : null;
  } catch {
    return null;
  }
};
