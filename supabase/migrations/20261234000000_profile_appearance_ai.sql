-- Profile appearance: custom backgrounds (profile hero, storefront, Space cover, short loop video) and
-- AI-generated drafts through sunra.ai, included under platform caps (no credit sales).
--
--   profiles.appearance            public jsonb: {hero, storefront, video, hidden[]}. Written only by
--                                  update_profile_appearance() (members, uploads) and the profile-ai /
--                                  media Edge Functions (service role). profile_guard refuses direct edits.
--   profile_ai_settings            one row, edited in Admin > Platform settings (on/off, $ cap, per-member
--                                  caps, model allowlist, eligibility). Funding is untouched.
--   profile_ai_generations         every sunra request: queued -> running -> draft -> approved | rejected |
--                                  failed | expired | deleted. Drafts count toward the monthly cap.
--   profile_media_reports          member reports on a profile image, video or Space cover; admins hide.
--   buckets                        profile-backgrounds (public; {uid}/… uploads, ai/{uid}/… approved AI)
--                                  profile-ai-drafts (private; only the Edge Function reads or writes)
--   pg_cron                        profile_ai_expire_drafts: drafts older than 30 days become expired;
--                                  the Edge Function then removes their files (SQL cannot delete objects).
-- Real data only, never generated: Patron, Foundry provenance, Cupper scores, and any Space linked to a
-- cupping table (cupping_groups / cupping_group_links) — enforced in profile_ai_reserve().
begin;

/* ---------------------------------------------------------------- appearance on the profile */
alter table public.profiles add column if not exists appearance jsonb not null default '{}'::jsonb;

create or replace function public.profile_guard()
 returns trigger
 language plpgsql
as $function$
begin
  if coalesce(auth.role(), '') = 'service_role' or current_user in ('postgres', 'supabase_admin')
     or coalesce(current_setting('app.tenant_write', true), '') = 'on' then
    return new;
  end if;
  if new.user_id is distinct from old.user_id or new.persona_tier is distinct from old.persona_tier
     or new.reputation_score is distinct from old.reputation_score or new.is_distiller is distinct from old.is_distiller then
    raise exception 'persona, reputation and verification fields are set by AUCTUM, not edited by members' using errcode = '42501';
  end if;
  if new.appearance is distinct from old.appearance then
    raise exception 'appearance is saved through update_profile_appearance' using errcode = '42501';
  end if;
  return new;
end $function$;

