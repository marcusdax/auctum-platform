-- Frappe LMS patterns for Learn (OSS embedding status, priority 14):
--   * certificates are issued by the database when a credential is issued or renewed, bound to the
--     account (user_id) and its certificate name; the hash is computed server-side over the same
--     canonical JSON the browser recomputes (merkle.ts canonicalJson); verification is public by
--     hash, listing is private;
--   * course authoring for QC managers: a lesson edit writes a new content version (other locales are
--     carried forward and marked outdated); a "material" edit also bumps the course version, which the
--     nightly credential scan treats as superseded content (re-certification);
--   * cohorts with a mentor: learners join with a code, the mentor sees progress (never drift data).

begin;

alter table public.accounts add column if not exists certificate_name text check (certificate_name is null or length(btrim(certificate_name)) between 2 and 80);

alter table public.certificates
  add column if not exists user_id uuid references auth.users (id) on delete cascade,
  add column if not exists credential_type text,
  add column if not exists content_version int;

create unique index if not exists certificates_user_course_version on public.certificates (user_id, course_id, content_version) where user_id is not null;

-- listing is private (holder names are personal); anyone verifies a hash through verify_certificate
drop policy if exists certificates_read on public.certificates;
create policy certificates_read on public.certificates for select to anon, authenticated using (account_id is null or account_id = auth.uid());
-- browsers no longer write certificates; the database issues them
drop policy if exists certificates_insert on public.certificates;

create or replace function public.set_certificate_name(p_name text) returns text
language sql security definer set search_path = public as $$
  update accounts set certificate_name = nullif(btrim(p_name), '') where user_id = auth.uid() returning coalesce(certificate_name, display_name);
$$;

create or replace function public.cert_canonical(p_holder text, p_course_id uuid, p_course text, p_score numeric, p_issued timestamptz) returns text
language sql immutable as $$
  -- byte-identical to canonicalJson({holder, course_id, course, score_pct, issued_at, issuer}) in src/lib/merkle.ts
  select '{"course":' || to_json(p_course)::text || ',"course_id":' || to_json(p_course_id::text)::text || ',"holder":' || to_json(p_holder)::text
      || ',"issued_at":' || to_json(p_issued)::text || ',"issuer":"Auctum Learn","score_pct":' || trim_scale(p_score)::text || '}';
$$;

create or replace function public.edu_issue_certificate() returns trigger
language plpgsql security definer set search_path = public as $$
declare co edu_courses; v_holder text; v_score numeric; v_at timestamptz := date_trunc('milliseconds', now()); v_title text;
begin
  if new.revoked_at is not null then return new; end if;
  if tg_op = 'UPDATE' and new.expires_at is not distinct from old.expires_at and new.content_version_set_json is not distinct from old.content_version_set_json then return new; end if;
  select * into co from edu_courses where credential_type = new.credential_type order by track limit 1;
  if co.id is null then return new; end if;
  if exists (select 1 from certificates where user_id = new.user_id and course_id = co.id and content_version = co.content_version) then return new; end if;
  select coalesce(nullif(btrim(certificate_name), ''), nullif(btrim(display_name), ''), 'Auctum learner') into v_holder from accounts where user_id = new.user_id;
  v_holder := coalesce(v_holder, 'Auctum learner');
  select max(t.score) into v_score from edu_assessment_attempts t join edu_assessments a on a.id = t.assessment_id join edu_modules m on m.id = a.module_id
   where m.course_id = co.id and t.user_id = new.user_id and t.passed;
  v_score := round(coalesce(v_score, 100), 2);
  v_title := 'Track ' || co.track || ' · ' || co.title_en;
  perform set_config('app.tenant_write', 'on', true);
  insert into certificates (holder_label, course_id, course_title, score_pct, cert_hash, issued_at, account_id, user_id, credential_type, content_version)
  values (v_holder, co.id, v_title, v_score,
          encode(extensions.digest(public.cert_canonical(v_holder, co.id, v_title, v_score, v_at), 'sha256'), 'hex'),
          v_at, new.user_id, new.user_id, new.credential_type, co.content_version);
  perform set_config('app.tenant_write', 'off', true);
  return new;
end $$;
drop trigger if exists edu_issue_certificate on public.edu_credentials;
create trigger edu_issue_certificate after insert or update on public.edu_credentials for each row execute function public.edu_issue_certificate();

