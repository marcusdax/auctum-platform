import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  COLLECTOR_ATTESTATION, DEFAULT_RAIL, PAYEE_KINDS, PAYEE_STATUSES, PAYOUT_MILESTONES, RAIL_IDS, emptyPayeeInput, isCollector, looksLikeAccountNumber, payeeError, payeeRefusal,
  payoutPctTotal, statusAfterSave, type PayeeInput,
} from "../src/lib/payees.ts";
import { BLOCKED_COUNTRIES, DEFAULT_RAIL_ID, RAILS, RAIL_ORDER, getRail, pickRail, railList } from "../src/lib/payoutRails.ts";
import { LOT_STAGES } from "../src/lib/lotRequests.ts";

const sql = readFileSync("supabase/migrations/20261213000000_payees.sql", "utf8");
const rails = readFileSync("src/lib/payoutRails.ts", "utf8");
const ok = (o: Partial<PayeeInput> = {}): PayeeInput => ({ ...emptyPayeeInput(), displayName: "Ana Perez", country: "CO", ...o });

test("kinds, rails and statuses match the SQL checks", () => {
  assert.match(sql, /kind in \('self', 'coop', 'exporter'\)/);
  assert.deepEqual([...PAYEE_KINDS], ["self", "coop", "exporter"]);
  assert.match(sql, /rail in \('payoneer', 'wise', 'manual'\)/);
  assert.deepEqual([...RAIL_IDS], ["payoneer", "wise", "manual"]);
  assert.match(sql, /rail text not null default 'payoneer'/);
  assert.equal(DEFAULT_RAIL, "payoneer");
  assert.equal(DEFAULT_RAIL_ID, "payoneer");
  assert.match(sql, /status in \('draft', 'needs_provider_account', 'pending_review', 'ready', 'suspended'\)/);
  assert.deepEqual([...PAYEE_STATUSES], ["draft", "needs_provider_account", "pending_review", "ready", "suspended"]);
});

