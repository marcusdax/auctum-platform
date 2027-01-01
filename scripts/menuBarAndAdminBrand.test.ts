import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  BARISTA_MENU_CATALOG,
  BARISTA_MENU_MAX_PINS,
  defaultMenuPinsForDesk,
  menuShortcutById,
  moveMenuPin,
  toggleMenuPin,
} from "../src/lib/dashboardBarista.ts";
import {
  ADMIN_CLOUD_TOOLS,
  DESK_CLOUD_TOOLBOX,
  type DeskTabId,
} from "../src/lib/bizArchitecture.ts";

const ROOT = process.cwd();
const ALL_DESKS: DeskTabId[] = [
  "farmer",
  "collector",
  "roaster",
  "steward",
  "warehouse",
  "shop",
  "consumer",
  "patron",
];

test("Barista menu shortcut catalog has no admin-only routes and defaults work for all 8 desks", () => {
  for (const item of BARISTA_MENU_CATALOG) {
    assert.ok(!/\/brand|\/app\/admin|tab=brand|tab=audit/.test(item.to), `Admin route leaked into Barista catalog: ${item.to}`);
  }
  for (const desk of ALL_DESKS) {
    const pins = defaultMenuPinsForDesk(desk);
    assert.ok(pins.length >= 3 && pins.length <= BARISTA_MENU_MAX_PINS, `${desk} default pins out of range`);
    for (const id of pins) {
      assert.ok(menuShortcutById(id), `${desk} default pin ${id} missing from catalog`);
    }
  }
});

test("Barista menu pin reducers toggle, enforce max 5 cap, and reorder cleanly", () => {
  let pins: string[] = ["biz-home", "warehouse-desk"];
  pins = toggleMenuPin(pins, "steward-desk");
  assert.deepEqual(pins, ["biz-home", "warehouse-desk", "steward-desk"]);

  pins = moveMenuPin(pins, "steward-desk", -1);
  assert.deepEqual(pins, ["biz-home", "steward-desk", "warehouse-desk"]);

  pins = toggleMenuPin(pins, "doc-analyzer");
  pins = toggleMenuPin(pins, "decisions-gate");
  assert.equal(pins.length, BARISTA_MENU_MAX_PINS);

  // 6th pin is rejected cleanly
  pins = toggleMenuPin(pins, "market-floor");
  assert.equal(pins.length, BARISTA_MENU_MAX_PINS);

  // Unpinning works
  pins = toggleMenuPin(pins, "biz-home");
  assert.equal(pins.length, BARISTA_MENU_MAX_PINS - 1);
  assert.ok(!pins.includes("biz-home"));
});

test("Desk Cloud Toolboxes cover all 8 desks and keep Brand/Tool audits admin-only", () => {
  for (const desk of ALL_DESKS) {
    const tools = DESK_CLOUD_TOOLBOX[desk];
    assert.ok(tools.length >= 3, `${desk} should have at least 3 curated cloud/science tools`);
    for (const t of tools) {
      assert.notEqual(t.tab, "brand", `brand audit must be admin-only, found on ${desk}`);
      assert.notEqual(t.tab, "audit", `56-tool audit must be admin-only, found on ${desk}`);
    }
  }
  const adminTabs = ADMIN_CLOUD_TOOLS.map((t) => t.tab).sort();
  assert.deepEqual(adminTabs, ["audit", "brand"]);
});

test("BrandKit is gated to isAdmin and OfflineSyncBar no longer renders hardcoded GCP WORKBENCH", () => {
  const brandKitSrc = fs.readFileSync(path.join(ROOT, "src/pages/BrandKit.tsx"), "utf8");
  assert.ok(brandKitSrc.includes("if (!isAdmin)"), "BrandKit.tsx must gate on isAdmin");

  const barSrc = fs.readFileSync(path.join(ROOT, "src/components/app/OfflineSyncBar.tsx"), "utf8");
  assert.ok(!barSrc.includes("GCP WORKBENCH"), "OfflineSyncBar.tsx must not render hardcoded GCP WORKBENCH button");
  assert.ok(barSrc.includes("MenuBarCustomizerPopover"), "OfflineSyncBar.tsx must mount MenuBarCustomizerPopover");
});
