// End-to-end checks for the OSS-completion sprint, against the LOCAL Supabase stack only
// (it creates throwaway users, grants plans with SQL and edits rows directly).
// Usage: node scripts/platform-e2e.mjs <API_URL> <ANON_KEY> <DB_CONTAINER> [section…]
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

// Plan codes come from the catalog (src/lib/plans.ts) — the one place they are defined. A section that grants
// a code the catalog does not have fails here, instead of tripping the billing_plans foreign key later.
export const PLAN_CODES = new Set([...readFileSync(new URL("../src/lib/plans.ts", import.meta.url), "utf8").matchAll(/code: "([a-z_]+)"/g)].map((m) => m[1]));

const [API, ANON, DB, ...only] = process.argv.slice(2);
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(API ?? "")) {
  console.error("Refusing to run: this test must target the local stack (http://127.0.0.1:54321).");
  process.exit(2);
}

let pass = 0, fail = 0;
export const ok = (c, m, extra) => {
  if (c) { pass++; console.log("  ✓", m); }
  else { fail++; console.log("  ✗ FAIL", m, extra !== undefined ? JSON.stringify(extra).slice(0, 500) : ""); }
};

async function http(path, { method = "GET", token, body, headers = {}, raw = false } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    redirect: "manual",
    headers: { apikey: ANON, Authorization: `Bearer ${token ?? ANON}`, "Content-Type": "application/json", Prefer: "return=representation", ...headers },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  if (raw) return res;
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
  return { status: res.status, json, text, headers: res.headers };
}
const rest = (table, opts) => http(`/rest/v1/${table}`, opts);
const rpc = (fn, body, token) => http(`/rest/v1/rpc/${fn}`, { method: "POST", token, body });
const fn = (name, opts) => http(`/functions/v1/${name}`, opts);
const sql = (q) => execFileSync("docker", ["exec", "-i", DB, "psql", "-U", "postgres", "-At", "-v", "ON_ERROR_STOP=1"], { input: q }).toString().trim();
const sqlErr = (q) => { try { sql(q); return null; } catch (e) { return String(e.stderr ?? e.message); } };

const run = Date.now().toString(36);
async function user(tag, persona, plan) {
  if (plan && !PLAN_CODES.has(plan)) throw new Error(`unknown plan code ${plan} — not in src/lib/plans.ts`);
  const r = await http("/auth/v1/signup", { method: "POST", body: { email: `${tag}-${run}@auctum.test`, password: `P-${run}-${tag}!`, data: { persona_tier: persona, display_name: tag } } });
  const u = { token: r.json?.access_token, id: r.json?.user?.id, email: `${tag}-${run}@auctum.test` };
  if (plan) sql(`insert into billing_subscriptions (id, user_id, plan_code, status, current_period_end) values ('sub_${tag}_${run}', '${u.id}', '${plan}', 'active', now() + interval '30 days')`);
  return u;
}
const want = (s) => only.length === 0 || only.includes(s);

