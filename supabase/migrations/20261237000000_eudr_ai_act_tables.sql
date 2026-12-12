-- EUDR + EU AI Act Art. 12 tables
-- Migration: 20261237000000_eudr_ai_act_tables
-- Aligns with AUCTUM's account_id tenant isolation (20261023000000_tenant_rls.sql),
-- credential ladder (20261216000000_credential_ladder.sql), and RISK_REVIEWER gate
-- (20261231000000_deforestation_risk_check.sql).

begin;

-- ─── eudr_supplier_declarations ───────────────────────────────────────────────
create table if not exists public.eudr_supplier_declarations (
  id                uuid primary key default gen_random_uuid(),
  account_id        uuid references auth.users(id) on delete cascade,
  vendor_name       text not null,
  country_of_origin text not null,
  hs_code           text not null default '0901',
  lot_ref           text,
  valid_from        date,
  valid_until       date,
  status            text not null default 'pending_check'
                    check (status in ('pending_check','valid','expiring','missing','rejected')),
  datasets_used     text[],
  reviewer_id       uuid references auth.users(id),
  reviewer_notes    text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists eudr_supplier_declarations_account_idx
  on public.eudr_supplier_declarations (account_id, updated_at desc);
create index if not exists eudr_supplier_declarations_lot_ref_idx
  on public.eudr_supplier_declarations (lot_ref);

drop trigger if exists tenant_stamp on public.eudr_supplier_declarations;
create trigger tenant_stamp before insert or update on public.eudr_supplier_declarations
  for each row execute function public.tenant_stamp();

alter table public.eudr_supplier_declarations enable row level security;

-- Roasters/shops read and insert their own declarations (always starting as pending_check).
-- Status advances ONLY via review_eudr_supplier_declaration() held by a credentialed RISK_REVIEWER.
drop policy if exists "account_read_eudr_declarations" on public.eudr_supplier_declarations;
create policy "account_read_eudr_declarations" on public.eudr_supplier_declarations
  for select to authenticated using (
    account_id = auth.uid()
    or account_id is null
    or exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid())
  );

drop policy if exists "account_insert_eudr_declarations" on public.eudr_supplier_declarations;
create policy "account_insert_eudr_declarations" on public.eudr_supplier_declarations
  for insert to authenticated with check (
    status = 'pending_check'
    and (account_id = auth.uid() or account_id is null)
  );

