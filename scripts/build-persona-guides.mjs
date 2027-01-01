#!/usr/bin/env node
/**
 * Compiles:
 *   1. AUCTUM-Guide-08-Collector-Partner.pdf -> public/guides/collector.pdf
 *   2. AUCTUM-Guide-09-Steward-Importer.pdf  -> public/guides/steward.pdf
 *   3. AUCTUM-User-Guides-Index.pdf          -> scratch/auctum-deliverables/
 *
 * Uses live /collector and /steward screenshots captured from the running app,
 * authentic editorial plates from public/, and AUCTUM archival burlap/ledger CSS.
 */
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import {
  baseCss,
  badgeHtml,
  COLLECTOR_TO_STEWARD_FLOW_SVG,
  DELIVERABLES_DIR,
  FOUR_RING_DIAGRAM_SVG,
  PUBLIC_DIR,
  qrSvgDataUri,
  renderHtmlToPdf,
  REPO_ROOT,
  SCREENSHOT_DIR,
  sealInlineSvg,
  toDataUri,
} from "./lib/editorial-kit.mjs";

mkdirSync(DELIVERABLES_DIR, { recursive: true });
mkdirSync(join(REPO_ROOT, "public", "guides"), { recursive: true });

const shot = (name) => {
  const p = join(SCREENSHOT_DIR, name);
  if (!existsSync(p)) throw new Error(`Missing screenshot: ${p}`);
  return toDataUri(p);
};
const plate = (name) => toDataUri(join(PUBLIC_DIR, name));

const QR_COLLECTOR = await qrSvgDataUri("https://auctum.coffee/collector", { dark: "#17231D", light: "#F1F2EA" });
const QR_STEWARD = await qrSvgDataUri("https://auctum.coffee/steward", { dark: "#17231D", light: "#F1F2EA" });
const QR_GUIDES = await qrSvgDataUri("https://auctum.coffee/guides", { dark: "#17231D", light: "#F1F2EA" });

function pageChrome({ docLabel, pageNum, totalPages, spineColor, dark = false, bodyHtml }) {
  return `
  <section class="sheet ${dark ? "sheet-dark" : ""}">
    <div class="spine-single" style="background:${spineColor};"></div>
    ${
      !dark
        ? `<header class="run-head">
      <span>AUCTUM.COFFEE · ${docLabel}</span>
      <span>VERIFIED, FROM ORIGIN</span>
    </header>`
        : ""
    }
    <div style="flex:1;display:flex;flex-direction:column;">
      ${bodyHtml}
    </div>
    <footer class="run-foot">
      <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
      <span>PAGE ${String(pageNum).padStart(2, "0")} / ${String(totalPages).padStart(2, "0")}</span>
    </footer>
  </section>`;
}

