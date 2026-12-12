import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLANS, FOUNDRY_FEATURES } from "../src/lib/plans.ts";
import { FOUNDRY_SURFACES, getViewAsPlan, setViewAsPlan, surfaceOpen, viewAsEntitlements, viewAsPlans } from "../src/lib/viewAs.ts";
import { ADMIN_SECTIONS, GRANTABLE_CREDENTIALS, credentialReasonOk } from "../src/lib/admin.ts";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const TIERS = ["farmer", "roaster", "shop", "consumer"] as const;

test("every persona and every plan in the catalog can be viewed as", () => {
  const seen = TIERS.flatMap((t) => viewAsPlans(t).map((p) => p.code));
  assert.deepEqual([...seen].sort(), PLANS.map((p) => p.code).sort());
  for (const t of TIERS) assert.ok(viewAsPlans(t).length > 0, t);
});

test("viewing as a plan gives exactly that plan's features, and only inside its own persona", () => {
  const biz = viewAsEntitlements("roaster_business", "roaster")!;
  assert.ok(biz.features.has(FOUNDRY_FEATURES.verifiedRelationships));
  assert.ok(biz.features.has(FOUNDRY_FEATURES.deNovo));
  const pro = viewAsEntitlements("roaster_pro", "roaster")!;
  assert.ok(!pro.features.has(FOUNDRY_FEATURES.verifiedRelationships));
  assert.ok(pro.features.has("tool:recipe-versioning"));
  assert.equal(viewAsEntitlements("roaster_business", "farmer"), null);
  assert.equal(viewAsEntitlements(null, "roaster"), null);
  assert.equal(viewAsEntitlements("nope", "roaster"), null);
});

test("the Foundry coverage table agrees with the gates the screens apply", () => {
  for (const p of PLANS) {
    const t = p.persona_tier;
    for (const row of FOUNDRY_SURFACES) {
      const open = surfaceOpen(row, p, t);
      if (row.who !== "any" && row.who !== t) assert.equal(open, false, `${p.code} ${row.tool}`);
      if (row.tool === "Verified relationships" && t === "roaster") assert.equal(open, p.features.includes(FOUNDRY_FEATURES.verifiedRelationships));
      if (row.tool === "De Novo lots" && t === "roaster") assert.equal(open, p.features.includes(FOUNDRY_FEATURES.deNovo));
    }
  }
  // the one rule the guides state: Business ($199) and up, not Pro
  const open = (code: string) => surfaceOpen(FOUNDRY_SURFACES.find((r) => r.tool === "Verified relationships")!, PLANS.find((p) => p.code === code)!, "roaster");
  assert.equal(open("roaster_pro"), false);
  for (const c of ["roaster_business", "roaster_scale", "roaster_founding"]) assert.equal(open(c), true, c);
});

test("the override store is safe without a browser", () => {
  assert.equal(getViewAsPlan(), null);
  setViewAsPlan("roaster_pro");
  assert.equal(getViewAsPlan(), null);
});

test("credential grants: ladder levels cannot be granted, reasons are required, the SQL agrees", () => {
  assert.ok(GRANTABLE_CREDENTIALS.every(([id]) => !id.startsWith("LADDER_")));
  assert.ok(GRANTABLE_CREDENTIALS.some(([id]) => id === "FERMENT_OPERATOR"));
  assert.equal(credentialReasonOk("short"), false);
  assert.equal(credentialReasonOk("  demo farmer for the walkthrough "), true);
  const sql = read("../supabase/migrations/20261218000000_admin_settings.sql");
  for (const fn of ["admin_platform_settings", "admin_demo_accounts", "admin_user_credentials", "admin_grant_credential", "admin_revoke_credential"]) assert.ok(sql.includes(`function public.${fn}`), fn);
  assert.match(sql, /LADDER\\_%/);
  assert.match(sql, /revoke all on function public\.%s from public, anon/);
  assert.match(sql, /admin_guard\(\)/);
});

test("the settings page links only to real admin sections and never grants itself access", () => {
  const src = read("../src/components/admin/PlatformSettings.tsx");
  const ids = ADMIN_SECTIONS.map(([id]) => id as string);
  for (const m of src.matchAll(/section=([a-z_]+)/g)) assert.ok(ids.includes(m[1]), m[1]);
  assert.equal(ADMIN_SECTIONS[0][0], "settings");
  assert.ok(!/LOT_FUNDING_ENABLED/.test(src), "funding is displayed, never switched, from this page");
  for (const sym of ["FUNDING_RULES", "CUPPER_FEE_USD", "PLATFORM_SHARE_PCT", "ROYALTY_SURCHARGE_BPS", "MOQ_KG"]) assert.ok(src.includes(sym), sym);
});

test("the view-as banner and plan chooser are wired into the app chrome for admins only", () => {
  assert.match(read("../src/components/app/AppScaffold.tsx"), /<ViewAsBanner \/>/);
  assert.match(read("../src/components/app/ViewAsBanner.tsx"), /if \(!canSwitch/);
  assert.match(read("../src/components/app/PersonaSwitcher.tsx"), /if \(!canSwitch\) return null/);
  assert.match(read("../src/lib/auth.tsx"), /isAdmin && storedPlan/);
});
