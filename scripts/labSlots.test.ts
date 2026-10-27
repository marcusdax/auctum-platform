import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  MAX_AHEAD_DAYS, MAX_KG, NAME_MAX, NOTES_MAX, SLOT_GRANULARITIES, SLOT_STATUSES, TANK_KINDS, addDays, canDelete, daysBetween, emptyWeeks, fillPct, freeKg,
  isoWeekday, mondayOf, nextStatuses, openKg, scheduleError, slotFor, totals, validateSlot, validateTank, weekEnd, weekLabel, weeksFrom, type LabSlot,
} from "../src/lib/labSlots.ts";

const sql = readFileSync("supabase/migrations/20261211000000_lab_slots.sql", "utf8");
const TODAY = "2026-10-28"; // a Wednesday
const slot = (o: Partial<LabSlot>): LabSlot => ({ id: "s", tank_id: "t1", granularity: "week", starts_on: "2026-11-02", ends_on: "2026-11-08", capacity_kg: 400, booked_kg: 0, status: "open", notes: null, ...o });
const tank = { capacity_kg: 400, archived: false };

test("week maths is Monday-based, UTC, and survives month and year ends", () => {
  assert.equal(isoWeekday("2026-10-26"), 1);
  assert.equal(isoWeekday("2026-11-01"), 7);
  assert.equal(mondayOf("2026-10-28"), "2026-10-26");
  assert.equal(mondayOf("2026-11-01"), "2026-10-26");
  assert.equal(mondayOf("2026-10-26"), "2026-10-26");
  assert.equal(weekEnd("2026-12-28"), "2027-01-03");
  assert.deepEqual(weeksFrom(TODAY, 3), ["2026-10-26", "2026-11-02", "2026-11-09"]);
  assert.equal(addDays("2026-02-27", 2), "2026-03-01");
  assert.equal(daysBetween("2026-10-28", "2026-11-04"), 7);
  assert.equal(weekLabel("2026-10-26"), "26 OCT – 1 NOV");
  assert.equal(weekLabel("2026-12-28"), "28 DEC – 3 JAN");
});

test("kg helpers: free, fill, open capacity and totals", () => {
  const s = slot({ booked_kg: 100 });
  assert.equal(freeKg(s), 300);
  assert.equal(fillPct(s), 25);
  assert.equal(fillPct(slot({ capacity_kg: 0 })), 0);
  const all = [slot({}), slot({ id: "b", tank_id: "t2", capacity_kg: 250 }), slot({ id: "h", tank_id: "t3", status: "held", capacity_kg: 100 }), slot({ id: "k", tank_id: "t4", status: "booked", booked_kg: 200 })];
  assert.equal(openKg(all, "2026-11-02"), 650);
  assert.equal(openKg(all, "2026-11-09"), 0);
  assert.deepEqual(totals(all, ["2026-11-02"]), { open: 650, held: 100, booked: 200, slots: 4 });
  assert.deepEqual(totals(all, ["2026-11-16"]), { open: 0, held: 0, booked: 0, slots: 0 });
});

test("slotFor finds the slot overlapping a week (weekly now, daily later)", () => {
  const day = slot({ id: "d", tank_id: "t2", granularity: "day", starts_on: "2026-11-04", ends_on: "2026-11-04" });
  assert.equal(slotFor([slot({}), day], "t1", "2026-11-02")?.id, "s");
  assert.equal(slotFor([slot({}), day], "t2", "2026-11-02")?.id, "d");
  assert.equal(slotFor([slot({}), day], "t2", "2026-11-09"), null);
});

test("status moves mirror the SQL guard: no reopening a booked slot, done is closed", () => {
  assert.deepEqual(nextStatuses("open"), ["held", "booked"]);
  assert.deepEqual(nextStatuses("held"), ["open", "booked"]);
  assert.deepEqual(nextStatuses("booked"), ["done"]);
  assert.deepEqual(nextStatuses("done"), []);
  assert.equal(canDelete({ status: "open", booked_kg: 0 }), true);
  assert.equal(canDelete({ status: "held", booked_kg: 0 }), true);
  assert.equal(canDelete({ status: "booked", booked_kg: 50 }), false);
  assert.equal(canDelete({ status: "done", booked_kg: 0 }), false);
  assert.equal(canDelete({ status: "booked", booked_kg: 50, is_sample: true }), true);
  assert.match(sql, /a booked slot cannot reopen/);
  assert.match(sql, /a finished slot is closed/);
});

