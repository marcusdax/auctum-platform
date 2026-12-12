import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MARKETING_ASPECTS, modelInput, shouldFallback, wanFallback } from "../supabase/functions/_shared/marketingAi.ts";
import { aspectFor, marketingAiBlocked, videoAspect } from "../src/lib/marketingAi.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const fn = read("supabase/functions/profile-ai/index.ts");
const sql = read("supabase/migrations/20261236000000_marketing_ai.sql");
const ui = read("src/components/oss/MarketingAi.tsx");
const studio = read("src/components/oss/MarketingStudio.tsx");
const ALLOW = ["bytedance/seedream-5.0-pro/text-to-image", "bytedance/seedance-1.0-pro-fast/text-to-video", "alibaba/wan-3.0/text-to-video"];

test("poster sizes map to generation aspects; video to 16:9, 9:16 or 1:1", () => {
  assert.equal(aspectFor({ w: 1240, h: 1754 }), "2:3");
  assert.equal(aspectFor({ w: 1080, h: 1920 }), "9:16");
  assert.equal(aspectFor({ w: 1200, h: 1200 }), "1:1");
  assert.equal(aspectFor({ w: 1754, h: 1240 }), "3:2");
  for (const a of MARKETING_ASPECTS) assert.ok(["16:9", "9:16", "1:1"].includes(videoAspect(a)));
});

test("model inputs: 1K images at the format aspect; 720p 5 s video, text-to-video for marketing", () => {
  const img = modelInput(ALLOW[0], "p", "marketing", null, "2:3") as Record<string, unknown>;
  assert.equal(img.aspect_ratio, "2:3");
  assert.equal(img.resolution, "1K");
  const v = modelInput(ALLOW[1], "p", "marketing_video", null, "9:16") as Record<string, unknown>;
  assert.deepEqual([v.duration, v.resolution, v.ratio, v.start_image], [5, "720p", "9:16", undefined]);
  const w = modelInput(ALLOW[2], "p", "marketing_video", null, "16:9") as Record<string, unknown>;
  assert.deepEqual([w.duration, w.resolution, w.aspect_ratio], [5, "720p", "16:9"]);
});

test("Seedance falls back to Wan 3.0, but not for balance, auth or policy failures", () => {
  assert.equal(wanFallback(ALLOW, ALLOW[1]), "alibaba/wan-3.0/text-to-video");
  assert.equal(wanFallback(ALLOW, ALLOW[2]), null);
  assert.equal(wanFallback(ALLOW.slice(0, 2), ALLOW[1]), null);
  assert.ok(shouldFallback({ message: "model overloaded", status: 503 }));
  assert.ok(shouldFallback({ message: "not found", status: 404 }));
  assert.ok(!shouldFallback({ message: "Insufficient balance: available $0.00", status: 402 }));
  assert.ok(!shouldFallback({ message: "Insufficient balance", status: 500 }));
  assert.ok(!shouldFallback({ message: "unauthorized", status: 401 }));
});

test("mocked sunra flow: submit, fallback once, never from the browser", async () => {
  const calls: string[] = [];
  const fake = async (model: string) => {
    calls.push(model);
    if (model.startsWith("bytedance/seedance")) throw Object.assign(new Error("model overloaded"), { status: 503 });
    return { request_id: "req_1" };
  };
  let sub;
  try { sub = await fake(ALLOW[1]); } catch (e) {
    const alt = wanFallback(ALLOW, ALLOW[1]);
    assert.ok(alt && shouldFallback(e as Error));
    sub = await fake(alt!);
  }
  assert.deepEqual(calls, [ALLOW[1], ALLOW[2]]);
  assert.equal(sub.request_id, "req_1");
  assert.doesNotMatch(ui + studio, /sunra\.ai\/|api\.sunra|SUNRA_KEY/);
  assert.match(fn, /setting\("SUNRA_KEY"\)/);
});

test("edge function: marketing surfaces, real-data refusal, ai/ path, text-to-video", () => {
  assert.match(fn, /"marketing", "marketing_video"|\.\.\.MARKETING/);
  assert.match(fn, /body\.realData === true/);
  assert.match(fn, /ai\/\$\{user\.id\}\/marketing-/);
  assert.match(fn, /isVideo && \(isMarketing \|\| !hero\)/);
  assert.match(fn, /wanFallback\(/);
});

test("migration: surfaces, video kind, admin switch, caps reused, pgrst notified", () => {
  assert.match(sql, /'marketing', 'marketing_video'/);
  assert.match(sql, /p_surface in \('video', 'marketing_video'\) then 'video'/);
  assert.match(sql, /marketing_enabled boolean not null default true/);
  assert.match(sql, /real_only/);
  assert.match(sql, /monthly_cap_usd/);
  assert.match(sql, /notify pgrst, 'reload schema'/);
});

test("Studio: real-data layouts never offer generation; uploads always work; AI is labeled", () => {
  assert.match(marketingAiBlocked({}, true)!, /real photos/);
  assert.match(marketingAiBlocked({ reason: "real_only" }, false)!, /Patron/);
  assert.match(marketingAiBlocked({ reason: "paused" }, false)!, /paused for everyone.*Uploads still work/);
  assert.match(marketingAiBlocked({ reason: "upload_only" }, false)!, /Shop and Roaster/);
  assert.equal(marketingAiBlocked({ reason: null, ready: true, canImage: true }, false), null);
  assert.match(studio, /id: "roast-card".*realData: true/);
  assert.match(ui, /AI-GENERATED/);
  assert.match(read("src/lib/poster.ts"), /AI_POSTER_LABEL = "AI-GENERATED"/);
});

test("poster draws the background cover-fit under a scrim", () => {
  const poster = read("src/lib/poster.ts");
  assert.match(poster, /export function coverRect/);
  assert.match(poster, /rgba\(20,17,15,0\.45\)/);
});
