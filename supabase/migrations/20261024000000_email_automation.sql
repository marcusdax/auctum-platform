-- Real email (listmonk pattern) and a running automation engine (Mautic pattern).
-- OSS embedding status, priorities 2 and 3.
--
-- Mail flow:  campaign / opt-in / automation step  →  email_queue (rendered here, in SQL)
--             → email-worker Edge Function (provider: Resend, Postmark, or "log" in development)
--             → email-link Edge Function (signed confirm / unsubscribe / open pixel / click redirect)
-- Automations: real events (opt-in confirmed, first visit from a loyalty stamp, 30-day lapse)
--             start runs; automation_tick() (pg_cron, every 5 minutes) advances send / wait /
--             condition / points steps and persists lead points.

begin;

/* ================================================================ columns */

alter table public.subscribers
  add column if not exists confirm_sent_at timestamptz,
  add column if not exists confirmed_at timestamptz,
  add column if not exists unsubscribed_at timestamptz;

alter table public.campaign_deliveries drop constraint if exists campaign_deliveries_status_check;
alter table public.campaign_deliveries
  add constraint campaign_deliveries_status_check check (status in ('queued', 'exported', 'sent', 'failed', 'suppressed')),
  add column if not exists sent_at timestamptz;

/* ================================================================ tables */

create table if not exists public.email_queue (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references auth.users (id) on delete cascade,
  kind text not null check (kind in ('optin', 'campaign', 'automation', 'receipt', 'notification')),
  to_email text not null,
  to_name text not null default '',
  from_name text not null default 'Auctum',
  subject text not null,
  body text not null,
  subscriber_id uuid references public.subscribers (id) on delete cascade,
  campaign_id uuid references public.campaigns (id) on delete set null,
  delivery_id uuid references public.campaign_deliveries (id) on delete set null,
  run_id uuid,
  status text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'failed', 'suppressed')),
  attempts int not null default 0,
  last_error text,
  provider text,
  provider_message_id text,
  send_after timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  opened_at timestamptz,
  clicked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists email_queue_due on public.email_queue (status, send_after);
create index if not exists email_queue_account on public.email_queue (account_id, created_at desc);

create table if not exists public.automation_runs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references auth.users (id) on delete cascade,
  automation_id uuid not null references public.automations (id) on delete cascade,
  subscriber_id uuid not null references public.subscribers (id) on delete cascade,
  entry_key text not null default 'once',
  step int not null default 0,
  status text not null default 'active' check (status in ('active', 'waiting', 'done', 'exited')),
  due_at timestamptz not null default now(),
  log jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (automation_id, subscriber_id, entry_key)
);
create index if not exists automation_runs_due on public.automation_runs (status, due_at);

