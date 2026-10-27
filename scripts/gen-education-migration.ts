/**
 * Generates, from the TypeScript curriculum (single source of truth):
 *
 *   supabase/migrations/20261022000000_education.sql
 *     tables, RLS, the security-definer API (spec §8), the scheduled
 *     credential scan (spec §9) and seeds for policy, i18n and content.
 *   src/lib/education/catalog.generated.ts
 *     the public catalog the browser bundles — lessons and assessment
 *     metadata, never an answer key (spec §7).
 *
 *   node scripts/gen-education-migration.ts
 *
 * Refuses to write anything while the content audit (spec §4.4) has
 * findings or the Vietnamese Track D content drifts from the English shape.
 */
import { writeFileSync } from "node:fs";
import { CURRICULUM, flatAssessments, type CourseSeed, type ModuleSeed } from "../src/lib/education/curriculum.ts";
import { CREDENTIAL_SPECS, GATED_ACTIONS, PRACTICAL_ASSESSOR, policyValues } from "../src/lib/education/policy.ts";
import { allEntries, LOCALES, legalReviewRequired } from "../src/lib/education/i18n.ts";
import { VI_TRACK_D } from "../src/lib/education/content.vi.ts";
import { auditText, PROMPT_RULES } from "../src/lib/education/audit.ts";

const q = (s: string | null | undefined) => (s == null ? "null" : `'${s.replace(/'/g, "''")}'`);
const j = (v: unknown) => `${q(JSON.stringify(v))}::jsonb`;
const arr = (xs: string[]) => (xs.length ? `array[${xs.map(q).join(", ")}]::text[]` : `'{}'::text[]`);

export const moduleCode = (m: ModuleSeed) => m.title.split(" · ")[0];
export const moduleTitle = (m: ModuleSeed) => m.title.split(" · ").slice(1).join(" · ");

/* ------------------------------------------------------------ preflight */

const findings = [];
for (const c of CURRICULUM) {
  for (const m of c.modules) {
    for (const l of m.lessons) findings.push(...auditText(`${moduleCode(m)} lesson "${l.title}"`, `${l.title}\n${l.bodyMd}`));
    for (const it of m.assessment?.items ?? []) findings.push(...auditText(`${moduleCode(m)} item "${it.prompt}"`, it.prompt, PROMPT_RULES));
  }
}
for (const [code, vi] of Object.entries(VI_TRACK_D)) {
  const m = CURRICULUM.find((c) => c.track === "D")!.modules.find((x) => moduleCode(x) === code);
  if (!m) throw new Error(`vi content for unknown module ${code}`);
  findings.push(...auditText(`vi ${code}`, `${vi.lessonTitle}\n${vi.bodyMd}`));
  const items = m.assessment?.items ?? [];
  if (vi.items.length !== items.length) throw new Error(`vi ${code}: ${vi.items.length} items, English has ${items.length}`);
  vi.items.forEach((v, i) => {
    const opts = (items[i].key.options as unknown[] | undefined) ?? [];
    if (v.options.length !== opts.length) throw new Error(`vi ${code} item ${i + 1}: option count differs`);
    findings.push(...auditText(`vi ${code} item ${i + 1}`, v.prompt, PROMPT_RULES));
  });
}
if (findings.length) {
  console.error("Content audit failed — thresholds must be {{policy.<key>}} tokens:");
  for (const f of findings) console.error(`  ${f.where}: ${f.rule} — ${f.match}`);
  process.exit(1);
}

/* ------------------------------------------------------------ seed rows */

const courseRows: string[] = [];
const moduleRows: string[] = [];
const lessonRows: string[] = [];
const contentRows: string[] = [];
const assessmentRows: string[] = [];
const itemRows: string[] = [];
const keyRows: string[] = [];
const itemContentRows: string[] = [];

const assessments = flatAssessments();

for (const c of CURRICULUM) {
  const spec = c.credentialType ? CREDENTIAL_SPECS.find((s) => s.credentialType === c.credentialType) : undefined;
  courseRows.push(
    `  (${q(c.id)}, ${q(c.slug)}, ${q(c.track)}, ${q(`track.${c.track}`)}, ${q(c.title)}, ${q(c.audience)}, ${q(c.credentialType)}, ${c.isGating}, ${c.optional}, ${spec?.renewalTermDays ?? "null"}, 1)`
  );
  c.modules.forEach((m, mi) => {
    const code = moduleCode(m);
    moduleRows.push(`  (${q(m.id)}, ${q(c.id)}, ${mi + 1}, ${q(code)}, ${q(`module.${code}`)}, ${q(moduleTitle(m))}, ${q(m.sourceRef)})`);
    m.lessons.forEach((l, li) => {
      const legal = legalReviewRequired(l.sourceRef) || /\bEUDR|CSDDD|CSRD\b/.test(l.bodyMd);
      lessonRows.push(`  (${q(l.id)}, ${q(m.id)}, ${li + 1}, ${q(`lesson.${code}.${li + 1}`)}, ${l.estMinutes}, 1, ${q(l.sourceRef)}, ${j(c.track === "D" ? [{ kind: "tts", locale: "vi", bytes: 0 }] : [])})`);
      contentRows.push(`  (${q(l.id)}, 'en', 1, ${q(l.title)}, ${q(l.bodyMd)}, null, 'en', null, 'source', null, ${legal}, false)`);
      const vi = c.track === "D" ? VI_TRACK_D[code] : undefined;
      if (vi && li === 0) {
        contentRows.push(`  (${q(l.id)}, 'vi', 1, ${q(vi.lessonTitle)}, ${q(vi.bodyMd.trim())}, 1, 'en', null, 'machine', 'en', true, true)`);
      }
    });
  });
}

for (const a of assessments) {
  const course = CURRICULUM.find((c) => c.id === a.courseId)!;
  const mod = course.modules.find((m) => m.id === a.moduleId)!;
  const code = moduleCode(mod);
  const recurring = a.title.includes("(recurring)");
  assessmentRows.push(`  (${q(a.id)}, ${q(a.moduleId)}, ${q(a.kind)}, ${q(a.title)}, ${q(a.policyRef)}, 1, ${recurring})`);
  const vi = course.track === "D" ? VI_TRACK_D[code] : undefined;
  a.items.forEach((it, ii) => {
    const options = (it.key.options as Array<{ id: string; text: string }> | undefined) ?? null;
    itemRows.push(`  (${q(it.id)}, ${q(a.id)}, ${ii + 1}, ${q(it.prompt)}, ${q(it.itemType)}, ${options ? j(options) : "null"})`);
    const key = it.itemType === "single_choice" ? { correct: it.key.correct } : { expected: it.key.expected };
    keyRows.push(`  (${q(it.id)}, ${j(key)}, ${it.tolerance == null ? "null" : it.tolerance})`);
    if (vi && options) {
      const v = vi.items[ii];
      const viOptions = options.map((o, oi) => ({ id: o.id, text: v.options[oi] }));
      itemContentRows.push(`  (${q(it.id)}, 'vi', ${q(v.prompt)}, ${j(viOptions)}, 'machine')`);
    }
  });
}

const policyRows = Object.entries(policyValues()).map(([k, v]) => `  (${q(k)}, ${q(v)})`);
const localeRows = LOCALES.map(
  (l) => `  (${q(l.code)}, ${q(l.label)}, ${arr(l.fallback)}, ${q(l.variantOf ?? null)}, ${q(l.orthography ?? null)}, ${q(l.scope ?? null)}, ${q(l.authoritative ?? null)}, ${q(l.speech)})`
);
const i18nRows = allEntries().map((e) => `  (${q(e.locale)}, ${q(e.key)}, ${q(e.value)}, ${q(e.status)}, ${q(e.variantOf ?? null)})`);
const credentialRows = CREDENTIAL_SPECS.map(
  (s) => `  (${q(s.credentialType)}, ${q(s.courseSlug)}, ${s.renewalTermDays ?? "null"}, ${s.isGating}, ${q(s.issuance)}, ${q(PRACTICAL_ASSESSOR[CURRICULUM.find((c) => c.slug === s.courseSlug)?.track ?? ""] ?? null)})`
);
const actionRows = GATED_ACTIONS.map(
  (g) => `  (${q(g.action)}, ${q(g.requiresCredential)}, ${g.moneyAdjacent}, ${q(g.labelKey)}, ${q(g.label)}, ${q(g.remedyModule)}, ${q(g.surface)})`
);

/* ------------------------------------------------------------ SQL */

