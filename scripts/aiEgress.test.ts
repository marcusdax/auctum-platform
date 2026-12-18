// Privacy door checks (AGENTS.md rule 7): personal data is stripped before any model call,
// and every file that calls a model goes through the shared redactor.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { guardForEgress, redactDeep, redactForAiEgress } from "../supabase/functions/_shared/pii-redact.ts";

test("redacts Vietnamese phones, CCCD, emails, wallet ids and plot coordinates", () => {
  const r = redactForAiEgress(
    "Anh Ba 0912 345 678, CCCD 079123456789, ba@example.vn, momo 0987654321, lô 12.68123, 108.04567",
  );
  assert.doesNotMatch(r.sanitizedText, /345 678|079123456789|example\.vn|0987654321|12\.68123/);
  assert.ok(r.redactedCount >= 5);
});

test("keeps agronomic numbers people need answers about", () => {
  const text = "Phơi 7 ngày, ẩm 12.5%, 453.6 kg, giá 118000 VND/kg, năm 2020";
  assert.equal(redactForAiEgress(text).sanitizedText, text);
});

test("guard passes clean text and blocks with code, reason and remedy when PII survives", () => {
  const ok = guardForEgress("Bao lâu thì phơi cà phê xong?");
  assert.equal(ok.allowed, true);

  // A bare 10-digit local number with no separators slips past the phone pattern's word boundary
  // when glued to letters; the residual check must still refuse it.
  const leaky = guardForEgress("goi so x0912345678x nhe");
  assert.equal(leaky.allowed, false);
  if (!leaky.allowed) {
    assert.equal(leaky.block.code, "AI_EGRESS_RESIDUAL_PII");
    assert.ok(leaky.block.reason.length > 10 && leaky.block.remedy.length > 10);
  }
});

test("redactDeep cleans strings inside nested context objects", () => {
  const ctx = redactDeep({ farmer: { phone: "+84 912 345 678" }, plots: ["12.68123, 108.04567"], kg: 60000 });
  assert.equal(JSON.stringify(ctx).includes("912 345"), false);
  assert.equal(JSON.stringify(ctx).includes("12.68123"), false);
  assert.equal(ctx.kg, 60000);
});

// Every file that sends text to a model must use the shared redactor.
const MODEL_CALL = /AI\.run\(|generateContent|messages\.(create|stream)\(|api\.anthropic\.com|\/chat\/completions/;
const USES_REDACTOR = /pii-redact|redactForAiEgress|guardForEgress|prepareRelayPrompt|redactDeep/;
// Files allowed to call a model without the redactor, and why.
const EXEMPT: Record<string, string> = {
  "supabase/functions/crop-health/index.ts": "sends only a leaf photo and a fixed prompt; no user text",
  "supabase/functions/_shared/copartner-fallback.ts": "receives messages already redacted by copartner/index.ts",
};

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (name === "node_modules" || name.startsWith(".")) continue;
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !name.endsWith(".test.ts")) out.push(p);
  }
  return out;
}

test("every server-side model call goes through the redactor", () => {
  const files = ["server.ts", ...walk("worker"), ...walk("supabase/functions"), ...walk("server")];
  const offenders = files.filter((f) => {
    const src = readFileSync(f, "utf8");
    return MODEL_CALL.test(src) && !USES_REDACTOR.test(src) && !(f in EXEMPT);
  });
  assert.deepEqual(offenders, [], `model calls without redaction: ${offenders.join(", ")}`);
});
