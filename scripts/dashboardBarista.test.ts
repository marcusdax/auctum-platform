import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PERSONA_DESKS } from "../src/lib/personaDesks.ts";
import {
  BARISTA_DOMAINS,
  BARISTA_MAX_TILES,
  BARISTA_TILE_CATALOG,
  addBaristaTile,
  buildStarterBaristaLayout,
  filterBaristaTilesByDomain,
  filterCatalogForPopover,
  moveBaristaTile,
  removeBaristaTile,
  resizeBaristaTile,
  updateBaristaTileConfig,
} from "../src/lib/dashboardBarista.ts";

test("BARISTA_TILE_CATALOG covers all 5 business domains with unique ids and valid desks", () => {
  const ids = BARISTA_TILE_CATALOG.map((t) => t.id);
  assert.equal(new Set(ids).size, BARISTA_TILE_CATALOG.length);
  assert.equal(BARISTA_DOMAINS.length, 6);

  const validDesks = new Set(PERSONA_DESKS.map((d) => d.id));
  const coveredDomains = new Set(BARISTA_TILE_CATALOG.map((t) => t.domain));
  for (const d of ["analytics", "crm", "inventory", "communication", "workflow"] as const) {
    assert.ok(coveredDomains.has(d), `missing domain coverage for ${d}`);
  }
  for (const tile of BARISTA_TILE_CATALOG) {
    assert.ok(validDesks.has(tile.targetDesk), `invalid targetDesk ${tile.targetDesk}`);
    assert.ok(tile.summary.length > 10);
  }
});

test("starter barista layouts populate 3 curated tiles for all 7 desks", () => {
  for (const desk of PERSONA_DESKS) {
    const starter = buildStarterBaristaLayout(desk.id);
    assert.equal(starter.length, 3, `${desk.id} starter layout count`);
    assert.equal(new Set(starter.map((t) => t.instanceId)).size, 3);
  }
});

test("add, remove, move, resize, configure, and domain filter transitions behave deterministically", () => {
  let layout = buildStarterBaristaLayout("farmer");
  const initialFirstId = layout[0].instanceId;

  // Move first tile down
  layout = moveBaristaTile(layout, initialFirstId, "down");
  assert.equal(layout[1].instanceId, initialFirstId);

  // Move out of bounds is no-op
  const atTop = moveBaristaTile(layout, layout[0].instanceId, "up");
  assert.equal(atTop[0].instanceId, layout[0].instanceId);

  // Resize & configure
  layout = resizeBaristaTile(layout, initialFirstId, "2x1");
  assert.equal(layout.find((t) => t.instanceId === initialFirstId)?.span, "2x1");

  layout = updateBaristaTileConfig(layout, initialFirstId, {
    timeframe: "90d",
    unitMode: "imperial",
    operatorNote: "Check Lam Dong harvest",
  });
  const edited = layout.find((t) => t.instanceId === initialFirstId);
  assert.equal(edited?.config.timeframe, "90d");
  assert.equal(edited?.config.unitMode, "imperial");
  assert.equal(edited?.config.operatorNote, "Check Lam Dong harvest");

  // Add up to max cap
  for (let i = 0; i < BARISTA_MAX_TILES + 2; i++) {
    layout = addBaristaTile(layout, "roast-cogs");
  }
  assert.equal(layout.length, BARISTA_MAX_TILES);

  // Filter by domain
  const analyticsOnly = filterBaristaTilesByDomain(layout, "analytics");
  assert.ok(analyticsOnly.length >= 1);
  assert.ok(analyticsOnly.length < layout.length);

  // Remove tile
  const beforeRemove = layout.length;
  layout = removeBaristaTile(layout, initialFirstId);
  assert.equal(layout.length, beforeRemove - 1);

  // Catalog search
  const eudrMatches = filterCatalogForPopover("workflow", "eudr");
  assert.ok(eudrMatches.some((t) => t.id === "eudr-export-gate"));
});

test("dashboardBarista files contain zero ?tier= query string links", () => {
  const libSrc = readFileSync(new URL("../src/lib/dashboardBarista.ts", import.meta.url), "utf8");
  const uiSrc = readFileSync(new URL("../src/components/biz/DashboardBarista.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(libSrc, /\?tier=/);
  assert.doesNotMatch(uiSrc, /\?tier=/);
});
