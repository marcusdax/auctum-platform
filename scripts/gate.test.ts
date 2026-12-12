import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isMembersOnly, signupHref, gateCopyFor, PUBLIC_MARKET_TABS } from "../src/lib/gate.ts";

const read = (f: string) => readFileSync(new URL(f, import.meta.url), "utf8");

test("previews are public, tools are members-only", () => {
  for (const p of ["/", "/market", "/learn", "/map", "/funnel", "/circles", "/app/market", "/app/learn/", "/app/map", "/app/feed"]) assert.equal(isMembersOnly(p), false, p);
  for (const p of ["/app", "/app/", "/app/biz", "/app/funnel", "/app/circle", "/app/settings", "/app/admin", "/app/marketplace"]) assert.equal(isMembersOnly(p), true, p);
});

test("signupHref keeps the return path", () => {
  assert.equal(signupHref(), "/account?mode=signup");
  const u = new URL(signupHref("/app/biz?tool=x", "signin"), "https://x.test");
  assert.equal(u.searchParams.get("mode"), "signin");
  assert.equal(u.searchParams.get("next"), "/app/biz?tool=x");
});

test("gate copy exists for every gated tool", () => {
  for (const p of ["/app/biz", "/app/funnel", "/app/circle", "/app/settings", "/app/whatever"]) {
    const c = gateCopyFor(p);
    assert.ok(c.title.length > 3 && c.what.length > 20, p);
  }
});

test("every members-only route in App.tsx is wrapped in RequireMember", () => {
  const app = read("../src/App.tsx");
  for (const m of app.matchAll(/<Route path="(\/app[^"]*)" element=\{(.*?)\} \/>/g)) {
    if (isMembersOnly(m[1].replace("*", "x"))) assert.match(m[2], /RequireMember/, m[1]);
  }
});

test("marketing funnel and circles pages never link into the app", () => {
  for (const f of ["../src/pages/marketing/FunnelStory.tsx", "../src/pages/marketing/CirclesStory.tsx"]) {
    const src = read(f);
    assert.ok(!/["'`]\/app/.test(src), `${f} links to /app`);
    assert.equal((src.match(/<GhostButton/g) ?? []).length, 1, `${f} has one CTA`);
  }
});

test("public market tabs exclude hard-coded and member-only tabs", () => {
  for (const t of ["brave", "orders", "rfq", "foundry"]) assert.ok(!(PUBLIC_MARKET_TABS as readonly string[]).includes(t));
});

test("signed-out entry points do not use the ?tier= demo preview", () => {
  for (const f of ["../src/pages/Doors.tsx", "../src/lib/newFeatures.ts", "../src/components/Footer.tsx", "../src/components/MarketingNav.tsx"]) {
    assert.ok(!read(f).includes("tier="), f);
  }
});
