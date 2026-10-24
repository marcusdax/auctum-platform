-- RLS tightening on money tables (docs/payments/SPRINT-PLAN.md, Track E; SPEC §6). Runs after the client
-- stopped writing orders directly (advance_order / settle_payment) and farmer payouts go through
-- record_farmer_payout.
--
--   orders          the open "advance orders" UPDATE (using true / with check true — anyone could mark any
--                   order paid) is dropped; every change goes through definer RPCs. Inserts need a signed-in
--                   user (Market PLACE ORDER now asks to sign in). Reads stay open this sprint (follow-up).
--   farmer_payouts  the open INSERT is dropped; payouts are written by record_farmer_payout (never plan-gated).
--                   Public reads stay — the transparency creed.
begin;

drop policy if exists "advance orders" on public.orders;
drop policy if exists orders_local_update on public.orders;   -- local-parity twin of the same hole

drop policy if exists "create orders" on public.orders;
drop policy if exists orders_local_insert on public.orders;
create policy "create orders" on public.orders for insert to authenticated with check (auth.uid() is not null);
revoke update, delete on public.orders from anon, authenticated;
revoke insert on public.orders from anon;

-- cycle_ledger: coordinators may edit their cycle's lines (existing policy), but a settled card payment is
-- evidence — nobody edits or deletes it, so a member can never be made to "owe" a balance they paid.
create or replace function public.cycle_card_payment_guard() returns trigger
language plpgsql as $$
begin
  if old.kind = 'payment' and old.memo like 'Card payment pi\_%' escape '\'
     and coalesce(auth.role(), '') <> 'service_role' and current_user not in ('postgres', 'supabase_admin') then
    raise exception 'a settled card payment line cannot be changed or removed' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
drop trigger if exists cycle_card_payment_guard on public.cycle_ledger;
create trigger cycle_card_payment_guard before update or delete on public.cycle_ledger
  for each row execute function public.cycle_card_payment_guard();

drop policy if exists "write payouts" on public.farmer_payouts;
revoke insert, update, delete on public.farmer_payouts from anon, authenticated;

notify pgrst, 'reload schema';
commit;
