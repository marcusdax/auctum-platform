// The persona studio rules (src/lib/personaStudio.ts): who gets which studio, and where generation may appear.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { REAL_DATA_ONLY, STUDIOS, studioFor } from "../src/lib/personaStudio.ts";

test("Cuppers get the Table Kit, Cupper Pro its Pro variant, Patrons the Atelier, businesses none", () => {
  assert.equal(studioFor("consumer", [])?.kind, "cupper");
  assert.equal(studioFor("consumer", ["consumer_free"])?.kind, "cupper");
  assert.equal(studioFor("consumer", ["cupper_pro"])?.kind, "cupper_pro");
  assert.equal(studioFor("patron", [])?.kind, "patron");
  for (const p of ["farmer", "roaster", "shop"] as const) assert.equal(studioFor(p, ["roaster_pro"]), null);
  assert.equal(studioFor(null, []), null);
});

test("only Cupper Pro may be offered cover drafts; the free Cupper and the Patron never are", () => {
  assert.equal(STUDIOS.cupper.coverAi, false);
  assert.equal(STUDIOS.patron.coverAi, false);
  assert.equal(STUDIOS.cupper_pro.coverAi, true);
});

test("score, invite, provenance and name cards are real-data only, and their renderers take no image", () => {
  for (const k of ["scorecard", "invite", "provenance", "namecard"] as const) assert.ok(REAL_DATA_ONLY.includes(k));
  const src = readFileSync("src/lib/personaCards.ts", "utf8");
  // the only drawImage is the QR code
  assert.equal((src.match(/drawImage\(/g) ?? []).length, 1);
  assert.match(src, /g\.drawImage\(q,/);
  assert.doesNotMatch(src, /background|photo|ai_|AiDraft|publicUrl/i);
});

test("the studio page offers AI only through the cover editor, gated by the spec", () => {
  const src = readFileSync("src/pages/PersonaStudio.tsx", "utf8");
  assert.doesNotMatch(src, /AiPanel|ai\.generate/);
  assert.match(src, /aiAllowed=\{spec\.coverAi\}/);
});

test("each studio offers its locked outputs", () => {
  assert.deepEqual(STUDIOS.cupper.outputs.map((o) => o.key), ["cover", "scorecard", "invite"]);
  assert.deepEqual(STUDIOS.cupper_pro.outputs.map((o) => o.key), ["cover", "scorecard", "invite"]);
  assert.deepEqual(STUDIOS.patron.outputs.map((o) => o.key), ["cover", "provenance", "namecard"]);
});
