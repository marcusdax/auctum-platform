-- Flavor Foundry, Phase 2 of the Lot-to-Roast pipeline: Fermentation Lab SCHEDULING.
--
-- The farmer publishes capacity as weekly slots per tank (kg available, window start/end, status). Roasters
-- can read OPEN slots (read-only); Phase 3 will book them from the custom-lot request. Additive and re-runnable.
--   * lab_tanks  : a farmer's tank / bed / drum with a max kg capacity (private to the farmer).
--   * lab_slots  : one row per tank per window. granularity 'week' now (Monday..Sunday); starts_on / ends_on are
--                  already a general date window, so daily slots ('day') need no schema change later.
--   * Samples    : is_sample on both tables; load_sample_data('lab') / remove_sample_data('lab').
--   * Demo purge : both tables are added to _demo_tenant_tables().
-- Nothing here touches custom_lots; custom_lots.lab_slot_id arrives with the Phase 3 lifecycle.

create extension if not exists btree_gist with schema extensions;

/* ------------------------------------------------------------------ helpers */

create or replace function public.lab_account_is_demo(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select a.is_demo from accounts a where a.user_id = p limit 1), false)
$$;
grant execute on function public.lab_account_is_demo(uuid) to authenticated;

create or replace function public.lab_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

/* ------------------------------------------------------------------ tables */

create table if not exists public.lab_tanks (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 60),
  kind text not null default 'tank' check (kind in ('tank', 'bed', 'drum', 'other')),
  capacity_kg numeric(9, 1) not null check (capacity_kg > 0 and capacity_kg <= 100000),
  notes text check (notes is null or length(notes) <= 500),
  archived boolean not null default false,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, account_id)
);
create unique index if not exists lab_tanks_account_name on public.lab_tanks (account_id, lower(btrim(name))) where not archived;
create index if not exists lab_tanks_account on public.lab_tanks (account_id);

create table if not exists public.lab_slots (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users (id) on delete cascade,
  tank_id uuid not null,
  granularity text not null default 'week' check (granularity in ('week', 'day')),
  starts_on date not null,
  ends_on date not null,
  capacity_kg numeric(9, 1) not null check (capacity_kg > 0 and capacity_kg <= 100000),
  booked_kg numeric(9, 1) not null default 0 check (booked_kg >= 0),
  status text not null default 'open' check (status in ('open', 'held', 'booked', 'done')),
  notes text check (notes is null or length(notes) <= 500),
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lab_slots_tank_fk foreign key (tank_id, account_id) references public.lab_tanks (id, account_id) on delete cascade,
  constraint lab_slots_window check (ends_on >= starts_on),
  constraint lab_slots_week_shape check (granularity <> 'week' or (extract(isodow from starts_on) = 1 and ends_on = starts_on + 6)),
  constraint lab_slots_day_shape check (granularity <> 'day' or ends_on = starts_on),
  constraint lab_slots_booked_within check (booked_kg <= capacity_kg),
  constraint lab_slots_booked_status check (status <> 'booked' or booked_kg > 0),
  constraint lab_slots_no_overlap exclude using gist (tank_id with =, daterange(starts_on, ends_on, '[]') with &&)
);
create index if not exists lab_slots_account_start on public.lab_slots (account_id, starts_on);
create index if not exists lab_slots_open on public.lab_slots (starts_on) where status = 'open';

/* ------------------------------------------------------------------ guards */

