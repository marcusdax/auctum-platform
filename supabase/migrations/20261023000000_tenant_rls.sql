-- Tenant isolation for the business tables (OSS embedding status, priority 1).
--
-- Before: the 27 OSS-pattern tables were open to anon for read and write (demo).
-- After:
--   * every business row carries account_id (the auth user who owns it), stamped
--     by a trigger from auth.uid() — a client cannot write rows for someone else;
--   * rows with account_id NULL are the shared sample data: readable by all,
--     writable by nobody (the signed-out demo writes to the browser's local
--     mirror instead, as the UI already says);
--   * writes require the plan feature of the tool that owns the table
--     (has_feature()), so the paywall is enforced by the database, not the UI.
-- Cross-tenant flows (supplier quotes on open RFQs, public certificates,
-- order cycles, price lists a buyer is entitled to) get explicit policies below.

begin;

create or replace function public.tenant_can(feature text) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and public.has_feature(feature);
$$;
grant execute on function public.tenant_can(text) to anon, authenticated;

-- Stamp the owner. Clients always write as themselves; the service role
-- (Edge Functions, cron) may set account_id explicitly.
create or replace function public.tenant_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    if tg_op = 'INSERT' then
      new.account_id := auth.uid();
    elsif new.account_id is distinct from old.account_id then
      raise exception 'account_id cannot be changed' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

do $$
declare
  t text; f text; p record;
  map constant text[][] := array[
    ['pos_sales', 'tool:pos-integration'],
    ['inventory_moves', 'tool:pos-integration'],
    ['recipe_lines', 'tool:menu-engineering'],
    ['subscribers', 'shop:campaigns'],
    ['campaigns', 'shop:campaigns'],
    ['campaign_deliveries', 'shop:campaigns'],
    ['automations', 'shop:automations'],
    ['score_rules', 'shop:automations'],
    ['crm_contacts', 'shop:crm'],
    ['crm_activities', 'shop:crm'],
    ['loyalty_cards', 'tool:loyalty'],
    ['stamp_events', 'tool:loyalty'],
    ['referral_codes', 'tool:loyalty'],
    ['referral_events', 'tool:loyalty'],
    ['order_cycles', 'tool:cooperative-purchase'],
    ['cycle_ledger', 'tool:cooperative-purchase'],
    ['price_lists', 'tool:menu-builder'],
    ['quality_inspections', 'tool:lot-verify'],
    ['rfqs', 'tool:order-pipeline'],
    ['rfq_quotes', 'tool:order-pipeline'],
    ['review_sources', 'tool:review-aggregation'],
    ['farm_logs', 'tool:harvest-log'],
    ['certificates', 'learn'],
    ['tree_heads', 'trust']
  ];
begin
  for i in 1 .. array_length(map, 1) loop
    t := map[i][1];
    f := map[i][2];
    if to_regclass('public.' || t) is null then continue; end if;

    execute format('alter table public.%I add column if not exists account_id uuid references auth.users (id) on delete cascade', t);
    execute format('create index if not exists %I on public.%I (account_id)', t || '_account_idx', t);
    execute format('drop trigger if exists tenant_stamp on public.%I', t);
    execute format('create trigger tenant_stamp before insert or update on public.%I for each row execute function public.tenant_stamp()', t);

    -- replace the demo-era open policies
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;

    if t in ('certificates', 'tree_heads') then continue; end if;  -- append-only logs: policies below

    execute format($p$create policy %I on public.%I for select to anon, authenticated
                      using (account_id is null or account_id = auth.uid())$p$, t || '_read', t);
    execute format($p$create policy %I on public.%I for insert to authenticated
                      with check (account_id = auth.uid() and public.tenant_can(%L))$p$, t || '_insert', t, f);
    execute format($p$create policy %I on public.%I for update to authenticated
                      using (account_id = auth.uid() and public.tenant_can(%L))
                      with check (account_id = auth.uid())$p$, t || '_update', t, f);
    execute format($p$create policy %I on public.%I for delete to authenticated
                      using (account_id = auth.uid() and public.tenant_can(%L))$p$, t || '_delete', t, f);
  end loop;
