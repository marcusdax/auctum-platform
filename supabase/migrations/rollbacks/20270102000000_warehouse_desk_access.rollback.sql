-- Removes the Warehouse Desk objects. Held packs go back to their pools and proposals are canceled.
-- The stricter policies stay: restoring the old ones would reopen the gaps, so roll back
-- 20270101000000 as well if the whole program is withdrawn. Export reservations first.
begin;
drop function if exists public.cancel_split_pool(uuid);
drop function if exists public.open_split_pool(uuid, text);
drop function if exists public.open_split_pool(uuid);
drop function if exists public.cancel_split(uuid);
drop function if exists public.reserve_split(uuid, integer);
do $$ begin
  if to_regclass('public.warehouse_split_reservations') is not null then
    delete from public.warehouse_split_reservations where status = 'held'
      and pool_id in (select id from public.warehouse_split_pools where status = 'open');
  end if;
end $$;
drop table if exists public.warehouse_split_reservations;
drop function if exists public.warehouse_split_reservations_return();
drop function if exists public.warehouse_pool_board();
drop function if exists public.warehouse_directory();
drop index if exists public.warehouse_split_pools_one_live;
drop trigger if exists warehouse_split_pools_stamp on public.warehouse_split_pools;
drop function if exists public.warehouse_split_pools_stamp();
update public.warehouse_split_pools set status = 'canceled' where status = 'proposed';
alter table public.warehouse_split_pools alter column status set default 'open';
alter table public.warehouse_split_pools drop constraint if exists warehouse_split_pools_status_check;
alter table public.warehouse_split_pools add constraint warehouse_split_pools_status_check check (status in ('open', 'funded', 'released', 'canceled'));
alter table public.warehouse_split_pools drop constraint if exists warehouse_split_pools_mass_balance_check;
alter table public.warehouse_split_pools drop column if exists floor_check_note;
alter table public.warehouse_split_pools drop column if exists opened_at;
alter table public.warehouse_split_pools drop column if exists opened_by_user_id;
alter table public.warehouse_split_pools drop column if exists expected_loss_grams;
alter table public.warehouse_split_pools add constraint warehouse_split_pools_mass_balance_check check (reserved_grams <= parent_net_grams);
drop policy if exists "tenant_insert_own_warehouse_split_pools" on public.warehouse_split_pools;
drop function if exists public.is_warehouse_client(uuid);
drop table if exists public.warehouse_clients;
drop policy if exists "read_own_warehouse_split_pools" on public.warehouse_split_pools;
create policy "read_own_warehouse_split_pools" on public.warehouse_split_pools for select to authenticated
  using (tenant_id = (select auth.uid()) or exists (select 1 from public.platform_admins pa where pa.user_id = (select auth.uid())));
drop function if exists public.runs_warehouse(uuid);
drop function if exists public.owns_warehouse(uuid);
commit;
notify pgrst, 'reload schema';