create or replace function public.lab_slots_guard() returns trigger language plpgsql security definer set search_path = public as $$
declare t record; erased boolean;
begin
  if tg_op = 'DELETE' then
    -- an erased account's slots, sample rows and an admin demo purge remove slots whatever their status
    select not exists (select 1 from auth.users where id = old.account_id) into erased;
    if erased or old.is_sample or coalesce(current_setting('auctum.demo_purge', true), '') = 'on' then return old; end if;
    if old.status in ('booked', 'done') or old.booked_kg > 0 then
      raise exception 'a booked or finished slot cannot be deleted' using errcode = '23514';
    end if;
    return old;
  end if;
  select * into t from lab_tanks where id = new.tank_id;
  if new.capacity_kg > t.capacity_kg then
    raise exception 'slot capacity % kg is above the tank capacity % kg', new.capacity_kg, t.capacity_kg using errcode = '23514';
  end if;
  if tg_op = 'INSERT' then
    if t.archived then raise exception 'tank is archived' using errcode = '23514'; end if;
    if new.status in ('booked', 'done') and new.is_sample is not true then
      raise exception 'new slots start open or held' using errcode = '23514';
    end if;
    if new.is_sample is not true and new.starts_on < date_trunc('week', current_date)::date then
      raise exception 'slot starts before this week' using errcode = '23514';
    end if;
    if new.starts_on > current_date + 400 then
      raise exception 'slot is more than 400 days ahead' using errcode = '23514';
    end if;
  else
    if old.status = 'done' then raise exception 'a finished slot is closed' using errcode = '23514'; end if;
    if new.tank_id <> old.tank_id or new.account_id <> old.account_id then
      raise exception 'a slot cannot move to another tank' using errcode = '23514';
    end if;
    if old.status in ('booked') and new.status in ('open', 'held') then
      raise exception 'a booked slot cannot reopen' using errcode = '23514';
    end if;
    if (old.booked_kg > 0 or old.status = 'booked') and (new.starts_on <> old.starts_on or new.ends_on <> old.ends_on) then
      raise exception 'a booked slot cannot move' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists lab_slots_guard on public.lab_slots;
create trigger lab_slots_guard before insert or update or delete on public.lab_slots
  for each row execute function public.lab_slots_guard();
drop trigger if exists lab_slots_touch on public.lab_slots;
create trigger lab_slots_touch before update on public.lab_slots for each row execute function public.lab_touch();

create or replace function public.lab_tanks_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    if new.account_id <> old.account_id then raise exception 'a tank cannot change owner' using errcode = '23514'; end if;
    if new.capacity_kg < old.capacity_kg and exists (
      select 1 from lab_slots s where s.tank_id = new.id and s.status in ('open', 'held', 'booked') and s.capacity_kg > new.capacity_kg
    ) then
      raise exception 'a slot on this tank is bigger than % kg; shrink or delete it first', new.capacity_kg using errcode = '23514';
    end if;
    if new.archived and not old.archived and exists (
      select 1 from lab_slots s where s.tank_id = new.id and s.status = 'booked'
    ) then
      raise exception 'this tank has a booked slot' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists lab_tanks_guard on public.lab_tanks;
create trigger lab_tanks_guard before update on public.lab_tanks for each row execute function public.lab_tanks_guard();
drop trigger if exists lab_tanks_touch on public.lab_tanks;
create trigger lab_tanks_touch before update on public.lab_tanks for each row execute function public.lab_touch();

/* ------------------------------------------------------------------ RLS */

alter table public.lab_tanks enable row level security;
alter table public.lab_slots enable row level security;
revoke all on table public.lab_tanks, public.lab_slots from anon;
grant select, insert, update, delete on table public.lab_tanks, public.lab_slots to authenticated;

-- tanks are private to the farmer (and platform admins)
drop policy if exists lab_tanks_read on public.lab_tanks;
create policy lab_tanks_read on public.lab_tanks for select to authenticated
  using (account_id = auth.uid() or public.is_platform_admin());
drop policy if exists lab_tanks_write on public.lab_tanks;
create policy lab_tanks_write on public.lab_tanks for insert to authenticated with check (account_id = auth.uid());
drop policy if exists lab_tanks_update on public.lab_tanks;
create policy lab_tanks_update on public.lab_tanks for update to authenticated
  using (account_id = auth.uid()) with check (account_id = auth.uid());
drop policy if exists lab_tanks_delete on public.lab_tanks;
create policy lab_tanks_delete on public.lab_tanks for delete to authenticated using (account_id = auth.uid());

