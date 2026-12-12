#!/usr/bin/env node
/**
 * Builds the complete ready-to-publish All-Persona Social Media Campaign Pack
 * matching the exact AUCTUM.COFFEE archival burlap/ledger visual system:
 *   1. social-01-hero-portrait-1080x1350.png   (All 6 Doors + Collector Hero)
 *   2. social-02-carousel-slide-01..05.png     (5-Slide All-Persona Carousel, 1080x1350)
 *   3. social-03-linkedin-landscape-1200x627.png (LinkedIn Executive Card)
 *   4. social-04-story-scene-01..03.png        (3-Scene Vertical Story / Reel Deck, 1080x1920)
 *   5. AUCTUM-All-Persona-Social-Campaign-Deck.pdf (Combined visual campaign book)
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import {
  DELIVERABLES_DIR,
  PUBLIC_DIR,
  qrSvgDataUri,
  sealInlineSvg,
  toDataUri,
} from "./lib/editorial-kit.mjs";

const SOCIAL_DIR = join(DELIVERABLES_DIR, "social-campaign");
mkdirSync(SOCIAL_DIR, { recursive: true });

const plate = (name) => toDataUri(join(PUBLIC_DIR, name));
const QR_GUIDES = await qrSvgDataUri("https://auctum.coffee/guides", { dark: "#17231D", light: "#F1F2EA" });

const FONT_HEAD = `
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;500;600;700&family=Fraunces:ital,opsz,wght@0,9..144,400..700;1,9..144,400..700&family=IBM+Plex+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; font-family: 'Archivo', sans-serif; color: #17231D; background: #F1F2EA; -webkit-font-smoothing: antialiased; }
    .display { font-family: 'Fraunces', Georgia, serif; font-weight: 500; letter-spacing: -0.02em; line-height: 1.04; margin: 0; }
    .display em { color: #8C2F22; font-style: italic; }
    .dark .display em { color: #E29482; }
    .mono { font-family: 'IBM Plex Mono', monospace; }
    .kicker { font-family: 'IBM Plex Mono', monospace; font-size: 17px; font-weight: 600; letter-spacing: 0.16em; text-transform: uppercase; color: #536056; margin: 0; }
    .dark .kicker { color: #A7B3A9; }
    .spine6 { position: absolute; left: 0; top: 0; bottom: 0; width: 18px; display: flex; flex-direction: column; }
    .spine6 > span { flex: 1; }
    .spine1 { position: absolute; left: 0; top: 0; bottom: 0; width: 18px; }
  </style>
`;

const SPINE6 = `<div class="spine6">
  <span style="background:#315C26;"></span>
  <span style="background:#1A6666;"></span>
  <span style="background:#1A3A6B;"></span>
  <span style="background:#5B3A8B;"></span>
  <span style="background:#7A5C14;"></span>
  <span style="background:#4A3728;"></span>
</div>`;

function wrap(w, h, inner, dark = false) {
  return `<!doctype html><html><head><meta charset="utf-8">${FONT_HEAD}</head>
  <body class="${dark ? "dark" : ""}" style="width:${w}px;height:${h}px;overflow:hidden;position:relative;background:${dark ? "#17231D" : "#F1F2EA"};color:${dark ? "#F1F2EA" : "#17231D"};">
    ${inner}
  </body></html>`;
}

const ASSETS = [
  // 1. HERO PORTRAIT 1080x1350
  {
    file: "social-01-hero-portrait-1080x1350.png",
    w: 1080,
    h: 1350,
    html: wrap(
      1080,
      1350,
      `${SPINE6}
      <div style="padding:56px 64px 0 76px;height:100%;display:flex;flex-direction:column;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1.5px solid rgba(23,35,29,0.2);padding-bottom:22px;">
          <div style="display:flex;align-items:center;gap:18px;">
            ${sealInlineSvg("#17231D", 72, "s1")}
            <div>
              <div class="display" style="font-size:28px;font-weight:600;letter-spacing:0.12em;">AUCTUM.COFFEE</div>
              <div class="mono" style="font-size:13px;letter-spacing:0.2em;color:#536056;margin-top:4px;">VERIFIED, FROM ORIGIN</div>
            </div>
          </div>
          <div class="mono" style="font-size:15px;letter-spacing:0.16em;color:#8C2F22;font-weight:600;">SIX DOORS · ONE LEDGER</div>
        </div>

        <h1 class="display" style="font-size:74px;margin-top:34px;">One ledger from farm gate to <em>morning cup</em>.</h1>
        <p style="font-size:24px;line-height:1.42;color:#1F2E33;margin:20px 0 28px 0;max-width:860px;">
          Farmers, field collectors, importers, roasters, cafés, cuppers, and patrons writing one cryptographic coffee record together.
        </p>

        <div style="border:1.5px solid rgba(23,35,29,0.22);background:#FFFFFF;padding:14px;">
          <img src="${plate("plate-hero-sacks.png")}" style="width:100%;height:495px;object-fit:cover;display:block;"/>
          <div class="mono" style="display:flex;justify-content:space-between;font-size:13px;letter-spacing:0.14em;color:#536056;margin-top:10px;">
            <span>PLATE — VERIFIED EXPORT LOTS · ORIGIN TO PORT TO BAR</span>
            <span>AUCTUM.COFFEE</span>
          </div>
        </div>

        <div style="margin-top:auto;margin-left:-76px;margin-right:-64px;background:#17231D;color:#F1F2EA;padding:28px 64px 28px 76px;display:flex;justify-content:space-between;align-items:center;">
          <div>
            <div class="mono" style="font-size:14px;letter-spacing:0.16em;color:#D5DAC6;">FARMERS &amp; COLLECTORS FREE FOREVER ($0) · DOOR 06 BILLING OFF UNTIL APR 1, 2027</div>
            <div class="mono" style="font-size:18px;letter-spacing:0.12em;color:#F1F2EA;margin-top:6px;font-weight:600;">AUCTUM.COFFEE/GUIDES · marcus@auctum.coffee</div>
          </div>
          ${sealInlineSvg("#F1F2EA", 56, "s1b")}
        </div>
      </div>`
    ),
  },

  // 2. CAROUSEL SLIDE 1 (Cover)
  {
    file: "social-02-carousel-slide-01-cover.png",
    w: 1080,
    h: 1350,
    html: wrap(
      1080,
      1350,
      `${SPINE6}
      <div style="padding:58px 64px 52px 76px;height:100%;display:flex;flex-direction:column;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div class="mono" style="font-size:16px;font-weight:600;letter-spacing:0.18em;">AUCTUM.COFFEE</div>
          <div class="mono" style="font-size:15px;color:#536056;letter-spacing:0.16em;">SLIDE 01 / 05</div>
        </div>
        <hr style="border:0;border-top:1.5px solid rgba(23,35,29,0.2);margin:20px 0 36px 0;"/>
        <p class="kicker">THE ARCHITECTURE OF COFFEE TRUST</p>
        <h1 class="display" style="font-size:78px;margin-top:16px;">Six hands touch every lot. One ledger <em>verifies</em> all six.</h1>
        <p style="font-size:25px;line-height:1.45;color:#1F2E33;margin-top:24px;">
          Verification is a procedure, not a promise. Swipe through every door on AUCTUM.COFFEE — from 2G highland scales to morning espresso bars.
        </p>
        <div style="margin-top:34px;border:1.5px solid rgba(23,35,29,0.22);background:#FFFFFF;padding:12px;">
          <img src="${plate("plate-ledger-closeup.png")}" style="width:100%;height:420px;object-fit:cover;display:block;"/>
        </div>
        <div style="margin-top:auto;display:flex;justify-content:space-between;align-items:center;padding-top:24px;border-top:1.5px solid rgba(23,35,29,0.2);">
          <span class="mono" style="font-size:16px;color:#536056;letter-spacing:0.14em;">ALL SIX DOORS + COLLECTOR PARTNER</span>
          <span class="mono" style="font-size:18px;font-weight:600;color:#8C2F22;letter-spacing:0.14em;">SWIPE →</span>
        </div>
      </div>`
    ),
  },

  // 3. CAROUSEL SLIDE 2 (Door 01 Farmer & Collector)
  {
    file: "social-02-carousel-slide-02-farmer-collector.png",
    w: 1080,
    h: 1350,
    html: wrap(
      1080,
      1350,
      `<div class="spine1" style="background:#315C26;"></div>
      <div style="padding:58px 64px 52px 76px;height:100%;display:flex;flex-direction:column;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span class="mono" style="font-size:16px;font-weight:600;color:#315C26;letter-spacing:0.16em;">DOOR 01 · FARMER &amp; COLLECTOR DESK</span>
          <span class="mono" style="font-size:15px;color:#536056;">SLIDE 02 / 05</span>
        </div>
        <hr style="border:0;border-top:1.5px solid #315C26;margin:18px 0 30px 0;"/>
        <h2 class="display" style="font-size:66px;">Built for midday sun, 2G signal, and <em>honest</em> receipts.</h2>
        <div style="margin-top:24px;border:1.5px solid rgba(23,35,29,0.2);background:#FFFFFF;padding:12px;">
          <img src="${plate("plate-drying-beds.png")}" style="width:100%;height:340px;object-fit:cover;display:block;"/>
        </div>
        <div style="display:grid;grid-template-columns:1fr;gap:14px;margin-top:24px;">
          <div style="background:#FFFFFF;border:1px solid rgba(23,35,29,0.18);border-left:6px solid #315C26;padding:18px 22px;">
            <div class="mono" style="font-size:15px;font-weight:600;color:#315C26;">01 · PLOT WALK (WGS84 6-DECIMAL)</div>
            <div style="font-size:20px;margin-top:6px;">Walk boundaries clockwise and catch neighbor overlap on site.</div>
          </div>
          <div style="background:#FFFFFF;border:1px solid rgba(23,35,29,0.18);border-left:6px solid #315C26;padding:18px 22px;">
            <div class="mono" style="font-size:15px;font-weight:600;color:#315C26;">02 · BILINGUAL ZALO SPLIT RECEIPTS</div>
            <div style="font-size:20px;margin-top:6px;">Separate coffee proceeds from fertilizer advances (&ge; 80% farmer share) with local PII redaction.</div>
          </div>
          <div style="background:#FFFFFF;border:1px solid rgba(23,35,29,0.18);border-left:6px solid #315C26;padding:18px 22px;">
            <div class="mono" style="font-size:15px;font-weight:600;color:#315C26;">03 · GREEN GRADE CAMERA 2.0 &amp; 2G OUTBOX</div>
            <div style="font-size:20px;margin-top:6px;">Dual-sided 350g sample grading with SHA-256 offline replay.</div>
          </div>
        </div>
        <div style="margin-top:auto;display:flex;justify-content:space-between;align-items:center;padding-top:20px;border-top:1px solid rgba(23,35,29,0.18);">
          <span class="mono" style="font-size:17px;font-weight:600;color:#315C26;">$0 · FREE FOREVER FOR FARMERS &amp; COLLECTORS</span>
          <span class="mono" style="font-size:16px;color:#536056;">auctum.coffee/collector</span>
        </div>
      </div>`
    ),
  },

  // 4. CAROUSEL SLIDE 3 (Door 06 Steward / Importer)
  {
    file: "social-02-carousel-slide-03-steward.png",
    w: 1080,
    h: 1350,
    html: wrap(
      1080,
      1350,
      `<div class="spine1" style="background:#4A3728;"></div>
      <div style="padding:58px 64px 52px 76px;height:100%;display:flex;flex-direction:column;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span class="mono" style="font-size:16px;font-weight:600;color:#4A3728;letter-spacing:0.16em;">DOOR 06 · THE STEWARD (IMPORTER &amp; EXPORTER)</span>
          <span class="mono" style="font-size:15px;color:#536056;">SLIDE 03 / 05</span>
        </div>
        <hr style="border:0;border-top:1.5px solid #4A3728;margin:18px 0 30px 0;"/>
        <h2 class="display" style="font-size:66px;">EUDR proof without <em>exposing</em> your farm book.</h2>
        <p style="font-size:23px;line-height:1.45;color:#1F2E33;margin-top:18px;">
          Our 4-Ring Sovereign Shield separates cryptographic compliance from commercial relationship equity.
        </p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:24px;">
          <div style="background:#FFFFFF;border:1.5px solid #4A3728;padding:24px;">
            <div class="mono" style="font-size:14px;font-weight:600;color:#4A3728;">PAPER DESK 2.0 OCR</div>
            <div style="font-size:20px;margin-top:8px;line-height:1.4;">ISO 6346 container check digits, seal matching, mass balance &amp; OTA compliance.</div>
          </div>
          <div style="background:#FFFFFF;border:1.5px solid #4A3728;padding:24px;">
            <div class="mono" style="font-size:14px;font-weight:600;color:#4A3728;">LOGISTICS CONTROL TOWER</div>
            <div style="font-size:20px;margin-top:8px;line-height:1.4;">Incoterms 2020 landed cost, Demurrage Guard, 2026 EU ETS carbon &amp; UCP 600 checks.</div>
          </div>
          <div style="background:#FFFFFF;border:1.5px solid #4A3728;padding:24px;">
            <div class="mono" style="font-size:14px;font-weight:600;color:#4A3728;">SCIENCE LAB &amp; VAR</div>
            <div style="font-size:20px;margin-top:8px;line-height:1.4;">GAB ShelfLife moisture equilibrium, SpecLab FT-NIR, Canopy Watch SAR &amp; Margin Shield.</div>
          </div>
          <div style="background:#17231D;color:#F1F2EA;padding:24px;">
            <div class="mono" style="font-size:14px;font-weight:600;color:#D5DAC6;">ZERO-PII SEALED OFFERS</div>
            <div style="font-size:20px;margin-top:8px;line-height:1.4;">Per-buyer Ed25519 disclosure grants prove compliance with Farmer Name OFF by default.</div>
          </div>
        </div>
        <div style="background:#D5DAC6;border:1px solid rgba(23,35,29,0.2);padding:20px 24px;margin-top:24px;">
          <div class="mono" style="font-size:15px;font-weight:600;color:#17231D;">DOOR 06 PRICING: EXPORTER $499 · IMPORT HOUSE $1,499 · MASTERNEX $2,000 / MO</div>
          <div style="font-size:19px;margin-top:6px;color:#1F2E33;">Billing off until April 1, 2027 (M4) · 1.25% founding trade fee.</div>
        </div>
        <div style="margin-top:auto;display:flex;justify-content:space-between;align-items:center;padding-top:20px;border-top:1px solid rgba(23,35,29,0.18);">
          <span class="mono" style="font-size:16px;font-weight:600;color:#4A3728;">TENANT RLS · PASSKEY STEP-UP</span>
          <span class="mono" style="font-size:16px;color:#536056;">auctum.coffee/steward</span>
        </div>
      </div>`
    ),
  },

  // 5. CAROUSEL SLIDE 4 (Doors 02 & 03 Roaster, Foundry & Café)
  {
    file: "social-02-carousel-slide-04-roaster-shop.png",
    w: 1080,
    h: 1350,
    html: wrap(
      1080,
      1350,
      `<div class="spine6"><span style="background:#1A6666;"></span><span style="background:#1A3A6B;"></span></div>
      <div style="padding:58px 64px 52px 76px;height:100%;display:flex;flex-direction:column;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span class="mono" style="font-size:16px;font-weight:600;color:#1A6666;letter-spacing:0.16em;">DOORS 02 &amp; 03 · ROASTER, FOUNDRY &amp; CAFÉ</span>
          <span class="mono" style="font-size:15px;color:#536056;">SLIDE 04 / 05</span>
        </div>
        <hr style="border:0;border-top:1.5px solid #1A6666;margin:18px 0 30px 0;"/>
        <h2 class="display" style="font-size:66px;">From green intake QC to every <em>cup on bar</em>.</h2>
        <div style="margin-top:24px;border:1.5px solid rgba(23,35,29,0.2);background:#FFFFFF;padding:12px;">
          <img src="${plate("plate-cupping-table.png")}" style="width:100%;height:345px;object-fit:cover;display:block;"/>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:24px;">
          <div style="background:#FFFFFF;border:1px solid rgba(23,35,29,0.2);border-top:6px solid #1A6666;padding:24px;">
            <div class="mono" style="font-size:15px;font-weight:600;color:#1A6666;">DOOR 02 · ROASTER &amp; FOUNDRY</div>
            <div style="font-size:21px;font-weight:600;margin-top:10px;">$79 / $199 / $399 per mo</div>
            <p style="font-size:19px;line-height:1.45;color:#1F2E33;margin-top:10px;">Lot verification, Artisan recipe versioning, EUDR DDS import, wholesale CRM, and Flavor Foundry De Novo lots. Founding-50 Business: $99.50/mo locked 24 mo.</p>
          </div>
          <div style="background:#FFFFFF;border:1px solid rgba(23,35,29,0.2);border-top:6px solid #1A3A6B;padding:24px;">
            <div class="mono" style="font-size:15px;font-weight:600;color:#1A3A6B;">DOOR 03 · CAFÉ / SHOP / BAR</div>
            <div style="font-size:21px;font-weight:600;margin-top:10px;">$69 / $179 / $349 per loc/mo</div>
            <p style="font-size:19px;line-height:1.45;color:#1F2E33;margin-top:10px;">POS &amp; inventory, recipe costing, QR story ledgers, loyalty punch cards, and EUDR transparency badges. Founding-50 Business: $89.50/loc/mo locked 24 mo.</p>
          </div>
        </div>
        <div style="margin-top:auto;display:flex;justify-content:space-between;align-items:center;padding-top:20px;border-top:1px solid rgba(23,35,29,0.18);">
          <span class="mono" style="font-size:16px;color:#1A3A6B;font-weight:600;">MARKETING STUDIO INCLUDED FREE FOR FARMERS, ROASTERS &amp; SHOPS</span>
          <span class="mono" style="font-size:16px;color:#536056;">auctum.coffee/pricing</span>
        </div>
      </div>`
    ),
  },

  // 6. CAROUSEL SLIDE 5 (Doors 04 & 05 Cupper & Patron — Dark Ink CTA)
  {
    file: "social-02-carousel-slide-05-cupper-patron-cta.png",
    w: 1080,
    h: 1350,
    html: wrap(
      1080,
      1350,
      `<div class="spine6"><span style="background:#5B3A8B;"></span><span style="background:#7A5C14;"></span></div>
      <div style="padding:58px 64px 52px 76px;height:100%;display:flex;flex-direction:column;">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span class="mono" style="font-size:16px;font-weight:600;color:#D5DAC6;letter-spacing:0.16em;">DOORS 04 &amp; 05 · CUPPER &amp; PATRON</span>
          <span class="mono" style="font-size:15px;color:#A7B3A9;">SLIDE 05 / 05</span>
        </div>
        <hr style="border:0;border-top:1px solid rgba(241,242,234,0.22);margin:18px 0 32px 0;"/>
        <h2 class="display" style="font-size:70px;color:#F1F2EA;">Scan the bag. Read the <em>procedure</em>.</h2>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:34px;">
          <div style="background:rgba(241,242,234,0.06);border:1px solid rgba(241,242,234,0.2);border-top:5px solid #9B78C9;padding:26px;">
            <div class="mono" style="font-size:15px;color:#D5DAC6;">DOOR 04 · CUPPER / MEMBER</div>
            <div style="font-size:24px;font-weight:600;margin-top:10px;color:#F1F2EA;">$0 Free · Cupper Pro $19/mo</div>
            <p style="font-size:19px;line-height:1.45;color:#D5DAC6;margin-top:10px;">Scan-to-story, Table Kit score cards, and free Learn certifications (Tier 1 &amp; Tier 2) with optional monthly sample boxes.</p>
          </div>
          <div style="background:rgba(241,242,234,0.06);border:1px solid rgba(241,242,234,0.2);border-top:5px solid #C9A24B;padding:26px;">
            <div class="mono" style="font-size:15px;color:#D5DAC6;">DOOR 05 · PATRON</div>
            <div style="font-size:24px;font-weight:600;margin-top:10px;color:#F1F2EA;">By Application</div>
            <p style="font-size:19px;line-height:1.45;color:#D5DAC6;margin-top:10px;">Commission a Flavor Foundry lot directly with origin producers, follow every milestone, and receive the provenance dossier.</p>
          </div>
        </div>

        <div style="margin-top:36px;background:#F1F2EA;color:#17231D;padding:34px;display:flex;justify-content:space-between;align-items:center;gap:28px;">
          <div>
            <div style="display:flex;align-items:center;gap:14px;">
              ${sealInlineSvg("#17231D", 62, "c5")}
              <div class="display" style="font-size:32px;font-weight:600;letter-spacing:0.1em;">AUCTUM.COFFEE</div>
            </div>
            <div style="font-size:22px;margin-top:14px;color:#1F2E33;">Read all nine free PDF user guides today.</div>
            <div class="mono" style="font-size:18px;font-weight:600;color:#8C2F22;margin-top:10px;">AUCTUM.COFFEE/GUIDES · marcus@auctum.coffee</div>
          </div>
          <img src="${QR_GUIDES}" style="width:155px;height:155px;border:1px solid rgba(23,35,29,0.2);padding:6px;background:#FFFFFF;flex-shrink:0;"/>
        </div>

        <div style="margin-top:auto;padding-top:20px;border-top:1px solid rgba(241,242,234,0.2);display:flex;justify-content:space-between;font-family:'IBM Plex Mono',monospace;font-size:13px;color:#A7B3A9;">
          <span>© 2026 AUCTUM.COFFEE · AUCTUM Inc. · Engineered by ODASI Technologies Inc.</span>
          <span>VERIFIED, FROM ORIGIN</span>
        </div>
      </div>`,
      true
    ),
  },

  // 7. LINKEDIN LANDSCAPE 1200x627
  {
    file: "social-03-linkedin-landscape-1200x627.png",
    w: 1200,
    h: 627,
    html: wrap(
      1200,
      627,
      `${SPINE6}
      <div style="display:grid;grid-template-columns:1.38fr 0.92fr;height:100%;">
        <div style="padding:40px 44px 36px 56px;display:flex;flex-direction:column;">
          <div style="display:flex;align-items:center;gap:14px;">
            ${sealInlineSvg("#17231D", 54, "li1")}
            <div>
              <div class="display" style="font-size:22px;font-weight:600;letter-spacing:0.12em;">AUCTUM.COFFEE</div>
              <div class="mono" style="font-size:11px;letter-spacing:0.18em;color:#536056;">SIX DOORS · ONE VERIFIED LEDGER</div>
            </div>
          </div>
          <h1 class="display" style="font-size:48px;margin-top:26px;">Verification is a <em>procedure</em>, not a promise.</h1>
          <p style="font-size:18px;line-height:1.48;color:#1F2E33;margin-top:16px;">
            Connecting $0 origin Collector Desks, Door 06 Steward Importer vaults (4-Ring Privacy, Logistics Control Tower, Science Lab &amp; VaR), Roasters, Cafés, Cuppers, and Patrons in one architecture.
          </p>
          <div style="margin-top:auto;padding-top:18px;border-top:1.5px solid rgba(23,35,29,0.2);display:flex;justify-content:space-between;align-items:center;">
            <span class="mono" style="font-size:13px;font-weight:600;color:#8C2F22;">DOOR 06 BILLING OFF UNTIL APR 1, 2027</span>
            <span class="mono" style="font-size:13px;color:#17231D;">auctum.coffee/guides · marcus@auctum.coffee</span>
          </div>
        </div>
        <div style="background:#17231D;padding:34px;display:flex;flex-direction:column;justify-content:space-between;">
          <div style="border:1px solid rgba(241,242,234,0.25);padding:10px;background:rgba(241,242,234,0.05);">
            <img src="${plate("plate-hero-sacks.png")}" style="width:100%;height:390px;object-fit:cover;display:block;"/>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;">
            <div class="mono" style="font-size:12px;letter-spacing:0.15em;color:#D5DAC6;">AUCTUM — THE TRUST ENGINE COMPANY</div>
            <div class="mono" style="font-size:12px;color:#A7B3A9;">ODASI TECHNOLOGIES INC.</div>
          </div>
        </div>
      </div>`
    ),
  },

  // 8-10. 3-SCENE VERTICAL STORY / REEL DECK (1080x1920)
  {
    file: "social-04-story-scene-01-origin.png",
    w: 1080,
    h: 1920,
    html: wrap(
      1080,
      1920,
      `<div class="spine1" style="background:#315C26;"></div>
      <div style="padding:120px 68px 110px 84px;height:100%;display:flex;flex-direction:column;">
        <div class="mono" style="font-size:18px;font-weight:600;color:#315C26;letter-spacing:0.18em;">SCENE 01 / 03 · ORIGIN CORRIDOR · $0 FOREVER</div>
        <h1 class="display" style="font-size:84px;margin-top:26px;">Every plot walked. Every receipt <em>split cleanly</em>.</h1>
        <p style="font-size:28px;line-height:1.45;color:#1F2E33;margin-top:28px;">
          Farmers and field collectors capture WGS84 polygons, bilingual Zalo split receipts, and dual-sided 350g green grades on 2G — free forever.
        </p>
        <div style="margin-top:46px;border:2px solid rgba(23,35,29,0.22);background:#FFFFFF;padding:16px;">
          <img src="${plate("plate-drying-beds.png")}" style="width:100%;height:780px;object-fit:cover;display:block;"/>
          <div class="mono" style="font-size:15px;color:#536056;margin-top:12px;letter-spacing:0.14em;">PLATE — DOOR 01 FARMER &amp; COLLECTOR PARTNER DESK</div>
        </div>
        <div style="margin-top:auto;display:flex;justify-content:space-between;align-items:center;border-top:1.5px solid rgba(23,35,29,0.2);padding-top:24px;">
          <span class="mono" style="font-size:18px;font-weight:600;">AUCTUM.COFFEE/COLLECTOR</span>
          <span class="mono" style="font-size:16px;color:#315C26;">RING 4 LOCAL PRIVACY</span>
        </div>
      </div>`
    ),
  },
  {
    file: "social-04-story-scene-02-steward-craft.png",
    w: 1080,
    h: 1920,
    html: wrap(
      1080,
      1920,
      `<div class="spine6"><span style="background:#4A3728;"></span><span style="background:#1A6666;"></span><span style="background:#1A3A6B;"></span></div>
      <div style="padding:120px 68px 110px 84px;height:100%;display:flex;flex-direction:column;">
        <div class="mono" style="font-size:18px;font-weight:600;color:#4A3728;letter-spacing:0.18em;">SCENE 02 / 03 · STEWARD, ROASTER &amp; CAFÉ</div>
        <h1 class="display" style="font-size:84px;margin-top:26px;">Protected farm rosters. <em>Verified</em> containers and roasts.</h1>
        <p style="font-size:28px;line-height:1.45;color:#1F2E33;margin-top:28px;">
          Door 06 Stewards run ISO 6346 OCR, Logistics Control Tower, and GAB ShelfLife science — issuing Zero-PII Ed25519 offers to roasters and cafés.
        </p>
        <div style="margin-top:46px;border:2px solid rgba(23,35,29,0.22);background:#FFFFFF;padding:16px;">
          <img src="${plate("plate-cupping-table.png")}" style="width:100%;height:780px;object-fit:cover;display:block;"/>
          <div class="mono" style="font-size:15px;color:#536056;margin-top:12px;letter-spacing:0.14em;">PLATE — DOORS 06, 02 &amp; 03 · VERIFIED CUSTODY</div>
        </div>
        <div style="margin-top:auto;display:flex;justify-content:space-between;align-items:center;border-top:1.5px solid rgba(23,35,29,0.2);padding-top:24px;">
          <span class="mono" style="font-size:18px;font-weight:600;">AUCTUM.COFFEE/STEWARD</span>
          <span class="mono" style="font-size:16px;color:#4A3728;">4-RING SOVEREIGN SHIELD</span>
        </div>
      </div>`
    ),
  },
  {
    file: "social-04-story-scene-03-endcard.png",
    w: 1080,
    h: 1920,
    html: wrap(
      1080,
      1920,
      `${SPINE6}
      <div style="padding:140px 72px 120px 88px;height:100%;display:flex;flex-direction:column;justify-content:space-between;align-items:center;text-align:center;">
        <div class="mono" style="font-size:18px;letter-spacing:0.2em;color:#A7B3A9;">SCENE 03 / 03 · ALL SIX DOORS</div>
        <div style="display:flex;flex-direction:column;align-items:center;">
          ${sealInlineSvg("#F1F2EA", 210, "end3")}
          <hr style="border:0;border-top:2px solid #8C2F22;width:280px;margin:46px 0 36px 0;"/>
          <div class="display" style="font-size:66px;font-weight:600;letter-spacing:0.12em;color:#F1F2EA;">AUCTUM.COFFEE</div>
          <div class="mono" style="font-size:20px;letter-spacing:0.24em;color:#D5DAC6;margin-top:18px;">VERIFIED, FROM ORIGIN</div>
          <p class="display" style="font-size:44px;color:#F1F2EA;margin-top:46px;max-width:780px;line-height:1.2;">
            One ledger. Six doors. <em>Verification is a procedure, not a promise.</em>
          </p>
        </div>
        <div style="background:#F1F2EA;color:#17231D;padding:30px 44px;width:100%;display:flex;justify-content:space-between;align-items:center;">
          <div style="text-align:left;">
            <div class="mono" style="font-size:20px;font-weight:600;color:#8C2F22;">AUCTUM.COFFEE/GUIDES</div>
            <div class="mono" style="font-size:17px;color:#17231D;margin-top:8px;">marcus@auctum.coffee</div>
            <div class="mono" style="font-size:13px;color:#536056;margin-top:8px;">AUCTUM Inc. · Engineered by ODASI Technologies Inc.</div>
          </div>
          <img src="${QR_GUIDES}" style="width:140px;height:140px;padding:6px;background:#FFFFFF;border:1px solid rgba(23,35,29,0.2);"/>
        </div>
      </div>`,
      true
    ),
  },
];

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-setuid-sandbox"],
});

try {
  for (const a of ASSETS) {
    const page = await browser.newPage({ viewport: { width: a.w, height: a.h }, deviceScaleFactor: 1 });
    await page.setContent(a.html, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(200);
    await page.screenshot({ path: join(SOCIAL_DIR, a.file) });
    await page.close();
  }
  console.log(`Rendered ${ASSETS.length} All-Persona Social Campaign PNGs in ${SOCIAL_DIR}`);
} finally {
  await browser.close();
}
