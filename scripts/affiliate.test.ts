import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DEFAULT_AFFILIATE_SETTINGS, affiliateUrlOk, canAddLink, creatorStatusLabel, directoryLink, outboundHref, programsFor,
} from "../src/lib/affiliate.ts";
import type { AffiliateProgram } from "../src/lib/affiliate.ts";

const prog = (o: Partial<AffiliateProgram>): AffiliateProgram => ({
  id: "x", slug: "x", name: "X", category: "c", personas: [], apply_url: "https://x.com/aff", auctum_ref_url: null,
  blurb: "", active: true, sort: 100, checked_at: null, ...o,
});

test("affiliate URLs: https with a real host only", () => {
  assert.ok(affiliateUrlOk("https://amzn.to/abc?tag=me-20"));
  assert.ok(affiliateUrlOk("  https://kit.com/?lmref=abc  "));
  for (const bad of ["http://x.com", "javascript:alert(1)", "https://localhost/x", "https://x.com/a b", "https://x.com/<s>", "x.com", `https://x.com/${"a".repeat(500)}`]) {
    assert.equal(affiliateUrlOk(bad), false, bad);
  }
});

test("directory filters by persona, hides inactive, keeps sort order", () => {
  const ps = [prog({ slug: "b", sort: 20, personas: ["shop"] }), prog({ slug: "a", sort: 10, personas: ["roaster", "shop"] }), prog({ slug: "c", active: false, personas: ["shop"] }), prog({ slug: "d", personas: ["consumer"] })];
  assert.deepEqual(programsFor(ps, "shop").map((p) => p.slug), ["a", "b"]);
  assert.deepEqual(programsFor(ps, "consumer").map((p) => p.slug), ["d"]);
  assert.equal(programsFor(ps, "farmer").length, 3);
});

test("AUCTUM ref link only when the placeholder setting is on; who-earns always stated", () => {
  const p = prog({ auctum_ref_url: "https://x.com/?ref=auctum" });
  assert.equal(directoryLink(p, { auctum_earns_enabled: false }).href, "https://x.com/aff");
  assert.match(directoryLink(p, { auctum_earns_enabled: false }).whoEarns, /AUCTUM earns nothing/);
  assert.equal(directoryLink(p, { auctum_earns_enabled: true }).href, "https://x.com/?ref=auctum");
  assert.match(directoryLink(p, { auctum_earns_enabled: true }).whoEarns, /AUCTUM may earn/);
  assert.equal(directoryLink(prog({}), { auctum_earns_enabled: true }).href, "https://x.com/aff");
});

test("member links are never tagged and are capped", () => {
  assert.equal(outboundHref(" https://amzn.to/abc?tag=me-20 "), "https://amzn.to/abc?tag=me-20");
  assert.ok(canAddLink(11, DEFAULT_AFFILIATE_SETTINGS));
  assert.equal(canAddLink(12, DEFAULT_AFFILIATE_SETTINGS), false);
});

test("placeholders default to off / reviewed", () => {
  assert.equal(DEFAULT_AFFILIATE_SETTINGS.auctum_earns_enabled, false);
  assert.equal(DEFAULT_AFFILIATE_SETTINGS.creator_partners_enabled, false);
  assert.equal(DEFAULT_AFFILIATE_SETTINGS.creator_requires_review, true);
  assert.match(DEFAULT_AFFILIATE_SETTINGS.default_disclosure, /earn/);
});

test("creator status copy", () => {
  assert.match(creatorStatusLabel(null, null, false), /not open/);
  assert.match(creatorStatusLabel({ status: "pending" }, null, true), /reviews/);
  assert.match(creatorStatusLabel(null, "ABC12345", true), /standard AUCTUM partner terms/);
});

const sql = readFileSync(new URL("../supabase/migrations/20261201000000_affiliate_directory.sql", import.meta.url), "utf8");

test("migration: placeholders off, seven seeded programs, no AUCTUM ref URLs seeded", () => {
  assert.match(sql, /auctum_earns_enabled boolean not null default false/);
  assert.match(sql, /creator_partners_enabled boolean not null default false/);
  const seed = sql.slice(sql.indexOf("insert into public.affiliate_programs"), sql.indexOf("on conflict (slug) do nothing"));
  assert.equal((seed.match(/^\s+\('/gm) ?? []).length, 7);
  assert.doesNotMatch(seed, /auctum_ref_url/);
});

test("migration: reuses partners and leaves approved partner terms / partner_qualify untouched", () => {
  assert.match(sql, /insert into partners \(user_id, kind, code\) values \(p_user, 'creator', v_code\)/);
  assert.doesNotMatch(sql, /function public\.partner_qualify/);
  assert.doesNotMatch(sql, /update\s+(public\.)?partner_program_settings/i);
});

test("migration: admin RPCs guard and audit; writes only through RPCs; clicks hit the funnel ledger", () => {
  for (const fn of ["admin_affiliate_overview", "admin_affiliate_settings", "admin_affiliate_program", "admin_affiliate_application", "admin_affiliate_link"]) {
    const body = sql.slice(sql.indexOf(`function public.${fn}(`));
    assert.match(body.slice(0, 400), /admin_guard\(\)/, fn);
  }
  assert.equal((sql.match(/perform public\.admin_log\(/g) ?? []).length, 4);
  assert.match(sql, /revoke insert, update, delete on public\.user_affiliate_links from anon, authenticated/);
  assert.match(sql, /revoke execute on function public\.affiliate_issue_creator\(uuid\) from public, anon, authenticated/);
  assert.match(sql, /'referral', 'affiliate_link'/);
});
