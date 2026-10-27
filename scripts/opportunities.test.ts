import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  DEFAULT_DAYS, FEE_NOTE, MAX_DAYS, MAX_OPEN, MESSAGE_MAX, MIN_LEVELS, NOTE_MAX, daysLeft, farmerCanApply, floorLevel, minLevelAllowed, minLevelChoices, postRefusal, visibleTo,
} from "../src/lib/opportunities.ts";
import { LADDER_LEVELS, canAccept } from "../src/lib/ladder.ts";
import { MOQ_KG, cupperFee } from "../src/lib/lotRequests.ts";

const sql = readFileSync("supabase/migrations/20261217000000_opportunity_board.sql", "utf8");
const ok = { protocolVersionId: "pv", tier: "SEMI" as const, kg: 700, roastTarget: "light and bright", minLevel: "qualified" as const, days: 14 };

test("constants mirror the SQL", () => {
  assert.match(sql, /opportunity_max_open\(\) returns int language sql immutable as \$\$ select 5 \$\$/);
  assert.equal(MAX_OPEN, 5);
  assert.match(sql, /opportunity_max_days\(\) returns int language sql immutable as \$\$ select 30 \$\$/);
  assert.equal(MAX_DAYS, 30);
  assert.ok(DEFAULT_DAYS <= MAX_DAYS);
  assert.match(sql, new RegExp(`char_length\\(note\\) <= ${NOTE_MAX}`));
  assert.match(sql, new RegExp(`char_length\\(message\\) <= ${MESSAGE_MAX}`));
});

test("the minimum levels are the ladder levels above Listed", () => {
  assert.deepEqual([...MIN_LEVELS], LADDER_LEVELS.slice(1));
  for (const m of MIN_LEVELS) assert.ok(sql.includes(`'${m}'`), m);
});

test("the floor level is the accept gate for the tier, in TS and in SQL", () => {
  assert.equal(floorLevel("HOUSE"), "qualified");
  assert.equal(floorLevel("SEMI"), "qualified");
  assert.equal(floorLevel("DE NOVO"), "proven");
  assert.match(sql, /opportunity_floor_level\(p_tier text\)[\s\S]*?'DE NOVO'[\s\S]*?'proven'[\s\S]*?'qualified'/);
  assert.deepEqual(minLevelChoices("SEMI"), ["qualified", "proven", "partner"]);
  assert.deepEqual(minLevelChoices("DE NOVO"), ["proven", "partner"]);
  assert.equal(minLevelAllowed("DE NOVO", "qualified"), false);
});

test("a post is refused for the same reasons SQL refuses it", () => {
  assert.equal(postRefusal(ok), null);
  assert.match(postRefusal({ ...ok, protocolVersionId: null }) ?? "", /protocol version/);
  assert.match(postRefusal({ ...ok, kg: MOQ_KG.SEMI - 1 }) ?? "", /minimum for a SEMI lot is 600/);
  assert.match(postRefusal({ ...ok, kg: 100001 }) ?? "", /more than any one slot/);
  assert.match(postRefusal({ ...ok, roastTarget: "ab" }) ?? "", /roast target/);
  assert.match(postRefusal({ ...ok, tier: "DE NOVO", minLevel: "qualified" }) ?? "", /needs at least Proven level/);
  assert.match(postRefusal({ ...ok, days: 0 }) ?? "", /1 to 30 days/);
  assert.match(postRefusal({ ...ok, days: 31 }) ?? "", /1 to 30 days/);
  for (const m of [
    "the minimum for a % lot is % kg", "describe the roast target in a few words", "that is more than any one slot", "choose one of your own protocol versions",
    "a % lot needs at least % level, the same as accepting a request", "an opportunity stays open for 1 to % days",
    "you have % open opportunities; close or fill one before posting another", "opportunities are posted by roasters",
  ]) assert.ok(sql.includes(m), m);
});

