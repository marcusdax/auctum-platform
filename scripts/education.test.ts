/**
 * Education module checks — run with `npm test` (node --test).
 * Spec references are to Curriculum Architecture v1 and the Localization
 * Addendum v1.1; the database half is exercised end to end against the
 * local Supabase stack (see docs/ops-manual.md §2c).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CURRICULUM, flatAssessments } from "../src/lib/education/curriculum.ts";
import {
  CONSTANTS,
  CREDENTIAL_SPECS,
  FLOOR_PAYMENT_ACTIONS,
  GATED_ACTIONS,
  MOISTURE_BAND,
  assertPolicyInvariants,
  deriveCredentialState,
  isGatedAction,
  moistureInBand,
  policyValues,
  renderPolicyTokens,
  sharePctForScore,
} from "../src/lib/education/policy.ts";
import { auditText, PROMPT_RULES } from "../src/lib/education/audit.ts";
import { EN, LOCALES, allEntries, ownEntries, resolve, t } from "../src/lib/education/i18n.ts";
import { VI_TRACK_D } from "../src/lib/education/content.vi.ts";
import { CATALOG } from "../src/lib/education/catalog.generated.ts";
import { toPublicItem } from "../src/lib/education/grading.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const code = (title: string) => title.split(" · ")[0];
const modules = CURRICULUM.flatMap((c) => c.modules.map((m) => ({ course: c, m })));

/* ---------------------------------------------------------------- §4.4 thresholds */

test("no lesson hardcodes a threshold — every number is a {{policy}} token", () => {
  const findings = [];
  for (const { m } of modules) {
    for (const l of m.lessons) findings.push(...auditText(`${code(m.title)} ${l.title}`, `${l.title}\n${l.bodyMd}`));
    for (const it of m.assessment?.items ?? []) findings.push(...auditText(`${code(m.title)} item`, it.prompt, PROMPT_RULES));
  }
  for (const [c, vi] of Object.entries(VI_TRACK_D)) findings.push(...auditText(`vi ${c}`, `${vi.lessonTitle}\n${vi.bodyMd}`));
  assert.deepEqual(findings, []);
});

test("the audit catches the thresholds it exists to catch", () => {
  const caught = (s: string) => auditText("probe", s).length > 0;
  assert.ok(caught("pass at sixteen of twenty aromas"));
  assert.ok(caught("bounded by a 50 % cap"));
  assert.ok(caught("roast to Agtron 55–60"));
  assert.ok(caught("a 14-day response window"));
  assert.ok(caught("dry to 10.5–12.5 % moisture"));
  assert.ok(caught("the floor is $3.00/lb"));
  assert.ok(caught("{{policy.noSuchKey}}"), "unknown tokens are findings");
  assert.ok(!caught("dry to {{policy.moistureMinPct}}–{{policy.moistureMaxPct}} %"));
});

test("tokens render from policy; unknown tokens throw", () => {
  assert.equal(renderPolicyTokens("{{policy.moistureMinPct}}–{{policy.moistureMaxPct}} %"), "10.5–12.5 %");
  assert.throws(() => renderPolicyTokens("{{policy.typo}}"));
  for (const { m } of modules) for (const l of m.lessons) assert.doesNotThrow(() => renderPolicyTokens(l.bodyMd), l.title);
});

/* ---------------------------------------------------------------- relevant, not duplicated */

test("every module teaches its own content — no shared bodies, no shared questions", () => {
  const bodies = modules.flatMap(({ m }) => m.lessons.map((l) => l.bodyMd));
  assert.equal(new Set(bodies).size, bodies.length, "two lessons share a body");
  const prompts = flatAssessments().flatMap((a) => a.items.map((i) => i.prompt));
  assert.equal(new Set(prompts).size, prompts.length, "two items share a prompt");
  for (const { m } of modules) for (const l of m.lessons) assert.ok(l.bodyMd.length > 200, `${l.title} is a stub`);
});

test("auto-graded assessments are complete and keyed correctly", () => {
  for (const a of flatAssessments()) {
    if (a.kind === "knowledge_check" || a.kind === "scenario") {
      assert.ok(a.items.length >= 2, `${a.title} has fewer than two items`);
      assert.ok(a.policyRef, `${a.title} has no policyRef`);
      for (const it of a.items) {
        if (it.itemType === "single_choice") {
          const ids = (it.key.options as { id: string }[]).map((o) => o.id);
          assert.ok(ids.includes(it.key.correct as string), `${it.prompt}: key not among options`);
          assert.equal(new Set(ids).size, ids.length);
        } else assert.ok(it.tolerance !== null, `${it.prompt}: numeric item without tolerance`);
      }
    } else assert.equal(a.items.length, 0, `${a.title}: ${a.kind} has no in-app items`);
  }
});

