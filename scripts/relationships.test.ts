import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLANS, FOUNDRY_FEATURES } from "../src/lib/plans.ts";
import {
  DIRECTORY_MIN_QUERY, ENDED_STATUSES, EVIDENCE_MAX, EVIDENCE_MIN, FEATURE_DE_NOVO, FEATURE_RELATIONSHIPS, LIVE_STATUSES, MAX_PENDING_INVITES, MESSAGE_MAX, PLAN_MESSAGE, REASON_MAX, STATUS_LABEL,
  acceptRefusal, canAuthorDeNovo, canUseRelationships, directRequestRefusal, evidenceRefusal, groupRelationships, inviteRefusal, isPlanError, nextStep, openRequestPlanRefusal, relationshipError,
  type RelationshipItem, type RelationshipStatus,
} from "../src/lib/relationships.ts";

const sql = readFileSync("supabase/migrations/20261215000000_verified_relationships.sql", "utf8");
const src = (p: string) => readFileSync(p, "utf8");
const yes = () => true;
const no = () => false;
const only = (...f: string[]) => (x: string) => f.includes(x);

const item = (o: Partial<RelationshipItem>): RelationshipItem => ({
  id: "r1", status: "invited", role: "roaster", counterpartId: "c1", counterpart: "Finca Alta", initiatedByMe: true, turn: "them", message: null, verifiedAt: null, evidence: null,
  endedAt: null, endedReason: null, endedByMe: null, createdAt: "2026-12-15T00:00:00Z", updatedAt: "2026-12-15T00:00:00Z", ...o,
});

test("statuses mirror the SQL check and the live/ended split", () => {
  const all: RelationshipStatus[] = [...LIVE_STATUSES, ...ENDED_STATUSES];
  assert.deepEqual(all, ["invited", "confirmed", "verified", "declined", "withdrawn", "revoked"]);
  for (const s of all) {
    assert.ok(sql.includes(`'${s}'`), s);
    assert.ok(STATUS_LABEL[s]);
  }
  assert.match(sql, /relationships_one_live_pair[\s\S]*status in \('invited', 'confirmed', 'verified'\)/);
});

test("limits mirror the SQL", () => {
  assert.match(sql, /left\(nullif\(btrim\(coalesce\(p_message, ''\)\), ''\), 300\)/);
  assert.equal(MESSAGE_MAX, 300);
  assert.equal(REASON_MAX, 300);
  assert.match(sql, /left\(nullif\(btrim\(coalesce\(p_evidence, ''\)\), ''\), 500\)/);
  assert.equal(EVIDENCE_MAX, 500);
  assert.match(sql, /length\(v_ev\) < 5/);
  assert.equal(EVIDENCE_MIN, 5);
  assert.match(sql, /char_length\(v_q\) < 3/);
  assert.equal(DIRECTORY_MIN_QUERY, 3);
  assert.match(sql, />= 20/);
  assert.equal(MAX_PENDING_INVITES, 20);
});

test("the plan refusal copy is the SQL copy, word for word", () => {
  assert.ok(sql.includes(PLAN_MESSAGE.relationships));
  assert.ok(sql.includes(PLAN_MESSAGE.deNovo));
});

test("feature keys: Business, Founding and Scale carry them; Pro, free and farmers do not", () => {
  assert.equal(FEATURE_RELATIONSHIPS, "foundry:verified-relationships");
  assert.equal(FEATURE_DE_NOVO, "foundry:de-novo");
  assert.deepEqual(Object.values(FOUNDRY_FEATURES).sort(), [FEATURE_DE_NOVO, FEATURE_RELATIONSHIPS].sort());
  for (const code of ["roaster_business", "roaster_founding", "roaster_scale"]) {
    const p = PLANS.find((x) => x.code === code)!;
    assert.ok(p.features.includes(FEATURE_RELATIONSHIPS) && p.features.includes(FEATURE_DE_NOVO), code);
  }
  for (const p of PLANS.filter((x) => x.code === "roaster_pro" || x.persona_tier === "farmer")) {
    assert.ok(!p.features.includes(FEATURE_RELATIONSHIPS) && !p.features.includes(FEATURE_DE_NOVO), p.code);
  }
  assert.equal(PLANS.find((p) => p.code === "roaster_business")!.amount_cents, 19900);
  // the SQL checks the same keys, and the generated seed carries them
  assert.ok(sql.includes(`'${FEATURE_RELATIONSHIPS}'`) && sql.includes(`'${FEATURE_DE_NOVO}'`));
  assert.ok(src("supabase/migrations/20261119000000_plan_catalog.sql").includes(FEATURE_RELATIONSHIPS));
  assert.ok(src("supabase/migrations/20261021000000_auth_billing.sql").includes(FEATURE_DE_NOVO));
});

