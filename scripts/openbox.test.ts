import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { parseDoor, homeRoute, signupHref, shareUrl, priceLine, foundingLine, DOORS, DOOR_INFO, hasStoredSession } from "../src/lib/openBox.ts";

test("/ routes signed-out visitors to the box and members to /app", () => {
  assert.equal(homeRoute({ signedIn: false, loading: false }), "box");
  assert.equal(homeRoute({ signedIn: true, loading: false }), "app");
  assert.equal(homeRoute({ signedIn: false, loading: true }), "wait");
  const home = readFileSync("src/pages/Home.tsx", "utf8");
  assert.match(home, /Navigate to="\/app"/);
});

test("?door param parses, aliases, and rejects junk", () => {
  for (const d of DOORS) assert.equal(parseDoor(d), d);
  assert.equal(parseDoor("Cafe"), "shop");
  assert.equal(parseDoor("consumer"), "cupper");
  assert.equal(parseDoor("partner"), null);
  assert.equal(parseDoor("<script>"), null);
  assert.equal(parseDoor(null), null);
});

test("links: sign-up preselects persona; share URL carries the door", () => {
  assert.equal(signupHref("cupper"), "/account?mode=signup&persona=consumer");
  assert.equal(signupHref("roaster"), "/account?mode=signup&persona=roaster");
  assert.equal(shareUrl("shop"), "https://auctum.coffee/?door=shop");
});

test("prices come from the plan catalog", () => {
  assert.equal(priceLine("farmer"), "Free forever");
  assert.equal(priceLine("roaster"), "Pro $79 · Business $199 · Scale $399 /mo");
  assert.equal(priceLine("shop"), "Pro $69 · Business $179 · Scale $349 /location/mo");
  assert.equal(priceLine("cupper"), "Free · Cupper Pro $19/mo");
  assert.match(foundingLine("roaster")!, /\$99\.50/);
  assert.equal(foundingLine("farmer"), null);
});

test("each door has six tools, its image and guide PDF exist; OG image + meta present", () => {
  for (const d of DOORS) {
    assert.equal(DOOR_INFO[d].tools.length, 6);
    assert.ok(existsSync("public" + DOOR_INFO[d].img));
    assert.ok(existsSync(`public/guides/${d}.pdf`));
  }
  assert.ok(existsSync("public/og-image.jpg"));
  const html = readFileSync("index.html", "utf8");
  for (const m of ['name="description"', 'property="og:image"', 'name="twitter:card"']) assert.ok(html.includes(m), m);
});

test("stored Supabase session is detected synchronously (members skip the box flash)", () => {
  const mk = (keys: string[]) => ({ length: keys.length, key: (i: number) => keys[i] ?? null });
  assert.equal(hasStoredSession(mk(["sb-abc-auth-token"])), true);
  assert.equal(hasStoredSession(mk(["auctum.install.dismissed"])), false);
  assert.equal(hasStoredSession(null), false);
});