-- Credential-gated human RISK_REVIEWER decision RPC (mirrors submit_plot_risk_check).
create or replace function public.review_eudr_supplier_declaration(
  p_declaration_id uuid,
  p_status text,
  p_datasets_used text[],
  p_notes text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_row public.eudr_supplier_declarations;
begin
  if v_uid is null then
    raise exception 'sign in' using errcode = '42501';
  end if;
  if not public.ladder_cred_ok(v_uid, 'RISK_REVIEWER') then
    raise exception 'this needs a current Risk Reviewer credential' using errcode = '42501';
  end if;
  if p_status not in ('pending_check','valid','expiring','missing','rejected') then
    raise exception 'invalid attestation status';
  end if;
  if coalesce(array_length(p_datasets_used, 1), 0) < 2 then
    raise exception 'at least two independent datasets must be named';
  end if;

  update public.eudr_supplier_declarations
     set status = p_status,
         datasets_used = p_datasets_used,
         reviewer_id = v_uid,
         reviewer_notes = coalesce(nullif(btrim(coalesce(p_notes, '')), ''), reviewer_notes),
         updated_at = now()
   where id = p_declaration_id
   returning * into v_row;

  if v_row.id is null then
    raise exception 'declaration not found';
  end if;

  perform public.admin_log(
    'eudr_declaration.review',
    p_declaration_id::text,
    jsonb_build_object('status', p_status, 'datasets', p_datasets_used, 'reviewer', v_uid)
  );

  return jsonb_build_object('id', v_row.id, 'status', v_row.status, 'updatedAt', v_row.updated_at);
end $$;

revoke all on function public.review_eudr_supplier_declaration(uuid, text, text[], text) from public, anon;
grant execute on function public.review_eudr_supplier_declaration(uuid, text, text[], text) to authenticated;

-- ─── lot_provenance_events ─────────────────────────────────────────────────────
create table if not exists public.lot_provenance_events (
  id           uuid primary key default gen_random_uuid(),
  lot_id       uuid not null references public.lots(id) on delete cascade,
  event_type   text not null,
  event_label  text,
  metadata     jsonb not null default '{}'::jsonb,
  occurred_at  timestamptz not null default now(),
  prev_hash    text,
  last_hash    text not null,
  created_at   timestamptz not null default now()
);

create index if not exists lot_provenance_events_lot_idx
  on public.lot_provenance_events (lot_id, occurred_at asc);

alter table public.lot_provenance_events enable row level security;

-- Public read (consumer /scan/:lot page), lot-owner insert
drop policy if exists "public_read_provenance" on public.lot_provenance_events;
create policy "public_read_provenance" on public.lot_provenance_events
  for select to anon, authenticated using (true);

drop policy if exists "owner_insert_provenance" on public.lot_provenance_events;
create policy "owner_insert_provenance" on public.lot_provenance_events
  for insert to authenticated with check (
    lot_id in (
      select l.id
        from public.lots l
        join public.profiles p on p.id = l.owner_id
       where p.user_id = auth.uid()
    )
  );

-- ─── ai_audit_receipts (EU AI Act Art. 12 — append-only) ──────────────────────
create table if not exists public.ai_audit_receipts (
  id               uuid primary key default gen_random_uuid(),
  account_id       uuid references auth.users(id) on delete set null,
  tool_slug        text not null,
  persona_tier     text not null check (persona_tier in ('farmer','roaster','shop')),
  model            text not null,
  prompt_hash      text not null,
  response_hash    text not null,
  provenance_token text,
  decision_context jsonb not null default '{}'::jsonb,
  human_override   boolean not null default false,
  override_reason  text,
  logged_at        timestamptz not null default now()
);

create index if not exists ai_audit_receipts_account_idx
  on public.ai_audit_receipts (account_id, logged_at desc);

drop trigger if exists tenant_stamp on public.ai_audit_receipts;
create trigger tenant_stamp before insert or update on public.ai_audit_receipts
  for each row execute function public.tenant_stamp();

alter table public.ai_audit_receipts enable row level security;

-- Append-only: SELECT for owner/admin, INSERT for authenticated, NO UPDATE/DELETE policies.
drop policy if exists "account_read_audit_receipts" on public.ai_audit_receipts;
create policy "account_read_audit_receipts" on public.ai_audit_receipts
  for select to authenticated using (
    account_id = auth.uid()
    or exists (select 1 from public.platform_admins pa where pa.user_id = auth.uid())
  );

drop policy if exists "auth_insert_audit_receipts" on public.ai_audit_receipts;
create policy "auth_insert_audit_receipts" on public.ai_audit_receipts
  for insert to authenticated with check (auth.uid() is not null);

-- ─── procurement_ledger optional extensions (guarded) ─────────────────────────
do $$
begin
  if to_regclass('public.procurement_ledger') is not null then
    alter table public.procurement_ledger
      add column if not exists eudr_status text check (eudr_status in ('pending_check','valid','expiring','missing','rejected')),
      add column if not exists eudr_last_verified timestamptz,
      add column if not exists eudr_lot_ref text;
  end if;
end $$;

-- ─── EUDR_DDS_SUBMITTER credential (registered in edu_credential_types) ───────
insert into public.edu_credential_types (credential_type, course_slug, renewal_term_days, is_gating, issuance, practical_assessor)
values ('EUDR_DDS_SUBMITTER', null, 365, true, 'external', null)
on conflict (credential_type) do update
  set renewal_term_days = excluded.renewal_term_days,
      is_gating = excluded.is_gating,
      issuance = excluded.issuance;

insert into public.edu_i18n (locale, key, value, translation_status, variant_of)
values ('en', 'cred.EUDR_DDS_SUBMITTER', 'EUDR DDS Submitter', 'source', null)
on conflict (locale, key) do nothing;

commit;

notify pgrst, 'reload schema';
