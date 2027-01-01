#!/usr/bin/env node
/**
 * Compiles:
 *   1. public/brand/badge-warehouse-partner.png
 *   2. public/guides/warehouse.pdf            (Guide 10 · Warehouse Partner Desk, 6 pp, US Letter)
 *   3. public/guides/one-pager-warehouse.pdf  (Warehouse Partner One-Pager, 1 p, US Letter)
 *   4. public/guides/user-guides-index.pdf    (Master Documentation Index · Guides 01–10, 3 pp, US Letter)
 *
 * Uses AUCTUM's shared archival burlap/ledger editorial kit and verified domain arithmetic.
 */
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import {
  baseCss,
  badgeHtml,
  DELIVERABLES_DIR,
  PUBLIC_DIR,
  qrSvgDataUri,
  renderHtmlToPdf,
  REPO_ROOT,
  sealInlineSvg,
  toDataUri,
} from "./lib/editorial-kit.mjs";

mkdirSync(DELIVERABLES_DIR, { recursive: true });
mkdirSync(join(REPO_ROOT, "public", "guides"), { recursive: true });

const plate = (name) => toDataUri(join(PUBLIC_DIR, name));
const QR_WAREHOUSE = await qrSvgDataUri("https://auctum.coffee/warehouse", { dark: "#17231D", light: "#F1F2EA" });
const QR_PRICING = await qrSvgDataUri("https://auctum.coffee/pricing#warehouse-partners", { dark: "#17231D", light: "#F1F2EA" });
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

