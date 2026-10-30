import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseTier, resolvePersona } from "../src/lib/persona.ts";
import { FOUNDRY_SURFACES, surfaceOpen } from "../src/lib/viewAs.ts";
import { PLANS } from "../src/lib/plans.ts";
import { ADMIN_SECTIONS } from "../src/lib/admin.ts";
import { NEW_FEATURES } from "../src/lib/newFeatures.ts";
import { CUPPER_FEE_USD, MOQ_KG, PLATFORM_SHARE_PCT } from "../src/lib/lotRequests.ts";
import { FUNDING_RULES } from "../src/lib/lotFunding.ts";
import {
  BRIEF_MIN, GREEN_TARGET, INTENT_MAX, INTENT_MIN, MAX_NAMED_CUPPERS, MAX_OPEN_COMMISSIONS, PATRON_SCALES, WHO_PAYS, applicationRefusal, commissionRefusal, patronError, timeline,
} from "../src/lib/patron.ts";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const sql = read("supabase/migrations/20261220000000_patron.sql");

test("Patron is a persona an account can hold, but never one a person can pick when signing up", () => {
  assert.equal(parseTier("patron"), "patron");
  assert.equal(resolvePersona({ signedIn: true, isAdmin: true, accountPersona: "consumer", urlTier: "patron" }), "patron");
  assert.equal(resolvePersona({ signedIn: true, isAdmin: false, accountPersona: "consumer", urlTier: "patron" }), "consumer", "?tier= never grants a member Patron");
  const account = read("src/pages/Account.tsx");
  const chooser = account.slice(account.indexOf("const PERSONAS"), account.indexOf("];", account.indexOf("const PERSONAS")));
  assert.ok(!/key: "patron"/.test(chooser), "the sign-up chooser does not offer Patron");
  assert.match(sql, /array\['farmer', 'roaster', 'shop', 'consumer', 'patron'\]/);
  assert.ok(!/handle_new_auth_user/.test(sql.replace(/--.*$/gm, "")) || !/'patron'/.test(sql.slice(sql.indexOf("handle_new_auth_user"), sql.indexOf("handle_new_auth_user") + 300)), "sign-up never reads a Patron tier");
});

