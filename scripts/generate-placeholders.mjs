import { writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";

const files = [
  // Guides
  "/guides/brochure.pdf",
  "/guides/user-guides-index.pdf",
  "/guides/collector-steward-brochure.pdf",
  "/guides/farmer.pdf",
  "/guides/collector.pdf",
  "/guides/roaster.pdf",
  "/guides/foundry.pdf",
  "/guides/shop.pdf",
  "/guides/cupper.pdf",
  "/guides/patron.pdf",
  "/guides/steward.pdf",
  "/guides/partner.pdf",
  "/guides/one-pager-collector.pdf",
  "/guides/one-pager-steward.pdf",

  // Brand PDFs / JSON
  "/brand/AUCTUM-Brand-Identity-Guidelines.pdf",
  "/brand/AUCTUM-Marketing-Narratives-Playbook.pdf",
  "/brand/AUCTUM-Official-Letterhead-A4.pdf",
  "/brand/AUCTUM-Official-Letterhead-US-Letter.pdf",
  "/brand/design-tokens.json",

  // Brand Lockups (svg/png)
  "/brand/auctum-lockup-horizontal.svg",
  "/brand/auctum-lockup-horizontal.png",
  "/brand/auctum-lockup-horizontal-inverse.svg",
  "/brand/auctum-lockup-horizontal-inverse.png",
  "/brand/auctum-lockup-stacked.svg",
  "/brand/auctum-lockup-stacked.png",
  "/brand/auctum-lockup-stacked-inverse.svg",
  "/brand/auctum-lockup-stacked-inverse.png",

  // Brand Seals (svg/png)
  "/brand/auctum-seal-ink.svg",
  "/brand/auctum-seal-ink.png",
  "/brand/auctum-seal-oxblood.svg",
  "/brand/auctum-seal-oxblood.png",
  "/brand/auctum-seal-parchment.svg",
  "/brand/auctum-seal-parchment.png",
  "/brand/auctum-seal-gold.svg",

  // Desk Badges
  "/brand/badge-collector-partner.svg",
  "/brand/badge-collector-partner.png",
  "/brand/badge-door06-steward.svg",
  "/brand/badge-door06-steward.png",

  // Campaign Visuals
  "/campaign/social-03-linkedin-landscape-1200x627.png",
  "/campaign/social-02-carousel-slide-01-cover.png",
  "/campaign/social-02-carousel-slide-02-farmer-collector.png",
  "/campaign/social-02-carousel-slide-03-steward.png",
  "/campaign/social-02-carousel-slide-04-roaster-shop.png",
  "/campaign/social-02-carousel-slide-05-cupper-patron-cta.png",
  "/campaign/social-01-hero-portrait-1080x1350.png",
  "/campaign/social-04-story-scene-01-origin.png",
  "/campaign/social-04-story-scene-02-steward-craft.png",
  "/campaign/social-04-story-scene-03-endcard.png",
];

const svgPlaceholder = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#17231D"/><text x="50" y="50" fill="#F1F2EA" font-size="12" text-anchor="middle" dominant-baseline="middle">AUCTUM</text></svg>`;
const pngPlaceholder = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
const jsonPlaceholder = JSON.stringify({ brand: "AUCTUM", version: "1.0" }, null, 2);
const pdfPlaceholder = "%PDF-1.4 AUCTUM PlaceHolder PDF\n";

for (const relPath of files) {
  const fullPath = join(process.cwd(), "public", relPath);
  mkdirSync(dirname(fullPath), { recursive: true });
  if (!existsSync(fullPath)) {
    if (relPath.endsWith(".svg")) {
      writeFileSync(fullPath, svgPlaceholder);
    } else if (relPath.endsWith(".png")) {
      writeFileSync(fullPath, pngPlaceholder);
    } else if (relPath.endsWith(".json")) {
      writeFileSync(fullPath, jsonPlaceholder);
    } else {
      writeFileSync(fullPath, pdfPlaceholder);
    }
  }
}
console.log("Placeholder asset files verified/created.");
