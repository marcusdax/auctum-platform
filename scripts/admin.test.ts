import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ADMIN_SECTIONS, checkProblems, dollarsToCents, normalizeCheck, rate, sectionFrom, slugify, validFeature, validSlug } from "../src/lib/admin.ts";

const sql = readFileSync(new URL("../supabase/migrations/20261129000000_admin_console.sql", import.meta.url), "utf8");
const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const nav = readFileSync(new URL("../src/components/AppNav.tsx", import.meta.url), "utf8");

test("twelve sections; unknown section falls back to settings", () => {
  assert.equal(ADMIN_SECTIONS.length, 12);
  assert.equal(sectionFrom("plans"), "plans");
  assert.equal(sectionFrom("nope"), "settings");
  assert.equal(sectionFrom(null), "settings");
});

test("slugs and feature keys match the server checks", () => {
  assert.equal(slugify("  Cupping 101: Basics! "), "cupping-101-basics");
  assert.ok(validSlug("cupping-101"));
  assert.ok(!validSlug("ab"));
  assert.match(sql, /\^\[a-z0-9\]\[a-z0-9-\]\{2,60\}\$/);
  assert.ok(validFeature("funnel:board"));
  assert.ok(!validFeature("Funnel Board"));
  assert.match(sql, /\^\[a-z0-9_-\]\+:\[a-z0-9_:-\]\+\$/);
});

test("knowledge checks: problems listed, blanks dropped, correct answer follows its text", () => {
  assert.deepEqual(checkProblems([]), ["Add at least one question."]);
  const draft = [{ prompt: "Q?", options: [{ id: "a", text: "" }, { id: "b", text: "Yes" }, { id: "c", text: "No" }], correct: "c" }];
  assert.deepEqual(checkProblems(draft), []);
  const n = normalizeCheck(draft);
  assert.deepEqual(n[0].options, [{ id: "a", text: "Yes" }, { id: "b", text: "No" }]);
  assert.equal(n[0].correct, "b");
  assert.equal(checkProblems([{ prompt: "", options: [{ id: "a", text: "x" }], correct: "z" }]).length, 3);
});

test("money and rates", () => {
  assert.equal(dollarsToCents("$399"), 39900);
  assert.equal(dollarsToCents("12.5"), 1250);
  assert.equal(dollarsToCents(""), null);
  assert.throws(() => dollarsToCents("abc"));
  assert.equal(rate(1, 4), "25%");
  assert.equal(rate(1, 0), "—");
});

test("server-side authority: every admin RPC guards, writes audit, no hardcoded emails", () => {
  assert.doesNotMatch(sql, /@[a-z0-9-]+\.[a-z]{2,}'/i, "no email literals");
  const fns = [...sql.matchAll(/create or replace function public\.(admin_[a-z_]+)\(/g)].map((m) => m[1]);
  const writers = ["admin_set_admin", "admin_set_tier", "admin_plan_feature", "admin_partner_settings", "admin_partner_credit",
    "admin_moderate", "admin_save_course", "admin_set_course_status", "admin_save_module", "admin_save_lesson", "admin_save_check"];
  for (const w of writers) {
    assert.ok(fns.includes(w), `${w} exists`);
    const body = sql.slice(sql.indexOf(`function public.${w}(`), sql.indexOf("end $$;", sql.indexOf(`function public.${w}(`)));
    assert.match(body, /admin_guard\(\)/, `${w} guards`);
    assert.match(body, /admin_log\(/, `${w} audits`);
  }
  for (const r of ["admin_health", "admin_plans", "admin_moderation", "admin_curriculum", "admin_search_accounts", "admin_partner_overview"]) {
    const body = sql.slice(sql.indexOf(`function public.${r}(`), sql.indexOf("end $$;", sql.indexOf(`function public.${r}(`)));
    assert.match(body, /admin_guard\(\)/, `${r} guards`);
  }
  assert.match(sql, /function public\.grant_admin\(p_email text\)/);
  assert.match(sql, /revoke execute on function public\.grant_admin\(text\) from public, anon, authenticated/);
  assert.match(sql, /revoke execute on function public\.admin_log\(text, text, jsonb\) from public, anon, authenticated/);
  assert.match(sql, /revoke insert, update, delete on public\.admin_audit from anon, authenticated/);
});

test("migration is additive", () => {
  assert.doesNotMatch(sql, /\b(drop table|drop column|alter table [^;]* drop|truncate)\b/i);
  assert.match(sql, /add column if not exists hidden_at/);
  assert.match(sql, /as restrictive for select/);
});

test("/app/admin is routed but not in the nav", () => {
  assert.match(app, /path="\/app\/admin"/);
  assert.doesNotMatch(nav, /\/app\/admin/);
});
