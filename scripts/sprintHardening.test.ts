/**
 * Operational hardening sprint tests:
 * - GDPR 72-hour breach timer & 30-day DSAR SLA math
 * - DSAR & incident SQL RLS invariants
 * - crop-health Gemini vision fallback wiring
 * - Production preflight script verification
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { breachHoursRemaining, dsarDaysRemaining } from "../src/lib/operationalCompliance.ts";

const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

test("breachHoursRemaining calculates 72-hour GDPR notification countdown accurately", () => {
  const detected = "2026-11-26T00:00:00Z";
  const after24h = Date.parse("2026-11-27T00:00:00Z");
  const after80h = Date.parse("2026-11-29T08:00:00Z");
  assert.equal(breachHoursRemaining(detected, after24h), 48);
  assert.equal(breachHoursRemaining(detected, after80h), -8);
});

test("dsarDaysRemaining calculates 30-day GDPR/CCPA SLA accurately", () => {
  const created = "2026-11-01T00:00:00Z";
  const after10d = Date.parse("2026-11-11T00:00:00Z");
  assert.equal(dsarDaysRemaining(created, after10d), 20);
});

test("DSAR and incident migration enforces RLS and revokes anon execute on export_my_account_data", () => {
  const sql = read("supabase/migrations/20261240000000_dsar_and_incidents.sql");
  assert.ok(sql.includes("alter table public.dsar_requests enable row level security"));
  assert.ok(sql.includes("alter table public.compliance_incidents enable row level security"));
  assert.ok(sql.includes("revoke all on function public.export_my_account_data() from public, anon"));
});

test("crop-health Edge Function supports GEMINI_API_KEY multimodal fallback", () => {
  const fn = read("supabase/functions/crop-health/index.ts");
  assert.ok(fn.includes('setting("GEMINI_API_KEY")'));
  assert.ok(fn.includes("generateContent"));
});

test("production preflight script passes cleanly", () => {
  const out = execFileSync(process.execPath, ["scripts/preflight-deploy.mjs"], {
    cwd: new URL("..", import.meta.url),
    encoding: "utf8",
  });
  assert.ok(out.includes("PREFLIGHT OK"));
});
