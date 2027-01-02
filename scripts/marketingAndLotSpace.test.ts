import assert from "node:assert/strict";
import test from "node:test";
import {
  DESK_PLAYBOOKS,
  DESK_UNIT_ECONOMICS,
  FALLBACK_CAMPAIGNS,
  formatCentsToUsd,
  nextCampaignStatus,
  parseUsdToCents,
  summarizeCampaignBudgets,
  type Campaign,
} from "../src/lib/marketingEngine.ts";
import {
  buildLotInventoryCsv,
  DESK_LOT_VIEWS,
  filterAndSortLots,
  type LotInventoryRow,
} from "../src/lib/lotSpaceEngine.ts";
import type { DeskTabId } from "../src/lib/bizArchitecture.ts";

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

test("all 8 desks have Marketing playbooks, unit economics, and LotSpace views", () => {
  for (const desk of ALL_DESKS) {
    assert.ok(DESK_PLAYBOOKS[desk]?.headline, `Missing playbook for ${desk}`);
    assert.ok((DESK_UNIT_ECONOMICS[desk]?.length ?? 0) >= 1, `Missing unit economics for ${desk}`);
    assert.ok(DESK_LOT_VIEWS[desk]?.headline, `Missing LotSpace view for ${desk}`);
    assert.ok(DESK_LOT_VIEWS[desk].qualityDimensions.length >= 2, `Missing quality dims for ${desk}`);
  }
});

test("integer-cent decimal budget helpers avoid floating-point drift", () => {
  assert.equal(parseUsdToCents("0.10"), 10);
  assert.equal(parseUsdToCents("0.20"), 20);
  assert.equal(formatCentsToUsd(parseUsdToCents("0.10") + parseUsdToCents("0.20")), "0.30");
  assert.equal(parseUsdToCents("$1,250.505"), 125051);
  assert.equal(parseUsdToCents("invalid"), 0);

  const sample: Campaign[] = [
    ...FALLBACK_CAMPAIGNS,
    {
      id: "camp-precision",
      name: "Precision Check",
      channel: "qr",
      status: "paused",
      start_date: "2027-02-01",
      end_date: "2027-02-10",
      budget: "0.30",
      notes: "",
    },
  ];
  const summary = summarizeCampaignBudgets(sample);
  assert.equal(summary.totalUsd, "450.30");
  assert.equal(summary.activeUsd, "120.00");
  assert.equal(summary.draftUsd, "80.00");
  assert.equal(summary.pausedUsd, "0.30");
  assert.equal(summary.completedUsd, "250.00");
  assert.equal(summary.byChannel.length, 4);
});

test("nextCampaignStatus cycles through draft -> active -> paused -> completed -> draft", () => {
  assert.equal(nextCampaignStatus("draft"), "active");
  assert.equal(nextCampaignStatus("active"), "paused");
  assert.equal(nextCampaignStatus("paused"), "completed");
  assert.equal(nextCampaignStatus("completed"), "draft");
});

test("filterAndSortLots filters by query/process and sorts text + numeric columns cleanly", () => {
  const rows: LotInventoryRow[] = [
    { lot_code: "LOT-10", producer: "Finca Sol", region: "Huila", species: "Arabica", process: "Washed", altitude: 1800, cup_score: 86.5, farmgate_per_lb: 4.2 },
    { lot_code: "LOT-2", producer: "Coop Alto", region: "Tarrazu", species: "Arabica", process: "Natural", altitude: 1650, cup_score: 88.2, farmgate_per_lb: 5.1 },
    { lot_code: "LOT-1", producer: "Finca Verde", region: "Cauca", species: "Arabica", process: "Washed", altitude: 1900, cup_score: 84.0, farmgate_per_lb: 3.8 },
  ];

  // Natural numeric collation on lot_code: LOT-1, LOT-2, LOT-10
  assert.deepEqual(
    filterAndSortLots(rows, { sortKey: "lot_code", sortDir: "ascending" }).map((r) => r.lot_code),
    ["LOT-1", "LOT-2", "LOT-10"],
  );

  // Numeric descending sort on cup_score
  assert.deepEqual(
    filterAndSortLots(rows, { sortKey: "cup_score", sortDir: "descending" }).map((r) => r.lot_code),
    ["LOT-2", "LOT-10", "LOT-1"],
  );

  // Combined query + process filter
  assert.deepEqual(
    filterAndSortLots(rows, { query: "finca", process: "Washed", sortKey: "farmgate_per_lb", sortDir: "descending" }).map((r) => r.lot_code),
    ["LOT-10", "LOT-1"],
  );
});

test("buildLotInventoryCsv quotes special characters and exports zero-PII columns", () => {
  const csv = buildLotInventoryCsv([
    {
      lot_code: "25-096B",
      producer: 'Finca "La Palma", Coop',
      region: "Huila",
      species: "Bourbon",
      process: "Washed",
      altitude: "1850",
      cup_score: 87.5,
      farmgate_per_lb: 4.5,
    },
  ]);
  const lines = csv.split("\n");
  assert.equal(lines[0], "lot_code,producer,region,species,process,altitude,cup_score,farmgate_per_lb");
  assert.ok(lines[1].includes('"Finca ""La Palma"", Coop"'));
  assert.ok(!/email|phone|address/i.test(lines[0]));
});
