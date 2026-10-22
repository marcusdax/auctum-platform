-- Twenty / Krayin patterns for the shop CRM (OSS embedding status, priority 13):
--   * custom fields per account (crm_field_defs) validated by the database on every contact write;
--   * tasks with due dates and reminders (crm_tasks); a cron sweep turns due reminders into
--     notifications (in-app, email when opted in);
--   * wholesale quotes priced by the server from the shop's own price lists (crm_quotes),
--     sent to the contact as a transactional email and logged on the timeline;
--   * purchase history from POS tickets matched by phone (national number, last 9 digits).

begin;

alter table public.crm_contacts
  add column if not exists attribs jsonb not null default '{}'::jsonb check (jsonb_typeof(attribs) = 'object'),
  add column if not exists company text,
  add column if not exists tags text[] not null default '{}';

-- task reminders are a notification kind
do $$
declare c text;
begin
  for c in select conname from pg_constraint where conrelid = 'public.notifications'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%kind%' loop
    execute format('alter table public.notifications drop constraint %I', c);
  end loop;
end $$;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('comment', 'like', 'post', 'join', 'moderation', 'invite', 'task', 'quote'));

/* ---------------------------------------------------------------- custom fields */

create table if not exists public.crm_field_defs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null check (key ~ '^[a-z][a-z0-9_]{1,30}$'),
  label text not null check (length(btrim(label)) between 1 and 60),
  field_type text not null check (field_type in ('text', 'number', 'date', 'select', 'boolean')),
  options text[] not null default '{}',
  ordinal int not null default 0,
  created_at timestamptz not null default now(),
  unique (account_id, key),
  check (field_type <> 'select' or cardinality(options) between 1 and 30)
);

