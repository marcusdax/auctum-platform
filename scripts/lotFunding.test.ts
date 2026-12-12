import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  FUNDING_RULES, FUNDING_TRANSITIONS, GATE_OFF, SIGNOFF_NOTE, balances, bonusFor, bonusPct, canMove, feeOn, floorPerKgCents, floorTotalCents,
  lotPriceCents, milestoneAmounts, quoteFunding, quoteRefusal, refundSplit, settleLines, stripeKeyRefusal, usd, type FundingStatus,
} from "../src/lib/lotFunding.ts";
import { DEFAULT_RAIL_ID, RAILS } from "../src/lib/payoutRails.ts";

const sql = readFileSync("supabase/migrations/20261214000000_lot_funding.sql", "utf8");
// the Foundry prices lowered 2026-10-28 (1.5% Ledger & Escrow Fee, $900 Design & Protocol Fee per lot, 50% credit to a LATER lot)
const oct28 = readFileSync("supabase/migrations/20261227000000_foundry_oct28_prices.sql", "utf8");
const code = (src: string) => src.split("\n").filter((l) => !/^\s*(--|\/\/)/.test(l)).join("\n");
const edge = readFileSync("supabase/functions/lot-funding-intent/index.ts", "utf8");
const ui = readFileSync("src/components/foundry/LotFunding.tsx", "utf8");
const data = readFileSync("src/lib/lotFundingData.ts", "utf8");
const lib = readFileSync("src/lib/lotFunding.ts", "utf8");

const q = (o: Partial<Parameters<typeof quoteFunding>[0]> = {}) =>
  quoteFunding({ pricePerKgCents: 1200, kg: 600, cupperFeeCents: 7500, ...o });

test("the 1.5% Ledger & Escrow Fee and the $900 Design & Protocol Fee are on top of the Farmer OSP; the farmer pays nothing", () => {
  const r = q();
  assert.equal(r.lotPriceCents, 720_000);          // $12.00/kg x 600 kg
  assert.equal(r.feeCents, 10_800);                // 1.5%
  assert.equal(r.designFeeCents, 90_000);
  assert.equal(r.totalChargeCents, 720_000 + 10_800 + 90_000 + 7_500);
  assert.equal(feeOn(1), 0);
  assert.equal(feeOn(100), 2);                     // 1.5 rounds half up
  assert.equal(feeOn(33), 0);
});

test("the funding quote equals the upfront quote (lot_request_quote): $3,411 and $5,847 at $8/kg", () => {
  const house = quoteFunding({ pricePerKgCents: 800, kg: 300, cupperFeeCents: 7_500 });
  assert.equal(house.totalChargeCents, 341_100);
  assert.equal(house.lotPriceCents, 240_000);
  const semi = quoteFunding({ pricePerKgCents: 800, kg: 600, cupperFeeCents: 7_500 });
  assert.equal(semi.totalChargeCents, 584_700);
});

test("the Design & Protocol Fee credit is 50% ($450), from an earlier lot only, and never touches the farm's price", () => {
  assert.equal(q({ designCreditAvailableCents: 90_000 }).designCreditCents, 45_000);
  assert.equal(q({ designCreditAvailableCents: 45_000 }).totalChargeCents, 720_000 + 10_800 + 90_000 + 7_500 - 45_000);
  assert.equal(q({ designCreditAvailableCents: 45_000 }).lotPriceCents, 720_000);
  assert.equal(q({ designCreditAvailableCents: -5 }).designCreditCents, 0);
  assert.equal(q({ designCreditAvailableCents: 0 }).designCreditCents, 0);
  assert.equal(FUNDING_RULES.designFeeCents, 90_000);
  assert.equal(FUNDING_RULES.designFeeCreditablePct, 50);
  assert.match(oct28, /source_custom_lot_id is distinct from p_lot/);
  assert.match(oct28, /source_custom_lot_id is distinct from l\.id/);
});

test("AUCTUM keeps 20% of the cupper fee: $15 of $75, $60 of $300", () => {
  const single = q({ cupperFeeCents: 7_500 });
  assert.equal(single.cupperPlatformCents, 1_500);
  assert.equal(single.cupperNetCents, 6_000);
  const panel = q({ cupperFeeCents: 30_000 });
  assert.equal(panel.cupperPlatformCents, 6_000);
  assert.equal(panel.cupperNetCents, 24_000);
});

