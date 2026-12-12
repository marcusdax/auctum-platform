#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { buildEudrFilingPack, type FilingPackContainerInput } from "../src/index.ts";

function parseArgs(argv: string[]) {
  const args: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--") && i + 1 < argv.length) {
      args[a.slice(2)] = argv[++i];
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
if (!args.input || !args.out) {
  console.error("Usage: auctum-filing-pack --input <container.json> --out <output-dir>");
  process.exit(2);
}

const raw = readFileSync(resolve(process.cwd(), args.input), "utf8");
const parsed = JSON.parse(raw) as FilingPackContainerInput;
const pack = buildEudrFilingPack(parsed);

if (!pack.valid) {
  console.error("FILING PACK BLOCKED:");
  for (const r of pack.blockedReasons) {
    console.error(`  [${r.code}] ${r.reason} -> Remedy: ${r.remedy}`);
  }
  process.exit(1);
}

const outDir = resolve(process.cwd(), args.out);
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, `${pack.containerId}.plots.geojson`), JSON.stringify(pack.geojson, null, 2));
writeFileSync(join(outDir, `${pack.containerId}.traces-dds.csv`), pack.tracesCsv);
writeFileSync(
  join(outDir, `${pack.containerId}.manifest.json`),
  JSON.stringify(
    {
      containerId: pack.containerId,
      iso6346: pack.iso6346,
      totalNetKg: pack.totalNetKg,
      plotCount: pack.plotCount,
      geojsonSha256: pack.geojsonSha256,
      csvSha256: pack.csvSha256,
      merkleRoot: pack.merkleRoot,
      packSha256: pack.packSha256,
      generatedAt: new Date().toISOString(),
    },
    null,
    2
  )
);

console.log(`FILING PACK OK container=${pack.containerId} plots=${pack.plotCount} packSha256=${pack.packSha256}`);
