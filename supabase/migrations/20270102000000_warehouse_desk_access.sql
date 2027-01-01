-- Warehouse Desk access rules. Closes four gaps in 20270101000000 and adds split reservations.
--   1. A warehouse could mark itself active, and choose the cash track, without review.
--   2. Any signed-in user could read registration numbers and account ids.
--   3. Any signed-in user could open a pool at a warehouse they have no link to, in any status.
--   4. Open pools showed which importer owns which lot.
-- An importer proposes a pool; the warehouse opens it after checking the bag is on its floor and theirs.
-- Nothing here moves stock or money. Rollback: supabase/migrations/rollbacks/20270102000000_warehouse_desk_access.rollback.sql

begin;

do $$ begin
  if exists (select 1 from public.warehouse_split_pools where status in ('open', 'funded')
              group by warehouse_profile_id, regexp_replace(upper(parent_lot_code), '\s+', '', 'g') having count(*) > 1) then
    raise exception 'DUPLICATE_LIVE_POOLS: two live pools share a lot code at one warehouse. Cancel one, then run this again.';
  end if;
end $$;

alter table public.warehouse_split_pools
  add column if not exists expected_loss_grams bigint not null default 0 check (expected_loss_grams >= 0),
  add column if not exists opened_by_user_id uuid references auth.users (id) on delete set null,
  add column if not exists opened_at timestamptz,
  add column if not exists floor_check_note text;
alter table public.warehouse_split_pools alter column status set default 'proposed';
alter table public.warehouse_split_pools drop constraint if exists warehouse_split_pools_status_check;
alter table public.warehouse_split_pools add constraint warehouse_split_pools_status_check
  check (status in ('proposed', 'open', 'funded', 'released', 'canceled'));
alter table public.warehouse_split_pools drop constraint if exists warehouse_split_pools_mass_balance_check;
alter table public.warehouse_split_pools add constraint warehouse_split_pools_mass_balance_check
  check (reserved_grams + expected_loss_grams <= parent_net_grams);


/* 1 and 2: a warehouse applies; an admin activates. Only the owner and admins read the full row. */
drop policy if exists "tenant_insert_own_warehouse_profile" on public.warehouse_partner_profiles;
create policy "tenant_insert_own_warehouse_profile" on public.warehouse_partner_profiles
  for insert to authenticated
  with check (
    tenant_id = (select auth.uid())
    and opt_in_status = 'pending'
    and incentive_track = 'track1_credits'
    and ca_affiliate_nexus_cleared = false
    and supersedes is null
    and (partner_user_id is null or partner_user_id = (select auth.uid()))
  );

drop policy if exists "tenant_or_admin_read_warehouse_profiles" on public.warehouse_partner_profiles;
create policy "tenant_or_admin_read_warehouse_profiles" on public.warehouse_partner_profiles
  for select to authenticated
  using (
    tenant_id = (select auth.uid())
    or exists (select 1 from public.platform_admins pa where pa.user_id = (select auth.uid()))
  );