test("farmers see and apply only at their level", () => {
  assert.equal(visibleTo("listed", "qualified"), false);
  assert.equal(visibleTo("qualified", "qualified"), true);
  assert.equal(visibleTo("qualified", "proven"), false);
  assert.equal(visibleTo("partner", "proven"), true);
  assert.equal(farmerCanApply("qualified", "qualified", "SEMI"), true);
  assert.equal(farmerCanApply("qualified", "qualified", "DE NOVO"), false, "the tier gate still applies");
  assert.equal(farmerCanApply("proven", "partner", "SEMI"), false);
  assert.equal(farmerCanApply("listed", "qualified", "HOUSE"), false);
  for (const lvl of LADDER_LEVELS) assert.equal(farmerCanApply(lvl, "qualified", "SEMI"), canAccept(lvl, "SEMI"));
});

test("selecting an applicant creates an ordinary lot request and does not bypass accept", () => {
  assert.match(sql, /lot_request_insert\(/);
  assert.match(sql, /select_opportunity_applicant[\s\S]*?lot_request_insert\([\s\S]*?\)/);
  assert.ok(!/update public\.custom_lots[\s\S]{0,80}stage/i.test(sql.slice(sql.indexOf("select_opportunity_applicant"))), "never moves a lot past requested");
  assert.match(sql, /no longer meets the level/);
});

test("no boosts and no ranking: nothing in the schema or the RPCs scores or promotes", () => {
  const code = sql.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n").replace(/ladder_rank|v_rank|opportunity_floor_level/g, "");
  assert.ok(!/(boost|promot|sponsor|priority|featured|rank|score|weight)/i.test(code), "no boost or ranking column or term");
  assert.match(sql, /order by o\.created_at desc/);
  assert.match(sql, /order by x\.created_at, x\.id/);
  assert.match(FEE_NOTE, /Nothing here can be boosted/);
  assert.match(FEE_NOTE, /Farmer OSP/);
  assert.match(FEE_NOTE, /\$900/);
  assert.match(FEE_NOTE, /1\.5% Ledger & Escrow Fee/);
  assert.match(FEE_NOTE, /\$3\/lb/);
});

test("fees are unchanged: the cupper fee is shown from the existing rule", () => {
  assert.deepEqual([cupperFee("SEMI").total, cupperFee("SEMI").platformPct], [75, 20]);
  assert.deepEqual([cupperFee("DE NOVO").total, cupperFee("DE NOVO").platformPct], [300, 20]);
  assert.ok(!/fee_pct|platform_pct\s*:?=\s*\d/i.test(sql.replace(/'platformPct'/g, "")), "this migration sets no fee of its own");
});

test("grants: tables closed to clients, helpers internal, RPCs signed-in only", () => {
  assert.match(sql, /revoke all on table public\.lot_opportunities, public\.lot_opportunity_applications from public, anon, authenticated/);
  assert.match(sql, /alter table public\.lot_opportunities enable row level security/);
  assert.match(sql, /alter table public\.lot_opportunity_applications enable row level security/);
  assert.match(sql, /revoke all on function public\.opportunity_max_open\(\), public\.opportunity_max_days\(\), public\.ladder_rank\(text\), public\.opportunity_floor_level\(text\) from public, anon, authenticated/);
  assert.match(sql, /revoke all on function public\.opportunity_can_apply\(uuid, public\.lot_opportunities\) from public, anon, authenticated/);
  for (const f of ["post_lot_opportunity", "close_lot_opportunity", "apply_to_opportunity", "withdraw_opportunity_application", "select_opportunity_applicant", "opportunity_board"]) {
    assert.match(sql, new RegExp(`grant execute on function public\\.${f}\\([^)]*\\) to authenticated`), f);
  }
});

test("a countdown never goes below zero", () => {
  const now = Date.parse("2026-10-27T00:00:00Z");
  assert.equal(daysLeft("2026-10-30T00:00:00Z", now), 3);
  assert.equal(daysLeft("2026-10-26T00:00:00Z", now), 0);
});
