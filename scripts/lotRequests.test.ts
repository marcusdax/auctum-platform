import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CUPPER_FEE_USD, DESIGN_FEE_CREDITABLE_PCT, DESIGN_FEE_USD, ESCROW_FEE_PCT, FLOOR_PER_KG_USD, LOT_STAGES, VALUE_SHARE_FARMER_PCT, VALUE_SHARE_PLATFORM_PCT, VALUE_SHARE_ROASTER_PCT,
  advanceButtonVisible, MAX_KG, MOQ_KG, PANEL_MIN, PASS_SCORE, PLATFORM_SHARE_PCT, STAGE_ACTOR, approvalsNeeded, cupperFee, cuppingState, independenceRefusal,
  isClosed, lotRequestError, lotRequestQuote, lotTier, moveRefusal, nextAction, nextStage, ospRefusal, requestRefusal, requiredCredential, scoreApproves, slotAfterBooking, slotRefusal, stageIndex, valueShare,
} from "../src/lib/lotRequests.ts";
import { TIERS } from "../src/lib/foundry.ts";

const sql = readFileSync("supabase/migrations/20261212000000_lot_requests.sql", "utf8");
const quoteSql = readFileSync("supabase/migrations/20261221000000_lot_request_osp_quote.sql", "utf8");

test("the eight stages match the SQL stage order and the stage check", () => {
  const arr = /array\['requested'[^\]]*\]/.exec(sql)![0];
  assert.deepEqual([...arr.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]), [...LOT_STAGES]);
  for (const s of [...LOT_STAGES, "declined", "cancelled"]) assert.ok(sql.includes(`'${s}'`), s);
  assert.deepEqual([...LOT_STAGES], ["requested", "accepted", "scheduled", "fermenting", "qc_cupping", "shipped", "delivered", "feedback"]);
});

test("constants mirror the SQL functions", () => {
  assert.match(sql, /when 'HOUSE' then 300 when 'SEMI' then 600 when 'DE NOVO' then 600/);
  assert.deepEqual(MOQ_KG, { HOUSE: 300, SEMI: 600, "DE NOVO": 600 });
  for (const t of ["HOUSE", "SEMI", "DE NOVO"] as const) assert.equal(MOQ_KG[t], TIERS[t].moqKg);
  assert.match(sql, /when 'DE NOVO' then 300 else 75 end/);
  assert.equal(CUPPER_FEE_USD["DE NOVO"], 300);
  assert.equal(CUPPER_FEE_USD.SEMI, 75);
  assert.match(sql, /lot_request_platform_pct\(\) returns int language sql immutable as \$\$ select 20 \$\$/);
  assert.equal(PLATFORM_SHARE_PCT, 20);
  assert.match(sql, /lot_request_pass_score\(\) returns numeric language sql immutable as \$\$ select 80::numeric/);
  assert.equal(PASS_SCORE, 80);
  assert.match(sql, /lot_request_panel_min\(\) returns int language sql immutable as \$\$ select 3 \$\$/);
  assert.equal(PANEL_MIN, 3);
  assert.match(sql, /p_kg > 100000/);
  assert.equal(MAX_KG, 100000);
});

