#!/usr/bin/env node
/**
 * Compiles the full AUCTUM.COFFEE Brand, Stationery & Marketing Collateral PDF suite:
 *   1. AUCTUM-Collector-Steward-Brochure.pdf      (4 pp, US Letter)
 *   2. AUCTUM-One-Pager-Collector-Partner.pdf     (1 p,  US Letter)
 *   3. AUCTUM-One-Pager-Steward-Importer.pdf      (1 p,  US Letter)
 *   4. AUCTUM-Official-Letterhead-US-Letter.pdf   (2 pp, US Letter: Clean White + Archival Parchment)
 *   5. AUCTUM-Official-Letterhead-A4.pdf          (2 pp, A4: Clean White + Archival Parchment)
 *   6. AUCTUM-Brand-Identity-Guidelines.pdf       (4 pp, US Letter)
 *   7. AUCTUM-Marketing-Narratives-Playbook.pdf   (6 pp, US Letter — All Personas + Collector/Steward)
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import {
  baseCss,
  badgeHtml,
  BRAND_DIR,
  COLLECTOR_TO_STEWARD_FLOW_SVG,
  DELIVERABLES_DIR,
  FOUR_RING_DIAGRAM_SVG,
  PUBLIC_DIR,
  qrSvgDataUri,
  renderHtmlToPdf,
  sealInlineSvg,
  toDataUri,
} from "./lib/editorial-kit.mjs";

mkdirSync(DELIVERABLES_DIR, { recursive: true });

const plate = (name) => toDataUri(join(PUBLIC_DIR, name));
const brandImg = (name) => toDataUri(join(BRAND_DIR, name));

const QR_HOME = await qrSvgDataUri("https://auctum.coffee", { dark: "#17231D", light: "#F1F2EA" });
const QR_COLLECTOR = await qrSvgDataUri("https://auctum.coffee/collector", { dark: "#17231D", light: "#F1F2EA" });
const QR_STEWARD = await qrSvgDataUri("https://auctum.coffee/steward", { dark: "#17231D", light: "#F1F2EA" });
const QR_TRUST = await qrSvgDataUri("https://auctum.coffee/trust", { dark: "#17231D", light: "#F1F2EA" });

const SPINE_ALL = `
  <div class="spine-multi">
    <span style="background:#315C26;"></span>
    <span style="background:#1A6666;"></span>
    <span style="background:#1A3A6B;"></span>
    <span style="background:#5B3A8B;"></span>
    <span style="background:#7A5C14;"></span>
    <span style="background:#4A3728;"></span>
  </div>`;

// ============================================================================
// 1. 4-PAGE SUPPLY CHAIN BROCHURE (COLLECTOR + STEWARD)
// ============================================================================
function buildBrochureHtml() {
  const pages = [
    // P1: COVER
    `<section class="sheet">
      ${SPINE_ALL}
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${sealInlineSvg("#17231D", 48, "br-1")}
          <div>
            <div class="display" style="font-size:16pt;font-weight:600;letter-spacing:0.12em;">AUCTUM.COFFEE</div>
            <div class="kicker" style="font-size:6.8pt;margin-top:2px;">ORIGIN-TO-PORT LEDGER BROCHURE</div>
          </div>
        </div>
        <div style="text-align:right;">
          <span class="pill" style="background:#315C26;color:#F1F2EA;">COLLECTOR</span>
          <span class="pill" style="background:#4A3728;color:#F1F2EA;margin-left:4px;">DOOR 06 · STEWARD</span>
        </div>
      </div>

      <p class="kicker">FOR ORIGIN COLLECTORS, EXPORT MILLS &amp; GREEN COFFEE IMPORTERS</p>
      <h1 class="display" style="font-size:36pt;margin-top:8px;">From field scale to port gate, in <em>one ledger</em>.</h1>
      <p class="deck" style="margin-top:10px;max-width:6.4in;">
        Verification is a procedure, not a promise. AUCTUM connects offline-first buying stations in origin corridors directly to Door 06 import houses with four-ring privacy, EUDR proof, maritime control, and laboratory science.
      </p>

      <div class="figure" style="margin-top:16px;">
        <img src="${plate("plate-hero-sacks.png")}" alt="Burlap coffee sacks ready for export" style="max-height:3.6in;object-fit:cover;"/>
        <div class="fig-cap">
          <span>PLATE — VERIFIED EXPORT LOTS PREPARED FOR CONTAINER SEALING</span>
          ${badgeHtml("PLATE")}
        </div>
      </div>

      <div class="grid-3" style="margin-top:14px;">
        <div class="card">
          <p class="kicker" style="color:#315C26;">ORIGIN COLLECTORS</p>
          <p class="display" style="font-size:16pt;margin-top:4px;">$0 · Free forever</p>
          <p style="font-size:8.3pt;color:var(--slate);margin-top:3px;">Sunlit 2G field desk, Plot Walk WGS84, bilingual Zalo split receipts, Green Grade 2.0.</p>
        </div>
        <div class="card">
          <p class="kicker" style="color:#4A3728;">IMPORTER PRIVACY</p>
          <p class="display" style="font-size:16pt;margin-top:4px;">4-Ring Shield</p>
          <p style="font-size:8.3pt;color:var(--slate);margin-top:3px;">Prove compliance with Ed25519 Sealed Offers while keeping farm rosters private.</p>
        </div>
        <div class="card">
          <p class="kicker" style="color:#8C2F22;">CONTROL TOWER</p>
          <p class="display" style="font-size:16pt;margin-top:4px;">Port &amp; Science</p>
          <p style="font-size:8.3pt;color:var(--slate);margin-top:3px;">Incoterms 2020, Demurrage Guard, EU ETS 2026, GAB ShelfLife, FT-NIR &amp; VaR.</p>
        </div>
      </div>

      <footer class="run-foot">
        <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
        <span>PAGE 01 / 04</span>
      </footer>
    </section>`,

    // P2: ORIGIN LAYER — COLLECTOR PARTNER DESK
    `<section class="sheet">
      <div class="spine-single" style="background:#315C26;"></div>
      <header class="run-head">
        <span>AUCTUM.COFFEE · ORIGIN COLLECTOR LAYER</span>
        <span>ROUTE: AUCTUM.COFFEE/COLLECTOR</span>
      </header>

      <p class="kicker" style="color:#315C26;">PAGE 02 · THE FIELD COLLECTOR PARTNER DESK</p>
      <h2 class="sec-h">Built for midday sun, 2G coverage, and honest farmgate receipts</h2>
      <p>
        Traceability collapses when origin software assumes fiber Wi-Fi and English desktop screens. AUCTUM's Collector Partner Desk runs in any mobile browser as an installable PWA engineered specifically for hillside buying stations.
      </p>

      <div class="figure" style="margin-top:10px;">
        ${COLLECTOR_TO_STEWARD_FLOW_SVG}
        <div class="fig-cap">
          <span>FIVE-STEP FIELD-TO-VAULT WORKFLOW FROM HANDSET PAIRING TO SEALED OFFER</span>
          ${badgeHtml("DIAGRAM")}
        </div>
      </div>

      <div class="grid-2" style="margin-top:10px;">
        <div class="card">
          <h3 class="sub-h" style="color:#315C26;">1. 15-Minute Pairing &amp; 2G Inbox</h3>
          <p style="font-size:8.6pt;">Bind any collector phone via QR or 8-character Crockford code with zero permanent password risk. Two-way heartbeats deliver floor updates, plot re-walk alerts, and instant revocation over EDGE/2G.</p>
          <hr class="rule"/>
          <h3 class="sub-h" style="color:#315C26;">2. Plot Walk (WGS84 6-Decimal)</h3>
          <p style="font-size:8.6pt;">Walk farm borders clockwise to capture EU-compliant coordinates and check neighbor overlap before leaving the hillside.</p>
        </div>
        <div class="card">
          <h3 class="sub-h" style="color:#315C26;">3. ThunderPhone VI &amp; Zalo Split Receipts</h3>
          <p style="font-size:8.6pt;">Record purchase weight and cup track by voice (with explicit consent), separate fertilizer advances from coffee payment (&ge; 80% farmer share), and redact phones/MoMo IDs locally before cloud sync.</p>
          <hr class="rule"/>
          <h3 class="sub-h" style="color:#315C26;">4. Dual-Sided Green Grade Camera 2.0</h3>
          <p style="font-size:8.6pt;">Inspect 350g green samples on both sides for Category 1 &amp; 2 defects, quakers, and 10.0%–12.5% moisture compliance — complete with published Cohen's κ and Bland-Altman calibration bounds.</p>
        </div>
      </div>

      <div class="figure" style="margin-top:10px;">
        <img src="${plate("plate-drying-beds.png")}" alt="Coffee drying patio" style="max-height:2.1in;object-fit:cover;"/>
        <div class="fig-cap">
          <span>PLATE — EVERY PACKET IS SHA-256 HASHED ON DEVICE AND REPLAYED IDEMPOTENTLY OVER 2G</span>
          ${badgeHtml("PLATE")}
        </div>
      </div>

      <footer class="run-foot">
        <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
        <span>PAGE 02 / 04</span>
      </footer>
    </section>`,

    // P3: STEWARD LAYER — DOOR 06 IMPORTER DESK
    `<section class="sheet">
      <div class="spine-single" style="background:#4A3728;"></div>
      <header class="run-head">
        <span>AUCTUM.COFFEE · DOOR 06 STEWARD DESK</span>
        <span>ROUTE: AUCTUM.COFFEE/STEWARD</span>
      </header>

      <p class="kicker" style="color:#4A3728;">PAGE 03 · DOOR 06 IMPORTER &amp; EXPORTER COMMAND DESK</p>
      <h2 class="sec-h">Cryptographic proof for regulators. Commercial confidentiality for you.</h2>
      <p>
        Door 06 gives exporters, EU/US legal Operators, and enterprise commodity desks one unified workspace for compliance, maritime logistics, physical science, and buyer offers — protected by the 4-Ring Sovereign Shield.
      </p>

      <div class="figure" style="margin-top:8px;">
        ${FOUR_RING_DIAGRAM_SVG}
        <div class="fig-cap">
          <span>4-RING SOVEREIGN SHIELD — SEPARATING ORIGIN PII, STEWARD MARGINS, AND BUYER PROOFS</span>
          ${badgeHtml("DIAGRAM")}
        </div>
      </div>

      <div class="grid-3" style="margin-top:10px;">
        <div class="card">
          <p class="kicker" style="color:#4A3728;">PAPER DESK 2.0 OCR</p>
          <p style="font-size:8.4pt;margin-top:4px;">Verifies BOL, CMR, Phytosanitary, COO, and COA paperwork with ISO 6346 container check digits, seal matching, mass-balance deltas, and OTA checks.</p>
        </div>
        <div class="card">
          <p class="kicker" style="color:#4A3728;">LOGISTICS CONTROL TOWER</p>
          <p style="font-size:8.4pt;margin-top:4px;">Models Incoterms 2020 landed cost, Demurrage &amp; Detention burn, GLEC v3 / EU ETS 2026 maritime carbon, ISF/ICS2/UCP 600 compliance, and geo-compliant drayage.</p>
        </div>
        <div class="card">
          <p class="kicker" style="color:#4A3728;">SCIENCE LAB &amp; VAR</p>
          <p style="font-size:8.4pt;margin-top:4px;">Runs GAB ShelfLife moisture sorption, SpecLab FT-NIR chemometrics, Canopy Watch 2.0 SAR+Optical, and Margin Shield VaR with sealed audit hashes.</p>
        </div>
      </div>

      <div class="card-tint" style="margin-top:10px;">
        <div class="grid-2">
          <div>
            <h3 class="sub-h">GAP-3 &amp; NADE-2.0 Pass-Through Governance</h3>
            <p style="font-size:8.4pt;">Audits required quality floors, confirms &ge; 80% direct farmer upside share, and plots collector settlement speed before containers sail.</p>
          </div>
          <div>
            <h3 class="sub-h">Zero-PII Ed25519 Sealed Offer Sheets</h3>
            <p style="font-size:8.4pt;">Issue per-buyer, per-lot Ring 2 disclosure grants and TimesFM quantile corridors so roasters verify EUDR and quality without accessing your raw farm book.</p>
          </div>
        </div>
      </div>

      <footer class="run-foot">
        <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
        <span>PAGE 03 / 04</span>
      </footer>
    </section>`,

    // P4: DARK BACK COVER
    `<section class="sheet sheet-dark">
      ${SPINE_ALL}
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">
        ${sealInlineSvg("#F1F2EA", 54, "br-back")}
        <span class="kicker">AUCTUM.COFFEE · COMMERCIAL SCHEDULE &amp; ONBOARDING</span>
      </div>

      <h2 class="display" style="font-size:29pt;color:var(--parchment);margin-top:18px;">Transparent pricing. <em>Zero</em> hidden farm fees.</h2>
      <p class="deck" style="margin-top:8px;max-width:6.1in;">
        Farmers and origin field collectors use AUCTUM free forever. Door 06 Steward billing is switched off during pilot onboarding until <strong>April 1, 2027 (M4)</strong>.
      </p>

      <table class="ledger" style="margin-top:16px;">
        <thead>
          <tr><th>Tier</th><th>Monthly / Annual</th><th>Trade Fee</th><th>Isolation &amp; Scope</th></tr>
        </thead>
        <tbody>
          <tr><td><strong>Farmer &amp; Collector Desk</strong></td><td class="mono">$0 / forever</td><td class="mono">0% on floor</td><td>Ring 4 local shield, 2G outbox, Zalo split receipts, Plot Walk, Green Grade 2.0</td></tr>
          <tr><td><strong>Exporter (Door 06)</strong></td><td class="mono">$499/mo · $5,988/yr</td><td class="mono">2.0% (1.25% founding)</td><td>Ring 4 node + Ring 3 exporter vault, collector network, GAP-3, Logistics OCR</td></tr>
          <tr><td><strong>Import House (Door 06)</strong></td><td class="mono">$1,499/mo · $17,988/yr</td><td class="mono">2.0% (1.25% founding)</td><td>Full Ring 1–4 firewall, Operator DDS, Ed25519 Sealed Offers, TimesFM &amp; VaR</td></tr>
          <tr><td><strong>MASTERNEX Enterprise</strong></td><td class="mono">$2,000/mo · $24,000/yr</td><td class="mono">1.5% (1.25% founding)</td><td>Dedicated VPC Tenant-RLS, ML-KEM-1024/ML-DSA-87, Superset, PRINCE, 50k farms</td></tr>
        </tbody>
      </table>

      <div class="grid-2" style="margin-top:18px;">
        <div class="card-dark">
          <p class="kicker">FOUR STEPS TO LAUNCH YOUR CORRIDOR</p>
          <p style="font-size:8.6pt;color:var(--parchment);margin-top:6px;">
            <strong>01.</strong> Review your isolation tier at <code>auctum.coffee/steward</code>.<br/>
            <strong>02.</strong> Issue a 15-minute Crockford pairing code to an origin Collector handset.<br/>
            <strong>03.</strong> Capture one Plot Walk, Zalo split receipt, 350g grade, and container OCR.<br/>
            <strong>04.</strong> Share your first Zero-PII Ed25519 Sealed Offer Sheet with a roaster buyer.
          </p>
        </div>
        <div class="card-dark" style="display:flex;align-items:center;gap:14px;">
          <img src="${QR_HOME}" alt="QR to auctum.coffee" style="width:104px;height:104px;background:#F1F2EA;padding:6px;flex-shrink:0;"/>
          <div>
            <p class="kicker">SCAN · AUCTUM.COFFEE</p>
            <p class="mono" style="font-size:8.2pt;color:var(--parchment);margin-top:6px;">marcus@auctum.coffee</p>
            <p class="mono" style="font-size:7.6pt;color:#A7B3A9;margin-top:3px;">auctum.coffee/collector<br/>auctum.coffee/steward<br/>auctum.coffee/guides</p>
          </div>
        </div>
      </div>

      <footer class="run-foot">
        <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc. · AUCTUM — THE TRUST ENGINE COMPANY</span>
        <span>PAGE 04 / 04</span>
      </footer>
    </section>`,
  ];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>AUCTUM-Collector-Steward-Brochure</title><style>${baseCss()}</style></head><body>${pages.join("\n")}</body></html>`;
}

// ============================================================================
// 2. ONE-PAGER: COLLECTOR PARTNER (1 page, US Letter)
// ============================================================================
function buildCollectorOnePagerHtml() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>AUCTUM-One-Pager-Collector-Partner</title><style>${baseCss()}</style></head><body>
  <section class="sheet" style="padding:0.48in 0.58in 0.46in 0.66in;">
    <div class="spine-single" style="background:#315C26;width:11px;"></div>
    <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:10px;border-bottom:1.5px solid var(--ink);">
      <div style="display:flex;align-items:center;gap:11px;">
        ${sealInlineSvg("#17231D", 44, "op-c")}
        <div>
          <div class="display" style="font-size:15pt;font-weight:600;letter-spacing:0.12em;">AUCTUM.COFFEE</div>
          <div class="kicker" style="font-size:6.8pt;">ORIGIN FIELD ONE-PAGER · COLLECTOR PARTNER DESK</div>
        </div>
      </div>
      <div style="text-align:right;">
        <span class="pill" style="background:#315C26;color:#F1F2EA;">$0 · FREE FOREVER</span>
        <div class="mono" style="font-size:7.2pt;color:var(--slate);margin-top:3px;">AUCTUM.COFFEE/COLLECTOR</div>
      </div>
    </div>

    <div class="grid-12" style="margin-top:12px;align-items:center;">
      <div>
        <p class="kicker" style="color:#315C26;">FOR BUYING STATIONS, COLLECTORS &amp; CO-OP FIELD AGENTS</p>
        <h1 class="display" style="font-size:27pt;margin-top:5px;">Fast buying at the scale. <em>Clean proof</em> for every mill.</h1>
        <p style="font-size:9.3pt;margin-top:7px;color:var(--navy);">
          Replace paper scale notebooks and disputed defect counts with a sunlit mobile ledger that works on 2G, protects farmer privacy locally, and sends bilingual Zalo receipts in seconds.
        </p>
      </div>
      <div class="figure" style="margin:0;">
        <img src="${plate("plate-drying-beds.png")}" alt="Origin drying patio" style="max-height:1.55in;object-fit:cover;"/>
        <div class="fig-cap"><span>ORIGIN CORRIDOR SCALE DESK</span>${badgeHtml("PLATE")}</div>
      </div>
    </div>

    <div class="grid-2" style="margin-top:11px;gap:10px;">
      <div class="card">
        <p class="kicker" style="color:#315C26;">01 · SUNLIT MODE &amp; 1-TAP AUDIO SOP</p>
        <p style="font-size:8.4pt;margin-top:4px;">High-contrast ivory screen built for midday glare, paired with Vietnamese and English voice instructions so seasonal crews follow the same procedure without guesswork.</p>
      </div>
      <div class="card">
        <p class="kicker" style="color:#315C26;">02 · 15-MINUTE PAIRING &amp; 2G INBOX</p>
        <p style="font-size:8.4pt;margin-top:4px;">Scan a Steward QR or 8-character Crockford code to bind any phone. Receive daily floor updates, plot re-walk alerts, and moisture notices over low-bandwidth 2G heartbeats.</p>
      </div>
      <div class="card">
        <p class="kicker" style="color:#315C26;">03 · PLOT WALK (WGS84 6-DECIMAL)</p>
        <p style="font-size:8.4pt;margin-top:4px;">Walk farm boundaries clockwise and verify zero neighbor overlap before leaving the hillside — generating EUDR-ready geometry in one visit.</p>
      </div>
      <div class="card">
        <p class="kicker" style="color:#315C26;">04 · ZALO SPLIT RECEIPTS &amp; RING 4 SHIELD</p>
        <p style="font-size:8.4pt;margin-top:4px;">Dictate check-in in Vietnamese with farmer consent. Coffee proceeds stay separate from fertilizer advances (&ge; 80% farmer share), and phones/MoMo IDs are redacted on device.</p>
      </div>
      <div class="card">
        <p class="kicker" style="color:#315C26;">05 · DUAL-SIDED GREEN GRADE CAMERA 2.0</p>
        <p style="font-size:8.4pt;margin-top:4px;">Capture Side A and Side B of a 350g green sample to count Cat 1/2 defects, check 10.0%–12.5% moisture spec, and lock objective quality evidence before stitching bags.</p>
      </div>
      <div class="card">
        <p class="kicker" style="color:#315C26;">06 · OFFLINE-FIRST SHA-256 OUTBOX</p>
        <p style="font-size:8.4pt;margin-top:4px;">Zero signal in the hills? Every receipt and plot hash queues locally and replays idempotently once you hit town coverage — zero lost tickets, zero duplicate lots.</p>
      </div>
    </div>

    <div class="card-tint" style="margin-top:11px;display:flex;justify-content:space-between;align-items:center;gap:14px;">
      <div style="flex:1;">
        <p class="kicker" style="color:#315C26;">BILINGUAL FIELD NOTE · TIẾNG VIỆT</p>
        <p style="font-size:8.4pt;margin-top:3px;margin-bottom:0;">
          <strong>Miễn phí trọn đời ($0)</strong> cho nông dân và đại lý thu mua. Chạy mượt trên sóng 2G, tách bạch tiền cà phê và tạm ứng phân bón qua biên nhận Zalo song ngữ, ẩn số điện thoại ngay trên máy trước khi đồng bộ.
        </p>
      </div>
      <div style="display:flex;align-items:center;gap:10px;background:#17231D;color:#F1F2EA;padding:9px 12px;flex-shrink:0;">
        <img src="${QR_COLLECTOR}" alt="QR Collector Desk" style="width:68px;height:68px;background:#F1F2EA;padding:4px;"/>
        <div>
          <div class="mono" style="font-size:7.6pt;font-weight:600;">SCAN TO START</div>
          <div class="mono" style="font-size:7pt;color:#D5DAC6;margin-top:2px;">auctum.coffee/collector</div>
          <div class="mono" style="font-size:6.8pt;color:#A7B3A9;margin-top:3px;">marcus@auctum.coffee</div>
        </div>
      </div>
    </div>

    <footer class="run-foot">
      <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
      <span>GUIDE 08 · COLLECTOR ONE-PAGER</span>
    </footer>
  </section>
  </body></html>`;
}

// ============================================================================
// 3. ONE-PAGER: STEWARD / IMPORTER DESK (1 page, US Letter)
// ============================================================================
function buildStewardOnePagerHtml() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>AUCTUM-One-Pager-Steward-Importer</title><style>${baseCss()}</style></head><body>
  <section class="sheet" style="padding:0.48in 0.58in 0.46in 0.66in;">
    <div class="spine-single" style="background:#4A3728;width:11px;"></div>
    <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:10px;border-bottom:1.5px solid var(--ink);">
      <div style="display:flex;align-items:center;gap:11px;">
        ${sealInlineSvg("#17231D", 44, "op-s")}
        <div>
          <div class="display" style="font-size:15pt;font-weight:600;letter-spacing:0.12em;">AUCTUM.COFFEE</div>
          <div class="kicker" style="font-size:6.8pt;">EXECUTIVE ONE-PAGER · DOOR 06 STEWARD DESK</div>
        </div>
      </div>
      <div style="text-align:right;">
        <span class="pill" style="background:#4A3728;color:#F1F2EA;">DOOR 06 · THE STEWARD</span>
        <div class="mono" style="font-size:7.2pt;color:var(--slate);margin-top:3px;">AUCTUM.COFFEE/STEWARD</div>
      </div>
    </div>

    <div class="grid-12" style="margin-top:12px;align-items:center;">
      <div>
        <p class="kicker" style="color:#4A3728;">FOR EXPORTERS, EU/US IMPORT HOUSES &amp; COMMODITY DESKS</p>
        <h1 class="display" style="font-size:26pt;margin-top:5px;">EUDR proof without <em>exposing</em> your supplier book.</h1>
        <p style="font-size:9.2pt;margin-top:6px;color:var(--navy);">
          One tenant-isolated command desk uniting 4-Ring Sovereign Shield privacy, Paper Desk 2.0 OCR, Global Shipping &amp; Logistics Control Tower, physical Science Lab, and Ed25519 Sealed Offers.
        </p>
      </div>
      <div class="figure" style="margin:0;">
        <img src="${plate("plate-hero-sacks.png")}" alt="Export green coffee lots" style="max-height:1.5in;object-fit:cover;"/>
        <div class="fig-cap"><span>DOOR 06 EXPORT &amp; IMPORT VAULT</span>${badgeHtml("PLATE")}</div>
      </div>
    </div>

    <div class="grid-3" style="margin-top:10px;gap:9px;">
      <div class="card">
        <p class="kicker" style="color:#4A3728;">4-RING SOVEREIGN SHIELD</p>
        <p style="font-size:8.2pt;margin-top:4px;">Ring 4 redacts farmer PII on handset. Ring 3 isolates your farm roster and margins under Postgres RLS. Ring 2 issues per-buyer, per-lot Ed25519 disclosure grants.</p>
      </div>
      <div class="card">
        <p class="kicker" style="color:#4A3728;">LOGISTICS CONTROL TOWER</p>
        <p style="font-size:8.2pt;margin-top:4px;">Incoterms 2020 total landed cost, port Demurrage &amp; Detention burn guard, GLEC v3 / 2026 EU ETS carbon, ISF 10+2 / ICS2 / UCP 600 checks, and geo-compliant drayage.</p>
      </div>
      <div class="card">
        <p class="kicker" style="color:#4A3728;">SCIENCE LAB &amp; PAPER DESK</p>
        <p style="font-size:8.2pt;margin-top:4px;">ISO 6346 container OCR &amp; seal checks, GAB ShelfLife moisture transit risk, SpecLab FT-NIR, Canopy Watch 2.0 SAR+Optical appeals, and Margin Shield VaR.</p>
      </div>
    </div>

    <div class="card" style="margin-top:10px;">
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:5px;">
        <h3 class="sub-h" style="margin:0;">Door 06 Commercial Ladder (Billing Off Until April 1, 2027 · M4)</h3>
        <span class="mono" style="font-size:7.3pt;color:#8C2F22;">1.25% FOUNDING TRADE FEE</span>
      </div>
      <table class="ledger">
        <thead><tr><th>Tier</th><th>Monthly / Annual</th><th>Standard Fee</th><th>Isolation &amp; Highlights</th></tr></thead>
        <tbody>
          <tr><td><strong>Exporter (Door 06)</strong></td><td class="mono">$499/mo · $5,988/yr</td><td class="mono">2.0%</td><td>Ring 4 node + Ring 3 vault, Collector Desk, geopandas overlap, GAP-3, Logistics OCR</td></tr>
          <tr><td><strong>Import House (Door 06)</strong></td><td class="mono">$1,499/mo · $17,988/yr</td><td class="mono">2.0%</td><td>Full Ring 1–4 firewall, Operator DDS, Ed25519 Sealed Offers, per-buyer grants, TimesFM/VaR</td></tr>
          <tr><td><strong>MASTERNEX Enterprise</strong></td><td class="mono">$2,000/mo · $24,000/yr</td><td class="mono">1.5%</td><td>Dedicated VPC RLS + ML-KEM-1024/ML-DSA-87, Superset, PRINCE benchmarking, 50k farms</td></tr>
        </tbody>
      </table>
    </div>

    <div style="margin-top:10px;background:#17231D;color:#F1F2EA;padding:11px 14px;display:flex;justify-content:space-between;align-items:center;gap:14px;">
      <div>
        <p class="kicker" style="color:#A7B3A9;">THE IMPORTER COVENANT</p>
        <p style="font-size:8.7pt;margin-top:4px;margin-bottom:0;">
          AUCTUM never markets your supplier roster to competing buyers. Passkey step-up auth and rotatable Ed25519 keys keep commercial governance in your hands.
        </p>
        <p class="mono" style="font-size:7.6pt;color:#D5DAC6;margin-top:5px;margin-bottom:0;">DIRECT DESK: marcus@auctum.coffee · WEB: auctum.coffee/steward</p>
      </div>
      <img src="${QR_STEWARD}" alt="QR Steward Desk" style="width:74px;height:74px;background:#F1F2EA;padding:5px;flex-shrink:0;"/>
    </div>

    <footer class="run-foot">
      <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
      <span>GUIDE 09 · DOOR 06 ONE-PAGER</span>
    </footer>
  </section>
  </body></html>`;
}

// ============================================================================
// 4 & 5. OFFICIAL LETTERHEAD (US LETTER & A4 — 2 VARIANTS EACH)
// ============================================================================
function buildLetterheadHtml(pageSize = "letter") {
  const dimLabel = pageSize === "A4" ? "A4 (210 × 297 MM)" : "US LETTER (8.5 × 11 IN)";
  const renderPage = (archival) => `
  <section class="sheet ${archival ? "" : "sheet-white"}" style="padding:0;">
    ${SPINE_ALL}
    <!-- Masthead band -->
    <div style="background:${archival ? "#D5DAC6" : "#F1F2EA"};padding:0.48in 0.72in 0.34in 0.82in;border-bottom:1.5px solid #8C2F22;display:flex;justify-content:space-between;align-items:center;">
      <div style="display:flex;align-items:center;gap:14px;">
        ${sealInlineSvg("#17231D", 54, `lh-${pageSize}-${archival ? "p" : "w"}`)}
        <div style="border-left:1px solid rgba(140,47,34,0.5);padding-left:14px;">
          <div class="display" style="font-size:18pt;font-weight:600;letter-spacing:0.12em;color:#17231D;">AUCTUM.COFFEE</div>
          <div class="mono" style="font-size:7.2pt;letter-spacing:0.2em;color:#536056;margin-top:3px;">VERIFIED, FROM ORIGIN · THE TRUST ENGINE</div>
        </div>
      </div>
      <div style="text-align:right;font-family:'IBM Plex Mono',monospace;font-size:7.4pt;line-height:1.65;color:#1F2E33;">
        <div><strong>AUCTUM Inc.</strong></div>
        <div>Engineered by ODASI Technologies Inc.</div>
        <div>marcus@auctum.coffee · auctum.coffee</div>
        <div style="color:#8C2F22;">REGISTRY CORRESPONDENCE</div>
      </div>
    </div>

    <!-- Body zone -->
    <div style="flex:1;padding:0.45in 0.78in 0.4in 0.82in;display:flex;flex-direction:column;">
      <div style="display:flex;justify-content:space-between;border-bottom:1px solid var(--hairline);padding-bottom:8px;margin-bottom:24px;font-family:'IBM Plex Mono',monospace;font-size:7.6pt;color:var(--slate);">
        <span>DATE: [YYYY-MM-DD]</span>
        <span>REF: AUCTUM-REG-2026-____</span>
        <span>FORMAT: ${dimLabel} · ${archival ? "ARCHIVAL PARCHMENT" : "CLEAN PRINT WHITE"}</span>
      </div>

      <div style="font-size:10pt;line-height:1.68;color:#17231D;max-width:6.4in;">
        <p style="margin-bottom:16px;">
          <strong>[Recipient Name &amp; Title]</strong><br/>
          [Organization / Export Mill / Import House]<br/>
          [City, Country]
        </p>

        <p style="font-family:'Fraunces',Georgia,serif;font-size:13pt;font-weight:600;margin-bottom:14px;">
          Subject: Official Registry Correspondence — [Lot / Corridor / Partnership Reference]
        </p>

        <p style="margin-bottom:12px;">Dear [Recipient Name],</p>

        <p style="margin-bottom:12px;">
          This letterhead establishes the canonical stationery format for AUCTUM Inc. and ODASI Technologies Inc. across regulatory filings, EU/US importer covenants, collector corridor agreements, and formal Trust Hub correspondence.
        </p>

        <p style="margin-bottom:12px;">
          ${
            archival
              ? "This Archival Parchment variant (#F1F2EA ground) is intended for digital PDF distribution, signed certificates, and high-grade cotton-stock printing."
              : "This Clean Print White variant (#FFFFFF body with #F1F2EA parchment masthead) is optimized for everyday office laser and inkjet printers without heavy background toner coverage."
          }
        </p>

        <p style="margin-bottom:24px;">
          Every letter sent to the AUCTUM registry is answered in writing. All lot verifications referenced in formal correspondence may be independently inspected at <strong>auctum.coffee/trust</strong>.
        </p>

        <p style="margin-bottom:4px;">Sincerely,</p>
        <div style="margin-top:26px;border-top:1px solid var(--hairline);width:240px;padding-top:6px;">
          <div style="font-family:'Fraunces',Georgia,serif;font-size:11pt;font-weight:600;">[Signatory Name]</div>
          <div class="mono" style="font-size:7.6pt;color:var(--slate);">AUCTUM Inc. · marcus@auctum.coffee</div>
        </div>
      </div>

      <div style="margin-top:auto;padding-top:12px;border-top:1px solid var(--hairline);display:flex;justify-content:space-between;align-items:center;">
        <div style="font-family:'IBM Plex Mono',monospace;font-size:7pt;line-height:1.55;color:var(--slate);">
          <div><strong>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</strong></div>
          <div>AUCTUM — THE TRUST ENGINE COMPANY · VERIFICATION IS A PROCEDURE, NOT A PROMISE · AUCTUM.COFFEE/TRUST</div>
        </div>
        <img src="${QR_TRUST}" alt="QR Trust Hub" style="width:44px;height:44px;border:1px solid var(--hairline);padding:2px;background:#F1F2EA;"/>
      </div>
    </div>
  </section>`;

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>AUCTUM-Official-Letterhead-${pageSize}</title><style>${baseCss({ pageSize })}</style></head><body>${renderPage(false)}${renderPage(true)}</body></html>`;
}

// ============================================================================
// 6. BRAND IDENTITY & VISUAL SYSTEMS GUIDELINES (4 pages, US Letter)
// ============================================================================
function buildBrandGuidelinesHtml() {
  const pages = [
    // P1: LOGO SYSTEM
    `<section class="sheet">
      ${SPINE_ALL}
      <header class="run-head">
        <span>AUCTUM.COFFEE · BRAND IDENTITY GUIDELINES</span>
        <span>EDITION 2026.12</span>
      </header>
      <p class="kicker">SECTION 01 · PRIMARY MARKS &amp; WORDMARK LOCKUPS</p>
      <h1 class="display" style="font-size:28pt;margin-top:4px;">Logo System &amp; <em>Seal</em> Architecture</h1>
      <p style="margin-top:6px;">
        The AUCTUM.COFFEE identity pairs a double-dashed eight-point compass seal with editorial serif typography (<code>Fraunces</code>) and tracked technical monospace (<code>IBM Plex Mono</code>). The seal signals origin coordinates, ledger attestation, and cryptographic verification.
      </p>

      <div class="grid-2" style="margin-top:10px;">
        <div class="card" style="text-align:center;padding:18px;">
          <img src="${brandImg("auctum-lockup-horizontal.png")}" alt="Horizontal Light Lockup" style="width:100%;height:auto;"/>
          <p class="kicker" style="margin-top:10px;">PRIMARY HORIZONTAL LOCKUP (PARCHMENT / WHITE)</p>
        </div>
        <div class="card" style="background:#17231D;text-align:center;padding:18px;">
          <img src="${brandImg("auctum-lockup-horizontal-inverse.png")}" alt="Horizontal Inverse Lockup" style="width:100%;height:auto;"/>
          <p class="kicker" style="margin-top:10px;color:#A7B3A9;">INVERSE HORIZONTAL LOCKUP (ARCHIVAL INK #17231D)</p>
        </div>
      </div>

      <div class="grid-3" style="margin-top:10px;">
        <div class="card" style="text-align:center;">
          <img src="${brandImg("auctum-seal-ink.png")}" alt="Ink Seal" style="width:108px;height:108px;margin:0 auto;"/>
          <p class="kicker" style="margin-top:8px;">PRIMARY SEAL · INK #17231D</p>
        </div>
        <div class="card" style="text-align:center;">
          <img src="${brandImg("auctum-seal-oxblood.png")}" alt="Oxblood Seal" style="width:108px;height:108px;margin:0 auto;"/>
          <p class="kicker" style="margin-top:8px;">WAX ATTESTATION · #8C2F22</p>
        </div>
        <div class="card" style="background:#17231D;text-align:center;">
          <img src="${brandImg("auctum-seal-parchment.png")}" alt="Parchment Seal" style="width:108px;height:108px;margin:0 auto;"/>
          <p class="kicker" style="margin-top:8px;color:#A7B3A9;">REVERSE SEAL · #F1F2EA</p>
        </div>
      </div>

      <div class="grid-2" style="margin-top:10px;">
        <div class="card" style="padding:10px;">
          <img src="${brandImg("badge-collector-partner.png")}" alt="Collector Badge" style="width:100%;height:auto;"/>
        </div>
        <div class="card" style="padding:10px;">
          <img src="${brandImg("badge-door06-steward.png")}" alt="Steward Badge" style="width:100%;height:auto;"/>
        </div>
      </div>

      <div class="card-tint" style="margin-top:10px;">
        <p class="kicker">CLEARSPACE &amp; MINIMUM SIZE RULES</p>
        <p style="font-size:8.4pt;margin-top:4px;margin-bottom:0;">
          Maintain clearspace equal to at least <strong>0.5× the compass seal diameter</strong> on all four sides. Minimum standalone seal width: <strong>28 px digital / 12 mm print</strong>. Never stretch, skew, apply drop shadows, place the ink lockup on low-contrast photography, or pass raw SVGs directly into generative AI tools (always upload the 2048px transparent PNGs in <code>public/brand/</code>).
        </p>
      </div>

      <footer class="run-foot">
        <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
        <span>BRAND GUIDELINES · 01 / 04</span>
      </footer>
    </section>`,

    // P2: COLOR SYSTEM & PERSONA LADDER
    `<section class="sheet">
      ${SPINE_ALL}
      <header class="run-head">
        <span>AUCTUM.COFFEE · BRAND IDENTITY GUIDELINES</span>
        <span>COLOR SCIENCE &amp; WCAG 2.2 AA</span>
      </header>
      <p class="kicker">SECTION 02 · ARCHIVAL BURLAP PALETTE &amp; SIX-DOOR PERSONA LADDER</p>
      <h2 class="sec-h">Color Tokens &amp; Verified Contrast Ratios</h2>

      <div class="grid-3" style="margin-top:10px;">
        ${[
          ["Archival Parchment", "#F1F2EA", "#17231D", "--parchment · Primary Ground"],
          ["Burlap Deep", "#D5DAC6", "#17231D", "--parchment-deep · Callout Band"],
          ["Archival Ink", "#17231D", "#F1F2EA", "--ink · Primary Type & Back Cover"],
          ["Oxblood Accent", "#8C2F22", "#F1F2EA", "--oxblood · Italic Accent, CTA, Seal"],
          ["Slate & Sage", "#536056", "#F1F2EA", "--slate · Captions & Hairlines"],
          ["Earned Gold", "#6D592D", "#F1F2EA", "--gold · 5/5 Verified Foil Only"],
        ]
          .map(
            ([name, bg, fg, role]) => `
          <div style="border:1px solid var(--hairline);overflow:hidden;">
            <div style="background:${bg};color:${fg};padding:18px 12px;font-family:'IBM Plex Mono',monospace;font-size:10pt;font-weight:600;">${bg}</div>
            <div style="background:#FFFFFF;padding:8px 10px;">
              <div style="font-weight:600;font-size:9pt;">${name}</div>
              <div class="mono" style="font-size:7pt;color:var(--slate);margin-top:2px;">${role}</div>
            </div>
          </div>`
          )
          .join("")}
      </div>

      <h3 class="sub-h" style="margin-top:16px;">Persona Spine Ladder (Used on Document Spines, Tabs &amp; Social Frames)</h3>
      <table class="ledger" style="margin-top:6px;">
        <thead><tr><th>Door / Persona</th><th>Swatch</th><th>Hex</th><th>CSS Token</th><th>Contrast vs #F1F2EA</th></tr></thead>
        <tbody>
          ${[
            ["01 · Farmer & Collector Desk", "#315C26", "--c-farmer", "7.2 : 1 (AAA)"],
            ["02 · Roaster / Distiller", "#1A6666", "--c-roaster", "6.1 : 1 (AA+)"],
            ["03 · Café / Shop / Bar", "#1A3A6B", "--c-shop", "10.1 : 1 (AAA)"],
            ["04 · Cupper / Member", "#5B3A8B", "--c-consumer", "7.6 : 1 (AAA)"],
            ["05 · Patron", "#7A5C14", "--c-patron", "5.6 : 1 (AA)"],
            ["06 · The Steward (Importer / Exporter)", "#4A3728", "--c-steward", "10.3 : 1 (AAA)"],
            ["Trust — The Hub", "#0F2244", "--c-trust", "14.1 : 1 (AAA)"],
          ]
            .map(
              ([label, hex, tok, ratio]) => `
            <tr>
              <td><strong>${label}</strong></td>
              <td><span style="display:inline-block;width:36px;height:12px;background:${hex};border:1px solid rgba(0,0,0,0.15);"></span></td>
              <td class="mono">${hex}</td>
              <td class="mono">${tok}</td>
              <td class="mono">${ratio}</td>
            </tr>`
            )
            .join("")}
        </tbody>
      </table>

      <footer class="run-foot">
        <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
        <span>BRAND GUIDELINES · 02 / 04</span>
      </footer>
    </section>`,

    // P3: TYPOGRAPHY & EDITORIAL GRID
    `<section class="sheet">
      ${SPINE_ALL}
      <header class="run-head">
        <span>AUCTUM.COFFEE · BRAND IDENTITY GUIDELINES</span>
        <span>TYPOGRAPHY &amp; EDITORIAL SYSTEM</span>
      </header>
      <p class="kicker">SECTION 03 · TYPOGRAPHIC HIERARCHY</p>
      <h2 class="sec-h">Three Voices: Literary, Plain, and Ledger</h2>

      <div class="card" style="margin-top:10px;">
        <p class="kicker">DISPLAY SERIF · FRAUNCES (300–700 + ITALIC)</p>
        <p class="display" style="font-size:28pt;margin-top:6px;">Your coffee business, <em>in a box.</em></p>
        <p style="font-size:8.5pt;color:var(--slate);margin-top:6px;">Used for page headlines, brochure covers, and pull quotes. Emphasize one to three words per headline in italic oxblood (<code>#8C2F22</code>) — never italicize whole paragraphs.</p>
      </div>

      <div class="card" style="margin-top:10px;">
        <p class="kicker">BODY SANS · ARCHIVO (400–700)</p>
        <p style="font-size:10.5pt;margin-top:6px;">
          Archivo carries instructions, tables, checklists, and UI controls with crisp legibility at 9–10pt in print and 14–16px on sunlit mobile screens.
        </p>
      </div>

      <div class="card" style="margin-top:10px;">
        <p class="kicker">TECHNICAL &amp; LEDGER MONO · IBM PLEX MONO (400–600)</p>
        <p class="mono" style="font-size:10pt;letter-spacing:0.14em;margin-top:6px;">
          01 · KICKERS · PLATE CAPTIONS · SHA-256 HASHES · $499/MO · 12.1% MOISTURE
        </p>
        <p style="font-size:8.5pt;color:var(--slate);margin-top:6px;">Used for section kickers, tabular numbers, cryptographic digests, evidence badges, and QR labels.</p>
      </div>

      <div class="card-tint" style="margin-top:12px;">
        <h3 class="sub-h">Canva Brand Kit Setup Checklist (For Future Workspace Configuration)</h3>
        <p style="font-size:8.6pt;">Your Canva account currently has no Brand Kit configured. To lock these standards inside Canva permanently:</p>
        <ul class="clean" style="font-size:8.5pt;">
          <li>Upload the transparent PNGs from <code>public/brand/</code> (<code>auctum-lockup-horizontal.png</code>, <code>auctum-lockup-horizontal-inverse.png</code>, <code>auctum-seal-ink.png</code>, <code>auctum-seal-oxblood.png</code>).</li>
          <li>Add palette hexes: <code>#F1F2EA</code>, <code>#D5DAC6</code>, <code>#17231D</code>, <code>#8C2F22</code>, <code>#536056</code>, <code>#315C26</code>, <code>#4A3728</code>, <code>#1A6666</code>, <code>#1A3A6B</code>, <code>#5B3A8B</code>, <code>#7A5C14</code>.</li>
          <li>Assign Heading font: <strong>Fraunces</strong> · Body font: <strong>Archivo</strong> · Caption/Mono font: <strong>IBM Plex Mono</strong>.</li>
        </ul>
      </div>

      <footer class="run-foot">
        <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
        <span>BRAND GUIDELINES · 03 / 04</span>
      </footer>
    </section>`,

    // P4: VOICE & TERMINOLOGY CONTRACT
    `<section class="sheet sheet-dark">
      ${SPINE_ALL}
      <div style="display:flex;justify-content:space-between;align-items:center;">
        ${sealInlineSvg("#F1F2EA", 48, "bg-4")}
        <span class="kicker">SECTION 04 · ENFORCED VOICE &amp; TERMINOLOGY</span>
      </div>
      <h2 class="display" style="font-size:26pt;color:var(--parchment);margin-top:16px;">Plain words. <em>Zero</em> hype.</h2>
      <p class="deck" style="margin-top:8px;">Every AUCTUM document, brochure, guide, and social caption obeys the automated rules guarded by <code>scripts/voice.test.ts</code>.</p>

      <table class="ledger" style="margin-top:14px;">
        <thead><tr><th style="width:26%;">Rule</th><th style="width:37%;">Always Write</th><th style="width:37%;">Never Write</th></tr></thead>
        <tbody>
          <tr><td><strong>Brand Name</strong></td><td><code>AUCTUM</code> in prose (all languages); <code>AUCTUM.COFFEE</code> standalone mark</td><td>Title-case spelling, lowercase in prose, or translated brand spellings</td></tr>
          <tr><td><strong>Attribution Line</strong></td><td><code>AUCTUM.COFFEE · VERIFIED, FROM ORIGIN</code></td><td>"Powered by auctum.coffee"</td></tr>
          <tr><td><strong>Spelling</strong></td><td>American English (flavor, color, standardized, defense, labeled)</td><td>British variants (flavour, colour, standardised, defence)</td></tr>
          <tr><td><strong>Tone &amp; Punctuation</strong></td><td>Calm, factual, declarative sentences with periods</td><td>Exclamation marks or hype adjectives (seamless, revolutionary, game-changing, unlock, luxury)</td></tr>
          <tr><td><strong>Retired Terms</strong></td><td>"Verified relationship", "custom lot sale", explicit fee labels</td><td>"Verified partner", "group sell", "autopsy", unlabeled "platform fee", stale "5% lot fee"</td></tr>
          <tr><td><strong>Evidence Labeling</strong></td><td>Tag every figure with <code>SCREENSHOT</code>, <code>DIAGRAM</code>, <code>EXAMPLE</code>, or <code>PLATE</code></td><td>Unlabeled mockups or sample arithmetic presented as guaranteed ROI</td></tr>
        </tbody>
      </table>

      <div class="card-dark" style="margin-top:18px;">
        <p class="kicker">CANONICAL COLOPHON &amp; CONTACT</p>
        <p class="mono" style="font-size:8.3pt;color:var(--parchment);margin-top:6px;">
          © 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.<br/>
          AUCTUM — THE TRUST ENGINE COMPANY · marcus@auctum.coffee · auctum.coffee/trust
        </p>
      </div>

      <footer class="run-foot">
        <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
        <span>BRAND GUIDELINES · 04 / 04</span>
      </footer>
    </section>`,
  ];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>AUCTUM-Brand-Identity-Guidelines</title><style>${baseCss()}</style></head><body>${pages.join("\n")}</body></html>`;
}

// ============================================================================
// 7. MARKETING NARRATIVES & ALL-PERSONA CAMPAIGN PLAYBOOK (6 pages, US Letter)
// ============================================================================
function buildMarketingPlaybookHtml() {
  const pages = [
    // P1: COVER & CORE POSITIONING
    `<section class="sheet">
      ${SPINE_ALL}
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${sealInlineSvg("#17231D", 44, "mp-1")}
          <div>
            <div class="display" style="font-size:15pt;font-weight:600;letter-spacing:0.12em;">AUCTUM.COFFEE</div>
            <div class="kicker" style="font-size:6.8pt;">STRATEGIC PLAYBOOK · MARKETING NARRATIVES &amp; ALL-PERSONA CAMPAIGN</div>
          </div>
        </div>
        <span class="mono" style="font-size:7.3pt;color:var(--slate);">EDITION 2026.12</span>
      </div>

      <p class="kicker">CORE STRATEGIC POSITIONING</p>
      <h1 class="display" style="font-size:32pt;margin-top:6px;">One ledger from farm gate to <em>morning cup</em>.</h1>
      <p class="deck" style="margin-top:10px;max-width:6.4in;">
        Coffee has six distinct commercial doors — farmers, collectors, importers, roasters, cafés, and drinkers — yet every incumbent tool silos one link and hides the rest. AUCTUM lets every persona write to one verifiable ledger while protecting private commercial books.
      </p>

      <div class="grid-2" style="margin-top:14px;">
        <div class="card">
          <p class="kicker">CATEGORY FRAME</p>
          <h3 class="sub-h" style="margin-top:4px;">The Trust Engine for Coffee</h3>
          <p style="font-size:8.7pt;">
            Not a broker, not an ERP locked in a basement, and not a marketing QR sticker bolted onto unverified claims. AUCTUM is verifiable operating software where compliance, quality science, and fair-floor settlement happen automatically as a byproduct of daily work.
          </p>
        </div>
        <div class="card-tint">
          <p class="kicker">THREE STRATEGIC PILLARS</p>
          <ul class="clean" style="font-size:8.6pt;margin-top:5px;">
            <li><strong>Procedure Over Promise:</strong> SHA-256 hashes, WGS84 polygons, ISO 6346 container checks, and Ed25519 offers replace self-reported PDFs.</li>
            <li><strong>Zero Origin Extraction:</strong> Farmers and field collectors pay $0 forever; floor payments are never gated.</li>
            <li><strong>Privacy With Proof:</strong> 4-Ring Sovereign Shield lets importers prove EUDR and fair pass-through without exposing supplier lists.</li>
          </ul>
        </div>
      </div>

      <div class="card" style="margin-top:12px;">
        <p class="kicker">ECOSYSTEM MESSAGING MATRIX — ALL USER PERSONAS</p>
        <table class="ledger" style="margin-top:6px;">
          <thead><tr><th>Door / Persona</th><th>Core Pain Solved</th><th>Headline Hook</th><th>Primary CTA</th></tr></thead>
          <tbody>
            <tr><td><strong style="color:#315C26;">01 · Farmer</strong></td><td>Unproven quality &amp; opaque farmgate pricing</td><td>Keep your harvest record, plot map, and buyer book — free forever.</td><td class="mono">auctum.coffee/doors#farmer</td></tr>
            <tr><td><strong style="color:#315C26;">Collector Partner</strong></td><td>Paper scale tickets, 2G drops &amp; advance disputes</td><td>Sunlit 2G field ledger with bilingual Zalo split receipts ($0 forever).</td><td class="mono">auctum.coffee/collector</td></tr>
            <tr><td><strong style="color:#4A3728;">06 · The Steward</strong></td><td>EUDR exposure, demurrage burn &amp; margin leakage</td><td>Prove every lot to EU/US buyers without exposing your farm roster.</td><td class="mono">auctum.coffee/steward</td></tr>
            <tr><td><strong style="color:#1A6666;">02 · Roaster</strong></td><td>Manual DDS files &amp; disconnected roast recipes</td><td>Verify green intake, version Artisan profiles, and build Foundry lots.</td><td class="mono">auctum.coffee/doors#roaster</td></tr>
            <tr><td><strong style="color:#1A3A6B;">03 · Café / Shop</strong></td><td>Thin bar margins &amp; generic origin stories</td><td>POS costing, QR story ledgers, loyalty, and EUDR badges in one desk.</td><td class="mono">auctum.coffee/doors#shop</td></tr>
            <tr><td><strong style="color:#5B3A8B;">04 · Cupper</strong></td><td>Unverified tasting notes &amp; scattered score sheets</td><td>Scan every bag to origin, earn Learn tiers, and publish your Table Kit.</td><td class="mono">auctum.coffee/doors#consumer</td></tr>
            <tr><td><strong style="color:#7A5C14;">05 · Patron</strong></td><td>Distance from origin craft and custom harvests</td><td>Commission a Flavor Foundry lot and follow its verified dossier.</td><td class="mono">auctum.coffee/patron</td></tr>
          </tbody>
        </table>
      </div>

      <footer class="run-foot">
        <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
        <span>PLAYBOOK · 01 / 06</span>
      </footer>
    </section>`,

    // P2: DEEP NARRATIVE — COLLECTOR PARTNER
    `<section class="sheet">
      <div class="spine-single" style="background:#315C26;"></div>
      <header class="run-head">
        <span>AUCTUM.COFFEE · MARKETING NARRATIVES PLAYBOOK</span>
        <span>PERSONA 1 · COLLECTOR PARTNER</span>
      </header>
      <p class="kicker" style="color:#315C26;">SECTION 02 · COLLECTOR PARTNER NARRATIVE &amp; OBJECTION HANDLING</p>
      <h2 class="sec-h">Winning Origin Buying Stations &amp; Field Aggregators</h2>
      <p>
        Collectors are frequently blamed by downstream buyers yet asked to shoulder compliance paperwork with zero budget. AUCTUM treats collectors as essential partners: we remove their clerical friction, defend their reputation with farmers, and charge them nothing.
      </p>

      <div class="grid-2" style="margin-top:10px;">
        <div class="card">
          <h3 class="sub-h" style="color:#315C26;">Value Proposition Stack</h3>
          <ul class="clean" style="font-size:8.6pt;">
            <li><strong>Economic:</strong> $0 forever. Faster mill acceptance because Green Grade 2.0 and WGS84 plots are pre-verified at the buying station.</li>
            <li><strong>Relational:</strong> Bilingual Zalo split receipts show farmers exact coffee proceeds separately from fertilizer credit repayments — ending harvest-end disputes.</li>
            <li><strong>Operational:</strong> Works in bright sun and zero-signal mountain valleys via offline SHA-256 queuing and 1-tap Vietnamese Audio SOP.</li>
          </ul>
        </div>
        <div class="card-tint">
          <h3 class="sub-h">Field Objection Handling</h3>
          <table class="ledger">
            <thead><tr><th>Objection</th><th>Factual Response</th></tr></thead>
            <tbody>
              <tr><td>"We lose 4G on the mountain."</td><td>Every receipt saves locally first with a SHA-256 hash and syncs when 2G/Wi-Fi returns.</td></tr>
              <tr><td>"Will exporters steal our farmer contacts?"</td><td>Ring 4 Sovereign Shield redacts farmer phones and MoMo IDs on the handset before upload.</td></tr>
              <tr><td>"My crew cannot learn complex apps."</td><td>Three sunlit tabs, 15-minute Crockford pairing, and 1-tap Vietnamese spoken guidance.</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card" style="margin-top:12px;">
        <p class="kicker" style="color:#315C26;">ZALO / WHATSAPP FIELD INVITE SCRIPTS (READY TO SEND)</p>
        <div class="grid-2" style="margin-top:8px;">
          <div style="background:var(--parchment);padding:10px;border:1px solid var(--hairline);">
            <p class="kicker">ENGLISH (ORIGIN MILL COORDINATOR)</p>
            <p style="font-size:8.4pt;margin-top:5px;margin-bottom:0;">
              "We are using AUCTUM Collector Desk this harvest for Plot Walk and Zalo split receipts. It is free forever ($0), works offline on 2G, and keeps your farmers' phone numbers private on your own phone. Open auctum.coffee/collector and reply when ready for your 15-minute pairing code."
            </p>
          </div>
          <div style="background:var(--parchment);padding:10px;border:1px solid var(--hairline);">
            <p class="kicker">TIẾNG VIỆT (ĐẠI LÝ THU MUA)</p>
            <p style="font-size:8.4pt;margin-top:5px;margin-bottom:0;">
              "Vụ này bên mình dùng AUCTUM Collector Desk để đo rẫy WGS84 và gửi biên nhận Zalo tách riêng tiền cà phê với tạm ứng phân bón. Miễn phí trọn đời ($0), lưu ngoại tuyến khi mất sóng 2G, và ẩn số điện thoại nông dân ngay trên máy. Anh/chị mở auctum.coffee/collector rồi nhắn để nhận mã ghép nối 15 phút."
            </p>
          </div>
        </div>
      </div>

      <footer class="run-foot">
        <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
        <span>PLAYBOOK · 02 / 06</span>
      </footer>
    </section>`,

    // P3: DEEP NARRATIVE — DOOR 06 STEWARD / IMPORTER
    `<section class="sheet">
      <div class="spine-single" style="background:#4A3728;"></div>
      <header class="run-head">
        <span>AUCTUM.COFFEE · MARKETING NARRATIVES PLAYBOOK</span>
        <span>PERSONA 2 · DOOR 06 STEWARD</span>
      </header>
      <p class="kicker" style="color:#4A3728;">SECTION 03 · DOOR 06 STEWARD (IMPORTER &amp; EXPORTER) NARRATIVE</p>
      <h2 class="sec-h">Selling Compliance, Logistics Control &amp; Relationship Protection</h2>
      <p>
        European and North American green coffee importers do not fear compliance — they fear disintermediation and port delays. Door 06 reframes traceability from an existential margin threat into a defensible, cryptographically shielded operating desk.
      </p>

      <div class="grid-2" style="margin-top:10px;">
        <div class="card">
          <h3 class="sub-h" style="color:#4A3728;">Executive Value Pillars</h3>
          <ul class="clean" style="font-size:8.6pt;">
            <li><strong>Zero-PII Commercial Shield:</strong> Issue Ed25519 Sealed Offer Sheets proving EUDR baseline, moisture spec, and GAP-3 floor pass-through while toggling Farmer Name and Exact Farmgate OFF by default.</li>
            <li><strong>Control Tower Financial Defense:</strong> Catch ISO 6346 seal discrepancies before vessel loading, monitor destination demurrage/detention free days, model 2026 100% EU ETS maritime surcharges, and verify UCP 600 L/C documents before bank presentation.</li>
            <li><strong>Science-Backed Claim Prevention:</strong> GAB ShelfLife sorption models and SpecLab FT-NIR fingerprints prevent faded-cup arrival disputes before containers cross the equator.</li>
          </ul>
        </div>
        <div class="card-tint">
          <h3 class="sub-h">Importer Objection Handling</h3>
          <table class="ledger">
            <thead><tr><th>Objection</th><th>Factual Response</th></tr></thead>
            <tbody>
              <tr><td>"Will roasters bypass us using polygon data?"</td><td>No. Ring 3 Postgres RLS isolates supplier rosters; Ring 2 Sealed Offers prove compliance without exposing farm contacts.</td></tr>
              <tr><td>"Our origin mills run on paper &amp; Zalo."</td><td>Collectors use the free 2G Collector Desk and Paper Desk 2.0 OCR ingests existing BOL/Phyto/COO PDFs.</td></tr>
              <tr><td>"We cannot justify new SaaS budget mid-crop."</td><td>Door 06 subscription billing is off until April 1, 2027 (M4), with a 1.25% founding trade fee for pilot corridors.</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card" style="margin-top:12px;">
        <p class="kicker" style="color:#4A3728;">EXECUTIVE OUTBOUND EMAIL TEMPLATE (EU / US IMPORT HOUSE)</p>
        <p style="font-size:8.4pt;margin-top:6px;line-height:1.55;">
          <strong>Subject:</strong> EUDR proof without exposing your farm list — Door 06 on AUCTUM.COFFEE<br/><br/>
          [First Name],<br/>
          Most traceability tools ask importers to hand over their origin roster to prove EUDR compliance. We built Door 06 (The Steward) on AUCTUM.COFFEE so you never have to.<br/><br/>
          Your origin collectors capture WGS84 polygons, bilingual Zalo split receipts, and dual-sided 350g green grades free ($0) on 2G. Inside your Ring 3 vault, Paper Desk 2.0 checks ISO 6346 seals and BL weights, the Logistics Control Tower tracks Incoterms 2020 landed cost, demurrage free time, and 2026 EU ETS maritime exposure, and Tab 6 signs Ed25519 zero-PII Sealed Offer Sheets for your roasters.<br/><br/>
          Door 06 billing is off until April 1, 2027 (M4). Happy to walk your team through one live container lane at auctum.coffee/steward.<br/><br/>
          — Marcus · AUCTUM.COFFEE · marcus@auctum.coffee
        </p>
      </div>

      <footer class="run-foot">
        <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
        <span>PLAYBOOK · 03 / 06</span>
      </footer>
    </section>`,

    // P4: ALL-PERSONA SOCIAL MEDIA CAMPAIGN ARCHITECTURE
    `<section class="sheet">
      ${SPINE_ALL}
      <header class="run-head">
        <span>AUCTUM.COFFEE · ALL-PERSONA SOCIAL CAMPAIGN</span>
        <span>LINKEDIN · INSTAGRAM · X · ZALO</span>
      </header>
      <p class="kicker">SECTION 04 · COORDINATED MULTI-PERSONA CAMPAIGN ARCHITECTURE</p>
      <h2 class="sec-h">Campaign Theme: "One Ledger. Six Doors. Verified, from Origin."</h2>
      <p>
        Designed to introduce the full AUCTUM.COFFEE ecosystem in a single visual language — linking Door 01 Farmers and Collector Partners through Door 06 Stewards, Door 02 Roasters, Door 03 Cafés, Door 04 Cuppers, and Door 05 Patrons.
      </p>

      <table class="ledger" style="margin-top:10px;">
        <thead><tr><th>Asset</th><th>Format</th><th>Target Personas</th><th>Core Visual &amp; Copy Hook</th></tr></thead>
        <tbody>
          <tr><td><strong>01 · Hero Anchor</strong></td><td class="mono">1080 × 1350<br/>IG / LinkedIn Portrait</td><td>All 6 Doors + Collector</td><td>6-color persona spine + burlap sacks plate. Headline: <em>One ledger from farm gate to morning cup.</em></td></tr>
          <tr><td><strong>02 · Ecosystem Carousel</strong></td><td class="mono">1080 × 1350<br/>5-Slide Deck</td><td>All Personas (Slide-by-Slide)</td><td>Slide 1: The Broken Chain · Slide 2: Farmer &amp; Collector ($0) · Slide 3: Door 06 Steward (4-Ring Shield) · Slide 4: Roaster, Foundry &amp; Café · Slide 5: Cupper, Patron &amp; QR CTA.</td></tr>
          <tr><td><strong>03 · Executive Card</strong></td><td class="mono">1200 × 627<br/>LinkedIn / X Landscape</td><td>Importers, Roasters, Shop Owners</td><td>Dark ink &amp; parchment split card announcing Door 06 Steward Desk, Logistics Control Tower &amp; April 1, 2027 M4 schedule.</td></tr>
          <tr><td><strong>04 · Vertical Story / Reel</strong></td><td class="mono">1080 × 1920<br/>15s Motion / Story Kit</td><td>All Personas (Discovery)</td><td>3-beat kinetic editorial sequence (Origin Scale → Ocean Control Tower → Bag QR Cup) closing on the AUCTUM.COFFEE compass seal.</td></tr>
        </tbody>
      </table>

      <div class="grid-2" style="margin-top:12px;">
        <div class="card">
          <h3 class="sub-h">Caption — Hero Anchor (Instagram / LinkedIn)</h3>
          <p style="font-size:8.3pt;line-height:1.5;">
            Verification is a procedure, not a promise.<br/><br/>
            Coffee moves through six hands before it reaches a morning cup: farmers, field collectors, exporters and importers, roasters, cafés, and drinkers. Until now, every hand kept a separate notebook.<br/><br/>
            AUCTUM.COFFEE connects all six doors on one verifiable ledger — free forever for farmers and origin collectors ($0), shielded by a four-ring privacy firewall for Door 06 importers, and open to any drinker who scans a bag.<br/><br/>
            Read all nine guides at auctum.coffee/guides or write to marcus@auctum.coffee.<br/><br/>
            <span class="mono" style="font-size:7.4pt;color:var(--slate);">#AUCTUM #SpecialtyCoffee #EUDR #CoffeeTraceability #GreenCoffee #CoffeeRoasters #DirectTrade</span>
          </p>
        </div>
        <div class="card-tint">
          <h3 class="sub-h">Caption — LinkedIn Door 06 Steward Launch</h3>
          <p style="font-size:8.3pt;line-height:1.5;">
            Importers should not have to expose their supplier list to prove EUDR compliance.<br/><br/>
            Door 06 (The Steward) on AUCTUM.COFFEE separates cryptographic proof from commercial disclosure:<br/>
            — Ring 4: Farmer phones and MoMo IDs redacted locally on 2G Collector handsets.<br/>
            — Ring 3: Tenant-isolated vault with Paper Desk 2.0 ISO 6346 OCR, Incoterms 2020 landed cost, Demurrage Guard, 2026 EU ETS maritime carbon, and GAB ShelfLife science.<br/>
            — Ring 2: Per-buyer Ed25519 Sealed Offer Sheets.<br/><br/>
            Door 06 subscription billing stays off until April 1, 2027 (M4), with a 1.25% founding trade fee. Inspect the desk at auctum.coffee/steward.
          </p>
        </div>
      </div>

      <footer class="run-foot">
        <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
        <span>PLAYBOOK · 04 / 06</span>
      </footer>
    </section>`,

    // P5: ALL-PERSONA SOCIAL COPY MATRIX + WCAG ALT TEXT
    `<section class="sheet">
      ${SPINE_ALL}
      <header class="run-head">
        <span>AUCTUM.COFFEE · ALL-PERSONA SOCIAL CAMPAIGN</span>
        <span>PERSONA SPOTLIGHTS &amp; ALT TEXT</span>
      </header>
      <p class="kicker">SECTION 05 · WEEKLY PERSONA SPOTLIGHT COPY &amp; ACCESSIBILITY</p>
      <h2 class="sec-h">Six-Week Rollout Cadence Across Every Door</h2>

      <table class="ledger" style="margin-top:10px;">
        <thead><tr><th>Week</th><th>Spotlight Door</th><th>Primary Channel</th><th>Headline &amp; Proof Point</th></tr></thead>
        <tbody>
          <tr><td class="mono">WK 01</td><td><strong>Ecosystem Anchor</strong></td><td>LinkedIn + IG + X</td><td>"One ledger. Six doors." Launch hero post + 5-slide carousel + auctum.coffee/guides.</td></tr>
          <tr><td class="mono">WK 02</td><td><strong>01 · Farmer &amp; Collector</strong></td><td>Zalo + FB + IG</td><td>"Built for midday sun and 2G." Share Collector One-Pager + EN/VI laminated scale card (Guide 08).</td></tr>
          <tr><td class="mono">WK 03</td><td><strong>06 · The Steward</strong></td><td>LinkedIn + Direct Email</td><td>"Prove EUDR without exposing your farm book." Highlight 4-Ring Shield + Logistics Control Tower + M4 billing schedule.</td></tr>
          <tr><td class="mono">WK 04</td><td><strong>02 · Roaster &amp; Foundry</strong></td><td>IG + LinkedIn</td><td>"From green intake QC to Artisan roast versions." Feature Roaster Pro ($79/mo) &amp; Founding-50 ($99.50/mo locked 24 mo).</td></tr>
          <tr><td class="mono">WK 05</td><td><strong>03 · Café / Shop / Bar</strong></td><td>IG + Local Press</td><td>"Every cup carries its own ledger." Feature POS margin dashboard, QR print batches, and Founding Shop ($89.50/loc/mo).</td></tr>
          <tr><td class="mono">WK 06</td><td><strong>04 · Cupper &amp; 05 · Patron</strong></td><td>IG + X + Circles</td><td>"Scan the bag. Read the procedure." Highlight free Cupper Learn tiers, Table Kit, Cupper Pro ($19/mo), and Patron Foundry lots.</td></tr>
        </tbody>
      </table>

      <div class="card-tint" style="margin-top:14px;">
        <h3 class="sub-h">WCAG 2.2 AA Alt-Text Templates (Required on Every Published Image)</h3>
        <ul class="clean" style="font-size:8.4pt;margin-top:5px;">
          <li><strong>Hero Portrait:</strong> "Archival parchment editorial card for AUCTUM.COFFEE with a six-color persona bar on the left edge, framed photograph of green coffee burlap sacks, and serif headline reading: One ledger from farm gate to morning cup."</li>
          <li><strong>5-Slide Carousel:</strong> Provide slide-specific descriptive alt text naming the visible persona color band, headline, and exact URL (<code>auctum.coffee/guides</code>).</li>
          <li><strong>LinkedIn Steward Card:</strong> "Split ink and parchment executive card for AUCTUM.COFFEE Door 06 Steward Desk showing the four-ring privacy sequence from origin handset to zero-PII buyer offer sheet, noting billing off until April 1, 2027."</li>
        </ul>
      </div>

      <footer class="run-foot">
        <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
        <span>PLAYBOOK · 05 / 06</span>
      </footer>
    </section>`,

    // P6: TRADE SHOW / EVENT & KPI GOVERNANCE
    `<section class="sheet sheet-dark">
      ${SPINE_ALL}
      <div style="display:flex;justify-content:space-between;align-items:center;">
        ${sealInlineSvg("#F1F2EA", 50, "mp-6")}
        <span class="kicker">SECTION 06 · TRADE EVENTS &amp; MEASUREMENT</span>
      </div>
      <h2 class="display" style="font-size:27pt;color:var(--parchment);margin-top:16px;">Field deployment &amp; <em>measurable</em> attribution.</h2>
      <p class="deck" style="margin-top:8px;">Connecting physical collateral, Canva social campaigns, and live QR verification across trade shows and origin workshops.</p>

      <div class="grid-2" style="margin-top:16px;">
        <div class="card-dark">
          <p class="kicker">EVENT &amp; BOOTH KIT (SCA / WORLD OF COFFEE / ORIGIN)</p>
          <ul class="clean" style="font-size:8.6pt;color:var(--parchment);margin-top:6px;">
            <li>Print 4-Page Collector/Steward Brochure on 130gsm uncoated cream/natural stock to match <code>#F1F2EA</code> parchment without gloss glare.</li>
            <li>Keep laminated EN/VI Collector One-Pagers and Guide 08 page 09 at origin mill desks.</li>
            <li>Run a live 90-second demo at the booth: scan a 15-minute Crockford code on a phone, submit one Zalo split receipt, and watch the Steward Queue update in real time.</li>
          </ul>
        </div>
        <div class="card-dark">
          <p class="kicker">UTM &amp; CONVERSION INSTRUMENTATION</p>
          <p style="font-size:8.6pt;color:var(--parchment);margin-top:6px;">Track every campaign touchpoint cleanly without invasive third-party ad trackers:</p>
          <ul class="clean" style="font-size:8.4pt;color:#D5DAC6;margin-top:4px;">
            <li><code>?utm_source=linkedin&amp;utm_campaign=door06_launch</code></li>
            <li><code>?utm_source=zalo&amp;utm_campaign=collector_harvest</code></li>
            <li><code>?utm_source=print_brochure&amp;utm_medium=qr</code></li>
          </ul>
          <p style="font-size:8.3pt;color:#A7B3A9;margin-top:8px;">Core funnel metrics: Guide PDF downloads, Collector handsets paired, first synced outbox packet, Steward corridor trials, and Sealed Offer links verified by roasters.</p>
        </div>
      </div>

      <div class="card-dark" style="margin-top:16px;display:flex;justify-content:space-between;align-items:center;">
        <div>
          <p class="kicker">CAMPAIGN OWNERSHIP &amp; REGISTRY CONTACT</p>
          <p class="mono" style="font-size:8.4pt;color:var(--parchment);margin-top:5px;">
            MARCUS · marcus@auctum.coffee · auctum.coffee/guides · auctum.coffee/trust
          </p>
        </div>
        <img src="${QR_HOME}" alt="QR auctum.coffee" style="width:74px;height:74px;background:#F1F2EA;padding:5px;"/>
      </div>

      <footer class="run-foot">
        <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
        <span>PLAYBOOK · 06 / 06</span>
      </footer>
    </section>`,
  ];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>AUCTUM-Marketing-Narratives-Playbook</title><style>${baseCss()}</style></head><body>${pages.join("\n")}</body></html>`;
}

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-setuid-sandbox"],
});

try {
  await renderHtmlToPdf(browser, buildBrochureHtml(), join(DELIVERABLES_DIR, "AUCTUM-Collector-Steward-Brochure.pdf"), { format: "Letter" });
  await renderHtmlToPdf(browser, buildCollectorOnePagerHtml(), join(DELIVERABLES_DIR, "AUCTUM-One-Pager-Collector-Partner.pdf"), { format: "Letter" });
  await renderHtmlToPdf(browser, buildStewardOnePagerHtml(), join(DELIVERABLES_DIR, "AUCTUM-One-Pager-Steward-Importer.pdf"), { format: "Letter" });
  await renderHtmlToPdf(browser, buildLetterheadHtml("letter"), join(DELIVERABLES_DIR, "AUCTUM-Official-Letterhead-US-Letter.pdf"), { format: "Letter" });
  await renderHtmlToPdf(browser, buildLetterheadHtml("A4"), join(DELIVERABLES_DIR, "AUCTUM-Official-Letterhead-A4.pdf"), { format: "A4" });
  await renderHtmlToPdf(browser, buildBrandGuidelinesHtml(), join(DELIVERABLES_DIR, "AUCTUM-Brand-Identity-Guidelines.pdf"), { format: "Letter" });
  await renderHtmlToPdf(browser, buildMarketingPlaybookHtml(), join(DELIVERABLES_DIR, "AUCTUM-Marketing-Narratives-Playbook.pdf"), { format: "Letter" });
  console.log(`Compiled 7 brand, stationery & marketing PDFs in ${DELIVERABLES_DIR}`);
} finally {
  await browser.close();
}
