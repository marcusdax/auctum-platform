import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { businessIdFor, canSwitchPersona, isViewingAs, parseTier, resolvePersona, visibleToViewer } from "../src/lib/persona.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const m1 = read("supabase/migrations/20261204000000_identity_demo_flags_tenant_rls.sql");
const m2 = read("supabase/migrations/20261205000000_admin_purge_demo.sql");
const m3 = read("supabase/migrations/20261206000000_public_write_tightening.sql");

test("member persona comes from the account; ?tier= is ignored", () => {
  assert.equal(resolvePersona({ signedIn: true, isAdmin: false, accountPersona: "shop", urlTier: "farmer" }), "shop");
  assert.equal(resolvePersona({ signedIn: true, isAdmin: false, accountPersona: "roaster", urlTier: null }), "roaster");
  assert.equal(resolvePersona({ signedIn: true, isAdmin: false, accountPersona: null, urlTier: "shop" }), "farmer");
});

test("admins can view as any persona; default is their own", () => {
  assert.equal(resolvePersona({ signedIn: true, isAdmin: true, accountPersona: "shop", urlTier: "roaster" }), "roaster");
  assert.equal(resolvePersona({ signedIn: true, isAdmin: true, accountPersona: "shop", urlTier: null }), "shop");
  assert.equal(resolvePersona({ signedIn: true, isAdmin: true, accountPersona: "shop", urlTier: "bogus" }), "shop");
  assert.ok(isViewingAs({ signedIn: true, isAdmin: true, accountPersona: "shop", urlTier: "farmer" }));
  assert.ok(!isViewingAs({ signedIn: true, isAdmin: true, accountPersona: "shop", urlTier: "shop" }));
  assert.ok(!isViewingAs({ signedIn: true, isAdmin: false, accountPersona: "shop", urlTier: "farmer" }));
});

test("signed out: preview via ?tier=, default farmer; nobody but admins gets a switcher", () => {
  assert.equal(resolvePersona({ signedIn: false, isAdmin: false, accountPersona: null, urlTier: "consumer" }), "consumer");
  assert.equal(resolvePersona({ signedIn: false, isAdmin: false, accountPersona: null, urlTier: null }), "farmer");
  assert.equal(canSwitchPersona({ signedIn: false, isAdmin: false }), false);
  assert.equal(canSwitchPersona({ signedIn: true, isAdmin: false }), false);
  assert.equal(canSwitchPersona({ signedIn: true, isAdmin: true }), true);
  assert.equal(parseTier("ROASTER"), null);
});

test("demo filter hides is_demo rows from non-admins only", () => {
  const rows = [{ id: 1, is_demo: true }, { id: 2, is_demo: false }, { id: 3 }];
  assert.deepEqual(visibleToViewer(rows, false).map((r) => r.id), [2, 3]);
  assert.deepEqual(visibleToViewer(rows, true).map((r) => r.id), [1, 2, 3]);
});

test("business writes never target a sample id for a signed-in member", () => {
  assert.equal(businessIdFor({ signedIn: true, profileId: "me", sampleId: "seed" }), "me");
  assert.equal(businessIdFor({ signedIn: true, profileId: null, sampleId: "seed" }), null);
  assert.equal(businessIdFor({ signedIn: false, profileId: null, sampleId: "seed" }), "seed");
});

test("persona switchers render only for admins; no ?tier= links in app pages", () => {
  assert.match(read("src/components/app/PersonaSwitcher.tsx"), /if \(!canSwitch\) return null/);
  assert.match(read("src/components/primitives/chrome.tsx"), /canSwitch &&/);
  assert.match(read("src/components/primitives/data.ts"), /export \{ usePersona \} from "@\/components\/app\/persona"/);
  for (const f of ["src/pages/Feed.tsx", "src/pages/AppHome.tsx", "src/pages/Account.tsx"]) assert.doesNotMatch(read(f), /\?tier=/, f);
});

test("seed business ids are no longer written by member tools", () => {
  assert.doesNotMatch(read("src/lib/copartner/tools.ts"), /shop_id: SHOP_ID/);
  assert.doesNotMatch(read("src/components/oss/FarmerOps.tsx"), /owner_id: FARMER_HIEU|\?\? FARMER_HIEU/);
});

test("migration 1: is_demo flags, demo hiding, DEMOAFF1 paused, tenant RLS", () => {
  assert.match(m1, /add column if not exists is_demo/);
  assert.match(m1, /as restrictive for select/);
  assert.match(m1, /code = 'DEMOAFF1'/);
  assert.match(m1, /account_id = auth\.uid\(\) or \(account_id is null and public\.is_platform_admin\(\)\)/);
  assert.doesNotMatch(m1, /account_id is null\) or \(account_id = auth\.uid/i);
  assert.match(m1, /not p\.is_demo or public\.is_platform_admin\(\)/);
});

test("migration 2: purge is admin-gated, confirmed, and never touches transparency_log", () => {
  assert.match(m2, /admin_guard\(\)/);
  assert.match(m2, /'DELETE DEMO DATA'/);
  assert.doesNotMatch(m2, /(delete from|update)\s+(public\.)?transparency_log/i);
  assert.match(m2, /tg_table_name not in \('transparency_log', 'tree_heads'\)/);
  assert.match(m2, /revoke all on function public\.admin_purge_demo\(text\) from public, anon/);
});

test("migration 3: no open with-check-true writes remain", () => {
  assert.doesNotMatch(m3, /with check \(true\)/i);
  assert.equal((m3.match(/to authenticated/g) ?? []).length, 9);
});

test("migration 4: orders are private; spaces_read membership fixed", () => {
  const m4 = read("supabase/migrations/20261207000000_orders_read_privacy.sql");
  assert.match(m4, /drop policy if exists "own orders read"/);
  assert.match(m4, /buyer_id = public\.auth_profile_id\(\)/);
  assert.match(m4, /l\.seller_id = public\.auth_profile_id\(\)/);
  assert.match(m4, /m\.space_id = spaces\.id/);
  assert.doesNotMatch(m4.replace(/--.*$/gm, ""), /m\.space_id = m\.id/);
});
