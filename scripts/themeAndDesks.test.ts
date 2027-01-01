import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { BURLAP_SWATCHES, COLOR_PALETTES } from "../src/lib/fabricTheme.ts";
import { PERSONA_DESKS } from "../src/lib/personaDesks.ts";

function walkSrc(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      walkSrc(full, out);
    } else if (/\.(tsx?|css|json|html)$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

const WATERMARKED_FILENAMES = [
  "images__17__56981dfd",
  "images__16__8ef80aae",
  "cream-pastel-texture-background-haircloth",
];

test("zero references in src/ to watermarked stock textures", () => {
  const files = walkSrc("src");
  const hits: string[] = [];
  for (const file of files) {
    const content = readFileSync(file, "utf8");
    for (const bad of WATERMARKED_FILENAMES) {
      if (content.includes(bad)) hits.push(`${file}:${bad}`);
    }
  }
  assert.deepEqual(hits, []);
});

test("all 12 clean burlap swatches exist in public/assets/aistudio/", () => {
  assert.equal(BURLAP_SWATCHES.length, 12);
  for (const swatch of BURLAP_SWATCHES) {
    assert.ok(swatch.url.startsWith("/assets/aistudio/"), `unexpected swatch url: ${swatch.url}`);
    const diskPath = join("public", swatch.url.slice(1));
    assert.ok(existsSync(diskPath), `missing swatch file on disk: ${diskPath}`);
    assert.match(swatch.previewColor, /^#[0-9A-Fa-f]{6}$/);
  }
});

test("all 8 AUCTUM color palettes define valid hex colors and RGB triplets", () => {
  assert.equal(COLOR_PALETTES.length, 8);
  const hexRe = /^#[0-9A-Fa-f]{6}$/;
  const rgbRe = /^\d{1,3} \d{1,3} \d{1,3}$/;
  for (const p of COLOR_PALETTES) {
    assert.match(p.parchment, hexRe, `${p.id}.parchment`);
    assert.match(p.parchmentRgb, rgbRe, `${p.id}.parchmentRgb`);
    assert.match(p.parchmentDeep, hexRe, `${p.id}.parchmentDeep`);
    assert.match(p.parchmentDeepRgb, rgbRe, `${p.id}.parchmentDeepRgb`);
    assert.match(p.ink, hexRe, `${p.id}.ink`);
    assert.match(p.inkRgb, rgbRe, `${p.id}.inkRgb`);
    assert.match(p.navy, hexRe, `${p.id}.navy`);
    assert.match(p.oxblood, hexRe, `${p.id}.oxblood`);
    assert.match(p.cFarmer, hexRe, `${p.id}.cFarmer`);
    assert.match(p.cRoaster, hexRe, `${p.id}.cRoaster`);
    assert.match(p.cShop, hexRe, `${p.id}.cShop`);
    assert.match(p.cConsumer, hexRe, `${p.id}.cConsumer`);
    assert.match(p.cPatron, hexRe, `${p.id}.cPatron`);
    assert.match(p.cTrust, hexRe, `${p.id}.cTrust`);
    assert.match(p.cSteward, hexRe, `${p.id}.cSteward`);
  }
});

test("all 8 PERSONA_DESKS routes exist in src/App.tsx", () => {
  assert.equal(PERSONA_DESKS.length, 8);
  const appSource = readFileSync("src/App.tsx", "utf8");
  for (const desk of PERSONA_DESKS) {
    assert.ok(
      appSource.includes(`path="${desk.route}"`),
      `missing App.tsx route for ${desk.id}: ${desk.route}`,
    );
  }
});

test("non-subscriber landing & chrome hide top GCP Workbench and Palette & Weave controls", () => {
  const layout = readFileSync("src/components/Layout.tsx", "utf8");
  assert.match(layout, /\{user && <OfflineSyncBar \/>\}/);
  assert.match(layout, /\{user && <ThemeStudioDrawer \/>\}/);

  const drawer = readFileSync("src/components/settings/ThemeStudioDrawer.tsx", "utf8");
  assert.match(drawer, /if \(!user\) return null;/);

  const nav = readFileSync("src/components/MarketingNav.tsx", "utf8");
  assert.doesNotMatch(nav, /to:\s*"\/cloud"|label:\s*"CLOUD AI"/);
  const primarySection = nav.slice(nav.indexOf("const PRIMARY_LINKS"), nav.indexOf("const ALL_LINKS"));
  assert.equal((primarySection.match(/to:/g) ?? []).length, 5);

  const footer = readFileSync("src/components/Footer.tsx", "utf8");
  assert.match(footer, /isAdmin[\s\S]*\["OFFICIAL BRAND & PRESS KIT", "\/brand"\][\s\S]*\["CLOUD WORKBENCH", "\/cloud"\]/);
  assert.match(footer, /\{user && \([\s\S]*PALETTE &amp; WEAVE/);

  const home = readFileSync("src/pages/Home.tsx", "utf8");
  assert.doesNotMatch(home, /to="\/cloud"/);
});