-- slots: the farmer reads all of theirs; any signed-in member (roasters) reads OPEN capacity with room left, read-only.
-- Demo farmers' slots stay hidden from real members.
drop policy if exists lab_slots_read on public.lab_slots;
create policy lab_slots_read on public.lab_slots for select to authenticated
  using (
    account_id = auth.uid()
    or public.is_platform_admin()
    or (status = 'open' and booked_kg < capacity_kg and ends_on >= current_date and not public.lab_account_is_demo(account_id))
  );
drop policy if exists lab_slots_write on public.lab_slots;
create policy lab_slots_write on public.lab_slots for insert to authenticated with check (account_id = auth.uid());
drop policy if exists lab_slots_update on public.lab_slots;
create policy lab_slots_update on public.lab_slots for update to authenticated
  using (account_id = auth.uid()) with check (account_id = auth.uid());
drop policy if exists lab_slots_delete on public.lab_slots;
create policy lab_slots_delete on public.lab_slots for delete to authenticated using (account_id = auth.uid());

/* ------------------------------------------------------------------ demo purge: include both tables */

create or replace function public._demo_tenant_tables() returns text[]
language sql immutable as $$
  select array['automations','campaign_deliveries','campaigns','certificates','crm_activities',
    'crm_contacts','farm_logs','form_definitions','green_inventory','inventory_moves','loyalty_cards',
    'pos_sales','quality_inspections','recipe_lines','referral_codes','referral_events','review_sources',
    'score_rules','stamp_events','subscribers','cycle_ledger','price_lists','rfq_quotes','rfqs',
    'lab_slots','lab_tanks']
$$;

/* ------------------------------------------------------------------ sample data: add the 'lab' set */

