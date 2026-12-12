// Guards the voice and terminology decisions in docs/voice-and-terminology.md.
// Cheap, static checks on the user-facing source so the vocabulary cannot drift back.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|ts)$/.test(n)) out.push(p);
  }
  return out;
}
// Education content mirrors database content and is audited separately (see the glossary's follow-ups).
const SRC = walk("src").filter((f) => !f.includes("/education/") && !/\.generated\.ts$/.test(f));
const read = (f: string) => readFileSync(f, "utf8");
const code = (f: string) => read(f).split("\n").map((l) => (/^\s*(\/\/|\*|\/\*)/.test(l) ? "" : l));

// ---- the brand rule: a proper name, never translated, never 'Auctum' -------------------------------------------------
function walkAll(dir: string, re: RegExp, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) { if (n !== "node_modules" && n !== "screenshots" && n !== "migrations") walkAll(p, re, out); }
    else if (re.test(n)) out.push(p);
  }
  return out;
}
const BRAND_FILES = [
  ...walkAll("src", /\.(tsx?|css|json)$/), ...walkAll("supabase/functions", /\.(ts|json)$/), ...walkAll("worker", /\.ts$/),
  ...walkAll("docs", /\.md$/), ...walkAll("scripts", /\.(ts|mjs)$/).filter((f) => !/voice\.test|platform-e2e/.test(f)),
  "README.md", "index.html", "public/manifest.webmanifest", "public/sw.js", "wrangler.jsonc", "Dockerfile",
].filter((f) => !/voice-and-terminology\.md$/.test(f));
// the certificate issuer is a hashed field: its string must stay exactly as issued, only the displayed label changed
const HASHED_ISSUER = /issuer: "Auctum Learn"/;

