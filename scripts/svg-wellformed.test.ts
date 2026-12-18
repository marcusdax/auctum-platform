import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// Browsers refuse to draw an SVG that is not well-formed XML (the <img> shows as broken).
// The most common slip is a bare "&" in text, e.g. "IMPORTER & EXPORTER" instead of "&amp;".
const BARE_AMPERSAND = /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/;

function svgFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...svgFiles(p));
    else if (name.endsWith(".svg")) out.push(p);
  }
  return out;
}

test("every SVG under public/ escapes ampersands so browsers can render it", () => {
  const files = svgFiles("public");
  assert.ok(files.length > 0, "expected SVG files under public/");
  const broken = files.filter((f) => BARE_AMPERSAND.test(readFileSync(f, "utf8")));
  assert.deepEqual(broken, [], `unescaped "&" in: ${broken.join(", ")}`);
});