test("a co-op or exporter needs the attestation, in the database and in the form", () => {
  assert.equal(COLLECTOR_ATTESTATION, "COLLECTOR_PASSTHROUGH_ATTESTED");
  assert.match(sql, /attestation = 'COLLECTOR_PASSTHROUGH_ATTESTED'/);
  assert.match(sql, /constraint payees_collector_attested check \(kind = 'self' or \(attestation = 'COLLECTOR_PASSTHROUGH_ATTESTED' and attested_at is not null\)\)/);
  assert.match(sql, /raise exception 'a co-op or exporter must confirm it passes/);
  assert.equal(isCollector("self"), false);
  assert.equal(isCollector("coop"), true);
  assert.equal(isCollector("exporter"), true);
  assert.equal(payeeRefusal(ok({ kind: "self" })), null);
  assert.match(payeeRefusal(ok({ kind: "coop", attest: false }))!, /pass.*through/);
  assert.match(payeeRefusal(ok({ kind: "exporter", attest: false }))!, /pass.*through/);
  assert.equal(payeeRefusal(ok({ kind: "coop", attest: true })), null);
  assert.equal(payeeRefusal(ok({ kind: "exporter", attest: true })), null);
});

test("form validation", () => {
  assert.match(payeeRefusal(ok({ displayName: " a " }))!, /name/);
  assert.match(payeeRefusal(ok({ country: "Colombia" }))!, /two-letter/);
  assert.match(payeeRefusal(ok({ country: "" }))!, /two-letter/);
  assert.match(payeeRefusal(ok({ last4: "12345" }))!, /last four/);
  assert.equal(payeeRefusal(ok({ last4: "0123" })), null);
  assert.match(payeeRefusal(ok({ currency: "US" }))!, /currency/);
  assert.equal(payeeRefusal(ok({ currency: "usd" })), null);
});

test("a full account number is refused in every free-text field, matching the SQL guard", () => {
  assert.equal(looksLikeAccountNumber("1234 5678 9012"), true);
  assert.equal(looksLikeAccountNumber("12-34-56-78"), true);
  assert.equal(looksLikeAccountNumber("Bancolombia"), false);
  assert.equal(looksLikeAccountNumber("ends 0123"), false);
  assert.equal(looksLikeAccountNumber("1234567"), false);
  for (const f of ["displayName", "legalName", "holderName", "bankName", "manualNote"] as const) {
    assert.match(payeeRefusal(ok({ [f]: "pay 1234567890123" }))!, /full account number/, f);
  }
  assert.match(sql, /regexp_replace\(p, '\[ -\]', '', 'g'\) !~ '\[0-9\]\{8\}'/);
  assert.match(sql, /account_last4 ~ '\^\[0-9A-Za-z\]\{2,4\}\$'/);
});

test("the client can never save a payee as ready, in the form rules or the database", () => {
  assert.equal(statusAfterSave("payoneer"), "needs_provider_account");
  assert.equal(statusAfterSave("wise"), "needs_provider_account");
  assert.equal(statusAfterSave("manual"), "pending_review");
  assert.match(sql, /case p_rail when 'manual' then 'pending_review' else 'needs_provider_account' end/);
  assert.match(sql, /create or replace function public\.admin_set_payee_status[\s\S]*?if not public\.is_platform_admin\(\) then raise exception 'admins only'/);
});

test("payout milestones: 30/20/40/10 plus a bonus slot, same as the SQL", () => {
  assert.deepEqual(PAYOUT_MILESTONES.map((m) => [m.milestone, m.pct, m.triggerStage]), [
    ["deposit", 30, "accepted"], ["fermentation", 20, "fermenting"], ["delivery", 40, "delivered"], ["feedback", 10, "feedback"], ["cup_bonus", 0, "feedback"],
  ]);
  assert.equal(payoutPctTotal(), 100);
  assert.match(sql, /\('deposit', 30::numeric, 'accepted', 1\), \('fermentation', 20::numeric, 'fermenting', 2\)/);
  assert.match(sql, /\('delivery', 40::numeric, 'delivered', 3\), \('feedback', 10::numeric, 'feedback', 4\)/);
  assert.match(sql, /\('cup_bonus', 0::numeric, 'feedback', 5\)/);
  for (const m of PAYOUT_MILESTONES) assert.ok(LOT_STAGES.includes(m.triggerStage), m.triggerStage);
  const rank = /case p when 'requested' then 0 when 'accepted' then 1 when 'scheduled' then 2 when 'fermenting' then 3 when 'qc_cupping' then 4\s+when 'shipped' then 5 when 'delivered' then 6 when 'feedback' then 7/;
  assert.match(sql, rank);
  assert.deepEqual([...LOT_STAGES], ["requested", "accepted", "scheduled", "fermenting", "qc_cupping", "shipped", "delivered", "feedback"]);
});

test("no money moves: no paid status, no amount, no transfer id, no client writes", () => {
  const payouts = /create table if not exists public\.custom_lot_payouts \([\s\S]*?\r?\n\);/.exec(sql)![0];
  assert.match(payouts, /status in \('planned', 'reached', 'reached_no_payee'\)/);
  assert.doesNotMatch(payouts.replace(/--.*$/gm, ""), /paid|amount|transfer|provider_payout/i);
  for (const t of ["payees", "payee_accounts", "custom_lot_payouts"]) {
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`));
    assert.match(sql, new RegExp(`revoke all on table public\\.${t} from anon, authenticated;\\r?\\ngrant select on table public\\.${t} to authenticated;`));
  }
  assert.doesNotMatch(sql, /grant (insert|update|delete)/i);
});

test("only the farmer and admins read payee details; a roaster gets a yes/no", () => {
  assert.match(sql, /create policy payees_read on public\.payees for select to authenticated\s+using \(account_id = auth\.uid\(\) or public\.is_platform_admin\(\)\)/);
  assert.match(sql, /create policy payee_accounts_read[\s\S]*?using \(public\.is_platform_admin\(\) or exists \(select 1 from public\.payees p where p\.id = payee_id and p\.account_id = auth\.uid\(\)\)\)/);
  assert.match(sql, /create policy custom_lot_payouts_read[\s\S]*?l\.farmer_account_id = auth\.uid\(\)/);
  const plan = /create or replace function public\.lot_payout_plan[\s\S]*?end \$\$;/.exec(sql)![0];
  assert.match(plan, /case when v_farmer then jsonb_build_object\('payeeId', o\.payee_id\) else '\{\}'::jsonb end/);
  assert.match(plan, /'payeeReady', exists/);
  for (const leak of ["display_name", "legal_name", "holder_name", "bank_name", "account_last4", "'rail'", "p.rail", "manual_note", "provider_ref"]) assert.ok(!plan.includes(leak), leak);
  assert.ok(!/payee_accounts/.test(plan));
});

test("every payee function is authenticated-only and none is granted to anon", () => {
  for (const fn of ["save_payee", "delete_payee", "admin_set_payee_status", "my_payees", "plan_lot_payouts", "set_lot_payee", "lot_payout_plan"]) {
    assert.match(sql, new RegExp(`revoke all on function public\\.${fn}\\([^)]*\\) from public, anon;\\r?\\ngrant execute on function public\\.${fn}\\([^)]*\\) to authenticated;`), fn);
  }
  assert.equal(/security definer/.test(sql), true);
  assert.equal([...sql.matchAll(/security definer set search_path = public/g)].length >= 7, true);
});

test("rails: Payoneer default, Wise secondary, manual fallback, all stubs", async () => {
  assert.deepEqual([...RAIL_ORDER], ["payoneer", "wise", "manual"]);
  assert.deepEqual(railList().map((r) => [r.id, r.role, r.live]), [["payoneer", "default", false], ["wise", "secondary", false], ["manual", "fallback", false]]);
  const req = { payeeId: "p", lotId: "l", milestone: "deposit", amountCents: 100, currency: "USD", idempotencyKey: "k" };
  for (const id of ["payoneer", "wise"] as const) {
    const r = await getRail(id).createPayout(req);
    assert.equal(r.ok, false);
    if (!r.ok) { assert.equal(r.code, "needs_provider_account"); assert.match(r.message, /Needs a provider account/); }
    const o = await getRail(id).startOnboarding("p");
    assert.equal(o.ok, false);
    assert.ok(RAILS[id].needs.length > 40);
  }
  const m = await getRail("manual").createPayout(req);
  assert.equal(m.ok, false);
  if (!m.ok) assert.equal(m.code, "not_live");
});

test("rail fallback order and blocked countries", () => {
  assert.equal(pickRail("CO").id, "payoneer");
  assert.equal(pickRail("CO", "wise").id, "wise");
  assert.deepEqual(BLOCKED_COUNTRIES, { payoneer: [], wise: [], manual: [] });
  const saved = BLOCKED_COUNTRIES.payoneer;
  (BLOCKED_COUNTRIES as { payoneer: string[] }).payoneer = ["XX"];
  try {
    assert.equal(pickRail("xx").id, "wise");
    (BLOCKED_COUNTRIES as { wise: string[] }).wise = ["XX"];
    assert.equal(pickRail("XX").id, "manual");
  } finally {
    (BLOCKED_COUNTRIES as { payoneer: readonly string[] }).payoneer = saved;
    (BLOCKED_COUNTRIES as { wise: readonly string[] }).wise = [];
  }
});

test("the rail adapters make no network call and read no key", () => {
  assert.doesNotMatch(rails, /\bfetch\s*\(|XMLHttpRequest|axios|import\.meta\.env|process\.env|supabase|api[_-]?key|secret|bearer/i);
  assert.doesNotMatch(rails, /https?:\/\//);
});

test("error text", () => {
  assert.match(payeeError({ message: "permission denied for table payees" }), /not yours/);
  assert.match(payeeError({ message: "a co-op or exporter must confirm … (COLLECTOR_PASSTHROUGH_ATTESTED)" }), /pass/);
  assert.match(payeeError({ message: "do not type a full account number here" }), /full account number/);
  assert.match(payeeError({ message: "Could not find the function public.my_payees in the schema cache" }), /not switched on/);
  assert.equal(payeeError(null), "Something went wrong. Try again.");
});