test("plan rules: farmers always free; roasters need the feature; other personas are out", () => {
  assert.equal(canUseRelationships("farmer", no), true);
  assert.equal(canUseRelationships("roaster", no), false);
  assert.equal(canUseRelationships("roaster", only(FEATURE_RELATIONSHIPS)), true);
  assert.equal(canUseRelationships("cupper", yes), false);
  assert.equal(canUseRelationships(null, yes), false);
  assert.equal(canAuthorDeNovo("farmer", no), true);
  assert.equal(canAuthorDeNovo("roaster", no), false);
  assert.equal(canAuthorDeNovo("roaster", only(FEATURE_DE_NOVO)), true);
  assert.equal(openRequestPlanRefusal("DE NOVO", no), PLAN_MESSAGE.deNovo);
  assert.equal(openRequestPlanRefusal("SEMI", no), null);
  assert.equal(openRequestPlanRefusal("HOUSE", no), null);
  assert.equal(openRequestPlanRefusal("DE NOVO", yes), null);
});

test("invite refusals", () => {
  const base = { persona: "farmer", can: no, counterpart: "x", message: "", pending: 0 };
  assert.equal(inviteRefusal(base), null);
  assert.equal(inviteRefusal({ ...base, counterpart: null }), "Choose a roaster to invite.");
  assert.equal(inviteRefusal({ ...base, persona: "roaster", can: only(FEATURE_RELATIONSHIPS), counterpart: null }), "Choose a farmer to invite.");
  assert.equal(inviteRefusal({ ...base, persona: "roaster" }), PLAN_MESSAGE.relationships);
  assert.equal(inviteRefusal({ ...base, persona: "cupper" }), "Relationships are between a farmer and a roaster.");
  assert.match(inviteRefusal({ ...base, message: "x".repeat(MESSAGE_MAX + 1) })!, /under 300/);
  assert.match(inviteRefusal({ ...base, pending: MAX_PENDING_INVITES })!, /Withdraw one/);
});

test("accepting is gated for a roaster on a lower plan, never for a farmer", () => {
  assert.equal(acceptRefusal("farmer", no), null);
  assert.equal(acceptRefusal("roaster", no), PLAN_MESSAGE.relationships);
  assert.equal(acceptRefusal("roaster", yes), null);
});

test("evidence is required and bounded", () => {
  assert.ok(evidenceRefusal("   "));
  assert.ok(evidenceRefusal("abcd"));
  assert.equal(evidenceRefusal("INV-204"), null);
  assert.ok(evidenceRefusal("x".repeat(EVIDENCE_MAX + 1)));
});

test("a direct request needs a roaster on the plan, a verified pair, and the De Novo feature for a De Novo lot", () => {
  const ok = { status: "verified" as const, persona: "roaster", can: yes, tier: "SEMI" as const };
  assert.equal(directRequestRefusal(ok), null);
  assert.equal(directRequestRefusal({ ...ok, persona: "farmer" }), "Direct requests are for roasters.");
  assert.equal(directRequestRefusal({ ...ok, can: no }), PLAN_MESSAGE.relationships);
  for (const s of ["invited", "confirmed", "revoked", null] as const) assert.equal(directRequestRefusal({ ...ok, status: s }), "A direct request needs a verified relationship.");
  assert.equal(directRequestRefusal({ ...ok, tier: "DE NOVO", can: only(FEATURE_RELATIONSHIPS) }), PLAN_MESSAGE.deNovo);
  assert.equal(directRequestRefusal({ ...ok, tier: "DE NOVO" }), null);
});

