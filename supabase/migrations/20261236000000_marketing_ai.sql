-- Marketing Studio AI: sunra.ai images and short videos for posters, signs and Feed cards, under the same
-- platform caps as AI backgrounds (profile_ai_settings): $100/month for everyone (paused at 100%, admin banner
-- at alert_pct = 80%), 20 images per member per month, 3 videos per paid member per month, drafts deleted
-- after 30 days. Who may generate follows profile_ai_eligibility (Shop and Roaster via eligible_personas,
-- paid plans via paid_plans_eligible); marketing_enabled is the admin switch for Marketing Studio only.
-- Patron pages, Foundry provenance, Cupper scores and Spaces linked to Foundry lots or cupping events stay
-- real data only (profile_ai_reserve refuses Patron; the Studio hides AI on real-data templates).
-- Surfaces: 'marketing' (image) and 'marketing_video' (Seedance 1.0 Pro Fast 720p 5 s, Wan 3.0 fallback).
begin;

alter table public.profile_ai_settings add column if not exists marketing_enabled boolean not null default true;

alter table public.profile_ai_generations drop constraint if exists profile_ai_generations_surface_check;
alter table public.profile_ai_generations add constraint profile_ai_generations_surface_check
  check (surface in ('hero', 'storefront', 'space_cover', 'video', 'marketing', 'marketing_video'));
alter table public.profile_ai_generations add column if not exists aspect text;

create or replace function public.profile_ai_reserve(p_user uuid, p_surface text, p_space uuid, p_model text, p_prompt text)
returns uuid language plpgsql security definer set search_path = public as $$
declare s profile_ai_settings; e jsonb; v_kind text; v_est numeric; v_id uuid; v_profile uuid;
begin
  select * into s from profile_ai_settings where id = 1 for update;
  if not s.enabled then raise exception 'AI backgrounds are switched off right now — uploads still work' using errcode = 'P0001'; end if;
  if not (p_model = any (s.model_allowlist)) then raise exception 'that model is not on the allowlist' using errcode = '22023'; end if;
  v_kind := case when p_surface in ('video', 'marketing_video') then 'video' else 'image' end;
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
  -- Marketing Studio: the admin switch, and never for real-data layouts (Patron is refused above)
  if p_surface in ('marketing', 'marketing_video') and not s.marketing_enabled then
    raise exception 'AI images in Marketing Studio are switched off right now — uploads still work' using errcode = 'P0001';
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

-- admin switch for Marketing Studio generation
create or replace function public.admin_set_marketing_ai(p_enabled boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  update profile_ai_settings set marketing_enabled = p_enabled, updated_at = now(), updated_by = auth.uid() where id = 1;
  return p_enabled;
end $$;
revoke all on function public.admin_set_marketing_ai(boolean) from public, anon;
grant execute on function public.admin_set_marketing_ai(boolean) to authenticated;

commit;
notify pgrst, 'reload schema';
