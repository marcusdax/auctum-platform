import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { DeskTool } from "../src/components/primitives/data.ts";
import { PERSONA_DESKS } from "../src/lib/personaDesks.ts";
import {
  CLOUD_ENGINE_GROUPS,
  CONSUMER_DESK_WORKFLOWS,
  DESK_CLASSIFICATIONS,
  DESK_CLASS_FILTERS,
  PATRON_DESK_WORKFLOWS,
  SHARED_SPINE_PILLARS,
  TOOL_CLUSTERS,
  canOperateDeskAsMember,
  filterDesksByClassificationAndQuery,
  groupToolsByCluster,
  isSharedSpineSlug,
  resolveInitialDesk,
  searchBizDirectory,
} from "../src/lib/bizArchitecture.ts";

function parseLockedTools(): Record<"farmer" | "roaster" | "shop", DeskTool[]> {
  const src = readFileSync(new URL("../src/components/primitives/data.ts", import.meta.url), "utf8");
  const out: Record<"farmer" | "roaster" | "shop", DeskTool[]> = { farmer: [], roaster: [], shop: [] };
  for (const m of src.matchAll(/\{\s*slug:\s*"([^"]+)",\s*name:\s*"([^"]+)",\s*desc:\s*"([^"]+)",\s*ownerTier:\s*"(farmer|roaster|shop)"/g)) {
    const ownerTier = m[4] as "farmer" | "roaster" | "shop";
    out[ownerTier].push({ slug: m[1], name: m[2], desc: m[3], ownerTier });
  }
  return out;
}

test("all 56 locked B2B tools (17 farmer, 19 roaster, 20 shop) partition cleanly across 4 clusters per tier with zero omissions or duplicates", () => {
  const LOCKED_TOOLS = parseLockedTools();
  const expectedCounts = { farmer: 17, roaster: 19, shop: 20 } as const;
  for (const tier of ["farmer", "roaster", "shop"] as const) {
    const registry = LOCKED_TOOLS[tier];
    assert.equal(registry.length, expectedCounts[tier], `${tier} tool count`);
    assert.equal(TOOL_CLUSTERS[tier].length, 4, `${tier} should have 4 functional clusters`);

    const grouped = groupToolsByCluster(tier, registry);
    const seenSlugs: string[] = [];
    for (const cluster of grouped) {
      assert.ok(cluster.tools.length > 0, `${tier}:${cluster.spec.id} must not be empty`);
      for (const tool of cluster.tools) seenSlugs.push(tool.slug);
    }

    assert.equal(seenSlugs.length, registry.length, `${tier} grouped tool count mismatch`);
    assert.equal(new Set(seenSlugs).size, registry.length, `${tier} duplicate tool in clusters`);
    assert.deepEqual(
      [...seenSlugs].sort(),
      registry.map((t) => t.slug).sort(),
      `${tier} exact slug parity`,
    );
  }
});

test("top shared cross-chain spine defines 5 pillars and covers all 14 Cloud Workbench engines", () => {
  assert.equal(SHARED_SPINE_PILLARS.length, 5);
  assert.deepEqual(
    SHARED_SPINE_PILLARS.map((p) => p.id),
    ["compliance", "pairing", "studio", "growth", "cloud"],
  );

  const cloudTabs = CLOUD_ENGINE_GROUPS.flatMap((g) => g.engines.map((e) => e.tab));
  const expectedCloudTabs = [
    "chat",
    "curriculum",
    "fermentation",
    "masternex",
    "brand",
    "ndvi",
    "audit",
    "decisions",
    "search",
    "docs",
    "audio",
    "images",
    "custody",
    "sci",
  ];
  assert.equal(cloudTabs.length, 14);
  assert.deepEqual([...cloudTabs].sort(), [...expectedCloudTabs].sort());
});

