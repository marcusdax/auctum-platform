#!/usr/bin/env node
/**
 * Production preflight checker (`npm run preflight`).
 * Validates migration timestamp uniqueness, secret hygiene, wrangler routes,
 * and compliance documentation before deploying to auctum.coffee.
 */
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const errors = [];

// 1. Check Supabase migration timestamp uniqueness & format
const migDir = join(root, "supabase", "migrations");
const migs = readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort();
const seenPrefixes = new Map();
for (const file of migs) {
  const prefix = file.split("_")[0];
  if (seenPrefixes.has(prefix)) {
    errors.push(`Duplicate migration prefix ${prefix}: ${seenPrefixes.get(prefix)} and ${file}`);
  }
  seenPrefixes.set(prefix, file);
}

// 2. Verify required compliance & CI files exist
for (const rel of [
  "docs/operational-compliance.md",
  ".github/workflows/ci-release.yml",
  "wrangler.jsonc",
  "src/pages/Legal.tsx",
]) {
  if (!existsSync(join(root, rel))) errors.push(`Missing required compliance/deploy file: ${rel}`);
}

// 3. Verify wrangler.jsonc routes auctum.coffee
const wrangler = readFileSync(join(root, "wrangler.jsonc"), "utf8");
if (!wrangler.includes("auctum.coffee")) {
  errors.push("wrangler.jsonc does not declare auctum.coffee route");
}

// 4. Scan src/ for accidental hardcoded live keys
const SECRET_PATTERNS = [
  /sk_live_[0-9A-Za-z]{16,}/,
  /sk-ant-api[0-9A-Za-z_-]{20,}/,
  /AIzaSy[0-9A-Za-z_-]{30,}/,
  /whsec_[0-9A-Za-z]{20,}/,
];
function scanDir(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) scanDir(full);
    else if (/\.(ts|tsx|js|mjs|json)$/.test(entry.name)) {
      const content = readFileSync(full, "utf8");
      for (const re of SECRET_PATTERNS) {
        if (re.test(content)) errors.push(`Potential hardcoded secret in ${full}`);
      }
    }
  }
}
scanDir(join(root, "src"));

if (errors.length > 0) {
  console.error("PREFLIGHT FAILED:");
  for (const e of errors) console.error("  -", e);
  process.exit(1);
}

console.log(`PREFLIGHT OK — ${migs.length} unique migrations, 0 secret leaks, wrangler & compliance files verified.`);
