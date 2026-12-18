#!/usr/bin/env node
/**
 * Captures live, real-UI screenshots of /collector (CollectorDesk.tsx) and
 * /steward (StewardDesk.tsx) from the running Vite app for AUCTUM User Guides 08 & 09.
 */
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";

const ROOT = resolve(process.cwd());
const OUT_DIR = join(resolve(process.env.AUCTUM_SCRATCH_DIR ?? join(ROOT, ".collateral-build")), "screenshots");
mkdirSync(OUT_DIR, { recursive: true });

const PORT = 4179;
const BASE_URL = `http://127.0.0.1:${PORT}`;

async function waitForServer(url, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Server at ${url} did not become ready within ${timeoutMs}ms`);
}

const vite = spawn("npx", ["vite", "--port", String(PORT), "--host", "127.0.0.1", "--strictPort"], {
  cwd: ROOT,
  stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, BROWSER: "none" },
});

try {
  await waitForServer(BASE_URL);
  const browser = await chromium.launch({
    executablePath: "/usr/bin/google-chrome",
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  try {
    const context = await browser.newContext({ viewport: { width: 1360, height: 920 }, deviceScaleFactor: 2 });
    const page = await context.newPage();

    // 1. Collector Desk — Desktop + Mobile
    await page.goto(`${BASE_URL}/collector`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("h1", { state: "visible", timeout: 15000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: join(OUT_DIR, "collector-overview-zalo.png"), fullPage: false });

    // Click Plot Walk tab
    const plotTab = page.locator("button", { hasText: /PLOT WALK/i }).first();
    if (await plotTab.count()) {
      await plotTab.click();
      await page.waitForTimeout(600);
      await page.screenshot({ path: join(OUT_DIR, "collector-plot-walk.png"), fullPage: false });
    }

    // Click Green Grade tab
    const gradeTab = page.locator("button", { hasText: /GREEN GRADE/i }).first();
    if (await gradeTab.count()) {
      await gradeTab.click();
      await page.waitForTimeout(600);
      await page.screenshot({ path: join(OUT_DIR, "collector-green-grade.png"), fullPage: false });
    }

    // Mobile sunlit field capture
    const mobContext = await browser.newContext({ viewport: { width: 430, height: 860 }, deviceScaleFactor: 2 });
    const mobPage = await mobContext.newPage();
    await mobPage.goto(`${BASE_URL}/collector`, { waitUntil: "domcontentloaded" });
    await mobPage.waitForSelector("h1", { state: "visible", timeout: 15000 });
    await mobPage.evaluate(() => document.fonts.ready);
    await mobPage.waitForTimeout(1000);
    await mobPage.screenshot({ path: join(OUT_DIR, "collector-mobile-field.png"), fullPage: false });
    await mobContext.close();

    // 2. Steward Desk — All 7 Tabs
    await page.goto(`${BASE_URL}/steward`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("h1", { state: "visible", timeout: 15000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: join(OUT_DIR, "steward-tab1-queue.png"), fullPage: false });

    const stewardTabs = [
      { label: "SEAL & LOGISTICS OCR", file: "steward-tab2-seal-ocr.png" },
      { label: "LOGISTICS CONTROL TOWER", file: "steward-tab3-logistics-tower.png" },
      { label: "SCIENCE LAB & VAR", file: "steward-tab4-science-lab.png" },
      { label: "PASS-THROUGH & COLLECTORS", file: "steward-tab5-passthrough.png" },
      { label: "SEALED OFFER & FORECAST", file: "steward-tab6-sealed-offer.png" },
      { label: "COMMERCIAL & BOUNDARIES", file: "steward-tab7-commercial.png" },
    ];

    for (const t of stewardTabs) {
      const btn = page.locator("button", { hasText: t.label }).first();
      if (await btn.count()) {
        await btn.click();
        await page.waitForTimeout(700);
        await page.screenshot({ path: join(OUT_DIR, t.file), fullPage: false });
      } else {
        console.warn(`Tab button not found: ${t.label}`);
      }
    }

    await context.close();
  } finally {
    await browser.close();
  }
  console.log(`Captured live screenshots in ${OUT_DIR}`);
} finally {
  vite.kill("SIGTERM");
}
