-- Flavor Foundry Phase 4: payees and payout records (additive only; NO money moves, that is Phase 5).
--
--   * payees: who a farmer wants to be paid as. kind 'self' (the farmer), 'coop' or 'exporter' (a collector who passes
--     the farmer's money through). A co-op or exporter payee REQUIRES the attestation COLLECTOR_PASSTHROUGH_ATTESTED
--     (stored with who and when); a check constraint enforces it, so no code path can skip it.
--   * payee_accounts: the sensitive half (holder name, bank name, last four characters, currency, the provider's own
--     reference token, a short manual-payout note). AUCTUM never stores a full account number: the provider's hosted
--     form collects it, and the RPC refuses a run of eight or more digits anywhere in the free-text fields.
--   * Rails: 'payoneer' (default), 'wise', 'manual' (fallback). Provider names and statuses are data only here; no
--     provider API is called and no key exists. Payoneer/Wise rows stay 'needs_provider_account' until AUCTUM has
--     a provider business account and an admin marks the payee 'ready'. Manual rows wait in 'pending_review'.
--   * custom_lot_payouts: one record per custom-lot milestone (deposit 30 / fermentation 20 / delivery 40 / feedback 10,
--     plus a cup-score bonus slot with no percentage yet). Records carry a percentage and a status only; there is no
--     amount, no 'paid' state and no transfer id. Phase 5 adds those.
--   * Privacy: payee details are readable ONLY by the farmer who owns them and platform admins. A roaster sees a lot's
--     milestones and whether the farmer has a ready payee (a yes/no), never a name, a bank or a rail.
-- All writes go through security-definer RPCs; the tables are read-only to clients (select by RLS, owner or admin).

begin;

/* ---------------------------------------------------------------- payees */

create table if not exists public.payees (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('self', 'coop', 'exporter')),
  display_name text not null check (char_length(btrim(display_name)) between 2 and 80),
  legal_name text check (legal_name is null or char_length(btrim(legal_name)) between 2 and 120),
  country text not null check (country ~ '^[A-Z]{2}$'),
  rail text not null default 'payoneer' check (rail in ('payoneer', 'wise', 'manual')),
  status text not null default 'draft' check (status in ('draft', 'needs_provider_account', 'pending_review', 'ready', 'suspended')),
  is_default boolean not null default false,
  attestation text check (attestation is null or attestation = 'COLLECTOR_PASSTHROUGH_ATTESTED'),
  attested_at timestamptz,
  attested_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- a collector (co-op or exporter) can only receive a farmer's money as a pass-through, and says so on the record
  constraint payees_collector_attested check (kind = 'self' or (attestation = 'COLLECTOR_PASSTHROUGH_ATTESTED' and attested_at is not null))
);
create index if not exists payees_account on public.payees (account_id);
create unique index if not exists payees_one_default on public.payees (account_id) where is_default;

create table if not exists public.payee_accounts (
  payee_id uuid primary key references public.payees (id) on delete cascade,
  holder_name text check (holder_name is null or char_length(btrim(holder_name)) between 2 and 120),
  bank_name text check (bank_name is null or char_length(btrim(bank_name)) between 2 and 120),
  account_last4 text check (account_last4 is null or account_last4 ~ '^[0-9A-Za-z]{2,4}$'),
  currency text check (currency is null or currency ~ '^[A-Z]{3}$'),
  provider_ref text check (provider_ref is null or char_length(provider_ref) <= 120),
  manual_note text check (manual_note is null or char_length(manual_note) <= 300),
  updated_at timestamptz not null default now()
);

alter table public.payees enable row level security;
alter table public.payee_accounts enable row level security;

drop policy if exists payees_read on public.payees;
create policy payees_read on public.payees for select to authenticated
  using (account_id = auth.uid() or public.is_platform_admin());
drop policy if exists payee_accounts_read on public.payee_accounts;
create policy payee_accounts_read on public.payee_accounts for select to authenticated
  using (public.is_platform_admin() or exists (select 1 from public.payees p where p.id = payee_id and p.account_id = auth.uid()));

revoke all on table public.payees from anon, authenticated;
grant select on table public.payees to authenticated;
revoke all on table public.payee_accounts from anon, authenticated;
grant select on table public.payee_accounts to authenticated;

