import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { captureFromUrl, normalizeCode, partnerLink, rewardLabel, rewardCents, DEFAULT_TERMS, REFERRAL_DISCLOSURE, PARTNER_WINDOW_DAYS } from "../src/lib/partner.ts";

const fmt = (c: number) => `$${c / 100}`;
const sql = readFileSync(new URL("../supabase/migrations/20261128000000_partner_program.sql", import.meta.url), "utf8");

test("codes normalize to the format the database checks", () => {
  assert.equal(normalizeCode(" ab12cd34 "), "AB12CD34");
  assert.equal(normalizeCode("abc"), null);
  assert.equal(normalizeCode("ab-12cd34"), null);
  assert.match(sql, /\^\[A-Z0-9\]\{6,12\}\$/);
});

test("partner links use ?via= and keep the path", () => {
  assert.equal(partnerLink("https://auctum.coffee", "AB12CD34", "/pricing"), "https://auctum.coffee/pricing?via=AB12CD34");
});

test("capture: first click wins inside the window, expires after it", () => {
  const now = 1_000_000_000_000;
  const a = captureFromUrl("https://auctum.coffee/doors?via=AAAA1111", null, now)!;
  assert.deepEqual(a, { code: "AAAA1111", at: now, path: "/doors" });
  assert.equal(captureFromUrl("https://auctum.coffee/?via=BBBB2222", a, now + 1000), null);
  const later = now + (PARTNER_WINDOW_DAYS + 1) * 86_400_000;
  assert.equal(captureFromUrl("https://auctum.coffee/?via=BBBB2222", a, later)!.code, "BBBB2222");
  assert.equal(captureFromUrl("https://auctum.coffee/?ref=SHOPCODE", null, now), null, "shop ?ref= is not a partner code");
});

test("reward copy states the approved terms, and only configured ones", () => {
  const l = rewardLabel(DEFAULT_TERMS, fmt);
  assert.match(l, /one month of the referred account's plan/);
  assert.match(l, /second paid invoice/);
  assert.match(l, /capped at \$399 per referral/);
  assert.match(l, /up to 12 credited referrals per calendar year/);
  assert.match(l, /15% off its first month/);
  assert.match(rewardLabel({ ...DEFAULT_TERMS, reward_mode: "fixed", reward_credit_cents: null }, fmt), /not yet announced/);
  const none = rewardLabel({ ...DEFAULT_TERMS, referee_discount_pct: null, reward_cap_cents: null }, fmt);
  assert.doesNotMatch(none, /% off|capped/);
  assert.match(REFERRAL_DISCLOSURE, /Referral link/);
});

test("reward math: one month x locations, $399 cap, 12 per year", () => {
  assert.equal(rewardCents(DEFAULT_TERMS, 4900, 1, 0), 4900);
  assert.equal(rewardCents(DEFAULT_TERMS, 4900, 3, 0), 14700, "per-location shop plans use quantity");
  assert.equal(rewardCents(DEFAULT_TERMS, 19900, 3, 0), 39900, "cap");
  assert.equal(rewardCents(DEFAULT_TERMS, 4900, 1, 11), 4900);
  assert.equal(rewardCents(DEFAULT_TERMS, 4900, 1, 12), null, "yearly cap reached");
  assert.equal(rewardCents(DEFAULT_TERMS, 0, 1, 0), null, "free plan earns nothing");
});

test("migration seeds the approved terms and qualifies on the 2nd paid invoice", () => {
  assert.match(sql, /values \(true, 'one_month_plan', 39900, 12, 2, 15, 1\)/);
  assert.match(sql, /create trigger partner_qualify after insert on public\.billing_invoices/);
  assert.match(sql, /v_paid < coalesce\(st\.qualify_after_paid_invoices, 2\)/);
  assert.match(sql, /least\(p_plan_cents \* greatest\(coalesce\(p_quantity, 1\), 1\), coalesce\(s\.reward_cap_cents/);
  assert.match(sql, /date_trunc\('year', now\(\)\)/);
  const checkout = readFileSync(new URL("../supabase/functions/create-checkout-session/index.ts", import.meta.url), "utf8");
  assert.match(checkout, /discounts: \[\{ coupon \}\]/);
  assert.match(checkout, /partner_record_discount/);
  const hook = readFileSync(new URL("../supabase/functions/stripe-webhook/index.ts", import.meta.url), "utf8");
  assert.match(hook, /case "invoice\.paid"/);
});

test("migration is additive and enforces funnel features server-side", () => {
  assert.doesNotMatch(sql, /\b(drop table|drop column|alter table [^;]* drop|truncate|delete from)\b/i);
  assert.match(sql, /has_feature\('funnel:referral'\)/);
  assert.match(sql, /has_feature\('funnel:board'\)/);
  assert.match(sql, /referee_user_id uuid not null unique/);
  assert.match(sql, /p\.user_id = auth\.uid\(\) then return jsonb_build_object\('status', 'self'\)/);
});
