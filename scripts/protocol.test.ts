/** Fermentation protocol vs roast profile split: dial partition, roast-only saves, legacy backfill mapping (run with `npm test`). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ALL_DIALS, PROCESS_DIALS, ROAST_DIALS, defaultValues, fromRecipeVersion, predict, toRecipeFields } from "../src/lib/foundry.ts";
import {
  GENESIS_HASH, KNOWN_DIAL_KEYS, PROCESS_KEYS, ROAST_KEYS, legacyProcessDials, mergeDials, nextProtocolVersion, planBackfill, processDials,
  protocolHashInput, protocolTier, protocolVersionIdFor, roastDials, sameProcess, toRoastFields, type LegacyRoastRow,
} from "../src/lib/protocol.ts";

const sql = readFileSync(new URL("../supabase/migrations/20261210000000_foundry_protocols.sql", import.meta.url), "utf8");

test("process and roast dials partition the 13 dials with no overlap", () => {
  assert.equal(PROCESS_KEYS.length, 9);
  assert.equal(ROAST_KEYS.length, 4);
  assert.deepEqual([...PROCESS_KEYS, ...ROAST_KEYS].sort(), ALL_DIALS.map((d) => d.key).sort());
  const v = defaultValues();
  assert.deepEqual(Object.keys(processDials(v)).sort(), [...PROCESS_KEYS].sort());
  assert.deepEqual(Object.keys(roastDials(v)).sort(), [...ROAST_KEYS].sort());
});

test("SQL backfill and TypeScript agree on the process dial keys and the tiers", () => {
  const m = /foundry_process_dials[\s\S]*?array\[([^\]]+)\]/.exec(sql);
  assert.ok(m, "key list found in the migration");
  const sqlKeys = [...m![1].matchAll(/'([a-z]+)'/g)].map((x) => x[1]);
  assert.deepEqual(sqlKeys, PROCESS_KEYS, "same keys, same order");
  assert.ok(sqlKeys.every((k) => KNOWN_DIAL_KEYS.has(k)));
  assert.ok(sql.includes("('HOUSE', 'SEMI', 'DE NOVO')"));
  assert.equal(sql.match(/'HOUSE', 'SEMI', 'DE NOVO'/g)!.length, 2); // column check + backfill case
});

test("migration is append-only and RLS matches recipe_versions", () => {
  for (const t of ["fermentation_protocols", "protocol_versions"]) assert.ok(sql.includes(`'${t}'`), t);
  assert.ok(sql.includes("execute function public.forbid_change()"));
  assert.ok(/enable row level security/.test(sql));
  assert.ok(sql.includes("with check (owner_id = auth.uid() or owner_id in (select profile_id from public.accounts where user_id = auth.uid()))"));
  assert.ok(!/update\s+public\.recipe_versions/i.test(sql), "legacy roast rows are never updated");
  assert.ok(!/delete\s+from\s+public\.recipe_versions/i.test(sql));
});

test("sameProcess ignores roast dials and reads missing keys as defaults", () => {
  const a = { ...defaultValues() };
  const b = { ...a, charge: 230, drop: 220, duration: 480, dtr: 12 };
  assert.ok(sameProcess(a, b));
  assert.ok(sameProcess({}, a));
  assert.ok(!sameProcess(a, { ...a, hours: 96 }));
});

test("a fermentation edit changes the protocol only; a roast edit changes the roast only", () => {
  const base = defaultValues();
  const tank = { ...base, hours: 96, temp: 18 };
  assert.ok(!sameProcess(base, tank));
  assert.deepEqual(roastDials(base), roastDials(tank));
  const roast = { ...base, charge: 215, dtr: 14 };
  assert.ok(sameProcess(base, roast));
  assert.notDeepEqual(roastDials(base), roastDials(roast));
});

test("toRoastFields stores roast dials only, a pointer, and the same columns as before", () => {
  const vals = { ...defaultValues(), hours: 96, charge: 212, drop: 205, duration: 540, dtr: 17 };
  const r = toRoastFields(vals, "accent", 300, "pv-1", "Process V2");
  const legacy = toRecipeFields(vals, "accent", 300);
  assert.equal(r.charge_temp_c, legacy.charge_temp_c);
  assert.equal(r.drop_temp_c, legacy.drop_temp_c);
  assert.equal(r.duration_s, legacy.duration_s);
  assert.equal(r.foundry.v, 2);
  assert.deepEqual(Object.keys(r.foundry.dials).sort(), [...ROAST_KEYS].sort());
  assert.equal(r.foundry.protocol_version_id, "pv-1");
  assert.equal(r.protocol_version_id, "pv-1");
  assert.equal(r.foundry.tier, predict(vals).tier); // the predicted cup still uses all 13 dials
  assert.match(r.notes, /roast on Process V2/);
  assert.equal(toRoastFields(vals, "accent", 300, null).protocol_version_id, null);
});

test("a v2 roast row still loads through fromRecipeVersion; process dials come from the protocol", () => {
  const vals = { ...defaultValues(), hours: 96, charge: 212, dtr: 17 };
  const r = toRoastFields(vals, "parallel", 120, "pv-9");
  const loaded = fromRecipeVersion({ charge_temp_c: r.charge_temp_c, drop_temp_c: r.drop_temp_c, duration_s: r.duration_s, foundry: r.foundry });
  assert.equal(loaded.values.charge, 212);
  assert.equal(loaded.values.dtr, 17);
  assert.equal(loaded.values.hours, defaultValues().hours); // not in the roast row
  assert.equal(loaded.mode, "parallel");
  const merged = mergeDials(processDials({ ...defaultValues(), hours: 96 }), loaded.values);
  assert.equal(merged.hours, 96);
  assert.equal(merged.charge, 212);
});

test("protocol versions chain from genesis and carry the tier", () => {
  const first = nextProtocolVersion(defaultValues(), []);
  assert.equal(first.version, 1);
  assert.equal(first.prevHash, GENESIS_HASH);
  const second = nextProtocolVersion({ ...defaultValues(), hours: 120, temp: 28 }, [{ version: 1, hash: "0xabc" }]);
  assert.equal(second.version, 2);
  assert.equal(second.prevHash, "0xabc");
  assert.equal(second.tier, protocolTier({ ...defaultValues(), hours: 120, temp: 28 }));
  assert.notEqual(
    protocolHashInput({ protocolId: "p", version: 1, dials: first.dials, tier: first.tier, prevHash: GENESIS_HASH, notes: null }),
    protocolHashInput({ protocolId: "p", version: 2, dials: first.dials, tier: first.tier, prevHash: GENESIS_HASH, notes: null }),
  );
});

/* ------------------------------------------------------------------ backfill mapping */

