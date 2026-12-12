import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FIRESTORE_RULES_AUDIT_CASES } from "../firestore.rules.test.ts";

const blueprint = JSON.parse(readFileSync("firebase-blueprint.json", "utf8")) as {
  entities: Record<string, unknown>;
  firestore: Record<string, { schema: { $ref: string }; description: string }>;
};
const rules = readFileSync("firestore.rules", "utf8");

test("firebase-blueprint collections all have explicit match blocks in firestore.rules", () => {
  assert.ok(Object.keys(blueprint.firestore).length >= 10);
  for (const collectionPath of Object.keys(blueprint.firestore)) {
    const leafName = collectionPath.split("/").slice(-2, -1)[0];
    assert.ok(
      rules.includes(`match /${leafName}/`) || rules.includes(`match ${collectionPath}`),
      `Missing match block in firestore.rules for blueprint path ${collectionPath}`
    );
  }
});

test("firestore.rules enforces default-deny, terminal locks, integer grams, segregated reviewer, and 4-decimal money", () => {
  assert.equal(FIRESTORE_RULES_AUDIT_CASES.length, 12);
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(rules, /isValidDecimalMoney/);
  assert.match(rules, /data\.netGrams is int && data\.netGrams > 0/);
  assert.match(rules, /data\.sampleWeightG is int && data\.sampleWeightG > 0/);
  assert.match(rules, /request\.resource\.data\.reviewedByActorId != resource\.data\.detectedByActorId/);
  assert.match(rules, /resource\.data\.status != 'submitted'/);
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.doesNotMatch(rules, /allow list:\s*if isSignedIn\(\)/);
});