end $$;

/* ---- child rows must hang off a parent the writer owns ------------------- */

drop policy if exists campaign_deliveries_insert on public.campaign_deliveries;
create policy campaign_deliveries_insert on public.campaign_deliveries for insert to authenticated
  with check (account_id = auth.uid() and public.tenant_can('shop:campaigns')
              and exists (select 1 from public.campaigns c where c.id = campaign_id and c.account_id = auth.uid())
              and exists (select 1 from public.subscribers s where s.id = subscriber_id and s.account_id = auth.uid()));

drop policy if exists crm_activities_insert on public.crm_activities;
create policy crm_activities_insert on public.crm_activities for insert to authenticated
  with check (account_id = auth.uid() and public.tenant_can('shop:crm')
              and exists (select 1 from public.crm_contacts c where c.id = contact_id and c.account_id = auth.uid()));

drop policy if exists stamp_events_insert on public.stamp_events;
create policy stamp_events_insert on public.stamp_events for insert to authenticated
  with check (account_id = auth.uid() and public.tenant_can('tool:loyalty')
              and exists (select 1 from public.loyalty_cards c where c.id = card_id and c.account_id = auth.uid()));

drop policy if exists referral_events_insert on public.referral_events;
create policy referral_events_insert on public.referral_events for insert to authenticated
  with check (account_id = auth.uid() and public.tenant_can('tool:loyalty')
              and exists (select 1 from public.referral_codes c where c.id = code_id and c.account_id = auth.uid()));

drop policy if exists cycle_ledger_insert on public.cycle_ledger;
create policy cycle_ledger_insert on public.cycle_ledger for insert to authenticated
  with check (account_id = auth.uid() and public.tenant_can('tool:cooperative-purchase')
              and exists (select 1 from public.order_cycles c where c.id = cycle_id and c.account_id = auth.uid()));

/* ---- cross-tenant reads and writes --------------------------------------- */

-- Order cycles are public buying windows; every member can see them.
drop policy if exists order_cycles_read on public.order_cycles;
create policy order_cycles_read on public.order_cycles for select to anon, authenticated using (true);

-- Active price lists are a seller's published terms (applied at checkout).
drop policy if exists price_lists_read on public.price_lists;
create policy price_lists_read on public.price_lists for select to anon, authenticated
  using (account_id is null or account_id = auth.uid() or active);

-- Supplier portal: open RFQs are visible to signed-in suppliers …
drop policy if exists rfqs_read on public.rfqs;
create policy rfqs_read on public.rfqs for select to anon, authenticated
  using (account_id is null or account_id = auth.uid() or (auth.uid() is not null and status = 'open'));

-- … who quote as themselves; the buyer sees every quote on their RFQ.
drop policy if exists rfq_quotes_read on public.rfq_quotes;
create policy rfq_quotes_read on public.rfq_quotes for select to anon, authenticated
  using (account_id is null or account_id = auth.uid()
         or exists (select 1 from public.rfqs r where r.id = rfq_id and r.account_id = auth.uid()));
drop policy if exists rfq_quotes_insert on public.rfq_quotes;
create policy rfq_quotes_insert on public.rfq_quotes for insert to authenticated
  with check (account_id = auth.uid() and (
      (public.tenant_can('tool:order-pipeline') and exists (select 1 from public.rfqs r where r.id = rfq_id and r.account_id = auth.uid()))
   or (supplier_id = auth.uid() and exists (select 1 from public.rfqs r where r.id = rfq_id and r.status = 'open'))));

-- Certificates: public to verify, written once by their holder, never edited.
create policy certificates_read on public.certificates for select to anon, authenticated using (true);
create policy certificates_insert on public.certificates for insert to authenticated with check (account_id = auth.uid());

-- Tree heads: public; written only by the signing function (service role).
create policy tree_heads_read on public.tree_heads for select to anon, authenticated using (true);

commit;

notify pgrst, 'reload schema';
