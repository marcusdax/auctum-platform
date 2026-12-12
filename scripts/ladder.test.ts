import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  LADDER_LEVELS, LEVEL_LABEL, LEVEL_MEANS, PARTNER_LOTS, PARTNER_SCORE, PROVEN_LOTS, canAccept, ladderProgress, levelFor, levelIndex, levelNeededToAccept, qcRefusal,
} from "../src/lib/ladder.ts";
import { PASS_SCORE } from "../src/lib/lotRequests.ts";

const sql = readFileSync("supabase/migrations/20261216000000_credential_ladder.sql", "utf8");

test("constants mirror the SQL functions", () => {
  assert.match(sql, /ladder_proven_lots\(\) returns int language sql immutable as \$\$ select 3 \$\$/);
  assert.equal(PROVEN_LOTS, 3);
  assert.match(sql, /ladder_partner_score\(\) returns numeric language sql immutable as \$\$ select 86::numeric \$\$/);
  assert.equal(PARTNER_SCORE, 86);
  assert.match(sql, /ladder_partner_lots\(\) returns int language sql immutable as \$\$ select 1 \$\$/);
  assert.equal(PARTNER_LOTS, 1);
  assert.ok(PARTNER_SCORE > PASS_SCORE, "Partner is above the cupping pass score");
});

test("the Partner score is the top band of the lot funding bonus table", () => {
  const funding = readFileSync("src/lib/lotFunding.ts", "utf8");
  assert.match(funding, /86/);
});

test("the four levels are ordered and labelled", () => {
  assert.deepEqual([...LADDER_LEVELS], ["listed", "qualified", "proven", "partner"]);
  for (const l of LADDER_LEVELS) {
    assert.ok(LEVEL_LABEL[l] && LEVEL_MEANS[l]);
    assert.ok(sql.includes(`'${l}'`), l);
  }
  assert.equal(levelIndex("partner"), 3);
});

test("levelFor follows the SQL ladder_level rules", () => {
  assert.equal(levelFor({ fermentOperatorCurrent: false, cleanLots: 9, partnerLots: 2 }), "listed");
  assert.equal(levelFor({ fermentOperatorCurrent: true, cleanLots: 0, partnerLots: 0 }), "qualified");
  assert.equal(levelFor({ fermentOperatorCurrent: true, cleanLots: 2, partnerLots: 1 }), "qualified");
  assert.equal(levelFor({ fermentOperatorCurrent: true, cleanLots: 3, partnerLots: 0 }), "proven");
  assert.equal(levelFor({ fermentOperatorCurrent: true, cleanLots: 3, partnerLots: 1 }), "partner");
  assert.match(sql, /v_clean >= public\.ladder_proven_lots\(\) and v_partner >= public\.ladder_partner_lots\(\) then return 'partner'/);
  assert.match(sql, /v_clean >= public\.ladder_proven_lots\(\) then return 'proven'/);
});

test("accepting needs Qualified, and De Novo needs Proven", () => {
  assert.equal(levelNeededToAccept("HOUSE"), "qualified");
  assert.equal(levelNeededToAccept("SEMI"), "qualified");
  assert.equal(levelNeededToAccept("DE NOVO"), "proven");
  assert.equal(canAccept("listed", "SEMI"), false);
  assert.equal(canAccept("qualified", "SEMI"), true);
  assert.equal(canAccept("qualified", "DE NOVO"), false);
  assert.equal(canAccept("proven", "DE NOVO"), true);
  assert.equal(canAccept("partner", "DE NOVO"), true);
  assert.match(sql, /'ladder\.accept_lot_request', 'FERMENT_OPERATOR'/);
  assert.match(sql, /'ladder\.accept_de_novo_request', 'LADDER_PROVEN'/);
  assert.match(sql, /'ladder\.partner_status', 'LADDER_PARTNER'/);
});

test("the SQL view defines a clean lot the way the docs say", () => {
  const view = /create or replace view public\.farmer_track_record[\s\S]*?;\r?\n/.exec(sql)![0];
  assert.match(view, /'delivered', 'feedback'/);
  assert.match(view, /approved/);
  assert.match(view, /disputed/);
  assert.match(view, /refund/);
  assert.match(view, /ladder_partner_score\(\)/);
});

test("the two courses issue the two credentials, and only FERMENT_OPERATOR gates", () => {
  assert.match(sql, /'FERMENT_OPERATOR', 'track-g-fermentation-processing', 365, true, 'track'/);
  assert.match(sql, /'BUYER_LITERATE', 'track-f-buyer-literacy', null, false, 'track'/);
  assert.match(sql, /'LADDER_PROVEN'[^\n]*true, 'external'/);
  assert.match(sql, /'LADDER_PARTNER'[^\n]*true, 'external'/);
});

test("QC prerequisite: at least one check and none left failing", () => {
  assert.equal(qcRefusal(null), null);
  assert.equal(qcRefusal({ checks: 0, failing: 0 })?.includes("Sign at least one"), true);
  assert.equal(qcRefusal({ checks: 2, failing: 1 })?.includes("failed"), true);
  assert.equal(qcRefusal({ checks: 2, failing: 0 }), null);
  assert.match(sql, /\(v_qc ->> 'checks'\)::int = 0/);
  assert.match(sql, /\(v_qc ->> 'failing'\)::int > 0/);
});

test("progress to the next level", () => {
  assert.deepEqual(ladderProgress("qualified", 1), { label: "clean lots to Proven", have: 1, need: 3 });
  assert.equal(ladderProgress("qualified", 7)?.have, 3);
  assert.equal(ladderProgress("listed", 0), null);
  assert.equal(ladderProgress("partner", 9), null);
});

test("internal helpers are never executable by clients; only the two client RPCs are", () => {
  for (const fn of ["ladder_level(uuid)", "ladder_sync(uuid)", "ladder_accept_check(uuid, text)", "lot_qc_state(uuid)"]) {
    assert.ok(sql.includes(`revoke all on function public.${fn} from public, anon, authenticated;`), fn);
  }
  assert.ok(sql.includes("revoke all on function public.my_ladder() from public, anon;"));
  assert.ok(sql.includes("grant execute on function public.profile_ladder(uuid) to anon, authenticated;"));
  assert.match(sql, /revoke all on table public\.farmer_track_record from public, anon, authenticated/);
});

test("the ladder never touches a fee, a price or the funding switch", () => {
  assert.doesNotMatch(sql, /app_LOT_FUNDING_ENABLED/);
  assert.doesNotMatch(sql, /fee_bps|price_per_kg_cents\s*=/);
});
