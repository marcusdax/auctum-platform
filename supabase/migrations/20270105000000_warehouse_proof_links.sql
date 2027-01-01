-- Warehouse Proof Links: a label on a box or release opens a page that says who issued it.
-- Migration: 20270105000000_warehouse_proof_links
-- Rollback:  supabase/migrations/rollbacks/20270105000000_warehouse_proof_links.rollback.sql
--
-- The link carries a random code made by the database. Only its SHA-256 is stored, so neither the
-- page's own code nor a copy of this table can be used to forge a link. Links expire on their own.
-- No farmer name, phone, email, price or importer is stored or shown.
begin;

create table if not exists public.warehouse_proof_links (
  id                    uuid primary key default gen_random_uuid(),
  warehouse_profile_id  uuid not null references public.warehouse_partner_profiles (id) on delete restrict,
  issued_by             uuid references auth.users (id) on delete set null,
  subject               text not null check (subject ~ '^[A-Za-z0-9][A-Za-z0-9 /:._-]{0,79}$'),
  token_sha256          text not null unique check (token_sha256 ~ '^[a-f0-9]{64}$'),
  expires_at            timestamptz not null,
  created_at            timestamptz not null default now(),
  check (expires_at > created_at and expires_at <= created_at + interval '7 days')
);
create index if not exists warehouse_proof_links_profile_idx on public.warehouse_proof_links (warehouse_profile_id, created_at desc);

alter table public.warehouse_proof_links enable row level security;
revoke all on public.warehouse_proof_links from anon, authenticated;
grant select on public.warehouse_proof_links to authenticated;
drop policy if exists warehouse_proof_links_read on public.warehouse_proof_links;
create policy warehouse_proof_links_read on public.warehouse_proof_links for select to authenticated
  using (public.owns_warehouse(warehouse_profile_id) or public.is_platform_admin());

/* Only the active warehouse itself can issue a link. The code is returned once and never stored. */
create or replace function public.issue_warehouse_proof_link(p_profile uuid, p_subject text, p_hours integer)
returns table (token text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare v_token text; v_expires timestamptz; v_subject text := btrim(coalesce(p_subject, ''));
begin
  if auth.uid() is null or not public.runs_warehouse(p_profile) then
    raise exception 'WAREHOUSE_NOT_ACTIVE: only an approved warehouse can issue a proof link' using errcode = '42501';
  end if;
  if p_hours is null or p_hours not in (24, 72, 168) then
    raise exception 'LIFETIME_NOT_ALLOWED: choose 24, 72 or 168 hours';
  end if;
  if v_subject !~ '^[A-Za-z0-9][A-Za-z0-9 /:._-]{0,79}$' or v_subject ~ '[0-9]{3}[ .-][0-9]{3}[ .-][0-9]{4}' then
    raise exception 'SUBJECT_NOT_ALLOWED: use a receipt, release or lot code, with no names, emails or phone numbers';
  end if;
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_expires := now() + make_interval(hours => p_hours);
  insert into public.warehouse_proof_links (warehouse_profile_id, issued_by, subject, token_sha256, expires_at)
  values (p_profile, auth.uid(), v_subject, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), v_expires);
  return query select v_token, v_expires;
end $$;

/* Anyone holding the code can check it. An expired link says so and shows nothing else. */
create or replace function public.check_warehouse_proof_link(p_token text)
returns table (verdict text, subject text, warehouse text, issued_at timestamptz, expires_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare l public.warehouse_proof_links; v_name text; v_status text;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{64}$' then
    return query select 'NOT_FOUND'::text, null::text, null::text, null::timestamptz, null::timestamptz; return;
  end if;
  select * into l from public.warehouse_proof_links w where w.token_sha256 = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  select p.facility_name, p.opt_in_status into v_name, v_status from public.warehouse_partner_profiles p where p.id = l.warehouse_profile_id;
  if l.id is null or v_status is distinct from 'active' then
    return query select 'NOT_FOUND'::text, null::text, null::text, null::timestamptz, null::timestamptz;
  elsif l.expires_at <= now() then
    return query select 'EXPIRED'::text, null::text, null::text, null::timestamptz, l.expires_at;
  else
    return query select 'VALID'::text, l.subject, v_name, l.created_at, l.expires_at;
  end if;
end $$;

revoke all on function public.issue_warehouse_proof_link(uuid, text, integer) from public, anon;
grant execute on function public.issue_warehouse_proof_link(uuid, text, integer) to authenticated;
revoke all on function public.check_warehouse_proof_link(text) from public;
grant execute on function public.check_warehouse_proof_link(text) to anon, authenticated;

commit;

notify pgrst, 'reload schema';
