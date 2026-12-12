/**
 * Payments rail unit checks (SPEC §8.2; run with `npm test`). The fee math itself lives only in SQL
 * (payment_quote); this mirror pins the formula so a change to one side is noticed, and the e2e `payments`
 * section checks the SQL against the same fixtures.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Direct charges (SPRINT-PLAN AMENDMENT 1): AUCTUM's application fee = take + margin; processing is the
// seller's cost at Stripe, quoted for disclosure only.
function split(amountCents: number, p: { pct: number; flat: number; marginBps: number; takePct: number }) {
  const feeCents = Math.round((amountCents * p.pct) / 100) + p.flat;
  const marginCents = Math.round((amountCents * p.marginBps) / 10000);
  const takeCents = Math.round((amountCents * p.takePct) / 100);
  return { feeCents, marginCents, takeCents, applicationFeeCents: takeCents + marginCents };
}

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("the $1,000 example: 2.0% take, no margin, 2.9% + 30¢ quoted processing", () => {
  assert.deepEqual(split(100000, { pct: 2.9, flat: 30, marginBps: 0, takePct: 2.0 }), { feeCents: 2930, marginCents: 0, takeCents: 2000, applicationFeeCents: 2000 });
  assert.equal(split(100000, { pct: 2.9, flat: 30, marginBps: 0, takePct: 1.25 }).takeCents, 1250, "founding take");
  assert.equal(split(100000, { pct: 2.9, flat: 30, marginBps: 50, takePct: 2.0 }).applicationFeeCents, 2500, "margin rides on top of the take");
});

test("the SQL quote uses the same formula and reads every parameter from payment_param", () => {
  const sql = read("supabase/migrations/20261120000000_payments_rail.sql");
  assert.match(sql, /v_fee := round\(v_cents \* public\.payment_num\('PAYMENTS_PROCESSING_FEE_PCT'\) \/ 100\) \+ round\(public\.payment_num\('PAYMENTS_PROCESSING_FEE_FLAT_CENTS'\)\)/);
  assert.match(sql, /v_margin := round\(v_cents \* public\.payment_num\('PAYMENTS_PLATFORM_MARGIN_BPS'\) \/ 10000\)/);
  assert.match(sql, /v_take := round\(v_cents \* coalesce\(ca\.take_pct, public\.payment_num\('MARKETPLACE_TAKE_PCT'\)\) \/ 100\)/);
  assert.match(sql, /'applicationFeeCents', v_take \+ v_margin/);
  assert.match(sql, /check \(application_fee_cents = take_cents \+ margin_cents\)/);
  assert.match(sql, /when 'PAYMENTS_ENABLED' then 'false'/, "the kill switch ships off");
  assert.match(sql, /when 'PAYMENTS_PLATFORM_MARGIN_BPS' then '0'/, "the margin ships unset");
});

test("no money literal in the Edge Functions — they copy the quote", () => {
  for (const f of ["create-payment-intent", "connect-onboarding", "payments-webhook"]) {
    const src = read(`supabase/functions/${f}/index.ts`);
    assert.doesNotMatch(src, /\b(2\.9|1\.25|2\.0)\b/, `${f} has no fee numbers`);
    assert.doesNotMatch(src, /amount\s*\*|\*\s*0\.0/, `${f} does no fee arithmetic`);
  }
});

test("every error code the rail can return has member-facing copy", async () => {
  // payments.ts imports the Supabase client; read its PAYMENTS_ERRORS keys from source instead
  const client = read("src/lib/payments.ts");
  const block = client.slice(client.indexOf("PAYMENTS_ERRORS"), client.indexOf("};", client.indexOf("PAYMENTS_ERRORS")));
  const known = new Set([...block.matchAll(/^\s+(\w+):/gm)].map((m) => m[1]));
  const codes = new Set<string>();
  for (const f of ["create-payment-intent", "connect-onboarding"]) {
    for (const m of read(`supabase/functions/${f}/index.ts`).matchAll(/error: "([a-z_]+)"/g)) codes.add(m[1]);
  }
  for (const m of read("supabase/functions/_shared/payments.ts").matchAll(/^\s+([a-z_]+): \d{3},/gm)) codes.add(m[1]);
  for (const m of read("supabase/migrations/20261120000000_payments_rail.sql").matchAll(/'reason', '([a-z_]+)'|v_reason := '([a-z_]+)'/g)) codes.add(m[1] ?? m[2]);
  codes.delete("method_not_allowed");
  for (const c of codes) assert.ok(known.has(c), `PAYMENTS_ERRORS covers ${c}`);
});