/* ---------------------------------------------------------------- payout records */

create table if not exists public.custom_lot_payouts (
  id uuid primary key default gen_random_uuid(),
  custom_lot_id uuid not null references public.custom_lots (id) on delete cascade,
  milestone text not null check (milestone in ('deposit', 'fermentation', 'delivery', 'feedback', 'cup_bonus')),
  pct numeric not null check (pct >= 0 and pct <= 100),
  trigger_stage text not null check (trigger_stage in ('accepted', 'fermenting', 'delivered', 'feedback')),
  payee_id uuid references public.payees (id) on delete set null,
  -- no 'paid', no amount, no transfer id: nothing moves in this phase
  status text not null default 'planned' check (status in ('planned', 'reached', 'reached_no_payee')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (custom_lot_id, milestone)
);
create index if not exists custom_lot_payouts_lot on public.custom_lot_payouts (custom_lot_id);
alter table public.custom_lot_payouts enable row level security;
drop policy if exists custom_lot_payouts_read on public.custom_lot_payouts;
create policy custom_lot_payouts_read on public.custom_lot_payouts for select to authenticated
  using (public.is_platform_admin() or exists (select 1 from public.custom_lots l where l.id = custom_lot_id and l.farmer_account_id = auth.uid()));
revoke all on table public.custom_lot_payouts from anon, authenticated;
grant select on table public.custom_lot_payouts to authenticated;

/* ---------------------------------------------------------------- rules */

create or replace function public.payout_milestones() returns table (milestone text, pct numeric, trigger_stage text, ord int)
language sql immutable as $$
  select * from (values ('deposit', 30::numeric, 'accepted', 1), ('fermentation', 20::numeric, 'fermenting', 2),
                        ('delivery', 40::numeric, 'delivered', 3), ('feedback', 10::numeric, 'feedback', 4),
                        ('cup_bonus', 0::numeric, 'feedback', 5)) v (milestone, pct, trigger_stage, ord)
$$;
create or replace function public.payout_stage_rank(p text) returns int language sql immutable as $$
  select case p when 'requested' then 0 when 'accepted' then 1 when 'scheduled' then 2 when 'fermenting' then 3 when 'qc_cupping' then 4
                when 'shipped' then 5 when 'delivered' then 6 when 'feedback' then 7 else -1 end
$$;

-- digits-only guard: a run of 8+ digits looks like a full account or card number and is refused
create or replace function public.payee_text_ok(p text) returns boolean language sql immutable as $$
  select p is null or regexp_replace(p, '[ -]', '', 'g') !~ '[0-9]{8}'
$$;

/* ---------------------------------------------------------------- farmer: save / delete a payee */

create or replace function public.save_payee(
  p_id uuid, p_kind text, p_display_name text, p_legal_name text, p_country text, p_rail text, p_attest boolean,
  p_holder text, p_bank text, p_last4 text, p_currency text, p_note text, p_default boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_id uuid := p_id; v_status text; v_old payees; v_att text; v_att_at timestamptz;
begin
  if v_uid is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if p_kind not in ('self', 'coop', 'exporter') then raise exception 'choose who is paid: you, a co-op or an exporter'; end if;
  if p_rail not in ('payoneer', 'wise', 'manual') then raise exception 'choose a payout rail'; end if;
  if p_kind <> 'self' and coalesce(p_attest, false) is not true then
    raise exception 'a co-op or exporter must confirm it passes the farmer''s money through (COLLECTOR_PASSTHROUGH_ATTESTED)';
  end if;
  if not (public.payee_text_ok(p_holder) and public.payee_text_ok(p_bank) and public.payee_text_ok(p_note) and public.payee_text_ok(p_legal_name) and public.payee_text_ok(p_display_name)) then
    raise exception 'do not type a full account number here; the payout provider collects it on its own form';
  end if;
  v_att := case when p_kind <> 'self' then 'COLLECTOR_PASSTHROUGH_ATTESTED' end;
  -- never ready or suspended from the client: payoneer/wise wait for a provider account, manual waits for review
  v_status := case p_rail when 'manual' then 'pending_review' else 'needs_provider_account' end;
  if v_id is not null then
    select * into v_old from payees where id = v_id and account_id = v_uid for update;
    if v_old.id is null then raise exception 'not your payee' using errcode = '42501'; end if;
    v_att_at := case when v_att is null then null else coalesce(v_old.attested_at, now()) end;
    update payees set kind = p_kind, display_name = btrim(p_display_name), legal_name = nullif(btrim(coalesce(p_legal_name, '')), ''), country = upper(p_country),
      rail = p_rail, status = v_status, attestation = v_att, attested_at = v_att_at, attested_by = case when v_att is null then null else v_uid end, updated_at = now()
      where id = v_id;
  else
    insert into payees (account_id, kind, display_name, legal_name, country, rail, status, attestation, attested_at, attested_by)
      values (v_uid, p_kind, btrim(p_display_name), nullif(btrim(coalesce(p_legal_name, '')), ''), upper(p_country), p_rail, v_status, v_att,
              case when v_att is null then null else now() end, case when v_att is null then null else v_uid end)
      returning id into v_id;
  end if;
  insert into payee_accounts (payee_id, holder_name, bank_name, account_last4, currency, manual_note, updated_at)
    values (v_id, nullif(btrim(coalesce(p_holder, '')), ''), nullif(btrim(coalesce(p_bank, '')), ''), nullif(btrim(coalesce(p_last4, '')), ''),
            nullif(upper(btrim(coalesce(p_currency, ''))), ''), nullif(btrim(coalesce(p_note, '')), ''), now())
    on conflict (payee_id) do update set holder_name = excluded.holder_name, bank_name = excluded.bank_name, account_last4 = excluded.account_last4,
      currency = excluded.currency, manual_note = excluded.manual_note, updated_at = now();
  if coalesce(p_default, false) or not exists (select 1 from payees where account_id = v_uid and is_default and id <> v_id) then
    update payees set is_default = false where account_id = v_uid and id <> v_id and is_default;
    update payees set is_default = true where id = v_id;
  end if;
  return v_id;
end $$;
revoke all on function public.save_payee(uuid, text, text, text, text, text, boolean, text, text, text, text, text, boolean) from public, anon;
grant execute on function public.save_payee(uuid, text, text, text, text, text, boolean, text, text, text, text, text, boolean) to authenticated;

create or replace function public.delete_payee(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  delete from payees where id = p_id and account_id = v_uid;
  if not found then raise exception 'not your payee' using errcode = '42501'; end if;
  -- keep one default if any payee is left
  update payees set is_default = true where id = (select id from payees where account_id = v_uid order by created_at limit 1)
    and not exists (select 1 from payees where account_id = v_uid and is_default);
end $$;
revoke all on function public.delete_payee(uuid) from public, anon;
grant execute on function public.delete_payee(uuid) to authenticated;

/* ---------------------------------------------------------------- admin: verify a payee */

create or replace function public.admin_set_payee_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_platform_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  if p_status not in ('needs_provider_account', 'pending_review', 'ready', 'suspended') then raise exception 'unknown status'; end if;
  update payees set status = p_status, updated_at = now() where id = p_id;
  if not found then raise exception 'no such payee'; end if;
end $$;
revoke all on function public.admin_set_payee_status(uuid, text) from public, anon;
grant execute on function public.admin_set_payee_status(uuid, text) to authenticated;

/* ---------------------------------------------------------------- reads */

-- the signed-in farmer's own payees with their (masked) account details; an admin reads through the table policy
create or replace function public.my_payees() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'kind', p.kind, 'displayName', p.display_name, 'legalName', p.legal_name, 'country', p.country, 'rail', p.rail,
    'status', p.status, 'isDefault', p.is_default, 'attested', p.attestation is not null, 'attestedAt', p.attested_at,
    'holderName', a.holder_name, 'bankName', a.bank_name, 'last4', a.account_last4, 'currency', a.currency, 'manualNote', a.manual_note)
    order by p.is_default desc, p.created_at), '[]'::jsonb)
  from payees p left join payee_accounts a on a.payee_id = p.id where p.account_id = auth.uid()