const sql = `-- AUCTUM Education (curriculum spec v1 + localization addendum v1.1).
-- Generated by scripts/gen-education-migration.ts from src/lib/education — do not hand-edit.
--
-- Credentials gate authority server-side (spec §5); the answer key lives in
-- edu_assessment_keys, which no client role can read (spec §7); every
-- threshold is read from edu_policy (spec §4.4); credential history is an
-- append-only event log (spec §7); drift data is private to the person and
-- the QC manager (spec §5.3); education never feeds Trust (spec §12.4) —
-- nothing here is read by any trust computation.

begin;

create extension if not exists pgcrypto with schema extensions;

/* ================================================================ reference */

create table if not exists public.edu_policy (
  key text primary key,
  value text not null
);

create table if not exists public.edu_locales (
  code text primary key,
  label text not null,
  fallback text[] not null default '{}',
  variant_of text,
  orthography text,
  scope text,
  authoritative text,
  speech text not null
);

create table if not exists public.edu_i18n (
  locale text not null references public.edu_locales (code) on delete cascade,
  key text not null,
  value text not null,
  translation_status text not null check (translation_status in ('source', 'supplied', 'machine', 'human_reviewed', 'native_reviewed', 'legal_reviewed')),
  variant_of text,
  primary key (locale, key)
);

create table if not exists public.edu_credential_types (
  credential_type text primary key,
  course_slug text,
  renewal_term_days int,
  is_gating boolean not null,
  issuance text not null check (issuance in ('track', 'external', 'practical', 'attestation')),
  practical_assessor text
);

create table if not exists public.edu_gated_actions (
  action text primary key,
  requires_credential text not null references public.edu_credential_types (credential_type),
  money_adjacent boolean not null,
  label_key text not null,
  label_en text not null,
  remedy_module text not null,
  surface text
);

/* ================================================================ content */

create table if not exists public.edu_courses (
  id uuid primary key,
  slug text not null unique,
  track text not null check (track in ('A', 'B', 'C', 'D', 'E', 'F', 'G')),
  title_key text not null,
  title_en text not null,
  audience text not null,
  credential_type text references public.edu_credential_types (credential_type),
  is_gating boolean not null,
  optional boolean not null default false,
  renewal_term_days int,
  content_version int not null default 1,
  status text not null default 'published' check (status in ('draft', 'published', 'retired')),
  created_at timestamptz not null default now()
);

create table if not exists public.edu_modules (
  id uuid primary key,
  course_id uuid not null references public.edu_courses (id) on delete cascade,
  ordinal int not null,
  code text not null unique,
  title_key text not null,
  title_en text not null,
  source_ref text not null
);

create table if not exists public.edu_lessons (
  id uuid primary key,
  module_id uuid not null references public.edu_modules (id) on delete cascade,
  ordinal int not null,
  title_key text not null,
  est_minutes int not null check (est_minutes > 0),
  content_version int not null default 1,
  source_ref text not null,
  media_manifest_json jsonb not null default '[]'::jsonb
);

-- body_md is markdown, never HTML (spec §7: stored-XSS surface).
create table if not exists public.edu_lesson_content (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.edu_lessons (id) on delete cascade,
  locale text not null references public.edu_locales (code),
  content_version int not null,
  title text not null,
  body_md text not null check (body_md !~* '<\\s*(script|iframe|object|embed|style|img|svg)'),
  translated_from_version int,
  source_locale text not null default 'en',
  locale_variant_of text,
  translation_status text not null,
  fallback_locale text,
  legal_review_required boolean not null default false,
  native_review_required boolean not null default false,
  unique (lesson_id, locale, content_version),
  check (locale = 'en' or translated_from_version is not null)
);

create table if not exists public.edu_assessments (
  id uuid primary key,
  module_id uuid not null references public.edu_modules (id) on delete cascade,
  kind text not null check (kind in ('knowledge_check', 'scenario', 'practical', 'calibration')),
  title text not null,
  policy_ref text,
  content_version int not null default 1,
  recurring boolean not null default false
);

create table if not exists public.edu_assessment_items (
  id uuid primary key,
  assessment_id uuid not null references public.edu_assessments (id) on delete cascade,
  ordinal int not null,
  prompt text not null,
  item_type text not null check (item_type in ('single_choice', 'numeric')),
  options jsonb
);

-- The answer key. No grant to anon/authenticated and no RLS policy: only
-- the security-definer grader reads it.
create table if not exists public.edu_assessment_keys (
  item_id uuid primary key references public.edu_assessment_items (id) on delete cascade,
  key_json jsonb not null,
  tolerance numeric(5, 2)
);

create table if not exists public.edu_item_content (
  item_id uuid not null references public.edu_assessment_items (id) on delete cascade,
  locale text not null references public.edu_locales (code),
  prompt text not null,
  options jsonb,
  translation_status text not null,
  primary key (item_id, locale)
);

/* ================================================================ learners */

create table if not exists public.edu_staff_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('qc_manager', 'admin')),
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);

create table if not exists public.edu_enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  course_id uuid not null references public.edu_courses (id) on delete cascade,
  state text not null default 'active' check (state in ('active', 'completed', 'withdrawn')),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (user_id, course_id)
);

create table if not exists public.edu_lesson_progress (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.edu_enrollments (id) on delete cascade,
  lesson_id uuid not null references public.edu_lessons (id) on delete cascade,
  state text not null default 'completed' check (state in ('started', 'completed')),
  seconds_spent int not null default 0 check (seconds_spent >= 0),
  content_version int not null default 1,
  idempotency_key text not null unique,
  completed_at timestamptz,
  unique (enrollment_id, lesson_id)
);

create table if not exists public.edu_assessment_attempts (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.edu_assessments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  attempt_no int not null,
  state text not null default 'started' check (state in ('started', 'graded')),
  score numeric(5, 2),
  passed boolean,
  breakdown jsonb,
  assessor_user_id uuid references auth.users (id),
  measured_json jsonb,
  content_version int not null default 1,
  idempotency_key text unique,
  started_at timestamptz not null default now(),
  graded_at timestamptz,
  unique (assessment_id, user_id, attempt_no),
  check (assessor_user_id is null or assessor_user_id <> user_id)
);

create table if not exists public.edu_credentials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  credential_type text not null references public.edu_credential_types (credential_type),
  issued_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  issued_by_user_id uuid references auth.users (id),
  content_version_set_json jsonb not null default '{}'::jsonb,
  external_ref text,
  drift_breaches int not null default 0 check (drift_breaches >= 0),
  updated_at timestamptz not null default now(),
  unique (user_id, credential_type)
);

-- Append-only: the log is the truth, the credential row is a projection.
create table if not exists public.edu_credential_events (
  id bigint generated always as identity primary key,
  credential_id uuid not null references public.edu_credentials (id) on delete cascade,
  user_id uuid not null,
  event_type text not null check (event_type in ('issued', 'renewed', 'expiring', 'drift_flagged', 'suspended', 'reinstated', 'lapsed', 'stale', 'override')),
  occurred_at timestamptz not null default now(),
  actor_user_id uuid,
  reason text,
  evidence_json jsonb not null default '{}'::jsonb,
  restricted boolean not null default false
);

-- Rows are never edited; they are deleted only with their credential (account erasure cascades).
create or replace function public.edu_events_append_only() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.edu_credentials where id = old.credential_id) then
    return old;
  end if;
  raise exception 'edu_credential_events is append-only';
end $$;

drop trigger if exists edu_events_no_update on public.edu_credential_events;
create trigger edu_events_no_update before update or delete on public.edu_credential_events
  for each row execute function public.edu_events_append_only();

create table if not exists public.edu_calibration_sessions (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('cupping', 'documents')),
  subject_user_id uuid not null references auth.users (id) on delete cascade,
  opened_by uuid not null references auth.users (id),
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  result numeric(5, 2)
);

-- No polymorphic FK (spec §7): subject_type plus typed nullable columns.
create table if not exists public.edu_calibration_points (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.edu_calibration_sessions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  subject_type text not null check (subject_type in ('cup', 'document')),
  lot_code text,
  document_ref text,
  expected numeric(5, 2) not null,
  observed numeric(5, 2) not null,
  delta numeric(5, 2) generated always as (observed - expected) stored,
  recorded_at timestamptz not null default now(),
  check ((subject_type = 'cup' and lot_code is not null and document_ref is null)
      or (subject_type = 'document' and document_ref is not null and lot_code is null))
);

create table if not exists public.edu_attestations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  attestation_type text not null check (attestation_type in ('collector_passthrough')),
  signed_name text not null,
  signed_at timestamptz not null default now(),
  content_version int not null,
  statement_sha256 text not null
);

create table if not exists public.edu_overrides (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null references public.edu_gated_actions (action),
  reason text not null check (length(btrim(reason)) >= 10),
  granted_by uuid not null references auth.users (id),
  granted_at timestamptz not null default now(),
  expires_at timestamptz not null
);

-- Transactional outbox (spec §9): idempotent on dedupe_key.
create table if not exists public.edu_outbox (
  id bigint generated always as identity primary key,
  event_id uuid not null default gen_random_uuid() unique,
  event_type text not null,
  user_id uuid,
  payload jsonb not null default '{}'::jsonb,
  restricted boolean not null default false,
  dedupe_key text unique,
  created_at timestamptz not null default now(),
  published_at timestamptz
);

create index if not exists edu_progress_enrollment on public.edu_lesson_progress (enrollment_id);
create index if not exists edu_attempts_user on public.edu_assessment_attempts (user_id, assessment_id);
create index if not exists edu_events_credential on public.edu_credential_events (credential_id, occurred_at);
create index if not exists edu_points_user on public.edu_calibration_points (user_id, recorded_at);

/* ================================================================ privileges + RLS */

do $$
declare t text;
begin
  foreach t in array array[
    'edu_policy','edu_locales','edu_i18n','edu_credential_types','edu_gated_actions','edu_courses','edu_modules',
    'edu_lessons','edu_lesson_content','edu_assessments','edu_assessment_items','edu_assessment_keys','edu_item_content',
    'edu_staff_roles','edu_enrollments','edu_lesson_progress','edu_assessment_attempts','edu_credentials',
    'edu_credential_events','edu_calibration_sessions','edu_calibration_points','edu_attestations','edu_overrides','edu_outbox']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
  -- Published content is public reading.
  foreach t in array array[
    'edu_policy','edu_locales','edu_i18n','edu_credential_types','edu_gated_actions','edu_courses','edu_modules',
    'edu_lessons','edu_lesson_content','edu_assessments','edu_assessment_items','edu_item_content']
  loop
    execute format('grant select on table public.%I to anon, authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select to anon, authenticated using (true)', t || '_read', t);
  end loop;
end $$;

-- Internal: is this user QC staff? (not granted to clients — no probing other users)
create or replace function public.edu_is_staff(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_user is not null and exists (select 1 from edu_staff_roles where user_id = p_user and role in ('qc_manager', 'admin'));
$$;

-- For RLS and the client: is the caller a QC manager?
create or replace function public.edu_is_qc_manager() returns boolean
language sql stable security definer set search_path = public as $$
  select public.edu_is_staff(auth.uid());
$$;

-- Learner rows: your own; drift-bearing rows also to the QC manager; nobody else.
grant select on public.edu_staff_roles, public.edu_enrollments, public.edu_lesson_progress, public.edu_assessment_attempts,
  public.edu_credentials, public.edu_credential_events, public.edu_calibration_sessions, public.edu_calibration_points,
  public.edu_attestations, public.edu_overrides to authenticated;

drop policy if exists edu_staff_roles_own on public.edu_staff_roles;
create policy edu_staff_roles_own on public.edu_staff_roles for select to authenticated using (user_id = auth.uid());
drop policy if exists edu_enrollments_own on public.edu_enrollments;
create policy edu_enrollments_own on public.edu_enrollments for select to authenticated using (user_id = auth.uid());
drop policy if exists edu_progress_own on public.edu_lesson_progress;
create policy edu_progress_own on public.edu_lesson_progress for select to authenticated
  using (exists (select 1 from public.edu_enrollments e where e.id = enrollment_id and e.user_id = auth.uid()));
drop policy if exists edu_attempts_own on public.edu_assessment_attempts;
create policy edu_attempts_own on public.edu_assessment_attempts for select to authenticated
  using (user_id = auth.uid() or public.edu_is_qc_manager());
drop policy if exists edu_credentials_own on public.edu_credentials;
create policy edu_credentials_own on public.edu_credentials for select to authenticated
  using (user_id = auth.uid() or public.edu_is_qc_manager());
drop policy if exists edu_events_own on public.edu_credential_events;
create policy edu_events_own on public.edu_credential_events for select to authenticated
  using (user_id = auth.uid() or public.edu_is_qc_manager());
drop policy if exists edu_sessions_own on public.edu_calibration_sessions;
create policy edu_sessions_own on public.edu_calibration_sessions for select to authenticated
  using (subject_user_id = auth.uid() or public.edu_is_qc_manager());
drop policy if exists edu_points_own on public.edu_calibration_points;
create policy edu_points_own on public.edu_calibration_points for select to authenticated
  using (user_id = auth.uid() or public.edu_is_qc_manager());
drop policy if exists edu_attestations_own on public.edu_attestations;
create policy edu_attestations_own on public.edu_attestations for select to authenticated using (user_id = auth.uid());
drop policy if exists edu_overrides_own on public.edu_overrides;
create policy edu_overrides_own on public.edu_overrides for select to authenticated
  using (user_id = auth.uid() or public.edu_is_qc_manager());

/* ================================================================ helpers */

create or replace function public.edu_policy_value(p_key text) returns text
language sql stable security definer set search_path = public as $$
  select value from edu_policy where key = p_key;
$$;

-- Replace {{policy.key}} tokens with edu_policy values (unknown tokens stay visible).
create or replace function public.edu_render(p_text text) returns text
language plpgsql stable security definer set search_path = public as $$
declare r record; v_out text := p_text;
begin
  if v_out is null or position('{{policy.' in v_out) = 0 then return v_out; end if;
  for r in select key, value from edu_policy loop
    v_out := replace(v_out, '{{policy.' || r.key || '}}', r.value);
  end loop;
  return v_out;
end $$;

create or replace function public.edu_chain(p_locale text) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce((select array[code] || fallback from edu_locales where code = p_locale), '{}'::text[])
         || array['en']::text[];
$$;

-- Resolve a catalog key through the fallback chain.
create or replace function public.edu_t(p_locale text, p_key text, out value text, out from_locale text)
language sql stable security definer set search_path = public as $$
  select i.value, i.locale
  from unnest(public.edu_chain(p_locale)) with ordinality as c(code, ord)
  join edu_i18n i on i.locale = c.code and i.key = p_key
  order by c.ord limit 1;
$$;

create or replace function public.edu_tv(p_locale text, p_key text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((public.edu_t(p_locale, p_key)).value, p_key);
$$;

create or replace function public.edu_emit(p_type text, p_user uuid, p_payload jsonb, p_restricted boolean default false, p_dedupe text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into edu_outbox (event_type, user_id, payload, restricted, dedupe_key)
  values (p_type, p_user, coalesce(p_payload, '{}'::jsonb), p_restricted, p_dedupe)
  on conflict (dedupe_key) do nothing;
end $$;

-- Spec §5.2 state, derived at read time. Twin of deriveCredentialState() in policy.ts.
create or replace function public.edu_credential_state(c public.edu_credentials) returns text
language plpgsql stable security definer set search_path = public as $$
declare v_course_version int; v_earned int; v_course uuid; v_sustained int := coalesce(public.edu_policy_value('driftSustainedBreaches')::int, 3);
        v_window int := coalesce(public.edu_policy_value('expiringWindowDays')::int, 30);
begin
  if c.id is null then return 'not_held'; end if;
  if c.revoked_at is not null then return 'lapsed'; end if;
  if c.expires_at is not null and c.expires_at <= now() then return 'lapsed'; end if;
  if c.drift_breaches >= v_sustained then return 'lapsed'; end if;
  if c.drift_breaches > 0 then return 'probation'; end if;
  select co.id, co.content_version into v_course, v_course_version
    from edu_credential_types ct join edu_courses co on co.slug = ct.course_slug
   where ct.credential_type = c.credential_type;
  if v_course is not null then
    v_earned := coalesce((c.content_version_set_json ->> v_course::text)::int, v_course_version);
    if v_earned < v_course_version then return 'stale'; end if;
  end if;
  if c.expires_at is not null and c.expires_at - now() <= make_interval(days => v_window) then return 'expiring'; end if;
  return 'active';
end $$;

create or replace function public.edu_enrollment_for(p_user uuid, p_course uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  insert into edu_enrollments (user_id, course_id) values (p_user, p_course)
  on conflict (user_id, course_id) do nothing
  returning id into v_id;
  if v_id is not null then
    perform public.edu_emit('education.enrollment.started', p_user, jsonb_build_object('courseId', p_course), false, 'enroll:' || p_user || ':' || p_course);
    return v_id;
  end if;
  select id into v_id from edu_enrollments where user_id = p_user and course_id = p_course;
  return v_id;
end $$;

-- Has the user met every requirement of a course (lessons read, assessments passed)?
create or replace function public.edu_course_complete(p_user uuid, p_course uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (
      select 1 from edu_lessons l join edu_modules m on m.id = l.module_id
       where m.course_id = p_course
         and not exists (select 1 from edu_lesson_progress p join edu_enrollments e on e.id = p.enrollment_id
                          where e.user_id = p_user and p.lesson_id = l.id and p.state = 'completed'))
     and not exists (
      select 1 from edu_assessments a join edu_modules m on m.id = a.module_id
       where m.course_id = p_course
         and not exists (select 1 from edu_assessment_attempts t
                          where t.assessment_id = a.id and t.user_id = p_user and t.passed));
$$;

create or replace function public.edu_issue_or_renew(p_user uuid, p_type text, p_actor uuid, p_reason text, p_evidence jsonb, p_force_renew boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_ct edu_credential_types; v_cred edu_credentials; v_course edu_courses; v_state text; v_versions jsonb := '{}'::jsonb;
        v_expires timestamptz;
begin
  select * into v_ct from edu_credential_types where credential_type = p_type;
  if v_ct.credential_type is null then raise exception 'unknown credential %', p_type; end if;
  select * into v_course from edu_courses where slug = v_ct.course_slug;
  if v_course.id is not null then v_versions := jsonb_build_object(v_course.id::text, v_course.content_version); end if;
  v_expires := case when v_ct.renewal_term_days is null then null else now() + make_interval(days => v_ct.renewal_term_days) end;
  select * into v_cred from edu_credentials where user_id = p_user and credential_type = p_type for update;
  if v_cred.id is null then
    insert into edu_credentials (user_id, credential_type, expires_at, issued_by_user_id, content_version_set_json)
    values (p_user, p_type, v_expires, p_actor, v_versions) returning * into v_cred;
    insert into edu_credential_events (credential_id, user_id, event_type, actor_user_id, reason, evidence_json)
    values (v_cred.id, p_user, 'issued', p_actor, p_reason, coalesce(p_evidence, '{}'::jsonb));
    perform public.edu_emit('education.credential.issued', p_user, jsonb_build_object('credentialType', p_type, 'credentialId', v_cred.id));
    return jsonb_build_object('credentialType', p_type, 'event', 'issued');
  end if;
  v_state := public.edu_credential_state(v_cred);
  -- drift-lapsed and revoked credentials are reinstated by calibration or a manager, not by a quiz
  if v_cred.revoked_at is not null or v_cred.drift_breaches >= coalesce(public.edu_policy_value('driftSustainedBreaches')::int, 3) then
    return jsonb_build_object('credentialType', p_type, 'event', null, 'state', v_state);
  end if;
  if p_force_renew or v_state in ('expiring', 'lapsed', 'stale') then
    update edu_credentials set expires_at = v_expires, content_version_set_json = v_versions, updated_at = now()
     where id = v_cred.id;
    insert into edu_credential_events (credential_id, user_id, event_type, actor_user_id, reason, evidence_json)
    values (v_cred.id, p_user, 'renewed', p_actor, p_reason, coalesce(p_evidence, '{}'::jsonb));
    perform public.edu_emit('education.credential.renewed', p_user, jsonb_build_object('credentialType', p_type, 'credentialId', v_cred.id));
    return jsonb_build_object('credentialType', p_type, 'event', 'renewed');
  end if;
  return jsonb_build_object('credentialType', p_type, 'event', null, 'state', v_state);
end $$;

create or replace function public.edu_try_issue(p_user uuid, p_course uuid, p_actor uuid default null, p_force_renew boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_course edu_courses; v_ct edu_credential_types;
begin
  select * into v_course from edu_courses where id = p_course;
  if v_course.credential_type is null then return null; end if;
  select * into v_ct from edu_credential_types where credential_type = v_course.credential_type;
  if v_ct.issuance <> 'track' then return null; end if;
  if not public.edu_course_complete(p_user, p_course) then return null; end if;
  update edu_enrollments set state = 'completed', completed_at = coalesce(completed_at, now())
   where user_id = p_user and course_id = p_course;
  return public.edu_issue_or_renew(p_user, v_course.credential_type, p_actor, 'requirements met', jsonb_build_object('courseId', p_course), p_force_renew);
end $$;

/* ================================================================ API (spec §8) */

-- education.catalog.list — localized, policy-rendered, with localeResolvedFrom.
create or replace function public.edu_catalog(p_locale text default 'en') returns jsonb
language sql stable security definer set search_path = public as $$
  with lc as (
    select l.id as lesson_id, x.title, x.body_md, x.locale, x.translation_status, x.legal_review_required, x.native_review_required
    from edu_lessons l
    cross join lateral (
      select c.* from unnest(public.edu_chain(p_locale)) with ordinality as ch(code, ord)
      join edu_lesson_content c on c.lesson_id = l.id and c.locale = ch.code and c.content_version = l.content_version
      order by ch.ord limit 1) x
  )
  select jsonb_build_object(
    'locale', p_locale,
    'courses', coalesce(jsonb_agg(jsonb_build_object(
      'id', co.id, 'slug', co.slug, 'track', co.track, 'credentialType', co.credential_type, 'isGating', co.is_gating,
      'optional', co.optional, 'contentVersion', co.content_version,
      'title', (public.edu_t(p_locale, co.title_key)).value,
      'modules', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', m.id, 'code', m.code, 'sourceRef', m.source_ref,
          'title', coalesce((public.edu_t(p_locale, m.title_key)).value, m.title_en),
          'lessons', (select coalesce(jsonb_agg(jsonb_build_object(
              'id', l.id, 'estMinutes', l.est_minutes, 'contentVersion', l.content_version, 'sourceRef', l.source_ref, 'media', l.media_manifest_json,
              'title', public.edu_render(lc.title), 'bodyMd', public.edu_render(lc.body_md),
              'locale', lc.locale, 'localeResolvedFrom', case when lc.locale = p_locale then null else lc.locale end,
              'translationStatus', lc.translation_status, 'legalReviewRequired', lc.legal_review_required,
              'nativeReviewRequired', lc.native_review_required) order by l.ordinal), '[]'::jsonb)
            from edu_lessons l join lc on lc.lesson_id = l.id where l.module_id = m.id),
          'assessments', (select coalesce(jsonb_agg(jsonb_build_object(
              'id', a.id, 'kind', a.kind, 'title', a.title, 'policyRef', a.policy_ref, 'recurring', a.recurring,
              'itemCount', (select count(*) from edu_assessment_items i where i.assessment_id = a.id)) order by a.recurring, a.title), '[]'::jsonb)
            from edu_assessments a where a.module_id = m.id)
        ) order by m.ordinal), '[]'::jsonb) from edu_modules m where m.course_id = co.id)
    ) order by co.track), '[]'::jsonb))
  from edu_courses co where co.status = 'published';
$$;

-- education.enrollment.start
create or replace function public.edu_enroll(p_course uuid) returns uuid
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in required' using errcode = '28000'; end if;
  return public.edu_enrollment_for(auth.uid(), p_course);
end $$;

-- education.lesson.complete — idempotent on the client-generated key (a triple sync is one event).
create or replace function public.edu_complete_lesson(p_lesson uuid, p_seconds int, p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_course uuid; v_enr uuid; v_id uuid; v_issue jsonb;
begin
  if v_user is null then raise exception 'sign in required' using errcode = '28000'; end if;
  if p_key is null or length(p_key) < 8 then raise exception 'idempotency key required'; end if;
  select id into v_id from edu_lesson_progress where idempotency_key = p_key;
  if v_id is not null then return jsonb_build_object('progressId', v_id, 'duplicate', true); end if;
  select m.course_id into v_course from edu_lessons l join edu_modules m on m.id = l.module_id where l.id = p_lesson;
  if v_course is null then raise exception 'unknown lesson'; end if;
  v_enr := public.edu_enrollment_for(v_user, v_course);
  insert into edu_lesson_progress (enrollment_id, lesson_id, state, seconds_spent, content_version, idempotency_key, completed_at)
  values (v_enr, p_lesson, 'completed', greatest(coalesce(p_seconds, 0), 0),
          (select content_version from edu_lessons where id = p_lesson), p_key, now())
  on conflict (enrollment_id, lesson_id) do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from edu_lesson_progress where enrollment_id = v_enr and lesson_id = p_lesson;
    return jsonb_build_object('progressId', v_id, 'duplicate', true);
  end if;
  perform public.edu_emit('education.lesson.completed', v_user, jsonb_build_object('lessonId', p_lesson), false, 'lesson:' || p_key);
  v_issue := public.edu_try_issue(v_user, v_course);
  return jsonb_build_object('progressId', v_id, 'duplicate', false, 'credential', v_issue);
end $$;

-- education.assessment.start — items without the key, localized.
create or replace function public.edu_start_attempt(p_assessment uuid, p_locale text default 'en') returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_a edu_assessments; v_attempt edu_assessment_attempts; v_course uuid;
begin
  if v_user is null then raise exception 'sign in required' using errcode = '28000'; end if;
  select * into v_a from edu_assessments where id = p_assessment;
  if v_a.id is null then raise exception 'unknown assessment'; end if;
  if v_a.kind not in ('knowledge_check', 'scenario') then raise exception 'a % is recorded by an assessor, not sat in the app', v_a.kind; end if;
  select course_id into v_course from edu_modules where id = v_a.module_id;
  perform public.edu_enrollment_for(v_user, v_course);
  select * into v_attempt from edu_assessment_attempts
   where assessment_id = p_assessment and user_id = v_user and state = 'started' order by attempt_no desc limit 1;
  if v_attempt.id is null then
    insert into edu_assessment_attempts (assessment_id, user_id, attempt_no, content_version)
    values (p_assessment, v_user,
            coalesce((select max(attempt_no) from edu_assessment_attempts where assessment_id = p_assessment and user_id = v_user), 0) + 1,
            v_a.content_version)
    returning * into v_attempt;
  end if;
  return jsonb_build_object(
    'attemptId', v_attempt.id, 'attemptNo', v_attempt.attempt_no, 'kind', v_a.kind, 'title', v_a.title,
    'passMark', public.edu_policy_value('pass.' || v_a.policy_ref),
    'items', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', i.id, 'itemType', i.item_type,
        'prompt', public.edu_render(coalesce(ic.prompt, i.prompt)),
        -- display order is shuffled per attempt (stable within it) so position never gives the answer away
        'options', (select jsonb_agg(jsonb_build_object('id', o ->> 'id', 'text', public.edu_render(o ->> 'text'))
                                     order by md5(v_attempt.id::text || i.id::text || (o ->> 'id')))
                      from jsonb_array_elements(coalesce(ic.options, i.options)) o),
        'locale', case when ic.item_id is null then 'en' else ic.locale end) order by i.ordinal), '[]'::jsonb)
      from edu_assessment_items i
      left join lateral (select c.* from unnest(public.edu_chain(p_locale)) with ordinality as ch(code, ord)
                         join edu_item_content c on c.item_id = i.id and c.locale = ch.code order by ch.ord limit 1) ic on true
      where i.assessment_id = p_assessment));
end $$;

-- education.assessment.submit — graded here against edu_assessment_keys; idempotent.
create or replace function public.edu_submit_attempt(p_attempt uuid, p_responses jsonb, p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_t edu_assessment_attempts; v_a edu_assessments; r record;
        v_total int := 0; v_correct int := 0; v_ok boolean; v_resp text; v_items jsonb := '[]'::jsonb;
        v_score numeric(5, 2); v_pass_mark numeric(5, 2); v_passed boolean; v_course uuid; v_issue jsonb;
begin
  if v_user is null then raise exception 'sign in required' using errcode = '28000'; end if;
  select * into v_t from edu_assessment_attempts where id = p_attempt for update;
  if v_t.id is null or v_t.user_id <> v_user then raise exception 'unknown attempt'; end if;
  if v_t.state = 'graded' then
    return jsonb_build_object('attemptId', v_t.id, 'score', v_t.score, 'passed', v_t.passed, 'items', v_t.breakdown, 'duplicate', true);
  end if;
  select * into v_a from edu_assessments where id = v_t.assessment_id;
  for r in select i.id, i.item_type, k.key_json, k.tolerance
             from edu_assessment_items i join edu_assessment_keys k on k.item_id = i.id
            where i.assessment_id = v_a.id order by i.ordinal loop
    v_total := v_total + 1;
    v_resp := btrim(coalesce(p_responses ->> r.id::text, ''));
    if r.item_type = 'single_choice' then
      v_ok := v_resp = (r.key_json ->> 'correct');
    else
      v_ok := v_resp ~ '^-?[0-9]+(\\.[0-9]+)?$'
              and abs(v_resp::numeric - (r.key_json ->> 'expected')::numeric) <= coalesce(r.tolerance, 0);
    end if;
    if v_ok then v_correct := v_correct + 1; end if;
    v_items := v_items || jsonb_build_object('itemId', r.id, 'correct', v_ok);
  end loop;
  v_score := case when v_total = 0 then 0 else round(v_correct * 100.0 / v_total, 2) end;
  v_pass_mark := coalesce(public.edu_policy_value('pass.' || v_a.policy_ref), '100.00')::numeric;
  v_passed := v_total > 0 and v_score >= v_pass_mark;
  update edu_assessment_attempts
     set state = 'graded', score = v_score, passed = v_passed, breakdown = v_items, idempotency_key = p_key, graded_at = now()
   where id = v_t.id;
  perform public.edu_emit('education.assessment.submitted', v_user, jsonb_build_object('attemptId', v_t.id), false, 'submit:' || v_t.id);
  perform public.edu_emit('education.assessment.graded', v_user, jsonb_build_object('attemptId', v_t.id, 'score', v_score, 'passed', v_passed), false, 'graded:' || v_t.id);
  if v_passed then
    select course_id into v_course from edu_modules where id = v_a.module_id;
    v_issue := public.edu_try_issue(v_user, v_course);
  end if;
  return jsonb_build_object('attemptId', v_t.id, 'score', v_score, 'passed', v_passed, 'passMark', v_pass_mark,
                            'items', v_items, 'duplicate', false, 'credential', v_issue);
end $$;

-- education.assessment.recordPractical — a human holding the assessor credential witnesses it (spec §4.3).
create or replace function public.edu_record_practical(p_assessment uuid, p_subject uuid, p_measured jsonb, p_pass boolean, p_key text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_actor uuid := auth.uid(); v_a edu_assessments; v_track text; v_course uuid; v_assessor text; v_cred edu_credentials;
        v_passed boolean := p_pass; v_score numeric(5, 2); v_id uuid; v_issue jsonb; v_pass_mark numeric;
begin
  if v_actor is null then raise exception 'sign in required' using errcode = '28000'; end if;
  if v_actor = p_subject then raise exception 'an assessor cannot record their own practical'; end if;
  select id into v_id from edu_assessment_attempts where idempotency_key = p_key;
  if v_id is not null then return jsonb_build_object('attemptId', v_id, 'duplicate', true); end if;
  select * into v_a from edu_assessments where id = p_assessment;
  if v_a.kind not in ('practical', 'calibration') then raise exception 'only practical or calibration results are recorded'; end if;
  select co.track, co.id into v_track, v_course from edu_modules m join edu_courses co on co.id = m.course_id where m.id = v_a.module_id;
  v_assessor := case v_track when 'A' then 'CUPPER_TIER_1' when 'B' then 'SAMPLE_CUSTODY' else null end;
  if v_assessor is null then raise exception 'no assessor credential defined for track %', v_track; end if;
  select * into v_cred from edu_credentials where user_id = v_actor and credential_type = v_assessor;
  if public.edu_credential_state(v_cred) not in ('active', 'expiring') then
    raise exception 'recording this practical requires a current % credential', v_assessor using errcode = '42501';
  end if;
  -- where policy defines the bar, the measured values decide, not the checkbox
  if v_a.policy_ref is not null and p_measured ? 'identified' and p_measured ? 'presented' then
    v_score := round((p_measured ->> 'identified')::numeric * 100 / nullif((p_measured ->> 'presented')::numeric, 0), 2);
    v_pass_mark := public.edu_policy_value('pass.' || v_a.policy_ref)::numeric;
    v_passed := v_score >= v_pass_mark;
  elsif v_a.kind = 'calibration' and p_measured ? 'selfVariance' and p_measured ? 'panelDelta' then
    v_passed := abs((p_measured ->> 'selfVariance')::numeric) <= public.edu_policy_value('selfVarianceLimit')::numeric
            and abs((p_measured ->> 'panelDelta')::numeric) <= public.edu_policy_value('panelConsistency')::numeric;
  end if;
  insert into edu_assessment_attempts (assessment_id, user_id, attempt_no, state, score, passed, assessor_user_id, measured_json, content_version, idempotency_key, graded_at)
  values (p_assessment, p_subject,
          coalesce((select max(attempt_no) from edu_assessment_attempts where assessment_id = p_assessment and user_id = p_subject), 0) + 1,
          'graded', v_score, v_passed, v_actor, p_measured, v_a.content_version, p_key, now())
  returning id into v_id;
  perform public.edu_emit('education.assessment.graded', p_subject, jsonb_build_object('attemptId', v_id, 'passed', v_passed, 'assessor', v_actor), false, 'graded:' || v_id);
  if v_passed then v_issue := public.edu_try_issue(p_subject, v_course, v_actor); end if;
  return jsonb_build_object('attemptId', v_id, 'passed', v_passed, 'score', v_score, 'duplicate', false, 'credential', v_issue);
end $$;

-- Calibration (spec §5.3, Track E): a QC manager records a session of points.
-- cupping   — mean |delta| beyond driftThreshold is a breach: probation, then lapse when sustained.
-- documents — agreement % against calibrationAgreementTarget; a pass renews DOC_OPERATOR.
create or replace function public.edu_record_calibration(p_kind text, p_subject uuid, p_points jsonb, p_key text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_actor uuid := auth.uid(); v_session uuid; p jsonb; v_n int := 0; v_sum numeric := 0; v_agree int := 0;
        v_result numeric(5, 2); v_breach boolean; c record; v_sustained int := public.edu_policy_value('driftSustainedBreaches')::int;
        v_e uuid; v_issue jsonb; v_passed boolean; v_course uuid;
begin
  if v_actor is null then raise exception 'sign in required' using errcode = '28000'; end if;
  if not public.edu_is_staff(v_actor) then raise exception 'calibration is recorded by a QC manager' using errcode = '42501'; end if;
  if exists (select 1 from edu_outbox where dedupe_key = 'calibration:' || p_key) then
    return jsonb_build_object('duplicate', true);
  end if;
  if jsonb_typeof(p_points) <> 'array' or jsonb_array_length(p_points) = 0 then raise exception 'points required'; end if;
  insert into edu_calibration_sessions (kind, subject_user_id, opened_by) values (p_kind, p_subject, v_actor) returning id into v_session;
  for p in select * from jsonb_array_elements(p_points) loop
    insert into edu_calibration_points (session_id, user_id, subject_type, lot_code, document_ref, expected, observed)
    values (v_session, p_subject, case p_kind when 'cupping' then 'cup' else 'document' end,
            case when p_kind = 'cupping' then p ->> 'lotCode' end, case when p_kind = 'documents' then p ->> 'documentRef' end,
            (p ->> 'expected')::numeric, (p ->> 'observed')::numeric);
    v_n := v_n + 1;
    v_sum := v_sum + abs((p ->> 'observed')::numeric - (p ->> 'expected')::numeric);
    if (p ->> 'observed')::numeric = (p ->> 'expected')::numeric then v_agree := v_agree + 1; end if;
  end loop;

  if p_kind = 'cupping' then
    v_result := round(v_sum / v_n, 2);
    v_breach := v_result > public.edu_policy_value('driftThreshold')::numeric;
    update edu_calibration_sessions set closed_at = now(), result = v_result where id = v_session;
    for c in select * from edu_credentials where user_id = p_subject and credential_type in ('CUPPER_TIER_1', 'CUPPER_TIER_2', 'CUPPER_PANEL') loop
      if v_breach then
        update edu_credentials set drift_breaches = drift_breaches + 1, updated_at = now() where id = c.id;
        insert into edu_credential_events (credential_id, user_id, event_type, actor_user_id, reason, evidence_json, restricted)
        values (c.id, p_subject, 'drift_flagged', v_actor, 'mean variance beyond the drift threshold',
                jsonb_build_object('sessionId', v_session, 'meanAbsDelta', v_result), true);
        perform public.edu_emit('education.credential.drift_flagged', p_subject, jsonb_build_object('credentialId', c.id, 'sessionId', v_session), true);
        if c.drift_breaches + 1 = v_sustained then
          insert into edu_credential_events (credential_id, user_id, event_type, actor_user_id, reason, evidence_json, restricted)
          values (c.id, p_subject, 'lapsed', v_actor, 'sustained drift breach', jsonb_build_object('sessionId', v_session), true);
          perform public.edu_emit('education.credential.lapsed', p_subject, jsonb_build_object('credentialId', c.id, 'cause', 'drift'), true);
        end if;
      elsif c.drift_breaches > 0 then
        update edu_credentials set drift_breaches = 0, updated_at = now() where id = c.id;
        insert into edu_credential_events (credential_id, user_id, event_type, actor_user_id, reason, evidence_json, restricted)
        values (c.id, p_subject, 'reinstated', v_actor, 'calibration back inside the band', jsonb_build_object('sessionId', v_session), true);
      end if;
    end loop;
    perform public.edu_emit('education.calibration.recorded', p_subject, jsonb_build_object('sessionId', v_session, 'kind', p_kind), true, 'calibration:' || p_key);
    return jsonb_build_object('sessionId', v_session, 'meanAbsDelta', v_result, 'breach', v_breach, 'duplicate', false);
  end if;

  -- documents
  v_result := round(v_agree * 100.0 / v_n, 2);
  v_passed := v_result >= public.edu_policy_value('pass.calibrationAgreementTarget')::numeric;
  update edu_calibration_sessions set closed_at = now(), result = v_result where id = v_session;
  select a.id, m.course_id into v_e, v_course from edu_assessments a join edu_modules m on m.id = a.module_id
   where a.kind = 'calibration' and a.recurring and m.code = 'E7';
  insert into edu_assessment_attempts (assessment_id, user_id, attempt_no, state, score, passed, assessor_user_id, measured_json, idempotency_key, graded_at)
  values (v_e, p_subject, coalesce((select max(attempt_no) from edu_assessment_attempts where assessment_id = v_e and user_id = p_subject), 0) + 1,
          'graded', v_result, v_passed, v_actor, jsonb_build_object('sessionId', v_session, 'points', v_n), 'calibration:' || p_key, now());
  perform public.edu_emit('education.calibration.recorded', p_subject, jsonb_build_object('sessionId', v_session, 'kind', p_kind, 'agreement', v_result), false, 'calibration:' || p_key);
  if v_passed then v_issue := public.edu_try_issue(p_subject, v_course, v_actor, true); end if;
  return jsonb_build_object('sessionId', v_session, 'agreement', v_result, 'passed', v_passed, 'credential', v_issue, 'duplicate', false);
end $$;

-- attestation.sign — D8 collector pass-through (Exhibit C).
create or replace function public.edu_sign_attestation(p_type text, p_signed_name text, p_content_version int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_user uuid := auth.uid(); v_d8 uuid; v_statement text; v_id uuid; v_issue jsonb;
begin
  if v_user is null then raise exception 'sign in required' using errcode = '28000'; end if;
  if p_type <> 'collector_passthrough' then raise exception 'unknown attestation'; end if;
  if length(btrim(coalesce(p_signed_name, ''))) < 3 then raise exception 'type your full name to sign'; end if;
  select l.id into v_d8 from edu_lessons l join edu_modules m on m.id = l.module_id where m.code = 'D8' order by l.ordinal limit 1;
  if not exists (select 1 from edu_lesson_progress p join edu_enrollments e on e.id = p.enrollment_id
                  where e.user_id = v_user and p.lesson_id = v_d8 and p.state = 'completed') then
    raise exception 'read lesson D8 before signing';
  end if;
  v_statement := 'collector_passthrough|' || v_user || '|' || btrim(p_signed_name) || '|' || p_content_version || '|'
                 || public.edu_policy_value('collectorPassThroughPct') || '|' || public.edu_policy_value('collectorRetainMaxPct') || '|'
                 || public.edu_policy_value('floorRemitBusinessDays');
  insert into edu_attestations (user_id, attestation_type, signed_name, content_version, statement_sha256)
  values (v_user, p_type, btrim(p_signed_name), p_content_version, encode(extensions.digest(v_statement, 'sha256'), 'hex'))
  returning id into v_id;
  perform public.edu_emit('education.attestation.signed', v_user, jsonb_build_object('attestationId', v_id, 'type', p_type));
  v_issue := public.edu_issue_or_renew(v_user, 'COLLECTOR_PASSTHROUGH_ATTESTED', v_user, 'pass-through attestation signed', jsonb_build_object('attestationId', v_id), true);
  return jsonb_build_object('attestationId', v_id, 'credential', v_issue);
end $$;

-- External or panel credentials (CUPPER_TIER_1 Q-Grader licence, CUPPER_PANEL seat), recorded by a QC manager.
create or replace function public.edu_record_external_credential(p_subject uuid, p_type text, p_external_ref text, p_expires_at timestamptz)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_actor uuid := auth.uid(); v_id uuid;
begin
  if not public.edu_is_staff(v_actor) then raise exception 'recorded by a QC manager' using errcode = '42501'; end if;
  if p_type not in (select credential_type from edu_credential_types where issuance in ('external', 'practical')) then
    raise exception '% is earned through its track, not recorded', p_type;
  end if;
  insert into edu_credentials (user_id, credential_type, expires_at, issued_by_user_id, external_ref)
  values (p_subject, p_type, p_expires_at, v_actor, p_external_ref)
  on conflict (user_id, credential_type) do update
    set expires_at = excluded.expires_at, external_ref = excluded.external_ref, revoked_at = null, updated_at = now()
  returning id into v_id;
  insert into edu_credential_events (credential_id, user_id, event_type, actor_user_id, reason, evidence_json)
  values (v_id, p_subject, 'issued', v_actor, 'recorded by QC manager', jsonb_build_object('externalRef', p_external_ref));
  perform public.edu_emit('education.credential.issued', p_subject, jsonb_build_object('credentialType', p_type, 'credentialId', v_id));
  return jsonb_build_object('credentialId', v_id);
end $$;

-- Override (spec §12.1): reason-required, audited, time-boxed; granted by a QC manager.
create or replace function public.edu_override(p_subject uuid, p_action text, p_reason text, p_hours int default 24)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_actor uuid := auth.uid(); v_id uuid; v_cred uuid; v_ga edu_gated_actions;
begin
  if not public.edu_is_staff(v_actor) then raise exception 'overrides are granted by a QC manager' using errcode = '42501'; end if;
  select * into v_ga from edu_gated_actions where action = p_action;
  if v_ga.action is null then raise exception 'unknown action'; end if;
  if length(btrim(coalesce(p_reason, ''))) < 10 then raise exception 'state the reason (at least 10 characters)'; end if;
  insert into edu_overrides (user_id, action, reason, granted_by, expires_at)
  values (p_subject, p_action, btrim(p_reason), v_actor, now() + make_interval(hours => least(greatest(p_hours, 1), 72)))
  returning id into v_id;
  select id into v_cred from edu_credentials where user_id = p_subject and credential_type = v_ga.requires_credential;
  if v_cred is not null then
    insert into edu_credential_events (credential_id, user_id, event_type, actor_user_id, reason, evidence_json)
    values (v_cred, p_subject, 'override', v_actor, btrim(p_reason), jsonb_build_object('overrideId', v_id, 'action', p_action));
  end if;
  perform public.edu_emit('education.override.granted', p_subject, jsonb_build_object('overrideId', v_id, 'action', p_action, 'by', v_actor));
  return jsonb_build_object('overrideId', v_id);
end $$;

-- One gate decision, with the localized block sentence (addendum D12).
create or replace function public.edu_gate(p_user uuid, p_action text, p_locale text default 'en') returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_ga edu_gated_actions; v_cred edu_credentials; v_state text; v_mode text; v_reason text; v_course uuid;
        v_mod edu_modules; v_minutes int; v_template text; v_from text; v_sentence text; v_override uuid; v_path text;
begin
  select * into v_ga from edu_gated_actions where action = p_action;
  if v_ga.action is null then
    -- not a gated action (floor payments are never in this table)
    return jsonb_build_object('action', p_action, 'allowed', true, 'mode', 'ok');
  end if;
  select * into v_cred from edu_credentials where user_id = p_user and credential_type = v_ga.requires_credential;
  v_state := public.edu_credential_state(v_cred);
  v_mode := case
    when v_state in ('active', 'expiring') then 'ok'
    when v_state in ('stale', 'probation') then 'warn'
    when v_ga.money_adjacent then 'block'
    else 'warn' end;
  if v_mode = 'block' then
    select id into v_override from edu_overrides where user_id = p_user and action = p_action and expires_at > now() order by expires_at desc limit 1;
    if v_override is not null then v_mode := 'override'; end if;
  end if;
  if v_mode = 'ok' and v_state = 'active' then
    return jsonb_build_object('action', p_action, 'allowed', true, 'mode', 'ok', 'credential', v_ga.requires_credential, 'state', v_state);
  end if;

  -- shortest path: the remedy module for a held credential, else the first unfinished module of the issuing track
  -- attestation credentials (D8) have one path: the remedy module itself
  select co.id into v_course from edu_credential_types ct join edu_courses co on co.slug = ct.course_slug
   where ct.credential_type = v_ga.requires_credential and ct.issuance = 'track';
  if v_state = 'not_held' and v_course is not null then
    select m.* into v_mod from edu_modules m where m.course_id = v_course
       and (exists (select 1 from edu_lessons l where l.module_id = m.id and not exists (
              select 1 from edu_lesson_progress p join edu_enrollments e on e.id = p.enrollment_id where e.user_id = p_user and p.lesson_id = l.id))
         or exists (select 1 from edu_assessments a where a.module_id = m.id and not a.recurring and not exists (
              select 1 from edu_assessment_attempts t where t.assessment_id = a.id and t.user_id = p_user and t.passed)))
     order by m.ordinal limit 1;
    select coalesce(sum(l.est_minutes), 0) into v_minutes from edu_lessons l join edu_modules m on m.id = l.module_id
     where m.course_id = v_course and not exists (select 1 from edu_lesson_progress p join edu_enrollments e on e.id = p.enrollment_id
                                                   where e.user_id = p_user and p.lesson_id = l.id);
  end if;
  if v_mod.id is null then
    select * into v_mod from edu_modules where code = v_ga.remedy_module;
    select coalesce(sum(est_minutes), 0) into v_minutes from edu_lessons where module_id = v_mod.id;
  end if;
  v_reason := public.edu_tv(p_locale, 'reason.' || case v_state when 'not_held' then 'missing' else v_state end);
  select value, from_locale into v_template, v_from from public.edu_t(p_locale, case when v_mode = 'block' then 'block.template' else 'warn.template' end);
  v_path := replace(replace(public.edu_tv(p_locale, 'path.module'), '{code}', v_mod.code), '{title}', coalesce(public.edu_tv(p_locale, v_mod.title_key), v_mod.title_en));
  v_sentence := replace(replace(replace(replace(replace(v_template,
      '{action}', public.edu_tv(p_locale, v_ga.label_key)),
      '{credential}', public.edu_tv(p_locale, 'cred.' || v_ga.requires_credential)),
      '{reason}', v_reason),
      '{path}', v_path),
      '{estimated time}', replace(public.edu_tv(p_locale, 'unit.minutes'), '{n}', greatest(v_minutes, 1)::text));
  return jsonb_build_object(
    'action', p_action, 'allowed', v_mode <> 'block', 'mode', v_mode, 'moneyAdjacent', v_ga.money_adjacent,
    'credential', v_ga.requires_credential, 'state', v_state, 'sentence', v_sentence,
    'localeResolvedFrom', case when v_from = p_locale then null else v_from end,
    'remedy', jsonb_build_object('module', v_mod.code, 'minutes', v_minutes), 'overrideId', v_override, 'surface', v_ga.surface);
end $$;

-- Point-of-work check for the signed-in user.
create or replace function public.edu_can(p_action text, p_locale text default 'en') returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('action', p_action, 'allowed', not exists (select 1 from edu_gated_actions where action = p_action and money_adjacent),
                              'mode', 'signed_out');
  end if;
  return public.edu_gate(auth.uid(), p_action, p_locale);
end $$;

-- education.readiness.get — what you hold, what expires, what you are blocked from, and why.
-- Signed out, it returns a preview for someone who holds nothing (no user data).
create or replace function public.edu_readiness(p_locale text default 'en') returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_user uuid := auth.uid();
begin
  return jsonb_build_object(
    'preview', v_user is null,
    'learnerId', v_user,
    'locale', p_locale,
    'localeResolvedFrom', case when exists (select 1 from edu_i18n where locale = p_locale and key = 'block.template') then null
                               else (public.edu_t(p_locale, 'block.template')).from_locale end,
    'qcManager', public.edu_is_staff(v_user),
    'credentials', (select jsonb_agg(jsonb_build_object(
        'type', ct.credential_type, 'label', public.edu_tv(p_locale, 'cred.' || ct.credential_type),
        'state', public.edu_credential_state(c), 'stateLabel', public.edu_tv(p_locale, 'state.' || public.edu_credential_state(c)),
        'issuedAt', c.issued_at, 'expiresAt', c.expires_at, 'isGating', ct.is_gating, 'issuance', ct.issuance,
        'driftBreaches', coalesce(c.drift_breaches, 0)) order by ct.credential_type)
      from edu_credential_types ct left join edu_credentials c on c.credential_type = ct.credential_type and c.user_id = v_user),
    'actions', (select jsonb_agg(public.edu_gate(v_user, g.action, p_locale) order by g.money_adjacent desc, g.action) from edu_gated_actions g),
    'completedLessons', (select coalesce(jsonb_agg(p.lesson_id), '[]'::jsonb) from edu_lesson_progress p join edu_enrollments e on e.id = p.enrollment_id where e.user_id = v_user),
    'passedAssessments', (select coalesce(jsonb_agg(distinct t.assessment_id), '[]'::jsonb) from edu_assessment_attempts t where t.user_id = v_user and t.passed),
    'enrolledCourses', (select coalesce(jsonb_agg(course_id), '[]'::jsonb) from edu_enrollments where user_id = v_user),
    'attestations', (select coalesce(jsonb_agg(jsonb_build_object('type', attestation_type, 'signedAt', signed_at)), '[]'::jsonb) from edu_attestations where user_id = v_user));
end $$;

-- Scheduled scan (spec §9): credential.expiring at 30/7/1 days, credential.lapsed, credential.stale. Idempotent.
create or replace function public.edu_scan_credentials() returns int
language plpgsql security definer set search_path = public as $$
declare c public.edu_credentials; v_days int; v_state text; v_n int := 0; v_course edu_courses; v_rows int;
begin
  for c in select * from edu_credentials loop
    v_state := public.edu_credential_state(c);
    if c.expires_at is not null and c.expires_at > now() then
      v_days := ceil(extract(epoch from (c.expires_at - now())) / 86400)::int;
      if v_days in (30, 7, 1) then
        insert into edu_outbox (event_type, user_id, payload, dedupe_key)
        values ('education.credential.expiring', c.user_id, jsonb_build_object('credentialId', c.id, 'type', c.credential_type, 'daysLeft', v_days),
                'expiring:' || c.id || ':' || v_days || ':' || c.expires_at::date)
        on conflict (dedupe_key) do nothing;
        get diagnostics v_rows = row_count;
        if v_rows > 0 then
          insert into edu_credential_events (credential_id, user_id, event_type, reason, evidence_json)
          values (c.id, c.user_id, 'expiring', v_days || ' days left', jsonb_build_object('expiresAt', c.expires_at));
          v_n := v_n + 1;
        end if;
      end if;
    elsif c.expires_at is not null then
      insert into edu_outbox (event_type, user_id, payload, dedupe_key)
      values ('education.credential.lapsed', c.user_id, jsonb_build_object('credentialId', c.id, 'type', c.credential_type, 'cause', 'expired'),
              'lapsed:' || c.id || ':' || c.expires_at)
      on conflict (dedupe_key) do nothing;
      get diagnostics v_rows = row_count;
      if v_rows > 0 then
        insert into edu_credential_events (credential_id, user_id, event_type, reason, evidence_json)
        values (c.id, c.user_id, 'lapsed', 'expired', jsonb_build_object('expiresAt', c.expires_at));
        v_n := v_n + 1;
      end if;
    end if;
    if v_state = 'stale' then
      select co.* into v_course from edu_credential_types ct join edu_courses co on co.slug = ct.course_slug where ct.credential_type = c.credential_type;
      insert into edu_outbox (event_type, user_id, payload, dedupe_key)
      values ('education.credential.stale', c.user_id, jsonb_build_object('credentialId', c.id, 'contentVersion', v_course.content_version),
              'stale:' || c.id || ':' || v_course.content_version)
      on conflict (dedupe_key) do nothing;
      get diagnostics v_rows = row_count;
      if v_rows > 0 then
        insert into edu_credential_events (credential_id, user_id, event_type, reason, evidence_json)
        values (c.id, c.user_id, 'stale', 'content version superseded', jsonb_build_object('contentVersion', v_course.content_version));
        v_n := v_n + 1;
      end if;
    end if;
  end loop;
  return v_n;
end $$;

/* ================================================================ point of work */

-- QC module (spec §11): a cup score is a financial instrument — recording one
-- needs CUPPER_TIER_2, checked here so no client can skip it. Blocks only
-- when the gate blocks (money-adjacent); a QC-manager override lets it through.
create or replace function public.edu_guard_cup_score() returns trigger
language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if new.cup_score is null or (tg_op = 'UPDATE' and new.cup_score is not distinct from old.cup_score) then return new; end if;
  v := public.edu_gate(auth.uid(), 'cupping.independent_standard_check', 'en');
  if not coalesce((v ->> 'allowed')::boolean, false) then
    raise exception '%', coalesce(v ->> 'sentence', 'Recording a cup score requires CUPPER_TIER_2.') using errcode = '42501';
  end if;
  new.recorded_by := auth.uid();
  return new;
end $$;

do $$
begin
  if to_regclass('public.quality_inspections') is not null then
    alter table public.quality_inspections add column if not exists recorded_by uuid;
    drop trigger if exists edu_cup_score_gate on public.quality_inspections;
    create trigger edu_cup_score_gate before insert or update on public.quality_inspections
      for each row execute function public.edu_guard_cup_score();
  end if;
end $$;

/* ================================================================ grants */

do $$
declare f text;
begin
  foreach f in array array[
    'edu_is_staff(uuid)', 'edu_is_qc_manager()', 'edu_policy_value(text)', 'edu_render(text)', 'edu_chain(text)', 'edu_t(text, text)', 'edu_tv(text, text)',
    'edu_emit(text, uuid, jsonb, boolean, text)', 'edu_credential_state(public.edu_credentials)', 'edu_enrollment_for(uuid, uuid)',
    'edu_course_complete(uuid, uuid)', 'edu_issue_or_renew(uuid, text, uuid, text, jsonb, boolean)', 'edu_try_issue(uuid, uuid, uuid, boolean)',
    'edu_gate(uuid, text, text)', 'edu_scan_credentials()', 'edu_catalog(text)', 'edu_enroll(uuid)', 'edu_complete_lesson(uuid, int, text)',
    'edu_start_attempt(uuid, text)', 'edu_submit_attempt(uuid, jsonb, text)', 'edu_record_practical(uuid, uuid, jsonb, boolean, text)',
    'edu_record_calibration(text, uuid, jsonb, text)', 'edu_sign_attestation(text, text, int)', 'edu_record_external_credential(uuid, text, text, timestamptz)',
    'edu_override(uuid, text, text, int)', 'edu_can(text, text)', 'edu_readiness(text)']
  loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

grant execute on function public.edu_catalog(text), public.edu_can(text, text), public.edu_readiness(text) to anon, authenticated;
grant execute on function public.edu_enroll(uuid), public.edu_complete_lesson(uuid, int, text), public.edu_start_attempt(uuid, text),
  public.edu_submit_attempt(uuid, jsonb, text), public.edu_record_practical(uuid, uuid, jsonb, boolean, text),
  public.edu_record_calibration(text, uuid, jsonb, text), public.edu_sign_attestation(text, text, int),
  public.edu_record_external_credential(uuid, text, text, timestamptz), public.edu_override(uuid, text, text, int),
  public.edu_readiness(text), public.edu_is_qc_manager() to authenticated;

/* ================================================================ seeds */

insert into public.edu_policy (key, value) values
${policyRows.join(",\n")}
on conflict (key) do update set value = excluded.value;

insert into public.edu_locales (code, label, fallback, variant_of, orthography, scope, authoritative, speech) values
${localeRows.join(",\n")}
on conflict (code) do update set label = excluded.label, fallback = excluded.fallback, variant_of = excluded.variant_of,
  orthography = excluded.orthography, scope = excluded.scope, authoritative = excluded.authoritative, speech = excluded.speech;

insert into public.edu_i18n (locale, key, value, translation_status, variant_of) values
${i18nRows.join(",\n")}
on conflict (locale, key) do update set value = excluded.value, translation_status = excluded.translation_status, variant_of = excluded.variant_of;

insert into public.edu_credential_types (credential_type, course_slug, renewal_term_days, is_gating, issuance, practical_assessor) values
${credentialRows.join(",\n")}
on conflict (credential_type) do update set course_slug = excluded.course_slug, renewal_term_days = excluded.renewal_term_days,
  is_gating = excluded.is_gating, issuance = excluded.issuance, practical_assessor = excluded.practical_assessor;

insert into public.edu_gated_actions (action, requires_credential, money_adjacent, label_key, label_en, remedy_module, surface) values
${actionRows.join(",\n")}
on conflict (action) do update set requires_credential = excluded.requires_credential, money_adjacent = excluded.money_adjacent,
  label_key = excluded.label_key, label_en = excluded.label_en, remedy_module = excluded.remedy_module, surface = excluded.surface;

insert into public.edu_courses (id, slug, track, title_key, title_en, audience, credential_type, is_gating, optional, renewal_term_days, content_version) values
${courseRows.join(",\n")}
on conflict (id) do update set slug = excluded.slug, title_key = excluded.title_key, title_en = excluded.title_en, audience = excluded.audience,
  credential_type = excluded.credential_type, is_gating = excluded.is_gating, optional = excluded.optional, renewal_term_days = excluded.renewal_term_days;

insert into public.edu_modules (id, course_id, ordinal, code, title_key, title_en, source_ref) values
${moduleRows.join(",\n")}
on conflict (id) do update set ordinal = excluded.ordinal, code = excluded.code, title_key = excluded.title_key, title_en = excluded.title_en, source_ref = excluded.source_ref;

insert into public.edu_lessons (id, module_id, ordinal, title_key, est_minutes, content_version, source_ref, media_manifest_json) values
${lessonRows.join(",\n")}
on conflict (id) do update set ordinal = excluded.ordinal, title_key = excluded.title_key, est_minutes = excluded.est_minutes,
  source_ref = excluded.source_ref, media_manifest_json = excluded.media_manifest_json;

insert into public.edu_lesson_content (lesson_id, locale, content_version, title, body_md, translated_from_version, source_locale, locale_variant_of,
  translation_status, fallback_locale, legal_review_required, native_review_required) values
${contentRows.join(",\n")}
on conflict (lesson_id, locale, content_version) do update set title = excluded.title, body_md = excluded.body_md,
  translation_status = excluded.translation_status, legal_review_required = excluded.legal_review_required, native_review_required = excluded.native_review_required;

insert into public.edu_assessments (id, module_id, kind, title, policy_ref, content_version, recurring) values
${assessmentRows.join(",\n")}
on conflict (id) do update set kind = excluded.kind, title = excluded.title, policy_ref = excluded.policy_ref, recurring = excluded.recurring;

insert into public.edu_assessment_items (id, assessment_id, ordinal, prompt, item_type, options) values
${itemRows.join(",\n")}
on conflict (id) do update set ordinal = excluded.ordinal, prompt = excluded.prompt, item_type = excluded.item_type, options = excluded.options;

insert into public.edu_assessment_keys (item_id, key_json, tolerance) values
${keyRows.join(",\n")}
on conflict (item_id) do update set key_json = excluded.key_json, tolerance = excluded.tolerance;

insert into public.edu_item_content (item_id, locale, prompt, options, translation_status) values
${itemContentRows.join(",\n")}
on conflict (item_id, locale) do update set prompt = excluded.prompt, options = excluded.options, translation_status = excluded.translation_status;

commit;

-- Daily credential scan at 02:00 UTC where pg_cron is available (Supabase: enable it under Database → Extensions).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.unschedule(jobid) from cron.job where jobname = 'edu_scan_credentials';
    perform cron.schedule('edu_scan_credentials', '0 2 * * *', 'select public.edu_scan_credentials()');
  else
    raise notice 'pg_cron not available — schedule public.edu_scan_credentials() externally';
  end if;
exception when others then
  raise notice 'pg_cron scheduling skipped: %', sqlerrm;
end $$;
`;