create or replace function public.crm_validate_attribs() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text; v jsonb; d crm_field_defs;
begin
  if new.account_id is null then return new; end if;
  for k, v in select * from jsonb_each(new.attribs) loop
    select * into d from crm_field_defs where account_id = new.account_id and key = k;
    if d.id is null then raise exception 'unknown field "%" — define it under CUSTOM FIELDS first', k using errcode = '23514'; end if;
    continue when v = 'null'::jsonb;
    if d.field_type = 'number' and jsonb_typeof(v) <> 'number' then raise exception '% must be a number', d.label using errcode = '23514'; end if;
    if d.field_type = 'boolean' and jsonb_typeof(v) <> 'boolean' then raise exception '% must be yes or no', d.label using errcode = '23514'; end if;
    if d.field_type in ('text', 'date', 'select') and jsonb_typeof(v) <> 'string' then raise exception '% must be text', d.label using errcode = '23514'; end if;
    if d.field_type = 'date' and (v #>> '{}') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception '% must be a date (YYYY-MM-DD)', d.label using errcode = '23514'; end if;
    if d.field_type = 'select' and not (v #>> '{}') = any (d.options) then raise exception '% must be one of: %', d.label, array_to_string(d.options, ', ') using errcode = '23514'; end if;
    if d.field_type = 'text' and length(v #>> '{}') > 500 then raise exception '% is too long', d.label using errcode = '23514'; end if;
  end loop;
  return new;
end $$;
-- runs after tenant_stamp (alphabetical: "tenant_stamp" < "zz_crm_attribs")
drop trigger if exists zz_crm_attribs on public.crm_contacts;
create trigger zz_crm_attribs before insert or update of attribs on public.crm_contacts for each row execute function public.crm_validate_attribs();

/* ---------------------------------------------------------------- tasks */

create table if not exists public.crm_tasks (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contact_id uuid references public.crm_contacts (id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 200),
  due_at timestamptz not null,
  remind_at timestamptz,
  reminded_at timestamptz,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  check (remind_at is null or remind_at <= due_at)
);
create index if not exists crm_tasks_due on public.crm_tasks (account_id, due_at) where done_at is null;

-- Due reminders → notifications (cron, every 5 minutes, alongside automation_tick).
create or replace function public.crm_reminder_sweep() returns int
language plpgsql security definer set search_path = public as $$
declare t record; n int := 0;
begin
  for t in select k.*, c.name contact_name from crm_tasks k left join crm_contacts c on c.id = k.contact_id
            where k.done_at is null and k.reminded_at is null and coalesce(k.remind_at, k.due_at) <= now()
            order by k.due_at limit 500 for update of k skip locked loop
    perform public.notify(t.account_id, 'task', 'Task due ' || to_char(t.due_at at time zone 'UTC', 'DD Mon HH24:MI') || ' UTC: ' || t.title,
                          coalesce('Contact: ' || t.contact_name, ''), '/app/biz?tier=shop&tool=customer-feed');
    update crm_tasks set reminded_at = now() where id = t.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.crm_reminder_sweep() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'crm_reminders';
    perform cron.schedule('crm_reminders', '*/5 * * * *', 'select public.crm_reminder_sweep()');
  end if;
end $$;

/* ---------------------------------------------------------------- quotes */

create table if not exists public.crm_quotes (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contact_id uuid not null references public.crm_contacts (id) on delete cascade,
  quote_no int not null,
  lines jsonb not null,
  price_list_id uuid references public.price_lists (id) on delete set null,
  discount_pct numeric(5, 2) not null default 0,
  subtotal numeric(12, 2) not null,
  discount numeric(12, 2) not null,
  total numeric(12, 2) not null,
  status text not null default 'draft' check (status in ('draft', 'sent', 'accepted', 'declined', 'expired')),
  valid_until date not null default (current_date + 14),
  notes text not null default '',
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (account_id, quote_no)
);

-- Price a quote on the server. p_lines: [{menu_item_id, qty}] or [{name, unit_price, qty}].
-- The price list must be the shop's own and active; its min_kg applies to the total quantity.
create or replace function public.crm_quote(p_contact uuid, p_lines jsonb, p_price_list uuid default null, p_notes text default '', p_valid_days int default 14) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c crm_contacts; pl price_lists; l jsonb; mi menu_items; v_lines jsonb := '[]'::jsonb; v_sub numeric := 0; v_qty numeric := 0;
        v_name text; v_unit numeric; v_q numeric; v_pct numeric := 0; v_no int; q crm_quotes;
begin
  if not public.tenant_can('shop:crm') then raise exception 'quotes are part of the CRM (Shop Business)' using errcode = '42501'; end if;
  select * into c from crm_contacts where id = p_contact and account_id = auth.uid();
  if c.id is null then raise exception 'unknown contact'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 or jsonb_array_length(p_lines) > 50 then raise exception '1–50 lines'; end if;
  for l in select * from jsonb_array_elements(p_lines) loop
    v_q := (l ->> 'qty')::numeric;
    if v_q is null or v_q <= 0 then raise exception 'every line needs a positive quantity'; end if;
    if l ? 'menu_item_id' then
      select * into mi from menu_items where id = (l ->> 'menu_item_id')::uuid;
      if mi.id is null then raise exception 'unknown menu item'; end if;
      v_name := mi.name; v_unit := mi.price;
    else
      v_name := btrim(l ->> 'name'); v_unit := (l ->> 'unit_price')::numeric;
      if v_name is null or v_name = '' or v_unit is null or v_unit < 0 then raise exception 'custom lines need a name and a price'; end if;
    end if;
    v_lines := v_lines || jsonb_build_object('name', v_name, 'qty', v_q, 'unit_price', round(v_unit, 2), 'amount', round(v_q * v_unit, 2), 'menu_item_id', l ->> 'menu_item_id');
    v_sub := v_sub + round(v_q * v_unit, 2);
    v_qty := v_qty + v_q;
  end loop;
  if p_price_list is not null then
    select * into pl from price_lists where id = p_price_list and account_id = auth.uid() and active;
    if pl.id is null then raise exception 'that price list is not one of your active lists'; end if;
    if v_qty < pl.min_kg then raise exception '% needs at least % units/kg on the quote (has %)', pl.name, pl.min_kg, v_qty; end if;
    v_pct := pl.discount_pct;
  end if;
  select coalesce(max(quote_no), 1000) + 1 into v_no from crm_quotes where account_id = auth.uid();
  insert into crm_quotes (account_id, contact_id, quote_no, lines, price_list_id, discount_pct, subtotal, discount, total, notes, valid_until)
  values (auth.uid(), c.id, v_no, v_lines, pl.id, v_pct, v_sub, round(v_sub * v_pct / 100, 2), v_sub - round(v_sub * v_pct / 100, 2), coalesce(p_notes, ''),
          current_date + greatest(1, least(coalesce(p_valid_days, 14), 90)))
  returning * into q;
  insert into crm_activities (contact_id, kind, body, account_id) values (c.id, 'note', 'Quote Q' || q.quote_no || ' drafted — ' || to_char(q.total, 'FM999999990.00') || ' USD', auth.uid());
  update crm_contacts set last_activity_at = now() where id = c.id;
  return to_jsonb(q);
end $$;

create or replace function public.crm_send_quote(p_quote uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare q crm_quotes; c crm_contacts; v_body text; l jsonb;
begin
  select * into q from crm_quotes where id = p_quote and account_id = auth.uid() for update;
  if q.id is null then raise exception 'unknown quote'; end if;
  select * into c from crm_contacts where id = q.contact_id;
  if c.email is null then raise exception 'the contact has no email — add one, or print the quote'; end if;
  v_body := 'Quote Q' || q.quote_no || ' from ' || public.sender_name(auth.uid()) || E'\nValid until ' || to_char(q.valid_until, 'DD Mon YYYY') || E'\n\n';
  for l in select * from jsonb_array_elements(q.lines) loop
    v_body := v_body || (l ->> 'qty') || ' × ' || (l ->> 'name') || ' @ ' || (l ->> 'unit_price') || ' = ' || (l ->> 'amount') || E'\n';
  end loop;
  v_body := v_body || E'\nSubtotal ' || to_char(q.subtotal, 'FM999999990.00')
         || case when q.discount > 0 then E'\nWholesale discount ' || q.discount_pct || '% −' || to_char(q.discount, 'FM999999990.00') else '' end
         || E'\nTotal USD ' || to_char(q.total, 'FM999999990.00')
         || case when q.notes <> '' then E'\n\n' || q.notes else '' end
         || E'\n\nReply to this email to accept.';
  insert into email_queue (account_id, kind, to_email, to_name, from_name, subject, body)
  values (auth.uid(), 'notification', lower(c.email), c.name, public.sender_name(auth.uid()), 'Quote Q' || q.quote_no || ' from ' || public.sender_name(auth.uid()), v_body);
  update crm_quotes set status = case when status = 'draft' then 'sent' else status end, sent_at = now() where id = q.id;
  insert into crm_activities (contact_id, kind, body, account_id) values (c.id, 'email', 'Quote Q' || q.quote_no || ' emailed to ' || c.email, auth.uid());
  update crm_contacts set last_activity_at = now() where id = c.id;
  return jsonb_build_object('queued', true, 'to', c.email);
end $$;

/* ---------------------------------------------------------------- purchase history */

create or replace function public.crm_purchase_history(p_contact uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c crm_contacts; v_d text;
begin
  select * into c from crm_contacts where id = p_contact and account_id = auth.uid();
  if c.id is null then raise exception 'unknown contact'; end if;
  v_d := public.phone_digits(c.phone);
  if v_d is null or v_d = '' then return jsonb_build_object('matched', false, 'reason', 'no phone on the contact', 'tickets', '[]'::jsonb); end if;
  return (
    select jsonb_build_object('matched', count(*) > 0, 'visits', count(*), 'spendUsd', coalesce(sum(t.total), 0),
             'avgTicketUsd', coalesce(round(avg(t.total), 2), 0), 'firstAt', min(t.created_at), 'lastAt', max(t.created_at),
             'tickets', coalesce(jsonb_agg(jsonb_build_object('receiptNo', t.receipt_no, 'at', t.created_at, 'total', t.total, 'status', t.status,
                                                               'items', (select string_agg((x ->> 'qty') || '× ' || (x ->> 'name'), ', ') from jsonb_array_elements(t.lines) x))
                                           order by t.created_at desc) filter (where t.id is not null), '[]'::jsonb),
             'favorites', coalesce((select jsonb_agg(f) from (
                 select x ->> 'name' "name", sum((x ->> 'qty')::numeric) qty from pos_tickets t2, jsonb_array_elements(t2.lines) x
                  where t2.account_id = auth.uid() and t2.status <> 'void' and public.phone_digits(t2.customer_phone) = v_d
                  group by 1 order by 2 desc limit 3) f), '[]'::jsonb))
      from pos_tickets t
     where t.account_id = auth.uid() and t.status <> 'void' and public.phone_digits(t.customer_phone) = v_d);
end $$;

/* ---------------------------------------------------------------- tenancy */

-- shops on the CRM plan keep their own wholesale price lists (roasters via the catalog tool)
drop policy if exists price_lists_insert on public.price_lists;
create policy price_lists_insert on public.price_lists for insert to authenticated
  with check (account_id = auth.uid() and (public.tenant_can('tool:menu-builder') or public.tenant_can('shop:crm')));

alter table public.crm_field_defs enable row level security;
alter table public.crm_tasks enable row level security;
alter table public.crm_quotes enable row level security;
grant select, insert, update, delete on public.crm_field_defs, public.crm_tasks to authenticated;
grant select, update on public.crm_quotes to authenticated;

drop policy if exists crm_field_defs_own on public.crm_field_defs;
create policy crm_field_defs_own on public.crm_field_defs for all to authenticated
  using (account_id = auth.uid()) with check (account_id = auth.uid() and public.tenant_can('shop:crm'));
drop policy if exists crm_tasks_own on public.crm_tasks;
create policy crm_tasks_own on public.crm_tasks for all to authenticated
  using (account_id = auth.uid())
  with check (account_id = auth.uid() and public.tenant_can('shop:crm')
              and (contact_id is null or exists (select 1 from crm_contacts c where c.id = contact_id and c.account_id = auth.uid())));
-- quotes are created by crm_quote (server prices); the owner may only move their status
drop policy if exists crm_quotes_read on public.crm_quotes;
create policy crm_quotes_read on public.crm_quotes for select to authenticated using (account_id = auth.uid());
drop policy if exists crm_quotes_status on public.crm_quotes;
create policy crm_quotes_status on public.crm_quotes for update to authenticated using (account_id = auth.uid()) with check (account_id = auth.uid());

create or replace function public.crm_quote_guard() returns trigger
language plpgsql as $$
begin
  if (new.lines, new.subtotal, new.discount, new.total, new.discount_pct, new.quote_no, new.contact_id, new.account_id)
     is distinct from (old.lines, old.subtotal, old.discount, old.total, old.discount_pct, old.quote_no, old.contact_id, old.account_id) then
    raise exception 'a quote''s lines and prices are fixed — draft a new quote' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists crm_quote_guard on public.crm_quotes;
create trigger crm_quote_guard before update on public.crm_quotes for each row execute function public.crm_quote_guard();

revoke all on function public.crm_quote(uuid, jsonb, uuid, text, int), public.crm_send_quote(uuid), public.crm_purchase_history(uuid) from public, anon;
grant execute on function public.crm_quote(uuid, jsonb, uuid, text, int), public.crm_send_quote(uuid), public.crm_purchase_history(uuid) to authenticated;

commit;

notify pgrst, 'reload schema';
