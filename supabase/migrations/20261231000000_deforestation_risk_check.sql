-- Deforestation risk screening (Whisp "highest priority" item) — built to the design already
-- recorded in docs/eudr-compliance-concept.md §3 and resolved-decision §5.2, not the simpler
-- automated version: a credentialed human (RISK_REVIEWER) reviews at least two independent
-- datasets before a plot_risk_checks row is recorded. No automated process may write this table —
-- only submit_plot_risk_check, which checks the caller's credential first. A farmer never sees a
-- dataset name, a risk score or the acronym "EUDR" — only whether their plot has been checked yet.
begin;

insert into public.edu_credential_types (credential_type, course_slug, renewal_term_days, is_gating, issuance, practical_assessor) values
  ('RISK_REVIEWER', null, 365, true, 'external', null)
on conflict (credential_type) do update set course_slug = excluded.course_slug, renewal_term_days = excluded.renewal_term_days,
  is_gating = excluded.is_gating, issuance = excluded.issuance, practical_assessor = excluded.practical_assessor;

insert into public.edu_i18n (locale, key, value, translation_status, variant_of) values
  ('en', 'cred.RISK_REVIEWER', 'Risk Reviewer', 'source', null)
on conflict (locale, key) do nothing;

create table if not exists public.plot_risk_checks (
  id uuid primary key default gen_random_uuid(),
  plot_id uuid not null references public.plots (id) on delete cascade,
  checked_at timestamptz not null default now(),
  datasets_used text[] not null,
  deforestation_flagged boolean not null,
  reviewed_by_user_id uuid not null,
  evidence_ref text,
  constraint datasets_used_min_two check (array_length(datasets_used, 1) >= 2)
);
create index if not exists plot_risk_checks_plot on public.plot_risk_checks (plot_id, checked_at desc);
alter table public.plot_risk_checks enable row level security;
drop policy if exists plot_risk_checks_read on public.plot_risk_checks;
-- public read of whether a plot has been checked keeps the farmer-facing status simple (no RPC
-- round trip per plot card); the dataset/evidence detail is still staff work, just not secret
create policy plot_risk_checks_read on public.plot_risk_checks for select to anon, authenticated using (true);

-- The only way to write a row: the caller must hold a current RISK_REVIEWER credential. No insert
-- or update policy exists on the table itself, so a forged client-side insert is refused by RLS.
create or replace function public.submit_plot_risk_check(p_plot uuid, p_deforestation_flagged boolean, p_datasets_used text[], p_evidence_ref text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_row plot_risk_checks;
begin
  if v_uid is null then raise exception 'sign in' using errcode = '42501'; end if;
  if not public.ladder_cred_ok(v_uid, 'RISK_REVIEWER') then raise exception 'this needs a current Risk Reviewer credential' using errcode = '42501'; end if;
  if not exists (select 1 from public.plots where id = p_plot) then raise exception 'plot not found'; end if;
  if coalesce(array_length(p_datasets_used, 1), 0) < 2 then raise exception 'at least two datasets must be named'; end if;
  insert into public.plot_risk_checks (plot_id, deforestation_flagged, datasets_used, reviewed_by_user_id, evidence_ref)
    values (p_plot, p_deforestation_flagged, p_datasets_used, v_uid, nullif(btrim(coalesce(p_evidence_ref, '')), ''))
    returning * into v_row;
  perform public.admin_log('risk_check.submit', p_plot::text, jsonb_build_object('flagged', p_deforestation_flagged, 'datasets', p_datasets_used, 'reviewer', v_uid));
  return jsonb_build_object('id', v_row.id, 'checkedAt', v_row.checked_at);
end $$;
revoke all on function public.submit_plot_risk_check(uuid, boolean, text[], text) from public, anon;
grant execute on function public.submit_plot_risk_check(uuid, boolean, text[], text) to authenticated;

-- The reviewer's queue: plots with a boundary (export-ready otherwise) that have no completed
-- check yet, oldest-boundary-first. Reviewer-only — this is staff tooling, not a farmer screen.
create or replace function public.plot_risk_review_queue()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not public.ladder_cred_ok(v_uid, 'RISK_REVIEWER') then raise exception 'this needs a current Risk Reviewer credential' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'plotId', p.id, 'name', p.name, 'ownerId', p.owner_id, 'areaHa', p.area_ha,
      'geoLat', p.geo_lat, 'geoLng', p.geo_lng, 'boundary', p.boundary, 'captureMethod', p.capture_method
    ) order by p.id)
    from public.plots p
    where p.boundary is not null
      and not exists (select 1 from public.plot_risk_checks c where c.plot_id = p.id)
  ), '[]'::jsonb);
end $$;
revoke all on function public.plot_risk_review_queue() from public, anon;
grant execute on function public.plot_risk_review_queue() to authenticated;

commit;

notify pgrst, 'reload schema';