$$;
revoke all on function public.my_payees() from public, anon;
grant execute on function public.my_payees() to authenticated;

/* ---------------------------------------------------------------- payout records (no money moves) */

-- (re)computes a lot's milestone records from its stage. Farmer or admin. Idempotent.
create or replace function public.plan_lot_payouts(p_lot uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); l custom_lots; v_payee uuid; v_ready boolean; m record; v_rank int;
begin
  select * into l from custom_lots where id = p_lot and source = 'roaster_request';
  if l.id is null or (l.farmer_account_id is distinct from v_uid and not public.is_platform_admin()) then
    raise exception 'not your lot' using errcode = '42501';
  end if;
  if l.stage in ('requested', 'declined', 'cancelled') then return; end if;   -- nothing to plan before the farmer accepts
  select id, (status = 'ready') into v_payee, v_ready from payees where account_id = l.farmer_account_id order by is_default desc, created_at limit 1;
  v_rank := public.payout_stage_rank(l.stage);
  for m in select * from public.payout_milestones() order by ord loop
    insert into custom_lot_payouts (custom_lot_id, milestone, pct, trigger_stage, payee_id, status)
      values (l.id, m.milestone, m.pct, m.trigger_stage, v_payee,
              case when v_rank >= public.payout_stage_rank(m.trigger_stage) then (case when coalesce(v_ready, false) then 'reached' else 'reached_no_payee' end) else 'planned' end)
      on conflict (custom_lot_id, milestone) do update set
        payee_id = coalesce(custom_lot_payouts.payee_id, excluded.payee_id),
        status = case when v_rank >= public.payout_stage_rank(m.trigger_stage)
                      then (case when exists (select 1 from payees p where p.id = coalesce(custom_lot_payouts.payee_id, excluded.payee_id) and p.status = 'ready') then 'reached' else 'reached_no_payee' end)
                      else 'planned' end,
        updated_at = now();
  end loop;
