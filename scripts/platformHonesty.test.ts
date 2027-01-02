import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { evaluateFloorSettlement, evaluateLotGate } from "../packages/domain/src/index.ts";
import { deskFetch, NOT_CONNECTED_CODE, readDesk } from "../src/lib/deskServer.ts";
import { isSampleKind, keepForStorage, matchSaveResults } from "../src/lib/deskRecordMatch.ts";

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(p) ? [p] : [];
  });
const src = files("src");
const read = (p: string) => readFileSync(p, "utf8");

const withFetch = async (reply: () => Response, run: () => Promise<void>) => {
  const real = globalThis.fetch;
  globalThis.fetch = (async () => reply()) as typeof fetch;
  try {
    await run();
  } finally {
    globalThis.fetch = real;
  }
};

test("every desk server call goes through deskFetch", () => {
  const bad = src.filter((p) => !p.endsWith("deskServer.ts") && /(^|[^\w.])fetch\(\s*[`"'](\/api|\/v1)\//m.test(read(p)));
  assert.deepEqual(bad, []);
});

test("a site without the desk server gives one plain problem, never a crash or a result", async () => {
  const replies = [
    () => new Response("<!doctype html>", { status: 200, headers: { "content-type": "text/html" } }),
    () => new Response("", { status: 405 }),
    () => new Response('{"error":"not found"}', { status: 404, headers: { "content-type": "application/json" } }),
  ];
  for (const r of replies) {
    await withFetch(r, async () => {
      const { data, problem } = await readDesk(await deskFetch("/v1/offers", { method: "POST", body: "{}" }));
      assert.equal(data, null);
      assert.equal(problem?.code, NOT_CONNECTED_CODE);
      assert.ok(problem?.detail && problem.remedy);
    });
  }
});

test("a real 404 from the desk server keeps its own reason", async () => {
  await withFetch(
    () => new Response('{"code":"LOT_NOT_FOUND","detail":"No such lot.","remedy":"Check the code."}', { status: 404, headers: { "content-type": "application/json" } }),
    async () => {
      const { problem } = await readDesk(await deskFetch("/v1/lots/x/gate"));
      assert.equal(problem?.code, "LOT_NOT_FOUND");
    },
  );
});

test("device calculations never touch the network", async () => {
  await withFetch(
    () => {
      throw new Error("network used");
    },
    async () => {
      const r = await readDesk<{ zaloMessageEn: string; sanitizedTranscript: string; netCashToFarmerUsd: string }>(
        await deskFetch("/api/collector/zalo-receipt", {
          method: "POST",
          body: JSON.stringify({ farmerAlias: "Plot 1", collectorHandle: "C", coffeeKg: 453.6, cupScore: 82.75, grossCoffeeUsd: "3500", fertilizerAdvanceUsd: "180", collectorSharePct: "14", marketBenchUsdPerLb: null, voiceTranscript: "call +84 912 345 678" }),
        }),
      );
      assert.equal(r.data?.netCashToFarmerUsd, "2830.0000");
      assert.ok(!r.data?.sanitizedTranscript.includes("912"));
      const bad = await deskFetch("/api/collector/zalo-receipt", { method: "POST", body: JSON.stringify({ coffeeKg: "x" }) });
      assert.equal(bad.status, 422);
    },
  );
});

test("the importer's floor check and the ship/hold gate agree at every score and price", () => {
  for (const cup of [65, 70, 74.5, 75, 79.75, 80, 86, 90])
    for (const bench of [1.11, 1.48, 2.6013])
      for (const paid of [1.1, 1.11, 1.7, 1.702, 2.99, 3]) {
        const desk = evaluateFloorSettlement({ cupScore: cup, weightKg: 1000, marketBenchPerLbUsd: bench, salePricePerLbUsd: 4, paidToFarmerPerLbUsd: paid, collectorShareOfUpsidePct: 10, daysSinceDelivery: 3 });
        const gate = evaluateLotGate({
          lotId: "L", cupScore: cup, netGrams: 1, cherryGrams: 5, paidUsdPerLb: paid.toFixed(4), marketBenchUsdPerLb: bench.toFixed(4), salePriceUsdPerLb: "4.0000",
          farmerDirectUpsidePct: "90.0000", daysSinceDelivery: 3, eudrPlotsValid: true, overlappingPlotIds: [], openCanopyAlerts: 0, documentWeightVariancePct: 0, sealMismatch: false, moisturePct: 11.5, auditOutcome: "pass",
        });
        assert.equal(desk.requiredFloorPerLbUsd, Number(gate.working.requiredFloorUsdPerLb));
        assert.equal(desk.flags.some((f) => f.code === "FLOOR_DEFICIT"), gate.reasons.some((r) => r.code === "FLOOR_DEFICIT"), `${cup} ${bench} ${paid}`);
      }
});

test("a record counts as saved only when the database returns the same hash", () => {
  const rec = (id: string) => ({ id, kind: "harvest_log", lotCode: "L", summary: "s", body: "{}", createdAt: "2027-01-01T00:00:00Z" });
  const out = matchSaveResults([rec("a"), rec("b"), rec("c"), rec("d")], new Map([["a", "1"], ["b", "2"], ["c", "3"]]), [
    { id: "a", status: "saved", sha256: "1" },
    { id: "b", status: "saved", sha256: "other" },
    { id: "c", status: "refused", reason: "no" },
  ]);
  assert.equal(out.get("a")?.saved, true);
  for (const k of ["b", "c", "d"]) assert.equal(out.get(k)?.saved, false);
  assert.ok([...matchSaveResults([rec("a")], new Map(), null).values()].every((o) => !o.saved));
});

test("trimming history never drops an unsaved record", () => {
  const rows = [...Array.from({ length: 150 }, (_, i) => ({ id: i, status: "pending" })), ...Array.from({ length: 50 }, (_, i) => ({ id: 200 + i, status: "synced" }))];
  const kept = keepForStorage(rows, 100);
  assert.equal(kept.filter((r) => r.status === "pending").length, 150);
  assert.equal(kept.length, 150);
});

test("the database accepts exactly the kinds that real desks queue", () => {
  const outbox = read("src/lib/syncOutbox.ts");
  const kinds = [...outbox.slice(outbox.indexOf("OutboxEntityType ="), outbox.indexOf("DisplayCurrency =")).matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
  const sql = read("supabase/migrations/20270107000000_desk_saved_records.sql");
  const allowed = [...sql.slice(sql.indexOf("kind in ("), sql.indexOf("lot_code ")).matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
  assert.deepEqual(new Set(allowed), new Set([...kinds.filter((k) => !isSampleKind(k)), "desk_audit"]));
});

test("member pages hold no invented figures", () => {
  const home = read("src/pages/AppHome.tsx");
  assert.doesNotMatch(home, /value: -?\d/, "a home page figure is typed into the code");
  assert.doesNotMatch(home, /ORD-\d|RV-\d|PO-\d/);
  const tiles = read("src/components/biz/DashboardBarista.tsx");
  assert.doesNotMatch(tiles, /tfFactor|4\.9★|38\.4|18,400|"142"/);
  const market = read("src/components/primitives/data.ts");
  assert.doesNotMatch(market, /target \* 0\.6/);
  for (const p of src) assert.doesNotMatch(read(p), /κ = 0\.\d|kappa 0\.\d/, p);
});

test("there is one sign-in, and it is the one the database knows", () => {
  for (const p of src) assert.doesNotMatch(read(p), /from "firebase\/(auth|firestore)"/, p);
});

test("desks that run on invented records say so", () => {
  for (const p of ["src/pages/StewardDesk.tsx", "src/pages/CollectorDesk.tsx", "src/pages/Trust.tsx", "src/components/map/GoogleMapsGuide.tsx"]) assert.match(read(p), /<SampleNotice>/, p);
  assert.match(read("src/pages/WarehouseDesk.tsx"), /Sample data\./);
});