create table if not exists public.contact_points (
  subscriber_id uuid primary key references public.subscribers (id) on delete cascade,
  account_id uuid references auth.users (id) on delete cascade,
  points int not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.point_events (
  id bigint generated always as identity primary key,
  account_id uuid references auth.users (id) on delete cascade,
  subscriber_id uuid not null references public.subscribers (id) on delete cascade,
  event text not null,
  delta int not null,
  source text not null default '',
  dedupe_key text unique,
  created_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['email_queue', 'automation_runs', 'contact_points', 'point_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select on table public.%I to authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_own', t);
    execute format('create policy %I on public.%I for select to authenticated using (account_id = auth.uid())', t || '_own', t);
  end loop;
end $$;

/* ================================================================ rendering + segments (twins of ShopMarketing.tsx) */

-- listmonk-style merge tags: {{ .Subscriber.name }} · {{ .Subscriber.email }} · {{ .Subscriber.attribs.key }}
create or replace function public.render_merge(tpl text, p_name text, p_email text, p_attribs jsonb, out rendered text, out unknown text[])
language plpgsql immutable as $$
declare raw text; m text[];
begin
  rendered := tpl;
  unknown := '{}';
  for raw in select distinct (regexp_matches(tpl, '\{\{[^}]*\}\}', 'g'))[1] loop
    m := regexp_match(raw, '^\{\{\s*\.Subscriber\.(name|email|attribs\.([a-zA-Z0-9_]+))\s*\}\}$');
    if m is null then
      unknown := unknown || raw;
    elsif m[1] = 'name' then
      rendered := replace(rendered, raw, coalesce(p_name, ''));
    elsif m[1] = 'email' then
      rendered := replace(rendered, raw, coalesce(p_email, ''));
    elsif p_attribs ? m[2] then
      rendered := replace(rendered, raw, coalesce(p_attribs ->> m[2], ''));
    else
      unknown := unknown || raw;
      rendered := replace(rendered, raw, '');
    end if;
  end loop;
end $$;

create or replace function public.attr_num(p jsonb, k text) returns numeric
language sql immutable as $$
  select case when (p ->> k) ~ '^-?[0-9]+(\.[0-9]+)?$' then (p ->> k)::numeric else 0 end;
$$;

-- RFM label: R from recency of attribs.last_visit (or created_at), F from visits, M from spend.
create or replace function public.subscriber_rfm(s public.subscribers) returns text
language plpgsql stable as $$
declare v_last timestamptz; v_days int; r int; f int; m int; v numeric := public.attr_num(s.attribs, 'visits'); sp numeric := public.attr_num(s.attribs, 'spend');
begin
  begin
    v_last := coalesce((s.attribs ->> 'last_visit')::timestamptz, s.created_at);
  exception when others then
    v_last := s.created_at;
  end;
  v_days := floor(extract(epoch from (now() - v_last)) / 86400);
  r := case when v_days <= 14 then 3 when v_days <= 45 then 2 else 1 end;
  f := case when v >= 10 then 3 when v >= 4 then 2 else 1 end;
  m := case when sp >= 150 then 3 when sp >= 40 then 2 else 1 end;
  if v <= 1 then return 'new'; end if;
  if r = 3 and f >= 2 and m >= 2 then return 'champions'; end if;
  if r = 1 and f >= 2 then return 'at_risk'; end if;
  if f >= 2 then return 'loyal'; end if;
  return 'steady';
end $$;

create or replace function public.subscriber_recency_days(s public.subscribers) returns int
language plpgsql stable as $$
declare v_last timestamptz;
begin
  begin v_last := coalesce((s.attribs ->> 'last_visit')::timestamptz, s.created_at);
  exception when others then v_last := s.created_at; end;
  return floor(extract(epoch from (now() - v_last)) / 86400);
end $$;

create or replace function public.subscriber_in_segment(s public.subscribers, seg text) returns boolean
language sql stable as $$
  select case
    when seg = 'all' then true
    when s.status <> 'confirmed' then false
    when seg = 'confirmed' then true
    when seg like 'rfm:%' then public.subscriber_rfm(s) = substr(seg, 5)
    else false end;
$$;

create or replace function public.sender_name(p_account uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(a.business_name, ''), nullif(a.display_name, ''), 'Auctum member') from accounts a where a.user_id = p_account
  union all select 'Auctum' limit 1;
$$;

/* ================================================================ points */

create or replace function public.award_points(p_account uuid, p_subscriber uuid, p_event text, p_source text, p_dedupe text default null, p_delta int default null)
returns int language plpgsql security definer set search_path = public as $$
declare v_delta int; v_rows int;
begin
  -- the shop's own rule wins; otherwise the shared default rule
  v_delta := coalesce(p_delta, (select points from score_rules where event = p_event and (account_id = p_account or account_id is null) order by (account_id is null) limit 1), 0);
  if v_delta = 0 then return 0; end if;
  insert into point_events (account_id, subscriber_id, event, delta, source, dedupe_key)
  values (p_account, p_subscriber, p_event, v_delta, coalesce(p_source, ''), p_dedupe)
  on conflict (dedupe_key) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then return 0; end if;
  insert into contact_points (subscriber_id, account_id, points) values (p_subscriber, p_account, v_delta)
  on conflict (subscriber_id) do update set points = contact_points.points + excluded.points, updated_at = now();
  return v_delta;
end $$;

/* ================================================================ campaigns */

create or replace function public.enqueue_campaign(p_campaign uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c campaigns; s subscribers; subj record; bod record; v_del uuid; v_n int := 0; v_skip int := 0; v_unknown text[] := '{}';
        v_from text; v_trusted boolean := session_user = 'postgres' or coalesce(auth.role(), '') = 'service_role';
begin
  select * into c from campaigns where id = p_campaign for update;
  if c.id is null then raise exception 'unknown campaign'; end if;
  if not v_trusted and not (c.account_id = auth.uid() and public.tenant_can('shop:campaigns')) then
    raise exception 'only the campaign owner on a Shop Business plan can send it' using errcode = '42501';
  end if;
  if c.status = 'sent' then return jsonb_build_object('status', 'sent', 'queued', 0, 'duplicate', true); end if;
  if c.send_at is not null and c.send_at > now() and not v_trusted then
    update campaigns set status = 'scheduled' where id = c.id;
    return jsonb_build_object('status', 'scheduled', 'sendAt', c.send_at, 'queued', 0);
  end if;
  -- refuse before queuing anything if a merge tag cannot be resolved for some recipient
  for s in select * from subscribers where account_id is not distinct from c.account_id and public.subscriber_in_segment(subscribers, c.segment) and status = 'confirmed' loop
    v_unknown := v_unknown || (public.render_merge(c.subject || ' ' || c.body, s.name, s.email, s.attribs)).unknown;
  end loop;
  if array_length(v_unknown, 1) > 0 then
    raise exception 'unknown merge tags: %', array_to_string(array(select distinct unnest(v_unknown)), ' ') using errcode = '22023';
  end if;
  v_from := public.sender_name(c.account_id);
  for s in select * from subscribers where account_id is not distinct from c.account_id and public.subscriber_in_segment(subscribers, c.segment) and status = 'confirmed' loop
    insert into campaign_deliveries (campaign_id, subscriber_id, status, account_id)
    values (c.id, s.id, 'queued', c.account_id)
    on conflict (campaign_id, subscriber_id) do nothing
    returning id into v_del;
    if v_del is null then v_skip := v_skip + 1; continue; end if;
    subj := public.render_merge(c.subject, s.name, s.email, s.attribs);
    bod := public.render_merge(c.body, s.name, s.email, s.attribs);
    insert into email_queue (account_id, kind, to_email, to_name, from_name, subject, body, subscriber_id, campaign_id, delivery_id)
    values (c.account_id, 'campaign', s.email, s.name, v_from, subj.rendered, bod.rendered, s.id, c.id, v_del);
    v_n := v_n + 1;
  end loop;
  update campaigns set status = 'sent', send_at = coalesce(least(send_at, now()), now()), sent_count = sent_count + v_n where id = c.id;
  return jsonb_build_object('status', 'sent', 'queued', v_n, 'skipped', v_skip);
end $$;

create or replace function public.enqueue_due_campaigns() returns int
language plpgsql security definer set search_path = public as $$
declare c record; v_n int := 0;
begin
  for c in select id from campaigns where status = 'scheduled' and send_at <= now() loop
    perform public.enqueue_campaign(c.id);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

/* ================================================================ opt-in */

create or replace function public.queue_optin(p_subscriber uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s subscribers; v_from text;
begin
  select * into s from subscribers where id = p_subscriber;
  if s.id is null or s.status <> 'unconfirmed' then return; end if;
  v_from := public.sender_name(s.account_id);
  insert into email_queue (account_id, kind, to_email, to_name, from_name, subject, body, subscriber_id)
  values (s.account_id, 'optin', s.email, s.name, v_from,
          'Please confirm your subscription to ' || v_from,
          'Hi ' || s.name || E',\n\nYou (or someone using this address) asked to hear from ' || v_from ||
          E' on Auctum. Confirm with the button below and you will get their updates; ignore this email and you will hear nothing more.\n\n[[CONFIRM]]',
          s.id);
  update subscribers set confirm_sent_at = now() where id = s.id;
end $$;

-- the owner can re-send a confirmation request (at most once an hour)
create or replace function public.resend_optin(p_subscriber uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s subscribers;
begin
  select * into s from subscribers where id = p_subscriber;
  if s.id is null or s.account_id is distinct from auth.uid() or not public.tenant_can('shop:campaigns') then
    raise exception 'not your subscriber' using errcode = '42501';
  end if;
  if s.status <> 'unconfirmed' then return jsonb_build_object('queued', false, 'reason', s.status); end if;
  if s.confirm_sent_at > now() - interval '1 hour' then return jsonb_build_object('queued', false, 'reason', 'sent within the last hour'); end if;
  perform public.queue_optin(s.id);
  return jsonb_build_object('queued', true);
end $$;

/* ================================================================ automations */

create or replace function public.start_runs(p_account uuid, p_subscriber uuid, p_trigger text, p_entry text default 'once')
returns int language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  insert into automation_runs (account_id, automation_id, subscriber_id, entry_key, due_at)
  select a.account_id, a.id, p_subscriber, p_entry, now()
    from automations a
   where a.active and a.trigger = p_trigger and a.account_id is not distinct from p_account
  on conflict (automation_id, subscriber_id, entry_key) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Real events on a subscriber: opt-in confirmed, first visit.
create or replace function public.subscriber_events() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_old numeric := 0; v_new numeric := public.attr_num(new.attribs, 'visits');
begin
  if tg_op = 'UPDATE' then v_old := public.attr_num(old.attribs, 'visits'); end if;
  if new.status = 'confirmed' and (tg_op = 'INSERT' or old.status <> 'confirmed') then
    perform public.start_runs(new.account_id, new.id, 'subscribed');
    if v_new = 1 then perform public.start_runs(new.account_id, new.id, 'first_visit'); end if;
  elsif new.status = 'confirmed' and v_old < 1 and v_new >= 1 then
    perform public.start_runs(new.account_id, new.id, 'first_visit');
  end if;
  if tg_op = 'INSERT' and new.status = 'unconfirmed' then
    perform public.queue_optin(new.id);
  end if;
  return new;
end $$;

drop trigger if exists subscriber_events on public.subscribers;
create trigger subscriber_events after insert or update on public.subscribers
  for each row execute function public.subscriber_events();

-- A loyalty stamp is a visit: the subscriber with that phone (attribs.phone) gains it.
create or replace function public.stamp_is_visit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_card loyalty_cards; s subscribers;
begin
  if new.delta <= 0 then return new; end if;
  select * into v_card from loyalty_cards where id = new.card_id;
  for s in select * from subscribers
            where account_id is not distinct from v_card.account_id
              and regexp_replace(coalesce(attribs ->> 'phone', ''), '\D', '', 'g') = regexp_replace(v_card.phone, '\D', '', 'g')
              and coalesce(attribs ->> 'phone', '') <> '' loop
    update subscribers
       set attribs = attribs || jsonb_build_object('visits', public.attr_num(attribs, 'visits') + 1, 'last_visit', to_char(now(), 'YYYY-MM-DD'))
     where id = s.id;
    perform public.award_points(s.account_id, s.id, 'visit', 'stamp', 'visit:' || new.id);
  end loop;
  return new;
end $$;

drop trigger if exists stamp_is_visit on public.stamp_events;
create trigger stamp_is_visit after insert on public.stamp_events
  for each row execute function public.stamp_is_visit();

create or replace function public.automation_tick(p_account uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r automation_runs; a automations; s subscribers; c campaigns; n jsonb; k int; v_val numeric; v_pass boolean;
        v_runs int := 0; v_sent int := 0; v_due int := 0; v_lapsed int := 0; v_log jsonb; subj record; bod record;
begin
  if p_account is null then
    v_due := public.enqueue_due_campaigns();
    -- 30-day lapse: one entry per lapse episode (keyed by the last visit)
    for s in select * from subscribers where status = 'confirmed' and public.subscriber_recency_days(subscribers) > 30 loop
      v_lapsed := v_lapsed + public.start_runs(s.account_id, s.id, 'lapsed_30d', 'lapsed:' || coalesce(s.attribs ->> 'last_visit', s.created_at::date::text));
    end loop;
  else
    for s in select * from subscribers where account_id = p_account and status = 'confirmed' and public.subscriber_recency_days(subscribers) > 30 loop
      v_lapsed := v_lapsed + public.start_runs(s.account_id, s.id, 'lapsed_30d', 'lapsed:' || coalesce(s.attribs ->> 'last_visit', s.created_at::date::text));
    end loop;
  end if;

  for r in select * from automation_runs
            where status in ('active', 'waiting') and due_at <= now() and (p_account is null or account_id = p_account)
            order by due_at limit 500 for update skip locked loop
    select * into a from automations where id = r.automation_id;
    select * into s from subscribers where id = r.subscriber_id;
    v_log := r.log;
    v_runs := v_runs + 1;
    if not a.active or s.status <> 'confirmed' then
      update automation_runs set status = 'exited', log = v_log || jsonb_build_object('at', now(), 'note', 'automation paused or contact not confirmed'), updated_at = now() where id = r.id;
      continue;
    end if;
    k := r.step;
    loop
      if k >= jsonb_array_length(a.nodes) then
        update automation_runs set status = 'done', step = k, log = v_log, updated_at = now() where id = r.id;
        exit;
      end if;
      n := a.nodes -> k;
      if n ->> 'kind' = 'wait' then
        k := k + 1;
        v_log := v_log || jsonb_build_object('at', now(), 'step', k, 'wait_days', (n ->> 'days')::int);
        update automation_runs set status = 'waiting', step = k, due_at = now() + make_interval(days => greatest((n ->> 'days')::int, 1)), log = v_log, updated_at = now() where id = r.id;
        exit;
      elsif n ->> 'kind' = 'send' then
        select * into c from campaigns where id = (n ->> 'campaign_id')::uuid and account_id is not distinct from a.account_id;
        if c.id is not null then
          subj := public.render_merge(c.subject, s.name, s.email, s.attribs);
          bod := public.render_merge(c.body, s.name, s.email, s.attribs);
          insert into email_queue (account_id, kind, to_email, to_name, from_name, subject, body, subscriber_id, campaign_id, run_id)
          values (a.account_id, 'automation', s.email, s.name, public.sender_name(a.account_id), subj.rendered, bod.rendered, s.id, c.id, r.id);
          v_sent := v_sent + 1;
          v_log := v_log || jsonb_build_object('at', now(), 'step', k + 1, 'sent', c.name);
        else
          v_log := v_log || jsonb_build_object('at', now(), 'step', k + 1, 'note', 'campaign missing — skipped');
        end if;
        k := k + 1;
      elsif n ->> 'kind' = 'points' then
        perform public.award_points(a.account_id, s.id, 'automation', a.name, 'auto:' || r.id || ':' || k, (n ->> 'delta')::int);
        v_log := v_log || jsonb_build_object('at', now(), 'step', k + 1, 'points', (n ->> 'delta')::int);
        k := k + 1;
      elsif n ->> 'kind' = 'condition' then
        v_val := case n ->> 'field'
          when 'visits' then public.attr_num(s.attribs, 'visits')
          when 'spend' then public.attr_num(s.attribs, 'spend')
          when 'points' then coalesce((select points from contact_points where subscriber_id = s.id), 0)
          when 'opened' then (select count(*) from email_queue q where q.subscriber_id = s.id and q.opened_at is not null)
          else 0 end;
        v_pass := case n ->> 'op' when '>=' then v_val >= (n ->> 'value')::numeric else v_val < (n ->> 'value')::numeric end;
        v_log := v_log || jsonb_build_object('at', now(), 'step', k + 1, 'condition', (n ->> 'field') || ' ' || (n ->> 'op') || ' ' || (n ->> 'value'), 'value', v_val, 'pass', v_pass);
        if not v_pass then
          update automation_runs set status = 'exited', step = k + 1, log = v_log, updated_at = now() where id = r.id;
          exit;
        end if;
        k := k + 1;
      else
        k := k + 1;
      end if;
    end loop;
  end loop;
  return jsonb_build_object('runsAdvanced', v_runs, 'emailsQueued', v_sent, 'campaignsReleased', v_due, 'lapsedEntered', v_lapsed);
end $$;

-- the owner can advance their own runs now (the scheduler does it every 5 minutes)
create or replace function public.automation_tick_mine() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.tenant_can('shop:automations') then raise exception 'Shop Business plan required' using errcode = '42501'; end if;
  return public.automation_tick(auth.uid());
end $$;

/* ================================================================ worker + link RPCs (service role only) */

create or replace function public.email_claim_batch(p_limit int default 50) returns setof public.email_queue
language plpgsql security definer set search_path = public as $$
begin
  -- release rows stuck in "sending" (a worker died mid-batch)
  update email_queue set status = 'queued' where status = 'sending' and claimed_at < now() - interval '10 minutes';
  -- never mail someone who has unsubscribed
  update email_queue q set status = 'suppressed', last_error = 'unsubscribed'
    from subscribers s where q.subscriber_id = s.id and q.status = 'queued' and q.kind <> 'optin' and s.status = 'unsubscribed';
  update campaign_deliveries d set status = 'suppressed'
    from email_queue q where q.delivery_id = d.id and q.status = 'suppressed' and d.status = 'queued';
  return query
  update email_queue set status = 'sending', attempts = attempts + 1, claimed_at = now()
   where id in (select id from email_queue where status = 'queued' and send_after <= now() order by created_at limit p_limit for update skip locked)
  returning *;
end $$;

create or replace function public.email_mark(p_id uuid, p_ok boolean, p_provider text, p_message_id text, p_error text) returns void
language plpgsql security definer set search_path = public as $$
declare q email_queue;
begin
  select * into q from email_queue where id = p_id;
  if p_ok then
    update email_queue set status = 'sent', provider = p_provider, provider_message_id = p_message_id, sent_at = now(), last_error = null where id = p_id;
    update campaign_deliveries set status = 'sent', sent_at = now() where id = q.delivery_id;
  elsif q.attempts < 3 then
    update email_queue set status = 'queued', last_error = p_error, provider = p_provider, send_after = now() + make_interval(mins => 5 * q.attempts) where id = p_id;
  else
    update email_queue set status = 'failed', last_error = p_error, provider = p_provider where id = p_id;
    update campaign_deliveries set status = 'failed' where id = q.delivery_id;
  end if;
end $$;

-- open / click from the email-link function; points per the shop's rules, once per message
create or replace function public.email_track(p_kind text, p_queue uuid) returns void
language plpgsql security definer set search_path = public as $$
declare q email_queue;
begin
  select * into q from email_queue where id = p_queue;
  if q.id is null then return; end if;
  if p_kind = 'open' then
    update email_queue set opened_at = coalesce(opened_at, now()) where id = q.id;
    update campaign_deliveries set opened_at = coalesce(opened_at, now()) where id = q.delivery_id;
    if q.subscriber_id is not null then perform public.award_points(q.account_id, q.subscriber_id, 'email_open', q.kind, 'open:' || q.id); end if;
  elsif p_kind = 'click' then
    update email_queue set clicked_at = coalesce(clicked_at, now()), opened_at = coalesce(opened_at, now()) where id = q.id;
    update campaign_deliveries set clicked_at = coalesce(clicked_at, now()), opened_at = coalesce(opened_at, now()) where id = q.delivery_id;
    if q.subscriber_id is not null then perform public.award_points(q.account_id, q.subscriber_id, 'email_click', q.kind, 'click:' || q.id); end if;
  end if;
end $$;

create or replace function public.email_subscriber_status(p_subscriber uuid, p_status text) returns text
language plpgsql security definer set search_path = public as $$
declare s subscribers;
begin
  select * into s from subscribers where id = p_subscriber;
  if s.id is null then return 'unknown'; end if;
  if p_status = 'confirmed' and s.status = 'unconfirmed' then
    update subscribers set status = 'confirmed', confirmed_at = now() where id = s.id;
  elsif p_status = 'unsubscribed' and s.status <> 'unsubscribed' then
    update subscribers set status = 'unsubscribed', unsubscribed_at = now() where id = s.id;
    update email_queue set status = 'suppressed', last_error = 'unsubscribed' where subscriber_id = s.id and status = 'queued';
  end if;
  return (select status from subscribers where id = s.id);
end $$;

/* ================================================================ grants */

revoke all on function public.render_merge(text, text, text, jsonb) from public;
grant execute on function public.render_merge(text, text, text, jsonb) to anon, authenticated;
revoke all on function public.enqueue_campaign(uuid), public.enqueue_due_campaigns(), public.queue_optin(uuid), public.resend_optin(uuid),
  public.start_runs(uuid, uuid, text, text), public.automation_tick(uuid), public.automation_tick_mine(), public.award_points(uuid, uuid, text, text, text, int),
  public.email_claim_batch(int), public.email_mark(uuid, boolean, text, text, text), public.email_track(text, uuid), public.email_subscriber_status(uuid, text)
  from public, anon, authenticated;
grant execute on function public.enqueue_campaign(uuid), public.resend_optin(uuid), public.automation_tick_mine() to authenticated;

commit;

/* ================================================================ schedule */

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.unschedule(jobid) from cron.job where jobname = 'automation_tick';
    perform cron.schedule('automation_tick', '*/5 * * * *', 'select public.automation_tick()');
  end if;
exception when others then
  raise notice 'pg_cron scheduling skipped: %', sqlerrm;
end $$;

-- The email worker is an Edge Function. After storing two Vault secrets
--   select vault.create_secret('https://<project>.supabase.co/functions/v1/email-worker', 'email_worker_url');
--   select vault.create_secret('<service role key>', 'email_worker_key');
-- call  select public.schedule_email_worker();  once to run it every minute (needs pg_net).
create or replace function public.schedule_email_worker() returns text
language plpgsql security definer set search_path = public as $$
begin
  create extension if not exists pg_net;
  perform cron.unschedule(jobid) from cron.job where jobname = 'email_worker';
  perform cron.schedule('email_worker', '* * * * *', $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'email_worker_url'),
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'email_worker_key')),
      body := '{}'::jsonb)
  $job$);
  return 'email_worker scheduled every minute';
end $$;
revoke all on function public.schedule_email_worker() from public, anon, authenticated;

notify pgrst, 'reload schema';

-- what the worker actually sent (kept for the owner's delivery log and for audits)
alter table public.email_queue add column if not exists rendered_html text;