end $$;
revoke all on function public.plan_lot_payouts(uuid) from public, anon;
grant execute on function public.plan_lot_payouts(uuid) to authenticated;

create or replace function public.set_lot_payee(p_lot uuid, p_payee uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if not exists (select 1 from custom_lots where id = p_lot and farmer_account_id = v_uid) then raise exception 'not your lot' using errcode = '42501'; end if;
  if not exists (select 1 from payees where id = p_payee and account_id = v_uid) then raise exception 'not your payee' using errcode = '42501'; end if;
  update custom_lot_payouts set payee_id = p_payee, updated_at = now() where custom_lot_id = p_lot;
  perform public.plan_lot_payouts(p_lot);
end $$;
revoke all on function public.set_lot_payee(uuid, uuid) from public, anon;
grant execute on function public.set_lot_payee(uuid, uuid) to authenticated;

-- A lot's payout plan for either party. The roaster gets milestones and a yes/no, never a payee, a bank or a rail.
create or replace function public.lot_payout_plan(p_lot uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); l custom_lots; v_farmer boolean; v_admin boolean := public.is_platform_admin();
begin
  select * into l from custom_lots where id = p_lot and source = 'roaster_request';
  if l.id is null or (l.farmer_account_id is distinct from v_uid and l.roaster_account_id is distinct from v_uid and not v_admin) then
    raise exception 'not your lot' using errcode = '42501';
  end if;
  v_farmer := l.farmer_account_id = v_uid or v_admin;
  return jsonb_build_object(
    'lotId', l.id, 'stage', l.stage,
    'payeeReady', exists (select 1 from custom_lot_payouts o join payees p on p.id = o.payee_id where o.custom_lot_id = l.id and p.status = 'ready'),
    'milestones', coalesce((
      select jsonb_agg(jsonb_build_object('milestone', o.milestone, 'pct', o.pct, 'triggerStage', o.trigger_stage, 'status', o.status) || case when v_farmer then jsonb_build_object('payeeId', o.payee_id) else '{}'::jsonb end order by m.ord)
      from custom_lot_payouts o join public.payout_milestones() m on m.milestone = o.milestone where o.custom_lot_id = l.id), '[]'::jsonb));
end $$;
revoke all on function public.lot_payout_plan(uuid) from public, anon;
grant execute on function public.lot_payout_plan(uuid) to authenticated;

commit;
