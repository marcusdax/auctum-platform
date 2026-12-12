import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  AVATAR_PRESET, BACKGROUND_PRESET, MIN_SIDE, PHOTO_PRESET, QUALITY_STEPS, encodePlan, encodeUnder, fitWithin, isHeic, squareCrop,
} from "../src/lib/imageResize.ts";

const src = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("fitWithin downsizes to the box and never upscales", () => {
  assert.deepEqual(fitWithin(4032, 3024, 2560, 2560), { width: 2560, height: 1920 });
  assert.deepEqual(fitWithin(3024, 4032, 512, 512), { width: 384, height: 512 });
  assert.deepEqual(fitWithin(800, 600, 2560, 2560), { width: 800, height: 600 });
});

test("avatars crop to a centred square at ~512", () => {
  assert.deepEqual(squareCrop(4032, 3024), { sx: 504, sy: 0, sw: 3024, sh: 3024 });
  const r = squareCrop(4032, 3024);
  assert.deepEqual(fitWithin(r.sw, r.sh, AVATAR_PRESET.maxWidth, AVATAR_PRESET.maxHeight), { width: 512, height: 512 });
});

test("HEIC is recognised by type, name or ftyp brand", () => {
  assert.ok(isHeic("image/heic", "x"));
  assert.ok(isHeic("", "IMG_0001.HEIC"));
  const head = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]);
  assert.ok(isHeic("", "blob", head));
  assert.ok(!isHeic("image/jpeg", "a.jpg", new Uint8Array([0xff, 0xd8, 0xff, 0, 0, 0, 0, 0, 0, 0, 0, 0])));
});

test("encode plan lowers quality first, then size, and stops at a floor", () => {
  const plan = encodePlan(2560, 1920);
  assert.equal(plan[0].quality, QUALITY_STEPS[0]);
  assert.equal(plan[QUALITY_STEPS.length - 1].width, 2560);
  assert.ok(plan[QUALITY_STEPS.length].width < 2560);
  assert.ok(plan.every((s) => Math.min(s.width, s.height) >= Math.min(MIN_SIDE, 1920)));
});

test("encodeUnder returns the first result under the limit (simulated 12 MB phone photo)", async () => {
  // simulated encoder: bytes scale with pixels and quality
  const enc = async (w: number, h: number, q: number) => ({ size: Math.round(w * h * q * 2.2), w, q });
  const out = await encodeUnder(2560, 1920, BACKGROUND_PRESET.maxBytes, enc);
  assert.ok(out && out.size <= BACKGROUND_PRESET.maxBytes);
  const photo = await encodeUnder(2000, 1500, PHOTO_PRESET.maxBytes, enc);
  assert.ok(photo && photo.size <= PHOTO_PRESET.maxBytes);
  assert.equal(await encodeUnder(2000, 1500, 10, enc), null);
});

test("presets stay under the live bucket limits", () => {
  assert.ok(AVATAR_PRESET.maxBytes < 2 * 1024 * 1024);
  assert.ok(BACKGROUND_PRESET.maxBytes < 5 * 1024 * 1024);
  assert.ok(PHOTO_PRESET.maxBytes < 3 * 1024 * 1024);
});

test("upload paths resize instead of rejecting on size", () => {
  const settings = src("src/pages/Settings.tsx");
  assert.doesNotMatch(settings, /UP TO 2 MB"/);
  assert.match(settings, /resizeImage\(f, round \? AVATAR_PRESET : LOGO_PRESET\)/);
  assert.match(src("src/components/profile/BackgroundEditor.tsx"), /normalizeBackground\(file\)/);
  assert.match(src("src/components/oss/PersonaBrand.tsx"), /resizeImage\(f, INLINE_AVATAR_PRESET\)/);
  assert.match(src("src/components/oss/MarketingStudio.tsx"), /resizeImage\(f, INLINE_LOGO_PRESET\)/);
  assert.match(src("src/components/oss/SpacesLive.tsx"), /resizeImage\(file, PHOTO_PRESET\)/);
  assert.match(src("src/lib/social/api.ts"), /resizeImage\(file, PHOTO_PRESET\)/);
});
