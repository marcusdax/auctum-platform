/**
 * Unit checks for the OSS-completion sprint (run with `npm test`).
 * The database half runs end to end in scripts/platform-e2e.mjs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { choicesCsv, repeatsOf, runForm, surveyCsv, type SurveyRow } from "../src/lib/xlsform.ts";
import { toXForm, formListXml } from "../src/lib/xform.ts";
import { BUILT_IN_FORMS, FERMENTATION_FORM, HARVEST_FORM } from "../src/lib/forms.ts";
import { MOISTURE_BAND } from "../src/lib/education/policy.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (p: string) => readFileSync(join(root, p), "utf8");

test("select_multiple: values are checked against the choices; selected() and count-selected() work", () => {
  const s: SurveyRow[] = [
    { type: "select_multiple", name: "d", label: "D", choices: [{ value: "a", label: "A" }, { value: "b", label: "B" }] },
    { type: "calculate", name: "n", label: "n", calculation: "count-selected(${d})" },
    { type: "calculate", name: "hasB", label: "b?", calculation: "if(selected(${d}, 'b'), 'yes', 'no')" },
  ];
  const r = runForm(s, { d: "a b" });
  assert.equal(r.values.n, "2");
  assert.equal(r.values.hasB, "yes");
  assert.equal(runForm(s, { d: "a z" }).valid, false);
});

test("geopoint: latitude/longitude ranges are enforced", () => {
  const s: SurveyRow[] = [{ type: "geopoint", name: "g", label: "G" }];
  assert.equal(runForm(s, { g: "11.94 108.44 1480 6" }).valid, true);
  assert.equal(runForm(s, { g: "95 10" }).valid, false);
  assert.equal(runForm(s, { g: "nope" }).valid, false);
});

test("repeats: per-instance scope, validation per instance, sum() and count() across instances", () => {
  const r = runForm(HARVEST_FORM.survey, {
    plot: "p", harvest_date: "2026-01-01", today_iso: "2026-10-21", stage: "cherry", weight_kg: "120",
    "pickers#count": "2", "pickers[0].picker_name": "Lan", "pickers[0].picker_kg": "70", "pickers[1].picker_name": "Minh", "pickers[1].picker_kg": "50",
  });
  assert.equal(r.values.pickers_kg, "120");
  assert.equal(r.valid, true, JSON.stringify(r.fields.filter((f) => f.error)));
  const bad = runForm(HARVEST_FORM.survey, { plot: "p", harvest_date: "2026-01-01", today_iso: "2026-10-21", stage: "cherry", weight_kg: "1", "pickers#count": "1", "pickers[0].picker_name": "" });
  assert.ok(bad.fields.some((f) => f.key === "pickers[0].picker_name" && f.error === "Required."));
  const reps = repeatsOf(FERMENTATION_FORM.survey, { "readings#count": "2", "readings[0].hour": "0", "readings[1].hour": "36" });
  assert.deepEqual(reps.readings.map((x) => x.hour), ["0", "36"]);
});

test("the harvest form reads the Exhibit A moisture band from policy", () => {
  const m = HARVEST_FORM.survey.find((r) => r.name === "moisture_pct")!;
  assert.ok(m.constraint!.includes(String(MOISTURE_BAND.min)) && m.constraint!.includes(String(MOISTURE_BAND.max)));
  assert.ok(read("src/lib/forms.ts").includes("MOISTURE_BAND"));
});

test("XForm: binds, repeat template, XPath refs; every built-in converts", () => {
  for (const f of BUILT_IN_FORMS) assert.doesNotThrow(() => toXForm(f.form_id, f.version, f.title, f.survey));
  const x = toXForm(HARVEST_FORM.form_id, HARVEST_FORM.version, HARVEST_FORM.title, HARVEST_FORM.survey);
  assert.match(x, /<data id="harvest" version="2">/);
  assert.match(x, /<pickers jr:template=""><picker_name\/><picker_kg\/><\/pickers>/);
  assert.match(x, /<bind nodeset="\/data\/harvest_date" type="date" required="true\(\)" constraint="\. &lt;= today\(\)"/);
  assert.match(x, /relevant="\/data\/stage = 'cherry'"/);
  assert.match(x, /<bind nodeset="\/data\/meta\/instanceID" type="string" readonly="true\(\)" jr:preload="uid"\/>/);
  assert.throws(() => toXForm("x", 1, "x", [{ type: "calculate", name: "c", label: "c", calculation: "${nope} + 1" }]));
  assert.match(formListXml([{ formId: "harvest", name: "H", version: 2, hash: "md5:00", downloadUrl: "https://x/f.xml" }]), /<downloadUrl>https:\/\/x\/f\.xml<\/downloadUrl>/);
});

test("XLSForm export names list columns for select_multiple and repeats", () => {
  const csv = surveyCsv(HARVEST_FORM.survey);
  assert.match(csv, /select_multiple defects_list,defects/);
  assert.match(csv, /begin repeat,pickers/);
  assert.match(choicesCsv(HARVEST_FORM.survey), /defects_list,insect,Insect damage/);
});

test("Edge Function copies of shared modules are byte-identical to the browser's", () => {
  assert.equal(read("supabase/functions/_shared/merkle.ts"), read("src/lib/merkle.ts"));
  assert.equal(read("supabase/functions/_shared/xform.ts"), read("src/lib/xform.ts"));
});

test("tenant tables listed in the store match the tenant-RLS migration", () => {
  const sql = read("supabase/migrations/20261023000000_tenant_rls.sql");
  const store = read("src/lib/store.ts");
  for (const t of ["pos_sales", "subscribers", "campaigns", "loyalty_cards", "quality_inspections", "rfqs", "farm_logs"]) {
    assert.ok(sql.includes(`['${t}',`), `${t} missing from tenant RLS`);
    assert.ok(store.includes(`"${t}"`), `${t} missing from TENANT_TABLES`);
  }
});

test("Copartner: browser executors and server tool definitions name the same tools and tables", async () => {
  const { COPARTNER_TOOLS, READ_TABLES } = await import("../supabase/functions/_shared/copartner-tools.ts");
  const client = read("src/lib/copartner/tools.ts");
  const executors = [...client.matchAll(/^ {2}([a-z_]+): \{\r?\n {4}confirm: (true|false)/gm)].map((m) => m[1]);
  assert.deepEqual([...executors].sort(), COPARTNER_TOOLS.map((t: { name: string }) => t.name).sort());
  const clientTables = JSON.parse(client.match(/export const READ_TABLES = (\[[\s\S]*?\]) as const;/)![1].replace(/,\s*\]/, "]"));
  assert.deepEqual(clientTables, READ_TABLES);
  // reading and navigating run at once; everything that writes asks the member first
  const auto = [...client.matchAll(/^ {2}([a-z_]+): \{\r?\n {4}confirm: false/gm)].map((m) => m[1]).sort();
  assert.deepEqual(auto, ["get_learning_status", "get_my_account", "open_page", "read_my_records"]);
});

test("Copartner: the generated knowledge bank is current and keeps trade advice lawful", () => {
  const gen = read("supabase/functions/_shared/copartner-knowledge.ts");
  const expert = read("docs/copartner/expert-profiles.md").replace(/\r\n/g, "\n");
  assert.ok(gen.includes(JSON.stringify(expert)), "run node scripts/gen-copartner-knowledge.mjs");
  assert.ok(!/circumvent|loophole/i.test(expert));
  for (const slug of ["customer-feed", "review-aggregation", "cooperative-purchase", "harvest-log", "learn-catalog"]) assert.ok(gen.includes(`tool=${slug}`), slug);
});
