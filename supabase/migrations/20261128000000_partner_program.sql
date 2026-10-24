-- Sales Funnel Phase 2: AUCTUM platform referrals (partner links + plan-credit rewards) and the funnel event
-- ledger, with server-side enforcement of funnel:* features. Additive and idempotent: new tables, functions and
-- one trigger on billing_subscriptions; nothing existing is altered or dropped.
--
--   enroll    partner_enroll()            member with funnel:referral gets a code  → /?via=CODE
--   attribute partner_attribute(code)     the new member's browser carried the code; once per member, never self
--   qualify   trigger on billing_subscriptions: first active/trialing→active PAID plan marks the referral qualified
--   credit    only if partner_program_settings.reward_credit_cents is set (NULL by default — no rate is invented);
--             credits are a ledger (partner_credits); applying them to Stripe invoices is a later step.
begin;

/* ------------------------------------------------------------- settings */
create table if not exists public.partner_program_settings (
  id boolean primary key default true check (id),
  reward_credit_cents integer check (reward_credit_cents is null or reward_credit_cents > 0), -- NULL = rewards not configured
  updated_at timestamptz not null default now()
);
insert into public.partner_program_settings (id) values (true) on conflict (id) do nothing;
alter table public.partner_program_settings enable row level security;
drop policy if exists partner_settings_read on public.partner_program_settings;
create policy partner_settings_read on public.partner_program_settings for select to anon, authenticated using (true);

/* ------------------------------------------------------------- partners */
create table if not exists public.partners (
  user_id uuid primary key references auth.users (id) on delete cascade,
  kind text not null default 'platform' check (kind in ('platform', 'creator', 'seller')),
  code text not null unique check (code ~ '^[A-Z0-9]{6,12}$'),
  status text not null default 'active' check (status in ('active', 'paused')),
  created_at timestamptz not null default now()
);
alter table public.partners enable row level security;
drop policy if exists partners_own on public.partners;
create policy partners_own on public.partners for select to authenticated using (user_id = auth.uid());

create table if not exists public.partner_referrals (
  id uuid primary key default gen_random_uuid(),
  partner_user_id uuid not null references public.partners (user_id) on delete cascade,
  referee_user_id uuid not null unique references auth.users (id) on delete cascade, -- a member is referred once
  status text not null default 'pending' check (status in ('pending', 'qualified', 'void')),
  plan_code text,
  landing_path text,
  created_at timestamptz not null default now(),
  qualified_at timestamptz
);
create index if not exists partner_referrals_partner on public.partner_referrals (partner_user_id);
alter table public.partner_referrals enable row level security;
drop policy if exists partner_referrals_own on public.partner_referrals;
create policy partner_referrals_own on public.partner_referrals for select to authenticated using (partner_user_id = auth.uid());

create table if not exists public.partner_credits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  referral_id uuid unique references public.partner_referrals (id) on delete set null,
  amount_cents integer not null check (amount_cents <> 0),
  note text not null default '',
  created_at timestamptz not null default now()
);
alter table public.partner_credits enable row level security;
drop policy if exists partner_credits_own on public.partner_credits;
create policy partner_credits_own on public.partner_credits for select to authenticated using (user_id = auth.uid());

/* ------------------------------------------------------------- funnel ledger */
create table if not exists public.funnel_events (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  stage text not null check (stage in ('attract', 'capture', 'nurture', 'convert', 'retain', 'referral')),
  source text not null check (length(source) between 1 and 60),
  ref text,
  created_at timestamptz not null default now()
);
create index if not exists funnel_events_account on public.funnel_events (account_id, stage, created_at desc);
alter table public.funnel_events enable row level security;
drop policy if exists funnel_events_read on public.funnel_events;
create policy funnel_events_read on public.funnel_events for select to authenticated
  using (account_id = auth.uid() and public.has_feature('funnel:board'));
