import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  BOX_ONTIME_TARGET_PCT, BOX_PICKUP_WINDOW_DAYS, BOX_SHIP_FEE_MAX_CENTS, boxItemsProblem, isPickupCode, meetsOntimeTarget,
  monthKey, normalizePickupCode, ontimeStats, pickupDueOn, pickupQrPayload, shipFeeProblem, shipToProblem,
} from "../src/lib/circles.ts";

const sql = readFileSync(new URL("../supabase/migrations/20261202000000_circles_phase2_house_box.sql", import.meta.url), "utf8");
const shared = readFileSync(new URL("../supabase/functions/_shared/payments.ts", import.meta.url), "utf8");
const intent = readFileSync(new URL("../supabase/functions/create-payment-intent/index.ts", import.meta.url), "utf8");

test("client constants match the migration defaults", () => {
  assert.match(sql, new RegExp(`box_pickup_window_days integer not null default ${BOX_PICKUP_WINDOW_DAYS}`));
  assert.match(sql, new RegExp(`box_ontime_target_pct integer not null default ${BOX_ONTIME_TARGET_PCT}`));
  assert.match(sql, new RegExp(`box_ship_fee_max_cents integer not null default ${BOX_SHIP_FEE_MAX_CENTS}`));
  assert.equal(BOX_ONTIME_TARGET_PCT, 90);
});

test("pickup codes normalize from typed or scanned input", () => {
  assert.equal(normalizePickupCode(" abc 234 "), "ABC234");
  assert.equal(normalizePickupCode(pickupQrPayload("ABC234")), "ABC234");
  assert.equal(normalizePickupCode("auctum-box:abc-234"), "ABC234");
  assert.ok(isPickupCode("ABC234"));
  assert.ok(!isPickupCode("ABC10O"), "no 0/O/1/I to avoid misreads");
  assert.match(sql, /pickup_code ~ '\^\[A-HJ-NP-Z2-9\]\{6\}\$'/);
});

test("on-time metric counts collected or past-due pickup slots only", () => {
  const today = "2026-11-20";
  const due = "2026-11-14";
  const s = ontimeStats([
    { method: "pickup", status: "picked_up", picked_up_at: "2026-11-10T15:00:00Z", pickup_due_on: due },
    { method: "pickup", status: "picked_up", picked_up_at: "2026-11-16T15:00:00Z", pickup_due_on: due },
    { method: "pickup", status: "missed", picked_up_at: null, pickup_due_on: due },
    { method: "pickup", status: "pickup_ready", picked_up_at: null, pickup_due_on: "2026-12-14" }, // not due yet
    { method: "ship", status: "shipped", picked_up_at: null, pickup_due_on: due },                  // shipping excluded
    { method: "pickup", status: "canceled", picked_up_at: null, pickup_due_on: due },
  ], today);
  assert.deepEqual(s, { eligible: 3, on_time: 1, late: 1, missed: 1, pct: 33.3 });
  assert.equal(ontimeStats([], today).pct, null);
  assert.ok(meetsOntimeTarget(90) && !meetsOntimeTarget(89.9) && !meetsOntimeTarget(null));
});

test("dates: month key and default due date", () => {
  assert.equal(monthKey(new Date(2026, 10, 25)), "2026-11-01");
  assert.equal(pickupDueOn("2026-11-01"), "2026-11-15");
  assert.equal(pickupDueOn("2026-12-25", 14), "2027-01-08");
});

test("validation helpers match the RPC rules", () => {
  assert.equal(boxItemsProblem([]), "A box holds 1 to 4 coffees.");
  assert.equal(boxItemsProblem([{ source: "custom", name: "Kenya AA" }]), null);
  assert.ok(shipToProblem({ name: "A", line1: "1 Main", city: "Dallas", postal: "75201" }));
  assert.equal(shipToProblem({ name: "Al B", line1: "1 Main", city: "Dallas", postal: "75201" }), null);
  assert.equal(shipFeeProblem(null), null);
  assert.ok(shipFeeProblem(99));
  assert.ok(shipFeeProblem(BOX_SHIP_FEE_MAX_CENTS + 1));
  assert.equal(shipFeeProblem(800), null);
});

test("migration: tables, RLS, security-definer RPCs, owner pays", () => {
  for (const t of ["sample_boxes", "sample_shipments"]) {
    assert.match(sql, new RegExp(`create table if not exists public\\.${t}`));
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`));
  }
  assert.match(sql, /revoke insert, update, delete on public\.sample_boxes, public\.sample_shipments from anon, authenticated/);
  assert.match(sql, /paid_by text not null default 'owner' check \(paid_by = 'owner'\)/);
  assert.match(sql, /method text not null default 'pickup'/);
  for (const f of ["box_save", "box_publish", "box_close", "box_owner_board", "box_confirm_pickup", "box_mark_shipped",
    "box_mark_delivered", "box_mine", "box_request_shipping", "admin_boxes_overview", "box_ontime_stats", "box_menu_options"]) {
    assert.match(sql, new RegExp(`function public\\.${f}\\(`), f);
  }
  assert.match(sql, /function public\.admin_boxes_overview[\s\S]*?perform public\.admin_guard\(\)/);
  assert.match(sql, /function public\.box_confirm_pickup[\s\S]*?is_circle_owner_staff/);
  assert.match(sql, /'box_shipped'/);
  assert.match(sql, /tracking_number text/);
  assert.ok(!/security invoker/.test(sql));
});

test("payments rail: 'shipment' kind end to end, pass-through fee", () => {
  assert.match(sql, /check \(kind in \('order', 'invoice', 'cycle', 'shipment'\)\)/);
  assert.match(sql, /kind = 'shipment' and shipment_id is not null/);
  assert.match(sql, /elsif p_kind = 'shipment' then/);
  assert.match(sql, /v_take := 0; v_margin := 0;/);
  assert.match(sql, /elsif p\.kind = 'shipment' then\s+update sample_shipments set status = 'ship_paid'/);
  assert.match(shared, /PAYMENT_KINDS = \["order", "invoice", "cycle", "shipment"\]/);
  assert.match(intent, /shipment: "shipment_id"/);
  assert.match(intent, /applicationFeeCents > 0 \? \{ application_fee_amount/);
});
