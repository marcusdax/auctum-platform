import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NEW_FEATURES, featuresFor } from "../src/lib/newFeatures.ts";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const routes = [...app.matchAll(/path="([^"]+)"/g)].map((m) => m[1]).filter((p) => p !== "*");

test("every new feature links to a real route", () => {
  for (const f of NEW_FEATURES) {
    const path = f.to.split("?")[0];
    assert.ok(routes.includes(path), `${f.id} -> ${path}`);
  }
});

test("nothing links the admin console", () => {
  for (const f of NEW_FEATURES) assert.ok(!f.to.includes("/admin"), f.id);
  for (const file of ["../src/components/NewFeatures.tsx", "../src/components/Footer.tsx", "../src/pages/Home.tsx", "../src/pages/Doors.tsx"])
    assert.ok(!readFileSync(new URL(file, import.meta.url), "utf8").includes("/app/admin"), file);
});

test("no earning claims for switched-off programs", () => {
  for (const f of NEW_FEATURES) {
    const text = `${f.name} ${f.line} ${f.plan}`.toLowerCase();
    assert.ok(!/auctum earns (a|fees|commission)|creators? earn|apply to earn/.test(text), f.id);
  }
  const aff = NEW_FEATURES.find((f) => f.id === "affiliate-links")!;
  assert.match(aff.note ?? "", /AUCTUM earns nothing/);
});

test("every door has new features, ids unique", () => {
  for (const d of ["farmer", "roaster", "shop", "consumer"] as const) assert.ok(featuresFor(d).length > 0);
  assert.equal(new Set(NEW_FEATURES.map((f) => f.id)).size, NEW_FEATURES.length);
});