create or replace function public.load_sample_data(p_tool text)
returns int language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); pid uuid; rid uuid; n int := 0; ta uuid; tb uuid; wk date := date_trunc('week', current_date)::date;
begin
  if uid is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select profile_id into pid from accounts where user_id = uid limit 1;
  if pid is null then raise exception 'no profile' using errcode = '42501'; end if;
  perform set_config('app.tenant_write', 'on', true);
  if p_tool = 'roast' then
    if exists (select 1 from recipes where owner_id = pid and is_sample) then return 0; end if;
    insert into recipes (owner_id, name, is_sample) values (pid, 'Sample · Washed Ethiopia filter', true) returning id into rid;
    insert into recipe_versions (recipe_id, version, charge_temp_c, drop_temp_c, duration_s, curve, notes, hash, prev_hash, is_sample) values
      (rid, 1, 200, 204, 560, '[{"t":0,"temp":200},{"t":90,"temp":96},{"t":240,"temp":150},{"t":420,"temp":188},{"t":500,"temp":198},{"t":560,"temp":204}]',
       'Sample. Dry end 4:00, first crack 8:20, 1:00 development.', md5('sample-roast-1-' || rid), '0x0', true),
      (rid, 2, 198, 206, 590, '[{"t":0,"temp":198},{"t":90,"temp":95},{"t":250,"temp":150},{"t":440,"temp":189},{"t":520,"temp":199},{"t":590,"temp":206}]',
       'Sample. Lower charge, longer development (1:30) for more sweetness.', md5('sample-roast-2-' || rid), md5('sample-roast-1-' || rid), true);
    n := 3;
  elsif p_tool = 'farm' then
    if not tenant_can('tool:harvest-log') then raise exception 'not on your plan' using errcode = '42501'; end if;
    if exists (select 1 from farm_logs where account_id = uid and is_sample) then return 0; end if;
    insert into farm_logs (owner_id, account_id, log_type, name, quantity, unit, status, timestamp, notes, is_sample) values
      (pid, uid, 'input', 'Sample · Compost, coffee pulp aged 90 days', 1.2, 't', 'done', now() - interval '20 days', 'Sample row. Applied under canopy rows 1–14.', true),
      (pid, uid, 'observation', 'Sample · Leaf rust check, block B', null, null, 'done', now() - interval '9 days', 'Sample row. 3 of 40 trees with spots.', true),
      (pid, uid, 'activity', 'Sample · Selective picking, ripe cherry only', 640, 'kg', 'pending', now() + interval '5 days', 'Sample row.', true);
    n := 3;
  elsif p_tool = 'crm' then
    if not tenant_can('shop:crm') then raise exception 'not on your plan' using errcode = '42501'; end if;
    if exists (select 1 from crm_contacts where account_id = uid and is_sample) then return 0; end if;
    insert into crm_contacts (shop_id, account_id, name, email, stage, kind, last_activity_at, is_sample) values
      (pid, uid, 'Sample · Amara (regular)', 'amara@example.com', 'regular', 'customer', now() - interval '2 days', true),
      (pid, uid, 'Sample · Jun (first visit)', 'jun@example.com', 'first_visit', 'customer', now() - interval '6 days', true),
      (pid, uid, 'Sample · Hillside Office (wholesale lead)', 'orders@example.com', 'wholesale_lead', 'customer', now() - interval '1 day', true);
    n := 3;
  elsif p_tool = 'lab' then
    -- 2 tanks and 6 weekly slots from next week on: 4 open, 1 held, 1 booked
    if exists (select 1 from lab_tanks where account_id = uid and is_sample) then return 0; end if;
    insert into lab_tanks (account_id, name, kind, capacity_kg, notes, is_sample)
      values (uid, 'Sample · Tank A', 'tank', 400, 'Sample row. Stainless, 400 kg cherry.', true) returning id into ta;
    insert into lab_tanks (account_id, name, kind, capacity_kg, notes, is_sample)
      values (uid, 'Sample · Tank B', 'tank', 250, 'Sample row. Small lots and trials.', true) returning id into tb;
    insert into lab_slots (account_id, tank_id, granularity, starts_on, ends_on, capacity_kg, booked_kg, status, notes, is_sample) values
      (uid, ta, 'week', wk + 7,  wk + 13, 400, 0,   'open',   'Sample row.', true),
      (uid, ta, 'week', wk + 14, wk + 20, 400, 0,   'open',   'Sample row.', true),
      (uid, ta, 'week', wk + 21, wk + 27, 400, 250, 'booked', 'Sample row. Booked by a roaster.', true),
      (uid, ta, 'week', wk + 28, wk + 34, 400, 0,   'held',   'Sample row. Held for our own lot.', true),
      (uid, tb, 'week', wk + 7,  wk + 13, 250, 0,   'open',   'Sample row.', true),
      (uid, tb, 'week', wk + 14, wk + 20, 250, 0,   'open',   'Sample row.', true);
    n := 8;
  else
    raise exception 'unknown sample set %', p_tool using errcode = '22023';
  end if;
  return n;
end $$;

create or replace function public.remove_sample_data(p_tool text)
returns int language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); pid uuid; n int := 0; k int := 0;
begin
  if uid is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select profile_id into pid from accounts where user_id = uid limit 1;
  if p_tool = 'roast' then
    delete from recipe_versions where is_sample and recipe_id in (select id from recipes where owner_id = pid and is_sample);
    delete from recipes where owner_id = pid and is_sample; get diagnostics n = row_count;
  elsif p_tool = 'farm' then
    delete from farm_logs where account_id = uid and is_sample; get diagnostics n = row_count;
  elsif p_tool = 'crm' then
    delete from crm_contacts where account_id = uid and is_sample; get diagnostics n = row_count;
  elsif p_tool = 'lab' then
    delete from lab_slots where account_id = uid and is_sample; get diagnostics n = row_count;
    -- a real slot the farmer added to a sample tank keeps that tank: it stops being a sample
    update lab_tanks set is_sample = false where account_id = uid and is_sample
      and exists (select 1 from lab_slots s where s.tank_id = lab_tanks.id);
    delete from lab_tanks where account_id = uid and is_sample; get diagnostics k = row_count; n := n + k;
  else
    raise exception 'unknown sample set %', p_tool using errcode = '22023';
  end if;
  return n;
end $$;

revoke all on function public.load_sample_data(text), public.remove_sample_data(text) from public, anon;
grant execute on function public.load_sample_data(text), public.remove_sample_data(text) to authenticated;
