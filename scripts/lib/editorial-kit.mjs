/**
 * Shared archival burlap-and-ledger editorial kit for AUCTUM.COFFEE PDFs.
 * Matches src/index.css, src/lib/brand.ts, and AUCTUM-Overview-Brochure.pdf.
 */
import { existsSync, readFileSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import QRCode from "qrcode";

export const REPO_ROOT = resolve(process.cwd());
export const PUBLIC_DIR = join(REPO_ROOT, "public");
export const BRAND_DIR = join(PUBLIC_DIR, "brand");
export const SCRATCH_DIR = resolve(process.env.AUCTUM_SCRATCH_DIR ?? join(REPO_ROOT, ".collateral-build"));
export const SCREENSHOT_DIR = join(SCRATCH_DIR, "screenshots");
export const OPT_IMG_DIR = join(SCRATCH_DIR, "opt-images");
export const DELIVERABLES_DIR = join(SCRATCH_DIR, "auctum-deliverables");

export function toDataUri(filePath) {
  let resolvedPath = filePath;
  if (extname(filePath).toLowerCase() === ".png" && !filePath.includes("/brand/")) {
    const optCandidate = join(OPT_IMG_DIR, basename(filePath, ".png") + ".jpg");
    if (existsSync(optCandidate)) resolvedPath = optCandidate;
  }
  const buf = readFileSync(resolvedPath);
  const ext = extname(resolvedPath).toLowerCase();
  const mime =
    ext === ".png"
      ? "image/png"
      : ext === ".jpg" || ext === ".jpeg"
      ? "image/jpeg"
      : ext === ".svg"
      ? "image/svg+xml"
      : "application/octet-stream";
  return `data:${mime};base64,${buf.toString("base64")}`;
}

export async function qrSvgDataUri(url, { dark = "#17231D", light = "#F1F2EA" } = {}) {
  const svg = await QRCode.toString(url, {
    type: "svg",
    margin: 1,
    width: 140,
    color: { dark, light },
    errorCorrectionLevel: "M",
  });
  return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
}

export function esc(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function badgeHtml(kind) {
  const map = {
    SCREENSHOT: { cls: "badge-shot", text: "SCREENSHOT" },
    DIAGRAM: { cls: "badge-diag", text: "DIAGRAM" },
    EXAMPLE: { cls: "badge-ex", text: "EXAMPLE" },
    ILLUSTRATION: { cls: "badge-ill", text: "ILLUSTRATION" },
    PLATE: { cls: "badge-plate", text: "EDITORIAL PLATE" },
  };
  const b = map[kind] ?? { cls: "badge-diag", text: kind };
  return `<span class="ev-badge ${b.cls}">${esc(b.text)}</span>`;
}

export function sealInlineSvg(color = "#17231D", size = 44, idSuffix = "s1") {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="${size}" height="${size}" fill="none" stroke="${color}" stroke-width="1.2">
    <circle cx="60" cy="60" r="56" stroke-dasharray="4 5"/>
    <circle cx="60" cy="60" r="45" stroke-dasharray="2 4"/>
    <path id="arc-${idSuffix}" d="M 60,60 m -37,0 a 37,37 0 1,1 74,0 a 37,37 0 1,1 -74,0" fill="none" stroke="none"/>
    <text font-family="'IBM Plex Mono', monospace" font-size="6.9" font-weight="500" letter-spacing="1.25" fill="${color}" stroke="none">
      <textPath href="#arc-${idSuffix}" startOffset="2%">AUCTUM · VERIFIED ORIGIN · AUCTUM ·</textPath>
    </text>
    <g stroke-linecap="round">
      <line x1="60" y1="38" x2="60" y2="82"/>
      <line x1="38" y1="60" x2="82" y2="60"/>
      <line x1="45" y1="45" x2="75" y2="75" stroke-width="0.8"/>
      <line x1="75" y1="45" x2="45" y2="75" stroke-width="0.8"/>
    </g>
    <path d="M60 30 L64 54 L60 60 L56 54 Z" fill="${color}" stroke="none"/>
    <path d="M60 90 L56 66 L60 60 L64 66 Z" stroke="${color}" fill="none"/>
    <circle cx="60" cy="60" r="4"/>
  </svg>`;
}

export const FOUR_RING_DIAGRAM_SVG = `<svg viewBox="0 0 760 270" width="100%" xmlns="http://www.w3.org/2000/svg" style="display:block;font-family:'IBM Plex Mono',monospace;">
  <rect x="0" y="0" width="760" height="270" fill="#F1F2EA" stroke="#17231D" stroke-opacity="0.18"/>
  <!-- Ring 4 -->
  <rect x="20" y="24" width="166" height="222" fill="#D5DAC6" fill-opacity="0.55" stroke="#315C26" stroke-width="1.5"/>
  <rect x="20" y="24" width="166" height="24" fill="#315C26"/>
  <text x="30" y="40" font-size="9.5" font-weight="600" fill="#F1F2EA" letter-spacing="1.4">RING 4 · ORIGIN NODE</text>
  <text x="30" y="68" font-size="9" font-weight="600" fill="#17231D">In-Country Vault</text>
  <text x="30" y="88" font-size="8.2" fill="#536056">• Farmer legal names</text>
  <text x="30" y="104" font-size="8.2" fill="#536056">• Phone &amp; MoMo IDs</text>
  <text x="30" y="120" font-size="8.2" fill="#536056">• Raw Zalo voice audio</text>
  <text x="30" y="136" font-size="8.2" fill="#536056">• Exact farmgate VND</text>
  <text x="30" y="164" font-size="8" font-weight="600" fill="#8C2F22">NEVER LEAVES DEVICE</text>
  <text x="30" y="178" font-size="8" fill="#536056">Redacted on handset</text>
  <text x="30" y="192" font-size="8" fill="#536056">before 2G transit.</text>
  <rect x="30" y="212" width="146" height="22" fill="#F1F2EA" stroke="#315C26" stroke-width="0.8"/>
  <text x="103" y="226" text-anchor="middle" font-size="8" font-weight="600" fill="#315C26">Collector Desk ($0)</text>

  <!-- Arrow 4 -> 3 -->
  <line x1="186" y1="135" x2="206" y2="135" stroke="#17231D" stroke-width="1.4"/>
  <polygon points="206,131 214,135 206,139" fill="#17231D"/>

  <!-- Ring 3 -->
  <rect x="214" y="24" width="166" height="222" fill="#F1F2EA" stroke="#4A3728" stroke-width="1.5"/>
  <rect x="214" y="24" width="166" height="24" fill="#4A3728"/>
  <text x="224" y="40" font-size="9.5" font-weight="600" fill="#F1F2EA" letter-spacing="1.4">RING 3 · STEWARD VAULT</text>
  <text x="224" y="68" font-size="9" font-weight="600" fill="#17231D">Exporter / Importer</text>
  <text x="224" y="88" font-size="8.2" fill="#536056">• WGS84 6-dec polygons</text>
  <text x="224" y="104" font-size="8.2" fill="#536056">• ISO 6346 seal &amp; BL OCR</text>
  <text x="224" y="120" font-size="8.2" fill="#536056">• FOB / CIF landed cost</text>
  <text x="224" y="136" font-size="8.2" fill="#536056">• GAP-3 pass-through</text>
  <text x="224" y="164" font-size="8" font-weight="600" fill="#4A3728">TENANT RLS ISOLATED</text>
  <text x="224" y="178" font-size="8" fill="#536056">Supplier lists and</text>
  <text x="224" y="192" font-size="8" fill="#536056">margins stay private.</text>
  <rect x="224" y="212" width="146" height="22" fill="#D5DAC6" stroke="#4A3728" stroke-width="0.8"/>
  <text x="297" y="226" text-anchor="middle" font-size="8" font-weight="600" fill="#4A3728">Door 06 · Steward Desk</text>

  <!-- Arrow 3 -> 2 -->
  <line x1="380" y1="135" x2="400" y2="135" stroke="#17231D" stroke-width="1.4"/>
  <polygon points="400,131 408,135 400,139" fill="#17231D"/>

  <!-- Ring 2 -->
  <rect x="408" y="24" width="166" height="222" fill="#F1F2EA" stroke="#1A6666" stroke-width="1.5"/>
  <rect x="408" y="24" width="166" height="24" fill="#1A6666"/>
  <text x="418" y="40" font-size="9.5" font-weight="600" fill="#F1F2EA" letter-spacing="1.4">RING 2 · BUYER GRANT</text>
  <text x="418" y="68" font-size="9" font-weight="600" fill="#17231D">Per-Lot Disclosure</text>
  <text x="418" y="88" font-size="8.2" fill="#536056">• Ed25519 Sealed Offer</text>
  <text x="418" y="104" font-size="8.2" fill="#536056">• EUDR DDS reference</text>
  <text x="418" y="120" font-size="8.2" fill="#536056">• GAB moisture &amp; FT-NIR</text>
  <text x="418" y="136" font-size="8.2" fill="#536056">• Optional cupper names</text>
  <text x="418" y="164" font-size="8" font-weight="600" fill="#1A6666">ZERO-PII PROOF CARD</text>
  <text x="418" y="178" font-size="8" fill="#536056">Proves compliance without</text>
  <text x="418" y="192" font-size="8" fill="#536056">revealing farm identity.</text>
  <rect x="418" y="212" width="146" height="22" fill="#F1F2EA" stroke="#1A6666" stroke-width="0.8"/>
  <text x="491" y="226" text-anchor="middle" font-size="8" font-weight="600" fill="#1A6666">Roaster / Café Buyer</text>

  <!-- Arrow 2 -> 1 -->
  <line x1="574" y1="135" x2="594" y2="135" stroke="#17231D" stroke-width="1.4"/>
  <polygon points="594,131 602,135 594,139" fill="#17231D"/>

  <!-- Ring 1 -->
  <rect x="602" y="24" width="138" height="222" fill="#17231D"/>
  <rect x="602" y="24" width="138" height="24" fill="#8C2F22"/>
  <text x="611" y="40" font-size="9.5" font-weight="600" fill="#F1F2EA" letter-spacing="1.2">RING 1 · PUBLIC</text>
  <text x="612" y="68" font-size="9" font-weight="600" fill="#F1F2EA">Proof Link &amp; Bag QR</text>
  <text x="612" y="88" font-size="8" fill="#D5DAC6">• Region &amp; harvest</text>
  <text x="612" y="104" font-size="8" fill="#D5DAC6">• Floor met (Y/N)</text>
  <text x="612" y="120" font-size="8" fill="#D5DAC6">• EUDR clean stamp</text>
  <text x="612" y="136" font-size="8" fill="#D5DAC6">• SHA-256 hash chain</text>
  <text x="612" y="164" font-size="8" font-weight="600" fill="#F1F2EA">OPEN VERIFICATION</text>
  <text x="612" y="178" font-size="8" fill="#A7B3A9">Anyone can verify</text>
  <text x="612" y="192" font-size="8" fill="#A7B3A9">without an account.</text>
  <rect x="612" y="212" width="118" height="22" fill="#F1F2EA"/>
  <text x="671" y="226" text-anchor="middle" font-size="8" font-weight="600" fill="#17231D">Cupper &amp; Patron</text>
</svg>`;

export const COLLECTOR_TO_STEWARD_FLOW_SVG = `<svg viewBox="0 0 760 154" width="100%" xmlns="http://www.w3.org/2000/svg" style="display:block;font-family:'IBM Plex Mono',monospace;">
  <rect x="0" y="0" width="760" height="154" fill="#F1F2EA" stroke="#17231D" stroke-opacity="0.18"/>
  <g transform="translate(18,22)">
    <rect width="130" height="108" fill="#FFFFFF" stroke="#315C26" stroke-width="1.3"/>
    <text x="10" y="22" font-size="8.5" font-weight="600" fill="#315C26">01 · PAIR HANDSET</text>
    <text x="10" y="42" font-size="8" fill="#17231D">15-min QR / Crockford</text>
    <text x="10" y="56" font-size="8" fill="#536056">Scoped to corridor</text>
    <text x="10" y="70" font-size="8" fill="#536056">Heartbeat 2G inbox</text>
    <text x="10" y="94" font-size="7.5" fill="#315C26">ONLINE OR OFFLINE</text>
  </g>
  <path d="M150 76 L166 76" stroke="#17231D" stroke-width="1.2"/><polygon points="166,72 173,76 166,80" fill="#17231D"/>
  <g transform="translate(173,22)">
    <rect width="130" height="108" fill="#FFFFFF" stroke="#315C26" stroke-width="1.3"/>
    <text x="10" y="22" font-size="8.5" font-weight="600" fill="#315C26">02 · WALK &amp; CHECK-IN</text>
    <text x="10" y="42" font-size="8" fill="#17231D">WGS84 6-dec polygon</text>
    <text x="10" y="56" font-size="8" fill="#536056">VI voice + Zalo split</text>
    <text x="10" y="70" font-size="8" fill="#536056">&gt;= 80% farmer share</text>
    <text x="10" y="94" font-size="7.5" fill="#8C2F22">PII REDACTED LOCAL</text>
  </g>
  <path d="M305 76 L321 76" stroke="#17231D" stroke-width="1.2"/><polygon points="321,72 328,76 321,80" fill="#17231D"/>
  <g transform="translate(328,22)">
    <rect width="130" height="108" fill="#FFFFFF" stroke="#315C26" stroke-width="1.3"/>
    <text x="10" y="22" font-size="8.5" font-weight="600" fill="#315C26">03 · GREEN GRADE</text>
    <text x="10" y="42" font-size="8" fill="#17231D">Dual-sided 350g scan</text>
    <text x="10" y="56" font-size="8" fill="#536056">Cat 1/2 defect count</text>
    <text x="10" y="70" font-size="8" fill="#536056">Moisture spec check</text>
    <text x="10" y="94" font-size="7.5" fill="#315C26">SHA-256 OUTBOX</text>
  </g>
  <path d="M460 76 L476 76" stroke="#17231D" stroke-width="1.2"/><polygon points="476,72 483,76 476,80" fill="#17231D"/>
  <g transform="translate(483,22)">
    <rect width="124" height="108" fill="#D5DAC6" stroke="#4A3728" stroke-width="1.3"/>
    <text x="10" y="22" font-size="8.5" font-weight="600" fill="#4A3728">04 · STEWARD DESK</text>
    <text x="10" y="42" font-size="8" fill="#17231D">Seal &amp; BL OCR check</text>
    <text x="10" y="56" font-size="8" fill="#536056">Logistics &amp; Demurrage</text>
    <text x="10" y="70" font-size="8" fill="#536056">GAB / FT-NIR / VaR</text>
    <text x="10" y="94" font-size="7.5" fill="#4A3728">DOOR 06 VAULT</text>
  </g>
  <path d="M609 76 L625 76" stroke="#17231D" stroke-width="1.2"/><polygon points="625,72 632,76 625,80" fill="#17231D"/>
  <g transform="translate(632,22)">
    <rect width="110" height="108" fill="#17231D"/>
    <text x="10" y="22" font-size="8.5" font-weight="600" fill="#F1F2EA">05 · SEALED</text>
    <text x="10" y="42" font-size="8" fill="#D5DAC6">Ed25519 Offer</text>
    <text x="10" y="56" font-size="8" fill="#D5DAC6">EU TRACES DDS</text>
    <text x="10" y="70" font-size="8" fill="#D5DAC6">Zero-PII Link</text>
    <text x="10" y="94" font-size="7.5" fill="#F1F2EA">VERIFIED LOT</text>
  </g>
</svg>`;

export function baseCss({ pageSize = "letter", margin = "0in" } = {}) {
  return `
  @import url('https://fonts.googleapis.com/css2?family=Archivo:wght@400;500;600;700&family=Fraunces:ital,opsz,wght@0,9..144,300..700;1,9..144,300..700&family=IBM+Plex+Mono:wght@400;500;600&display=swap');

  :root {
    --parchment: #F1F2EA;
    --parchment-deep: #D5DAC6;
    --ink: #17231D;
    --navy: #1F2E33;
    --oxblood: #8C2F22;
    --sage: #526055;
    --slate: #536056;
    --gold: #6D592D;
    --c-farmer: #315C26;
    --c-roaster: #1A6666;
    --c-shop: #1A3A6B;
    --c-consumer: #5B3A8B;
    --c-patron: #7A5C14;
    --c-steward: #4A3728;
    --c-trust: #0F2244;
    --st-verified: #27693B;
    --st-review: #7E5415;
    --st-flagged: #8C2F22;
    --hairline: rgba(23, 35, 29, 0.18);
    --hairline-dark: rgba(241, 242, 234, 0.2);
  }

  @page {
    size: ${pageSize};
    margin: ${margin};
  }

  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: var(--parchment);
    color: var(--ink);
    font-family: 'Archivo', -apple-system, BlinkMacSystemFont, sans-serif;
    font-size: 9.7pt;
    line-height: 1.5;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }

  .sheet {
    position: relative;
    width: ${pageSize === "A4" ? "210mm" : "8.5in"};
    height: ${pageSize === "A4" ? "297mm" : "11in"};
    padding: 0.58in 0.65in 0.58in 0.72in;
    background: var(--parchment);
    overflow: hidden;
    page-break-after: always;
    break-after: page;
    display: flex;
    flex-direction: column;
  }
  .sheet:last-child { page-break-after: auto; break-after: auto; }
  .sheet-dark { background: var(--ink); color: var(--parchment); }
  .sheet-white { background: #FFFFFF; color: var(--ink); }

  /* Left-edge spine */
  .spine-single {
    position: absolute;
    left: 0; top: 0; bottom: 0;
    width: 9px;
  }
  .spine-multi {
    position: absolute;
    left: 0; top: 0; bottom: 0;
    width: 10px;
    display: flex;
    flex-direction: column;
  }
  .spine-multi > span { flex: 1; display: block; }

  /* Typography */
  .display { font-family: 'Fraunces', Georgia, serif; font-weight: 500; letter-spacing: -0.015em; line-height: 1.08; margin: 0; }
  .display em { color: var(--oxblood); font-style: italic; font-weight: 500; }
  .sheet-dark .display em { color: #D98977; }
  .kicker {
    font-family: 'IBM Plex Mono', monospace;
    font-size: 7.5pt;
    font-weight: 600;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: var(--slate);
    margin: 0;
  }
  .sheet-dark .kicker { color: #A7B3A9; }
  .mono { font-family: 'IBM Plex Mono', monospace; }
  .deck { font-family: 'Fraunces', Georgia, serif; font-size: 11.2pt; line-height: 1.48; color: var(--navy); margin: 0; }
  .sheet-dark .deck { color: #D5DAC6; }

  h2.sec-h {
    font-family: 'Fraunces', Georgia, serif;
    font-size: 17.5pt;
    font-weight: 600;
    line-height: 1.15;
    margin: 4px 0 8px 0;
    color: var(--ink);
  }
  h3.sub-h {
    font-family: 'Fraunces', Georgia, serif;
    font-size: 11.5pt;
    font-weight: 600;
    margin: 0 0 5px 0;
    color: var(--ink);
  }
  p { margin: 0 0 7px 0; }
  ul.clean { margin: 0; padding-left: 15px; }
  ul.clean li { margin-bottom: 4px; }

  /* Running chrome */
  .run-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-bottom: 8px;
    margin-bottom: 14px;
    border-bottom: 1px solid var(--hairline);
    font-family: 'IBM Plex Mono', monospace;
    font-size: 7.3pt;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--slate);
  }
  .run-foot {
    margin-top: auto;
    padding-top: 8px;
    border-top: 1px solid var(--hairline);
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-family: 'IBM Plex Mono', monospace;
    font-size: 7pt;
    letter-spacing: 0.11em;
    color: var(--slate);
  }
  .sheet-dark .run-foot { border-top-color: var(--hairline-dark); color: #A7B3A9; }

  /* Rules, cards, grids */
  .rule { border: 0; border-top: 1px solid var(--hairline); margin: 12px 0; }
  .rule-ox { border: 0; border-top: 1.5px solid var(--oxblood); margin: 10px 0; }
  .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 11px; }
  .grid-12 { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 16px; }
  .grid-21 { display: grid; grid-template-columns: 0.85fr 1.15fr; gap: 16px; }

  .card {
    background: #FFFFFF;
    border: 1px solid var(--hairline);
    padding: 11px 13px;
  }
  .card-tint {
    background: var(--parchment-deep);
    border: 1px solid var(--hairline);
    padding: 11px 13px;
  }
  .card-accent {
    background: #FFFFFF;
    border: 1px solid var(--hairline);
    border-left: 3.5px solid var(--oxblood);
    padding: 10px 13px;
  }
  .card-dark {
    background: rgba(241, 242, 234, 0.06);
    border: 1px solid var(--hairline-dark);
    padding: 11px 13px;
  }

  /* Tables */
  table.ledger {
    width: 100%;
    border-collapse: collapse;
    font-size: 8.6pt;
  }
  table.ledger th {
    text-align: left;
    font-family: 'IBM Plex Mono', monospace;
    font-size: 7.2pt;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--slate);
    border-bottom: 1.5px solid var(--ink);
    padding: 5px 6px 5px 0;
  }
  table.ledger td {
    border-bottom: 1px solid var(--hairline);
    padding: 5.5px 6px 5.5px 0;
    vertical-align: top;
  }
  .sheet-dark table.ledger th { color: #A7B3A9; border-bottom-color: var(--hairline-dark); }
  .sheet-dark table.ledger td { border-bottom-color: var(--hairline-dark); color: var(--parchment); }

  /* Evidence badges & framed plates / screenshots */
  .ev-badge {
    display: inline-block;
    font-family: 'IBM Plex Mono', monospace;
    font-size: 6.7pt;
    font-weight: 600;
    letter-spacing: 0.13em;
    text-transform: uppercase;
    padding: 1.5px 6px;
    border: 1px solid currentColor;
    vertical-align: middle;
  }
  .badge-shot { color: #1A3A6B; background: rgba(26, 58, 107, 0.07); }
  .badge-diag { color: #4A3728; background: rgba(74, 55, 40, 0.08); }
  .badge-ex { color: #7E5415; background: rgba(126, 84, 21, 0.09); }
  .badge-ill { color: #5B3A8B; background: rgba(91, 58, 139, 0.08); }
  .badge-plate { color: #17231D; background: rgba(23, 35, 29, 0.06); }

  .figure {
    border: 1px solid var(--hairline);
    background: #FFFFFF;
    padding: 7px;
    margin: 8px 0;
  }
  .figure img {
    width: 100%;
    height: auto;
    display: block;
    border: 1px solid rgba(23, 35, 29, 0.1);
  }
  .fig-cap {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin-top: 6px;
    font-family: 'IBM Plex Mono', monospace;
    font-size: 7pt;
    letter-spacing: 0.08em;
    color: var(--slate);
  }

  .step-num {
    display: inline-block;
    font-family: 'IBM Plex Mono', monospace;
    font-size: 8pt;
    font-weight: 600;
    color: var(--parchment);
    background: var(--ink);
    padding: 2px 6px;
    margin-right: 6px;
  }
  .pill {
    display: inline-block;
    font-family: 'IBM Plex Mono', monospace;
    font-size: 7pt;
    font-weight: 600;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    padding: 2px 7px;
    border-radius: 2px;
  }
  .pill-ok { background: rgba(39,105,59,0.12); color: #27693B; }
  .pill-warn { background: rgba(126,84,21,0.12); color: #7E5415; }
  .pill-flag { background: rgba(140,47,34,0.12); color: #8C2F22; }
  `;
}

export async function renderHtmlToPdf(browser, html, outputPath, { format = "Letter" } = {}) {
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  try {
    await page.setContent(html, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(250);
    await page.pdf({
      path: outputPath,
      format,
      printBackground: true,
      preferCSSPageSize: true,
      margin: { top: "0", right: "0", bottom: "0", left: "0" },
    });
  } finally {
    await page.close();
  }
}
