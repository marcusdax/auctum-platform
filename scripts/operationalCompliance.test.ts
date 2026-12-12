/**
 * Operational compliance, insurance policy expiry, release-gate, legal routes,
 * and CI/CD workflow invariant tests.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  REQUIRED_ATTESTATION_SLUGS,
  SUBPROCESSORS,
  classifyPolicyStatus,
  evaluateReleaseGate,
} from "../src/lib/operationalCompliance.ts";

const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");

test("classifyPolicyStatus flags expired, <=30d expiring, and active policies accurately", () => {
  const now = Date.parse("2026-11-24T00:00:00Z");
  assert.equal(classifyPolicyStatus("2026-11-20", now), "expired");
  assert.equal(classifyPolicyStatus("2026-12-10", now), "expiring");
  assert.equal(classifyPolicyStatus("2027-06-01", now), "active");
});

test("evaluateReleaseGate blocks production readiness without active Tech E&O/Cyber and all required legal signoffs", () => {
  const now = Date.parse("2026-11-24T00:00:00Z");
  const allSigned = REQUIRED_ATTESTATION_SLUGS.map((r) => ({
    slug: r.slug,
    status: "signed" as const,
    valid_until: "2027-11-24",
  }));

  const blockedNoInsurance = evaluateReleaseGate([], allSigned, now);
  assert.equal(blockedNoInsurance.ready, false);
  assert.equal(blockedNoInsurance.hasActiveTechEoCyber, false);

  const ready = evaluateReleaseGate(
    [{ policy_type: "tech_eo_cyber", expires_on: "2027-06-01" }],
    allSigned,
    now,
  );
  assert.equal(ready.ready, true);
  assert.equal(ready.blockers.length, 0);
});

test("subprocessor register covers core AUCTUM infrastructure and AI connectors", () => {
  const names = SUBPROCESSORS.map((s) => s.name).join(" ");
  for (const vendor of ["Supabase", "Cloudflare", "Stripe", "Gemini", "Anthropic"]) {
    assert.ok(names.includes(vendor), `${vendor} listed in SUBPROCESSORS`);
  }
});

test("operational compliance migration enforces admin-only RLS and seeds baseline attestations", () => {
  const sql = read("supabase/migrations/20261239000000_operational_compliance_registry.sql");
  assert.ok(sql.includes("enable row level security"));
  assert.ok(sql.includes("platform_admins"));
  assert.ok(sql.includes("compliance_readiness_summary"));
  assert.ok(sql.includes("us_tos_privacy"));
  assert.ok(sql.includes("eu_gdpr_sccs"));
});

test("CI/CD workflow, public /legal/:doc route, and Admin panel are wired", () => {
  const ci = read(".github/workflows/ci-release.yml");
  assert.ok(ci.includes("npm test"));
  assert.ok(ci.includes("npm run build"));
  assert.ok(ci.includes("environment: production"));

  const app = read("src/App.tsx");
  assert.ok(app.includes('/legal/:doc'));

  const admin = read("src/pages/Admin.tsx");
  assert.ok(admin.includes("OperationalCompliancePanel"));
});