test("every desk in PERSONA_DESKS resolves cleanly and consumer/patron workflows avoid dead ends", () => {
  assert.equal(PERSONA_DESKS.length, 8);
  assert.equal(resolveInitialDesk("farmer", "standard", null), "farmer");
  assert.equal(resolveInitialDesk("farmer", "collector", null), "collector");
  assert.equal(resolveInitialDesk("roaster", "steward", null), "steward");
  assert.equal(resolveInitialDesk("roaster", "warehouse", null), "warehouse");
  assert.equal(resolveInitialDesk("shop", "standard", "steward"), "steward");
  assert.equal(resolveInitialDesk("shop", "standard", "collector"), "collector");
  assert.equal(resolveInitialDesk("shop", "standard", "warehouse"), "warehouse");

  assert.equal(canOperateDeskAsMember("farmer", "collector", false), true);
  assert.equal(canOperateDeskAsMember("farmer", "steward", false), false);
  assert.equal(canOperateDeskAsMember("roaster", "steward", false), true);
  assert.equal(canOperateDeskAsMember("roaster", "warehouse", false), true);
  assert.equal(canOperateDeskAsMember("shop", "steward", true), true);

  assert.ok(CONSUMER_DESK_WORKFLOWS.length >= 3);
  assert.ok(PATRON_DESK_WORKFLOWS.length >= 3);
  assert.equal(isSharedSpineSlug("marketing-studio"), true);
  assert.equal(isSharedSpineSlug("harvest-log"), false);
});

test("desk classification metadata covers all 8 desks and classification filter narrows cleanly", () => {
  assert.equal(DESK_CLASS_FILTERS.length, 5);
  for (const desk of PERSONA_DESKS) {
    const cls = DESK_CLASSIFICATIONS[desk.id];
    assert.ok(cls, `missing classification for ${desk.id}`);
    assert.ok(cls.classLabel.length > 0);
    assert.ok(cls.capacityLabel.length > 0);
    assert.ok(cls.workflowType.length > 0);
  }

  assert.equal(filterDesksByClassificationAndQuery(PERSONA_DESKS, "all", "").length, 8);
  assert.deepEqual(
    filterDesksByClassificationAndQuery(PERSONA_DESKS, "origin", "").map((d) => d.id),
    ["farmer", "collector"],
  );
  assert.deepEqual(
    filterDesksByClassificationAndQuery(PERSONA_DESKS, "commerce", "").map((d) => d.id),
    ["roaster", "shop"],
  );
  assert.deepEqual(
    filterDesksByClassificationAndQuery(PERSONA_DESKS, "sensory", "").map((d) => d.id),
    ["consumer", "patron"],
  );
  assert.deepEqual(
    filterDesksByClassificationAndQuery(PERSONA_DESKS, "institutional", "").map((d) => d.id),
    ["steward", "warehouse"],
  );
  assert.equal(
    filterDesksByClassificationAndQuery(PERSONA_DESKS, "all", "80/20").map((d) => d.id)[0],
    "collector",
  );
  assert.equal(
    filterDesksByClassificationAndQuery(PERSONA_DESKS, "all", "48-hour").map((d) => d.id)[0],
    "warehouse",
  );
});

test("searchBizDirectory finds tools across all B2B tiers, desks, and consumer/patron workflows", () => {
  const LOCKED_TOOLS = parseLockedTools();

  const recipeSearch = searchBizDirectory({
    query: "recipe",
    desks: PERSONA_DESKS,
    toolsByTier: LOCKED_TOOLS,
    classId: "all",
  });
  assert.ok(recipeSearch.hits.some((h) => h.kind === "tool" && h.slug === "recipe-versioning" && h.deskId === "roaster"));

  const marginSearch = searchBizDirectory({
    query: "margin",
    desks: PERSONA_DESKS,
    toolsByTier: LOCKED_TOOLS,
    classId: "all",
  });
  assert.ok(marginSearch.hits.some((h) => h.kind === "tool" && h.slug === "margin-dashboard" && h.deskId === "shop"));

  const workflowSearch = searchBizDirectory({
    query: "table kit",
    desks: PERSONA_DESKS,
    toolsByTier: LOCKED_TOOLS,
    classId: "all",
  });
  assert.ok(workflowSearch.hits.some((h) => h.kind === "workflow" && h.deskId === "consumer"));

  const scopedSearch = searchBizDirectory({
    query: "recipe",
    desks: PERSONA_DESKS,
    toolsByTier: LOCKED_TOOLS,
    classId: "origin",
  });
  assert.equal(scopedSearch.hits.some((h) => h.deskId === "roaster"), false);

  const emptySearch = searchBizDirectory({
    query: "zzznomatch",
    desks: PERSONA_DESKS,
    toolsByTier: LOCKED_TOOLS,
    classId: "all",
  });
  assert.equal(emptySearch.desks.length, 0);
  assert.equal(emptySearch.hits.length, 0);
});

test("bizArchitecture.ts has zero ?tier= query string links", () => {
  const src = readFileSync(new URL("../src/lib/bizArchitecture.ts", import.meta.url), "utf8");
  assert.doesNotMatch(src, /\?tier=/);
});