drop policy if exists funnel_events_write on public.funnel_events;
create policy funnel_events_write on public.funnel_events for insert to authenticated
  with check (account_id = auth.uid() and public.has_feature('funnel:board'));

/* ------------------------------------------------------------- RPCs */
create or replace function public.partner_enroll() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_code text; p partners;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if not public.has_feature('funnel:referral') then raise exception 'your plan does not include referrals' using errcode = '42501'; end if;
  select * into p from partners where user_id = auth.uid();
  if p.user_id is null then
    loop
      v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
      exit when not exists (select 1 from partners where code = v_code);
    end loop;
    insert into partners (user_id, code) values (auth.uid(), v_code) returning * into p;
  end if;
  return jsonb_build_object('code', p.code, 'status', p.status);
end $$;

create or replace function public.partner_attribute(p_code text, p_path text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p partners;
begin
  if auth.uid() is null then return jsonb_build_object('status', 'signed_out'); end if;
  select * into p from partners where code = upper(btrim(coalesce(p_code, ''))) and status = 'active';
  if p.user_id is null then return jsonb_build_object('status', 'unknown_code'); end if;
  if p.user_id = auth.uid() then return jsonb_build_object('status', 'self'); end if;
  if exists (select 1 from partner_referrals where referee_user_id = auth.uid()) then return jsonb_build_object('status', 'already_referred'); end if;
  if exists (select 1 from billing_subscriptions where user_id = auth.uid()) then return jsonb_build_object('status', 'existing_customer'); end if;
  insert into partner_referrals (partner_user_id, referee_user_id, landing_path) values (p.user_id, auth.uid(), left(p_path, 200));
  insert into funnel_events (account_id, stage, source, ref) values (p.user_id, 'referral', 'partner_link', p.code);
  return jsonb_build_object('status', 'attributed');
end $$;

create or replace function public.partner_summary() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'code', (select code from partners where user_id = auth.uid()),
    'pending', (select count(*) from partner_referrals where partner_user_id = auth.uid() and status = 'pending'),
    'qualified', (select count(*) from partner_referrals where partner_user_id = auth.uid() and status = 'qualified'),
    'credit_cents', (select coalesce(sum(amount_cents), 0) from partner_credits where user_id = auth.uid()),
    'reward_credit_cents', (select reward_credit_cents from partner_program_settings where id)
  ) where auth.uid() is not null;
$$;

grant execute on function public.partner_enroll() to authenticated;
grant execute on function public.partner_attribute(text, text) to authenticated;
grant execute on function public.partner_summary() to authenticated;

/* ------------------------------------------------------------- qualify on first paid plan */
create or replace function public.partner_qualify() returns trigger
language plpgsql security definer set search_path = public as $$
declare r partner_referrals; v_amount integer; v_paid boolean;
begin
  if new.status <> 'active' then return new; end if;
  select coalesce(amount_cents, 0) > 0 into v_paid from billing_plans where code = new.plan_code;
  if not coalesce(v_paid, false) then return new; end if;
  select * into r from partner_referrals where referee_user_id = new.user_id and status = 'pending' for update;
  if r.id is null then return new; end if;
  update partner_referrals set status = 'qualified', qualified_at = now(), plan_code = new.plan_code where id = r.id;
  insert into funnel_events (account_id, stage, source, ref) values (r.partner_user_id, 'referral', 'partner_qualified', new.plan_code);
  select reward_credit_cents into v_amount from partner_program_settings where id;
  if v_amount is not null then
    insert into partner_credits (user_id, referral_id, amount_cents, note)
    values (r.partner_user_id, r.id, v_amount, 'referral qualified: ' || new.plan_code) on conflict (referral_id) do nothing;
  end if;
  return new;
end $$;
drop trigger if exists partner_qualify on public.billing_subscriptions;
create trigger partner_qualify after insert or update of status on public.billing_subscriptions
  for each row execute function public.partner_qualify();

commit;