writeFileSync(new URL("../supabase/migrations/20261022000000_education.sql", import.meta.url), sql);

/* ------------------------------------------------------------ public catalog */

interface PubLesson { id: string; title: string; bodyMd: string; estMinutes: number; sourceRef: string; contentVersion: number; legalReviewRequired: boolean; vi?: { title: string; bodyMd: string } }
interface PubAssessment { id: string; kind: string; title: string; policyRef: string | null; itemCount: number; recurring: boolean }
interface PubModule { id: string; code: string; titleKey: string; title: string; sourceRef: string; lessons: PubLesson[]; assessments: PubAssessment[] }
interface PubCourse { id: string; slug: string; track: string; titleKey: string; title: string; credentialType: string | null; isGating: boolean; optional: boolean; contentVersion: number; modules: PubModule[] }

const pub: PubCourse[] = CURRICULUM.map((c: CourseSeed) => ({
  id: c.id, slug: c.slug, track: c.track, titleKey: `track.${c.track}`, title: c.title, credentialType: c.credentialType,
  isGating: c.isGating, optional: c.optional, contentVersion: 1,
  modules: c.modules.map((m) => {
    const code = moduleCode(m);
    const vi = c.track === "D" ? VI_TRACK_D[code] : undefined;
    return {
      id: m.id, code, titleKey: `module.${code}`, title: moduleTitle(m), sourceRef: m.sourceRef,
      lessons: m.lessons.map((l, li) => ({
        id: l.id, title: l.title, bodyMd: l.bodyMd, estMinutes: l.estMinutes, sourceRef: l.sourceRef, contentVersion: 1,
        legalReviewRequired: legalReviewRequired(l.sourceRef) || /\bEUDR|CSDDD|CSRD\b/.test(l.bodyMd),
        ...(vi && li === 0 ? { vi: { title: vi.lessonTitle, bodyMd: vi.bodyMd.trim() } } : {}),
      })),
      assessments: assessments.filter((a) => a.moduleId === m.id).map((a) => ({
        id: a.id, kind: a.kind, title: a.title, policyRef: a.policyRef, itemCount: a.items.length, recurring: a.title.includes("(recurring)"),
      })),
    };
  }),
}));