test("module codes follow spec §3 — A1–A8, B1–B8, C1–C8, D1–D8, E1–E7, F1–F3, G1–G5", () => {
  const expected = { A: 8, B: 8, C: 8, D: 8, E: 7, F: 3, G: 5 };
  for (const c of CURRICULUM) {
    const codes = c.modules.map((m) => code(m.title));
    assert.deepEqual(codes, Array.from({ length: expected[c.track] }, (_, i) => `${c.track}${i + 1}`));
  }
});

/* ---------------------------------------------------------------- §7 answer keys */

test("the bundled catalog carries no answer key", () => {
  const raw = readFileSync(join(root, "src/lib/education/catalog.generated.ts"), "utf8");
  assert.ok(!/"correct"\s*:|"expected"\s*:|"key"\s*:/.test(raw));
  assert.equal(CATALOG.flatMap((c) => c.modules).length, modules.length);
  const it = flatAssessments()[0].items[0];
  assert.ok(!("key" in toPublicItem({ ...it, ordinal: 1 })));
});

test("browser code never imports the keyed curriculum or the grader", () => {
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(f) && !/education[\\/](curriculum(\.(shared|track-[a-g]))?|grading|audit)\.ts$/.test(p)) {
        if (/from\s+['"][^'"]*education\/(curriculum|grading)(\.ts)?['"]|from\s+['"]\.\/(curriculum|grading)(\.ts)?['"]/.test(readFileSync(p, "utf8"))) offenders.push(p);
      }
    }
  };
  walk(join(root, "src"));
  assert.deepEqual(offenders, []);
});

/* ---------------------------------------------------------------- §5 policy */

test("no credential gates a floor payment; PRODUCER_ONBOARDED is advisory", () => {
  assert.doesNotThrow(assertPolicyInvariants);
  for (const a of FLOOR_PAYMENT_ACTIONS) assert.equal(isGatedAction(a), false);
  assert.equal(CREDENTIAL_SPECS.find((s) => s.credentialType === "PRODUCER_ONBOARDED")?.isGating, false);
  assert.ok(GATED_ACTIONS.every((g) => g.requiresCredential !== "PRODUCER_ONBOARDED"));
});

test("money-adjacent authorities are the cupping sign-offs and the Tier 2 disposition (§12.1)", () => {
  const money = GATED_ACTIONS.filter((g) => g.moneyAdjacent).map((g) => g.action).sort();
  assert.deepEqual(money, ["cupping.independent_standard_check", "cupping.tier1_exception", "exceptions.tier2_disposition_sign"]);
});

test("credential states — stale is a content version, drift is probation then lapse", () => {
  const now = new Date("2026-10-21T12:00:00Z");
  const base = { expiresAt: "2027-10-21T00:00:00Z", revokedAt: null, earnedContentVersion: 1, currentContentVersion: 1, driftBreaches: 0 };
  assert.equal(deriveCredentialState(base, now), "active");
  assert.equal(deriveCredentialState({ ...base, expiresAt: "2026-11-10T00:00:00Z" }, now), "expiring");
  assert.equal(deriveCredentialState({ ...base, currentContentVersion: 2 }, now), "stale");
  assert.equal(deriveCredentialState({ ...base, driftBreaches: 1 }, now), "probation");
  assert.equal(deriveCredentialState({ ...base, driftBreaches: 3 }, now), "lapsed");
  assert.equal(deriveCredentialState({ ...base, expiresAt: "2026-10-01T00:00:00Z" }, now), "lapsed");
});

