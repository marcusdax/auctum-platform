#!/usr/bin/env node
/**
 * Generates the canonical AUCTUM.COFFEE vector logo kit, persona badges,
 * design-tokens.json, and high-resolution transparent PNG exports.
 *
 * Strictly adheres to AUCTUM brand tokens (src/index.css, src/lib/brand.ts,
 * public/favicon.svg, src/components/WaxSeal.tsx).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";

const ROOT = resolve(process.cwd());
const OUT_DIR = join(ROOT, "public", "brand");
mkdirSync(OUT_DIR, { recursive: true });

const TOKENS = {
  brand: {
    name: "AUCTUM",
    fullMark: "AUCTUM.COFFEE",
    domain: "auctum.coffee",
    tagline: "VERIFIED, FROM ORIGIN",
    brandLine: "AUCTUM.COFFEE · VERIFIED, FROM ORIGIN",
    entityLine: "© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.",
    subLine: "AUCTUM — THE TRUST ENGINE COMPANY",
    correspondenceEmail: "marcus@auctum.coffee",
    registryUrl: "https://auctum.coffee/trust",
    pronunciation: "/ˈôk-təm/ — n. [L., fr. augēre, to make greater]",
    definition1: "A platform where farmers, collectors, roasters, shops, importers, and drinkers write one ledger together.",
    definition2: "Verified, from origin — verification is a procedure, not a promise.",
  },
  colors: {
    ground: {
      parchment: "#F1F2EA",
      parchmentDeep: "#D5DAC6",
      printWhite: "#FFFFFF",
      ink: "#17231D",
      navy: "#1F2E33",
    },
    accent: {
      oxblood: "#8C2F22",
      oxbloodHover: "#A83B2B",
      sage: "#526055",
      slate: "#536056",
      gold: "#6D592D",
    },
    personaLadder: {
      farmer: { label: "01 · FARMER", hex: "#315C26" },
      collector: { label: "PARTNER · COLLECTOR DESK", hex: "#315C26" },
      roaster: { label: "02 · ROASTER", hex: "#1A6666" },
      shop: { label: "03 · SHOP / BAR", hex: "#1A3A6B" },
      cupper: { label: "04 · CUPPER / MEMBER", hex: "#5B3A8B" },
      patron: { label: "05 · PATRON", hex: "#7A5C14" },
      steward: { label: "06 · THE STEWARD", hex: "#4A3728" },
      trust: { label: "TRUST — THE HUB", hex: "#0F2244" },
    },
    status: {
      verified: "#27693B",
      review: "#7E5415",
      flagged: "#8C2F22",
    },
  },
  typography: {
    display: { family: "Fraunces", weights: [300, 400, 500, 600, 700], italicAccent: true },
    body: { family: "Archivo", weights: [400, 500, 600, 700] },
    mono: { family: "IBM Plex Mono", weights: [400, 500, 600], trackingUppercase: "0.14em" },
  },
  contrastPairsWcagAA: [
    { foreground: "#17231D", background: "#F1F2EA", ratio: "14.4:1", rating: "AAA" },
    { foreground: "#8C2F22", background: "#F1F2EA", ratio: "6.4:1", rating: "AA+" },
    { foreground: "#315C26", background: "#F1F2EA", ratio: "7.2:1", rating: "AAA" },
    { foreground: "#4A3728", background: "#F1F2EA", ratio: "10.3:1", rating: "AAA" },
    { foreground: "#F1F2EA", background: "#17231D", ratio: "14.4:1", rating: "AAA" },
    { foreground: "#536056", background: "#F1F2EA", ratio: "5.7:1", rating: "AA" },
  ],
  printSpecs: {
    guidesAndBrochures: { size: "US Letter", widthIn: 8.5, heightIn: 11, marginIn: 0.65 },
    letterheadUs: { size: "US Letter", widthIn: 8.5, heightIn: 11, marginIn: 0.75 },
    letterheadA4: { size: "A4", widthMm: 210, heightMm: 297, marginMm: 19 },
  },
};

writeFileSync(join(OUT_DIR, "design-tokens.json"), JSON.stringify(TOKENS, null, 2) + "\n", "utf8");

function makeSealSvg(strokeHex, idSuffix) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="512" height="512" fill="none" stroke="${strokeHex}" stroke-width="1.2">
  <circle cx="60" cy="60" r="56" stroke-dasharray="4 5"/>
  <circle cx="60" cy="60" r="45" stroke-dasharray="2 4"/>
  <path id="sealArc-${idSuffix}" d="M 60,60 m -37,0 a 37,37 0 1,1 74,0 a 37,37 0 1,1 -74,0" fill="none" stroke="none"/>
  <text font-family="'IBM Plex Mono', monospace" font-size="6.9" font-weight="500" letter-spacing="1.25" fill="${strokeHex}" stroke="none">
    <textPath href="#sealArc-${idSuffix}" startOffset="2%">AUCTUM · VERIFIED ORIGIN · AUCTUM ·</textPath>
  </text>
  <g stroke-linecap="round">
    <line x1="60" y1="38" x2="60" y2="82"/>
    <line x1="38" y1="60" x2="82" y2="60"/>
    <line x1="45" y1="45" x2="75" y2="75" stroke-width="0.8"/>
    <line x1="75" y1="45" x2="45" y2="75" stroke-width="0.8"/>
  </g>
  <path d="M60 30 L64 54 L60 60 L56 54 Z" fill="${strokeHex}" stroke="none"/>
  <path d="M60 90 L56 66 L60 60 L64 66 Z" stroke="${strokeHex}" fill="none"/>
  <circle cx="60" cy="60" r="4"/>
</svg>
`;
}

function makeHorizontalLockupSvg({ primary, secondary, accent, idSuffix }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 140" width="1280" height="280" fill="none">
  <g transform="translate(10, 10)" stroke="${primary}" stroke-width="1.2" fill="none">
    <circle cx="60" cy="60" r="56" stroke-dasharray="4 5"/>
    <circle cx="60" cy="60" r="45" stroke-dasharray="2 4"/>
    <path id="hArc-${idSuffix}" d="M 60,60 m -37,0 a 37,37 0 1,1 74,0 a 37,37 0 1,1 -74,0" fill="none" stroke="none"/>
    <text font-family="'IBM Plex Mono', monospace" font-size="6.9" font-weight="500" letter-spacing="1.25" fill="${primary}" stroke="none">
      <textPath href="#hArc-${idSuffix}" startOffset="2%">AUCTUM · VERIFIED ORIGIN · AUCTUM ·</textPath>
    </text>
    <g stroke-linecap="round">
      <line x1="60" y1="38" x2="60" y2="82"/>
      <line x1="38" y1="60" x2="82" y2="60"/>
      <line x1="45" y1="45" x2="75" y2="75" stroke-width="0.8"/>
      <line x1="75" y1="45" x2="45" y2="75" stroke-width="0.8"/>
    </g>
    <path d="M60 30 L64 54 L60 60 L56 54 Z" fill="${primary}" stroke="none"/>
    <path d="M60 90 L56 66 L60 60 L64 66 Z" stroke="${primary}" fill="none"/>
    <circle cx="60" cy="60" r="4"/>
  </g>
  <line x1="154" y1="26" x2="154" y2="114" stroke="${accent}" stroke-width="1.2" stroke-opacity="0.7"/>
  <text x="180" y="74" font-family="'Fraunces', Georgia, serif" font-size="44" font-weight="600" letter-spacing="3.5" fill="${primary}">AUCTUM.COFFEE</text>
  <text x="182" y="104" font-family="'IBM Plex Mono', monospace" font-size="13" font-weight="500" letter-spacing="3.6" fill="${secondary}">VERIFIED, FROM ORIGIN · THE TRUST ENGINE</text>
</svg>
`;
}

function makeStackedLockupSvg({ primary, secondary, accent, idSuffix }) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 250" width="920" height="500" fill="none">
  <g transform="translate(170, 12)" stroke="${primary}" stroke-width="1.2" fill="none">
    <circle cx="60" cy="60" r="56" stroke-dasharray="4 5"/>
    <circle cx="60" cy="60" r="45" stroke-dasharray="2 4"/>
    <path id="sArc-${idSuffix}" d="M 60,60 m -37,0 a 37,37 0 1,1 74,0 a 37,37 0 1,1 -74,0" fill="none" stroke="none"/>
    <text font-family="'IBM Plex Mono', monospace" font-size="6.9" font-weight="500" letter-spacing="1.25" fill="${primary}" stroke="none">
      <textPath href="#sArc-${idSuffix}" startOffset="2%">AUCTUM · VERIFIED ORIGIN · AUCTUM ·</textPath>
    </text>
    <g stroke-linecap="round">
      <line x1="60" y1="38" x2="60" y2="82"/>
      <line x1="38" y1="60" x2="82" y2="60"/>
      <line x1="45" y1="45" x2="75" y2="75" stroke-width="0.8"/>
      <line x1="75" y1="45" x2="45" y2="75" stroke-width="0.8"/>
    </g>
    <path d="M60 30 L64 54 L60 60 L56 54 Z" fill="${primary}" stroke="none"/>
    <path d="M60 90 L56 66 L60 60 L64 66 Z" stroke="${primary}" fill="none"/>
    <circle cx="60" cy="60" r="4"/>
  </g>
  <line x1="120" y1="150" x2="340" y2="150" stroke="${accent}" stroke-width="1" stroke-opacity="0.75"/>
  <text x="230" y="196" text-anchor="middle" font-family="'Fraunces', Georgia, serif" font-size="38" font-weight="600" letter-spacing="3.5" fill="${primary}">AUCTUM.COFFEE</text>
  <text x="230" y="226" text-anchor="middle" font-family="'IBM Plex Mono', monospace" font-size="12" font-weight="500" letter-spacing="3.4" fill="${secondary}">VERIFIED, FROM ORIGIN</text>
</svg>
`;
}

/** Badge text goes inside SVG/XML: a bare "&" or "<" makes browsers reject the whole image. */
const xmlEscape = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function makePersonaBadgeSvg({ kicker, title, sub, accentHex }) {
  kicker = xmlEscape(kicker);
  title = xmlEscape(title);
  sub = xmlEscape(sub);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 112" width="840" height="224" fill="none">
  <rect x="1" y="1" width="418" height="110" fill="#F1F2EA" stroke="#17231D" stroke-opacity="0.18" stroke-width="1.2"/>
  <rect x="1" y="1" width="9" height="110" fill="${accentHex}"/>
  <text x="28" y="34" font-family="'IBM Plex Mono', monospace" font-size="11" font-weight="600" letter-spacing="2.4" fill="${accentHex}">${kicker}</text>
  <text x="28" y="68" font-family="'Fraunces', Georgia, serif" font-size="26" font-weight="600" fill="#17231D">${title}</text>
  <text x="28" y="92" font-family="'IBM Plex Mono', monospace" font-size="10.5" font-weight="400" letter-spacing="1.4" fill="#536056">${sub}</text>
</svg>
`;
}

const SVGS = {
  "auctum-seal-ink.svg": makeSealSvg("#17231D", "ink"),
  "auctum-seal-parchment.svg": makeSealSvg("#F1F2EA", "parchment"),
  "auctum-seal-oxblood.svg": makeSealSvg("#8C2F22", "oxblood"),
  "auctum-seal-gold.svg": makeSealSvg("#6D592D", "gold"),
  "auctum-lockup-horizontal.svg": makeHorizontalLockupSvg({ primary: "#17231D", secondary: "#536056", accent: "#8C2F22", idSuffix: "light" }),
  "auctum-lockup-horizontal-inverse.svg": makeHorizontalLockupSvg({ primary: "#F1F2EA", secondary: "#A7B3A9", accent: "#8C2F22", idSuffix: "dark" }),
  "auctum-lockup-stacked.svg": makeStackedLockupSvg({ primary: "#17231D", secondary: "#536056", accent: "#8C2F22", idSuffix: "slight" }),
  "auctum-lockup-stacked-inverse.svg": makeStackedLockupSvg({ primary: "#F1F2EA", secondary: "#A7B3A9", accent: "#8C2F22", idSuffix: "sdark" }),
  "badge-collector-partner.svg": makePersonaBadgeSvg({
    kicker: "PARTNER · ORIGIN CORRIDOR",
    title: "Collector Desk",
    sub: "AUCTUM.COFFEE · FREE FOREVER · 2G OFFLINE-FIRST",
    accentHex: "#315C26",
  }),
  "badge-door06-steward.svg": makePersonaBadgeSvg({
    kicker: "DOOR 06 · IMPORTER & EXPORTER DESK",
    title: "The Steward",
    sub: "AUCTUM.COFFEE · 4-RING SOVEREIGN SHIELD",
    accentHex: "#4A3728",
  }),
};

for (const [filename, content] of Object.entries(SVGS)) {
  writeFileSync(join(OUT_DIR, filename), content, "utf8");
}

// Render high-resolution PNG versions with real Google Fonts loaded in headless Chrome
const PNG_TARGETS = [
  { svg: "auctum-seal-ink.svg", png: "auctum-seal-ink.png", w: 1024, h: 1024, bg: "transparent" },
  { svg: "auctum-seal-parchment.svg", png: "auctum-seal-parchment.png", w: 1024, h: 1024, bg: "transparent" },
  { svg: "auctum-seal-oxblood.svg", png: "auctum-seal-oxblood.png", w: 1024, h: 1024, bg: "transparent" },
  { svg: "auctum-lockup-horizontal.svg", png: "auctum-lockup-horizontal.png", w: 1920, h: 420, bg: "transparent" },
  { svg: "auctum-lockup-horizontal-inverse.svg", png: "auctum-lockup-horizontal-inverse.png", w: 1920, h: 420, bg: "transparent" },
  { svg: "auctum-lockup-stacked.svg", png: "auctum-lockup-stacked.png", w: 1380, h: 750, bg: "transparent" },
  { svg: "auctum-lockup-stacked-inverse.svg", png: "auctum-lockup-stacked-inverse.png", w: 1380, h: 750, bg: "transparent" },
  { svg: "badge-collector-partner.svg", png: "badge-collector-partner.png", w: 1260, h: 336, bg: "transparent" },
  { svg: "badge-door06-steward.svg", png: "badge-door06-steward.png", w: 1260, h: 336, bg: "transparent" },
];

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-setuid-sandbox"],
});

try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  for (const t of PNG_TARGETS) {
    await page.setViewportSize({ width: t.w, height: t.h });
    const rawSvg = SVGS[t.svg].replace(/<\?xml[^>]*\?>/, "");
    await page.setContent(`<!doctype html>
<html>
<head>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;500;600;700&family=Fraunces:ital,opsz,wght@0,9..144,400..700;1,9..144,400..700&family=IBM+Plex+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    html, body { margin: 0; padding: 0; width: ${t.w}px; height: ${t.h}px; background: ${t.bg}; overflow: hidden; display: flex; align-items: center; justify-content: center; }
    svg { width: 100%; height: 100%; display: block; }
  </style>
</head>
<body>${rawSvg}</body>
</html>`, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: join(OUT_DIR, t.png), omitBackground: t.bg === "transparent" });
  }
} finally {
  await browser.close();
}

console.log(`Generated ${Object.keys(SVGS).length} SVGs, ${PNG_TARGETS.length} PNGs, and design-tokens.json in ${OUT_DIR}`);