test("next-step copy says what happens next, per status and side", () => {
  assert.match(nextStep(item({ status: "invited", turn: "you", counterpart: "Ana" })), /Accept to confirm/);
  assert.match(nextStep(item({ status: "invited", turn: "them", counterpart: "Ana" })), /Waiting for Ana/);
  assert.match(nextStep(item({ status: "confirmed" })), /AUCTUM admin/);
  assert.match(nextStep(item({ status: "verified", role: "roaster" })), /direct lot request/);
  assert.match(nextStep(item({ status: "verified", role: "farmer" })), /can send you direct lot requests/);
  assert.equal(nextStep(item({ status: "declined", endedByMe: true })), "You declined this invitation.");
  assert.match(nextStep(item({ status: "withdrawn", endedByMe: false, counterpart: "Ana" })), /Ana withdrew/);
  assert.equal(nextStep(item({ status: "revoked", endedByMe: true })), "You ended this relationship.");
});

test("grouping puts what needs you first and keeps ended apart", () => {
  const g = groupRelationships([
    item({ id: "a", status: "invited", turn: "you", initiatedByMe: false }),
    item({ id: "b", status: "invited", turn: "them" }),
    item({ id: "c", status: "confirmed", turn: "admin" }),
    item({ id: "d", status: "verified", turn: null }),
    item({ id: "e", status: "revoked", turn: null }),
    item({ id: "f", status: "declined", turn: null }),
  ]);
  assert.deepEqual(g.needsYou.map((i) => i.id), ["a"]);
  assert.deepEqual(g.waiting.map((i) => i.id), ["b", "c"]);
  assert.deepEqual(g.verified.map((i) => i.id), ["d"]);
  assert.deepEqual(g.ended.map((i) => i.id), ["e", "f"]);
});

test("errors: a missing function reads as not switched on; the plan gate is recognised", () => {
  assert.match(relationshipError({ message: "Could not find the function public.relationships_mine in the schema cache" }), /not switched on/);
  assert.equal(relationshipError({ message: "boom" }), "boom");
  assert.equal(relationshipError(null), "Something went wrong. Try again.");
  assert.equal(isPlanError(PLAN_MESSAGE.deNovo), true);
  assert.equal(isPlanError("nope"), false);
});

/* ---------------------------------------------------------------- SQL guards */

test("SQL: both sides confirm and an admin verifies; evidence is stored only on verify", () => {
  for (const c of ["relationships_two_parties", "relationships_inviter_confirmed", "relationships_both_confirmed", "relationships_verified_shape", "relationships_ended_shape"]) assert.ok(sql.includes(c), c);
  assert.match(sql, /verify_relationship[\s\S]*is_platform_admin\(\)/);
  assert.match(sql, /relationships_one_live_pair/);
});

test("SQL: relationship events are append-only for UPDATE and RLS limits reads to the parties and admins", () => {
  assert.match(sql, /relationship_events_no_update/);
  assert.match(sql, /before update on public\.relationship_events/);
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /revoke (insert, update, delete|all)[^;]*farmer_roaster_relationships[^;]*from (public, )?anon, authenticated|revoke insert, update, delete[^;]*farmer_roaster_relationships/);
});

test("SQL: every internal helper is revoked from public, anon and authenticated; only the badge RPC is open to anon", () => {
  for (const fn of ["relationship_event", "relationship_plan_error", "lot_request_insert", "protocol_version_denovo_gate", "relationship_events_no_update"]) {
    assert.match(sql, new RegExp(`revoke all on function public\\.${fn}\\([^)]*\\) from public, anon, authenticated`), fn);
  }
  const anonGrants = [...sql.matchAll(/grant execute on function public\.(\w+)\([^)]*\) to [^;]*anon/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(anonGrants)], ["profile_verified_relationships"]);
  for (const fn of ["relationships_mine", "invite_relationship", "respond_relationship", "withdraw_relationship", "revoke_relationship", "verify_relationship", "direct_request_partners", "request_custom_lot_direct", "relationship_directory", "relationships_admin_queue"]) {
    assert.match(sql, new RegExp(`revoke all on function public\\.${fn}\\([^)]*\\) from public, anon`), `${fn} not open to anon`);
  }
});

