import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  AI_LABEL, FRAMES, PERSONA_DEFAULTS, aiBlockedCopy, checkUpload, contrastRatio, cropRect, defaultPlate, isAiPath,
  overlayAlpha, readAppearance, readPersonaExtras, safeHex, safeImageUrl, safeStorageUrl, sniffImage,
} from "../src/lib/appearance.ts";

const SB = "https://mgibqeyjobhbuepxnoam.supabase.co/storage/v1/object/public";
const sql = readFileSync(new URL("../supabase/migrations/20261234000000_profile_appearance_ai.sql", import.meta.url), "utf8");
const fn = readFileSync(new URL("../supabase/functions/profile-ai/index.ts", import.meta.url), "utf8") +
  readFileSync(new URL("../supabase/functions/_shared/marketingAi.ts", import.meta.url), "utf8");

test("only our own Storage URLs render as backgrounds", () => {
  assert.equal(safeStorageUrl(`${SB}/profile-backgrounds/u1/hero-1.webp`), `${SB}/profile-backgrounds/u1/hero-1.webp`);
  assert.equal(safeStorageUrl("https://evil.example/x.jpg"), null);
  assert.equal(safeStorageUrl(`${SB}/avatars/u1/a.png`), null);
  assert.equal(safeStorageUrl(`${SB}/profile-backgrounds/u1/a.webp") ; x("`), null);
  assert.equal(safeImageUrl("javascript:alert(1)"), null);
  assert.equal(safeImageUrl("data:image/png;base64,xx"), null);
  assert.equal(safeHex("#1a2B3c", "#000"), "#1a2B3c");
  assert.equal(safeHex("red;", "#000"), "#000");
});

test("AI label follows the ai/ path members cannot write to", () => {
  assert.ok(isAiPath(`${SB}/profile-backgrounds/ai/u1/x.jpg`));
  assert.ok(isAiPath("ai/u1/x.jpg"));
  assert.ok(!isAiPath(`${SB}/profile-backgrounds/u1/ai.jpg`));
  assert.equal(AI_LABEL, "AI-GENERATED");
  // the bucket policies only allow writes to the member's own folder, so ai/ is server-only
  assert.match(sql, /\(storage\.foldername\(name\)\)\[1\] = auth\.uid\(\)::text/);
  const a = readAppearance({ hero: { url: `${SB}/profile-backgrounds/ai/u1/x.jpg`, ai: false } });
  assert.equal(a.hero?.ai, true, "the stored flag can't hide the label");
});

test("readAppearance drops hidden, foreign and malformed values", () => {
  const url = `${SB}/profile-backgrounds/u1/hero.webp`;
  assert.equal(readAppearance({ hero: { url }, hidden: [url] }).hero, undefined);
  assert.equal(readAppearance({ hero: { url: "https://x.y/z.jpg" } }).hero, undefined);
  const a = readAppearance({ hero: { url, overlay: "weird", focal: { x: 9, y: 0.2 }, tone: 3 }, video: { uid: "nope" } });
  assert.equal(a.hero?.overlay, "auto");
  assert.deepEqual(a.hero?.focal, { x: 0.5, y: 0.2 });
  assert.equal(a.hero?.tone, 1);
  assert.equal(a.video, undefined);
  assert.equal(readAppearance({ video: { uid: "a".repeat(32), host: "https://customer-x.cloudflarestream.com" } }).video?.uid, "a".repeat(32));
  assert.deepEqual(readAppearance(null), { hero: undefined, storefront: undefined, video: undefined, hidden: [] });
});

test("auto scrim keeps parchment type at WCAG AA on mid and dark images", () => {
  for (const tone of [0, 0.1, 0.3, 0.5]) assert.ok(contrastRatio(tone, overlayAlpha(tone)) >= 4.5, `tone ${tone}`);
  assert.ok(overlayAlpha(0.9) > overlayAlpha(0.1));
  assert.equal(overlayAlpha(0.5, "strong"), 0.7);
});

test("uploads: type by signature, size and minimum size", () => {
  assert.equal(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  assert.equal(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), "image/png");
  assert.equal(sniffImage(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])), "image/webp");
  assert.equal(sniffImage(new Uint8Array([0x3c, 0x73, 0x76, 0x67])), null, "svg is refused");
  assert.equal(checkUpload({ type: "image/gif", size: 10 }), "JPEG, PNG OR WEBP ONLY");
  assert.equal(checkUpload({ type: "image/jpeg", size: 6 * 1024 * 1024 }), "UP TO 5 MB");
  assert.match(checkUpload({ type: "image/jpeg", size: 10 }, { width: 800, height: 600 }) ?? "", /AT LEAST 1600/);
  assert.equal(checkUpload({ type: "image/webp", size: 10 }, { width: 3000, height: 2000 }), null);
  assert.match(sql, /'profile-backgrounds', 'profile-backgrounds', true, 5242880/);
});

test("crop stays inside the image and keeps the frame ratio", () => {
  const r = cropRect(4000, 3000, FRAMES.hero.ratio, { x: 1, y: 1 });
  assert.equal(r.sx + r.sw, 4000);
  assert.ok(r.sy + r.sh <= 3000);
  assert.ok(Math.abs(r.sw / r.sh - 21 / 9) < 0.01);
  const z = cropRect(4000, 3000, 16 / 9, { x: 0, y: 0 }, 2);
  assert.equal(z.sx, 0);
  assert.equal(z.sw, 2000);
});

test("persona defaults are real AUCTUM plates; Patron is real-only", () => {
  for (const p of ["farmer", "roaster", "shop", "consumer", "patron", "partner"]) assert.match(PERSONA_DEFAULTS[p].plate, /^\/plate-/);
  assert.equal(defaultPlate("unknown"), PERSONA_DEFAULTS.farmer);
  assert.match(aiBlockedCopy("real_only") ?? "", /real photos/);
  assert.match(sql, /'patron' then 'real_only'/);
});

test("persona brand and brand kit metadata render safely", () => {
  const x = readPersonaExtras({ persona_profile: { bio: " Hi ", avatar: "javascript:x", accent: "#112233", favoriteOrigin: "Lâm Đồng" }, brand_kit: { logo: "https://cdn.x/l.png", primary: "nope" } });
  assert.equal(x.bio, "Hi");
  assert.equal(x.avatar, null);
  assert.equal(x.accent, "#112233");
  assert.equal(x.logo, "https://cdn.x/l.png");
  assert.equal(x.primary, null);
  assert.equal(x.favoriteOrigin, "Lâm Đồng");
});

test("SQL and Edge Function agree on caps, models and resolution", () => {
  assert.match(sql, /monthly_cap_usd numeric\(10,2\) not null default 100 /);
  assert.match(sql, /images_per_member int[^,]*default 20/);
  assert.match(sql, /videos_per_member int[^,]*default 3/);
  assert.match(sql, /bytedance\/seedream-5\.0-pro\/text-to-image/);
  assert.match(sql, /bytedance\/seedance-1\.0-pro-fast\/image-to-video/);
  assert.match(sql, /wan/);
  assert.match(sql, /profile_ai_expire_drafts/);
  assert.match(fn, /resolution: "1K"/);
  assert.match(fn, /resolution: "720p"/);
  assert.match(fn, /duration: 5/);
  assert.match(fn, /profile_ai_reserve/);
  assert.doesNotMatch(readFileSync(new URL("../src/lib/appearance-api.ts", import.meta.url), "utf8"), /sunra\.ai|SUNRA_KEY/, "no sunra call or key in the client");
});
