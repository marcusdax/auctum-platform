// End-to-end test of the Education module against the LOCAL Supabase stack only
// (it creates throwaway users and edits rows directly). See docs/ops-manual.md §2c.
// Usage: node scripts/education-e2e.mjs <API_URL> <ANON_KEY> <SERVICE_ROLE_KEY> <DB_CONTAINER>
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";

const [API, ANON, SERVICE, DB] = process.argv.slice(2);
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(API ?? "")) {
  console.error("Refusing to run: this test writes throwaway users and must target the local stack (http://127.0.0.1:54321).");
  process.exit(2);
}
const { CURRICULUM } = await import(new URL("../src/lib/education/curriculum.ts", import.meta.url).href);

let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; console.log("  ✓", m); } else { fail++; console.log("  ✗ FAIL", m, extra !== undefined ? JSON.stringify(extra).slice(0, 400) : ""); } };

async function http(path, { method = "GET", key = ANON, token, body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { apikey: key, Authorization: `Bearer ${token ?? key}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, text };
}
const rpc = (fn, body, token) => http(`/rest/v1/rpc/${fn}`, { method: "POST", token, body });
const sql = (q) => execFileSync("docker", ["exec", "-i", DB, "psql", "-U", "postgres", "-At", "-v", "ON_ERROR_STOP=1"], { input: q }).toString().trim();
const sqlErr = (q) => { try { sql(q); return null; } catch (e) { return String(e.stderr ?? e.message); } };

const run = Date.now().toString(36);
async function user(tag, persona) {
  const r = await http("/auth/v1/signup", { method: "POST", body: { email: `${tag}-${run}@auctum.test`, password: `Edu-${run}-pw!`, data: { persona_tier: persona, display_name: tag } } });
  return { token: r.json?.access_token, id: r.json?.user?.id };
}

const code = (m) => m.title.split(" · ")[0];
const course = (t) => CURRICULUM.find((c) => c.track === t);
const mod = (c) => CURRICULUM.flatMap((x) => x.modules).find((m) => code(m) === c);
const answers = (a, wrong = false) => Object.fromEntries(a.items.map((it) => [it.id, it.itemType === "single_choice" ? (wrong ? "z" : it.key.correct) : wrong ? "0.00" : it.key.expected]));

async function readAllLessons(u, track, skip = []) {
  for (const m of course(track).modules) for (const l of m.lessons) {
    if (skip.includes(code(m))) continue;
    await rpc("edu_complete_lesson", { p_lesson: l.id, p_seconds: 60, p_key: randomUUID() }, u.token);
  }
}
async function passChecks(u, track) {
  let last;
  for (const m of course(track).modules) {
    const a = m.assessment;
    if (!a || !["knowledge_check", "scenario"].includes(a.kind)) continue;
    const s = (await rpc("edu_start_attempt", { p_assessment: a.id, p_locale: "en" }, u.token)).json;
    last = (await rpc("edu_submit_attempt", { p_attempt: s.attemptId, p_responses: answers(a), p_key: randomUUID() }, u.token)).json;
  }
  return last;
}
const readiness = async (u, locale = "en") => (await rpc("edu_readiness", { p_locale: locale }, u.token)).json;
const credState = (r, t) => r.credentials.find((c) => c.type === t)?.state;
const action = (r, a) => r.actions.find((x) => x.action === a);

console.log("1. Public catalog and the answer key");
const cat = (await rpc("edu_catalog", { p_locale: "vi" })).json;
ok(cat?.courses?.length === 6, "anon reads the catalog (6 tracks)");
const d5 = cat.courses.find((c) => c.track === "D").modules.find((m) => m.code === "D5").lessons[0];
ok(d5.locale === "vi" && d5.localeResolvedFrom === null && d5.bodyMd.includes("10.5–12.5 %"), "Track D resolves in Vietnamese with the Exhibit A band rendered from policy");
const a1 = cat.courses.find((c) => c.track === "A").modules[0].lessons[0];
ok(a1.locale === "en", "a lesson with no Vietnamese text falls back to English");
ok(!JSON.stringify(cat).match(/"correct"|"expected"/), "catalog carries no answer key");
const anonKeys = await http("/rest/v1/edu_assessment_keys?select=*");
ok(anonKeys.status >= 400 || (Array.isArray(anonKeys.json) && anonKeys.json.length === 0), "anon cannot read edu_assessment_keys", anonKeys.status);
const preview = (await rpc("edu_readiness", { p_locale: "fr" })).json;
ok(preview?.preview === true && preview.learnerId === null && preview.credentials.every((c) => c.state === "not_held"), "signed out, readiness is a preview with no user data");
ok(preview.actions.find((x) => x.action === "cupping.independent_standard_check").sentence.startsWith("Vous êtes bloqué pour"), "preview block sentence is server-assembled in French");

console.log("2. Farmer — Track D, idempotent completion, server grading");
const farmer = await user("farmer", "farmer");
ok(!!farmer.token, "farmer signed up");
const authKeys = await http("/rest/v1/edu_assessment_keys?select=*", { token: farmer.token });
ok(authKeys.status >= 400 || (Array.isArray(authKeys.json) && authKeys.json.length === 0), "signed-in learner cannot read edu_assessment_keys", authKeys.status);
let r = await readiness(farmer, "vi");
ok(r.credentials.every((c) => c.state === "not_held"), "fresh learner holds nothing");
const cup = action(r, "cupping.independent_standard_check");
ok(cup.mode === "block" && cup.allowed === false && cup.sentence.startsWith("Bạn bị chặn khi"), "money-adjacent cupping gate blocks, sentence localized (vi)", cup);
ok(cup.sentence.includes("Chuyên viên thử nếm bậc 2") && /\(\d+ phút\)/.test(cup.sentence), "block names the credential and the time to remedy", cup.sentence);
const ocr = action(r, "documents.acceptOcr");
ok(ocr.mode === "warn" && ocr.allowed === true, "non-money gate warns instead of blocking");
const floor = (await rpc("edu_can", { p_action: "payments.floor_payment_release", p_locale: "en" }, farmer.token)).json;
ok(floor.allowed === true && floor.mode === "ok", "floor payment is never gated");

const d1 = mod("D1");
const key = randomUUID();
for (let i = 0; i < 3; i++) await rpc("edu_complete_lesson", { p_lesson: d1.lessons[0].id, p_seconds: 90, p_key: key }, farmer.token);
await rpc("edu_complete_lesson", { p_lesson: d1.lessons[0].id, p_seconds: 90, p_key: randomUUID() }, farmer.token);
ok(sql(`select count(*) from edu_lesson_progress p join edu_enrollments e on e.id=p.enrollment_id where e.user_id='${farmer.id}' and p.lesson_id='${d1.lessons[0].id}'`) === "1", "triple sync + a second key = one progress row");
ok(sql(`select count(*) from edu_outbox where event_type='education.lesson.completed' and user_id='${farmer.id}'`) === "1", "one lesson.completed event");

const start = (await rpc("edu_start_attempt", { p_assessment: d1.assessment.id, p_locale: "vi" }, farmer.token)).json;
ok(start.items.length === 2 && start.items[0].prompt.startsWith("Khi nào") && !JSON.stringify(start).includes("correct"), "attempt items arrive in Vietnamese without the key");
const wrong = (await rpc("edu_submit_attempt", { p_attempt: start.attemptId, p_responses: answers(d1.assessment, true), p_key: randomUUID() }, farmer.token)).json;
ok(wrong.passed === false && Number(wrong.score) === 0, "wrong answers fail on the server");
const again = (await rpc("edu_submit_attempt", { p_attempt: start.attemptId, p_responses: answers(d1.assessment), p_key: randomUUID() }, farmer.token)).json;
ok(again.duplicate === true && again.passed === false, "re-submitting a graded attempt returns the stored result");
const s2 = (await rpc("edu_start_attempt", { p_assessment: d1.assessment.id }, farmer.token)).json;
ok(s2.attemptNo === 2, "next attempt is attempt 2");
const right = (await rpc("edu_submit_attempt", { p_attempt: s2.attemptId, p_responses: answers(d1.assessment), p_key: randomUUID() }, farmer.token)).json;
ok(right.passed === true && Number(right.score) === 100, "correct answers pass at 100.00");
const prac = await rpc("edu_start_attempt", { p_assessment: mod("A2").assessment.id }, farmer.token);
ok(prac.status >= 400, "a practical cannot be sat in the app");

const signEarly = await rpc("edu_sign_attestation", { p_type: "collector_passthrough", p_signed_name: "Test Farmer", p_content_version: 1 }, farmer.token);
ok(signEarly.status >= 400, "attestation refused before reading D8");
await readAllLessons(farmer, "D");
await passChecks(farmer, "D");
r = await readiness(farmer);
ok(credState(r, "PRODUCER_ONBOARDED") === "active", "PRODUCER_ONBOARDED issued after Track D (advisory)");
ok(r.credentials.find((c) => c.type === "PRODUCER_ONBOARDED").isGating === false, "PRODUCER_ONBOARDED is not gating");
const signed = (await rpc("edu_sign_attestation", { p_type: "collector_passthrough", p_signed_name: "Test Farmer", p_content_version: 1 }, farmer.token)).json;
ok(signed?.credential?.event === "issued", "signed attestation issues COLLECTOR_PASSTHROUGH_ATTESTED", signed);
r = await readiness(farmer);
ok(action(r, "partners.collector_status").mode === "ok", "collector partner status now allowed");

{
  let atB = 0, n = 0;
  for (const m of course("C").modules) {
    if (!m.assessment) continue;
    const s = (await rpc("edu_start_attempt", { p_assessment: m.assessment.id }, farmer.token)).json;
    for (const it of s.items) if (it.options) { n++; const k = m.assessment.items.find((x) => x.id === it.id).key.correct; if (it.options[1].id === k) atB++; }
  }
  ok(n > 10 && atB / n < 0.6, "answer positions are shuffled per attempt (" + atB + "/" + n + " correct answers in position B)");
}
console.log("3. Assessors, practicals, Track A");
const qc = await user("qcmanager", "roaster");
const assessor = await user("qgrader", "roaster");
const cupper = await user("cupper", "roaster");
sql(`insert into edu_staff_roles (user_id, role) values ('${qc.id}', 'qc_manager')`);
ok((await rpc("edu_record_external_credential", { p_subject: assessor.id, p_type: "CUPPER_TIER_1", p_external_ref: "Q-TEST", p_expires_at: new Date(Date.now() + 900 * 86400e3).toISOString() }, cupper.token)).status >= 400, "only a QC manager records an external licence");
const ext = await rpc("edu_record_external_credential", { p_subject: assessor.id, p_type: "CUPPER_TIER_1", p_external_ref: "Q-TEST", p_expires_at: new Date(Date.now() + 900 * 86400e3).toISOString() }, qc.token);
ok(ext.status === 200, "QC manager records the Q-Grader licence", ext.text);
const a2 = mod("A2").assessment, a3 = mod("A3").assessment, a4 = mod("A4").assessment;
ok((await rpc("edu_record_practical", { p_assessment: a2.id, p_subject: cupper.id, p_measured: { identified: 16, presented: 20 }, p_pass: true, p_key: randomUUID() }, qc.token)).status >= 400, "a practical needs an assessor holding CUPPER_TIER_1");
ok((await rpc("edu_record_practical", { p_assessment: a2.id, p_subject: assessor.id, p_measured: { identified: 20, presented: 20 }, p_pass: true, p_key: randomUUID() }, assessor.token)).status >= 400, "an assessor cannot assess themselves");
const p15 = (await rpc("edu_record_practical", { p_assessment: a2.id, p_subject: cupper.id, p_measured: { identified: 15, presented: 20 }, p_pass: true, p_key: randomUUID() }, assessor.token)).json;
ok(p15.passed === false, "15 of 20 fails even if the checkbox says pass — policy decides", p15);
const p16 = (await rpc("edu_record_practical", { p_assessment: a2.id, p_subject: cupper.id, p_measured: { identified: 16, presented: 20 }, p_pass: false, p_key: randomUUID() }, assessor.token)).json;
ok(p16.passed === true && Number(p16.score) === 80, "16 of 20 passes at the policy bar (80.00)");
await rpc("edu_record_practical", { p_assessment: a3.id, p_subject: cupper.id, p_measured: { placed: 42 }, p_pass: true, p_key: randomUUID() }, assessor.token);
const a4bad = (await rpc("edu_record_practical", { p_assessment: a4.id, p_subject: cupper.id, p_measured: { selfVariance: 1.8, panelDelta: 0.9 }, p_pass: true, p_key: randomUUID() }, assessor.token)).json;
ok(a4bad.passed === false, "A4 self-variance beyond the limit fails");
await rpc("edu_record_practical", { p_assessment: a4.id, p_subject: cupper.id, p_measured: { selfVariance: 1.2, panelDelta: 1.1 }, p_pass: true, p_key: randomUUID() }, assessor.token);
await readAllLessons(cupper, "A");
await passChecks(cupper, "A");
r = await readiness(cupper);
ok(credState(r, "CUPPER_TIER_2") === "active", "CUPPER_TIER_2 issued once lessons, checks and witnessed practicals are complete", r.credentials);
ok(action(r, "cupping.independent_standard_check").mode === "ok", "cupping gate opens");

console.log("4. Drift — probation, lapse, privacy");
const pts = (d) => Array.from({ length: 4 }, (_, i) => ({ lotCode: `LOT-${i}`, expected: 84, observed: 84 + d }));
const k1 = randomUUID();
const drift1 = (await rpc("edu_record_calibration", { p_kind: "cupping", p_subject: cupper.id, p_points: pts(3.5), p_key: k1 }, qc.token)).json;
ok(drift1.breach === true, "mean |delta| 3.50 > 3.00 is a breach");
ok((await rpc("edu_record_calibration", { p_kind: "cupping", p_subject: cupper.id, p_points: pts(3.5), p_key: k1 }, qc.token)).json.duplicate === true, "re-sent calibration is idempotent");
r = await readiness(cupper);
ok(credState(r, "CUPPER_TIER_2") === "probation" && action(r, "cupping.independent_standard_check").mode === "warn", "one breach → probation, the gate warns");
const otherSees = await http(`/rest/v1/edu_calibration_points?user_id=eq.${cupper.id}&select=*`, { token: farmer.token });
ok(Array.isArray(otherSees.json) && otherSees.json.length === 0, "another user cannot read the drift data");
const ownSees = await http(`/rest/v1/edu_calibration_points?select=delta`, { token: cupper.token });
ok(ownSees.json?.length === 4, "the cupper sees their own points");
const qcSees = await http(`/rest/v1/edu_calibration_points?user_id=eq.${cupper.id}&select=delta`, { token: qc.token });
ok(qcSees.json?.length === 4, "the QC manager sees them");
ok(sql(`select count(*) from edu_outbox where event_type='education.credential.drift_flagged' and user_id='${cupper.id}' and restricted`) !== "0", "drift_flagged is a restricted event");
await rpc("edu_record_calibration", { p_kind: "cupping", p_subject: cupper.id, p_points: pts(3.2), p_key: randomUUID() }, qc.token);
await rpc("edu_record_calibration", { p_kind: "cupping", p_subject: cupper.id, p_points: pts(-3.4), p_key: randomUUID() }, qc.token);
r = await readiness(cupper);
const lapsedGate = action(r, "cupping.independent_standard_check");
ok(credState(r, "CUPPER_TIER_2") === "lapsed" && lapsedGate.mode === "block", "sustained breach lapses the credential and blocks", lapsedGate);
ok(sql(`select count(*) from edu_credentials where user_id='${cupper.id}' and credential_type='CUPPER_TIER_2'`) === "1", "lapsed is a state — the credential row survives");
const requiz = await passChecks(cupper, "A");
ok(credState(await readiness(cupper), "CUPPER_TIER_2") === "lapsed", "a quiz does not reinstate a drift-lapsed credential", requiz?.credential);

console.log("5. Override — reason-required, audited");
ok((await rpc("edu_override", { p_subject: cupper.id, p_action: "cupping.independent_standard_check", p_reason: "Friday", p_hours: 4 }, qc.token)).status >= 400, "a short reason is refused");
ok((await rpc("edu_override", { p_subject: cupper.id, p_action: "cupping.independent_standard_check", p_reason: "Panel short-staffed; supervised by Q-Grader on shift", p_hours: 4 }, cupper.token)).status >= 400, "a learner cannot override themselves");
const ov = await rpc("edu_override", { p_subject: cupper.id, p_action: "cupping.independent_standard_check", p_reason: "Panel short-staffed; supervised by Q-Grader on shift", p_hours: 4 }, qc.token);
ok(ov.status === 200, "QC manager grants a 4-hour override");
const ovGate = (await rpc("edu_can", { p_action: "cupping.independent_standard_check", p_locale: "de" }, cupper.token)).json;
ok(ovGate.mode === "override" && ovGate.allowed === true, "the gate honours the override");
ok(sql(`select count(*) from edu_credential_events e join edu_credentials c on c.id=e.credential_id where c.user_id='${cupper.id}' and e.event_type='override'`) === "1", "override is in the credential's event log");
await rpc("edu_record_calibration", { p_kind: "cupping", p_subject: cupper.id, p_points: pts(0.5), p_key: randomUUID() }, qc.token);
ok(credState(await readiness(cupper), "CUPPER_TIER_2") === "active", "an in-band calibration reinstates the credential");

console.log("5b. Point of work — Intake QC cup score needs CUPPER_TIER_2");
const qi = (cupScore) => ({ lot_id: randomUUID(), inspector: "e2e", moisture_pct: 11.2, water_activity: 0.6, defects_cat1: 0, defects_cat2: 2, screen_size: 16, cup_score: cupScore, verdict: cupScore == null ? "hold" : "accepted" });
const anonCup = await http("/rest/v1/quality_inspections", { method: "POST", body: qi(84.5) });
ok(anonCup.status >= 400 && /blocked from recording a cup score/.test(anonCup.text), "anon cannot record a cup score", anonCup.text);
const farmerCup = await http("/rest/v1/quality_inspections", { method: "POST", token: farmer.token, body: qi(84.5) });
ok(farmerCup.status >= 400 && /Missing: Cupper Tier 2/.test(farmerCup.text), "a learner without CUPPER_TIER_2 is refused with the block sentence", farmerCup.text);
const holdOk = await http("/rest/v1/quality_inspections", { method: "POST", token: farmer.token, body: qi(null) });
ok(holdOk.status < 300, "an inspection without a cup score (hold) still files", holdOk.text);
const cupperCup = await http("/rest/v1/quality_inspections", { method: "POST", token: cupper.token, body: qi(84.5) });
ok(cupperCup.status < 300, "a CUPPER_TIER_2 holder records the cup score", cupperCup.text);

console.log("6. Track E first — DOC_OPERATOR via monthly calibration");
const op = await user("operator", "shop");
await readAllLessons(op, "E");
await passChecks(op, "E");
r = await readiness(op);
ok(credState(r, "DOC_OPERATOR") === "not_held", "E1–E7 alone do not issue DOC_OPERATOR (calibration outstanding)");
const docs = (n, agree) => Array.from({ length: n }, (_, i) => ({ documentRef: `DOC-${i}`, expected: 1, observed: i < agree ? 1 : 0 }));
const lowCal = (await rpc("edu_record_calibration", { p_kind: "documents", p_subject: op.id, p_points: docs(20, 17), p_key: randomUUID() }, qc.token)).json;
ok(lowCal.passed === false && Number(lowCal.agreement) === 85, "85 % agreement is below the 90 % target");
const goodCal = (await rpc("edu_record_calibration", { p_kind: "documents", p_subject: op.id, p_points: docs(20, 19), p_key: randomUUID() }, qc.token)).json;
ok(goodCal.passed === true && goodCal.credential?.event === "issued", "95 % agreement issues DOC_OPERATOR", goodCal);
r = await readiness(op);
const exp = new Date(r.credentials.find((c) => c.type === "DOC_OPERATOR").expiresAt);
ok(Math.round((exp - Date.now()) / 86400e3) === 31, "DOC_OPERATOR runs for the monthly term (31 days)");
ok(action(r, "documents.acceptOcr").mode === "ok", "acceptOcr allowed once DOC_OPERATOR is held");

console.log("7. Scheduled scan — expiring 30/7/1, lapsed, stale; append-only log");
sql(`update edu_credentials set expires_at = now() + interval '6 days 23 hours' where user_id='${op.id}' and credential_type='DOC_OPERATOR'`);
const n1 = Number(sql("select public.edu_scan_credentials()"));
const n2 = Number(sql("select public.edu_scan_credentials()"));
ok(n1 >= 1 && sql(`select count(*) from edu_outbox where event_type='education.credential.expiring' and user_id='${op.id}'`) === "1", "7-day notice emitted once", { n1 });
ok(n2 === 0 || sql(`select count(*) from edu_outbox where event_type='education.credential.expiring' and user_id='${op.id}'`) === "1", "a second scan does not repeat it");
sql(`update edu_credentials set expires_at = now() - interval '1 hour' where user_id='${op.id}' and credential_type='DOC_OPERATOR'`);
sql("select public.edu_scan_credentials()");
ok(sql(`select count(*) from edu_outbox where event_type='education.credential.lapsed' and user_id='${op.id}'`) === "1", "expiry emits credential.lapsed");
r = await readiness(op);
ok(credState(r, "DOC_OPERATOR") === "lapsed" && action(r, "documents.acceptOcr").mode === "warn", "lapsed DOC_OPERATOR warns (not money-adjacent)");
sql(`update edu_courses set content_version = 2 where slug='track-d-producer-collector'`);
r = await readiness(farmer);
ok(credState(r, "PRODUCER_ONBOARDED") === "stale", "a superseded content version makes the credential stale");
sql("select public.edu_scan_credentials()"); sql("select public.edu_scan_credentials()");
ok(sql(`select count(*) from edu_outbox where event_type='education.credential.stale' and user_id='${farmer.id}'`) === "2", "stale emitted once per credential (PRODUCER_ONBOARDED, COLLECTOR_PASSTHROUGH_ATTESTED)");
sql(`update edu_courses set content_version = 1 where slug='track-d-producer-collector'`);
ok(/append-only/.test(sqlErr(`update edu_credential_events set reason='x' where user_id='${farmer.id}'`) ?? ""), "credential events cannot be edited");
ok(/append-only/.test(sqlErr(`delete from edu_credential_events where user_id='${farmer.id}'`) ?? ""), "credential events cannot be deleted while the credential exists");
ok(/stored-XSS|check constraint/.test(sqlErr(`insert into edu_lesson_content (lesson_id, locale, content_version, title, body_md, translated_from_version, translation_status) select id, 'de', 1, 'x', '<script>alert(1)</script>', 1, 'machine' from edu_lessons limit 1`) ?? ""), "HTML script in body_md is rejected");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