/* The directory shows what a customer needs and nothing else. */
create or replace function public.warehouse_directory()
returns table (id uuid, facility_name text, facility_state text, port_unlocode text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.facility_name, p.facility_state, p.port_unlocode
    from public.warehouse_partner_profiles p
   where p.opt_in_status = 'active' and auth.uid() is not null
   order by p.facility_name
$$;
revoke all on function public.warehouse_directory() from public, anon;
grant execute on function public.warehouse_directory() to authenticated;

/* 3: the warehouse names the importers it stores for. */
create table if not exists public.warehouse_clients (
  warehouse_profile_id uuid not null references public.warehouse_partner_profiles (id) on delete cascade,
  client_user_id       uuid not null references auth.users (id) on delete cascade,
  created_at           timestamptz not null default now(),
  primary key (warehouse_profile_id, client_user_id)
);
create index if not exists warehouse_clients_client on public.warehouse_clients (client_user_id);
alter table public.warehouse_clients enable row level security;

/* Owning is enough to read and to remove. Running (active) is needed to add clients and open pools. */
create or replace function public.owns_warehouse(p_profile uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.warehouse_partner_profiles p where p.id = p_profile and p.tenant_id = auth.uid())
$$;
create or replace function public.runs_warehouse(p_profile uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.warehouse_partner_profiles p
                  where p.id = p_profile and p.tenant_id = auth.uid() and p.opt_in_status = 'active')
$$;
revoke all on function public.runs_warehouse(uuid) from public, anon;
grant execute on function public.runs_warehouse(uuid) to authenticated;
revoke all on function public.owns_warehouse(uuid) from public, anon;
grant execute on function public.owns_warehouse(uuid) to authenticated;

drop policy if exists warehouse_clients_read on public.warehouse_clients;
create policy warehouse_clients_read on public.warehouse_clients for select to authenticated
  using (client_user_id = (select auth.uid()) or public.owns_warehouse(warehouse_profile_id) or public.is_platform_admin());
drop policy if exists warehouse_clients_add on public.warehouse_clients;
create policy warehouse_clients_add on public.warehouse_clients for insert to authenticated
  with check (public.runs_warehouse(warehouse_profile_id) or public.is_platform_admin());
drop policy if exists warehouse_clients_remove on public.warehouse_clients;
create policy warehouse_clients_remove on public.warehouse_clients for delete to authenticated
  using (public.owns_warehouse(warehouse_profile_id) or public.is_platform_admin());

create or replace function public.is_warehouse_client(p_profile uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.warehouse_clients c
                  join public.warehouse_partner_profiles p on p.id = c.warehouse_profile_id
                 where c.warehouse_profile_id = p_profile and c.client_user_id = auth.uid() and p.opt_in_status = 'active')
$$;
revoke all on function public.is_warehouse_client(uuid) from public, anon;
grant execute on function public.is_warehouse_client(uuid) to authenticated;

drop policy if exists "tenant_insert_own_warehouse_split_pools" on public.warehouse_split_pools;
create policy "tenant_insert_own_warehouse_split_pools" on public.warehouse_split_pools
  for insert to authenticated
  with check (
    tenant_id = (select auth.uid())
    and status = 'proposed'
    and reserved_grams = 0
    and supersedes is null
    and public.is_warehouse_client(warehouse_profile_id)
  );

/* The server sets the time, so nobody can pin their pool to the top of the board. */
create or replace function public.warehouse_split_pools_stamp() returns trigger
language plpgsql set search_path = '' as $$ begin new.created_at := now(); return new; end $$;
drop trigger if exists warehouse_split_pools_stamp on public.warehouse_split_pools;
create trigger warehouse_split_pools_stamp before insert on public.warehouse_split_pools
  for each row execute function public.warehouse_split_pools_stamp();

/* One live pool per code. Proposals are not counted, so a stranger to the lot can neither block it nor probe for it. */
drop index if exists public.warehouse_split_pools_one_live;
create unique index if not exists warehouse_split_pools_one_live
  on public.warehouse_split_pools (warehouse_profile_id, regexp_replace(upper(parent_lot_code), '\s+', '', 'g'))
  where status in ('open', 'funded');

/* 4: the full row is for the importer, the warehouse and admins. Buyers use the board below. */
drop policy if exists "read_open_or_own_warehouse_split_pools" on public.warehouse_split_pools;
drop policy if exists "read_own_warehouse_split_pools" on public.warehouse_split_pools;
create policy "read_own_warehouse_split_pools" on public.warehouse_split_pools
  for select to authenticated
  using (
    tenant_id = (select auth.uid())
    or public.owns_warehouse(warehouse_profile_id)
    or exists (select 1 from public.platform_admins pa where pa.user_id = (select auth.uid()))
  );

create or replace function public.warehouse_pool_board()
returns table (pool_id uuid, facility_name text, facility_state text, pack_grams integer, packs_total bigint, packs_left bigint, split_handling_fee_usd numeric)
language sql stable security definer set search_path = '' as $$
  select s.id, p.facility_name, p.facility_state, s.min_split_grams,
         (s.parent_net_grams - s.expected_loss_grams) / s.min_split_grams,
         (s.parent_net_grams - s.expected_loss_grams - s.reserved_grams) / s.min_split_grams,
         s.split_handling_fee_usd
    from public.warehouse_split_pools s
    join public.warehouse_partner_profiles p on p.id = s.warehouse_profile_id and p.opt_in_status = 'active'
   where s.status = 'open' and auth.uid() is not null
     and exists (select 1 from public.warehouse_clients c where c.warehouse_profile_id = s.warehouse_profile_id and c.client_user_id = s.tenant_id)
   order by s.created_at desc
$$;
revoke all on function public.warehouse_pool_board() from public, anon;
grant execute on function public.warehouse_pool_board() to authenticated;

/* Reservations: whole packs only, taken under a row lock so two buyers cannot take the last pack. */
create table if not exists public.warehouse_split_reservations (
  id            uuid primary key default gen_random_uuid(),
  pool_id       uuid not null references public.warehouse_split_pools (id) on delete restrict,
  buyer_user_id uuid not null references auth.users (id) on delete cascade,
  packs         integer not null check (packs > 0),
  status        text not null default 'held' check (status in ('held', 'canceled')),
  created_at    timestamptz not null default now(),
  canceled_at   timestamptz
);
create unique index if not exists warehouse_split_reservations_one_live
  on public.warehouse_split_reservations (pool_id, buyer_user_id) where status = 'held';
create index if not exists warehouse_split_reservations_buyer on public.warehouse_split_reservations (buyer_user_id);
alter table public.warehouse_split_reservations enable row level security;
drop policy if exists warehouse_split_reservations_own on public.warehouse_split_reservations;
create policy warehouse_split_reservations_own on public.warehouse_split_reservations for select to authenticated
  using (buyer_user_id = (select auth.uid()) or public.is_platform_admin()
         or exists (select 1 from public.warehouse_split_pools s where s.id = pool_id and public.owns_warehouse(s.warehouse_profile_id)));

/* If a buyer's account is deleted, their packs go back to the pool. */
create or replace function public.warehouse_split_reservations_return() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'held' then
    update public.warehouse_split_pools set reserved_grams = reserved_grams - old.packs::bigint * min_split_grams
     where id = old.pool_id and status = 'open';
  end if;
  return old;
end $$;
revoke all on function public.warehouse_split_reservations_return() from public, anon, authenticated;
drop trigger if exists warehouse_split_reservations_return on public.warehouse_split_reservations;
create trigger warehouse_split_reservations_return before delete on public.warehouse_split_reservations
  for each row execute function public.warehouse_split_reservations_return();

revoke insert, update, delete on public.warehouse_split_reservations from anon, authenticated;

create or replace function public.reserve_split(p_pool uuid, p_packs integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.warehouse_split_pools; v_left bigint; v_old integer;
begin
  if auth.uid() is null then raise exception 'SIGN_IN_REQUIRED' using errcode = '42501'; end if;
  if p_packs is null or p_packs < 1 then raise exception 'PACKS_REQUIRED: reserve at least one pack'; end if;
  select * into s from public.warehouse_split_pools where id = p_pool for update;
  if s.id is null or s.status <> 'open' then raise exception 'POOL_NOT_OPEN: choose another pool'; end if;
  if not exists (select 1 from public.warehouse_partner_profiles p join public.warehouse_clients c on c.warehouse_profile_id = p.id and c.client_user_id = s.tenant_id
                  where p.id = s.warehouse_profile_id and p.opt_in_status = 'active') then
    raise exception 'POOL_NOT_OPEN: this warehouse or seller is not taking orders';
  end if;
  if s.tenant_id = auth.uid() then raise exception 'OWN_POOL: the seller cannot reserve their own coffee'; end if;
  select r.packs into v_old from public.warehouse_split_reservations r
   where r.pool_id = p_pool and r.buyer_user_id = auth.uid() and r.status = 'held';
  v_left := (s.parent_net_grams - s.expected_loss_grams - s.reserved_grams) / s.min_split_grams + coalesce(v_old, 0);
  if p_packs > v_left then raise exception 'NOT_ENOUGH_PACKS: % left', v_left; end if;
  if v_old is null then
    insert into public.warehouse_split_reservations (pool_id, buyer_user_id, packs) values (p_pool, auth.uid(), p_packs);
  else
    update public.warehouse_split_reservations set packs = p_packs
     where pool_id = p_pool and buyer_user_id = auth.uid() and status = 'held';
  end if;
  update public.warehouse_split_pools
     set reserved_grams = reserved_grams + (p_packs - coalesce(v_old, 0))::bigint * min_split_grams
   where id = p_pool;
  return jsonb_build_object('packs', p_packs, 'packsLeft', v_left - p_packs, 'ready', v_left = p_packs);
end $$;

create or replace function public.cancel_split(p_pool uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare s public.warehouse_split_pools; v_old integer;
begin
  if auth.uid() is null then raise exception 'SIGN_IN_REQUIRED' using errcode = '42501'; end if;
  select * into s from public.warehouse_split_pools where id = p_pool for update;
  if s.id is null or s.status <> 'open' then raise exception 'POOL_NOT_OPEN: this pool can no longer be changed'; end if;
  update public.warehouse_split_reservations set status = 'canceled', canceled_at = now()
   where pool_id = p_pool and buyer_user_id = auth.uid() and status = 'held' returning packs into v_old;
  if v_old is null then return false; end if;
  update public.warehouse_split_pools set reserved_grams = reserved_grams - v_old::bigint * min_split_grams where id = p_pool;
  return true;
end $$;
/* The warehouse checks the bag on its floor, then opens the pool and logs who verified it. */
create or replace function public.open_split_pool(p_pool uuid, p_note text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare s public.warehouse_split_pools;
begin
  select * into s from public.warehouse_split_pools where id = p_pool for update;
  if s.id is null or not (public.runs_warehouse(s.warehouse_profile_id) or public.is_platform_admin()) then
    raise exception 'POOL_NOT_FOUND' using errcode = '42501';
  end if;
  if s.status <> 'proposed' then raise exception 'POOL_NOT_PROPOSED: it was already opened or canceled'; end if;
  begin
    update public.warehouse_split_pools
       set status = 'open',
           opened_by_user_id = auth.uid(),
           opened_at = now(),
           floor_check_note = nullif(trim(coalesce(p_note, '')), '')
     where id = p_pool;
  exception when unique_violation then raise exception 'LOT_ALREADY_LIVE: another pool is selling this lot code';
  end;
  return true;
end $$;

/* The seller, the warehouse or an admin can stop a pool until it is funded. Every hold is let go. */
create or replace function public.cancel_split_pool(p_pool uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare s public.warehouse_split_pools;
begin
  select * into s from public.warehouse_split_pools where id = p_pool for update;
  if s.id is null or auth.uid() is null
     or not (s.tenant_id = auth.uid() or public.owns_warehouse(s.warehouse_profile_id) or public.is_platform_admin()) then
    raise exception 'POOL_NOT_FOUND' using errcode = '42501';
  end if;
  if s.status not in ('proposed', 'open') then raise exception 'POOL_NOT_OPEN: this pool can no longer be changed'; end if;
  update public.warehouse_split_reservations set status = 'canceled', canceled_at = now() where pool_id = p_pool and status = 'held';
  update public.warehouse_split_pools set status = 'canceled', reserved_grams = 0 where id = p_pool;
  return true;
end $$;
revoke all on function public.open_split_pool(uuid, text) from public, anon;
revoke all on function public.cancel_split_pool(uuid) from public, anon;
grant execute on function public.open_split_pool(uuid, text) to authenticated;
grant execute on function public.cancel_split_pool(uuid) to authenticated;
revoke all on function public.reserve_split(uuid, integer) from public, anon;
revoke all on function public.cancel_split(uuid) from public, anon;
grant execute on function public.reserve_split(uuid, integer) to authenticated;
grant execute on function public.cancel_split(uuid) to authenticated;

commit;
notify pgrst, 'reload schema';