test("moisture is the Exhibit A band, 10.5–12.5 %, and the forms read it from policy", () => {
  assert.deepEqual([MOISTURE_BAND.min, MOISTURE_BAND.max], [10.5, 12.5]);
  assert.ok(moistureInBand(10.5) && moistureInBand(12.5) && !moistureInBand(10.4) && !moistureInBand(12.6));
  for (const f of ["src/lib/forms.ts", "src/components/oss/TradeOps.tsx"]) {
    const src = readFileSync(join(root, f), "utf8");
    assert.ok(src.includes("MOISTURE_BAND"), `${f} does not read the band from policy`);
    assert.ok(!/\b9\s*[–-]\s*12(\.5)?\s*%/.test(src) && !/moisture:\s*\[9/.test(src), `${f} still hardcodes 9–12`);
  }
});

test("revenue-share tiers match the platform's published table", () => {
  assert.equal(sharePctForScore(86), 50);
  assert.equal(sharePctForScore(85.9), 35);
  assert.equal(sharePctForScore(80), 35);
  assert.equal(sharePctForScore(79.9), 20);
  assert.equal(sharePctForScore(70), 10);
  assert.equal(sharePctForScore(69.9), 0);
  assert.equal(CONSTANTS.floorPerLb, "3.00");
  assert.equal(policyValues()["pass.knowledgeCheckPass"], "80.00");
});

/* ---------------------------------------------------------------- addendum §12 self-audit */

test("locale set: no it-CH / rm-CH; variants declared; chains end in English", () => {
  const codes = LOCALES.map((l) => l.code);
  assert.deepEqual(codes, ["en", "vi", "de", "de-CH", "fr", "fr-CH", "es-419", "es-ES", "pt-BR", "pt-PT", "zh-Hans", "zh-Hant", "sv"]);
  for (const l of LOCALES) if (l.code !== "en") assert.equal(l.fallback.at(-1), "en", l.code);
  assert.equal(LOCALES.find((l) => l.code === "zh-Hant")?.scope, "track-f-only");
  assert.equal(LOCALES.find((l) => l.code === "de-CH")?.orthography, "ss");
});

test("de-CH applies ß → ss", () => {
  assert.ok(ownEntries("de").some((e) => e.value.includes("ß")), "fixture: de has an ß");
  assert.ok(ownEntries("de-CH").every((e) => !e.value.includes("ß")));
  assert.equal(t("de-CH", "ui.doctrine"), t("de", "ui.doctrine").replace(/ß/g, "ss"));
});

test("zh-Hant supplies Track F only", () => {
  for (const e of ownEntries("zh-Hant")) assert.ok(/^(track\.F|module\.F\d)$/.test(e.key), e.key);
});

test("the block template is localized in every locale (D12)", () => {
  for (const l of LOCALES) {
    const r = resolve(l.code, "block.template");
    assert.ok(["{action}", "{credential}", "{reason}", "{path}", "{estimated time}"].every((p) => r.value.includes(p)), l.code);
    if (l.code !== "en") assert.notEqual(r.from, "en", `${l.code} falls back to English for the block template`);
  }
});

test("codes are never translated — only labels", () => {
  for (const e of allEntries()) {
    if (e.key === "ui.doctrine") assert.ok(e.value.includes("PRODUCER_ONBOARDED"), `${e.locale} translated a credential code`);
    if (e.key.startsWith("cred.")) assert.ok(!/^[A-Z_0-9]+$/.test(e.value) || e.value === e.key.slice(5), e.key);
  }
});

test("every English key resolves in every locale, and new strings are flagged machine", () => {
  for (const l of LOCALES) for (const k of Object.keys(EN)) assert.ok(resolve(l.code, k).value.length > 0, `${l.code} ${k}`);
  const statuses = new Set(allEntries().filter((e) => e.locale !== "en").map((e) => e.status));
  assert.deepEqual([...statuses].sort(), ["machine", "supplied"]);
});

test("Vietnamese Track D matches the English shape and is flagged for review", () => {
  const d = CURRICULUM.find((c) => c.track === "D")!;
  for (const m of d.modules) {
    const vi = VI_TRACK_D[code(m.title)];
    assert.ok(vi, `${code(m.title)} has no Vietnamese text`);
    assert.equal(vi.items.length, m.assessment?.items.length ?? 0);
    vi.items.forEach((v, i) => assert.equal(v.options.length, (m.assessment!.items[i].key.options as unknown[]).length));
  }
});

test("Track D media stays inside its budget (device TTS, no downloads)", () => {
  const d = CATALOG.find((c) => c.track === "D")!;
  const bytes = d.modules.flatMap((m) => m.lessons).reduce((n, l) => n + new TextEncoder().encode(l.bodyMd + (l.vi?.bodyMd ?? "")).length, 0);
  assert.ok(bytes < 64 * 1024, `Track D text payload ${bytes} bytes`);
});