test("validateTank", () => {
  assert.equal(validateTank({ name: "Tank 1", capacity: "400" }), null);
  assert.match(validateTank({ name: " ", capacity: "400" })!, /NAME/);
  assert.match(validateTank({ name: "a".repeat(NAME_MAX + 1), capacity: "400" })!, /60/);
  assert.match(validateTank({ name: "T", capacity: "" })!, /CAPACITY/);
  assert.match(validateTank({ name: "T", capacity: "0" })!, /CAPACITY/);
  assert.match(validateTank({ name: "T", capacity: "abc" })!, /CAPACITY/);
  assert.match(validateTank({ name: "T", capacity: MAX_KG + 1 })!, /AT MOST/);
  assert.match(validateTank({ name: "tank 1", capacity: "10" }, [{ name: "Tank 1", archived: false }])!, /ALREADY/);
  assert.equal(validateTank({ name: "tank 1", capacity: "10" }, [{ name: "Tank 1", archived: true }]), null);
  assert.match(validateTank({ name: "T", capacity: "10", notes: "x".repeat(NOTES_MAX + 1) })!, /NOTES/);
});

test("validateSlot: capacity, week shape, past, horizon, overlap", () => {
  const ok = { tank, monday: "2026-11-02", capacity: "300", today: TODAY };
  assert.equal(validateSlot(ok), null);
  assert.equal(validateSlot({ ...ok, monday: "2026-10-26" }), null, "this week is allowed");
  assert.match(validateSlot({ ...ok, monday: "2026-10-19" })!, /PASSED/);
  assert.match(validateSlot({ ...ok, monday: "2026-11-03" })!, /MONDAY/);
  assert.match(validateSlot({ ...ok, capacity: "401" })!, /TANK CAPACITY OF 400/);
  assert.match(validateSlot({ ...ok, capacity: "0" })!, /ABOVE 0/);
  assert.match(validateSlot({ ...ok, capacity: "" })!, /ABOVE 0/);
  assert.match(validateSlot({ ...ok, tank: { ...tank, archived: true } })!, /ARCHIVED/);
  assert.equal(validateSlot({ ...ok, monday: addDays(mondayOf(TODAY), 7 * 57) }), null);
  assert.match(validateSlot({ ...ok, monday: addDays(mondayOf(TODAY), 7 * 59) })!, new RegExp(String(MAX_AHEAD_DAYS)));
  assert.match(validateSlot(ok, [slot({})], "t1")!, /ALREADY/);
  assert.equal(validateSlot(ok, [slot({})], "t2"), null, "another tank is free");
  assert.equal(validateSlot(ok, [slot({})], "t1", "s"), null, "editing the slot itself is not an overlap");
});

test("emptyWeeks lists only free, current-or-future, in-horizon weeks", () => {
  const weeks = weeksFrom(TODAY, 4);
  assert.deepEqual(emptyWeeks([slot({})], "t1", weeks, TODAY), ["2026-10-26", "2026-11-09", "2026-11-16"]);
  assert.deepEqual(emptyWeeks([], "t1", ["2026-10-19", "2026-10-26"], TODAY), ["2026-10-26"]);
  assert.deepEqual(emptyWeeks([], "t1", [addDays(mondayOf(TODAY), 7 * 60)], TODAY), []);
});

test("scheduleError turns missing tables and constraint errors into plain words", () => {
  assert.match(scheduleError({ code: "PGRST205", message: "Could not find the table 'public.lab_slots'" }), /NOT SWITCHED ON/);
  assert.match(scheduleError({ code: "42P01", message: "relation does not exist" }), /NOT SWITCHED ON/);
  assert.match(scheduleError({ code: "23P01" }), /ALREADY HAS A SLOT/);
  assert.match(scheduleError({ code: "23505" }), /ALREADY HAVE A TANK/);
  assert.equal(scheduleError({ message: "boom" }), "BOOM");
  assert.equal(scheduleError(null), "");
});