test("SQL: a relationship buys no price change and the ledger leaf never names the pair", () => {
  const insert = /create or replace function public\.lot_request_insert[\s\S]*?\n\$\$;/.exec(sql)![0];
  assert.ok(!/discount|waive|rebate/i.test(insert), "no discount of any kind");
  // the fee and platform share come from the same functions with or without a relationship: p_rel never reaches them
  assert.match(insert, /public\.lot_request_cupper_fee\(v_tier\), public\.lot_request_platform_pct\(\), p_rel, p_rel is not null/);
  assert.match(sql, /'direct request · verified relationship'/);
  const leaf = /custom_lot_leaf\([^)]*\)/.exec(insert)![0];
  assert.ok(!/name|email|display/i.test(leaf));
});

test("SQL: De Novo authoring is gated by a trigger, and leaving is never gated", () => {
  assert.match(sql, /create trigger protocol_versions_denovo_gate\s+before insert on public\.protocol_versions/i);
  const w = /create or replace function public\.withdraw_relationship[\s\S]*?\$\$;/.exec(sql)![0];
  const r = /create or replace function public\.revoke_relationship[\s\S]*?\$\$;/.exec(sql)![0];
  assert.ok(!/plan_error|account_has_feature/.test(w + r));
  const respond = /create or replace function public\.respond_relationship[\s\S]*?\$\$;/.exec(sql)![0];
  assert.match(respond, /account_has_feature|plan_error/);
});

test("SQL: the request board carries direct and verifiedRelationship, direct first", () => {
  assert.match(sql, /'direct', /);
  assert.match(sql, /'verifiedRelationship'/);
  assert.match(sql, /order by [a-z.]*direct_request desc, [a-z.]*created_at desc/);
});

/* ---------------------------------------------------------------- screens */

test("screens: RELATIONSHIPS tab, profile badge, lot-card marks, De Novo prompt", () => {
  const market = src("src/pages/Market.tsx");
  assert.match(market, /\["partners", "RELATIONSHIPS"\]/);
  assert.match(market, /tab === "partners" && <RelationshipsBoard/);
  assert.ok(!/PUBLIC_MARKET_TABS[^\n]*partners/.test(src("src/lib/gate.ts")), "partners is a signed-in tab");
  assert.match(src("src/pages/Profile.tsx"), /<ProfileVerifiedPartners profileId=\{profile\.id\}/);
  const lots = src("src/components/foundry/LotRequests.tsx");
  assert.match(lots, /lot\.verifiedRelationship && <VerifiedBadge/);
  assert.match(lots, /lot\.direct && /);
  assert.match(lots, /<DirectRequestForm/);
  assert.match(lots, /openRequestPlanRefusal\(tier, can\)/);
  const foundry = src("src/components/foundry/FlavorFoundry.tsx");
  assert.match(foundry, /canAuthorDeNovo\(entitlements\.persona, can\)/);
  assert.match(foundry, /Paywall feature=\{FEATURE_DE_NOVO\}/);
});

test("screens: the relationships panel is phone-friendly and never shows prices that differ by relationship", () => {
  const panel = src("src/components/foundry/Relationships.tsx");
  assert.match(panel, /w-full sm:w-auto/);
  assert.match(panel, /flex-col gap-2 sm:flex-row/);
  assert.match(panel, /relationships-empty/);
  assert.match(panel, /relationships-upgrade/);
  assert.match(panel, /same on every lot/);
  assert.ok(!/discount|cheaper|lower fee/i.test(panel));
});