test("the database refuses anon on every Patron function and table, and a client cannot set the persona", () => {
  const fns = [...sql.matchAll(/create or replace function public\.((?:patron|admin_patron)_[a-z_]+)\(/g)].map((m) => m[1]);
  assert.ok(fns.length >= 15, `found ${fns.length} patron functions`);
  for (const f of new Set(fns)) assert.match(sql, new RegExp(`revoke all on function public\\.${f}\\([^)]*\\) from public, anon`), f);
  assert.ok(!/grant (all|select|insert|update|delete|execute)[^;]* to anon/i.test(sql));
  assert.match(sql, /revoke all on function public\.patron_set_persona\(uuid, text\) from public, anon, authenticated/);
  for (const t of ["patron_applications", "patron_commissions"]) {
    assert.match(sql, new RegExp(`alter table public\\.${t} enable row level security`), t);
    assert.ok(!new RegExp(`create policy[^;]*on public\\.${t}[^;]*insert`, "i").test(sql), `${t} has no client insert policy`);
  }
  assert.match(sql, /patron_my_application\(\)[\s\S]*auth\.uid\(\)/);
});

test("the migration adds no rate, leaves funding off, and keeps every decided fee", () => {
  assert.ok(!/fee_bps|platform_fee|membership|app_LOT_FUNDING_ENABLED|insert into plans|plan_catalog/i.test(sql));
  assert.equal(FUNDING_RULES.feeBps, 150);
  assert.equal(FUNDING_RULES.designFeeCents, 90_000);
  assert.equal(PLATFORM_SHARE_PCT, 20);
  assert.equal(CUPPER_FEE_USD.SEMI, 75);
  assert.equal(CUPPER_FEE_USD["DE NOVO"], 300);
  assert.ok(!PLANS.some((p) => (p.persona_tier as string) === "patron"), "no Patron plan or price exists");
  const all = WHO_PAYS.map(([, l]) => l).join(" ");
  assert.match(all, /Farmer OSP/);
  assert.match(all, /\$900 Design & Protocol Fee/);
  assert.match(all, /1\.5% Ledger & Escrow Fee/);
  assert.match(all, /\$75, or \$300/);
  assert.match(all, /20%/);
});

test("the constants in src/lib/patron.ts match the migration", () => {
  assert.match(sql, new RegExp(`between ${INTENT_MIN} and ${INTENT_MAX}`));
  assert.match(sql, new RegExp(`length\\(btrim\\(brief\\)\\) between ${BRIEF_MIN} and 1500`));
  assert.match(sql, new RegExp(`cardinality\\(cupper_ids\\) <= ${MAX_NAMED_CUPPERS}`));
  assert.match(sql, new RegExp(`>= ${MAX_OPEN_COMMISSIONS} then`));
  for (const [k] of PATRON_SCALES) assert.ok(sql.includes(`'${k}'`), k);
  assert.ok(sql.includes(GREEN_TARGET));
  assert.match(sql, /lot_request_moq_kg\(p_tier\)/);
  assert.match(sql, /patron_commission_claim[\s\S]*lot_request_insert\(/);
  assert.match(sql, /between 1 and 2 then/);
});

test("an application and a commission are refused with a reason, and accepted when complete", () => {
  assert.match(applicationRefusal({ organization: "", scale: "first_lot", intent: "x".repeat(60) }) ?? "", /who is commissioning/i);
  assert.match(applicationRefusal({ organization: "House", scale: "", intent: "x".repeat(60) }) ?? "", /scale/i);
  assert.match(applicationRefusal({ organization: "House", scale: "first_lot", intent: "short" }) ?? "", /40/);
  assert.equal(applicationRefusal({ organization: "House", scale: "ongoing_program", intent: "x".repeat(60) }), null);
  const ok = { via: "team" as const, roaster: "r1", tier: "SEMI" as const, kg: 600, delivery: "roasted" as const, brief: "A washed Gesha, floral and tea-like.", cuppers: [] as string[], openCount: 0 };
  assert.equal(commissionRefusal(ok), null);
  assert.match(commissionRefusal({ ...ok, via: "" }) ?? "", /roaster, or the board/);
  assert.match(commissionRefusal({ ...ok, roaster: "" }) ?? "", /Choose a roaster/);
  assert.equal(commissionRefusal({ ...ok, via: "board", roaster: "" }), null);
  assert.match(commissionRefusal({ ...ok, kg: MOQ_KG.SEMI - 1 }) ?? "", new RegExp(`${MOQ_KG.SEMI} kg`));
  assert.match(commissionRefusal({ ...ok, brief: "short" }) ?? "", /at least 20/);
  assert.match(commissionRefusal({ ...ok, tier: "DE NOVO", cuppers: ["a", "b"] }) ?? "", /panel of 3/);
  assert.equal(commissionRefusal({ ...ok, tier: "DE NOVO", cuppers: ["a", "b", "c"] }), null);
  assert.equal(commissionRefusal({ ...ok, tier: "DE NOVO", cuppers: [] }), null, "none named leaves the panel to AUCTUM");
  assert.match(commissionRefusal({ ...ok, cuppers: ["a", "b", "c", "d", "e", "f"] }) ?? "", /at most 5/);
  assert.match(commissionRefusal({ ...ok, openCount: 10 }) ?? "", /Withdraw one first/);
  assert.match(patronError({ message: "could not find the function public.patron_x" }), /not switched on/);
});

test("the milestone strip carries stage and time only", () => {
  const t = timeline({ stage: "fermenting", milestones: [{ stage: "requested", at: "2026-10-01T00:00:00Z" }, { stage: "accepted", at: "2026-10-02T00:00:00Z" }] });
  assert.equal(t.length, 8);
  assert.equal(t.find((s) => s.current)?.stage, "fermenting");
  assert.equal(t[1].at, "2026-10-02T00:00:00Z");
  assert.equal(t[7].at, null);
  const fn = sql.slice(sql.indexOf("function public.patron_dossier_json"), sql.indexOf("function public.patron_dossier("));
  assert.ok(!/dials|\bnotes\b/.test(fn.replace(/--.*$/gm, "")), "the dossier never returns the protocol dials or the stage notes");
  assert.match(fn, /'fundingLive', false/);
  assert.match(sql, /else 'A Patron' end/, "the board hides who the Patron is");
});

test("the Patron has its own surfaces in View-as and opens none of the plan-gated ones", () => {
  const mine = FOUNDRY_SURFACES.find((r) => r.who === "patron");
  assert.ok(mine && /tab=commissions/.test(mine.to));
  assert.ok(FOUNDRY_SURFACES.some((r) => r.who === "roaster" && /Patron commissions/.test(r.tool)));
  for (const r of FOUNDRY_SURFACES) if (r !== mine) assert.equal(surfaceOpen(r, null, "patron"), false, r.tool);
  assert.equal(surfaceOpen(mine!, null, "patron"), true);
  assert.equal(surfaceOpen(mine!, null, "roaster"), false);
  assert.ok(ADMIN_SECTIONS.some(([id]) => id === "patrons"));
  const ps = read("src/components/admin/PlatformSettings.tsx");
  assert.match(ps, /data-testid="viewas-patron"/);
  assert.match(ps, /section=patrons/);
});

test("the Patron path is wired: /patron, the Foundry call to apply, the Market tab, the home and the admin queue", () => {
  assert.match(read("src/App.tsx"), /path="\/patron"/);
  const fo = read("src/pages/FoundryOverview.tsx");
  assert.ok((fo.match(/Apply for Patron access/g) ?? []).length >= 2);
  assert.match(fo, /to="\/patron"/);
  const m = read("src/pages/Market.tsx");
  assert.match(m, /\["commissions", "COMMISSIONS"\]/);
  assert.match(m, /tier === "patron" \|\| tier === "roaster"/);
  assert.match(read("src/pages/AppHome.tsx"), /tier === "patron" && <PatronToday \/>/);
  assert.match(read("src/pages/Admin.tsx"), /section === "patrons" && <Patrons \/>/);
  // Patrons have no BIZ tools: the slot opens the Patron Atelier instead (src/lib/personaStudio.ts)
  assert.match(read("src/components/AppNav.tsx"), /p\.key === "biz" && studio/);
  const f = NEW_FEATURES.find((x) => x.id === "patron-access");
  assert.ok(f && f.doors.includes("patron") && f.to === "/patron");
  assert.match(read("src/pages/Patron.tsx"), /by application/i);
});

test("the Patron pages carry no invented numbers or hype", () => {
  for (const file of ["src/pages/Patron.tsx", "src/components/patron/Commissions.tsx", "src/components/patron/Dossier.tsx", "src/components/patron/ApplyForm.tsx", "src/lib/patron.ts"]) {
    const s = read(file);
    assert.ok(!/!["'`<]/.test(s.replace(/!==|!=|!\w|!\(|!\[/g, "")), `${file}: no exclamation marks in copy`);
    assert.ok(!/\b(exclusive|world-class|unparalleled|elite|luxurious|best-in-class)\b/i.test(s), `${file}: no hype words`);
    assert.ok(!/testimonial|\d+\+? (patrons|members|farms|lots)\b/i.test(s), `${file}: no invented counts`);
  }
});

test("on a Patron commission the Patron pays AUCTUM's fees and the cupper fee, not the roaster of record", () => {
  const [patron, roaster] = [WHO_PAYS.find(([w]) => w === "The Patron")![1], WHO_PAYS.find(([w]) => w === "The roaster of record")![1]];
  assert.match(patron, /1\.5% Ledger & Escrow Fee/);
  assert.match(patron, /\$900 Design & Protocol Fee/);
  assert.match(patron, /cupper fee/);
  assert.match(roaster, /no AUCTUM fee/);
  assert.doesNotMatch(WHO_PAYS.map(([, l]) => l).join(" "), /paid by the roaster of record|charges a Patron nothing/);
  const quotes = readFileSync(new URL("../supabase/migrations/20261228000000_patron_quotes.sql", import.meta.url), "utf8");
  assert.match(quotes, /payer text not null default 'patron' check \(payer = 'patron'\)/);
});
