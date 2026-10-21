// tree-head — signs the transparency log's tree head (Trillian / RFC 6962 pattern).
//
//   GET   the public key (JWK, Ed25519), its key id and the latest signed head — anyone can verify.
//   POST  compute the root over public.transparency_log (ordered by seq) with the same RFC 6962
//         code the browser uses, sign "auctum-transparency-log-v1\n<size>\n<root hex>\n<timestamp>",
//         store it (tree_heads is append-only) and, when configured, publish it to a witness.
//
// Secrets: TREE_HEAD_SIGNING_SEED (64 hex chars = the Ed25519 private seed). Without it a
// development key is derived and every head is marked "dev-" so it is never mistaken for production.
// Optional witnesses: TREE_HEAD_WITNESS_URL (POST JSON) and/or GITHUB_WITNESS_REPO + GITHUB_TOKEN
// (each head committed as heads/<size>-<root>.json in that repository).
import { admin, corsHeaders, json } from "../_shared/billing.ts";
import { canonicalJson, leafHash, rootOf, toHex } from "../_shared/merkle.ts";

const PREFIX = "auctum-transparency-log-v1";
const hexToBytes = (h: string) => Uint8Array.from(h.match(/../g)!.map((b) => parseInt(b, 16)));

async function signingKey(): Promise<{ privateKey: CryptoKey; publicJwk: JsonWebKey; keyId: string }> {
  let seedHex = Deno.env.get("TREE_HEAD_SIGNING_SEED") ?? "";
  let dev = false;
  if (!/^[0-9a-f]{64}$/i.test(seedHex)) {
    dev = true;
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`tree-head:${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`));
    seedHex = toHex(new Uint8Array(d));
  }
  // PKCS#8 wrapper for a raw Ed25519 seed (RFC 8410)
  const pkcs8 = new Uint8Array([...hexToBytes("302e020100300506032b657004220420"), ...hexToBytes(seedHex)]);
  const privateKey = await crypto.subtle.importKey("pkcs8", pkcs8, { name: "Ed25519" }, true, ["sign"]);
  const jwk = await crypto.subtle.exportKey("jwk", privateKey);
  const publicJwk: JsonWebKey = { kty: "OKP", crv: "Ed25519", x: jwk.x };
  const raw = Uint8Array.from(atob(jwk.x!.replace(/-/g, "+").replace(/_/g, "/") + "==".slice(0, (4 - (jwk.x!.length % 4)) % 4)), (c) => c.charCodeAt(0));
  const keyId = (dev ? "dev-" : "") + toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", raw))).slice(0, 16);
  return { privateKey, publicJwk, keyId };
}

/** This function is public (GET), so the caller of POST is verified here: the service role key, or a real signed-in user. */
async function trustedCaller(req: Request, db: ReturnType<typeof admin>): Promise<boolean> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return false;
  if (token === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) return true;
  const { data } = await db.auth.getUser(token);
  return !!data.user;
}

async function allLeaves(db: ReturnType<typeof admin>) {
  const out: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("transparency_log").select("seq,leaf").order("seq").range(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []).map((r) => r.leaf as Record<string, unknown>));
    if (!data || data.length < 1000) return out;
  }
}

async function witness(head: Record<string, unknown>): Promise<string | null> {
  const done: string[] = [];
  const url = Deno.env.get("TREE_HEAD_WITNESS_URL");
  if (url) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(head) });
    if (r.ok) done.push("webhook");
  }
  const repo = Deno.env.get("GITHUB_WITNESS_REPO");
  const token = Deno.env.get("GITHUB_TOKEN");
  if (repo && token) {
    const path = `heads/${head.tree_size}-${String(head.root_hash).slice(0, 16)}.json`;
    const r = await fetch(`https://api.github.com/repos/${repo}/contents/${path}`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "Content-Type": "application/json" },
      body: JSON.stringify({ message: `tree head ${head.tree_size}`, content: btoa(JSON.stringify(head, null, 2)) }),
    });
    if (r.ok) done.push("github");
  }
  return done.length ? done.join("+") : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: { ...corsHeaders, "Access-Control-Allow-Methods": "GET, POST, OPTIONS" } });
  const db = admin();
  const { publicJwk, keyId, privateKey } = await signingKey();

  if (req.method === "GET") {
    const { data: latest } = await db.from("tree_heads").select("*").not("signature", "is", null).order("tree_size", { ascending: false }).limit(1).maybeSingle();
    return json({ algorithm: "Ed25519", statement: `${PREFIX}\\n<tree_size>\\n<root_hash hex>\\n<signed_at ISO-8601>`, publicKey: publicJwk, keyId, latest });
  }

  if (!(await trustedCaller(req, db))) return json({ error: "forbidden" }, 403);

  const leaves = await allLeaves(db);
  const hashes = await Promise.all(leaves.map((l) => leafHash(canonicalJson(l))));
  const root = toHex(await rootOf(hashes));
  const { data: existing } = await db.from("tree_heads").select("*").eq("tree_size", hashes.length).eq("root_hash", root).maybeSingle();
  if (existing?.signature) return json({ head: existing, publicKey: publicJwk, keyId, duplicate: true });

  const signedAt = new Date().toISOString();
  const statement = `${PREFIX}\n${hashes.length}\n${root}\n${signedAt}`;
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, privateKey, new TextEncoder().encode(statement)));
  const signature = btoa(String.fromCharCode(...sig));
  const head = { tree_size: hashes.length, root_hash: root, signature, key_id: keyId, signed_at: signedAt, created_at: signedAt };
  const witnessed = await witness({ ...head, statement, publicKey: publicJwk }).catch(() => null);
  if (existing) return json({ head: existing, note: "an unsigned head with this size and root exists", publicKey: publicJwk, keyId });
  const { data, error } = await db.from("tree_heads").insert({ ...head, witnessed_at: witnessed ? signedAt : null }).select().single();
  if (error) return json({ error: error.message }, 500);
  return json({ head: data, publicKey: publicJwk, keyId, witness: witnessed, duplicate: false });
});