create or replace function public.verify_certificate(p_hash text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('found', true, 'holder', c.holder_label, 'course', c.course_title, 'courseId', c.course_id, 'scorePct', c.score_pct,
           'issuedAt', c.issued_at, 'hash', c.cert_hash,
           'recomputed', encode(extensions.digest(public.cert_canonical(c.holder_label, c.course_id, c.course_title, c.score_pct, c.issued_at), 'sha256'), 'hex'),
           'credentialState', case when c.user_id is null then 'sample'
                                   when cr.revoked_at is not null then 'revoked'
                                   when cr.expires_at is not null and cr.expires_at < now() then 'expired'
                                   when cr.id is null then 'unknown' else 'active' end,
           'currentVersion', co.content_version = c.content_version)
    from certificates c
    left join edu_credentials cr on cr.user_id = c.user_id and cr.credential_type = c.credential_type
    left join edu_courses co on co.id = c.course_id
   where c.cert_hash = lower(btrim(p_hash))
  union all select jsonb_build_object('found', false) limit 1;
$$;

/* ---------------------------------------------------------------- authoring */

create or replace function public.edu_author_lesson(p_lesson uuid, p_locale text, p_title text, p_body_md text, p_material boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l edu_lessons; co edu_courses; v_new int; r edu_lesson_content;
begin
  if not public.edu_is_staff(auth.uid()) then raise exception 'course authoring is for QC managers' using errcode = '42501'; end if;
  select * into l from edu_lessons where id = p_lesson for update;
  if l.id is null then raise exception 'unknown lesson'; end if;
  if length(btrim(coalesce(p_title, ''))) < 3 or length(btrim(coalesce(p_body_md, ''))) < 20 then raise exception 'a title and at least a paragraph of body'; end if;
  if p_body_md ~* '<\s*(script|iframe|object|embed|style|img|svg)' then raise exception 'markdown only — no HTML'; end if;
  select * into r from edu_lesson_content where lesson_id = l.id and locale = p_locale and content_version = l.content_version;
  if r.id is null and p_locale <> 'en' then raise exception 'translate from an existing version: no % row at v%', p_locale, l.content_version; end if;
  v_new := l.content_version + 1;
  -- carry every locale forward; the edited one gets the new text, the rest are marked outdated
  insert into edu_lesson_content (lesson_id, locale, content_version, title, body_md, translated_from_version, source_locale, locale_variant_of,
                                  translation_status, fallback_locale, legal_review_required, native_review_required)
  select c.lesson_id, c.locale, v_new,
         case when c.locale = p_locale then btrim(p_title) else c.title end,
         case when c.locale = p_locale then p_body_md else c.body_md end,
         case when c.locale = 'en' then null else coalesce(c.translated_from_version, l.content_version) end,
         c.source_locale, c.locale_variant_of,
         case when c.locale = p_locale then (case when p_locale = 'en' then 'source' else 'human' end)
              when p_locale = 'en' and c.locale <> 'en' then 'outdated' else c.translation_status end,
         c.fallback_locale, c.legal_review_required, c.native_review_required
    from edu_lesson_content c where c.lesson_id = l.id and c.content_version = l.content_version;
  update edu_lessons set content_version = v_new where id = l.id;
  select co2.* into co from edu_courses co2 join edu_modules m on m.course_id = co2.id where m.id = l.module_id;
  if p_material then update edu_courses set content_version = content_version + 1 where id = co.id; end if;
  return jsonb_build_object('lesson', l.id, 'contentVersion', v_new, 'courseVersion', co.content_version + case when p_material then 1 else 0 end, 'material', p_material);
end $$;

create or replace function public.edu_lesson_source(p_lesson uuid, p_locale text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.edu_is_staff(auth.uid()) then
    (select jsonb_build_object('title', c.title, 'bodyMd', c.body_md, 'contentVersion', c.content_version, 'status', c.translation_status)
       from edu_lesson_content c join edu_lessons l on l.id = c.lesson_id and c.content_version = l.content_version
      where c.lesson_id = p_lesson and c.locale = p_locale) end;
$$;

/* ---------------------------------------------------------------- cohorts */

create table if not exists public.edu_cohorts (
  id uuid primary key default gen_random_uuid(),
  mentor_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 3 and 80),
  course_id uuid not null references public.edu_courses (id),
  starts_on date not null default current_date,
  ends_on date,
  join_code text not null unique default upper(encode(extensions.gen_random_bytes(4), 'hex')),
  created_at timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on)
);
create table if not exists public.edu_cohort_members (
  cohort_id uuid not null references public.edu_cohorts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (cohort_id, user_id)
);
alter table public.edu_cohorts enable row level security;
alter table public.edu_cohort_members enable row level security;
grant select, insert, update, delete on public.edu_cohorts to authenticated;
grant select, delete on public.edu_cohort_members to authenticated;

-- helpers break the cohorts <-> members policy cycle
create or replace function public.edu_in_cohort(p_cohort uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from edu_cohort_members m where m.cohort_id = p_cohort and m.user_id = auth.uid());
$$;
create or replace function public.edu_mentors_cohort(p_cohort uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from edu_cohorts c where c.id = p_cohort and c.mentor_id = auth.uid());
$$;

drop policy if exists edu_cohorts_read on public.edu_cohorts;
create policy edu_cohorts_read on public.edu_cohorts for select to authenticated
  using (mentor_id = auth.uid() or public.edu_in_cohort(id));
drop policy if exists edu_cohorts_write on public.edu_cohorts;
create policy edu_cohorts_write on public.edu_cohorts for insert to authenticated with check (mentor_id = auth.uid());
drop policy if exists edu_cohorts_update on public.edu_cohorts;
create policy edu_cohorts_update on public.edu_cohorts for update to authenticated using (mentor_id = auth.uid()) with check (mentor_id = auth.uid());
drop policy if exists edu_cohorts_delete on public.edu_cohorts;
create policy edu_cohorts_delete on public.edu_cohorts for delete to authenticated using (mentor_id = auth.uid());
drop policy if exists edu_cohort_members_read on public.edu_cohort_members;
create policy edu_cohort_members_read on public.edu_cohort_members for select to authenticated
  using (user_id = auth.uid() or public.edu_mentors_cohort(cohort_id));
drop policy if exists edu_cohort_members_leave on public.edu_cohort_members;
create policy edu_cohort_members_leave on public.edu_cohort_members for delete to authenticated
  using (user_id = auth.uid() or public.edu_mentors_cohort(cohort_id));

create or replace function public.edu_join_cohort(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c edu_cohorts;
begin
  if auth.uid() is null then raise exception 'sign in to join a cohort' using errcode = '42501'; end if;
  select * into c from edu_cohorts where join_code = upper(btrim(p_code));
  if c.id is null then raise exception 'no cohort with that code'; end if;
  if c.ends_on is not null and c.ends_on < current_date then raise exception 'that cohort has ended'; end if;
  if c.mentor_id = auth.uid() then raise exception 'you mentor this cohort'; end if;
  insert into edu_cohort_members (cohort_id, user_id) values (c.id, auth.uid()) on conflict do nothing;
  return jsonb_build_object('cohortId', c.id, 'name', c.name, 'courseId', c.course_id);
end $$;

-- Mentor view: progress only (lessons, assessments passed, credential state). No drift, no scores of others' calibrations.
create or replace function public.edu_cohort_progress(p_cohort uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c edu_cohorts; v_lessons int; v_asmts int;
begin
  select * into c from edu_cohorts where id = p_cohort;
  if c.id is null or c.mentor_id <> auth.uid() then raise exception 'only the mentor sees cohort progress' using errcode = '42501'; end if;
  select count(*) into v_lessons from edu_lessons l join edu_modules m on m.id = l.module_id where m.course_id = c.course_id;
  select count(*) into v_asmts from edu_assessments a join edu_modules m on m.id = a.module_id where m.course_id = c.course_id and a.kind in ('knowledge_check', 'scenario');
  return jsonb_build_object('cohort', c.name, 'lessons', v_lessons, 'assessments', v_asmts, 'members', coalesce((
    select jsonb_agg(jsonb_build_object(
      'name', public.sender_name(mm.user_id), 'joinedAt', mm.joined_at,
      'lessonsDone', (select count(distinct p.lesson_id) from edu_lesson_progress p join edu_enrollments e on e.id = p.enrollment_id
                        join edu_lessons l on l.id = p.lesson_id join edu_modules m on m.id = l.module_id
                       where e.user_id = mm.user_id and m.course_id = c.course_id and p.state = 'completed'),
      'assessmentsPassed', (select count(distinct t.assessment_id) from edu_assessment_attempts t join edu_assessments a on a.id = t.assessment_id
                              join edu_modules m on m.id = a.module_id where t.user_id = mm.user_id and m.course_id = c.course_id and t.passed and a.kind in ('knowledge_check', 'scenario')),
      'credential', (select case when cr.revoked_at is not null then 'revoked' when cr.expires_at < now() then 'expired' else 'active' end
                       from edu_credentials cr join edu_courses co on co.credential_type = cr.credential_type where cr.user_id = mm.user_id and co.id = c.course_id limit 1),
      'lastActive', (select max(p.completed_at) from edu_lesson_progress p join edu_enrollments e on e.id = p.enrollment_id where e.user_id = mm.user_id))
      order by mm.joined_at)
      from edu_cohort_members mm where mm.cohort_id = c.id), '[]'::jsonb));
end $$;

revoke all on function public.set_certificate_name(text), public.edu_author_lesson(uuid, text, text, text, boolean), public.edu_lesson_source(uuid, text),
  public.edu_join_cohort(text), public.edu_cohort_progress(uuid) from public, anon;
grant execute on function public.set_certificate_name(text), public.edu_author_lesson(uuid, text, text, text, boolean), public.edu_lesson_source(uuid, text),
  public.edu_join_cohort(text), public.edu_cohort_progress(uuid) to authenticated;
grant execute on function public.verify_certificate(text), public.cert_canonical(text, uuid, text, numeric, timestamptz) to anon, authenticated;

commit;

notify pgrst, 'reload schema';