function buildWarehouseGuideHtml() {
  const TOTAL = 6;
  const SPINE = "#4A3728";
  const DOC = "GUIDE 10 · WAREHOUSE PARTNER DESK";

  const pages = [
    // P1: COVER
    `<section class="sheet">
      <div class="spine-single" style="background:${SPINE};width:12px;"></div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${sealInlineSvg("#17231D", 46, "w-cov")}
          <div>
            <div class="display" style="font-size:15pt;font-weight:600;letter-spacing:0.12em;">AUCTUM.COFFEE</div>
            <div class="kicker" style="font-size:6.8pt;margin-top:2px;">USER GUIDE SERIES · GUIDE 10</div>
          </div>
        </div>
        <span class="pill" style="background:#4A3728;color:#F1F2EA;">PARTNER DESK · PORT WAREHOUSE</span>
      </div>

      <p class="kicker" style="color:${SPINE};margin-top:6px;">FOR PORT-ADJACENT GREEN COFFEE WAREHOUSES &amp; 3PL CONSOLIDATION HUBS</p>
      <h1 class="display" style="font-size:35pt;margin-top:8px;">Warehouse Partner <em>Desk</em></h1>
      <p class="deck" style="margin-top:12px;max-width:6.3in;">
        Operational manual for Annex-class coffee storage facilities: fail-closed 48-hour release gating, multi-sensor moisture and ERH rack monitoring, retained-sample custody, multi-importer pallet consolidation, and pre-funded fractional bag splits.
      </p>

      <div class="figure" style="margin-top:16px;">
        <img src="${plate("plate-hero-sacks.png")}" alt="Stacked green coffee sacks in warehouse bay" style="max-height:3.45in;object-fit:cover;"/>
        <div class="fig-cap">
          <span>PLATE — PORT-ADJACENT GREEN COFFEE STORAGE &amp; RELEASE STAGING</span>
          ${badgeHtml("PLATE")}
        </div>
      </div>

      <div class="grid-3" style="margin-top:14px;">
        <div class="card">
          <p class="kicker">BASIC WAREHOUSE DESK</p>
          <p class="display" style="font-size:18pt;margin-top:4px;color:${SPINE};">$0 · Shadow Pilot</p>
          <p style="font-size:8.3pt;color:var(--slate);margin-top:3px;">Read-only overlay beside your existing WMS. Billing stays off until April 1, 2027.</p>
        </div>
        <div class="card">
          <p class="kicker">RELEASE SLA</p>
          <p class="display" style="font-size:18pt;margin-top:4px;">48-Hour Clock</p>
          <p style="font-size:8.3pt;color:var(--slate);margin-top:3px;">Stage-by-stage timing from container discharge and DO receipt to outbound load.</p>
        </div>
        <div class="card">
          <p class="kicker">SPLIT ECONOMICS</p>
          <p class="display" style="font-size:18pt;margin-top:4px;">$43.40 Net / Bag</p>
          <p style="font-size:8.3pt;color:var(--slate);margin-top:3px;">Illustrative 6 × 25 lb split before overhead ($7.77/box break-even on $15 fee).</p>
        </div>
      </div>

      <footer class="run-foot">
        <span>ROUTE: auctum.coffee/warehouse · CORRESPONDENCE: marcus@auctum.coffee</span>
        <span>EDITION 2027.01 · PAGE 01 / 06</span>
      </footer>
    </section>`,

    // P2: ANNEX ARCHETYPE & 48-HOUR RELEASE GATE
    pageChrome({
      docLabel: DOC,
      pageNum: 2,
      totalPages: TOTAL,
      spineColor: SPINE,
      bodyHtml: `
      <p class="kicker" style="color:${SPINE};">CHAPTER 01 · ANNEX-CLASS OPERATIONS &amp; 48-HOUR RELEASE GATE</p>
      <h2 class="sec-h">Physical state and commercial releasability are one fact</h2>
      <p>
        Port-adjacent green coffee facilities modeled on the Oakland Annex archetype (~140,000 sq ft, four warehouse bays, &gt;20 dock-high loading doors, shared multi-importer storage) face two simultaneous pressures: protecting green coffee stability while hitting a 48-hour release buffer after Delivery Order (DO) receipt.
      </p>
      <p>
        The AUCTUM Warehouse Partner Desk (<code>/warehouse</code>) operates as a non-disruptive read-only shadow overlay beside your existing WMS. It never requires replacing dock scheduling or inventory software; instead, it pairs physical floor verification with Door 06 Steward release authorizations.
      </p>

      <div class="card" style="margin-top:10px;">
        <h3 class="sub-h" style="color:${SPINE};">Fail-Closed 48-Hour Release Gate Decision Tree</h3>
        <table class="ledger" style="margin-top:4px;">
          <thead><tr><th style="width:36%;">Floor or Portal Condition</th><th style="width:24%;">Gate Action</th><th style="width:40%;">Required Owner Remedy</th></tr></thead>
          <tbody>
            <tr><td><strong>Moisture &ge; 13.0% or ERH &ge; 75%</strong></td><td class="mono" style="color:#8C2F22;">HOLD · QUALITY</td><td>Quarantine from AVAILABLE; trigger re-verify or downgrade memo before any release.</td></tr>
            <tr><td><strong>Missing cryptographic QC attestation</strong></td><td class="mono" style="color:#8C2F22;">HOLD · QC GATE</td><td>Portal cannot issue release; dock team does not stage outbound load.</td></tr>
            <tr><td><strong>Portal state &ne; physical bag count</strong></td><td class="mono" style="color:#8C2F22;">IMMEDIATE FREEZE</td><td>Dual sign-off floor recount recorded append-only; no silent manual fix-ups.</td></tr>
            <tr><td><strong>Lot approaching 48-hour buffer</strong></td><td class="mono">ESCALATE</td><td>Surface stage-level cycle-time breakdown to warehouse lead and importer before breach.</td></tr>
            <tr><td><strong>Tail lot below pallet threshold</strong></td><td class="mono">STREAM 1 TRIAGE</td><td>Stage for importer-approved fractional split pool instead of indefinite floor drag.</td></tr>
          </tbody>
        </table>
      </div>

      <div class="grid-2" style="margin-top:10px;">
        <div class="card-tint">
          <h3 class="sub-h">Lot-State Machine</h3>
          <p style="font-size:8.4pt;"><code>IN_TRANSIT &rarr; RECEIVED_PENDING_QC &rarr; AVAILABLE &rarr; RELEASE_PENDING &rarr; RELEASED &rarr; CONSOLIDATION_STAGED &rarr; OUTBOUND_STAGED &rarr; SHIPPED</code></p>
          <p style="font-size:8.2pt;color:var(--slate);margin-top:4px;">Exception lanes: <code>CLAIM_HOLD</code>, <code>REVERIFY</code>, <code>DOWNGRADE_PENDING</code>, and <code>TAIL_LOT_MARKETPLACE</code>.</p>
        </div>
        <div class="card">
          <h3 class="sub-h">Inventory Integrity Non-Negotiables</h3>
          <ul class="clean" style="font-size:8.3pt;">
            <li><strong>FIFO by default:</strong> aged-lot exceptions require documented commercial approval.</li>
            <li><strong>No hooks on lined jute:</strong> protects GrainPro / hermetic liners and commercial grade.</li>
            <li><strong>Strict principal segregation:</strong> Importer A's DO can never pull Importer B's pallet.</li>
          </ul>
        </div>
      </div>`,
    }),

    // P3: GREEN COFFEE STORAGE SCIENCE & ERH LADDER
    pageChrome({
      docLabel: DOC,
      pageNum: 3,
      totalPages: TOTAL,
      spineColor: SPINE,
      bodyHtml: `
      <p class="kicker" style="color:${SPINE};">CHAPTER 02 · GREEN COFFEE STORAGE SCIENCE &amp; MULTI-SENSOR ERH LADDER</p>
      <h2 class="sec-h">Storing without visible mold is not the same as preserving cup quality</h2>
      <p>
        Ambient building averages hide localized moisture migration caused by roof skylights, cold exterior walls, or dock drafts. AUCTUM's storage engine applies a <strong>worst-sensor-wins</strong> rule across rack elevations so a hot roof pocket is never masked by a cool floor reading.
      </p>

      <div class="grid-2" style="margin-top:10px;">
        <div class="card">
          <h3 class="sub-h" style="color:${SPINE};">SCA / ICO Moisture &amp; Water Activity Thresholds</h3>
          <table class="ledger" style="margin-top:4px;">
            <thead><tr><th>Parameter</th><th>Operating Band</th><th>Action Trigger</th></tr></thead>
            <tbody>
              <tr><td><strong>Moisture (Washed)</strong></td><td class="mono">10.0% – 12.0%</td><td>Daily check &ge; 12.5%; hold at &ge; 13.0%</td></tr>
              <tr><td><strong>Water Activity (a<sub>w</sub>)</strong></td><td class="mono">&le; 0.70</td><td>Hard quality hold above 0.70 a<sub>w</sub></td></tr>
              <tr><td><strong>ERH Quality Ceiling</strong></td><td class="mono">&lt; 75% ERH</td><td>Quality loss trigger (~13.0% MC)</td></tr>
              <tr><td><strong>Fungal / Mold Risk</strong></td><td class="mono">&le; 60% RH safe</td><td>Exponential mold risk at &ge; 80% RH</td></tr>
              <tr><td><strong>Warehouse Envelope</strong></td><td class="mono">50–75°F · 50–70% RH</td><td>Long-dwell target: &lt; 20°C / &lt; 60% RH</td></tr>
            </tbody>
          </table>
        </div>
        <div class="card">
          <h3 class="sub-h" style="color:${SPINE};">Multi-Sensor Audit Rules</h3>
          <ul class="clean" style="font-size:8.5pt;">
            <li><strong>Silence is a gap, never proof:</strong> missing logger intervals return <code>NOT_ENOUGH_DATA</code> rather than an assumed green check.</li>
            <li><strong>Rack stratification check:</strong> delta exceeding 3.0°C or 8% RH between top and floor rack tiers flags a moisture-migration pocket.</li>
            <li><strong>Hermetic vs. jute packaging:</strong> GrainPro/vacuum liners shift inspection focus to condensation and liner breach rather than open-jute ambient swing.</li>
            <li><strong>Zero-PII climate summary:</strong> emits a compact (&lt; 5 KB) signed storage card proving environmental custody without predicting cup scores.</li>
          </ul>
        </div>
      </div>

      <div class="card-tint" style="margin-top:12px;">
        <h3 class="sub-h">Mobile Floor-Ops Capture (390px Phones &amp; Ring Scanners)</h3>
        <p style="font-size:8.5pt;">
          Floor Mode switches all controls to &ge; 56 px touch targets with a Dock High-Contrast toggle. Operators scan <code>AUCTUM-WR:</code>, <code>AUCTUM-SPLIT:</code>, <code>AUCTUM-BAY:</code>, or GS1-128 SSCC-18 barcodes via device camera or Bluetooth HID/USB scanners (ProGlove / Zebra), capture voice drafts for manual confirmation, and queue events offline in IndexedDB with exponential backoff and dead-letter recovery.
        </p>
      </div>`,
    }),

    // P4: FIVE JOINT REVENUE STREAMS & SPLIT ECONOMICS
    pageChrome({
      docLabel: DOC,
      pageNum: 4,
      totalPages: TOTAL,
      spineColor: SPINE,
      bodyHtml: `
      <p class="kicker" style="color:${SPINE};">CHAPTER 03 · FIVE JOINT REVENUE STREAMS &amp; REAL SPLIT ECONOMICS</p>
      <h2 class="sec-h">Turning tail-lot drag into pre-funded warehouse revenue</h2>
      <p>
        Partial pallets and aging sub-pallet remainders tie up dock space and importer working capital. AUCTUM's Warehouse Partner Desk links five operational revenue mechanisms without inserting AUCTUM into coffee title or storage invoices.
      </p>

      <table class="ledger" style="margin-top:8px;">
        <thead><tr><th style="width:10%;">Stream</th><th style="width:32%;">Commercial Mechanism</th><th style="width:58%;">Operational Execution on the Warehouse Floor</th></tr></thead>
        <tbody>
          <tr><td class="mono"><strong>01</strong></td><td><strong>Spot &amp; Tail-Lot Splits</strong></td><td>Importer proposes 22, 25, or 50 lb split pool; floor staff verify bag &amp; open pool; buyers see anonymized counts only.</td></tr>
          <tr><td class="mono"><strong>02</strong></td><td><strong>Multi-Importer Consolidation</strong></td><td>Destination-matched pallet waves with explicit per-importer sharing consent and 10:00 AM PST cutoff check.</td></tr>
          <tr><td class="mono"><strong>03</strong></td><td><strong>Digital Release Portal</strong></td><td>Digital twin of the physical release gate bridged with Door 06 Steward authorization and BOL verification.</td></tr>
          <tr><td class="mono"><strong>04</strong></td><td><strong>Sample-to-Purchase QC</strong></td><td>Integer-gram trier draws (300–350 g) paired with resealed liner photo SHA-256 digests and lab scores.</td></tr>
          <tr><td class="mono"><strong>05</strong></td><td><strong>Compliance Vault &amp; Credit</strong></td><td>ISO 6346 container check digits, bolt seals, and EUDR DDS references synchronized prior to dock release.</td></tr>
        </tbody>
      </table>

      <div class="card" style="margin-top:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <h3 class="sub-h" style="color:${SPINE};margin:0;">Worked Split-Pool Economics — 69,000 g Specialty Bag</h3>
          ${badgeHtml("EXAMPLE")}
        </div>
        <p style="font-size:8.2pt;color:var(--slate);margin-top:4px;">Illustrative inputs: $15.00/box split fee, $32.00/hr labor (48 min for 6 boxes = $25.60), $3.50/carton ($21.00), 200 g measured sweep loss. Replace with timed trials at your own facility before publishing rates.</p>
        <table class="ledger" style="margin-top:6px;">
          <thead><tr><th>Box Size</th><th>Boxes / Bag</th><th>Remainder Tail</th><th>Gross Split Fee</th><th>Labor + Cartons</th><th>Break-Even / Box</th><th>Net Margin / Bag*</th></tr></thead>
          <tbody>
            <tr><td><strong>25 lb (11,340 g)</strong></td><td class="mono">6 boxes</td><td class="mono">760 g</td><td class="mono">$90.00</td><td class="mono">$46.60</td><td class="mono"><strong>$7.77</strong></td><td class="mono" style="color:#315C26;"><strong>$43.40</strong></td></tr>
            <tr><td><strong>22 lb (9,979 g)</strong></td><td class="mono">6 boxes</td><td class="mono">8,926 g</td><td class="mono">$90.00</td><td class="mono">$46.60</td><td class="mono"><strong>$7.77</strong></td><td class="mono" style="color:#315C26;"><strong>$43.40</strong></td></tr>
            <tr><td><strong>50 lb (22,680 g)</strong></td><td class="mono">3 boxes</td><td class="mono">760 g</td><td class="mono">$45.00</td><td class="mono">$26.50</td><td class="mono"><strong>$8.84</strong></td><td class="mono" style="color:#315C26;"><strong>$18.50</strong></td></tr>
          </tbody>
        </table>
        <p style="font-size:7.8pt;color:var(--slate);margin-top:4px;">*Net margin before fixed facility overhead. Voluntary lot-split records (green coffee is not on the FDA FSMA 204 Food Traceability List).</p>
      </div>`,
    }),

    // P5: RETAINED SAMPLES, PARTNER BRIDGE & CALIFORNIA 2027 4-RAIL FIREWALL
    pageChrome({
      docLabel: DOC,
      pageNum: 5,
      totalPages: TOTAL,
      spineColor: SPINE,
      bodyHtml: `
      <p class="kicker" style="color:${SPINE};">CHAPTER 04 · SAMPLE CUSTODY, SHADOW X12 BRIDGE &amp; FOUR-RAIL SETTLEMENT</p>
      <h2 class="sec-h">Audit-ready evidence without touching your WMS or tax boundaries</h2>

      <div class="grid-2" style="margin-top:8px;">
        <div class="card">
          <h3 class="sub-h" style="color:${SPINE};">Retained-Sample Chain of Custody</h3>
          <p style="font-size:8.4pt;">
            Retained samples are custody assets, not convenience shelves. Every 300–350 g trier draw deducts integer grams from bag mass balance, logs operator and recipient roles, and requires an intact seal plus a SHA-256 reseal photo digest. Any broken seal immediately holds commercial attestation until investigated.
          </p>
          <hr class="rule"/>
          <h3 class="sub-h" style="color:${SPINE};">Read-Only X12 944/945 &amp; EPCIS 2.0</h3>
          <p style="font-size:8.4pt;">
            The Partner Bridge ingests ASC X12 944 receipt advice and 945 shipping advice in read-only shadow mode, blocks line-vs-total miscounts or conflicting control-number replays, and outputs GS1 EPCIS 2.0–shaped events for downstream traceability.
          </p>
        </div>
        <div class="card">
          <h3 class="sub-h" style="color:${SPINE};">California 2027 Four-Rail Settlement Firewall</h3>
          <p style="font-size:8.3pt;">AUCTUM isolates every commercial line so storage, coffee, and SaaS never commingle on one invoice:</p>
          <ul class="clean" style="font-size:8.2pt;margin-top:4px;">
            <li><strong>Rail 1 (Warehouse Merchant):</strong> Site storage tariff + split handling on the warehouse's own WR#/DO# statement.</li>
            <li><strong>Rail 2 (Importer Merchant):</strong> Wholesale green coffee under valid CDTFA-230 resale certificate ($0 tax).</li>
            <li><strong>Rail 3 (Roaster Merchant):</strong> Roasted whole-bean food product exempt under CA RTC &sect; 6359.</li>
            <li><strong>Rail 4 (AUCTUM SaaS):</strong> Isolated SaaS subscription line taxed separately under California 2027 rules (billing off until April 1, 2027).</li>
          </ul>
          <p style="font-size:7.8pt;color:var(--slate);margin-top:6px;"><strong>California Tax Note (CDTFA Annotation 435.0900):</strong> Convenience storage is untaxed, while repacking labor should be separately stated and confirmed for green coffee by a California tax adviser.</p>
        </div>
      </div>

      <div class="card-tint" style="margin-top:12px;">
        <h3 class="sub-h">Opt-In Vendor Referral Credits (Zero Affiliate-Nexus Risk)</h3>
        <p style="font-size:8.4pt;">
          Warehouses may opt into <strong>Track 1 (AUCTUM SaaS Credits)</strong> — earning one month of referred-tenant plan credit (up to $399/referral, 12/year, computed strictly on net SaaS base excluding sales tax after the second paid invoice) while giving referred roasters and importers 15% off Month 1. Optional Track 2 cash payouts remain gated behind California CPA nexus sign-off.
        </p>
      </div>`,
    }),

    // P6: DARK BACK COVER
    `<section class="sheet sheet-dark">
      <div class="spine-single" style="background:${SPINE};width:12px;"></div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;">
        ${sealInlineSvg("#F1F2EA", 56, "w-back")}
        <span class="kicker">GUIDE 10 · WAREHOUSE PARTNER DESK</span>
      </div>

      <h2 class="display" style="font-size:30pt;color:var(--parchment);margin-top:26px;">No release without verified custody, <em>condition, and authority</em>.</h2>
      <p class="deck" style="margin-top:10px;max-width:5.9in;">
        Run a 90-day read-only shadow pilot beside your existing WMS with zero floor disruption, zero SaaS billing before April 1, 2027, and full auditability across every dock door.
      </p>

      <div class="grid-2" style="margin-top:24px;">
        <div class="card-dark">
          <p class="kicker">PILOT ENROLLMENT &amp; CORRESPONDENCE</p>
          <p style="font-size:9pt;color:var(--parchment);margin-top:8px;">Write to the registry to schedule a 5-bag split time trial and X12 944/945 shadow feed check.</p>
          <p class="mono" style="font-size:8.4pt;color:var(--parchment);margin-top:10px;">
            DESK: auctum.coffee/warehouse<br/>
            ECONOMICS: auctum.coffee/pricing#warehouse-partners<br/>
            EMAIL: marcus@auctum.coffee
          </p>
        </div>
        <div class="card-dark" style="display:flex;flex-direction:column;align-items:center;text-align:center;">
          <p class="kicker">OPEN WAREHOUSE DESK</p>
          <img src="${QR_WAREHOUSE}" alt="QR code to auctum.coffee/warehouse" style="width:132px;height:132px;background:#F1F2EA;padding:8px;margin:10px 0;"/>
          <p class="mono" style="font-size:8pt;color:var(--parchment);margin:0;">AUCTUM.COFFEE/WAREHOUSE</p>
        </div>
      </div>

      <footer class="run-foot">
        <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
        <span>PAGE 06 / 06</span>
      </footer>
    </section>`,
  ];

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>AUCTUM-Guide-10-Warehouse-Partner</title><style>${baseCss()}</style></head><body>${pages.join("\n")}</body></html>`;
}

function buildWarehouseOnePagerHtml() {
  const SPINE = "#4A3728";
  const page = `<section class="sheet">
    <div class="spine-single" style="background:${SPINE};width:11px;"></div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <div style="display:flex;align-items:center;gap:10px;">
        ${sealInlineSvg("#17231D", 40, "w-op")}
        <div>
          <div class="display" style="font-size:14pt;font-weight:600;letter-spacing:0.12em;">AUCTUM.COFFEE</div>
          <div class="kicker" style="font-size:6.5pt;">EXECUTIVE BRIEF · WAREHOUSE PARTNER DESK</div>
        </div>
      </div>
      <span class="pill" style="background:#4A3728;color:#F1F2EA;">1-PAGER · PORT WAREHOUSE &amp; 3PL</span>
    </div>

    <p class="kicker" style="color:${SPINE};">FOR PORT-ADJACENT GREEN COFFEE WAREHOUSES &amp; CONSOLIDATION HUBS</p>
    <h1 class="display" style="font-size:27pt;margin-top:4px;">Protect the 48-hour release buffer. <em>Monetize tail lots cleanly.</em></h1>
    <p class="deck" style="margin-top:6px;font-size:9.8pt;max-width:6.5in;">
      AUCTUM runs as a free, read-only shadow overlay beside your existing WMS — gating releases on verified moisture, ERH, and importer authority while unlocking pre-funded fractional bag splits and multi-importer pallet consolidation.
    </p>

    <div class="grid-3" style="margin-top:12px;">
      <div class="card">
        <p class="kicker" style="color:${SPINE};">BASIC DESK</p>
        <p class="display" style="font-size:16pt;margin-top:2px;">$0 / mo</p>
        <p style="font-size:8pt;color:var(--slate);margin-top:2px;">Release gate, 48-hour clock, bay ERH record, and shadow X12 944/945 intake.</p>
      </div>
      <div class="card">
        <p class="kicker" style="color:#315C26;">25 LB SPLIT MARGIN*</p>
        <p class="display" style="font-size:16pt;margin-top:2px;">$43.40 / bag</p>
        <p style="font-size:8pt;color:var(--slate);margin-top:2px;">6 × 25 lb boxes @ $15 fee ($7.77/box break-even after $46.60 labor &amp; cartons).</p>
      </div>
      <div class="card">
        <p class="kicker" style="color:#8C2F22;">OPT-IN REFERRAL</p>
        <p class="display" style="font-size:16pt;margin-top:2px;">1 Mo Credit</p>
        <p style="font-size:8pt;color:var(--slate);margin-top:2px;">Track 1 SaaS credit up to $399/tenant (15% off Month 1 for referred roasters).</p>
      </div>
    </div>

    <div class="grid-2" style="margin-top:12px;">
      <div class="card">
        <h3 class="sub-h" style="color:${SPINE};">Floor Controls Included</h3>
        <ul class="clean" style="font-size:8.3pt;">
          <li><strong>Fail-Closed Release Gate:</strong> Holds moisture &ge; 13.0%, ERH &ge; 75%, missing QC attestation, or portal-vs-floor count mismatch until dual-signed recount.</li>
          <li><strong>Worst-Sensor Rack Climate:</strong> Tracks top-vs-floor stratification pockets; missing logger data stays <code>NOT_ENOUGH_DATA</code>, never assumed compliant.</li>
          <li><strong>Consent-Gated Pallet Waves:</strong> Consolidates multi-importer freight only where principals toggle explicit sharing consent before the 10:00 AM PST cutoff.</li>
          <li><strong>Floor-Verified Split Pools:</strong> Importers propose splits; warehouse floor approves physical readiness; buyers see anonymized counts only.</li>
        </ul>
      </div>
      <div class="card">
        <h3 class="sub-h" style="color:${SPINE};">Tax &amp; Legal Firewall</h3>
        <ul class="clean" style="font-size:8.3pt;">
          <li><strong>Zero Rip-and-Replace:</strong> 90-day read-only pilot beside your existing WMS via ASC X12 944/945.</li>
          <li><strong>Four-Rail Unbundled Settlement:</strong> Warehouse storage &amp; split fees stay on your WR#/DO# statement — never bundled onto AUCTUM SaaS invoices.</li>
          <li><strong>No Title Held:</strong> AUCTUM never takes title to coffee and keeps paid SaaS billing off until April 1, 2027.</li>
          <li><strong>California Tax Note (CDTFA 435.0900):</strong> Convenience storage is untaxed; confirm repacking-labor treatment with a California tax adviser.</li>
        </ul>
      </div>
    </div>

    <div class="card-tint" style="margin-top:12px;display:flex;align-items:center;justify-content:space-between;gap:14px;">
      <div style="flex:1;">
        <p class="kicker" style="color:${SPINE};">90-DAY SHADOW PILOT · ZERO FLOOR DISRUPTION</p>
        <p style="font-size:8.5pt;margin-top:3px;">Inspect the interactive Warehouse Desk at <strong>auctum.coffee/warehouse</strong> or model your site's storage tariff and split margin at <strong>auctum.coffee/pricing#warehouse-partners</strong>. *Illustrative before overhead; run a 5-bag time trial at your site.</p>
      </div>
      <img src="${QR_PRICING}" alt="QR code to AUCTUM Warehouse Partner economics" style="width:76px;height:76px;background:#F1F2EA;padding:4px;border:1px solid rgba(23,35,29,0.18);"/>
    </div>

    <footer class="run-foot">
      <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
      <span>WAREHOUSE ONE-PAGER · EDITION 2027.01</span>
    </footer>
  </section>`;

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>AUCTUM-One-Pager-Warehouse-Partner</title><style>${baseCss()}</style></head><body>${page}</body></html>`;
}

