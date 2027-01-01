import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { GLOSSARY, GLOSSARY_IDS } from "../src/lib/glossary.ts";

const ROOT = process.cwd();

test("glossary covers all 28 Steward and Warehouse core terms with required 4-part fields", () => {
  assert.ok(GLOSSARY_IDS.length >= 28, `Expected at least 28 glossary terms, found ${GLOSSARY_IDS.length}`);
  for (const id of GLOSSARY_IDS) {
    const entry = GLOSSARY[id];
    assert.equal(entry.id, id);
    assert.ok(entry.term.trim().length > 0, `${id}: missing term`);
    assert.ok(entry.plainLabel.trim().length > 0, `${id}: missing plainLabel`);
    assert.ok(entry.whatItDoes.trim().length > 15, `${id}: whatItDoes too short`);
    assert.ok(entry.nextStep.trim().length > 15, `${id}: nextStep too short`);
    assert.ok(entry.whyItAddsValue.trim().length > 15, `${id}: whyItAddsValue too short`);

    const combined = `${entry.term} ${entry.plainLabel} ${entry.whatItDoes} ${entry.nextStep} ${entry.whyItAddsValue}`;
    assert.ok(!/[—–]/.test(combined), `${id}: avoid em/en dashes in plain-language popout copy`);
    assert.ok(!/\blogin\b/i.test(combined), `${id}: use sign in, not login`);
    assert.ok(!/zk_attest|strangler-fig|group sell|verified partner/i.test(combined), `${id}: forbidden jargon found`);

    if (entry.guideHref) {
      const target = path.join(ROOT, "public", entry.guideHref.replace(/^\//, ""));
      assert.ok(fs.existsSync(target), `${id}: guideHref target missing at ${target}`);
    }
  }
});

test("every TermExplain id referenced in src/ exists in GLOSSARY", () => {
  const srcDir = path.join(ROOT, "src");
  const referenced: string[] = [];

  function walk(dir: string) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.name.endsWith(".tsx") || ent.name.endsWith(".ts")) {
        const text = fs.readFileSync(full, "utf8");
        const re = /<TermExplain\s+[^>]*id="([^"]+)"/g;
        let m: RegExpExecArray | null;
        while ((m = re.exec(text))) referenced.push(m[1]);
      }
    }
  }

  walk(srcDir);
  assert.ok(referenced.length >= 20, `Expected >= 20 TermExplain usages in src/, found ${referenced.length}`);
  for (const id of referenced) {
    assert.ok(id in GLOSSARY, `Unknown TermExplain id="${id}"`);
  }
});