// ============================================================================
// GUIDE 08 — COLLECTOR PARTNER GUIDE (10 pages, US Letter)
// ============================================================================
function buildCollectorGuideHtml() {
  const TOTAL = 10;
  const SPINE = "#315C26";
  const DOC = "GUIDE 08 · COLLECTOR PARTNER";

  const pages = [
    // P1: COVER
    `<section class="sheet">
      <div class="spine-single" style="background:${SPINE};width:12px;"></div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${sealInlineSvg("#17231D", 46, "c-cov")}
          <div>
            <div class="display" style="font-size:15pt;font-weight:600;letter-spacing:0.12em;">AUCTUM.COFFEE</div>
            <div class="kicker" style="font-size:6.8pt;margin-top:2px;">USER GUIDE SERIES · GUIDE 08</div>
          </div>
        </div>
        <span class="pill" style="background:#315C26;color:#F1F2EA;">PARTNER · ORIGIN CORRIDOR</span>
      </div>

      <p class="kicker" style="color:${SPINE};margin-top:6px;">FOR ORIGIN COLLECTORS, BUYING STATIONS &amp; COOPERATIVE FIELD AGENTS</p>
      <h1 class="display" style="font-size:36pt;margin-top:8px;">Collector Partner <em>Desk</em></h1>
      <p class="deck" style="margin-top:12px;max-width:6.2in;">
        How to pair a field handset, walk farm plots to six-decimal precision, record bilingual Zalo receipts that separate coffee proceeds from fertilizer advances, grade 350g green samples, and sync reliably over 2G connections.
      </p>

      <div class="figure" style="margin-top:18px;">
        <img src="${plate("plate-drying-beds.png")}" alt="Coffee drying beds at origin" style="max-height:3.65in;object-fit:cover;"/>
        <div class="fig-cap">
          <span>PLATE — ORIGIN DRYING BEDS &amp; COLLECTION CORRIDOR, CENTRAL HIGHLANDS</span>
          ${badgeHtml("PLATE")}
        </div>
      </div>

      <div class="grid-3" style="margin-top:14px;">
        <div class="card">
          <p class="kicker">COST TO COLLECTORS</p>
          <p class="display" style="font-size:18pt;margin-top:4px;color:${SPINE};">$0 · Free forever</p>
          <p style="font-size:8.4pt;color:var(--slate);margin-top:3px;">Field intake, floor receipts, and plot walks are never gated behind a subscription.</p>
        </div>
        <div class="card">
          <p class="kicker">CONNECTIVITY MODEL</p>
          <p class="display" style="font-size:18pt;margin-top:4px;">2G Offline-First</p>
          <p style="font-size:8.4pt;color:var(--slate);margin-top:3px;">Every packet is hashed with SHA-256 on device and replayed when signal returns.</p>
        </div>
        <div class="card">
          <p class="kicker">PRIVACY FLOOR</p>
          <p class="display" style="font-size:18pt;margin-top:4px;">Ring 4 Local Shield</p>
          <p style="font-size:8.4pt;color:var(--slate);margin-top:3px;">Farmer phones and MoMo IDs are redacted on the handset before cloud transit.</p>
        </div>
      </div>

      <footer class="run-foot">
        <span>ROUTE: auctum.coffee/collector · CORRESPONDENCE: marcus@auctum.coffee</span>
        <span>EDITION 2026.12 · PAGE 01 / ${TOTAL}</span>
      </footer>
    </section>`,

    // P2: WHO IT IS FOR + READING THE BADGES + ARCHITECTURE FLOW
    pageChrome({
      docLabel: DOC,
      pageNum: 2,
      totalPages: TOTAL,
      spineColor: SPINE,
      bodyHtml: `
      <p class="kicker" style="color:${SPINE};">CHAPTER 01 · ORIENTATION</p>
      <h2 class="sec-h">What the Collector Partner Desk does</h2>
      <p>
        In specialty and commercial origin corridors, independent collectors and buying stations bridge smallholders and export mills. Historically, collector records lived on paper scale tickets, voice notes, and informal fertilizer credit books. When European Union Deforestation Regulation (EUDR) and importer price-floor audits arrived, paper records broke down.
      </p>
      <p>
        The AUCTUM Collector Partner Desk (<code>/collector</code>) turns any standard Android or iOS browser into a sunlit-readable field ledger. Collectors keep their own operational independence while giving farmers transparent split receipts and giving partnered exporters or importers (Door 06 Stewards) cryptographically verified origin evidence.
      </p>

      <div class="figure" style="margin-top:10px;">
        ${COLLECTOR_TO_STEWARD_FLOW_SVG}
        <div class="fig-cap">
          <span>END-TO-END ORIGIN COLLECTOR TO DOOR 06 STEWARD EVIDENCE CHAIN</span>
          ${badgeHtml("DIAGRAM")}
        </div>
      </div>

      <div class="grid-2" style="margin-top:10px;">
        <div class="card">
          <h3 class="sub-h">What this guide covers</h3>
          <table class="ledger">
            <thead><tr><th>Ch.</th><th>Workflow</th><th>Page</th></tr></thead>
            <tbody>
              <tr><td class="mono">02</td><td>Sunlit Field Mode, 2G toggle &amp; VI/EN Audio SOP</td><td class="mono">03</td></tr>
              <tr><td class="mono">03</td><td>15-Minute QR / Crockford Pairing &amp; 2G Inbox</td><td class="mono">04</td></tr>
              <tr><td class="mono">04</td><td>Plot Walk (WGS84 6-Decimal Overlap Check)</td><td class="mono">05</td></tr>
              <tr><td class="mono">05</td><td>ThunderPhone VI Voice &amp; Zalo Split Receipts</td><td class="mono">06</td></tr>
              <tr><td class="mono">06</td><td>Dual-Sided Green Grade Camera 2.0</td><td class="mono">07</td></tr>
              <tr><td class="mono">07</td><td>Offline 2G Outbox Replay &amp; SHA-256 Receipts</td><td class="mono">08</td></tr>
              <tr><td class="mono">08</td><td>Field Quick-Reference Card (EN / VI)</td><td class="mono">09</td></tr>
            </tbody>
          </table>
        </div>
        <div class="card-tint">
          <h3 class="sub-h">How to read labels in this guide</h3>
          <p style="font-size:8.6pt;">Every visual figure in the AUCTUM guide series carries an explicit source badge so field teams and auditors can tell live software captures from explanatory drawings:</p>
          <ul class="clean" style="font-size:8.6pt;margin-top:6px;">
            <li>${badgeHtml("SCREENSHOT")} — Captured directly from the running AUCTUM.COFFEE application.</li>
            <li>${badgeHtml("DIAGRAM")} — System flow, privacy ring, or data-boundary schematic.</li>
            <li>${badgeHtml("EXAMPLE")} — Illustrative numbers demonstrating pass-through or grading math, not a price forecast or revenue projection.</li>
            <li>${badgeHtml("PLATE")} — Documentary photography from the AUCTUM visual archive.</li>
          </ul>
          <hr class="rule"/>
          <p class="kicker">FREE FOREVER COMMITMENT</p>
          <p style="font-size:8.4pt;margin-top:4px;">Farmers and field collectors pay <strong>$0</strong>. AUCTUM never deducts a fee from farmgate floor payments.</p>
        </div>
      </div>`,
    }),

    // P3: SUNLIT FIELD MODE + MOBILE + AUDIO SOP
    pageChrome({
      docLabel: DOC,
      pageNum: 3,
      totalPages: TOTAL,
      spineColor: SPINE,
      bodyHtml: `
      <p class="kicker" style="color:${SPINE};">CHAPTER 02 · FIELD READINESS</p>
      <h2 class="sec-h">Sunlit Mode, Offline Toggle &amp; One-Tap Audio SOP</h2>
      <p>
        Coffee buying happens at drying patios, roadside scales, and remote hillside plots where midday glare washes out low-contrast dashboards and cellular towers drop to intermittent 2G. The top command bar of <code>/collector</code> addresses those three physical realities first.
      </p>

      <div class="grid-12" style="margin-top:8px;align-items:start;">
        <div>
          <div class="figure">
            <img src="${shot("collector-overview-zalo.png")}" alt="Collector Desk desktop overview"/>
            <div class="fig-cap">
              <span>LIVE CAPTURE — /collector TOP COMMAND BAR &amp; ACTIVE INTAKE SURFACE</span>
              ${badgeHtml("SCREENSHOT")}
            </div>
          </div>
          <div class="card" style="margin-top:8px;">
            <h3 class="sub-h">Top bar field controls</h3>
            <ul class="clean" style="font-size:8.8pt;">
              <li><strong>Sunlit Outdoor Mode:</strong> Enabled by default. Switches the surface to high-contrast archival ivory with dark ink borders and 48px+ touch targets readable under direct tropical sun.</li>
              <li><strong>Offline 2G Simulation / Status:</strong> Lets field leads test offline queuing before leaving town, and automatically catches failed network requests when signal drops on the road.</li>
              <li><strong>1-Tap VI / EN Audio SOP:</strong> Speaks the step-by-step intake procedure aloud in Vietnamese (<code>vi</code>) or English (<code>en</code>) via the browser speech synthesizer so seasonal workers and low-literacy helpers follow the exact protocol without reading dense paragraphs.</li>
            </ul>
          </div>
        </div>
        <div class="figure">
          <img src="${shot("collector-mobile-field.png")}" alt="Collector Desk mobile sunlit viewport" style="max-height:5.8in;object-fit:contain;margin:0 auto;"/>
          <div class="fig-cap">
            <span>MOBILE FIELD VIEW (430PX)</span>
            ${badgeHtml("SCREENSHOT")}
          </div>
        </div>
      </div>`,
    }),

    // P4: FIELD INSTRUMENT PAIRING & 2G RETURN-PATH INBOX
    pageChrome({
      docLabel: DOC,
      pageNum: 4,
      totalPages: TOTAL,
      spineColor: SPINE,
      bodyHtml: `
      <p class="kicker" style="color:${SPINE};">CHAPTER 03 · HANDSET PAIRING &amp; 2G INBOX</p>
      <h2 class="sec-h">15-Minute Field Pairing &amp; Return-Path Alerts</h2>
      <p>
        A collector handset does not require permanent email-and-password credentials on a shared buying-station phone. Instead, an authorized Door 06 Steward issues a short-lived pairing grant from their desk, and the collector binds their phone in under 20 seconds.
      </p>

      <div class="grid-2" style="margin-top:8px;">
        <div class="card">
          <h3 class="sub-h">Pairing procedure</h3>
          <p><span class="step-num">01</span><strong>Request Pairing Code:</strong> The Steward opens the <em>Field Pairing Drawer</em> and generates a 15-minute QR code and 8-character Crockford Base32 code (omitting confusing characters <code>I</code>, <code>L</code>, <code>O</code>, and <code>U</code>).</p>
          <p><span class="step-num">02</span><strong>Scan or Type on Handset:</strong> On <code>/collector</code>, tap <em>Pair Field Instrument</em>, scan the QR or enter the Crockford code, and assign a device label (e.g., <em>Scale Phone — Cư M'gar Station 2</em>).</p>
          <p><span class="step-num">03</span><strong>Scoped Session Active:</strong> The handset receives a scoped device ID bound strictly to the Steward's tenant corridor. It cannot read other collectors' records or Steward commercial margins.</p>
          <p><span class="step-num">04</span><strong>Instant Revocation:</strong> If a phone is lost or a seasonal contract ends, the Steward revokes the device with one click. On the next heartbeat, the handset locks submission and displays <code>DEVICE REVOKED</code>.</p>
        </div>
        <div class="card-tint">
          <h3 class="sub-h">2G Return-Path Inbox &amp; Heartbeats</h3>
          <p style="font-size:8.8pt;">
            Field communication is two-way. Whenever the Collector Desk sends a lightweight heartbeat (<code>POST /v1/devices/heartbeat</code>), the server returns any queued <strong>Network Register Alerts</strong> and <strong>Steward Inbox Directives</strong> in a tiny JSON payload suited for EDGE/2G towers:
          </p>
          <ul class="clean" style="font-size:8.6pt;margin-top:6px;">
            <li><strong>Floor Price Updates:</strong> Daily regional benchmark changes or specialty cup-score bonus tracks.</li>
            <li><strong>Polygon Re-Walk Requests:</strong> Specific plot codes flagged for neighbor boundary overlap.</li>
            <li><strong>Moisture / Seal Alerts:</strong> Mill notifications when incoming parchment lots exceed 12.5% moisture.</li>
            <li><strong>Revocation Notice:</strong> Immediate kill-switch confirmation if a device key is rotated.</li>
          </ul>
          <hr class="rule"/>
          <p class="kicker">SECURITY BOUNDARY</p>
          <p style="font-size:8.4pt;margin-top:4px;">Pairing codes expire automatically after 15 minutes and cannot be replayed once claimed.</p>
        </div>
      </div>

      <div class="card-accent" style="margin-top:12px;">
        <p class="kicker" style="color:var(--oxblood);">TROUBLESHOOTING · IF A PAIRING CODE IS REJECTED</p>
        <p style="font-size:8.8pt;margin-top:4px;">
          Check two things: (1) confirm the handset clock is within 2 minutes of network time, and (2) verify the 15-minute window has not elapsed. If expired, ask the Steward desk to mint a fresh Crockford code — old codes are burned on expiry and cannot be extended.
        </p>
      </div>`,
    }),

    // P5: PLOT WALK (WGS84 6-DECIMAL OVERLAP VALIDATION)
    pageChrome({
      docLabel: DOC,
      pageNum: 5,
      totalPages: TOTAL,
      spineColor: SPINE,
      bodyHtml: `
      <p class="kicker" style="color:${SPINE};">CHAPTER 04 · PLOT WALK &amp; EUDR GEOMETRY</p>
      <h2 class="sec-h">Walking Farm Boundaries to Six-Decimal Precision</h2>
      <p>
        Under EUDR, every farm plot supplying coffee into the European Union must carry WGS84 coordinates with at least six decimal places (roughly 0.11 m resolution), with closed polygons for plots at or above 4 hectares and verified non-overlap against neighboring registered farms.
      </p>

      <div class="figure" style="margin-top:6px;">
        <img src="${shot("collector-plot-walk.png")}" alt="Collector Desk Plot Walk tab" style="max-height:3.1in;object-fit:cover;object-position:top;"/>
        <div class="fig-cap">
          <span>LIVE CAPTURE — PLOT WALK TAB WITH WGS84 OVERLAP VALIDATOR</span>
          ${badgeHtml("SCREENSHOT")}
        </div>
      </div>

      <div class="grid-2" style="margin-top:8px;">
        <div class="card">
          <h3 class="sub-h">Step-by-step plot capture</h3>
          <p style="font-size:8.7pt;"><span class="step-num">01</span>Open the <strong>PLOT WALK</strong> tab while standing at a clear sky corner of the parcel.</p>
          <p style="font-size:8.7pt;"><span class="step-num">02</span>Walk the perimeter clockwise, marking vertices where fence lines, shade trees, or terraces turn. Avoid standing directly under dense wet canopy when dropping a corner pin.</p>
          <p style="font-size:8.7pt;"><span class="step-num">03</span>Close the ring and tap <strong>Validate Polygon</strong>. AUCTUM computes parcel area in hectares and tests the bounding geometry against registered neighbor plots.</p>
          <p style="font-size:8.7pt;"><span class="step-num">04</span>Review the reason code: <span class="pill pill-ok">CLEAN</span> queues immediately to the SHA-256 outbox; <span class="pill pill-flag">OVERLAP</span> displays the conflicting plot code and overlap percentage so the collector can re-walk the shared border on site.</p>
        </div>
        <div class="card-tint">
          <h3 class="sub-h">Common boundary flags &amp; remedies</h3>
          <table class="ledger">
            <thead><tr><th>Status</th><th>Cause</th><th>Field Action</th></tr></thead>
            <tbody>
              <tr><td><span class="pill pill-ok">VALID</span></td><td>Closed ring, 6-dec WGS84, 0% overlap</td><td>Submit packet to 2G outbox</td></tr>
              <tr><td><span class="pill pill-flag">OVERLAP</span></td><td>Shared fence drifted into neighbor parcel</td><td>Re-walk shared edge with both farmers present</td></tr>
              <tr><td><span class="pill pill-warn">SELF-X</span></td><td>Path crossed itself (figure-eight trace)</td><td>Reset vertex list and walk outer edge clockwise</td></tr>
              <tr><td><span class="pill pill-warn">DRIFT</span></td><td>GPS HDOP &gt; 8 m under heavy cloud</td><td>Wait 30 seconds in clearing before pinning corner</td></tr>
            </tbody>
          </table>
        </div>
      </div>`,
    }),

    // P6: THUNDERPHONE VI VOICE CHECK-IN & ZALO SPLIT RECEIPTS
    pageChrome({
      docLabel: DOC,
      pageNum: 6,
      totalPages: TOTAL,
      spineColor: SPINE,
      bodyHtml: `
      <p class="kicker" style="color:${SPINE};">CHAPTER 05 · VOICE CHECK-IN &amp; ZALO SPLIT RECEIPTS</p>
      <h2 class="sec-h">Separating Coffee Proceeds from Fertilizer Advances</h2>
      <p>
        Pre-harvest fertilizer and cash advances are standard across coffee-growing regions, yet lumping advances into a single opaque harvest deduction hides true farmgate pay and triggers compliance failures. AUCTUM enforces a clean accounting split on every purchase receipt.
      </p>

      <div class="grid-2" style="margin-top:8px;">
        <div class="card">
          <h3 class="sub-h">How ThunderPhone &amp; Sovereign Shield work</h3>
          <ul class="clean" style="font-size:8.7pt;">
            <li><strong>Explicit Consent Toggle:</strong> Voice dictation only runs when the farmer's verbal consent box is checked on screen.</li>
            <li><strong>Local PII Redaction:</strong> Before any transcript leaves the handset, AUCTUM's Ring 4 Sovereign Shield automatically strips Vietnamese/international phone numbers (e.g., <code>+84 912 ...</code>) and e-wallet IDs (e.g., <code>MoMo:...</code>), replacing them with redaction markers and logging the redaction count.</li>
            <li><strong>80% Farmer Floor Guard:</strong> The receipt engine checks that net coffee proceeds paid to the farmer meet the required floor and that direct farmer share stays at or above <strong>80%</strong> of the producer upside pool.</li>
            <li><strong>Bilingual Zalo Output:</strong> Produces paired Vietnamese and English receipt messages ready to paste or forward via Zalo/SMS, stamped with a deterministic SHA-256 packet hash.</li>
          </ul>
        </div>
        <div class="card-tint">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <h3 class="sub-h" style="margin:0;">Split-receipt arithmetic</h3>
            ${badgeHtml("EXAMPLE")}
          </div>
          <p style="font-size:8.2pt;color:var(--slate);margin-bottom:6px;">Illustrative field check-in values (not a market quote or price guarantee):</p>
          <table class="ledger">
            <tbody>
              <tr><td>Lot Alias</td><td class="mono">Household Plot #14 (Cư M'gar)</td></tr>
              <tr><td>Delivered Weight</td><td class="mono">453.6 kg (1,000 lb)</td></tr>
              <tr><td>Cup Score / Track</td><td class="mono">82.75 pts · Specialty Floor</td></tr>
              <tr><td>Gross Coffee Value</td><td class="mono">$3,500.00</td></tr>
              <tr><td>Collector Handling (14%)</td><td class="mono">−$490.00</td></tr>
              <tr><td>Fertilizer Advance (Separate Line)</td><td class="mono">−$180.00</td></tr>
              <tr><td><strong>Net Cash to Farmer</strong></td><td class="mono"><strong>$2,830.00</strong></td></tr>
              <tr><td><strong>Farmer Direct Share (ex-advance)</strong></td><td class="mono"><span class="pill pill-ok">86.0% · COMPLIANT</span></td></tr>
            </tbody>
          </table>
          <p style="font-size:7.9pt;color:var(--slate);margin-top:6px;">
            Notice how the $180 fertilizer advance is itemized separately from the coffee purchase price so neither the farmer nor the auditor confuses credit repayment with underpayment.
          </p>
        </div>
      </div>

      <div class="card" style="margin-top:10px;">
        <p class="kicker">REDACTED TRANSCRIPT PREVIEW (WHAT TRAVELS TO RING 3 STEWARD DESK)</p>
        <p class="mono" style="font-size:8.3pt;background:var(--parchment);padding:8px 10px;border:1px solid var(--hairline);margin-top:5px;">
          "Thu mua 453.6 kg Robusta chín đỏ từ hộ nông dân Plot #14 Đắk Lắk, SĐT [REDACTED-PHONE], chuyển khoản [REDACTED-WALLET], tách riêng tạm ứng phân bón $180." · Redactions: 2 · SHA-256: 9f4a…c21e
        </p>
      </div>`,
    }),

    // P7: DUAL-SIDED GREEN GRADE CAMERA 2.0
    pageChrome({
      docLabel: DOC,
      pageNum: 7,
      totalPages: TOTAL,
      spineColor: SPINE,
      bodyHtml: `
      <p class="kicker" style="color:${SPINE};">CHAPTER 06 · PHYSICAL QUALITY AT THE SCALE</p>
      <h2 class="sec-h">Dual-Sided Green Grade Camera 2.0</h2>
      <p>
        Visual defect disputes at the export warehouse cost collectors days of renegotiation and eroded trust. The Green Grade Camera tab runs an on-device RF-DETR defect inspection workflow on a standard 350g green sample (or dried parchment hull-out) and records an immutable physical grade record before bags are stitched.
      </p>

      <div class="figure" style="margin-top:6px;">
        <img src="${shot("collector-green-grade.png")}" alt="Collector Desk Green Grade Camera 2.0 tab" style="max-height:3.1in;object-fit:cover;object-position:top;"/>
        <div class="fig-cap">
          <span>LIVE CAPTURE — GREEN GRADE CAMERA 2.0 DEFECT &amp; MOISTURE WORKSPACE</span>
          ${badgeHtml("SCREENSHOT")}
        </div>
      </div>

      <div class="grid-2" style="margin-top:8px;">
        <div class="card">
          <h3 class="sub-h">Dual-sided 350g capture protocol</h3>
          <p style="font-size:8.7pt;"><span class="step-num">01</span>Spread a representative 350g green sample in a single non-overlapping layer on a matte dark tray under diffuse shade (avoid harsh overhead shadows).</p>
          <p style="font-size:8.7pt;"><span class="step-num">02</span>Capture <strong>Side A</strong>, shake/flip the tray so hidden insect-damaged or sour faces turn upward, and capture <strong>Side B</strong>. Dual-sided capture prevents single-face undercounting of broca bore holes and partial blacks.</p>
          <p style="font-size:8.7pt;"><span class="step-num">03</span>Enter meter moisture (%) and sample code (e.g., <code>VN-DL-350G-01</code>). AUCTUM evaluates Category 1 primary defects, Category 2 secondary defects, quaker count, moisture spec compliance (10.0%–12.5%), predicted cup band, and applicable floor track.</p>
        </div>
        <div class="card-tint">
          <h3 class="sub-h">Calibration transparency</h3>
          <p style="font-size:8.6pt;">
            AUCTUM publishes the instrument agreement statistics directly alongside every grade result so mills and Q-Graders can verify model reliability rather than trusting a black box:
          </p>
          <table class="ledger" style="margin-top:4px;">
            <thead><tr><th>Metric</th><th>What It Measures</th></tr></thead>
            <tbody>
              <tr><td class="mono">Cohen's κ</td><td>Inter-rater agreement between camera counts and certified Q-Graders (target κ &ge; 0.80).</td></tr>
              <tr><td class="mono">Bland-Altman Δ</td><td>Mean defect-equivalent bias and 95% Limits of Agreement (LoA) across validation trays.</td></tr>
              <tr><td class="mono">Moisture Band</td><td>Pass/fail check against 10.0%–12.5% safe transit moisture to prevent container mold.</td></tr>
            </tbody>
          </table>
        </div>
      </div>`,
    }),

    // P8: OFFLINE 2G OUTBOX & SHA-256 REPLAY QUEUE
    pageChrome({
      docLabel: DOC,
      pageNum: 8,
      totalPages: TOTAL,
      spineColor: SPINE,
      bodyHtml: `
      <p class="kicker" style="color:${SPINE};">CHAPTER 07 · RESILIENCE &amp; SYNC GUARANTEES</p>
      <h2 class="sec-h">Offline-First 2G Outbox &amp; SHA-256 Replay</h2>
      <p>
        Field collectors rarely have steady 4G service inside mountain valleys. Every Plot Walk, Zalo Split Receipt, and Green Grade inspection writes locally to the handset's persistent outbox first, computes a SHA-256 digest on the device, and syncs to the Steward Vault whenever any signal bar appears.
      </p>

      <div class="grid-2" style="margin-top:10px;">
        <div class="card">
          <h3 class="sub-h">How packets move safely over weak signal</h3>
          <ul class="clean" style="font-size:8.8pt;">
            <li><strong>Write Local First:</strong> Tapping submit saves the JSON packet into persistent browser storage (<code>auctum_collector_outbox_v1</code>) with a unique packet ID (<code>PKT-...</code>) and local timestamp.</li>
            <li><strong>Idempotent Replay:</strong> Each packet carries its SHA-256 payload hash. If a 2G connection drops mid-upload and retries three times, the Steward server deduplicates by hash so no lot or farmer payment is ever double-counted.</li>
            <li><strong>One-Tap Sync All:</strong> Back at the town highway or mill Wi-Fi, tap <strong>Sync Pending Packets</strong>. Pending badges flip from <span class="pill pill-warn">QUEUED</span> to <span class="pill pill-ok">SYNCED</span> one by one.</li>
            <li><strong>Zero Silent Drops:</strong> Failed uploads remain visible in the outbox banner with an exact pending counter until the server returns an HTTP 200 acknowledgement.</li>
          </ul>
        </div>
        <div class="card-tint">
          <h3 class="sub-h">Daily closing checklist for buying stations</h3>
          <p style="font-size:8.7pt;"><span class="step-num">01</span>Confirm <strong>Pending Outbox = 0</strong> before clearing browser data or switching phones.</p>
          <p style="font-size:8.7pt;"><span class="step-num">02</span>Verify every farmer who delivered cherry or parchment received their bilingual Zalo or SMS split receipt before leaving the scale.</p>
          <p style="font-size:8.7pt;"><span class="step-num">03</span>Check the <strong>2G Return-Path Inbox</strong> for any Steward polygon re-walk requests or moisture holds scheduled for tomorrow's morning truck.</p>
          <p style="font-size:8.7pt;"><span class="step-num">04</span>Keep the sample tray clean and dry for tomorrow's Green Grade 350g captures.</p>
          <hr class="rule"/>
          <p class="kicker">IMPORTANT STORAGE NOTE</p>
          <p style="font-size:8.4pt;margin-top:4px;">Do not use private/incognito browser tabs for field buying. Always install AUCTUM.COFFEE to the phone home screen (PWA) so offline outbox packets persist across battery restarts.</p>
        </div>
      </div>

      <div class="figure" style="margin-top:12px;">
        <img src="${plate("plate-farmer-portrait.png")}" alt="Origin producer portrait" style="max-height:2.45in;object-fit:cover;object-position:center 25%;"/>
        <div class="fig-cap">
          <span>PLATE — TRANSPARENT FARMGATE SETTLEMENT PROTECTS LONG-TERM COLLECTOR RELATIONSHIPS</span>
          ${badgeHtml("PLATE")}
        </div>
      </div>`,
    }),

    // P9: BILINGUAL EN / VI FIELD QUICK-REFERENCE CARD
    pageChrome({
      docLabel: DOC,
      pageNum: 9,
      totalPages: TOTAL,
      spineColor: SPINE,
      bodyHtml: `
      <p class="kicker" style="color:${SPINE};">CHAPTER 08 · PRINT &amp; LAMINATE FIELD CARD</p>
      <h2 class="sec-h">Bilingual Quick-Reference Card (English / Tiếng Việt)</h2>
      <p>Print this page and keep it at the weighing scale or inside the buying-truck clipboard.</p>

      <table class="ledger" style="margin-top:8px;">
        <thead>
          <tr>
            <th style="width:18%;">Step</th>
            <th style="width:41%;">English Standard Operating Procedure</th>
            <th style="width:41%;">Quy Trình Thực Hiện (Tiếng Việt)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="mono"><strong>01 · PAIR</strong></td>
            <td>Open <code>auctum.coffee/collector</code>, turn on Sunlit Mode, and enter the 15-minute Crockford code from your Steward desk.</td>
            <td>Mở <code>auctum.coffee/collector</code>, bật Chế độ Ngoài trời, nhập mã ghép nối 15 phút từ bàn Steward.</td>
          </tr>
          <tr>
            <td class="mono"><strong>02 · PLOT</strong></td>
            <td>Walk the farm border clockwise. Confirm WGS84 six-decimal polygon shows <strong>CLEAN</strong> (0% neighbor overlap).</td>
            <td>Đi vòng ranh giới rẫy theo chiều kim đồng hồ. Xác nhận đa giác WGS84 hiển thị <strong>HỢP LỆ</strong> (không chồng lấn).</td>
          </tr>
          <tr>
            <td class="mono"><strong>03 · VOICE</strong></td>
            <td>Ask farmer consent before voice check-in. Record kg, variety, cup track, and separate fertilizer advances from coffee payment.</td>
            <td>Xin phép nông dân trước khi ghi âm. Nhập số kg, giống, tách riêng tiền tạm ứng phân bón khỏi tiền bán cà phê.</td>
          </tr>
          <tr>
            <td class="mono"><strong>04 · PRIVACY</strong></td>
            <td>Confirm Ring 4 Sovereign Shield redacts phone and MoMo numbers locally. Send the bilingual Zalo receipt to the farmer.</td>
            <td>Kiểm tra lá chắn Ring 4 đã ẩn số điện thoại và ví MoMo trên máy. Gửi biên nhận Zalo song ngữ cho hộ nông dân.</td>
          </tr>
          <tr>
            <td class="mono"><strong>05 · GRADE</strong></td>
            <td>Spread a 350g green sample on a dark tray. Capture Side A and Side B, enter moisture %, and verify 10.0%–12.5% spec.</td>
            <td>Trải mẫu nhân 350g trên khay tối màu. Chụp mặt A và mặt B, nhập độ ẩm %, kiểm tra chuẩn 10,0%–12,5%.</td>
          </tr>
          <tr>
            <td class="mono"><strong>06 · SYNC</strong></td>
            <td>When signal returns, tap <strong>Sync Pending Packets</strong> until outbox = 0 and check the 2G inbox for Steward alerts.</td>
            <td>Khi có sóng 2G/4G, bấm <strong>Đồng bộ gói tin</strong> đến khi hàng chờ = 0 và kiểm tra hộp thư cảnh báo Steward.</td>
          </tr>
        </tbody>
      </table>

      <div class="grid-2" style="margin-top:14px;">
        <div class="card">
          <h3 class="sub-h">Key terms glossary</h3>
          <ul class="clean" style="font-size:8.5pt;">
            <li><strong>Crockford Code:</strong> 8-character pairing code that avoids ambiguous letters (<code>I</code>, <code>L</code>, <code>O</code>, <code>U</code>).</li>
            <li><strong>Ring 4 Local Shield:</strong> On-device redaction layer that strips personal phones/wallets before cloud upload.</li>
            <li><strong>WGS84 6-Decimal:</strong> GPS latitude/longitude precision (~11 cm) required by EU TRACES-NT deforestation checks.</li>
          </ul>
        </div>
        <div class="card-tint">
          <h3 class="sub-h">Support &amp; field escalations</h3>
          <p style="font-size:8.6pt;">For pairing resets, lost handsets, or plot boundary appeals, contact your partnered Door 06 Steward first. For platform registry correspondence, write in English or Vietnamese to:</p>
          <p class="mono" style="font-size:9pt;margin-top:6px;"><strong>marcus@auctum.coffee</strong> · <strong>auctum.coffee/trust</strong></p>
        </div>
      </div>`,
    }),

    // P10: DARK BACK COVER
    pageChrome({
      docLabel: DOC,
      pageNum: 10,
      totalPages: TOTAL,
      spineColor: SPINE,
      dark: true,
      bodyHtml: `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;">
        ${sealInlineSvg("#F1F2EA", 56, "c-back")}
        <span class="kicker">GUIDE 08 · COLLECTOR PARTNER DESK</span>
      </div>

      <h2 class="display" style="font-size:30pt;color:var(--parchment);margin-top:26px;">Start buying on one <em>verified</em> ledger.</h2>
      <p class="deck" style="margin-top:10px;max-width:5.8in;">
        No hardware lock-in, no subscription fee for origin collectors or farmers, and full offline resilience across 2G rural corridors.
      </p>

      <div class="grid-2" style="margin-top:24px;">
        <div class="card-dark">
          <p class="kicker">FOUR STEPS TO YOUR FIRST SYNCED LOT</p>
          <table class="ledger" style="margin-top:8px;">
            <tbody>
              <tr><td class="mono" style="width:36px;">01</td><td>Open <strong>auctum.coffee/collector</strong> on your phone and add to Home Screen.</td></tr>
              <tr><td class="mono">02</td><td>Enter the 15-minute pairing code issued by your partnered Steward desk.</td></tr>
              <tr><td class="mono">03</td><td>Walk one farm plot, record a split Zalo receipt, and capture a 350g green sample.</td></tr>
              <tr><td class="mono">04</td><td>Sync your SHA-256 outbox when back in coverage and check your 2G inbox.</td></tr>
            </tbody>
          </table>
        </div>
        <div class="card-dark" style="display:flex;flex-direction:column;justify-content:space-between;align-items:center;text-align:center;">
          <p class="kicker">SCAN TO OPEN COLLECTOR DESK</p>
          <img src="${QR_COLLECTOR}" alt="QR code to auctum.coffee/collector" style="width:142px;height:142px;background:#F1F2EA;padding:8px;margin:10px 0;"/>
          <div>
            <p class="mono" style="font-size:8.5pt;color:var(--parchment);margin:0;">AUCTUM.COFFEE/COLLECTOR</p>
            <p class="mono" style="font-size:7.5pt;color:#A7B3A9;margin-top:3px;">FREE FOREVER · $0 / MONTH</p>
          </div>
        </div>
      </div>

      <div class="card-dark" style="margin-top:20px;">
        <p class="mono" style="font-size:8pt;color:#A7B3A9;">/ˈôk-təm/ — n. [L., fr. augēre, to make greater]</p>
        <p style="font-size:9pt;color:var(--parchment);margin-top:5px;">
          1. A platform where farmers, collectors, roasters, shops, importers, and drinkers write one ledger together.<br/>
          2. Verified, from origin — verification is a procedure, not a promise.
        </p>
        <p class="mono" style="font-size:7.6pt;color:#A7B3A9;margin-top:8px;">
          CORRESPONDENCE: marcus@auctum.coffee · REGISTRY: auctum.coffee/trust · GUIDES: auctum.coffee/guides
        </p>
      </div>`,
    }),
  ];

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>AUCTUM-Guide-08-Collector-Partner</title><style>${baseCss()}</style></head><body>${pages.join("\n")}</body></html>`;
}

// ============================================================================
// GUIDE 09 — STEWARD / IMPORTER DESK GUIDE (12 pages, US Letter)
// ============================================================================
function buildStewardGuideHtml() {
  const TOTAL = 12;
  const SPINE = "#4A3728";
  const DOC = "GUIDE 09 · DOOR 06 STEWARD DESK";

  const pages = [
    // P1: COVER
    `<section class="sheet">
      <div class="spine-single" style="background:${SPINE};width:12px;"></div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${sealInlineSvg("#17231D", 46, "s-cov")}
          <div>
            <div class="display" style="font-size:15pt;font-weight:600;letter-spacing:0.12em;">AUCTUM.COFFEE</div>
            <div class="kicker" style="font-size:6.8pt;margin-top:2px;">USER GUIDE SERIES · GUIDE 09</div>
          </div>
        </div>
        <span class="pill" style="background:#4A3728;color:#F1F2EA;">DOOR 06 · THE STEWARD</span>
      </div>

      <p class="kicker" style="color:${SPINE};margin-top:6px;">FOR ORIGIN EXPORTERS, EU/US IMPORT HOUSES &amp; MASTERNEX COMMODITY DESKS</p>
      <h1 class="display" style="font-size:36pt;margin-top:8px;">The Steward <em>Importer Desk</em></h1>
      <p class="deck" style="margin-top:12px;max-width:6.3in;">
        Complete operational manual for Door 06 (<code>/steward</code>): 4-Ring Sovereign Shield privacy boundaries, Paper Desk 2.0 logistics OCR, the Global Shipping &amp; Logistics Control Tower, Science Lab &amp; VaR, GAP-3 pass-through audits, and zero-PII Sealed Offer Sheets.
      </p>

      <div class="figure" style="margin-top:18px;">
        <img src="${plate("plate-hero-sacks.png")}" alt="Export green coffee burlap sacks" style="max-height:3.65in;object-fit:cover;"/>
        <div class="fig-cap">
          <span>PLATE — EXPORT GRADE BURLAP LOTS &amp; CONTAINER SEAL CHAIN OF CUSTODY</span>
          ${badgeHtml("PLATE")}
        </div>
      </div>

      <div class="grid-3" style="margin-top:14px;">
        <div class="card">
          <p class="kicker">COMMERCIAL PROTECTION</p>
          <p class="display" style="font-size:17pt;margin-top:4px;color:${SPINE};">4-Ring Firewall</p>
          <p style="font-size:8.3pt;color:var(--slate);margin-top:3px;">Prove EUDR &amp; floor compliance to roasters without exposing farm lists or margins.</p>
        </div>
        <div class="card">
          <p class="kicker">CONTROL TOWER</p>
          <p class="display" style="font-size:17pt;margin-top:4px;">Port-to-Roastery</p>
          <p style="font-size:8.3pt;color:var(--slate);margin-top:3px;">Incoterms 2020 landed cost, Demurrage Guard, EU ETS 2026 &amp; UCP 600 checks.</p>
        </div>
        <div class="card">
          <p class="kicker">BILLING SCHEDULE</p>
          <p class="display" style="font-size:17pt;margin-top:4px;">M4 · Apr 1, 2027</p>
          <p style="font-size:8.3pt;color:var(--slate);margin-top:3px;">Door 06 subscriptions ($499–$2,000/mo) are off until M4; 1.25% founding trade fee.</p>
        </div>
      </div>

      <footer class="run-foot">
        <span>ROUTE: auctum.coffee/steward · CORRESPONDENCE: marcus@auctum.coffee</span>
        <span>EDITION 2026.12 · PAGE 01 / ${TOTAL}</span>
      </footer>
    </section>`,

    // P2: 4-RING SOVEREIGN SHIELD ARCHITECTURE & IMPORTER COVENANT
    pageChrome({
      docLabel: DOC,
      pageNum: 2,
      totalPages: TOTAL,
      spineColor: SPINE,
      bodyHtml: `
      <p class="kicker" style="color:${SPINE};">CHAPTER 01 · ARCHITECTURE &amp; THE IMPORTER COVENANT</p>
      <h2 class="sec-h">Why Door 06 Separates Verification from Disclosure</h2>
      <p>
        Importers and exporters face an acute paradox: European and North American regulators demand farm-level WGS84 polygons, deforestation checks, and fair-pay documentation, yet publishing raw supplier rosters and farmgate prices to downstream buyers destroys an importer's commercial relationship equity.
      </p>
      <p>
        Door 06 solves this with a strict <strong>4-Ring Sovereign Shield</strong>. Every byte of origin evidence is classified into one of four cryptographic visibility rings enforced by Postgres Row-Level Security (RLS) and Ed25519 zero-PII attestations.
      </p>

      <div class="figure" style="margin-top:8px;">
        ${FOUR_RING_DIAGRAM_SVG}
        <div class="fig-cap">
          <span>AUCTUM 4-RING SOVEREIGN SHIELD — DATA BOUNDARIES FROM HANDSET TO PUBLIC BAG QR</span>
          ${badgeHtml("DIAGRAM")}
        </div>
      </div>

      <div class="grid-2" style="margin-top:10px;">
        <div class="card">
          <h3 class="sub-h">Seven tabs of the Steward Desk</h3>
          <table class="ledger">
            <thead><tr><th>Tab</th><th>Desk Surface</th><th>Page</th></tr></thead>
            <tbody>
              <tr><td class="mono">01</td><td>QUEUE &amp; NETWORK (EUDR Triage &amp; Appeals)</td><td class="mono">03</td></tr>
              <tr><td class="mono">02</td><td>SEAL &amp; LOGISTICS OCR (Paper Desk 2.0)</td><td class="mono">04</td></tr>
              <tr><td class="mono">03</td><td>LOGISTICS CONTROL TOWER (Ocean/Customs/ETS)</td><td class="mono">05–06</td></tr>
              <tr><td class="mono">04</td><td>SCIENCE LAB &amp; VAR (GAB/FT-NIR/SAR/VaR)</td><td class="mono">07</td></tr>
              <tr><td class="mono">05</td><td>PASS-THROUGH &amp; COLLECTORS (GAP-3 / NADE-2.0)</td><td class="mono">08</td></tr>
              <tr><td class="mono">06</td><td>SEALED OFFER &amp; FORECAST (Ed25519 &amp; TimesFM)</td><td class="mono">09</td></tr>
              <tr><td class="mono">07</td><td>COMMERCIAL &amp; BOUNDARIES (Keys, Pairing, Plans)</td><td class="mono">10–11</td></tr>
            </tbody>
          </table>
        </div>
        <div class="card-tint">
          <h3 class="sub-h">The Importer Covenant</h3>
          <ul class="clean" style="font-size:8.6pt;">
            <li><strong>No Circumvention:</strong> AUCTUM never markets an importer's Ring 3 supplier list to competing buyers or direct roasters.</li>
            <li><strong>Per-Buyer Disclosure Grants:</strong> Only the Steward decides whether a specific buyer sees a farmer name, exact farmgate figure, or cupper identity on a given lot.</li>
            <li><strong>Cryptographic Auditability:</strong> Regulators and buyers receive signed hash proofs (<code>zk_attest</code> Ed25519) verifying EUDR cutoff compliance and floor adherence without leaking raw commercial books.</li>
          </ul>
          <hr class="rule"/>
          <p class="kicker">EVIDENCE BADGES USED IN THIS GUIDE</p>
          <p style="font-size:8.2pt;margin-top:4px;">${badgeHtml("SCREENSHOT")} live UI · ${badgeHtml("DIAGRAM")} architecture · ${badgeHtml("EXAMPLE")} illustrative math (never forecasts).</p>
        </div>
      </div>`,
    }),

    // P3: TAB 1 — QUEUE & NETWORK
    pageChrome({
      docLabel: DOC,
      pageNum: 3,
      totalPages: TOTAL,
      spineColor: SPINE,
      bodyHtml: `
      <p class="kicker" style="color:${SPINE};">CHAPTER 02 · TAB 1 — QUEUE &amp; NETWORK</p>
      <h2 class="sec-h">Lot Triage, EUDR Polygon Validation &amp; False-Forest Appeals</h2>
      <p>
        Tab 1 is the morning command board for green buyers and compliance managers. Incoming origin lots from paired Collector Desks and regional mills arrive in a single filterable ledger sorted by exception severity.
      </p>

      <div class="figure" style="margin-top:8px;">
        <img src="${shot("steward-tab1-queue.png")}" alt="Steward Desk Tab 1 Queue and Network"/>
        <div class="fig-cap">
          <span>LIVE CAPTURE — /steward TAB 1 (QUEUE &amp; NETWORK REGISTER)</span>
          ${badgeHtml("SCREENSHOT")}
        </div>
      </div>

      <div class="grid-2" style="margin-top:8px;">
        <div class="card">
          <h3 class="sub-h">Daily triage workflow</h3>
          <p style="font-size:8.6pt;"><span class="step-num">01</span><strong>Filter Exceptions First:</strong> Toggle <code>ALL</code>, <code>EXCEPTIONS</code>, or <code>VERIFIED</code>, or type a lot code, commune, or vessel reference into the search filter.</p>
          <p style="font-size:8.6pt;"><span class="step-num">02</span><strong>Validate Polygon Geometry:</strong> Run the <code>geopandas</code> boundary check to confirm WGS84 six-decimal precision, parcel area, and 0% overlap against registered neighbor bounding boxes.</p>
          <p style="font-size:8.6pt;"><span class="step-num">03</span><strong>Dispatch Re-Walks via 2G Inbox:</strong> If a lot flags an overlap, trigger a return-path directive directly to the collector's paired handset rather than sending untracked chat messages.</p>
        </div>
        <div class="card-tint">
          <h3 class="sub-h">False-Forest Appeal workflow (EUDR 2020-12-31)</h3>
          <p style="font-size:8.6pt;">
            Public global forest-cover maps frequently misclassify shade-grown coffee agroforestry (such as intercropped durian, black pepper, and cassia in Đắk Lắk) as intact forest, producing false deforestation flags.
          </p>
          <ul class="clean" style="font-size:8.5pt;margin-top:5px;">
            <li><strong>Baseline Pinning:</strong> Compares parcel geometry against the statutory December 31, 2020 EUDR cutoff date.</li>
            <li><strong>Evidence Bundle:</strong> Pairs collector Plot Walk vertices with Canopy Watch 2.0 SAR+Optical phenology records (Tab 4) to prepare an appeal-ready dossier for EU TRACES-NT submission.</li>
          </ul>
        </div>
      </div>`,
    }),

    // P4: TAB 2 — SEAL & LOGISTICS OCR (PAPER DESK 2.0)
    pageChrome({
      docLabel: DOC,
      pageNum: 4,
      totalPages: TOTAL,
      spineColor: SPINE,
      bodyHtml: `
      <p class="kicker" style="color:${SPINE};">CHAPTER 03 · TAB 2 — SEAL &amp; LOGISTICS OCR (PAPER DESK 2.0)</p>
      <h2 class="sec-h">Automated Document Verification, ISO 6346 &amp; Mass Balance</h2>
      <p>
        Port holds happen when a Bill of Lading weight disagrees with the Phytosanitary Certificate, a container number fails its check digit, or a seal code is transposed by one character. Paper Desk 2.0 parses export paperwork, checks mathematical invariants, redacts personal data, and seals an attestation digest.
      </p>

      <div class="figure" style="margin-top:6px;">
        <img src="${shot("steward-tab2-seal-ocr.png")}" alt="Steward Desk Tab 2 Seal and Logistics OCR" style="max-height:3.0in;object-fit:cover;object-position:top;"/>
        <div class="fig-cap">
          <span>LIVE CAPTURE — /steward TAB 2 (PAPER DESK 2.0 SEAL &amp; LOGISTICS OCR)</span>
          ${badgeHtml("SCREENSHOT")}
        </div>
      </div>

      <div class="grid-2" style="margin-top:8px;">
        <div class="card">
          <h3 class="sub-h">Supported document classes &amp; checks</h3>
          <ul class="clean" style="font-size:8.6pt;">
            <li><strong>Five Core Documents:</strong> Bill of Lading (<code>BOL</code>), road consignment note (<code>CMR</code>), <code>PHYTOSANITARY</code>, Certificate of Origin (<code>COO</code>), and Certificate of Analysis (<code>COA</code>, including Ochratoxin A / OTA limits).</li>
            <li><strong>ISO 6346 Container Validation:</strong> Verifies 4-letter owner prefix + 6-digit serial + weighted modulus-11 check digit on every shipping container ID.</li>
            <li><strong>Seal &amp; Mass Balance:</strong> Cross-checks bolt seal code against mill dispatch, computes weight delta (kg and %), green recovery ratio, and transit moisture ceiling (&le; 12.5%).</li>
          </ul>
        </div>
        <div class="card-tint">
          <h3 class="sub-h">Disposition outcomes &amp; Ring 3 PII scrubbing</h3>
          <table class="ledger">
            <thead><tr><th>Disposition</th><th>Trigger</th><th>Next Action</th></tr></thead>
            <tbody>
              <tr><td><span class="pill pill-ok">CLEAR</span></td><td>Seal match, ISO 6346 valid, weight &amp; moisture in spec</td><td>Attach SHA-256 digest to lot dossier</td></tr>
              <tr><td><span class="pill pill-warn">REVIEW</span></td><td>Minor weight variance (&gt;0.5%) or missing secondary ref</td><td>Request mill weighbridge slip</td></tr>
              <tr><td><span class="pill pill-flag">HOLD</span></td><td>Seal mismatch, moisture &gt;12.5%, or OTA exceedance</td><td>Block container release until resolved</td></tr>
            </tbody>
          </table>
          <p style="font-size:8.2pt;margin-top:6px;">
            Sovereign Shield scrubs raw farmer phones and personal wallet IDs from OCR text previews before storage so compliance teams can share clean summaries without GDPR or origin-privacy leaks.
          </p>
        </div>
      </div>`,
    }),

    // P5: TAB 3 — LOGISTICS CONTROL TOWER (PART 1: LANDED COST & DEMURRAGE)
    pageChrome({
      docLabel: DOC,
      pageNum: 5,
      totalPages: TOTAL,
      spineColor: SPINE,
      bodyHtml: `
      <p class="kicker" style="color:${SPINE};">CHAPTER 04 · TAB 3 — GLOBAL SHIPPING &amp; LOGISTICS CONTROL TOWER</p>
      <h2 class="sec-h">Total Landed Cost, Incoterms 2020 &amp; Demurrage Guard</h2>
      <p>
        Specialty and commercial coffee margins are won or lost between origin port stuffing and destination warehouse devanning. Tab 3 unifies maritime financial engineering, container free-time risk, carbon accounting, customs readiness, and geo-compliant drayage routing inside one operational console.
      </p>

      <div class="figure" style="margin-top:8px;">
        <img src="${shot("steward-tab3-logistics-tower.png")}" alt="Steward Desk Tab 3 Logistics Control Tower"/>
        <div class="fig-cap">
          <span>LIVE CAPTURE — /steward TAB 3 (LOGISTICS CONTROL TOWER)</span>
          ${badgeHtml("SCREENSHOT")}
        </div>
      </div>

      <div class="grid-2" style="margin-top:8px;">
        <div class="card">
          <h3 class="sub-h">1. Total Landed Cost &amp; Incoterms 2020</h3>
          <p style="font-size:8.6pt;">
            Models full door-to-warehouse economics across <code>FOB</code>, <code>FCA</code>, <code>CIF</code>, <code>CIP</code>, <code>DAP</code>, and <code>DDP</code> terms, explicitly assigning freight, Institute Cargo Clauses (A vs. C) marine insurance, origin/destination THC, customs brokerage, duty/VAT, inland drayage, and working-capital carry cost per kg and per lb.
          </p>
          <p style="font-size:8.4pt;color:var(--slate);">
            Every calculation displays buyer vs. seller risk-transfer point so commercial teams never confuse FOB (vessel rail/on-board) with FCA (container yard handover).
          </p>
        </div>
        <div class="card-tint">
          <h3 class="sub-h">2. Demurrage &amp; Detention Guard</h3>
          <p style="font-size:8.6pt;">
            Tracks port <strong>Demurrage</strong> (container sitting inside the terminal past free days) separately from <strong>Detention</strong> (empty container kept outside the terminal before gate-in return), using tiered per-diem escalation tables by destination port (Rotterdam, Hamburg, Antwerp, Long Beach, Savannah, Oakland).
          </p>
          <ul class="clean" style="font-size:8.4pt;margin-top:4px;">
            <li>Flags containers within 48 hours of free-time expiry.</li>
            <li>Quantifies cumulative per-diem burn in USD/EUR and recommends drayage dispatch or free-time extension negotiation.</li>
          </ul>
        </div>
      </div>`,
    }),

    // P6: TAB 3 — LOGISTICS CONTROL TOWER (PART 2: CARBON, CUSTOMS, GEO PROXY & LITERACY)
    pageChrome({
      docLabel: DOC,
      pageNum: 6,
      totalPages: TOTAL,
      spineColor: SPINE,
      bodyHtml: `
      <p class="kicker" style="color:${SPINE};">CHAPTER 04 (CONT.) · CARBON, CUSTOMS, ROUTING &amp; LITERACY DRILLS</p>
      <h2 class="sec-h">EU ETS 2026, Customs Filings &amp; Geo-Compliant Drayage</h2>
      <p>
        Beyond freight cost and free time, maritime coffee lanes now carry binding carbon surcharges, pre-arrival security filings, documentary credit scrutiny, and territory-specific API licensing boundaries.
      </p>

      <div class="grid-2" style="margin-top:10px;">
        <div class="card">
          <h3 class="sub-h">3. Maritime Carbon (GLEC v3 / ISO 14083 &amp; EU ETS)</h3>
          <ul class="clean" style="font-size:8.6pt;">
            <li><strong>Well-to-Wheel (WTW) Attribution:</strong> Computes Scope 3 freight emissions per tonne-km across ocean feeder, deep-sea container vessel, rail intermodal, and final-mile drayage.</li>
            <li><strong>2026 100% EU ETS Phase-In:</strong> Calculates statutory maritime Emissions Trading System exposure (50% of voyages between non-EU origin ports and EU destination ports; 100% of intra-EU legs) and compares carrier ETS surcharges against transparent carbon-allowance benchmarks.</li>
            <li><strong>Audit Export:</strong> Outputs ISO 14083-aligned intensity metrics (g CO2e / kg green coffee) for roaster sustainability disclosures.</li>
          </ul>
        </div>
        <div class="card">
          <h3 class="sub-h">4. Customs, Advance Manifest &amp; UCP 600 L/C</h3>
          <ul class="clean" style="font-size:8.6pt;">
            <li><strong>HS &amp; Preferential Origin:</strong> Validates <code>0901.11</code> green coffee tariff lines alongside EVFTA, USMCA, and RCEP preferential origin certificates.</li>
            <li><strong>Advance Security Deadlines:</strong> Tracks US <strong>ISF 10+2</strong> (24 hours prior to vessel lading) and EU <strong>ICS2</strong> Entry Summary Declaration cutoffs.</li>
            <li><strong>UCP 600 Documentary Compliance:</strong> Checks Commercial Invoice, Packing List, B/L consignment wording, and insurance coverage (110% CIF) to prevent costly Letter of Credit discrepancy fees.</li>
          </ul>
        </div>
      </div>

      <div class="grid-2" style="margin-top:12px;">
        <div class="card-accent">
          <h3 class="sub-h">5. Geo-Compliant Drayage Routing Proxy</h3>
          <p style="font-size:8.6pt;">
            When estimating destination port-to-warehouse drayage drive times (e.g., Port of Rotterdam to Amsterdam roastery or Savannah Port to Atlanta warehouse), AUCTUM routes traffic queries through a server-side Google Maps Routes proxy (<code>/v1/logistics/routes</code>).
          </p>
          <p style="font-size:8.5pt;margin-top:4px;">
            To respect territory licensing boundaries, the proxy automatically enforces a strict geographic guard that blocks prohibited territory requests (including Vietnam domestic routing) and falls back cleanly to deterministic Haversine corridor estimation when outside licensed destination regions.
          </p>
        </div>
        <div class="card-tint">
          <h3 class="sub-h">6. Operator Literacy Drills</h3>
          <p style="font-size:8.6pt;">
            Built-in scenario drills train junior logistics coordinators on real-world edge cases before live containers ship:
          </p>
          <ul class="clean" style="font-size:8.5pt;margin-top:4px;">
            <li>Spotting a broken ISO 6346 check digit before B/L sign-off.</li>
            <li>Distinguishing demurrage vs. detention clocks during port congestion.</li>
            <li>Choosing CIP (Clause A) over CIF (Clause C) for high-value specialty micro-lots.</li>
            <li>Handling Red Sea / Cape of Good Hope transit extensions on moisture-sensitive reefer loads.</li>
          </ul>
        </div>
      </div>`,
    }),

    // P7: TAB 4 — SCIENCE LAB & VAR
    pageChrome({
      docLabel: DOC,
      pageNum: 7,
      totalPages: TOTAL,
      spineColor: SPINE,
      bodyHtml: `
      <p class="kicker" style="color:${SPINE};">CHAPTER 05 · TAB 4 — SCIENCE LAB &amp; COUNTERPARTY VAR</p>
      <h2 class="sec-h">Physical Science Engines &amp; Sealed Evaluation Ledger</h2>
      <p>
        Tab 4 brings laboratory-grade agronomy, storage physics, remote sensing, and quantitative risk modeling directly into lot approval. Every evaluation produces a timestamped, SHA-256 sealed science receipt appended to the lot's Ring 3 audit trail.
      </p>

      <div class="figure" style="margin-top:6px;">
        <img src="${shot("steward-tab4-science-lab.png")}" alt="Steward Desk Tab 4 Science Lab and VaR" style="max-height:2.85in;object-fit:cover;object-position:top;"/>
        <div class="fig-cap">
          <span>LIVE CAPTURE — /steward TAB 4 (SCIENCE LAB &amp; VAR EVALUATION CONSOLE)</span>
          ${badgeHtml("SCREENSHOT")}
        </div>
      </div>

      <table class="ledger" style="margin-top:6px;font-size:8.1pt;line-height:1.38;">
        <thead>
          <tr>
            <th style="width:22%;">Science Engine</th>
            <th style="width:38%;">Physical / Statistical Model</th>
            <th style="width:40%;">Operational Decision Enabled</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>GAB ShelfLife</strong></td>
            <td>Guggenheim-Anderson-de Boer sorption isotherm coupling moisture %, water activity (a<sub>w</sub>), and container temperature swing.</td>
            <td>Predicts faded cup risk and mold threshold (a<sub>w</sub> &gt; 0.65) across 30–60 day ocean voyages; recommends GrainPro / hermetic liners or reefer setpoints.</td>
          </tr>
          <tr>
            <td><strong>SpecLab FT-NIR</strong></td>
            <td>Near-infrared chemometric validation of green bean lipid, sucrose, caffeine, and moisture spectra.</td>
            <td>Verifies lot identity between pre-shipment sample (PSS) and arrival sample to detect substitution or blending.</td>
          </tr>
          <tr>
            <td><strong>Canopy Watch 2.0</strong></td>
            <td>Fused Sentinel-1 SAR radar + Sentinel-2 optical NDVI time series anchored to Dec 31, 2020.</td>
            <td>Monitors deforestation clearance through tropical cloud cover and generates objective evidence for False-Forest Appeals.</td>
          </tr>
          <tr>
            <td><strong>Green Grade 2.0</strong></td>
            <td>Dual-sided 350g RF-DETR defect audit synced from Collector Desk with Cohen's κ &amp; Bland-Altman LoA.</td>
            <td>Reconciles origin scale counts against destination arrival grading without manual spreadsheet transcription.</td>
          </tr>
          <tr>
            <td><strong>Margin Shield VaR</strong></td>
            <td>Monte Carlo counterparty Value-at-Risk &amp; Shapley waterfall decomposition across FX, ICE C/Robusta basis, and freight shocks.</td>
            <td>Quantifies downside margin exposure per open contract and highlights which leg (freight, basis, or quality claim) drives tail risk.</td>
          </tr>
        </tbody>
      </table>`,
    }),

    // P8: TAB 5 — PASS-THROUGH & COLLECTORS
    pageChrome({
      docLabel: DOC,
      pageNum: 8,
      totalPages: TOTAL,
      spineColor: SPINE,
      bodyHtml: `
      <p class="kicker" style="color:${SPINE};">CHAPTER 06 · TAB 5 — PASS-THROUGH &amp; COLLECTOR GOVERNANCE</p>
      <h2 class="sec-h">GAP-3 &amp; NADE-2.0 Floor Pass-Through Auditing</h2>
      <p>
        Ethical sourcing claims fail when price premiums stop at the export mill instead of reaching the household that harvested the cherry. Tab 5 provides continuous, mathematical verification of farmgate pass-through across your collector network.
      </p>

      <div class="figure" style="margin-top:8px;">
        <img src="${shot("steward-tab5-passthrough.png")}" alt="Steward Desk Tab 5 Pass-Through and Collectors"/>
        <div class="fig-cap">
          <span>LIVE CAPTURE — /steward TAB 5 (PASS-THROUGH EVALUATOR &amp; DOT PLOT)</span>
          ${badgeHtml("SCREENSHOT")}
        </div>
      </div>

      <div class="grid-2" style="margin-top:8px;">
        <div class="card">
          <h3 class="sub-h">Evaluator inputs &amp; compliance thresholds</h3>
          <ul class="clean" style="font-size:8.6pt;">
            <li><strong>Quality-Linked Floor:</strong> Compares lot cup score against current commodity benchmark to establish the required farmgate floor per lb.</li>
            <li><strong>80% Producer Upside Rule:</strong> Verifies that at least 80% of the specialty upside pool above benchmark reaches the farmer directly, with collector handling fees itemized clearly.</li>
            <li><strong>Settlement Speed (Days to Pay):</strong> Tracks days elapsed from weighing-scale check-in to confirmed Zalo/cash settlement — flagging delayed pre-Tết payouts automatically.</li>
          </ul>
        </div>
        <div class="card-tint">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <h3 class="sub-h" style="margin:0;">Reading the Pass-Through Dot Plot</h3>
            ${badgeHtml("EXAMPLE")}
          </div>
          <p style="font-size:8.5pt;">
            Each collector station appears as a plotted point comparing <em>Required Floor ($/lb)</em> against <em>Verified Paid to Farmer ($/lb)</em>.
          </p>
          <ul class="clean" style="font-size:8.5pt;margin-top:5px;">
            <li><span class="pill pill-ok">ABOVE DIAGONAL</span> — Farmer received floor plus documented upside share; lot qualifies for Verified origin stamp.</li>
            <li><span class="pill pill-warn">NEAR FLOOR</span> — Investigate collector handling overhead or settlement lag before repeat contract.</li>
            <li><span class="pill pill-flag">BELOW FLOOR</span> — Lot held from Sealed Offer publication until shortfall adjustment receipt is logged.</li>
          </ul>
        </div>
      </div>`,
    }),

    // P9: TAB 6 — SEALED OFFER & FORECAST
    pageChrome({
      docLabel: DOC,
      pageNum: 9,
      totalPages: TOTAL,
      spineColor: SPINE,
      bodyHtml: `
      <p class="kicker" style="color:${SPINE};">CHAPTER 07 · TAB 6 — SEALED OFFER &amp; TIMESFM CORRIDOR FORECAST</p>
      <h2 class="sec-h">Zero-PII Ed25519 Offer Sheets &amp; Per-Buyer Disclosure Grants</h2>
      <p>
        Tab 6 is where your commercial desk turns verified Ring 3 evidence into a buyer-ready offer sheet without surrendering your sourcing moat. Each offer card carries an Ed25519 cryptographic signature (<code>zk_attest</code>) that any roaster can verify independently.
      </p>

      <div class="figure" style="margin-top:8px;">
        <img src="${shot("steward-tab6-sealed-offer.png")}" alt="Steward Desk Tab 6 Sealed Offer and Forecast"/>
        <div class="fig-cap">
          <span>LIVE CAPTURE — /steward TAB 6 (SEALED OFFER SHEET &amp; QUANTILE FORECAST)</span>
          ${badgeHtml("SCREENSHOT")}
        </div>
      </div>

      <div class="grid-2" style="margin-top:8px;">
        <div class="card">
          <h3 class="sub-h">Configuring Ring 2 Disclosure Grants</h3>
          <p style="font-size:8.6pt;"><span class="step-num">01</span>Enter the recipient buyer (e.g., <em>Nordhavn Roastery Copenhagen</em>) so the signed grant is bound to a named counterparty.</p>
          <p style="font-size:8.6pt;"><span class="step-num">02</span>Toggle the three explicit Ring 2 switches: <strong>Farmer Name</strong> (default OFF), <strong>Exact Farmgate Price</strong> (default OFF), and <strong>Cupper Names</strong> (default ON).</p>
          <p style="font-size:8.6pt;"><span class="step-num">03</span>Click <strong>Sign Sealed Offer</strong>. AUCTUM hashes the disclosed subset, signs it with your rotated Steward Ed25519 key, and generates a compact Zero-PII Proof Link (<code>/proof/...</code>) verifying EUDR compliance, moisture spec, and floor pass-through with zero unauthorized leaks.</p>
        </div>
        <div class="card-tint">
          <h3 class="sub-h">TimesFM Quantile Offer Corridor</h3>
          <p style="font-size:8.6pt;">
            Alongside the Sealed Offer builder, Tab 6 plots P10 / P50 / P90 price quantile fan bands for the active origin corridor so importers can benchmark fixed-price offers against historical seasonal volatility.
          </p>
          <hr class="rule"/>
          <p class="kicker">IMPORTANT INTERPRETATION RULE</p>
          <p style="font-size:8.4pt;margin-top:4px;">
            Quantile corridors are statistical reference intervals built from historical differentials and freight inputs — never guaranteed future market prices.
          </p>
        </div>
      </div>`,
    }),

    // P10: TAB 7 — COMMERCIAL, BOUNDARIES, PASSKEY & FIELD PAIRING ADMIN
    pageChrome({
      docLabel: DOC,
      pageNum: 10,
      totalPages: TOTAL,
      spineColor: SPINE,
      bodyHtml: `
      <p class="kicker" style="color:${SPINE};">CHAPTER 08 · TAB 7 — COMMERCIAL, SECURITY &amp; KEY GOVERNANCE</p>
      <h2 class="sec-h">Passkey Step-Up, Key Rotation &amp; Field Pairing Admin</h2>
      <p>
        Tab 7 houses your enclave security controls, field-device administration, regulatory readiness timeline, and Door 06 commercial ladder. High-risk operations require explicit step-up verification so compromised browser tabs cannot export keys or alter disclosure boundaries.
      </p>

      <div class="figure" style="margin-top:8px;">
        <img src="${shot("steward-tab7-commercial.png")}" alt="Steward Desk Tab 7 Commercial and Boundaries"/>
        <div class="fig-cap">
          <span>LIVE CAPTURE — /steward TAB 7 (COMMERCIAL &amp; BOUNDARIES)</span>
          ${badgeHtml("SCREENSHOT")}
        </div>
      </div>

      <div class="grid-2" style="margin-top:8px;">
        <div class="card">
          <h3 class="sub-h">Security &amp; device administration</h3>
          <ul class="clean" style="font-size:8.6pt;">
            <li><strong>Passkey Step-Up Auth:</strong> Hardware WebAuthn passkeys gate signing-key rotation, Ring 2 bulk disclosure changes, and device revocation.</li>
            <li><strong>Ed25519 Signing Key Rotation:</strong> Rotate active offer-signing keys on schedule (e.g., quarterly or on staff departure). Prior key IDs remain archived in read-only verification mode so historical Proof Links stay valid forever.</li>
            <li><strong>Field Pairing Drawer:</strong> Mint 15-minute QR/Crockford codes for origin Collector Desks, monitor last heartbeat timestamps, push 2G inbox directives, and revoke lost phones immediately.</li>
          </ul>
        </div>
        <div class="card-tint">
          <h3 class="sub-h">Regulatory &amp; deployment timeline</h3>
          <ul class="clean" style="font-size:8.6pt;">
            <li><strong>EUDR Cutoff Baseline:</strong> December 31, 2020 deforestation-free polygon baseline enforced across all EU-bound lots.</li>
            <li><strong>EU ETS Maritime:</strong> 100% phase-in active in 2026 (modeled directly in Tab 3 Logistics Control Tower).</li>
            <li><strong>Door 06 Commercial Billing Start:</strong> Billing is switched off during onboarding and pilot corridors until <strong>April 1, 2027 (M4)</strong>.</li>
          </ul>
        </div>
      </div>`,
    }),

    // P11: DOOR 06 PRICING LADDER & OPERATOR CHECKLIST
    pageChrome({
      docLabel: DOC,
      pageNum: 11,
      totalPages: TOTAL,
      spineColor: SPINE,
      bodyHtml: `
      <p class="kicker" style="color:${SPINE};">CHAPTER 09 · DOOR 06 COMMERCIAL LADDER &amp; PRE-SHIPMENT CHECKLIST</p>
      <h2 class="sec-h">Door 06 Plans, Trade Fees &amp; Audit Readiness</h2>
      <p>
        Door 06 pricing scales with operational scope and cryptographic isolation tier. Per the AUCTUM commercial catalog, proposed subscriptions carry billing off until <strong>April 1, 2027 (M4)</strong>, with a <strong>1.25% founding trade fee</strong> locked for early corridor operators. Origin farmers and field collectors remain <strong>$0 free forever</strong>.
      </p>

      <table class="ledger" style="margin-top:10px;">
        <thead>
          <tr>
            <th style="width:22%;">Door 06 Tier</th>
            <th style="width:16%;">Monthly / Annual</th>
            <th style="width:15%;">Trade Fee</th>
            <th style="width:22%;">Isolation Boundary</th>
            <th style="width:25%;">Core Capabilities</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Exporter (Door 06)</strong></td>
            <td class="mono">$499/mo<br/>$5,988/yr</td>
            <td class="mono">2.0%<br/>(1.25% founding)</td>
            <td>Ring 4 in-country node + Ring 3 exporter vault</td>
            <td>Collector Partner Desk, Zalo split receipts, geopandas overlap check, GAP-3 monitor, Logistics OCR.</td>
          </tr>
          <tr>
            <td><strong>Import House (Door 06)</strong></td>
            <td class="mono">$1,499/mo<br/>$17,988/yr</td>
            <td class="mono">2.0%<br/>(1.25% founding)</td>
            <td>Full Ring 1–4 relationship firewall + Sovereign Shield</td>
            <td>Operator DDS Desk, offline EU bundles, Ed25519 Sealed Offer Sheets, per-buyer Ring 2 grants, TimesFM &amp; VaR.</td>
          </tr>
          <tr>
            <td><strong>MASTERNEX Enterprise Desk</strong></td>
            <td class="mono">$2,000/mo<br/>$24,000/yr</td>
            <td class="mono">1.5%<br/>(1.25% founding)</td>
            <td>Dedicated VPC tenant RLS + ML-KEM-1024 / ML-DSA-87</td>
            <td>Embedded Apache Superset Tenant-RLS, PRINCE federated benchmarking, 50,000-farm corridor mapping, WORM ERP / TRACES-NT webhooks.</td>
          </tr>
        </tbody>
      </table>

      <div class="card" style="margin-top:14px;">
        <h3 class="sub-h">Pre-Shipment Steward Release Checklist (Every Container)</h3>
        <div class="grid-2" style="margin-top:6px;">
          <ul class="clean" style="font-size:8.6pt;">
            <li>[ ] <strong>Tab 1:</strong> All constituent farm polygons WGS84 6-decimal, 0% overlap, EUDR baseline clear (or False-Forest Appeal packet attached).</li>
            <li>[ ] <strong>Tab 2:</strong> Container ID passes ISO 6346 check digit; bolt seal matches mill dispatch; BOL/Phyto/COO weights within tolerance; OTA &amp; moisture &le; 12.5%.</li>
            <li>[ ] <strong>Tab 3:</strong> Incoterms 2020 landed cost locked; ISF 10+2 / ICS2 filed before cutoff; UCP 600 L/C clauses checked; port free days logged in Demurrage Guard.</li>
          </ul>
          <ul class="clean" style="font-size:8.6pt;">
            <li>[ ] <strong>Tab 4:</strong> GAB ShelfLife water-activity safe for transit duration; dual-sided Green Grade 2.0 synced; sealed science receipt hash recorded.</li>
            <li>[ ] <strong>Tab 5:</strong> GAP-3 / NADE-2.0 floor compliant (&ge; 80% farmer direct upside share) with Ring 4 redacted Zalo receipts reconciled.</li>
            <li>[ ] <strong>Tab 6:</strong> Ring 2 buyer disclosure toggles verified (Farmer Name / Exact Farmgate OFF unless explicitly authorized) and Ed25519 Sealed Offer signed.</li>
          </ul>
        </div>
      </div>`,
    }),

    // P12: DARK BACK COVER
    pageChrome({
      docLabel: DOC,
      pageNum: 12,
      totalPages: TOTAL,
      spineColor: SPINE,
      dark: true,
      bodyHtml: `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;">
        ${sealInlineSvg("#F1F2EA", 56, "s-back")}
        <span class="kicker">GUIDE 09 · DOOR 06 STEWARD DESK</span>
      </div>

      <h2 class="display" style="font-size:30pt;color:var(--parchment);margin-top:26px;">Prove every lot. <em>Protect</em> every relationship.</h2>
      <p class="deck" style="margin-top:10px;max-width:5.9in;">
        Door 06 gives exporters, import houses, and enterprise coffee desks cryptographic compliance, maritime control, and physical science verification without surrendering commercial confidentiality.
      </p>

      <div class="grid-2" style="margin-top:24px;">
        <div class="card-dark">
          <p class="kicker">ONBOARDING YOUR DOOR 06 DESK</p>
          <table class="ledger" style="margin-top:8px;">
            <tbody>
              <tr><td class="mono" style="width:36px;">01</td><td>Open <strong>auctum.coffee/steward</strong> and review your Ring 1–4 isolation boundaries in Tab 7.</td></tr>
              <tr><td class="mono">02</td><td>Generate a 15-minute pairing code to bind your first origin Collector Desk handset.</td></tr>
              <tr><td class="mono">03</td><td>Run one live container through Paper Desk 2.0 OCR, Logistics Control Tower, and Science Lab.</td></tr>
              <tr><td class="mono">04</td><td>Issue your first zero-PII Ed25519 Sealed Offer Sheet to a roaster buyer.</td></tr>
            </tbody>
          </table>
        </div>
        <div class="card-dark" style="display:flex;flex-direction:column;justify-content:space-between;align-items:center;text-align:center;">
          <p class="kicker">SCAN TO OPEN STEWARD DESK</p>
          <img src="${QR_STEWARD}" alt="QR code to auctum.coffee/steward" style="width:142px;height:142px;background:#F1F2EA;padding:8px;margin:10px 0;"/>
          <div>
            <p class="mono" style="font-size:8.5pt;color:var(--parchment);margin:0;">AUCTUM.COFFEE/STEWARD</p>
            <p class="mono" style="font-size:7.5pt;color:#A7B3A9;margin-top:3px;">BILLING OFF UNTIL APRIL 1, 2027 (M4)</p>
          </div>
        </div>
      </div>

      <div class="card-dark" style="margin-top:20px;">
        <p class="mono" style="font-size:8pt;color:#A7B3A9;">/ˈôk-təm/ — n. [L., fr. augēre, to make greater]</p>
        <p style="font-size:9pt;color:var(--parchment);margin-top:5px;">
          1. A platform where farmers, collectors, roasters, shops, importers, and drinkers write one ledger together.<br/>
          2. Verified, from origin — verification is a procedure, not a promise.
        </p>
        <p class="mono" style="font-size:7.6pt;color:#A7B3A9;margin-top:8px;">
          DIRECT DESK CORRESPONDENCE: marcus@auctum.coffee · REGISTRY: auctum.coffee/trust · ALL GUIDES: auctum.coffee/guides
        </p>
      </div>`,
    }),
  ];

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>AUCTUM-Guide-09-Steward-Importer</title><style>${baseCss()}</style></head><body>${pages.join("\n")}</body></html>`;
}

