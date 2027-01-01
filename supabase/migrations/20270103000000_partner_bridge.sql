-- Partner Bridge: messages a partner sends AUCTUM and the Value Receipts issued for them.
-- Read-only toward the partner: nothing here can release stock or move money.
-- Append-only (House Rule 3). A correction is a new row that names what it supersedes.
-- Writes come only from the service role; partner members read their own rows.

begin;

create table if not exists public.bridge_partners (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  kind text not null check (kind in ('warehouse', 'importer', 'saas', 'marketplace', 'verifier')),
  status text not null default 'pilot' check (status in ('pilot', 'active', 'paused', 'ended')),
  created_at timestamptz not null default now()
);

create table if not exists public.bridge_partner_members (
  partner_id uuid not null references public.bridge_partners (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'viewer' check (role in ('viewer', 'operator', 'admin')),
  primary key (partner_id, user_id)
);
create index if not exists bridge_partner_members_user on public.bridge_partner_members (user_id);

create table if not exists public.bridge_partner_events (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.bridge_partners (id) on delete restrict,
  source text not null check (source in ('x12', 'api')),
  control_number text not null check (length(control_number) between 1 and 80),
  kind text not null check (kind in ('stock.received', 'stock.shipped')),
  payload jsonb not null,
  leaf_hash text not null check (leaf_hash ~ '^[a-f0-9]{64}$'),
  received_at timestamptz not null default now(),
  -- the replay rule: one message per control number; the caller compares leaf_hash on conflict
  constraint bridge_partner_events_once unique (partner_id, source, control_number)
);

create table if not exists public.value_receipts (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.bridge_partners (id) on delete restrict,
  lot_ref text,
  container_ref text,
  payer_total_usd numeric(14,4) not null check (payer_total_usd >= 0),
  auctum_revenue_usd numeric(14,4) not null check (auctum_revenue_usd >= 0),
  partner_share_usd numeric(14,4) not null check (partner_share_usd >= 0),
  pass_through_usd numeric(14,4) not null check (pass_through_usd >= 0),
  waived_usd numeric(14,4) not null default 0 check (waived_usd >= 0),
  formula_version text not null,
  inputs jsonb not null,
  leaf_hash text not null unique check (leaf_hash ~ '^[a-f0-9]{64}$'),
  supersedes uuid references public.value_receipts (id) on delete restrict,
  issued_at timestamptz not null default now(),
  constraint value_receipts_one_object check ((lot_ref is null) <> (container_ref is null)),
  constraint value_receipts_reconcile check (payer_total_usd = auctum_revenue_usd + partner_share_usd + pass_through_usd)
);
create index if not exists value_receipts_partner on public.value_receipts (partner_id, issued_at desc);
create index if not exists value_receipts_supersedes on public.value_receipts (supersedes) where supersedes is not null;

create or replace function public.partner_bridge_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'APPEND_ONLY: % rows cannot be changed or deleted. Insert a correction instead.', tg_table_name;
end $$;
drop trigger if exists partner_events_append_only on public.bridge_partner_events;
create trigger partner_events_append_only before update or delete on public.bridge_partner_events
  for each row execute function public.partner_bridge_append_only();
drop trigger if exists value_receipts_append_only on public.value_receipts;
create trigger value_receipts_append_only before update or delete on public.value_receipts
  for each row execute function public.partner_bridge_append_only();

alter table public.bridge_partners enable row level security;
alter table public.bridge_partner_members enable row level security;
alter table public.bridge_partner_events enable row level security;
alter table public.value_receipts enable row level security;
revoke all on public.bridge_partners, public.bridge_partner_members, public.bridge_partner_events, public.value_receipts from anon, authenticated;
grant select on public.bridge_partners, public.bridge_partner_members, public.bridge_partner_events, public.value_receipts to authenticated;

drop policy if exists partner_members_self on public.bridge_partner_members;
create policy partner_members_self on public.bridge_partner_members for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists partners_member_read on public.bridge_partners;
create policy partners_member_read on public.bridge_partners for select to authenticated
  using (exists (select 1 from public.bridge_partner_members m where m.partner_id = bridge_partners.id and m.user_id = (select auth.uid())));
drop policy if exists partner_events_member_read on public.bridge_partner_events;
create policy partner_events_member_read on public.bridge_partner_events for select to authenticated
  using (exists (select 1 from public.bridge_partner_members m where m.partner_id = bridge_partner_events.partner_id and m.user_id = (select auth.uid())));
drop policy if exists value_receipts_member_read on public.value_receipts;
create policy value_receipts_member_read on public.value_receipts for select to authenticated
  using (exists (select 1 from public.bridge_partner_members m where m.partner_id = value_receipts.partner_id and m.user_id = (select auth.uid())));

commit;
