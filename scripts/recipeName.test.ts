import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_RECIPE_NAME, RECIPE_NAME_MAX, checkRecipeName } from "../src/lib/recipeName.ts";
import { readFileSync } from "node:fs";

test("a normal name is trimmed and whitespace is collapsed", () => {
  const r = checkRecipeName("  House   espresso ", []);
  assert.deepEqual(r, { ok: true, name: "House espresso" });
});

test("empty and whitespace-only names are refused", () => {
  for (const raw of ["", "   ", "\n\t"]) {
    const r = checkRecipeName(raw, []);
    assert.equal(r.ok, false);
  }
});

test("over-long names are refused at the limit + 1, accepted at the limit", () => {
  assert.equal(checkRecipeName("a".repeat(RECIPE_NAME_MAX), []).ok, true);
  assert.equal(checkRecipeName("a".repeat(RECIPE_NAME_MAX + 1), []).ok, false);
});

test("duplicates are refused case-insensitively, other recipes are fine", () => {
  assert.equal(checkRecipeName("house ESPRESSO", ["House espresso"]).ok, false);
  assert.equal(checkRecipeName("Filter", ["House espresso"]).ok, true);
});

test("the default first-recipe name is itself valid", () => {
  assert.equal(checkRecipeName(DEFAULT_RECIPE_NAME, []).ok, true);
});

test("the insert is scoped to the signed-in owner and the UI is wired into Versions and Foundry", () => {
  const rd = readFileSync(new URL("../src/components/oss/recipeData.ts", import.meta.url), "utf8");
  assert.match(rd, /from\("recipes"\)\.insert\(\{ name: name\.trim\(\), owner_id: profileId \}\)/);
  const bt = readFileSync(new URL("../src/components/primitives/biztools.tsx", import.meta.url), "utf8");
  assert.match(bt, /insert\(\{ name, owner_id: profileId \}\)/);
  assert.match(bt, /<NewRecipe empty/);
  const ff = readFileSync(new URL("../src/components/foundry/FlavorFoundry.tsx", import.meta.url), "utf8");
  assert.match(ff, /<NewRecipe empty/);
  assert.match(ff, /<NewRecipe existing=/);
});

test("the open-box tool list uses the import / export wording", () => {
  const ob = readFileSync(new URL("../src/lib/openBox.ts", import.meta.url), "utf8");
  assert.match(ob, /Recipe Versioning & \.alog import \/ export/);
  assert.doesNotMatch(ob, /Recipe Versioning & \.alog import"/);
});