/* ------------------------------------------------------------------ 1. tenancy */
if (want("tenancy")) {
  console.log("1. Tenant isolation — owner rows, plan-gated writes");
  const sale = (shop) => ({ shop_id: shop ?? randomUUID(), menu_item_id: randomUUID(), qty: 1, unit_price: 4.5 });
  const anonRead = await rest("pos_sales?select=id,account_id&account_id=is.null&limit=1");
  ok(anonRead.status === 200 && anonRead.json.length === 1, "anon reads the shared sample rows");
  ok((await rest("pos_sales", { method: "POST", body: sale() })).status >= 400, "anon cannot write");
  const free = await user("freeshop", "shop");
  ok((await rest("pos_sales", { method: "POST", token: free.token, body: sale() })).status >= 400, "a shop without a plan cannot write POS rows (server-side paywall)");
  const a = await user("shopa", "shop", "shop_pro");
  const b = await user("shopb", "shop", "shop_pro");
  const ins = await rest("pos_sales", { method: "POST", token: a.token, body: { ...sale(), account_id: b.id } });
  ok(ins.status === 201 && ins.json[0].account_id === a.id, "Shop Pro writes; account_id is stamped as the writer even if the client claims another", ins.json);
  const rowId = ins.json?.[0]?.id;
  const bSees = await rest(`pos_sales?id=eq.${rowId}`, { token: b.token });
  ok(Array.isArray(bSees.json) && bSees.json.length === 0, "another tenant cannot read it");
  const bUpd = await rest(`pos_sales?id=eq.${rowId}`, { method: "PATCH", token: b.token, body: { qty: 99 } });
  ok(Array.isArray(bUpd.json) && bUpd.json.length === 0, "… or change it");
  const sample = sql("select id from pos_sales where account_id is null limit 1");
  const sUpd = await rest(`pos_sales?id=eq.${sample}`, { method: "PATCH", token: a.token, body: { qty: 99 } });
  ok(Array.isArray(sUpd.json) && sUpd.json.length === 0, "sample rows are read-only for everyone");
  ok((await rest("subscribers", { method: "POST", token: a.token, body: { shop_id: randomUUID(), email: `x-${run}@t.test`, name: "X" } })).status >= 400, "Shop Pro cannot write Shop Business tables (campaigns)");
  const biz = await user("shopbiz", "shop", "shop_business");
  ok((await rest("subscribers", { method: "POST", token: biz.token, body: { shop_id: randomUUID(), email: `x-${run}@t.test`, name: "X" } })).status === 201, "Shop Business can");

  console.log("   supplier portal");
  const roaster = await user("roaster", "roaster", "roaster_pro");
  const farmer = await user("farmer", "farmer");
  const rfq = (await rest("rfqs", { method: "POST", token: roaster.token, body: { buyer_id: randomUUID(), title: "Washed 84+", spec: "≤ 11.5 % moisture", qty_kg: 600, needed_by: "2026-12-01" } })).json?.[0];
  ok(!!rfq?.id, "roaster publishes an RFQ");
  const seen = await rest(`rfqs?id=eq.${rfq.id}`, { token: farmer.token });
  ok(seen.json?.length === 1, "a signed-in supplier sees the open RFQ");
  const q = await rest("rfq_quotes", { method: "POST", token: farmer.token, body: { rfq_id: rfq.id, supplier_label: "Farmer co-op", supplier_id: farmer.id, price_per_kg: 9.4, lead_days: 21, verified_badges: 3 } });
  ok(q.status === 201, "the supplier quotes as themselves", q.text);
  ok((await rest("rfq_quotes", { method: "POST", token: farmer.token, body: { rfq_id: rfq.id, supplier_label: "Fake", supplier_id: roaster.id, price_per_kg: 1, lead_days: 1 } })).status >= 400, "… but not in someone else's name");
  const buyerSees = await rest(`rfq_quotes?rfq_id=eq.${rfq.id}`, { token: roaster.token });
  ok(buyerSees.json?.length === 1, "the buyer sees quotes on their RFQ");
  sql(`update rfqs set status = 'closed' where id = '${rfq.id}'`);
  ok((await rest("rfq_quotes", { method: "POST", token: farmer.token, body: { rfq_id: rfq.id, supplier_label: "Late", supplier_id: farmer.id, price_per_kg: 9, lead_days: 9 } })).status >= 400, "no quotes on a closed RFQ");

  console.log("   append-only logs");
  ok((await rest("tree_heads", { method: "POST", body: { tree_size: 1, root_hash: "00" } })).status >= 400, "nobody but the signing function writes tree heads");
  const cert = await rest("certificates", { method: "POST", token: farmer.token, body: { holder_label: "F", course_id: randomUUID(), course_title: "T", score_pct: 90, cert_hash: `h-${run}` } });
  ok(cert.status >= 400, "browsers cannot write certificates (the database issues them with the credential)");
  const sampleCert = sql("select id from certificates limit 1");
  ok(!sampleCert || (await rest(`certificates?id=eq.${sampleCert}`, { method: "PATCH", token: farmer.token, body: { score_pct: 100 } })).json?.length === 0, "certificates cannot be edited");
}

export const ctx = { http, rest, rpc, fn, sql, sqlErr, user, run, want, ok };
globalThis.__platform = ctx;

const sections = (await import(new URL("./platform-e2e.sections.mjs", import.meta.url).href).catch((e) => {
  console.error("cannot load platform-e2e.sections.mjs:", e);
  process.exit(2);
})).default;
// Track D sample-claims section lives in its own module so the main sections file stays untouched.
const extra = (await import(new URL("./platform-e2e.sample-claims.mjs", import.meta.url).href).catch(() => ({ default: [] }))).default;
for (const s of [...sections, ...extra]) if (want(s.name)) await s.run(ctx);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
