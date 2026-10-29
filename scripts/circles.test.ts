import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CIRCLE_JOIN_DISCLOSURE, CIRCLE_TERMS_VERSION, applyCreditToBill, canSwitch, circleCredit, circleLink, nextSwitchAt,
  normalizeSlug, ownerTypeFor, roleFor, slugFromName,
} from "../src/lib/circles.ts";

const sql = readFileSync(new URL("../supabase/migrations/20261130000000_circles_phase1.sql", import.meta.url), "utf8");
const DAY = 86_400_000;

test("slugs normalize to the database format and links use /c/:slug", () => {
  assert.equal(normalizeSlug(" Deep-Ellum "), "deep-ellum");
  assert.equal(normalizeSlug("a"), null);
  assert.equal(normalizeSlug("-bad"), null);
  assert.equal(slugFromName("Fiction Coffee — Deep Ellum!"), "fiction-coffee-deep-ellum");
  assert.equal(circleLink("https://auctum.coffee", "deep-ellum"), "https://auctum.coffee/c/deep-ellum");
  assert.match(sql, /\^\[a-z0-9\]\(\?:\[a-z0-9-\]\{1,38\}\[a-z0-9\]\)\$/);
});

test("shops and roasters own circles under the same rules", () => {
  assert.equal(ownerTypeFor("shop"), "shop_location");
  assert.equal(ownerTypeFor("roaster"), "roaster_org");
  assert.equal(ownerTypeFor("consumer"), null);
  assert.match(sql, /owner_type in \('shop_location', 'roaster_org'\)/);
});

test("anyone joins; only certified cuppers score officially", () => {
  assert.equal(roleFor(true), "cupper");
  assert.equal(roleFor(false), "observer");
  assert.match(sql, /when public\.is_certified_cupper\(p_user\) then 'cupper' else 'observer'/);
});

test("90-day switch rule", () => {
  const t = 1_700_000_000_000;
  assert.equal(canSwitch(null, t), true);
  assert.equal(canSwitch(t, t + 89 * DAY), false);
  assert.equal(canSwitch(t, t + 90 * DAY), true);
  assert.equal(nextSwitchAt(t), t + 90 * DAY);
  assert.match(sql, /switch_cooldown_days integer not null default 90/);
  assert.match(sql, /circle_members_one_home on public\.circle_members \(user_id\) where left_at is null/);
});

test("$19 credit on the 2nd paid invoice, held while flagged, none when void", () => {
  assert.equal(circleCredit({ status: "pending", review: "clear", paidInvoices: 1 }), null);
  assert.deepEqual(circleCredit({ status: "qualified", review: "clear", paidInvoices: 2 }), { cents: 1900, status: "credited" });
  assert.deepEqual(circleCredit({ status: "qualified", review: "held", paidInvoices: 2 }), { cents: 1900, status: "held" });
  assert.equal(circleCredit({ status: "void", review: "void", paidInvoices: 3 }), null);
  assert.match(sql, /reward_cents integer not null default 1900/);
  assert.match(sql, /case when r\.review_status = 'held' then 'held' else 'credited' end/);
});

test("credit is bill-only at launch; cash payouts cannot be switched on", () => {
  assert.deepEqual(applyCreditToBill(5700, 17900), { applied: 5700, carried: 0 });
  assert.deepEqual(applyCreditToBill(20000, 17900), { applied: 17900, carried: 2100 });
  assert.match(sql, /cash_payouts_enabled boolean not null default false check \(cash_payouts_enabled = false\)/);
});

test("non-circle partner referrals keep their original math", () => {
  assert.match(sql, /v_amount := public\.partner_reward_cents\(v_plan, new\.quantity, v_year\)/);
  assert.match(sql, /if r\.circle_id is not null then/);
});

test("join requires accepting the current terms, which disclose the switch rule and refunds", () => {
  assert.match(CIRCLE_JOIN_DISCLOSURE, /once every 90 days/);
  assert.match(CIRCLE_JOIN_DISCLOSURE, /refund/);
  assert.match(CIRCLE_JOIN_DISCLOSURE, /15% off/);
  assert.match(sql, new RegExp(`terms_version text not null default '${CIRCLE_TERMS_VERSION}'`));
  assert.match(sql, /accept the current circle terms first/);
});

test("fraud hooks: staff self-referral flag, card/household fingerprints are service-role only", () => {
  assert.match(sql, /'staff_self_referral'/);
  assert.match(sql, /revoke execute on function public\.circle_record_fingerprint\(uuid, text, text\) from public, anon, authenticated/);
  assert.match(sql, /revoke all on public\.referral_fingerprints from anon, authenticated/);
  assert.match(sql, /perform public\.admin_guard\(\);\r?\n {2}select \* into r from partner_referrals where id = p_referral and circle_id is not null/);
});
