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

test("AUCTUM is uppercase in English prose (identifiers and the Vietnamese strings are exempt)", () => {
  const bad: string[] = [];
  for (const f of SRC) {
    code(f).forEach((l, i) => {
      if (/[À-ỹ]/.test(l) || /issuer: "Auctum/.test(l)) return;
      if (/(?<![A-Za-z])Auctum(?![A-Za-z])/.test(l.replace(/import .*/, ""))) bad.push(`${f}:${i + 1}`);
    });
  }
  assert.deepEqual(bad.filter((b) => !/\/(oss\/LearnOps|assist\/offline)/.test(b)), []);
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
  const files = [...SRC.filter((f) => f.includes("components/foundry/")), "src/pages/FoundryOverview.tsx", "src/lib/newFeatures.ts"];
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

test("spelling is American in product files", () => {
  const bad: string[] = [];
  for (const f of SRC) {
    code(f).forEach((l, i) => {
      if (/\b(organisation|licence|enrolment|recognise|behaviour|favour(?!ite))s?\b/i.test(l.replace(/\/\*.*?\*\//g, ""))) bad.push(`${f}:${i + 1}`);
    });
  }
  assert.deepEqual(bad, []);
});