test("the gate uses the education credentials and gated actions", () => {
  assert.match(sql, /foundry\.lot_cupping_panel', 'CUPPER_PANEL', true/);
  assert.match(sql, /cupping\.independent_standard_check/);
  assert.equal(requiredCredential("DE NOVO"), "CUPPER_PANEL");
  assert.equal(requiredCredential("HOUSE"), "CUPPER_TIER_2");
  assert.equal(requiredCredential("SEMI"), "CUPPER_TIER_2");
  assert.equal(approvalsNeeded("SEMI"), 1);
  assert.equal(approvalsNeeded("DE NOVO"), 3);
});

test("no money moves: the migration has no payment, escrow or ledger writes", () => {
  assert.doesNotMatch(sql, /fee_ledger|payments|payouts|escrow\b.*insert|insert into (public\.)?(payments|fee_ledger|payouts)/i);
});

test("no money moves: the OSP/quote migration has no payment, escrow or ledger writes either", () => {
  assert.doesNotMatch(quoteSql, /insert into (public\.)?(payments|fee_ledger|payouts)/i);
});

test("the upfront quote mirrors lot_request_quote: OSP + Design & Protocol Fee + Cupper Fee + Ledger & Escrow Fee", () => {
  assert.match(quoteSql, /select 900::numeric/);
  assert.equal(DESIGN_FEE_USD, 900);
  assert.match(quoteSql, /select 50 \$\$/);
  assert.equal(DESIGN_FEE_CREDITABLE_PCT, 50);
  assert.match(quoteSql, /select 1\.5::numeric/);
  assert.equal(ESCROW_FEE_PCT, 1.5);
  assert.match(quoteSql, /ceil\(300 \* 2\.204623\)::numeric \/ 100/);
  assert.equal(FLOOR_PER_KG_USD, Math.ceil(300 * 2.204623) / 100);

  // the pasted worked example: HOUSE 300 kg at $8.00/kg OSP
  const house = lotRequestQuote("HOUSE", 300, 8);
  assert.equal(house.ospTotal, 2400);
  assert.equal(house.cupperFee, 75);
  assert.equal(house.escrowFee, 36);
  assert.equal(house.totalUpfrontQuote, 3411);
  assert.equal(house.auctumCollectsUpfront, 1011);
  assert.equal(house.farmerReceives, 2400);
  assert.ok(house.floorOk);

  // SEMI 600 kg at $8.00/kg OSP
  const semi = lotRequestQuote("SEMI", 600, 8);
  assert.equal(semi.ospTotal, 4800);
  assert.equal(semi.escrowFee, 72);
  assert.equal(semi.totalUpfrontQuote, 5847);
  assert.equal(semi.auctumCollectsUpfront, 1047);
  assert.equal(semi.farmerReceives, 4800);

  assert.equal(ospRefusal(8), null);
  assert.match(ospRefusal(1)!, /True Price Floor/);
  assert.match(ospRefusal(0)!, /Enter the farmer OSP/);
});

test("the post-sale Value Share mirrors lot_request_value_share: AUCTUM 15% of gross profit, 60/40 farmer/roaster on the rest", () => {
  assert.equal(VALUE_SHARE_PLATFORM_PCT, 15);
  assert.equal(VALUE_SHARE_FARMER_PCT, 60);
  assert.equal(VALUE_SHARE_ROASTER_PCT, 40);
  // the pasted worked example: 300 kg lot, roaster sells at $35/lb
  const v = valueShare(18515, 4000, 2400);
  assert.equal(v.grossProfit, 12115);
  assert.equal(v.platformShare, 1817.25);
  assert.equal(v.farmerShare, 6178.65);
  assert.equal(v.roasterShare, 4119.1);
  assert.equal(v.farmerTotal, 8578.65);
  assert.equal(v.roasterTotal, 8119.1);
});

test("the cupper fee disclosure splits the 20% share", () => {
  assert.deepEqual(cupperFee("SEMI"), { total: 75, platform: 15, cupper: 60, platformPct: 20 });
  assert.deepEqual(cupperFee("DE NOVO"), { total: 300, platform: 60, cupper: 240, platformPct: 20 });
});

test("stages step forward one at a time; closed requests have no next stage", () => {
  assert.equal(nextStage("requested"), "accepted");
  assert.equal(nextStage("delivered"), "feedback");
  assert.equal(nextStage("feedback"), null);
  assert.equal(nextStage("declined"), null);
  assert.ok(isClosed("cancelled"));
  assert.equal(stageIndex("qc_cupping"), 4);
  assert.equal(lotTier(null), "SEMI");
  assert.equal(lotTier("HOUSE"), "HOUSE");
});

test("request form: protocol, farmer, MOQ by tier, roast target", () => {
  const ok = { kg: 600, tier: "SEMI" as const, roastTarget: "light, floral", farmerId: "f", protocolVersionId: "p" };
  assert.equal(requestRefusal(ok), null);
  assert.match(requestRefusal({ ...ok, protocolVersionId: null })!, /protocol/);
  assert.match(requestRefusal({ ...ok, farmerId: null })!, /farmer/);
  assert.match(requestRefusal({ ...ok, kg: 0 })!, /kilograms/);
  assert.match(requestRefusal({ ...ok, kg: 599 })!, /600 kg/);
  assert.equal(requestRefusal({ ...ok, tier: "HOUSE", kg: 300 }), null);
  assert.match(requestRefusal({ ...ok, tier: "HOUSE", kg: 299 })!, /300 kg/);
  assert.match(requestRefusal({ ...ok, roastTarget: " x " })!, /roast target/);
  assert.match(requestRefusal({ ...ok, kg: 100001 })!, /any one slot/);
});

test("accept books a slot: room, status and partial booking", () => {
  const open = { id: "s", status: "open", ends_on: "2026-12-06", capacity_kg: 1000, booked_kg: 0 };
  assert.equal(slotRefusal(open, 700, "2026-11-01"), null);
  assert.match(slotRefusal(undefined, 700, "2026-11-01")!, /own lab slots/);
  assert.match(slotRefusal({ ...open, booked_kg: 400 }, 700, "2026-11-01")!, /600 kg free/);
  assert.match(slotRefusal({ ...open, status: "held" }, 100, "2026-11-01")!, /not open/);
  assert.match(slotRefusal(open, 100, "2026-12-07")!, /not open/);
  assert.deepEqual(slotAfterBooking(open, 700), { booked_kg: 700, status: "open" });
  assert.deepEqual(slotAfterBooking({ ...open, booked_kg: 300 }, 700), { booked_kg: 1000, status: "booked" });
});

test("cupping gate: one approval for House and Semi, three panel seats for De Novo, a fail closes the round", () => {
  assert.deepEqual(cuppingState("SEMI", 1, []), { round: 1, need: 1, approved: 0, failed: 0, passed: false, open: true });
  assert.equal(cuppingState("SEMI", 1, [{ round: 1, approved: true }]).passed, true);
  assert.equal(cuppingState("SEMI", 2, [{ round: 1, approved: true }]).passed, false);
  const s = cuppingState("DE NOVO", 1, [{ round: 1, approved: true }, { round: 1, approved: true }]);
  assert.equal(s.passed, false);
  assert.equal(s.open, true);
  assert.equal(cuppingState("DE NOVO", 1, [1, 2, 3].map(() => ({ round: 1, approved: true }))).passed, true);
  const f = cuppingState("SEMI", 1, [{ round: 1, approved: false }, { round: 1, approved: true }]);
  assert.equal(f.passed, false);
  assert.equal(f.open, false);
  assert.ok(scoreApproves(80) && !scoreApproves(79.9));
});

test("moveRefusal: actors, order, the gate, rework", () => {
  const base = { role: "farmer" as const, tier: "SEMI" as const, results: [], round: 1 };
  assert.equal(moveRefusal({ ...base, from: "accepted", to: "scheduled" }), null);
  assert.match(moveRefusal({ ...base, from: "accepted", to: "fermenting" })!, /one at a time/);
  assert.match(moveRefusal({ ...base, role: "roaster", from: "accepted", to: "scheduled" })!, /Only the farmer/);
  assert.match(moveRefusal({ ...base, role: "other", from: "accepted", to: "scheduled" })!, /Only the farmer and the roaster/);
  assert.match(moveRefusal({ ...base, from: "requested", to: "accepted" })!, /lab slot/);
  assert.match(moveRefusal({ ...base, role: "roaster", from: "delivered", to: "feedback" })!, /feedback form/);
  assert.match(moveRefusal({ ...base, from: "declined", to: "accepted" })!, /declined/);
  assert.match(moveRefusal({ ...base, from: "qc_cupping", to: "shipped" })!, /0 of 1/);
  assert.equal(moveRefusal({ ...base, from: "qc_cupping", to: "shipped", results: [{ round: 1, approved: true }] }), null);
  assert.match(moveRefusal({ ...base, tier: "DE NOVO", from: "qc_cupping", to: "shipped", results: [{ round: 1, approved: true }] })!, /1 of 3/);
  assert.match(moveRefusal({ ...base, from: "qc_cupping", to: "fermenting" })!, /failed its cupping/);
  assert.equal(moveRefusal({ ...base, from: "qc_cupping", to: "fermenting", results: [{ round: 1, approved: false }] }), null);
  assert.match(moveRefusal({ ...base, role: "farmer", from: "shipped", to: "delivered" })!, /Only the roaster/);
  assert.equal(moveRefusal({ ...base, role: "roaster", from: "shipped", to: "delivered" }), null);
  for (const s of LOT_STAGES) assert.ok(STAGE_ACTOR[s]);
});

test("next actions per side", () => {
  assert.deepEqual(nextAction("requested", "farmer").map((a) => a.kind), ["accept", "decline"]);
  assert.deepEqual(nextAction("requested", "roaster").map((a) => a.kind), ["cancel"]);
  assert.deepEqual(nextAction("accepted", "farmer"), [{ kind: "advance", to: "scheduled" }]);
  assert.deepEqual(nextAction("accepted", "roaster"), [{ kind: "wait" }]);
  assert.deepEqual(nextAction("delivered", "roaster"), [{ kind: "feedback" }]);
  assert.deepEqual(nextAction("shipped", "roaster"), [{ kind: "advance", to: "delivered" }]);
  assert.deepEqual(nextAction("feedback", "roaster"), [{ kind: "wait" }]);
  assert.deepEqual(nextAction("cancelled", "farmer"), [{ kind: "wait" }]);
});

test("independence: different accounts, different business names, signed attestation", () => {
  const lot = { farmerId: "f", roasterId: "r", farmerBusiness: "Finca Alta", roasterBusiness: "Lake Street Roasters" };
  assert.equal(independenceRefusal({ userId: "c", business: "Q Lab" }, lot, true), null);
  assert.match(independenceRefusal({ userId: "f", business: "x" }, lot, true)!, /own lot/);
  assert.match(independenceRefusal({ userId: "c", business: " finca alta " }, lot, true)!, /same business/);
  assert.match(independenceRefusal({ userId: "c", business: "LAKE STREET ROASTERS" }, lot, true)!, /same business/);
  assert.match(independenceRefusal({ userId: "c", business: "Q Lab" }, lot, false)!, /Confirm you are independent/);
  assert.equal(independenceRefusal({ userId: "c", business: "" }, lot, true), null);
});

test("error messages", () => {
  assert.match(lotRequestError({ message: "Could not find the function public.request_custom_lot in the schema cache" }), /not switched on/);
  assert.equal(lotRequestError({ message: "choose a farmer" }), "choose a farmer");
  assert.match(lotRequestError(null), /Something went wrong/);
});

test("MARK SHIPPED is hidden until the cupping gate has passed (the server check stays)", () => {
  assert.equal(advanceButtonVisible("shipped", "SEMI", 1, []), false);
  assert.equal(advanceButtonVisible("shipped", "SEMI", 1, [{ round: 1, approved: false }]), false);
  assert.equal(advanceButtonVisible("shipped", "SEMI", 1, [{ round: 1, approved: true }]), true);
  const two = [{ round: 1, approved: true }, { round: 1, approved: true }];
  assert.equal(advanceButtonVisible("shipped", "DE NOVO", 1, two), false);
  assert.equal(advanceButtonVisible("shipped", "DE NOVO", 1, [...two, { round: 1, approved: true }]), true);
  assert.equal(advanceButtonVisible("shipped", "SEMI", 2, [{ round: 1, approved: true }]), false); // an old round does not count
  assert.equal(advanceButtonVisible("fermenting", "SEMI", 1, []), true);
  // the server refusal is still there
  assert.match(moveRefusal({ from: "qc_cupping", to: "shipped", role: "farmer", tier: "SEMI", results: [], round: 1 }) ?? "", /gate has not passed/);
  assert.match(readFileSync("src/components/foundry/LotRequests.tsx", "utf8"), /advanceButtonVisible\(a\.to/);
});