test("floor check: lot price must be at least $3.00/lb x weight, rounded up to the cent", () => {
  assert.equal(floorPerKgCents(), 662);                       // $6.6139/kg rounds up
  assert.equal(floorTotalCents(600), 396_833);                 // 600 kg = 1322.77 lb x $3.00
  assert.equal(q({ pricePerKgCents: 661 }).floorOk, false);   // 600 x $6.61 = $3,966.00 < $3,968.33
  assert.equal(q({ pricePerKgCents: 662 }).floorOk, true);
  assert.equal(q({ pricePerKgCents: 1 }).floorOk, false);
  assert.match(quoteRefusal(q({ pricePerKgCents: 500 }), "card") ?? "", /True Price Floor/);
  assert.equal(quoteRefusal(q(), "card"), null);
  assert.match(quoteRefusal(q({ pricePerKgCents: 0 }), "card") ?? "", /price per kg/);
  // the floor is a lower bound for a small lot too
  assert.equal(floorTotalCents(0.1), 67);
});

test("milestones are 30/20/40/10 and always add up to the lot price exactly", () => {
  assert.deepEqual(FUNDING_RULES.milestones.map((m) => m.pct), [30, 20, 40, 10]);
  assert.deepEqual(milestoneAmounts(720_000).map((m) => m.amountCents), [216_000, 144_000, 288_000, 72_000]);
  for (const price of [1, 7, 99, 100, 101, 12_345, 399_999, 1_000_003, 9_999_999]) {
    const sum = milestoneAmounts(price).reduce((a, m) => a + m.amountCents, 0);
    assert.equal(sum, price, `price ${price}`);
    assert.ok(milestoneAmounts(price).every((m) => m.amountCents >= 0));
  }
});

test("milestone triggers are the Phase 4 stages", () => {
  const payeesSql = readFileSync("supabase/migrations/20261213000000_payees.sql", "utf8");
  for (const m of FUNDING_RULES.milestones) assert.match(payeesSql, new RegExp(`'${m.milestone}', ${m.pct}::numeric, '${m.triggerStage}'`));
});

test("cup-score bonus ladder (proposal) and its 1.5% fee", () => {
  assert.equal(bonusPct(90), 5); assert.equal(bonusPct(86), 5); assert.equal(bonusPct(85.9), 3); assert.equal(bonusPct(80), 3);
  assert.equal(bonusPct(79.9), 1); assert.equal(bonusPct(75), 1); assert.equal(bonusPct(74.9), 0); assert.equal(bonusPct(null), 0);
  const b = bonusFor(720_000, 88);
  assert.deepEqual(b, { bonusCents: 36_000, feeCents: 540, topUpCents: 36_540 });
  assert.equal(bonusFor(720_000, 60).topUpCents, 0);
});

test("bank transfer is offered for large lots only", () => {
  assert.equal(q({ pricePerKgCents: 800, kg: 300 }).bankTransferAllowed, false);           // $3,411 charge
  const big = q({ pricePerKgCents: 2000, kg: 600 });                                      // $12,000 + fee
  assert.equal(big.bankTransferAllowed, true);
  assert.equal(quoteRefusal(big, "bank_transfer"), null);
  assert.match(quoteRefusal(q({ pricePerKgCents: 800, kg: 300 }), "bank_transfer") ?? "", /large lots/);
});

test("ledger conserves money: cash in equals the total charge and every bucket balances", () => {
  for (const o of [{}, { designCreditAvailableCents: 45_000 }, { cupperFeeCents: 30_000, pricePerKgCents: 2500, kg: 1200.5 }, { pricePerKgCents: 701, kg: 3.3 }]) {
    const r = q(o);
    const lines = settleLines(r);
    const b = balances(lines);
    assert.equal(-b.external_stripe, r.totalChargeCents);
    assert.equal(b.escrow_farmer, r.lotPriceCents);
    assert.equal(b.platform_fee, r.feeCents + r.designFeeCents);
    assert.equal(b.cupper_held + b.platform_cupper_share, r.cupperFeeCents);
    assert.equal(b.design_fee_held + r.designCreditCents, 0);
    assert.equal(Object.values(b).reduce((a, n) => a + n, 0), 0);
  }
});

test("refund: unreleased escrow back in cash, fee in proportion, design and cupper fees kept", () => {
  const r = q({ designCreditAvailableCents: 45_000 });
  const full = refundSplit(r, r.lotPriceCents);
  assert.equal(full.refundEscrowCents, 720_000);
  assert.equal(full.feeBackCents, r.feeCents);
  assert.equal(full.cashRefundCents, r.lotPriceCents + r.feeCents);
  const afterDeposit = refundSplit(r, r.lotPriceCents - 216_000);                          // 30% already released
  assert.equal(afterDeposit.refundEscrowCents, 504_000);
  assert.ok(afterDeposit.feeBackCents < r.feeCents);
  assert.equal(refundSplit(r, 9_999_999).refundEscrowCents, r.lotPriceCents);              // never more than the lot
  assert.equal(refundSplit(r, -4).cashRefundCents, 0);
});