const ts = `/* Generated by scripts/gen-education-migration.ts — do not hand-edit.
 * The public curriculum the browser bundles: lessons and assessment
 * metadata only. Answer keys never leave the database (spec §7). */
export interface CatalogLesson { id: string; title: string; bodyMd: string; estMinutes: number; sourceRef: string; contentVersion: number; legalReviewRequired: boolean; vi?: { title: string; bodyMd: string } }
export interface CatalogAssessment { id: string; kind: 'knowledge_check' | 'scenario' | 'practical' | 'calibration'; title: string; policyRef: string | null; itemCount: number; recurring: boolean }
export interface CatalogModule { id: string; code: string; titleKey: string; title: string; sourceRef: string; lessons: CatalogLesson[]; assessments: CatalogAssessment[] }
export interface CatalogCourse { id: string; slug: string; track: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G'; titleKey: string; title: string; credentialType: string | null; isGating: boolean; optional: boolean; contentVersion: number; modules: CatalogModule[] }

export const CATALOG: CatalogCourse[] = ${JSON.stringify(pub, null, 1)};
`;
writeFileSync(new URL("../src/lib/education/catalog.generated.ts", import.meta.url), ts);

console.log(`education: ${CURRICULUM.length} courses, ${moduleRows.length} modules, ${lessonRows.length} lessons, ${assessments.length} assessments, ${itemRows.length} items, ${i18nRows.length} i18n rows`);