test("TypeScript constants match the SQL check constraints", () => {
  const list = (a: readonly string[]) => a.map((x) => `'${x}'`).join(", ");
  assert.match(sql, new RegExp(`status in \\(${list(SLOT_STATUSES).replace(/[()]/g, "\\$&")}\\)`));
  assert.match(sql, new RegExp(`kind in \\(${list(TANK_KINDS)}\\)`));
  assert.match(sql, new RegExp(`granularity in \\(${list(SLOT_GRANULARITIES)}\\)`));
  assert.match(sql, new RegExp(`capacity_kg > 0 and capacity_kg <= ${MAX_KG}`));
  assert.match(sql, new RegExp(`between 1 and ${NAME_MAX}`));
  assert.match(sql, new RegExp(`length\\(notes\\) <= ${NOTES_MAX}`));
  assert.match(sql, new RegExp(`current_date \\+ ${MAX_AHEAD_DAYS}`));
  assert.match(sql, /extract\(isodow from starts_on\) = 1 and ends_on = starts_on \+ 6/);
  assert.match(sql, /exclude using gist \(tank_id with =, daterange\(starts_on, ends_on, '\[\]'\) with &&\)/);
});

test("migration: RLS on, anon revoked, farmer-only writes, roasters read open capacity only", () => {
  for (const t of ["lab_tanks", "lab_slots"]) {
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`));
    assert.match(sql, new RegExp(`create policy ${t}_write on public\\.${t} for insert to authenticated with check \\(account_id = auth\\.uid\\(\\)\\)`));
    assert.match(sql, new RegExp(`create policy ${t}_delete on public\\.${t} for delete to authenticated using \\(account_id = auth\\.uid\\(\\)\\)`));
  }
  assert.match(sql, /revoke all on table public\.lab_tanks, public\.lab_slots from anon/);
  assert.match(sql, /lab_tanks_read[\s\S]*?using \(account_id = auth\.uid\(\) or public\.is_platform_admin\(\)\)/);
  assert.match(sql, /lab_slots_read[\s\S]*?status = 'open' and booked_kg < capacity_kg and ends_on >= current_date and not public\.lab_account_is_demo\(account_id\)/);
  assert.doesNotMatch(sql, /to anon, authenticated/);
  assert.match(sql, /lab_slots_guard\(\) returns trigger language plpgsql security definer/);
});

test("migration: demo purge, account erase and samples are covered", () => {
  assert.match(sql, /_demo_tenant_tables\(\)[\s\S]*'lab_slots','lab_tanks'/);
  assert.match(sql, /if erased or old\.is_sample or coalesce\(current_setting\('auctum\.demo_purge', true\), ''\) = 'on' then return old/);
  assert.match(sql, /is_sample boolean not null default false/);
  assert.match(sql, /p_tool = 'lab'/);
  for (const t of ["roast", "farm", "crm"]) assert.match(sql, new RegExp(`p_tool = '${t}'`), `${t} branch kept`);
  assert.match(sql, /remove_sample_data[\s\S]*delete from lab_slots where account_id = uid and is_sample/);
  assert.match(sql, /grant execute on function public\.load_sample_data\(text\), public\.remove_sample_data\(text\) to authenticated/);
});

test("sample set 'lab' is wired in TypeScript and the UI", () => {
  const sd = readFileSync("src/lib/sampleData.ts", "utf8");
  assert.match(sd, /"roast" \| "farm" \| "crm" \| "lab"/);
  assert.match(sd, /lab: \{ label: "capacity calendar", rows: "2 sample tanks with 6 weekly slots" \}/);
  const cal = readFileSync("src/components/foundry/LabCalendar.tsx", "utf8");
  assert.match(cal, /<SampleData set="lab"/);
  assert.match(cal, /<ToolEmpty/);
  const lab = readFileSync("src/components/foundry/FermentationLab.tsx", "utf8");
  assert.match(lab, /LabCalendar/);
  assert.match(lab, /params\.get\("lab"\) === "capacity"/);
});

test("the sample rows in SQL are consistent: 2 tanks, 6 slots, within each tank's capacity", () => {
  const body = sql.slice(sql.indexOf("p_tool = 'lab'"), sql.indexOf("raise exception 'unknown sample set"));
  assert.equal((body.match(/insert into lab_tanks/g) ?? []).length, 2);
  const rows = [...body.matchAll(/\(uid, (ta|tb), 'week', wk \+ (\d+),\s+wk \+ (\d+), (\d+), (\d+),/g)];
  assert.equal(rows.length, 6);
  const cap = { ta: 400, tb: 250 } as const;
  for (const [, t, a, b, c, booked] of rows) {
    assert.equal(Number(b) - Number(a), 6, "a week is 7 days");
    assert.equal(Number(a) % 7, 0, "starts on a Monday offset");
    assert.ok(Number(c) <= cap[t as "ta" | "tb"]);
    assert.ok(Number(booked) <= Number(c));
  }
  assert.match(body, /n := 8/, "2 tanks + 6 slots");
});
