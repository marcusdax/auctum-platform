-- Admin console (/app/admin, hidden route). Additive and idempotent. Depends on 20261128000000_partner_program.sql.
-- Authority is server-side only: the existing public.platform_admins table + public.is_platform_admin(). Every
-- admin RPC is security definer, checks is_platform_admin() first, and writes a row to public.admin_audit.
-- No email is hardcoded here: public.grant_admin(email) is run manually from the SQL editor (service role / postgres).
begin;

/* ------------------------------------------------------------- audit */
create table if not exists public.admin_audit (
  id bigint generated always as identity primary key,
  actor uuid references auth.users (id) on delete set null,
  action text not null check (length(action) between 1 and 80),
  target text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists admin_audit_created on public.admin_audit (created_at desc);
alter table public.admin_audit enable row level security;
revoke insert, update, delete on public.admin_audit from anon, authenticated;
drop policy if exists admin_audit_read on public.admin_audit;
create policy admin_audit_read on public.admin_audit for select to authenticated using (public.is_platform_admin());

create or replace function public.admin_guard() returns uuid
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_platform_admin() then raise exception 'platform admins only' using errcode = '42501'; end if;
  return auth.uid();
end $$;

create or replace function public.admin_log(p_action text, p_target text, p_detail jsonb) returns void
language sql security definer set search_path = public as $$
  insert into admin_audit (actor, action, target, detail) values (auth.uid(), p_action, p_target, coalesce(p_detail, '{}'::jsonb));
$$;
revoke execute on function public.admin_log(text, text, jsonb) from public, anon, authenticated;

/* ------------------------------------------------------------- roles */
-- Run manually: select public.grant_admin('<their sign-in email>');  (not callable by app users)
create or replace function public.grant_admin(p_email text) returns uuid
language plpgsql security definer set search_path = public, auth as $$
declare v uuid;
begin
  select id into v from auth.users where lower(email) = lower(btrim(p_email));
  if v is null then raise exception 'no account with that email'; end if;
  insert into platform_admins (user_id) values (v) on conflict do nothing;
  insert into admin_audit (actor, action, target, detail) values (auth.uid(), 'role.grant_admin', v::text, jsonb_build_object('via', 'sql'));
  return v;
end $$;
revoke execute on function public.grant_admin(text) from public, anon, authenticated;

create or replace function public.admin_set_admin(p_user uuid, p_on boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := public.admin_guard();
begin
  if p_on then insert into platform_admins (user_id) values (p_user) on conflict do nothing;
  else
    if p_user = me then raise exception 'you cannot revoke your own admin role'; end if;
    delete from platform_admins where user_id = p_user;
  end if;
  perform public.admin_log(case when p_on then 'role.grant_admin' else 'role.revoke_admin' end, p_user::text, '{}'::jsonb);
  return jsonb_build_object('user_id', p_user, 'admin', p_on);
end $$;

create or replace function public.admin_search_accounts(p_q text default '') returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform public.admin_guard();
  return coalesce((select jsonb_agg(r) from (
    select u.id as user_id, u.email, u.created_at, a.persona_tier, a.display_name, a.business_name,
           exists (select 1 from platform_admins pa where pa.user_id = u.id) as is_admin,
           (select array_agg(s.plan_code) from billing_subscriptions s where s.user_id = u.id and s.status in ('active', 'trialing', 'past_due')) as plans
      from auth.users u left join accounts a on a.user_id = u.id
     where coalesce(btrim(p_q), '') = '' or u.email ilike '%' || btrim(p_q) || '%' or a.display_name ilike '%' || btrim(p_q) || '%'
        or a.business_name ilike '%' || btrim(p_q) || '%'
     order by u.created_at desc limit 50) r), '[]'::jsonb);
end $$;

create or replace function public.admin_set_tier(p_user uuid, p_tier text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_old text;
begin
  perform public.admin_guard();
  if p_tier not in ('farmer', 'roaster', 'shop', 'consumer') then raise exception 'unknown tier'; end if;
  select persona_tier into v_old from accounts where user_id = p_user;
  insert into accounts (user_id, persona_tier) values (p_user, p_tier)
    on conflict (user_id) do update set persona_tier = excluded.persona_tier, updated_at = now();
  perform public.admin_log('account.set_tier', p_user::text, jsonb_build_object('from', v_old, 'to', p_tier));
  return jsonb_build_object('user_id', p_user, 'persona_tier', p_tier);
end $$;

/* ------------------------------------------------------------- plans & features */
create or replace function public.admin_plans() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return coalesce((select jsonb_agg(to_jsonb(p) order by p.persona_tier, p.rank) from billing_plans p), '[]'::jsonb);
end $$;

create or replace function public.admin_plan_feature(p_code text, p_feature text, p_on boolean) returns text[]
language plpgsql security definer set search_path = public as $$
declare v text[];
begin
  perform public.admin_guard();
  if p_feature !~ '^[a-z0-9_-]+:[a-z0-9_:-]+$' then raise exception 'feature keys look like area:name'; end if;
  update billing_plans set features = case when p_on then array(select distinct unnest(features || p_feature))
                                           else array_remove(features, p_feature) end, updated_at = now()
   where code = p_code returning features into v;
  if v is null then raise exception 'unknown plan'; end if;
  perform public.admin_log(case when p_on then 'plan.feature_on' else 'plan.feature_off' end, p_code, jsonb_build_object('feature', p_feature));
  return v;
end $$;

/* ------------------------------------------------------------- partner program */
create or replace function public.admin_partner_settings(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s partner_program_settings;
begin
  perform public.admin_guard();
  update partner_program_settings set
    reward_mode = coalesce(p ->> 'reward_mode', reward_mode),
    reward_credit_cents = case when p ? 'reward_credit_cents' then (p ->> 'reward_credit_cents')::int else reward_credit_cents end,
    reward_cap_cents = case when p ? 'reward_cap_cents' then (p ->> 'reward_cap_cents')::int else reward_cap_cents end,
    max_credited_per_year = case when p ? 'max_credited_per_year' then (p ->> 'max_credited_per_year')::int else max_credited_per_year end,
    qualify_after_paid_invoices = coalesce((p ->> 'qualify_after_paid_invoices')::int, qualify_after_paid_invoices),
    referee_discount_pct = case when p ? 'referee_discount_pct' then (p ->> 'referee_discount_pct')::int else referee_discount_pct end,
    referee_discount_months = coalesce((p ->> 'referee_discount_months')::int, referee_discount_months),
    -- a changed discount needs a new Stripe coupon; checkout recreates it when this is NULL
    stripe_coupon_id = case when p ? 'referee_discount_pct' or p ? 'referee_discount_months' then null else stripe_coupon_id end,
    updated_at = now()
  where id returning * into s;
  perform public.admin_log('partner.settings', 'partner_program_settings', p);
  return to_jsonb(s);
end $$;

create or replace function public.admin_partner_overview() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform public.admin_guard();
  return jsonb_build_object(
    'settings', (select to_jsonb(s) from partner_program_settings s where s.id),
    'referrals', coalesce((select jsonb_agg(r) from (
      select pr.*, pu.email as partner_email, ru.email as referee_email,
             (select jsonb_build_object('id', c.id, 'amount_cents', c.amount_cents, 'status', c.status) from partner_credits c where c.referral_id = pr.id) as credit
        from partner_referrals pr
        left join auth.users pu on pu.id = pr.partner_user_id
        left join auth.users ru on ru.id = pr.referee_user_id
       order by pr.created_at desc limit 200) r), '[]'::jsonb));
end $$;

-- approve (credit) a qualified referral manually, or reverse an existing credit
create or replace function public.admin_partner_credit(p_referral uuid, p_action text, p_amount_cents integer default null, p_note text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare r partner_referrals; c partner_credits;
begin
  perform public.admin_guard();
  select * into r from partner_referrals where id = p_referral;
  if r.id is null then raise exception 'unknown referral'; end if;
  if p_action = 'approve' then
    if r.status <> 'qualified' then raise exception 'only qualified referrals can be credited'; end if;
    if coalesce(p_amount_cents, 0) <= 0 then raise exception 'amount required'; end if;
    insert into partner_credits (user_id, referral_id, amount_cents, note, status, reviewed_by)
    values (r.partner_user_id, r.id, p_amount_cents, coalesce(nullif(p_note, ''), 'approved by admin'), 'credited', auth.uid())
    on conflict (referral_id) do update set status = 'credited', amount_cents = excluded.amount_cents, reviewed_by = auth.uid(), note = excluded.note
    returning * into c;
  elsif p_action = 'reverse' then
    update partner_credits set status = 'reversed', reviewed_by = auth.uid(), note = coalesce(nullif(p_note, ''), 'reversed by admin')
     where referral_id = r.id returning * into c;
    if c.id is null then raise exception 'no credit to reverse'; end if;
  elsif p_action = 'void' then
    update partner_referrals set status = 'void' where id = r.id;
    update partner_credits set status = 'reversed', reviewed_by = auth.uid() where referral_id = r.id;
  else raise exception 'unknown action';
  end if;
  perform public.admin_log('partner.credit_' || p_action, r.id::text, jsonb_build_object('amount_cents', p_amount_cents, 'note', p_note));
  return jsonb_build_object('referral', r.id, 'action', p_action, 'credit', to_jsonb(c));
end $$;

/* ------------------------------------------------------------- moderation */
alter table public.listings add column if not exists hidden_at timestamptz;
alter table public.listings add column if not exists hidden_reason text;
alter table public.feed_posts add column if not exists hidden_at timestamptz;
alter table public.feed_posts add column if not exists hidden_reason text;
alter table public.fermentation_qc_checks add column if not exists hidden_at timestamptz;
alter table public.fermentation_qc_checks add column if not exists hidden_reason text;
alter table public.fermentation_qc_checks add column if not exists reviewed_at timestamptz;

-- restrictive policies: hidden rows disappear for everyone except their owner and platform admins
drop policy if exists listings_not_hidden on public.listings;
create policy listings_not_hidden on public.listings as restrictive for select to anon, authenticated
  using (hidden_at is null or public.is_platform_admin() or seller_id in (select id from profiles where user_id = auth.uid()));
drop policy if exists feed_posts_not_hidden on public.feed_posts;
create policy feed_posts_not_hidden on public.feed_posts as restrictive for select to anon, authenticated
  using (hidden_at is null or public.is_platform_admin() or author_id in (select id from profiles where user_id = auth.uid()));
drop policy if exists qc_checks_not_hidden on public.fermentation_qc_checks;
create policy qc_checks_not_hidden on public.fermentation_qc_checks as restrictive for select to anon, authenticated
  using (hidden_at is null or public.is_platform_admin() or account_id = auth.uid());

-- queue: kind = listings | feed_posts | qc_checks (flagged = failed QC checks not yet reviewed)
create or replace function public.admin_moderation(p_kind text, p_include_hidden boolean default true) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  if p_kind = 'listings' then
    return coalesce((select jsonb_agg(x) from (select id, title, description as body, listing_type as kind, status, hidden_at, hidden_reason, created_at
      from listings where p_include_hidden or hidden_at is null order by created_at desc limit 100) x), '[]'::jsonb);
  elsif p_kind = 'feed_posts' then
    return coalesce((select jsonb_agg(x) from (select id, title, content as body, post_type as kind, hidden_at, hidden_reason, created_at
      from feed_posts where p_include_hidden or hidden_at is null order by created_at desc limit 100) x), '[]'::jsonb);
  elsif p_kind = 'qc_checks' then
    return coalesce((select jsonb_agg(x) from (select id, check_label as title, 'target ' || target || ' · measured ' || measured || ' · signed ' || signer as body,
      stage as kind, passed, reviewed_at, hidden_at, hidden_reason, created_at
      from fermentation_qc_checks where not passed and (p_include_hidden or hidden_at is null) order by created_at desc limit 100) x), '[]'::jsonb);
  end if;
  raise exception 'unknown queue';
end $$;

create or replace function public.admin_moderate(p_kind text, p_id uuid, p_action text, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform public.admin_guard();
  if p_action not in ('hide', 'unhide', 'reviewed') then raise exception 'unknown action'; end if;
  if p_kind = 'listings' then
    update listings set hidden_at = case when p_action = 'hide' then now() when p_action = 'unhide' then null else hidden_at end,
      hidden_reason = case when p_action = 'hide' then p_reason when p_action = 'unhide' then null else hidden_reason end where id = p_id;
  elsif p_kind = 'feed_posts' then
    update feed_posts set hidden_at = case when p_action = 'hide' then now() when p_action = 'unhide' then null else hidden_at end,
      hidden_reason = case when p_action = 'hide' then p_reason when p_action = 'unhide' then null else hidden_reason end where id = p_id;
  elsif p_kind = 'qc_checks' then
    update fermentation_qc_checks set hidden_at = case when p_action = 'hide' then now() when p_action = 'unhide' then null else hidden_at end,
      hidden_reason = case when p_action = 'hide' then p_reason when p_action = 'unhide' then null else hidden_reason end,
      reviewed_at = now() where id = p_id;
  else raise exception 'unknown queue';
  end if;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'not found'; end if;
  perform public.admin_log('moderation.' || p_action, p_kind || ':' || p_id, jsonb_build_object('reason', p_reason));
  return jsonb_build_object('kind', p_kind, 'id', p_id, 'action', p_action);
end $$;

/* ------------------------------------------------------------- platform health */
create or replace function public.admin_health() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform public.admin_guard();
  return jsonb_build_object(
    'signups_total', (select count(*) from auth.users),
    'signups_7d', (select count(*) from auth.users where created_at >= now() - interval '7 days'),
    'signups_30d', (select count(*) from auth.users where created_at >= now() - interval '30 days'),
    'paid_accounts', (select count(distinct s.user_id) from billing_subscriptions s join billing_plans p on p.code = s.plan_code
                        where s.status in ('active', 'past_due') and p.amount_cents > 0),
    'paid_30d', (select count(distinct s.user_id) from billing_subscriptions s join billing_plans p on p.code = s.plan_code
                   where s.status in ('active', 'past_due') and p.amount_cents > 0 and s.created_at >= now() - interval '30 days'),
    'by_tier', (select coalesce(jsonb_object_agg(persona_tier, n), '{}'::jsonb) from (select persona_tier, count(*) n from accounts group by 1) t),
    'funnel', (select coalesce(jsonb_object_agg(stage, n), '{}'::jsonb) from (select stage, count(*) n from funnel_events group by 1) f),
    'referrals', (select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) from (select status, count(*) n from partner_referrals group by 1) r),
    'credits_cents', (select coalesce(sum(amount_cents), 0) from partner_credits where status = 'credited'),
    'audit', coalesce((select jsonb_agg(a) from (select * from admin_audit order by created_at desc limit 25) a), '[]'::jsonb));
end $$;

/* ------------------------------------------------------------- curriculum maker (writes the live edu_* schema) */
-- Learn already reads edu_catalog() (published courses only) and falls back to the bundled generated catalog, so a
-- published DB course appears on Learn with no client merge. Drafts are visible only through admin_curriculum().
create or replace function public.admin_curriculum(p_course uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  if p_course is null then
    return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'slug', slug, 'track', track, 'title', title_en, 'status', status,
      'audience', audience, 'modules', (select count(*) from edu_modules m where m.course_id = c.id)) order by track, slug) from edu_courses c), '[]'::jsonb);
  end if;
  return (select jsonb_build_object('id', c.id, 'slug', c.slug, 'track', c.track, 'title', c.title_en, 'status', c.status, 'audience', c.audience,
    'modules', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'code', m.code, 'ordinal', m.ordinal, 'title', m.title_en,
      'lessons', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'ordinal', l.ordinal, 'estMinutes', l.est_minutes,
          'title', x.title, 'bodyMd', x.body_md) order by l.ordinal)
        from edu_lessons l left join edu_lesson_content x on x.lesson_id = l.id and x.locale = 'en' and x.content_version = l.content_version
        where l.module_id = m.id), '[]'::jsonb),
      'checks', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title,
          'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'prompt', i.prompt, 'options', i.options, 'correct', k.key_json ->> 'correct') order by i.ordinal)
            from edu_assessment_items i left join edu_assessment_keys k on k.item_id = i.id where i.assessment_id = a.id), '[]'::jsonb)))
        from edu_assessments a where a.module_id = m.id and a.kind = 'knowledge_check'), '[]'::jsonb)) order by m.ordinal)
      from edu_modules m where m.course_id = c.id), '[]'::jsonb))
    from edu_courses c where c.id = p_course);
