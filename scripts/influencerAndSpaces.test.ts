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
  isValidTrackingCode,
  nextCollabStatus,
  rollupReferralAttribution,
  summarizeCreatorCollabs,
  type CreatorCollab,
  type SpaceReferralEvent,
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

test("isValidTrackingCode accepts zero-PII slugs and rejects invalid or email-like strings", () => {
  assert.equal(isValidTrackingCode("sp-25096b-maya"), true);
  assert.equal(isValidTrackingCode("qr_lot_01"), true);
  assert.equal(isValidTrackingCode("ab"), false);
  assert.equal(isValidTrackingCode("maya@example.com"), false);
  assert.equal(isValidTrackingCode(""), false);
  assert.equal(isValidTrackingCode(null), false);
});

test("rollupReferralAttribution computes exact integer-cent cost per touch and event counts", () => {
  const events: SpaceReferralEvent[] = [
    {
      id: "e1",
      tracking_code: FALLBACK_CREATOR_COLLABS[0].tracking_code,
      space_slug: FALLBACK_CREATOR_COLLABS[0].space_slug,
      lot_code: FALLBACK_CREATOR_COLLABS[0].lot_code,
      event_type: "space_visit",
      occurred_at: "2027-01-02T01:00:00Z",
    },
    {
      id: "e2",
      tracking_code: FALLBACK_CREATOR_COLLABS[0].tracking_code,
      space_slug: FALLBACK_CREATOR_COLLABS[0].space_slug,
      lot_code: FALLBACK_CREATOR_COLLABS[0].lot_code,
      event_type: "lot_view",
      occurred_at: "2027-01-02T01:01:00Z",
    },
    {
      id: "e3",
      tracking_code: FALLBACK_CREATOR_COLLABS[0].tracking_code,
      space_slug: FALLBACK_CREATOR_COLLABS[0].space_slug,
      lot_code: FALLBACK_CREATOR_COLLABS[0].lot_code,
      event_type: "cupping_join",
      occurred_at: "2027-01-02T01:02:00Z",
    },
    {
      id: "e4",
      tracking_code: FALLBACK_CREATOR_COLLABS[2].tracking_code,
      space_slug: FALLBACK_CREATOR_COLLABS[2].space_slug,
      event_type: "qr_scan",
      occurred_at: "2027-01-02T01:03:00Z",
    },
  ];

  const rollup = rollupReferralAttribution(FALLBACK_CREATOR_COLLABS, events);
  assert.equal(rollup.totalTouches, 4);
  assert.equal(rollup.byEventType.space_visit, 1);
  assert.equal(rollup.byEventType.lot_view, 1);
  assert.equal(rollup.byEventType.cupping_join, 1);
  assert.equal(rollup.byEventType.qr_scan, 1);

  const first = rollup.rows[0];
  assert.equal(first.totalTouches, 3);
  assert.equal(first.visits, 1);
  assert.equal(first.lotViews, 1);
  assert.equal(first.cuppingJoins, 1);
  assert.equal(first.costPerTouchUsd, "50.00");

  const second = rollup.rows[1];
  assert.equal(second.totalTouches, 0);
  assert.equal(second.costPerTouchUsd, "0.00");
});

test("Sprint 6 migration enforces RLS, insert-only referral events, and matching rollback", () => {
  const migPath = path.join(ROOT, "supabase/migrations/20270109000000_creator_collabs_and_attribution.sql");
  const rbPath = path.join(ROOT, "supabase/migrations/rollbacks/20270109000000_creator_collabs_and_attribution.rollback.sql");
  assert.ok(fs.existsSync(migPath), "Sprint 6 migration must exist");
  assert.ok(fs.existsSync(rbPath), "Sprint 6 rollback must exist");

  const sql = fs.readFileSync(migPath, "utf8");
  assert.ok(sql.includes("alter table public.marketing_campaigns enable row level security;"));
  assert.ok(sql.includes("alter table public.creator_collabs enable row level security;"));
  assert.ok(sql.includes("alter table public.space_referral_events enable row level security;"));
  assert.equal(/on\s+public\.space_referral_events\s+for\s+(update|delete)/i.test(sql), false);

  const studioSrc = fs.readFileSync(path.join(ROOT, "src/components/oss/MarketingStudioPro.tsx"), "utf8");
  assert.ok(studioSrc.includes('useTable<Campaign>("marketing_campaigns"'));
});

test("SpacesHub mounts SpaceInfluencerPanel and records ?ref= attribution", () => {
  const src = fs.readFileSync(path.join(ROOT, "src/components/social/SpacesHub.tsx"), "utf8");
  assert.ok(src.includes("SpaceInfluencerPanel"), "SpacesHub.tsx must render SpaceInfluencerPanel");
  assert.ok(src.includes("recordSpaceReferral"), "SpacesHub.tsx must call recordSpaceReferral on ?ref=");
});