const row = (id: string, recipe: string, version: number, dials: Record<string, number> | null, extra: Partial<LegacyRoastRow> = {}): LegacyRoastRow => ({
  id, recipe_id: recipe, version, hash: `0xh-${id}`, owner_id: "owner-1", recipe_name: `Recipe ${recipe}`,
  foundry: dials ? { v: 1, tier: "SEMI", dials } : null, ...extra,
});
const full = (over: Record<string, number> = {}) => ({ ...defaultValues(), ...over });

test("legacyProcessDials keeps only numeric process keys", () => {
  assert.equal(legacyProcessDials(null), null);
  assert.equal(legacyProcessDials({ v: 1 }), null);
  assert.equal(legacyProcessDials({ dials: [1, 2] }), null);
  assert.equal(legacyProcessDials({ dials: { charge: 200, dtr: 20 } }), null); // roast keys only
  assert.deepEqual(legacyProcessDials({ dials: { hours: 72, charge: 200, temp: "21" as unknown as number, rest: 30 } }), { hours: 72, rest: 30 });
});

test("backfill: roast-only tweaks do not create protocol versions; process edits do; every roast row maps", () => {
  const rows = [
    row("a1", "R1", 1, full()),
    row("a2", "R1", 2, full({ charge: 215, dtr: 15 })), // roast-only change
    row("a3", "R1", 3, full({ hours: 96 })), // process change
    row("a4", "R1", 4, full({ hours: 96, drop: 200 })), // roast-only change
    row("a5", "R1", 5, full()), // back to the first process: a NEW protocol version (history is linear)
  ];
  const [p] = planBackfill(rows);
  assert.equal(p.versions.length, 3);
  assert.deepEqual(p.versions.map((v) => v.roastVersionIds), [["a1", "a2"], ["a3", "a4"], ["a5"]]);
  assert.deepEqual(p.versions.map((v) => v.version), [1, 2, 3]);
  assert.equal(p.versions[0].prev_hash, GENESIS_HASH);
  assert.equal(p.versions[1].prev_hash, "0xh-a1"); // chains to the previous protocol version's hash
  assert.equal(p.versions[2].prev_hash, "0xh-a3");
  assert.deepEqual(p.versions.map((v) => v.hash), ["0xh-a1", "0xh-a3", "0xh-a5"]); // inherits the source roast version's hash
  assert.equal(p.versions[0].tier, "SEMI");
  assert.deepEqual(Object.keys(p.versions[0].dials).sort(), [...PROCESS_KEYS].sort());
  assert.equal(p.name, "Process · Recipe R1");
  const mapped = p.versions.flatMap((v) => v.roastVersionIds).sort();
  assert.deepEqual(mapped, ["a1", "a2", "a3", "a4", "a5"]);
});

