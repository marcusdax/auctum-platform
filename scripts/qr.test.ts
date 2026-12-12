import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CAMERA_MESSAGE, cameraProblem, parseQrPayload, qrPostText } from "../src/lib/qr.ts";
import { normalizePickupCode, pickupQrPayload } from "../src/lib/circles.ts";

test("pickup QR round-trips and is never added to posts", () => {
  const p = parseQrPayload(pickupQrPayload("ABC234"));
  assert.deepEqual(p, { kind: "box", code: "ABC234" });
  assert.equal(qrPostText(p!), null);
  assert.equal(normalizePickupCode(" auctum-box:abc234 "), "ABC234");
});

test("AUCTUM links parse into circle, lot, profile, internal link", () => {
  assert.deepEqual(parseQrPayload("https://auctum.coffee/c/deep-ellum"), { kind: "circle", slug: "deep-ellum", path: "/c/deep-ellum" });
  assert.equal(parseQrPayload("https://www.auctum.coffee/scan/lot-123")?.kind, "lot");
  assert.equal((parseQrPayload("https://auctum.coffee/scan/lot%20x") as { lot: string }).lot, "lot x");
  assert.equal(parseQrPayload("https://auctum.coffee/p/marcus")?.kind, "profile");
  assert.deepEqual(parseQrPayload("http://localhost:5173/c/abc", "http://localhost:5173")?.kind, "circle");
  const l = parseQrPayload("https://auctum.coffee/app/biz?x=1");
  assert.equal(l?.kind, "link");
  assert.equal(qrPostText(parseQrPayload("https://auctum.coffee/c/deep-ellum")!), "https://auctum.coffee/c/deep-ellum");
});

test("outside links and text are safe", () => {
  assert.deepEqual(parseQrPayload("https://example.com/a"), { kind: "link", url: "https://example.com/a", internal: false, path: null });
  assert.equal(parseQrPayload("http://example.com")?.kind, "text");
  assert.equal(parseQrPayload("javascript:alert(1)")?.kind, "text");
  assert.equal(parseQrPayload("   "), null);
  assert.equal((parseQrPayload("x".repeat(900)) as { text: string }).text.length, 500);
});

test("camera problems map to friendly messages", () => {
  const ok = { secure: true, hasMedia: true };
  assert.equal(cameraProblem(null, { secure: false, hasMedia: true }), "insecure");
  assert.equal(cameraProblem(null, { secure: true, hasMedia: false }), "unsupported");
  assert.equal(cameraProblem({ name: "NotAllowedError" }, ok), "denied");
  assert.equal(cameraProblem({ name: "NotFoundError" }, ok), "no_camera");
  assert.equal(cameraProblem({ name: "NotReadableError" }, ok), "busy");
  assert.equal(cameraProblem({ name: "Weird" }, ok), "unknown");
  for (const m of Object.values(CAMERA_MESSAGE)) assert.ok(m.length > 10);
});

test("scanner is lazy-loaded, prefers rear camera, stops tracks, falls back to jsQR", () => {
  const cam = readFileSync(new URL("../src/components/camera/CameraCapture.tsx", import.meta.url), "utf8");
  assert.match(cam, /facingMode: \{ ideal: "environment" \}/);
  assert.match(cam, /BarcodeDetector/);
  assert.match(cam, /await import\("jsqr"\)/);
  assert.match(cam, /getTracks\(\)\.forEach\(\(t\) => t\.stop\(\)\)/);
  for (const f of ["../src/components/circles/HouseBox.tsx", "../src/components/social/Composer.tsx"]) {
    const s = readFileSync(new URL(f, import.meta.url), "utf8");
    assert.match(s, /lazy\(\(\) => import\("@\/components\/camera\/CameraCapture"\)\)/, f);
  }
});
