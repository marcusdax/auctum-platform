import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { STUDIO_TABS } from "../src/lib/marketingEngine.ts";
import {
  buildCreatorAttributionUrl,
  buildCreatorBriefMarkdown,
  DEFAULT_FTC_DISCLOSURE,
  evaluateCreatorBrief,
  FALLBACK_CREATOR_COLLABS,
  nextCollabStatus,
  summarizeCreatorCollabs,
  type CreatorCollab,
} from "../src/lib/influencerEngine.ts";

const ROOT = process.cwd();

test("STUDIO_TABS exposes 9 modules including Journey Poster and Influencers & Spaces", () => {
  assert.equal(STUDIO_TABS.length, 9);
  assert.ok(STUDIO_TABS.some((t) => t.id === "influencers" && t.label === "Influencers & Spaces"));
  assert.ok(STUDIO_TABS.some((t) => t.id === "journey" && t.label === "Journey Poster"));
});

test("evaluateCreatorBrief enforces FTC disclosure, CA SB 122 AI label, Ring 4 isolation, and tracking slug", () => {
  for (const c of FALLBACK_CREATOR_COLLABS) {
    const v = evaluateCreatorBrief(c);
    assert.equal(v.pass, true, `Fallback collab ${c.id} should pass compliance gate`);
  }

  const bad: CreatorCollab = {
    id: "bad-1",
    creator_handle: "@test",
    creator_tier: "cupping_host",
    space_slug: "test-space",
    lot_code: "25-096B",
    deliverable: "Live Cupping",
    disclosure_tag: "Check out this coffee",
    uses_ai_visuals: true,
    ai_disclosure_included: false,
    compensation_usd: "100.00",
    status: "invited",
    tracking_code: "!",
    notes: "Include our Ring 4 price and supplier cost sheet",
  };

  const verdict = evaluateCreatorBrief(bad);
  assert.equal(verdict.pass, false);
  const codes = verdict.blocks.map((b) => b.code).sort();
  assert.deepEqual(codes, [
    "MISSING_FTC_DISCLOSURE",
    "MISSING_SB122_AI_LABEL",
    "MISSING_TRACKING_CODE",
    "RING4_PRICE_LEAK",
  ]);
});

test("summarizeCreatorCollabs computes exact integer-cent totals and disclosure pass rate", () => {
  const s = summarizeCreatorCollabs(FALLBACK_CREATOR_COLLABS);
  assert.equal(s.totalCount, 3);
  assert.equal(s.activeCount, 2);
  assert.equal(s.committedUsd, "375.00");
  assert.equal(s.liveUsd, "150.00");
  assert.equal(s.disclosurePassPct, 100);
  assert.equal(s.uniqueSpaces, 3);
});

test("nextCollabStatus cycles cleanly through all 5 lifecycle stages", () => {
  assert.equal(nextCollabStatus("invited"), "brief_accepted");
  assert.equal(nextCollabStatus("brief_accepted"), "in_review");
  assert.equal(nextCollabStatus("in_review"), "live");
  assert.equal(nextCollabStatus("live"), "completed");
  assert.equal(nextCollabStatus("completed"), "invited");
});

test("buildCreatorAttributionUrl and buildCreatorBriefMarkdown stay zero-PII and include mandatory disclosure", () => {
  const url = buildCreatorAttributionUrl("oakland-cupping-room", "25-096B", "sp-25096b-maya");
  assert.equal(
    url,
    "https://auctum.coffee/app/feed?tab=spaces&space=oakland-cupping-room&lot=25-096B&ref=sp-25096b-maya",
  );
  const md = buildCreatorBriefMarkdown({
    ...FALLBACK_CREATOR_COLLABS[0],
    disclosure_tag: DEFAULT_FTC_DISCLOSURE,
  });
  assert.ok(md.includes(DEFAULT_FTC_DISCLOSURE));
  assert.ok(md.includes("Compliance Gate:** PASS"));
  assert.ok(md.includes(url));
});

test("SpacesHub mounts SpaceInfluencerPanel for creator engagement in Spaces", () => {
  const src = fs.readFileSync(path.join(ROOT, "src/components/social/SpacesHub.tsx"), "utf8");
  assert.ok(src.includes("SpaceInfluencerPanel"), "SpacesHub.tsx must render SpaceInfluencerPanel");
});