test("a refund through the ledger returns the roaster everything but the design and cupper fees", () => {
  const r = q();
  const s = refundSplit(r, r.lotPriceCents);
  const lines = [
    ...settleLines(r),
    { kind: "refund", debit: "escrow_farmer" as const, credit: "external_refund" as const, amountCents: s.refundEscrowCents, key: "r1" },
    { kind: "refund_fee", debit: "platform_fee" as const, credit: "external_refund" as const, amountCents: s.feeBackCents, key: "r1" },
  ];
  const b = balances(lines);
  assert.equal(b.escrow_farmer, 0);
  assert.equal(b.platform_fee, r.designFeeCents);
  assert.equal(b.external_refund, s.cashRefundCents);
  assert.equal(-b.external_stripe - b.external_refund, r.cupperFeeCents + r.designFeeCents);  // what AUCTUM and the cupper keep
});

test("state machine: dispute pauses releases; refunded, completed and cancelled are final", () => {
  const all = Object.keys(FUNDING_TRANSITIONS) as FundingStatus[];
  for (const s of ["refunded", "completed", "cancelled"] as const) assert.deepEqual(FUNDING_TRANSITIONS[s], []);
  assert.ok(canMove("funded", "disputed") && canMove("releasing", "disputed") && canMove("disputed", "refunded"));
  assert.ok(!canMove("awaiting_payment", "disputed") && !canMove("releasing", "refund_requested"));
  assert.ok(!canMove("awaiting_payment", "releasing"));
  // every status is in the SQL check, and vice versa
  for (const s of all) assert.match(sql, new RegExp(`'${s}'`));
});

test("TEST MODE ONLY: live Stripe keys are refused everywhere", () => {
  assert.match(stripeKeyRefusal("sk_live_abc") ?? "", /Live Stripe keys are refused/);
  assert.match(stripeKeyRefusal("rk_live_abc") ?? "", /refused/);
  assert.match(stripeKeyRefusal("whsec_x") ?? "", /Not a Stripe test key/);
  assert.ok(stripeKeyRefusal(""));
  assert.equal(stripeKeyRefusal("sk_test_abc"), null);
  assert.equal(stripeKeyRefusal("rk_test_abc"), null);
  // the Edge function carries the same rule, uses the platform account and has no live path
  assert.match(edge, /startsWith\("sk_live_"\)/);
  assert.match(edge, /startsWith\("sk_test_"\)/);
  assert.match(edge, /pk_test_/);
  assert.match(edge, /LOT_FUNDING_ENABLED/);
  assert.doesNotMatch(code(edge), /stripeAccount|transfers\.create|destination|on_behalf_of|application_fee/);
  assert.doesNotMatch(edge, /sk_live_[A-Za-z0-9]/);
});

test("the switch is OFF by default and the SQL has no live mode", () => {
  assert.equal(GATE_OFF.enabled, false);
  assert.equal(GATE_OFF.live, false);
  assert.equal(GATE_OFF.mode, "test");
  assert.match(sql, /return coalesce\(lower\(v\) = 'true', false\)/);                      // unset Vault value = off
  assert.match(sql, /mode text not null default 'test' check \(mode = 'test'\)/);
  assert.equal((sql.match(/check \(mode = 'test'\)/g) ?? []).length, 2);                   // funding and design fee
  assert.doesNotMatch(code(sql), /mode\s*=\s*'live'|mode in \(|'live'\s*\)/);
  // every RPC a user can reach refuses while the switch is off
  for (const fn of ["quote_lot_funding", "start_lot_funding", "cancel_lot_funding", "settle_lot_funding", "process_lot_releases", "open_lot_dispute", "admin_resolve_lot_dispute", "request_lot_refund", "admin_decide_lot_refund", "admin_record_design_fee"]) {
    const body = sql.slice(sql.indexOf(`function public.${fn}(`));
    const end = body.indexOf("end $$;");
    assert.match(body.slice(0, end), /lot_funding_require\(\)/, fn);
  }
  assert.match(sql, /grant execute on function public\.settle_lot_funding\(uuid, text, text, uuid\) to service_role/);
  assert.doesNotMatch(sql, /grant execute on function public\.settle_lot_funding[^;]*authenticated/);
});