-- the public URL prefix every stored background must start with (the project's own Storage)
create or replace function public.profile_bg_url_ok(p_url text, p_user uuid) returns boolean
language sql immutable as $$
  select p_url is null or (
    p_url ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/profile-backgrounds/'
    and (p_url like '%/profile-backgrounds/' || p_user::text || '/%' or p_url like '%/profile-backgrounds/ai/' || p_user::text || '/%')
    and p_url !~ '[\s"''<>]'
    and length(p_url) <= 600)
$$;

-- members save hero / storefront backgrounds (uploads, or an AI image they already approved); video is
-- written by the media / profile-ai functions only, so a member can only clear it here.
create or replace function public.update_profile_appearance(p_surface text, p_value jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_profile uuid; v_old jsonb; v_new jsonb; v_url text; v_overlay text; v_fx numeric; v_fy numeric;
begin
  if auth.uid() is null then raise exception 'sign in' using errcode = '42501'; end if;
  select id, appearance into v_profile, v_old from profiles where user_id = auth.uid() order by created_at limit 1;
  if v_profile is null then raise exception 'no profile yet' using errcode = 'P0002'; end if;
  if p_surface not in ('hero', 'storefront', 'video') then raise exception 'unknown surface' using errcode = '22023'; end if;
  if p_value is null or p_value = 'null'::jsonb then
    v_new := v_old - p_surface;
  elsif p_surface = 'video' then
    raise exception 'videos are saved by the upload itself' using errcode = '42501';
  else
    v_url := p_value->>'url';
    if v_url is null or not public.profile_bg_url_ok(v_url, auth.uid()) then
      raise exception 'that image is not one of your AUCTUM uploads' using errcode = '22023';
    end if;
    if coalesce(v_old->'hidden', '[]'::jsonb) ? v_url then
      raise exception 'that image was removed after a report' using errcode = '42501';
    end if;
    v_overlay := coalesce(p_value->>'overlay', 'auto');
    if v_overlay not in ('auto', 'light', 'medium', 'strong') then raise exception 'overlay must be auto, light, medium or strong' using errcode = '22023'; end if;
    v_fx := least(greatest(coalesce((p_value->'focal'->>'x')::numeric, 0.5), 0), 1);
    v_fy := least(greatest(coalesce((p_value->'focal'->>'y')::numeric, 0.5), 0), 1);
    v_new := jsonb_set(v_old, array[p_surface], jsonb_build_object(
      'url', v_url,
      'ai', v_url like '%/profile-backgrounds/ai/%',
      'overlay', v_overlay,
      'tone', least(greatest(coalesce((p_value->>'tone')::numeric, 0.5), 0), 1),
      'focal', jsonb_build_object('x', v_fx, 'y', v_fy),
      'at', now()));
  end if;
  perform set_config('app.tenant_write', 'on', true);
  update profiles set appearance = v_new where id = v_profile;
  perform set_config('app.tenant_write', 'off', true);
  return v_new;
end $$;
revoke all on function public.update_profile_appearance(text, jsonb) from public, anon;
grant execute on function public.update_profile_appearance(text, jsonb) to authenticated;

/* ---------------------------------------------------------------- buckets */
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('profile-backgrounds', 'profile-backgrounds', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('profile-ai-drafts', 'profile-ai-drafts', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;

    drop policy if exists profile_backgrounds_write on storage.objects;
    create policy profile_backgrounds_write on storage.objects for insert to authenticated
      with check (bucket_id = 'profile-backgrounds' and (storage.foldername(name))[1] = auth.uid()::text);
    drop policy if exists profile_backgrounds_update on storage.objects;
    create policy profile_backgrounds_update on storage.objects for update to authenticated
      using (bucket_id = 'profile-backgrounds' and (storage.foldername(name))[1] = auth.uid()::text)
      with check (bucket_id = 'profile-backgrounds' and (storage.foldername(name))[1] = auth.uid()::text);
    drop policy if exists profile_backgrounds_delete on storage.objects;
    create policy profile_backgrounds_delete on storage.objects for delete to authenticated
      using (bucket_id = 'profile-backgrounds' and (storage.foldername(name))[1] = auth.uid()::text);
    -- profile-ai-drafts: no member policies at all; the Edge Function uses the service role
  end if;
end $$;

/* ---------------------------------------------------------------- settings (admin-editable) */
create table if not exists public.profile_ai_settings (
  id int primary key default 1 check (id = 1),
  enabled boolean not null default true,
  monthly_cap_usd numeric(10,2) not null default 100 check (monthly_cap_usd >= 0 and monthly_cap_usd <= 10000),
  alert_pct int not null default 80 check (alert_pct between 1 and 100),
  images_per_member int not null default 20 check (images_per_member between 0 and 500),
  videos_per_member int not null default 3 check (videos_per_member between 0 and 100),
  image_model text not null default 'bytedance/seedream-5.0-pro/text-to-image',
  video_model text not null default 'bytedance/seedance-1.0-pro-fast/image-to-video',
  model_allowlist text[] not null default array[
    'bytedance/seedream-5.0-pro/text-to-image',
    'bytedance/seedance-1.0-pro-fast/image-to-video',
    'bytedance/seedance-1.0-pro-fast/text-to-video',
    'alibaba/wan-3.0/image-to-video',
    'alibaba/wan-3.0/text-to-video']::text[],
  -- estimated USD per request, used to reserve against the cap before the call (actual cost replaces it)
  model_prices jsonb not null default '{
    "bytedance/seedream-5.0-pro/text-to-image": 0.045,
    "bytedance/seedance-1.0-pro-fast/image-to-video": 0.07,
    "bytedance/seedance-1.0-pro-fast/text-to-video": 0.07,
    "alibaba/wan-3.0/image-to-video": 0.5,
    "alibaba/wan-3.0/text-to-video": 0.5}'::jsonb,
  eligible_personas text[] not null default array['roaster', 'shop']::text[],
  paid_plans_eligible boolean not null default true,
  video_paid_only boolean not null default true,
  draft_retention_days int not null default 30 check (draft_retention_days between 1 and 365),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into public.profile_ai_settings (id) values (1) on conflict (id) do nothing;
alter table public.profile_ai_settings enable row level security;
-- no policies: read through profile_ai_my_status() / admin_profile_ai_settings()

/* ---------------------------------------------------------------- generations */
create table if not exists public.profile_ai_generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  profile_id uuid references public.profiles (id) on delete set null,
  surface text not null check (surface in ('hero', 'storefront', 'space_cover', 'video')),
  space_id uuid references public.spaces (id) on delete set null,
  kind text not null check (kind in ('image', 'video')),
  model text not null,
  prompt text not null check (length(prompt) between 3 and 600),
  status text not null default 'queued' check (status in ('queued', 'running', 'draft', 'approved', 'rejected', 'failed', 'expired', 'deleted')),
  sunra_request_id text,
  est_cost_usd numeric(10,4) not null default 0,
  cost_usd numeric(10,4),
  draft_path text,
  public_url text,
  stream_uid text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists profile_ai_generations_user_month on public.profile_ai_generations (user_id, created_at desc);
create index if not exists profile_ai_generations_month on public.profile_ai_generations (created_at desc);
alter table public.profile_ai_generations enable row level security;
drop policy if exists profile_ai_generations_own on public.profile_ai_generations;
create policy profile_ai_generations_own on public.profile_ai_generations for select to authenticated
  using (user_id = auth.uid() or public.is_platform_admin());
-- writes: service role (profile-ai Edge Function) and the security-definer functions below only

-- what counts against the caps: every request except failures that were never charged
create or replace function public.profile_ai_month_spend() returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(sum(coalesce(cost_usd, est_cost_usd)), 0) from profile_ai_generations
   where created_at >= date_trunc('month', now()) and not (status = 'failed' and coalesce(cost_usd, 0) = 0)
$$;
revoke all on function public.profile_ai_month_spend() from public, anon, authenticated;

create or replace function public.profile_ai_eligibility(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s profile_ai_settings; v_persona text; v_paid boolean; v_admin boolean; v_img int; v_vid int; v_spend numeric; v_paused boolean;
  v_can_img boolean; v_can_vid boolean; v_reason text;
begin
  select * into s from profile_ai_settings where id = 1;
  select persona_tier into v_persona from accounts where user_id = p_user;
  v_admin := exists (select 1 from platform_admins where user_id = p_user);
  v_paid := exists (select 1 from billing_subscriptions bs join billing_plans bp on bp.code = bs.plan_code
                     where bs.user_id = p_user and bs.status in ('active', 'trialing', 'past_due') and bp.amount_cents > 0);
  select count(*) filter (where kind = 'image'), count(*) filter (where kind = 'video') into v_img, v_vid
    from profile_ai_generations where user_id = p_user and created_at >= date_trunc('month', now())
     and not (status = 'failed' and coalesce(cost_usd, 0) = 0);
  v_spend := public.profile_ai_month_spend();
  v_paused := v_spend >= s.monthly_cap_usd;
  v_can_img := coalesce(v_persona, '') <> 'patron'
    and (v_persona = any (s.eligible_personas) or (s.paid_plans_eligible and v_paid) or v_admin);
  v_can_vid := v_can_img and (not s.video_paid_only or v_paid or v_admin);
  v_reason := case
    when not s.enabled then 'off'
    when v_paused then 'paused'
    when coalesce(v_persona, '') = 'patron' then 'real_only'
    when not v_can_img then 'upload_only'
    else null end;
  return jsonb_build_object(
    'enabled', s.enabled, 'paused', v_paused, 'reason', v_reason,
    'persona', v_persona, 'paid', v_paid,
    'canImage', s.enabled and not v_paused and v_can_img and v_img < s.images_per_member,
    'canVideo', s.enabled and not v_paused and v_can_vid and v_vid < s.videos_per_member,
    'videoTier', v_can_vid,
    'imagesUsed', v_img, 'imagesPerMonth', s.images_per_member,
    'videosUsed', v_vid, 'videosPerMonth', case when v_can_vid then s.videos_per_member else 0 end,
    'imageModel', s.image_model, 'videoModel', s.video_model,
    'resetsAt', date_trunc('month', now()) + interval '1 month');
end $$;
revoke all on function public.profile_ai_eligibility(uuid) from public, anon, authenticated;

create or replace function public.profile_ai_my_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null then jsonb_build_object('reason', 'sign_in') else public.profile_ai_eligibility(auth.uid()) end
$$;
revoke all on function public.profile_ai_my_status() from public, anon;
grant execute on function public.profile_ai_my_status() to authenticated;

-- is this Space real-data only (linked to a cupping table or a Foundry lot's cupping)?
create or replace function public.space_real_only(p_space uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from cupping_groups where space_id = p_space)
      or exists (select 1 from cupping_group_links where space_id = p_space)
$$;
grant execute on function public.space_real_only(uuid) to anon, authenticated;

-- reserve one request against every cap, atomically (the settings row lock serializes concurrent calls).
-- Called by the profile-ai Edge Function with the service role; returns the new row id.
create or replace function public.profile_ai_reserve(p_user uuid, p_surface text, p_space uuid, p_model text, p_prompt text)
returns uuid language plpgsql security definer set search_path = public as $$
declare s profile_ai_settings; e jsonb; v_kind text; v_est numeric; v_id uuid; v_profile uuid;
begin
  select * into s from profile_ai_settings where id = 1 for update;
  if not s.enabled then raise exception 'AI backgrounds are switched off right now — uploads still work' using errcode = 'P0001'; end if;
  if not (p_model = any (s.model_allowlist)) then raise exception 'that model is not on the allowlist' using errcode = '22023'; end if;
  v_kind := case when p_surface = 'video' then 'video' else 'image' end;
  if (v_kind = 'video') <> (p_model ~ '-to-video$') then raise exception 'model and surface do not match' using errcode = '22023'; end if;
  e := public.profile_ai_eligibility(p_user);
  if (e->>'paused')::boolean then raise exception 'AI backgrounds are paused until next month (platform cap reached) — uploads still work' using errcode = 'P0001'; end if;
  if e->>'reason' = 'real_only' then raise exception 'Patron pages show real photos only' using errcode = '42501'; end if;
  if v_kind = 'image' and not (e->>'canImage')::boolean then
    raise exception '%', case when e->>'reason' = 'upload_only' then 'your plan uses uploads — AI backgrounds come with paid plans and every Shop and Roaster account' else 'you have used this month''s AI images' end using errcode = 'P0001';
  end if;
  if v_kind = 'video' and not (e->>'canVideo')::boolean then
    raise exception '%', case when not (e->>'videoTier')::boolean then 'AI loop videos come with paid plans' else 'you have used this month''s AI videos' end using errcode = 'P0001';
  end if;
  if p_surface = 'space_cover' then
    if p_space is null or not exists (select 1 from spaces where id = p_space and account_id = p_user) then
      raise exception 'only the Space owner can set its cover' using errcode = '42501';
    end if;
    if public.space_real_only(p_space) then raise exception 'Spaces linked to a cupping table or a Foundry lot show real photos only' using errcode = '42501'; end if;
  end if;
  v_est := coalesce((s.model_prices->>p_model)::numeric, case when v_kind = 'video' then 0.5 else 0.05 end);
  if public.profile_ai_month_spend() + v_est > s.monthly_cap_usd then
    raise exception 'AI backgrounds are paused until next month (platform cap reached) — uploads still work' using errcode = 'P0001';
  end if;
  select id into v_profile from profiles where user_id = p_user order by created_at limit 1;
  insert into profile_ai_generations (user_id, profile_id, surface, space_id, kind, model, prompt, est_cost_usd)
  values (p_user, v_profile, p_surface, p_space, v_kind, p_model, p_prompt, v_est) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.profile_ai_reserve(uuid, text, uuid, text, text) from public, anon, authenticated;

-- drafts left undecided expire (they still count toward the month); files are removed by the Edge Function
create or replace function public.profile_ai_expire_drafts() returns int
language plpgsql security definer set search_path = public as $$
declare n int; d int;
begin
  select draft_retention_days into d from profile_ai_settings where id = 1;
  update profile_ai_generations set status = 'expired', updated_at = now()
   where status in ('draft', 'queued', 'running') and created_at < now() - make_interval(days => coalesce(d, 30));
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.profile_ai_expire_drafts() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'profile_ai_expire_drafts';
    perform cron.schedule('profile_ai_expire_drafts', '23 3 * * *', 'select public.profile_ai_expire_drafts()');
  end if;
end $$;

/* ---------------------------------------------------------------- reports + hide queue */
create table if not exists public.profile_media_reports (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles (id) on delete cascade,
  space_id uuid references public.spaces (id) on delete cascade,
  target text not null check (target in ('hero', 'storefront', 'video', 'space_cover')),
  media_ref text not null check (length(media_ref) <= 600),
  reporter_id uuid not null references auth.users (id) on delete cascade,
  reason text not null check (length(btrim(reason)) between 3 and 500),
  status text not null default 'open' check (status in ('open', 'hidden', 'dismissed')),
  resolved_by uuid,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  check ((profile_id is not null) <> (space_id is not null)),
  unique (target, media_ref, reporter_id)
);
alter table public.profile_media_reports enable row level security;
drop policy if exists profile_media_reports_read on public.profile_media_reports;
create policy profile_media_reports_read on public.profile_media_reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_platform_admin());

create or replace function public.report_profile_media(p_profile uuid, p_space uuid, p_target text, p_ref text, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if auth.uid() is null then raise exception 'sign in to report' using errcode = '42501'; end if;
  insert into profile_media_reports (profile_id, space_id, target, media_ref, reporter_id, reason)
  values (p_profile, p_space, p_target, p_ref, auth.uid(), btrim(p_reason))
  on conflict (target, media_ref, reporter_id) do update set reason = excluded.reason
  returning id into v;
  return v;
end $$;
revoke all on function public.report_profile_media(uuid, uuid, text, text, text) from public, anon;
grant execute on function public.report_profile_media(uuid, uuid, text, text, text) to authenticated;

create or replace function public.admin_profile_media_reports() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return coalesce((select jsonb_agg(r order by r.created_at desc) from (
    select pr.id, pr.profile_id, pr.space_id, pr.target, pr.media_ref, pr.reason, pr.status, pr.created_at,
           coalesce(p.display_name, s.name) as subject, count(*) over (partition by pr.target, pr.media_ref) as reports
      from profile_media_reports pr left join profiles p on p.id = pr.profile_id left join spaces s on s.id = pr.space_id
     where pr.status = 'open' limit 200) r), '[]'::jsonb);
end $$;
revoke all on function public.admin_profile_media_reports() from public, anon;
grant execute on function public.admin_profile_media_reports() to authenticated;

-- hide (remove from the page; the reference goes on the profile's hidden list) or dismiss every open report on it
create or replace function public.admin_resolve_profile_media(p_report uuid, p_hide boolean)
returns void language plpgsql security definer set search_path = public as $$
declare r profile_media_reports; v_app jsonb;
begin
  perform public.admin_guard();
  select * into r from profile_media_reports where id = p_report;
  if r.id is null then raise exception 'report not found' using errcode = 'P0002'; end if;
  if p_hide then
    if r.space_id is not null then
      update spaces set cover_path = null where id = r.space_id and cover_path = r.media_ref;
    else
      select appearance into v_app from profiles where id = r.profile_id;
      v_app := jsonb_set(v_app, '{hidden}', coalesce(v_app->'hidden', '[]'::jsonb) || to_jsonb(r.media_ref));
      if v_app->r.target->>'url' = r.media_ref or v_app->r.target->>'uid' = r.media_ref then v_app := v_app - r.target; end if;
      perform set_config('app.tenant_write', 'on', true);
      update profiles set appearance = v_app where id = r.profile_id;
      perform set_config('app.tenant_write', 'off', true);
    end if;
  end if;
  update profile_media_reports set status = case when p_hide then 'hidden' else 'dismissed' end, resolved_by = auth.uid(), resolved_at = now()
   where target = r.target and media_ref = r.media_ref and status = 'open';
  perform public.admin_log(case when p_hide then 'profile_media.hide' else 'profile_media.dismiss' end, coalesce(r.profile_id, r.space_id)::text,
    jsonb_build_object('target', r.target, 'ref', r.media_ref));
end $$;
revoke all on function public.admin_resolve_profile_media(uuid, boolean) from public, anon;
grant execute on function public.admin_resolve_profile_media(uuid, boolean) to authenticated;

/* ---------------------------------------------------------------- admin settings + dashboard */
create or replace function public.admin_profile_ai_settings() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare s profile_ai_settings; v_spend numeric;
begin
  perform public.admin_guard();
  select * into s from profile_ai_settings where id = 1;
  v_spend := public.profile_ai_month_spend();
  return jsonb_build_object(
    'settings', to_jsonb(s),
    'month', jsonb_build_object(
      'spendUsd', v_spend,
      'pct', case when s.monthly_cap_usd > 0 then round(100 * v_spend / s.monthly_cap_usd, 1) else 100 end,
      'level', case when v_spend >= s.monthly_cap_usd then 'paused' when s.monthly_cap_usd > 0 and v_spend >= s.monthly_cap_usd * s.alert_pct / 100.0 then 'alert' else 'ok' end,
      'images', (select count(*) from profile_ai_generations where kind = 'image' and created_at >= date_trunc('month', now())),
      'videos', (select count(*) from profile_ai_generations where kind = 'video' and created_at >= date_trunc('month', now())),
      'drafts', (select count(*) from profile_ai_generations where status = 'draft'),
      'members', (select count(distinct user_id) from profile_ai_generations where created_at >= date_trunc('month', now())),
      'resetsAt', date_trunc('month', now()) + interval '1 month'),
    'top', coalesce((select jsonb_agg(t) from (
      select coalesce(a.display_name, g.user_id::text) as member, count(*) as requests, round(sum(coalesce(g.cost_usd, g.est_cost_usd)), 3) as usd
        from profile_ai_generations g left join accounts a on a.user_id = g.user_id
       where g.created_at >= date_trunc('month', now()) group by 1 order by 3 desc limit 5) t), '[]'::jsonb));
end $$;
revoke all on function public.admin_profile_ai_settings() from public, anon;
grant execute on function public.admin_profile_ai_settings() to authenticated;

create or replace function public.admin_set_profile_ai_settings(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_allow text[]; v_personas text[];
begin
  perform public.admin_guard();
  if p ? 'model_allowlist' then
    select array_agg(x) into v_allow from jsonb_array_elements_text(p->'model_allowlist') x;
    if v_allow is null or exists (select 1 from unnest(v_allow) m where m !~ '^[a-z0-9.-]+/[a-z0-9.-]+/[a-z-]+$') then
      raise exception 'each model is owner/model/operation, e.g. bytedance/seedream-5.0-pro/text-to-image' using errcode = '22023';
    end if;
  end if;
  if p ? 'eligible_personas' then
    select array_agg(x) into v_personas from jsonb_array_elements_text(p->'eligible_personas') x;
    if exists (select 1 from unnest(coalesce(v_personas, '{}')) x where x not in ('farmer', 'roaster', 'shop', 'consumer')) then
      raise exception 'eligible personas: farmer, roaster, shop, consumer (Patron is real photos only)' using errcode = '22023';
    end if;
  end if;
  update profile_ai_settings set
    enabled = coalesce((p->>'enabled')::boolean, enabled),
    monthly_cap_usd = coalesce((p->>'monthly_cap_usd')::numeric, monthly_cap_usd),
    alert_pct = coalesce((p->>'alert_pct')::int, alert_pct),
    images_per_member = coalesce((p->>'images_per_member')::int, images_per_member),
    videos_per_member = coalesce((p->>'videos_per_member')::int, videos_per_member),
    model_allowlist = coalesce(v_allow, model_allowlist),
    image_model = coalesce(p->>'image_model', image_model),
    video_model = coalesce(p->>'video_model', video_model),
    model_prices = coalesce(p->'model_prices', model_prices),
    eligible_personas = case when p ? 'eligible_personas' then coalesce(v_personas, '{}') else eligible_personas end,
    paid_plans_eligible = coalesce((p->>'paid_plans_eligible')::boolean, paid_plans_eligible),
    video_paid_only = coalesce((p->>'video_paid_only')::boolean, video_paid_only),
    draft_retention_days = coalesce((p->>'draft_retention_days')::int, draft_retention_days),
    updated_at = now(), updated_by = auth.uid()
  where id = 1;
  if not exists (select 1 from profile_ai_settings where id = 1 and image_model = any (model_allowlist) and video_model = any (model_allowlist)) then
    raise exception 'the image and video models must both be on the allowlist' using errcode = '22023';
  end if;
  perform public.admin_log('profile_ai.settings', 'profile_ai_settings', p);
  return public.admin_profile_ai_settings();
end $$;
revoke all on function public.admin_set_profile_ai_settings(jsonb) from public, anon;
grant execute on function public.admin_set_profile_ai_settings(jsonb) to authenticated;

commit;

notify pgrst, 'reload schema';
