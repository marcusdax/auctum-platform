import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { captureFromUrl, normalizeCode, partnerLink, rewardLabel, REFERRAL_DISCLOSURE, PARTNER_WINDOW_DAYS } from "../src/lib/partner.ts";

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

test("no invented rate: reward copy only names an amount the setting holds", () => {
  assert.match(rewardLabel(null, fmt), /not yet announced/);
  assert.match(rewardLabel(0, fmt), /not yet announced/);
  assert.equal(rewardLabel(2500, fmt).startsWith("$25 plan credit"), true);
  assert.match(sql, /reward_credit_cents integer check/);
  assert.doesNotMatch(sql, /insert into public\.partner_program_settings \(id, reward/);
  assert.match(REFERRAL_DISCLOSURE, /Referral link/);
});

test("migration is additive and enforces funnel features server-side", () => {
  assert.doesNotMatch(sql, /\b(drop table|drop column|alter table [^;]* drop|truncate|delete from)\b/i);
  assert.match(sql, /has_feature\('funnel:referral'\)/);
  assert.match(sql, /has_feature\('funnel:board'\)/);
  assert.match(sql, /referee_user_id uuid not null unique/);
  assert.match(sql, /p\.user_id = auth\.uid\(\) then return jsonb_build_object\('status', 'self'\)/);
});