test("the brand is written AUCTUM in prose, in every file and every language (identifiers and the hashed issuer are exempt)", () => {
  const bad: string[] = [];
  for (const f of BRAND_FILES) {
    read(f).split("\n").forEach((l, i) => {
      if (HASHED_ISSUER.test(l)) return;
      // 'Auctum' as a word, or lowercase 'auctum ' / "auctum's" in prose; the domain auctum.coffee, auctum:/auctum. keys and code identifiers are fine
      if (/(?<![A-Za-z0-9_$])Auctum(?![A-Za-z0-9_$])/.test(l) || /(?<![A-Za-z0-9_.:/@-])auctum(?=[ '\u2019,;])/.test(l)) bad.push(`${f}:${i + 1}`);
    });
  }
  assert.deepEqual(bad, []);
});

test("the full mark AUCTUM.COFFEE stands on its own: page titles, manifest, footer, nav lockup, certificate, email", () => {
  assert.match(read("index.html"), /<title>AUCTUM\.COFFEE — /);
  assert.match(read("index.html"), /og:site_name" content="AUCTUM\.COFFEE"/);
  const manifest = JSON.parse(read("public/manifest.webmanifest"));
  assert.equal(manifest.name, "AUCTUM.COFFEE");
  assert.match(read("src/components/Footer.tsx"), /© 2026 AUCTUM\.COFFEE/);
  assert.match(read("src/components/MarketingNav.tsx"), />AUCTUM\.COFFEE<\/span>/);
  assert.match(read("src/components/oss/LearnOps.tsx"), /<title>AUCTUM\.COFFEE certificate/);
  assert.match(read("src/components/oss/LearnOps.tsx"), HASHED_ISSUER);
  assert.match(read("supabase/functions/_shared/email.ts"), />AUCTUM\.COFFEE<\/p>/);
  assert.match(read("src/lib/brand.ts"), /BRAND_MARK = "AUCTUM\.COFFEE"/);
});

test("the brand is never translated: every locale file that names it names it AUCTUM", () => {
  // assistant UI strings, one per language
  const assist = read("src/components/copartner/SimpleAssistant.tsx");
  const titles = [...assist.matchAll(/^\s+(\w+): \{ title: "([^"]+)"/gm)];
  assert.ok(titles.length >= 2);
  for (const [, lang, t] of titles) assert.ok(/AUCTUM$/.test(t), `${lang} assistant title must end with AUCTUM: ${t}`);
  // Vietnamese lesson content and the locale table: no localized or transliterated form of the name
  for (const f of ["src/lib/education/content.vi.ts", "src/lib/education/i18n.ts", "src/components/copartner/SimpleAssistant.tsx"]) {
    const t = read(f).replace(/auctum:[\w:]+/g, "").replace(/useAuctumData/g, "");
    const forms = t.match(/auct[a-z]{1,3}m/gi) ?? [];
    for (const m of forms) assert.equal(m, "AUCTUM", `${f}: brand must be AUCTUM, found ${m}`);
  }
});

test("one term per concept: no 'Verified partner', 'group sell', or 'this release' in customer-facing copy", () => {
  const rules: Array<[RegExp, string]> = [
    [/verified partners?\b/i, "Verified relationship"],
    [/group[- ]sells?\b/i, "custom lot sale"],
    [/in this release|this release (records|only)|THIS RELEASE/, "Funding is coming soon"],
    [/\bsign[- ]?up free\b.*\blog ?in\b|\blogin\b(?! *\()/i, "sign in"],
  ];
  const bad: string[] = [];
  for (const f of SRC.filter((x) => /\/(pages|components)\//.test(x))) {
    code(f).forEach((l, i) => {
      if (/Invalid login|import |signUp\(|data-testid|useDirectPartners|ProfileVerifiedPartners|BadgePartner|DirectPartner|"partners"|tab=partners|Logins'|demo logins|\.login|login\(/.test(l)) return;
      for (const [re, use] of rules) if (re.test(l)) bad.push(`${f}:${i + 1} -> use "${use}"`);
    });
  }
  assert.deepEqual(bad, []);
});

test("the Foundry surfaces carry no exclamation marks and no hype words", () => {
  const files = [...SRC.filter((f) => f.includes("components/foundry/") || f.includes("components/patron/")), "src/pages/FoundryOverview.tsx", "src/pages/Patron.tsx", "src/lib/newFeatures.ts"];
  const hype = /\b(seamless|revolutionary|game[- ]chang\w+|cutting[- ]edge|world[- ]class|unleash|supercharge|best-in-class|amazing|awesome|incredible|unlock)\b/i;
  const bad: string[] = [];
  for (const f of files) {
    code(f).forEach((l, i) => {
      const prose = [...l.matchAll(/"([^"]{12,})"|`([^`]{12,})`|>([^<>{}]{12,})</g)].map((m) => m[1] ?? m[2] ?? m[3] ?? "");
      for (const s of prose) {
        if (/[A-Za-z]!(\s|$)/.test(s) && !/!=/.test(s)) bad.push(`${f}:${i + 1} exclamation`);
        if (hype.test(s)) bad.push(`${f}:${i + 1} hype`);
      }
    });
  }
  assert.deepEqual(bad, []);
});

test("Foundry fees are stated as decided and never as an invented record or statistic", () => {
  const o = read("src/pages/FoundryOverview.tsx") + read("src/pages/Pricing.tsx") + read("src/lib/newFeatures.ts");
  assert.ok(/farmers pay nothing/i.test(o));
  assert.ok(/coming soon/i.test(o));
  assert.ok(!/\b(record[- ]breaking|record[- ]setting)\b.*\$\d/i.test(o), "no record price may be quoted");
});

test("spelling is American in product files and English lesson content", () => {
  const bad: string[] = [];
  const EDU_EN = walk("src/lib/education").filter((f) => !/content\.vi\.ts$/.test(f));
  for (const f of [...SRC, ...EDU_EN]) {
    code(f).forEach((l, i) => {
      if (/value: "mould"/.test(l)) l = l.replace(/value: "mould"/, "");
      if (/\b(organisation|licence|enrolment|recognise|behaviour|favour(?!ite)|flavour|colour|judgement|mould|labelled(?!by)|odour|theatre|standardised|optimisation|defence|artefact|labour)s?\w*\b/i.test(l.replace(/\/\*.*?\*\//g, ""))) bad.push(`${f}:${i + 1}`);
    });
  }
  assert.deepEqual(bad, []);
});

// ---- platform audit 2026-10-29: wording that must not come back ----------------------------------------------------------
test("the member's own brand line is the full mark, never 'Powered by auctum.coffee'", () => {
  const bad = SRC.flatMap((f) => code(f).map((l, i) => (/Powered by auctum/i.test(l) ? `${f}:${i + 1}` : "")).filter(Boolean));
  assert.deepEqual(bad, []);
});

test("a fallback says either 'coming soon' (planned) or 'not switched on yet' (built, off), never both at once", () => {
  const bad = SRC.flatMap((f) => code(f).map((l, i) => (/coming soon[^"`]{0,30}not switched on/i.test(l) ? `${f}:${i + 1}` : "")).filter(Boolean));
  assert.deepEqual(bad, []);
});

test("retired wording stays retired: no 'autopsy', no unlabeled 'platform fee', no stale 5% lot fee in customer copy", () => {
  const bad: string[] = [];
  for (const f of SRC) code(f).forEach((l, i) => {
    if (/autopsy/i.test(l)) bad.push(`${f}:${i + 1} autopsy`);
    if (/["'`>][^"'`<]*platform fee/i.test(l)) bad.push(`${f}:${i + 1} platform fee`);
    if (/5% (lot|coordinator|platform) fee/i.test(l)) bad.push(`${f}:${i + 1} 5% fee`);
  });
  assert.deepEqual(bad, []);
});

test("Marketing Studio states who it is free for, matching the plan rules (farmers, roasters and shops)", () => {
  const s = read("src/components/oss/MarketingStudio.tsx");
  assert.doesNotMatch(s, /all personas/i);
  assert.match(s, /Free for farmers, roasters and shops/);
});

test("the persona studios are named Table Kit and Patron Atelier, with no hype or exclamation marks in their copy", () => {
  const s = read("src/lib/personaStudio.ts") + read("src/pages/PersonaStudio.tsx");
  assert.match(s, /title: "Table Kit"/);
  assert.match(s, /title: "Patron Atelier"/);
  // quoted strings and JSX text lines (text between tags that starts with a capital letter)
  const copy = [...s.matchAll(/"([^"\n]{12,})"|>([A-Z][a-z][^<{}\n]{10,})</g)].map((m) => m[1] ?? m[2]);
  assert.deepEqual(copy.filter((t) => /[A-Za-z]! |[a-z]!$|amazing|stunning|exclusive|luxury|\bconsumer\b/i.test(t) || /\bAuctum\b/.test(t)), []);
});
