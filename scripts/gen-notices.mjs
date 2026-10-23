// Writes public/third-party-notices.txt: the licence notice of every package shipped in the web
// bundle (production dependencies and what they depend on). MIT/BSD/Apache-style licences require
// the notice to travel with copies of the software; this file does that without any on-page credits.
// Runs before every build (npm "prebuild").
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const seen = new Map();

function walk(name) {
  if (seen.has(name)) return;
  const dir = join(root, "node_modules", name);
  const file = join(dir, "package.json");
  if (!existsSync(file)) return;
  const p = JSON.parse(readFileSync(file, "utf8"));
  const licenceFile = readdirSync(dir).find((f) => /^(licen[cs]e|copying|notice)(\.|$)/i.test(f));
  seen.set(name, {
    version: p.version,
    license: typeof p.license === "string" ? p.license : p.license?.type ?? "see text",
    text: licenceFile ? readFileSync(join(dir, licenceFile), "utf8").trim() : "",
    homepage: p.homepage ?? (typeof p.repository === "string" ? p.repository : p.repository?.url) ?? "",
  });
  for (const dep of Object.keys(p.dependencies ?? {})) walk(dep);
}
for (const dep of Object.keys(pkg.dependencies ?? {})) walk(dep);

const out = [
  "Auctum — third-party software notices",
  "",
  "The Auctum web app includes the open-source packages below. Each is used under its own licence,",
  "reproduced here as the licence requires. Map data © OpenStreetMap contributors (ODbL); map tiles",
  "by OpenFreeMap (openfreemap.org) using OpenMapTiles.",
  "",
];
for (const [name, m] of [...seen.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  out.push("=".repeat(78), `${name} ${m.version} — ${m.license}${m.homepage ? `\n${m.homepage.replace(/^git\+/, "")}` : ""}`, "", m.text || `Licensed under ${m.license}.`, "");
}
writeFileSync(join(root, "public", "third-party-notices.txt"), out.join("\n"));
console.log(`third-party notices: ${seen.size} packages`);
