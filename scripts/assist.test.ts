/**
 * Unit checks for the Copartner's knowledge retrieval and the free simple assistant (run with `npm test`).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { expandQuery, knowledgeBlock, searchKnowledge } from "../supabase/functions/_shared/knowledge-search.ts";
import { PLATFORM_CORE, KNOWLEDGE_CHUNKS } from "../supabase/functions/_shared/copartner-knowledge.ts";
import { parseReply } from "../src/lib/assist/simple.ts";

test("the always-sent platform core stays compact; the expert bank is retrieved, not sent whole", () => {
  assert.ok(PLATFORM_CORE.length < 20000, `core is ${PLATFORM_CORE.length} chars`);
  assert.ok(KNOWLEDGE_CHUNKS.length > 100 && KNOWLEDGE_CHUNKS.every((c) => c.x.length <= 2600), "chunks are small");
  assert.ok(PLATFORM_CORE.includes("&tab="), "the core keeps the tool and tab deep links");
});

test("Vietnamese questions find the (mostly English) expert bank, accents optional", () => {
  assert.ok(expandQuery("lên men").includes("fermentation"));
  assert.ok(expandQuery("len men").includes("fermentation"), "works without accents too");
  const r = searchKnowledge("Lô Robusta của tôi đang lên men 48 giờ — làm sao để đạt 84 điểm?");
  assert.ok(r.length > 0 && r.some((c) => /ferment/i.test(c.t + c.x)), "fermentation guidance is retrieved");
  assert.ok(r.reduce((a, c) => a + c.x.length, 0) <= 9000, "within the default budget");
});

test("retrieval respects the budget and prefers the member's own guide", () => {
  const r = searchKnowledge("How do I map my plots for EUDR?", { budget: 3000, max: 3, prefer: ["guide:farmer"] });
  assert.ok(r.length >= 1 && r.length <= 3);
  assert.equal(r[0].s, "guide:farmer");
  assert.ok(knowledgeBlock(r).startsWith("<knowledge"));
  assert.deepEqual(searchKnowledge("the and of"), [], "stop words alone retrieve nothing");
});

test("the simple assistant's open-page marker becomes one safe button", () => {
  const r = parseReply("Phơi 5 ngày.\n[[open:/app/biz?tier=farmer&tool=harvest-log|Ghi sổ]]");
  assert.equal(r.text, "Phơi 5 ngày.");
  assert.deepEqual(r.open, { path: "/app/biz?tier=farmer&tool=harvest-log", label: "Ghi sổ" });
  assert.equal(parseReply("[[open://evil.example|x]]").open, null, "no off-site links");
  assert.equal(parseReply("[[open:https://evil.example|x]]").open, null);
  assert.equal(parseReply("Đang viết [[op").text, "Đang viết", "a half-streamed marker is hidden");
});