// ============================================================================
// UPDATED MASTER USER GUIDES INDEX (3 pages, US Letter)
// ============================================================================
function buildGuidesIndexHtml() {
  const pages = [
    // P1
    `<section class="sheet">
      <div class="spine-multi">
        <span style="background:#315C26;"></span>
        <span style="background:#1A6666;"></span>
        <span style="background:#1A3A6B;"></span>
        <span style="background:#5B3A8B;"></span>
        <span style="background:#7A5C14;"></span>
        <span style="background:#4A3728;"></span>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${sealInlineSvg("#17231D", 44, "idx-1")}
          <div>
            <div class="display" style="font-size:14pt;font-weight:600;letter-spacing:0.12em;">AUCTUM.COFFEE</div>
            <div class="kicker" style="font-size:6.8pt;">MASTER DOCUMENTATION INDEX · UPDATED EDITION</div>
          </div>
        </div>
        <span class="mono" style="font-size:7.5pt;color:var(--slate);">GUIDES 01–09 + OVERVIEW</span>
      </div>

      <p class="kicker">ONE LEDGER · EVERY DOOR</p>
      <h1 class="display" style="font-size:31pt;margin-top:6px;">AUCTUM User Guides <em>Index</em></h1>
      <p class="deck" style="margin-top:8px;max-width:6.4in;">
        Nine role-specific manuals plus the four-page Overview Brochure. Every guide is free to read, print, and share across your supply chain at <strong>auctum.coffee/guides</strong>.
      </p>

      <table class="ledger" style="margin-top:16px;">
        <thead>
          <tr>
            <th style="width:11%;">No.</th>
            <th style="width:26%;">Guide Title</th>
            <th style="width:16%;">Persona / Door</th>
            <th style="width:37%;">Scope &amp; Key Workflows</th>
            <th style="width:10%;">Pages</th>
          </tr>
        </thead>
        <tbody>
          <tr><td class="mono">00</td><td><strong>AUCTUM Overview Brochure</strong></td><td>Everyone</td><td>Four-page introduction to the shared ledger, all doors, pricing, and Trust Hub.</td><td class="mono">4 pp</td></tr>
          <tr><td class="mono" style="color:#315C26;"><strong>01</strong></td><td><strong>Farmer / Producer Guide</strong></td><td>Door 01 · Farmer</td><td>Plot maps, harvest logs, fermentation, floor guarantee tracker, buyers CRM ($0 forever).</td><td class="mono">38 pp</td></tr>
          <tr><td class="mono" style="color:#1A6666;"><strong>02</strong></td><td><strong>Roaster / Distiller Guide</strong></td><td>Door 02 · Roaster</td><td>Lot verification, Artisan recipe versioning, EUDR DDS import, wholesale &amp; CRM.</td><td class="mono">31 pp</td></tr>
          <tr><td class="mono" style="color:#1A3A6B;"><strong>03</strong></td><td><strong>Café / Shop / Bar Guide</strong></td><td>Door 03 · Shop</td><td>POS &amp; inventory, menu costing, QR print batches, story ledger, loyalty &amp; EUDR badges.</td><td class="mono">24 pp</td></tr>
          <tr><td class="mono" style="color:#5B3A8B;"><strong>04</strong></td><td><strong>Cupper / Member Guide</strong></td><td>Door 04 · Cupper</td><td>Scan-to-story, cupping scores, Learn certifications, Table Kit, Cupper Pro samples.</td><td class="mono">16 pp</td></tr>
          <tr><td class="mono" style="color:#526055;"><strong>05</strong></td><td><strong>Affiliate / Partner Guide</strong></td><td>Ecosystem Partner</td><td>Referral boards, circle ownership, educator workflows, transparent attribution.</td><td class="mono">15 pp</td></tr>
          <tr><td class="mono" style="color:#1A6666;"><strong>06</strong></td><td><strong>Flavor Foundry Guide</strong></td><td>Roasters &amp; Farmers</td><td>De Novo lots, capacity calendar, shared protocols, verified farmer-roaster relationships.</td><td class="mono">28 pp</td></tr>
          <tr><td class="mono" style="color:#7A5C14;"><strong>07</strong></td><td><strong>Patron Guide</strong></td><td>Door 05 · Patron</td><td>By application: commissioning a Foundry lot, Patron Atelier, and provenance dossier.</td><td class="mono">12 pp</td></tr>
          <tr><td class="mono" style="color:#315C26;"><strong>08</strong></td><td><strong>Collector Partner Guide</strong></td><td>Origin Collector</td><td>Sunlit field mode, 15-min pairing, 2G inbox, Plot Walk WGS84, Zalo split receipts, Green Grade 2.0.</td><td class="mono">10 pp</td></tr>
          <tr><td class="mono" style="color:#4A3728;"><strong>09</strong></td><td><strong>Steward / Importer Guide</strong></td><td>Door 06 · Steward</td><td>4-Ring Sovereign Shield, Paper Desk 2.0 OCR, Logistics Control Tower, Science Lab &amp; VaR, Sealed Offers.</td><td class="mono">12 pp</td></tr>
          <tr><td class="mono" style="color:#4A3728;"><strong>10</strong></td><td><strong>Warehouse Partner Guide</strong></td><td>Partner · Warehouse</td><td>48-hour release gate, ERH rack monitoring, sample custody, multi-importer waves, 22/25/50 lb splits.</td><td class="mono">6 pp</td></tr>
        </tbody>
      </table>

      <footer class="run-foot">
        <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
        <span>PAGE 01 / 03</span>
      </footer>
    </section>`,

    // P2: WHICH GUIDE TO HAND TO WHOM + EVIDENCE LEGEND
    `<section class="sheet">
      <div class="spine-multi">
        <span style="background:#315C26;"></span><span style="background:#1A6666;"></span><span style="background:#1A3A6B;"></span>
        <span style="background:#5B3A8B;"></span><span style="background:#7A5C14;"></span><span style="background:#4A3728;"></span>
      </div>
      <header class="run-head">
        <span>AUCTUM.COFFEE · MASTER DOCUMENTATION INDEX</span>
        <span>ROUTING BY ROLE</span>
      </header>

      <p class="kicker">DISTRIBUTION PLAYBOOK</p>
      <h2 class="sec-h">Which Guide to Hand to Each Counterparty</h2>
      <div class="grid-2" style="margin-top:10px;">
        <div class="card">
          <h3 class="sub-h" style="color:#315C26;">Origin Corridors &amp; Mills</h3>
          <ul class="clean" style="font-size:8.8pt;">
            <li><strong>Smallholders &amp; Co-ops:</strong> Hand <em>Guide 01 (Farmer / Producer)</em>.</li>
            <li><strong>Buying Stations &amp; Field Collectors:</strong> Hand <em>Guide 08 (Collector Partner)</em> — print page 09 as a laminated EN/VI scale card.</li>
            <li><strong>Origin Exporters &amp; Wet/Dry Mills:</strong> Hand <em>Guide 09 (Steward / Importer)</em> focused on Tabs 1, 2, 5, and 7.</li>
          </ul>
        </div>
        <div class="card">
          <h3 class="sub-h" style="color:#4A3728;">Import, Roasting &amp; Retail</h3>
          <ul class="clean" style="font-size:8.8pt;">
            <li><strong>EU / US Green Coffee Importers:</strong> Hand <em>Guide 09 (Steward / Importer)</em> + <em>Steward One-Pager</em>.</li>
            <li><strong>Roasters &amp; Q-Graders:</strong> Hand <em>Guide 02 (Roaster)</em> and <em>Guide 06 (Flavor Foundry)</em>.</li>
            <li><strong>Cafés, Bars &amp; Multi-Unit Shops:</strong> Hand <em>Guide 03 (Café / Shop)</em>.</li>
            <li><strong>Drinkers, Cuppers &amp; Patrons:</strong> Hand <em>Guide 04 (Cupper)</em> or <em>Guide 07 (Patron)</em>.</li>
          </ul>
        </div>
      </div>

      <div class="card-tint" style="margin-top:14px;">
        <h3 class="sub-h">Evidence Badge Standard Across All Nine Guides</h3>
        <p style="font-size:8.7pt;">Every figure in the AUCTUM guide library is explicitly tagged so readers never mistake an illustrative example for a live screenshot or financial projection:</p>
        <div class="grid-2" style="margin-top:8px;">
          <div>
            <p style="font-size:8.6pt;">${badgeHtml("SCREENSHOT")} — Real software capture from the running <code>AUCTUM.COFFEE</code> web app.</p>
            <p style="font-size:8.6pt;">${badgeHtml("DIAGRAM")} — System flow, Ring 1–4 boundary, or protocol schematic.</p>
          </div>
          <div>
            <p style="font-size:8.6pt;">${badgeHtml("EXAMPLE")} — Sample arithmetic showing fee splits, landed cost, or grading formulas.</p>
            <p style="font-size:8.6pt;">${badgeHtml("PLATE")} — Archival photography from origin, cupping tables, and roasting cellars.</p>
          </div>
        </div>
      </div>

      <div class="card" style="margin-top:14px;">
        <h3 class="sub-h">Summary Pricing Reference (Verified from Platform Catalog)</h3>
        <table class="ledger" style="margin-top:4px;">
          <thead><tr><th>Role / Door</th><th>Plan Ladder</th><th>Notes</th></tr></thead>
          <tbody>
            <tr><td><strong>Farmer &amp; Collector</strong></td><td class="mono">$0 · Free forever</td><td>Floor payments and origin intake are never paywalled.</td></tr>
            <tr><td><strong>Cupper / Member</strong></td><td class="mono">$0 · Cupper Pro $19/mo</td><td>Certified cuppers (Tier 1 / Tier 2) earn credentials free in Learn.</td></tr>
            <tr><td><strong>Roaster / Distiller</strong></td><td class="mono">$79 / $199 / $399 per mo</td><td>Founding-50 half-price Business ($99.50/mo) locked 24 months.</td></tr>
            <tr><td><strong>Café / Shop / Bar</strong></td><td class="mono">$69 / $179 / $349 per loc/mo</td><td>Founding-50 half-price Business ($89.50/loc/mo) locked 24 months.</td></tr>
            <tr><td><strong>Door 06 · The Steward</strong></td><td class="mono">$499 / $1,499 / $2,000 per mo</td><td>Billing off until April 1, 2027 (M4); 1.25% founding trade fee.</td></tr>
          </tbody>
        </table>
      </div>

      <footer class="run-foot">
        <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
        <span>PAGE 02 / 03</span>
      </footer>
    </section>`,

    // P3: DARK BACK COVER
    `<section class="sheet sheet-dark">
      <div class="spine-multi">
        <span style="background:#315C26;"></span><span style="background:#1A6666;"></span><span style="background:#1A3A6B;"></span>
        <span style="background:#5B3A8B;"></span><span style="background:#7A5C14;"></span><span style="background:#4A3728;"></span>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;">
        ${sealInlineSvg("#F1F2EA", 56, "idx-back")}
        <span class="kicker">AUCTUM USER GUIDES INDEX</span>
      </div>

      <h2 class="display" style="font-size:30pt;color:var(--parchment);margin-top:26px;">Every manual. Free to <em>read and share</em>.</h2>
      <p class="deck" style="margin-top:10px;max-width:5.8in;">
        Download the latest PDF editions directly from AUCTUM.COFFEE or write to the registry for translated workshop packets.
      </p>

      <div class="grid-2" style="margin-top:26px;">
        <div class="card-dark">
          <p class="kicker">CORRESPONDENCE &amp; VERIFICATION</p>
          <p style="font-size:9pt;color:var(--parchment);margin-top:8px;">Every letter to the registry is answered in writing.</p>
          <p class="mono" style="font-size:8.6pt;color:var(--parchment);margin-top:10px;">
            EMAIL: marcus@auctum.coffee<br/>
            GUIDES: auctum.coffee/guides<br/>
            TRUST HUB: auctum.coffee/trust
          </p>
        </div>
        <div class="card-dark" style="display:flex;flex-direction:column;align-items:center;text-align:center;">
          <p class="kicker">SCAN FOR ALL NINE PDF GUIDES</p>
          <img src="${QR_GUIDES}" alt="QR code to auctum.coffee/guides" style="width:136px;height:136px;background:#F1F2EA;padding:8px;margin:10px 0;"/>
          <p class="mono" style="font-size:8pt;color:var(--parchment);margin:0;">AUCTUM.COFFEE/GUIDES</p>
        </div>
      </div>

      <footer class="run-foot">
        <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
        <span>PAGE 03 / 03</span>
      </footer>
    </section>`,
  ];

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>AUCTUM-User-Guides-Index</title><style>${baseCss()}</style></head><body>${pages.join("\n")}</body></html>`;
}

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-setuid-sandbox"],
});

try {
  const collectorOut = join(DELIVERABLES_DIR, "AUCTUM-Guide-08-Collector-Partner.pdf");
  const stewardOut = join(DELIVERABLES_DIR, "AUCTUM-Guide-09-Steward-Importer.pdf");
  const indexOut = join(DELIVERABLES_DIR, "AUCTUM-User-Guides-Index.pdf");

  await renderHtmlToPdf(browser, buildCollectorGuideHtml(), collectorOut, { format: "Letter" });
  copyFileSync(collectorOut, join(REPO_ROOT, "public", "guides", "collector.pdf"));

  await renderHtmlToPdf(browser, buildStewardGuideHtml(), stewardOut, { format: "Letter" });
  copyFileSync(stewardOut, join(REPO_ROOT, "public", "guides", "steward.pdf"));

  await renderHtmlToPdf(browser, buildGuidesIndexHtml(), indexOut, { format: "Letter" });

  console.log("Compiled Guide 08 (Collector), Guide 09 (Steward), and updated Master Index.");
} finally {
  await browser.close();
}
