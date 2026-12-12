-- GDPR / CCPA Self-Service DSAR (Export & Erasure) + 72-Hour Incident / Breach Ledger
-- Migration: 20261240000000_dsar_and_incidents

begin;

-- ─── dsar_requests (GDPR Art. 15/17 & CCPA/CPRA self-service queue) ──────────
create table if not exists public.dsar_requests (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  request_type text not null check (request_type in ('export','erasure')),
  status       text not null default 'open' check (status in ('open','in_progress','completed','declined')),
  reason       text,
  admin_notes  text,
  completed_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists dsar_requests_user_idx on public.dsar_requests (user_id, created_at desc);

alter table public.dsar_requests enable row level security;

drop policy if exists "user_read_own_dsar" on public.dsar_requests;
create policy "user_read_own_dsar" on public.dsar_requests
  for select to authenticated using (
    user_id = auth.uid()
    or exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid())
  );

drop policy if exists "user_insert_own_dsar" on public.dsar_requests;
create policy "user_insert_own_dsar" on public.dsar_requests
  for insert to authenticated with check (user_id = auth.uid() and status = 'open');

drop policy if exists "admin_update_dsar" on public.dsar_requests;
create policy "admin_update_dsar" on public.dsar_requests
  for update to authenticated using (
    exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid())
  );

-- Self-service GDPR/CCPA data export RPC (returns caller's own records only)
create or replace function public.export_my_account_data() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_profile_id uuid;
  v_payload jsonb;
begin
  if v_uid is null then
    raise exception 'sign in' using errcode = '42501';
  end if;

  select profile_id into v_profile_id from public.accounts where user_id = v_uid;

  v_payload := jsonb_build_object(
    'schema', 'auctum.dsar.export.v1',
    'exported_at', now(),
    'user_id', v_uid,
    'account', (select to_jsonb(a) from public.accounts a where a.user_id = v_uid),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = v_profile_id),
    'lots', coalesce((select jsonb_agg(to_jsonb(l)) from public.lots l where l.owner_id = v_profile_id), '[]'::jsonb),
    'plots', coalesce((select jsonb_agg(to_jsonb(pl)) from public.plots pl where pl.owner_id = v_profile_id), '[]'::jsonb),
    'eudr_declarations', coalesce((select jsonb_agg(to_jsonb(d)) from public.eudr_supplier_declarations d where d.account_id = v_uid), '[]'::jsonb),
    'ai_audit_receipts', coalesce((select jsonb_agg(to_jsonb(r)) from public.ai_audit_receipts r where r.account_id = v_uid), '[]'::jsonb)
  );

  insert into public.dsar_requests (user_id, request_type, status, reason, completed_at)
  values (v_uid, 'export', 'completed', 'Self-service JSON export', now());

  return v_payload;
end $$;

revoke all on function public.export_my_account_data() from public, anon;
grant execute on function public.export_my_account_data() to authenticated;

-- ─── compliance_incidents (72-Hour GDPR / Cyber Breach Response Ledger) ──────
create table if not exists public.compliance_incidents (
  id                     uuid primary key default gen_random_uuid(),
  title                  text not null,
  severity               text not null default 'medium' check (severity in ('low','medium','high','critical')),
  personal_data_affected boolean not null default false,
  detected_at            timestamptz not null default now(),
  contained_at           timestamptz,
  counsel_notified       boolean not null default false,
  carrier_notified       boolean not null default false,
  regulator_notified     boolean not null default false,
  status                 text not null default 'open' check (status in ('open','contained','resolved')),
  notes                  text,
  created_by             uuid references auth.users(id),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

alter table public.compliance_incidents enable row level security;

drop policy if exists "admins_manage_incidents" on public.compliance_incidents;
create policy "admins_manage_incidents" on public.compliance_incidents
  for all to authenticated
  using (exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid()))
  with check (exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid()));

commit;

notify pgrst, 'reload schema';