function buildUpdatedGuidesIndexHtml() {
  const pages = [
    `<section class="sheet">
      <div class="spine-multi">
        <span style="background:#315C26;"></span>
        <span style="background:#1A6666;"></span>
        <span style="background:#1A3A6B;"></span>
        <span style="background:#5B3A8B;"></span>
        <span style="background:#7A5C14;"></span>
        <span style="background:#4A3728;"></span>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${sealInlineSvg("#17231D", 44, "idx-1")}
          <div>
            <div class="display" style="font-size:14pt;font-weight:600;letter-spacing:0.12em;">AUCTUM.COFFEE</div>
            <div class="kicker" style="font-size:6.8pt;">MASTER DOCUMENTATION INDEX · COMPLETE DIRECTORY</div>
          </div>
        </div>
        <span class="mono" style="font-size:7.5pt;color:var(--slate);">GUIDES 01–10 + OVERVIEW</span>
      </div>

      <p class="kicker">ONE LEDGER · EVERY DOOR &amp; PARTNER DESK</p>
      <h1 class="display" style="font-size:30pt;margin-top:4px;">AUCTUM User Guides <em>Index</em></h1>
      <p class="deck" style="margin-top:6px;max-width:6.4in;font-size:9.6pt;">
        Ten role-specific manuals plus the four-page Overview Brochure. Every guide is free to read, print, and share across your supply chain at <strong>auctum.coffee/guides</strong>.
      </p>

      <table class="ledger" style="margin-top:12px;">
        <thead>
          <tr>
            <th style="width:9%;">No.</th>
            <th style="width:26%;">Guide Title</th>
            <th style="width:17%;">Persona / Desk</th>
            <th style="width:38%;">Scope &amp; Key Workflows</th>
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
          <tr><td class="mono" style="color:#315C26;"><strong>08</strong></td><td><strong>Collector Partner Guide</strong></td><td>Partner · Collector</td><td>Sunlit field mode, 15-min pairing, 2G inbox, Plot Walk WGS84, Zalo split receipts, Green Grade 2.0.</td><td class="mono">10 pp</td></tr>
          <tr><td class="mono" style="color:#4A3728;"><strong>09</strong></td><td><strong>Steward / Importer Guide</strong></td><td>Door 06 · Steward</td><td>4-Ring Sovereign Shield, Paper Desk 2.0 OCR, Logistics Control Tower, Science Lab &amp; VaR, Sealed Offers.</td><td class="mono">12 pp</td></tr>
          <tr><td class="mono" style="color:#4A3728;"><strong>10</strong></td><td><strong>Warehouse Partner Guide</strong></td><td>Partner · Warehouse</td><td>48-hour release gate, ERH rack monitoring, sample custody, multi-importer waves, 22/25/50 lb splits.</td><td class="mono">6 pp</td></tr>
        </tbody>
      </table>

      <footer class="run-foot">
        <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
        <span>PAGE 01 / 03</span>
      </footer>
    </section>`,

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
          <ul class="clean" style="font-size:8.7pt;">
            <li><strong>Smallholders &amp; Co-ops:</strong> Hand <em>Guide 01 (Farmer / Producer)</em>.</li>
            <li><strong>Buying Stations &amp; Field Collectors:</strong> Hand <em>Guide 08 (Collector Partner)</em> + <em>Collector One-Pager</em>.</li>
            <li><strong>Origin Exporters &amp; Wet/Dry Mills:</strong> Hand <em>Guide 09 (Steward / Importer)</em>.</li>
          </ul>
        </div>
        <div class="card">
          <h3 class="sub-h" style="color:#4A3728;">Ports, Warehouses, Roasting &amp; Retail</h3>
          <ul class="clean" style="font-size:8.7pt;">
            <li><strong>Port Warehouses &amp; 3PL Hubs:</strong> Hand <em>Guide 10 (Warehouse Partner)</em> + <em>Warehouse One-Pager</em>.</li>
            <li><strong>EU / US Green Coffee Importers:</strong> Hand <em>Guide 09 (Steward / Importer)</em> + <em>Steward One-Pager</em>.</li>
            <li><strong>Roasters &amp; Q-Graders:</strong> Hand <em>Guide 02 (Roaster)</em> and <em>Guide 06 (Flavor Foundry)</em>.</li>
            <li><strong>Cafés, Cuppers &amp; Patrons:</strong> Hand <em>Guide 03 (Shop)</em>, <em>Guide 04 (Cupper)</em>, or <em>Guide 07 (Patron)</em>.</li>
          </ul>
        </div>
      </div>

      <div class="card-tint" style="margin-top:12px;">
        <h3 class="sub-h">Evidence Badge Standard Across All Ten Guides</h3>
        <p style="font-size:8.6pt;">Every figure in the AUCTUM guide library is explicitly tagged so readers never mistake an illustrative example for a live screenshot or financial projection:</p>
        <div class="grid-2" style="margin-top:6px;">
          <div>
            <p style="font-size:8.5pt;">${badgeHtml("SCREENSHOT")} — Real software capture from the running <code>AUCTUM.COFFEE</code> web app.</p>
            <p style="font-size:8.5pt;">${badgeHtml("DIAGRAM")} — System flow, Ring 1–4 boundary, or protocol schematic.</p>
          </div>
          <div>
            <p style="font-size:8.5pt;">${badgeHtml("EXAMPLE")} — Sample arithmetic showing fee splits, landed cost, or grading formulas.</p>
            <p style="font-size:8.5pt;">${badgeHtml("PLATE")} — Archival photography from origin, cupping tables, and roasting cellars.</p>
          </div>
        </div>
      </div>

      <div class="card" style="margin-top:12px;">
        <h3 class="sub-h">Summary Pricing Reference (Verified from Platform Catalog)</h3>
        <table class="ledger" style="margin-top:4px;">
          <thead><tr><th>Role / Desk</th><th>Plan Ladder</th><th>Notes</th></tr></thead>
          <tbody>
            <tr><td><strong>Farmer &amp; Collector</strong></td><td class="mono">$0 · Free forever</td><td>Floor payments and origin intake are never paywalled.</td></tr>
            <tr><td><strong>Warehouse Partner</strong></td><td class="mono">$0 Basic · Pre-funded splits</td><td>Read-only shadow WMS pilot; split handling stays on warehouse statement.</td></tr>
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
        Download every PDF edition directly from AUCTUM.COFFEE or write to the registry for translated workshop packets.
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
          <p class="kicker">SCAN FOR ALL TEN PDF GUIDES</p>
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
  // 1. Render badge-warehouse-partner.png from SVG
  const svg = readFileSync(join(REPO_ROOT, "public", "brand", "badge-warehouse-partner.svg"), "utf8");
  const page = await browser.newPage({ viewport: { width: 840, height: 224 } });
  await page.setContent(`<!doctype html><html><body style="margin:0;padding:0;background:transparent;">${svg}</body></html>`);
  await page.screenshot({ path: join(REPO_ROOT, "public", "brand", "badge-warehouse-partner.png"), omitBackground: true });
  await page.close();

  // 2. Render Guide 10 (Warehouse Partner Manual)
  const warehouseOut = join(DELIVERABLES_DIR, "AUCTUM-Guide-10-Warehouse-Partner.pdf");
  await renderHtmlToPdf(browser, buildWarehouseGuideHtml(), warehouseOut, { format: "Letter" });
  copyFileSync(warehouseOut, join(REPO_ROOT, "public", "guides", "warehouse.pdf"));

  // 3. Render Warehouse Partner One-Pager
  const onePagerOut = join(DELIVERABLES_DIR, "AUCTUM-One-Pager-Warehouse-Partner.pdf");
  await renderHtmlToPdf(browser, buildWarehouseOnePagerHtml(), onePagerOut, { format: "Letter" });
  copyFileSync(onePagerOut, join(REPO_ROOT, "public", "guides", "one-pager-warehouse.pdf"));

  // 4. Refresh Master User Guides Index (Guides 01–10, zero pre-launch "NEW" tags)
  const indexOut = join(DELIVERABLES_DIR, "AUCTUM-User-Guides-Index.pdf");
  await renderHtmlToPdf(browser, buildUpdatedGuidesIndexHtml(), indexOut, { format: "Letter" });
  copyFileSync(indexOut, join(REPO_ROOT, "public", "guides", "user-guides-index.pdf"));

  console.log("Compiled badge-warehouse-partner.png, warehouse.pdf (Guide 10), one-pager-warehouse.pdf, and updated user-guides-index.pdf.");
} finally {
  await browser.close();
}
