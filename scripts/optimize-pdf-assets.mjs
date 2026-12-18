#!/usr/bin/env node
/**
 * Compresses large uncompressed PNG editorial plates and retina screenshots
 * into crisp 1600px JPEG (q=0.86) files inside scratch/opt-images/ using
 * headless Chrome's native Canvas encoder so repo PDFs stay well under
 * Cloudflare Workers' 25 MiB per-asset limit.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { chromium } from "playwright-core";

const ROOT = resolve(process.cwd());
const SCRATCH = resolve(process.env.AUCTUM_SCRATCH_DIR ?? join(ROOT, ".collateral-build"));
const SHOTS = join(SCRATCH, "screenshots");
const OPT = join(SCRATCH, "opt-images");
mkdirSync(OPT, { recursive: true });

const files = [
  ...readdirSync(join(ROOT, "public"))
    .filter((f) => f.startsWith("plate-") && f.endsWith(".png"))
    .map((f) => join(ROOT, "public", f)),
  ...(existsSync(SHOTS)
    ? readdirSync(SHOTS)
        .filter((f) => f.endsWith(".png"))
        .map((f) => join(SHOTS, f))
    : []),
];

const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  headless: true,
  args: ["--no-sandbox", "--disable-setuid-sandbox"],
});

try {
  const page = await browser.newPage();
  for (const fp of files) {
    const b64 = readFileSync(fp).toString("base64");
    const dataUrl = `data:image/png;base64,${b64}`;
    const jpgDataUrl = await page.evaluate(async (src) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const maxW = 1500;
      const scale = img.width > maxW ? maxW / img.width : 1;
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#F1F2EA";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      return c.toDataURL("image/jpeg", 0.86);
    }, dataUrl);
    const outName = basename(fp, extname(fp)) + ".jpg";
    const outBuf = Buffer.from(jpgDataUrl.split(",")[1], "base64");
    writeFileSync(join(OPT, outName), outBuf);
  }
  console.log(`Optimized ${files.length} PNG assets into ${OPT}`);
} finally {
  await browser.close();
}
