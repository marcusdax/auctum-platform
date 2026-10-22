do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='orders' and policyname='advance orders') then
    create policy "advance orders" on public.orders for update using (true) with check (true);
  end if;
end $$;;
