/**
 * Tests for the pure harvest-window parser shared between
 * src/components/map/HarvestTimeline.tsx and any future Worker-side
 * harvest endpoint.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  parseHarvestWindow,
  windowCovers,
  windowLengthMonths,
} from "../packages/domain/src/index.ts";

test("parseHarvestWindow reads the house em-dash range format", () => {
  const w = parseHarvestWindow("NOV 2024 — JAN 2025");
  assert.equal(w.kind, "range");
  if (w.kind !== "range") return;
  assert.equal(w.startMonth, 10);
  assert.equal(w.startYear, 2024);
  assert.equal(w.endMonth, 0);
  assert.equal(w.endYear, 2025);
});

test("parseHarvestWindow accepts en-dash, hyphen, and TO separators", () => {
  for (const sep of ["—", "–", "-", " to ", " TO "]) {
    const w = parseHarvestWindow(`DEC 2024${sep}FEB 2025`);
    assert.equal(w.kind, "range", `failed on separator "${sep}"`);
  }
});

test("parseHarvestWindow reads a single month", () => {
  const w = parseHarvestWindow("OCT 2025");
  assert.equal(w.kind, "single");
  if (w.kind !== "single") return;
  assert.equal(w.month, 9);
  assert.equal(w.year, 2025);
});

test("parseHarvestWindow recognizes IN TRIAL", () => {
  assert.equal(parseHarvestWindow("IN TRIAL").kind, "trial");
  assert.equal(parseHarvestWindow("in trial").kind, "trial");
});

test("parseHarvestWindow returns unknown for garbage input", () => {
  assert.equal(parseHarvestWindow("").kind, "unknown");
  assert.equal(parseHarvestWindow("sometime next year").kind, "unknown");
  assert.equal(parseHarvestWindow("FEB-MAY").kind, "unknown");
});

test("windowCovers handles year wrap-around ranges (NOV→JAN)", () => {
  const w = parseHarvestWindow("NOV 2024 — JAN 2025");
  // Inside the range
  assert.ok(windowCovers(w, 2024, 10), "November 2024 must be covered");
  assert.ok(windowCovers(w, 2024, 11), "December 2024 must be covered");
  assert.ok(windowCovers(w, 2025, 0), "January 2025 must be covered");
  // Outside
  assert.ok(!windowCovers(w, 2024, 9), "October 2024 must not be covered");
  assert.ok(!windowCovers(w, 2025, 1), "February 2025 must not be covered");
});

test("windowCovers is false for trial and unknown windows", () => {
  assert.ok(!windowCovers(parseHarvestWindow("IN TRIAL"), 2025, 0));
  assert.ok(!windowCovers(parseHarvestWindow("sometime"), 2025, 0));
});

test("windowCovers matches a single-month window on its own month only", () => {
  const w = parseHarvestWindow("MAY 2025");
  assert.ok(windowCovers(w, 2025, 4));
  assert.ok(!windowCovers(w, 2025, 5));
  assert.ok(!windowCovers(w, 2024, 4));
});

test("windowLengthMonths counts inclusive", () => {
  assert.equal(windowLengthMonths(parseHarvestWindow("NOV 2024 — JAN 2025")), 3);
  assert.equal(windowLengthMonths(parseHarvestWindow("JAN 2024 — DEC 2024")), 12);
  assert.equal(windowLengthMonths(parseHarvestWindow("JUL 2025")), 1);
  assert.equal(windowLengthMonths(parseHarvestWindow("IN TRIAL")), 1);
});