test("backfill: one protocol per recipe; non-Foundry rows, ownerless recipes and bad tiers are handled", () => {
  const rows = [
    row("b1", "R2", 1, null), // plain roast: nothing to copy
    row("b2", "R2", 2, full({ temp: 18 }), { foundry: { v: 1, tier: "BOGUS", dials: full({ temp: 18 }) } }),
    row("c1", "R3", 1, full(), { owner_id: null }), // sample / ownerless: skipped, same as the SQL
    row("d2", "R4", 2, full({ rest: 60 })),
    row("d1", "R4", 1, full({ rest: 60 })), // out-of-order input
  ];
  const plans = planBackfill(rows);
  assert.deepEqual(plans.map((p) => p.source_recipe_id).sort(), ["R2", "R4"]);
  const r2 = plans.find((p) => p.source_recipe_id === "R2")!;
  assert.equal(r2.versions.length, 1);
  assert.equal(r2.versions[0].tier, null); // unknown tier is not copied
  assert.deepEqual(r2.versions[0].roastVersionIds, ["b2"]);
  const r4 = plans.find((p) => p.source_recipe_id === "R4")!;
  assert.deepEqual(r4.versions.map((v) => v.roastVersionIds), [["d1", "d2"]]);
});

test("backfill never needs to modify the old rows: the plan only reads them", () => {
  const rows = [row("e1", "R5", 1, full()), row("e2", "R5", 2, full({ hours: 84 }))];
  const before = JSON.stringify(rows);
  planBackfill(rows);
  assert.equal(JSON.stringify(rows), before);
});

test("legacy roast rows resolve their protocol through the mapping; new rows through their pointer", () => {
  const links = [{ recipe_version_id: "a1", protocol_version_id: "pv-A" }];
  assert.equal(protocolVersionIdFor({ id: "a1" }, links), "pv-A");
  assert.equal(protocolVersionIdFor({ id: "zz" }, links), null);
  assert.equal(protocolVersionIdFor({ id: "n1", protocol_version_id: "pv-N" }, links), "pv-N");
  assert.equal(protocolVersionIdFor({ id: "n2", foundry: { v: 2, protocol_version_id: "pv-F" } }, links), "pv-F");
});

test("roast dial defaults are inside range for the exporter", () => {
  for (const d of ROAST_DIALS) assert.ok(d.default >= d.min && d.default <= d.max);
  assert.equal(PROCESS_DIALS.length, 9);
});