test("the UI says funding is coming soon and names the Stripe test-mode limit", () => {
  assert.match(SIGNOFF_NOTE, /Funding is coming soon/);
  assert.doesNotMatch(SIGNOFF_NOTE, /sign-off/i);
  assert.match(ui, /TEST MODE ONLY/);
  assert.match(ui, /SIGNOFF_NOTE/);
  assert.match(ui, /LIVE CHARGES: NOT AVAILABLE/);
  assert.match(ui, /funding-panel-off/);
});

test("browser code never touches Stripe and never calls the network directly", () => {
  for (const [name, src] of [["ui", ui], ["data", data], ["lib", lib]] as const) {
    assert.doesNotMatch(src, /stripe\.com|loadStripe|@stripe\/|fetch\(|XMLHttpRequest|sk_live_[A-Za-z0-9]|sk_test_[A-Za-z0-9]/, name);
  }
});

test("the farmer's view never carries the roaster's fee, cupper fee, design credit or total", () => {
  const view = sql.slice(sql.indexOf("function public.lot_funding_view"));
  const roasterPart = view.slice(view.indexOf("case when v_roaster or v_admin"));
  assert.match(roasterPart, /'feeCents'/);
  assert.match(roasterPart, /'totalChargeCents'/);
  const farmerPart = view.slice(0, view.indexOf("case when v_roaster or v_admin"));
  assert.doesNotMatch(farmerPart, /feeCents|cupperFeeCents|designCreditCents|totalChargeCents|stripePaymentIntent|ledger/);
  assert.match(ui, /YOU PAY NOTHING/);
});

test("the ledger is append-only, row-level security is on, and nothing is writable by members", () => {
  assert.match(sql, /create trigger append_only before update or delete on public\.lot_escrow_ledger/);
  for (const t of ["lot_funding", "lot_escrow_ledger", "lot_releases", "design_fee_payments"]) assert.match(sql, new RegExp(`${t}[^;]*enable row level security|alter table public\\.${t} enable row level security`));
  assert.match(sql, /revoke all on table public\.lot_funding, public\.lot_escrow_ledger, public\.lot_releases from anon, authenticated/);
  assert.doesNotMatch(sql, /grant (insert|update|delete)/i);
});

test("payouts to farmers stop at the Phase 4 rail stubs: no 'sent' status, no provider call", () => {
  assert.match(sql, /status text not null check \(status in \('no_payee', 'needs_provider_account', 'manual_review'\)\)/);
  assert.doesNotMatch(code(sql), /'sent'|'paid_out'/);
  assert.equal(DEFAULT_RAIL_ID, "payoneer");
  for (const r of Object.values(RAILS)) assert.equal(r.live, false);
});

test("the SQL constants equal the TypeScript rulebook", () => {
  assert.match(oct28, /lot_funding_fee_bps\(\) returns int language sql immutable as \$\$ select 150 \$\$/);
  assert.match(oct28, /lot_funding_design_credit_pct\(\) returns int language sql immutable as \$\$ select 50 \$\$/);
  assert.match(sql, /lot_funding_design_fee_cents\(\) returns bigint language sql immutable as \$\$ select 90000::bigint/);
  assert.match(sql, /lot_funding_design_window_days\(\) returns int language sql immutable as \$\$ select 90 \$\$/);
  assert.match(sql, /lot_funding_floor_cents_per_lb\(\) returns bigint language sql immutable as \$\$ select 300::bigint/);
  assert.match(sql, /lot_funding_lb_per_kg_micro\(\) returns bigint language sql immutable as \$\$ select 2204623::bigint/);
  assert.match(sql, /lot_funding_bank_min_cents\(\) returns bigint language sql immutable as \$\$ select 1000000::bigint/);
  assert.equal(FUNDING_RULES.feeBps, 150); assert.equal(FUNDING_RULES.lbPerKgMicro, 2_204_623); assert.equal(FUNDING_RULES.bankTransferMinCents, 1_000_000);
  assert.match(sql, /when p_score >= 86 then 5 when p_score >= 80 then 3 when p_score >= 75 then 1/);
  assert.match(sql, /interval '90 days'/);
  assert.match(sql, /amount_cents = 90000/);
});

test("usd formats cents", () => {
  assert.equal(usd(0), "$0.00"); assert.equal(usd(7500), "$75.00"); assert.equal(usd(123456789), "$1,234,567.89"); assert.equal(usd(-5), "-$0.05");
  assert.equal(lotPriceCents(1200, 0.1), 120);
});
