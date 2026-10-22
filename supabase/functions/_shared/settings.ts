// Integration settings for Edge Functions.
//
// A function secret (`supabase secrets set NAME=…`) always wins. Otherwise the value a platform
// admin saved on the Settings page is used — kept encrypted in Supabase Vault and read here through
// public.platform_integration_keys(), which only the service role may call. Values are cached for
// a minute per function instance, so a change on the Settings page applies within ~60 s.
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

let cache: { at: number; keys: Record<string, string> } | null = null;

export async function loadSettings(): Promise<void> {
  if (cache && Date.now() - cache.at < 60_000) return;
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await db.rpc("platform_integration_keys");
    cache = { at: Date.now(), keys: error ? cache?.keys ?? {} : ((data as Record<string, string>) ?? {}) };
  } catch {
    cache = { at: Date.now(), keys: cache?.keys ?? {} };
  }
}

/** The configured value: function secret first, then the Settings page (call loadSettings() first). */
export function setting(name: string): string | undefined {
  const env = Deno.env.get(name);
  if (env) return env;
  const v = cache?.keys[name];
  return v && v.length ? v : undefined;
}