end $$;

-- Seeded (generated) curriculum is owned by the repo and re-synced by migrations; the console edits only what it made.
create or replace function public.admin_owned_course(p_course uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from edu_courses where id = p_course and title_key like 'course.admin.%');
$$;
create or replace function public.admin_owned_module(p_module uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from edu_modules m where m.id = p_module and m.source_ref = 'admin-console' and public.admin_owned_course(m.course_id));
$$;

create or replace function public.admin_save_course(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid := coalesce((p ->> 'id')::uuid, gen_random_uuid()); v_key text;
begin
  perform public.admin_guard();
  if coalesce(p ->> 'slug', '') !~ '^[a-z0-9][a-z0-9-]{2,60}$' then raise exception 'slug: lowercase letters, digits, dashes'; end if;
  if length(btrim(coalesce(p ->> 'title', ''))) < 3 then raise exception 'title required'; end if;
  if p ? 'id' and not public.admin_owned_course(v) then raise exception 'seeded courses are edited in the repo, not the console'; end if;
  v_key := 'course.admin.' || replace(p ->> 'slug', '-', '_') || '.title';
  insert into edu_courses (id, slug, track, title_key, title_en, audience, is_gating, optional, status)
  values (v, p ->> 'slug', coalesce(p ->> 'track', 'A'), v_key, btrim(p ->> 'title'), coalesce(nullif(p ->> 'audience', ''), 'all'), false, true, 'draft')
  on conflict (id) do update set slug = excluded.slug, track = excluded.track, title_en = excluded.title_en, audience = excluded.audience;
  insert into edu_i18n (locale, key, value, translation_status) values ('en', v_key, btrim(p ->> 'title'), 'source')
  on conflict (locale, key) do update set value = excluded.value;
  perform public.admin_log('curriculum.save_course', v::text, p);
  return v;
end $$;

create or replace function public.admin_set_course_status(p_course uuid, p_status text) returns text
language plpgsql security definer set search_path = public as $$
begin
  perform public.admin_guard();
  if p_status not in ('draft', 'published', 'retired') then raise exception 'unknown status'; end if;
  if p_status = 'published' and not exists (select 1 from edu_modules m join edu_lessons l on l.module_id = m.id where m.course_id = p_course) then
    raise exception 'add at least one lesson before publishing';
  end if;
  update edu_courses set status = p_status where id = p_course;
  if not found then raise exception 'unknown course'; end if;
  perform public.admin_log('curriculum.status_' || p_status, p_course::text, '{}'::jsonb);
  return p_status;
end $$;

create or replace function public.admin_save_module(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid := coalesce((p ->> 'id')::uuid, gen_random_uuid()); v_course uuid := (p ->> 'courseId')::uuid; v_ord int;
begin
  perform public.admin_guard();
  if length(btrim(coalesce(p ->> 'title', ''))) < 3 then raise exception 'title required'; end if;
  if not public.admin_owned_course(v_course) then raise exception 'seeded courses are edited in the repo, not the console'; end if;
  select coalesce(max(ordinal), 0) + 1 into v_ord from edu_modules where course_id = v_course;
  insert into edu_modules (id, course_id, ordinal, code, title_key, title_en, source_ref)
  values (v, v_course, coalesce((p ->> 'ordinal')::int, v_ord), 'ADM-' || upper(substr(replace(v::text, '-', ''), 1, 8)),
          'module.admin.' || v || '.title', btrim(p ->> 'title'), 'admin-console')
  on conflict (id) do update set title_en = excluded.title_en, ordinal = coalesce((p ->> 'ordinal')::int, edu_modules.ordinal);
  perform public.admin_log('curriculum.save_module', v::text, p);
  return v;
end $$;

create or replace function public.admin_save_lesson(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid := coalesce((p ->> 'id')::uuid, gen_random_uuid()); v_mod uuid := (p ->> 'moduleId')::uuid; v_ord int; v_ver int;
begin
  perform public.admin_guard();
  if length(btrim(coalesce(p ->> 'title', ''))) < 3 then raise exception 'title required'; end if;
  if length(btrim(coalesce(p ->> 'bodyMd', ''))) < 1 then raise exception 'lesson body required'; end if;
  if not public.admin_owned_module(v_mod) then raise exception 'seeded modules are edited in the repo, not the console'; end if;
  select coalesce(max(ordinal), 0) + 1 into v_ord from edu_lessons where module_id = v_mod;
  insert into edu_lessons (id, module_id, ordinal, title_key, est_minutes, source_ref)
  values (v, v_mod, coalesce((p ->> 'ordinal')::int, v_ord), 'lesson.admin.' || v || '.title', greatest(coalesce((p ->> 'estMinutes')::int, 5), 1), 'admin-console')
  on conflict (id) do update set est_minutes = excluded.est_minutes, ordinal = coalesce((p ->> 'ordinal')::int, edu_lessons.ordinal);
  select content_version into v_ver from edu_lessons where id = v;
  insert into edu_lesson_content (lesson_id, locale, content_version, title, body_md, translation_status)
  values (v, 'en', v_ver, btrim(p ->> 'title'), p ->> 'bodyMd', 'source')
  on conflict (lesson_id, locale, content_version) do update set title = excluded.title, body_md = excluded.body_md;
  perform public.admin_log('curriculum.save_lesson', v::text, p - 'bodyMd');
  return v;
end $$;

-- knowledge check: { id?, moduleId, title, items: [{ prompt, options: [{id,text}], correct }] } — replaces the items
create or replace function public.admin_save_check(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid := coalesce((p ->> 'id')::uuid, gen_random_uuid()); it jsonb; n int := 0; v_item uuid;
begin
  perform public.admin_guard();
  if not public.admin_owned_module((p ->> 'moduleId')::uuid) then raise exception 'seeded modules are edited in the repo, not the console'; end if;
  if jsonb_array_length(coalesce(p -> 'items', '[]'::jsonb)) = 0 then raise exception 'add at least one question'; end if;
  insert into edu_assessments (id, module_id, kind, title)
  values (v, (p ->> 'moduleId')::uuid, 'knowledge_check', coalesce(nullif(btrim(p ->> 'title'), ''), 'Knowledge check'))
  on conflict (id) do update set title = excluded.title;
  delete from edu_assessment_items where assessment_id = v; -- the check's own questions only (keys cascade)
  for it in select * from jsonb_array_elements(p -> 'items') loop
    n := n + 1;
    if jsonb_array_length(coalesce(it -> 'options', '[]'::jsonb)) < 2 then raise exception 'question % needs two or more options', n; end if;
    if not exists (select 1 from jsonb_array_elements(it -> 'options') o where o ->> 'id' = it ->> 'correct') then
      raise exception 'question % has no correct option', n;
    end if;
    insert into edu_assessment_items (id, assessment_id, ordinal, prompt, item_type, options)
    values (gen_random_uuid(), v, n, it ->> 'prompt', 'single_choice', it -> 'options') returning id into v_item;
    insert into edu_assessment_keys (item_id, key_json) values (v_item, jsonb_build_object('correct', it ->> 'correct'));
  end loop;
  perform public.admin_log('curriculum.save_check', v::text, jsonb_build_object('items', n));
  return v;
end $$;

/* ------------------------------------------------------------- grants */
do $$ declare f text; begin
  foreach f in array array[
    'admin_set_admin(uuid, boolean)', 'admin_search_accounts(text)', 'admin_set_tier(uuid, text)', 'admin_plans()',
    'admin_plan_feature(text, text, boolean)', 'admin_partner_settings(jsonb)', 'admin_partner_overview()',
    'admin_partner_credit(uuid, text, integer, text)', 'admin_moderation(text, boolean)', 'admin_moderate(text, uuid, text, text)',
    'admin_health()', 'admin_curriculum(uuid)', 'admin_save_course(jsonb)', 'admin_set_course_status(uuid, text)',
    'admin_save_module(jsonb)', 'admin_save_lesson(jsonb)', 'admin_save_check(jsonb)', 'admin_guard()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

commit;
notify pgrst, 'reload schema';
