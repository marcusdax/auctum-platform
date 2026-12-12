-- Sales Funnel Phase 2: AUCTUM platform referrals (partner links + plan-credit rewards) and the funnel event
-- ledger, with server-side enforcement of funnel:* features. Additive and idempotent: new tables, functions and
-- one trigger on billing_subscriptions; nothing existing is altered or dropped.
--
--   enroll    partner_enroll()            member with funnel:referral gets a code  → /?via=CODE
--   attribute partner_attribute(code)     the new member's browser carried the code; once per member, never self
--   qualify   trigger on billing_invoices (mirrored by stripe-webhook from invoice.paid): the referral qualifies on
--             the referred account's SECOND paid (amount > 0) invoice
--   credit    one month of the referred plan: billing_plans.amount_cents x subscription quantity (shop plans are per
--             location), capped at $399 per referral and 12 credited referrals per partner per calendar year
--             (approved program terms, stored in partner_program_settings). Credits are a ledger (partner_credits);
--             applying them to Stripe invoices is a later step.
--   discount  the referred account gets 15% off its first month: create-checkout-session attaches a once-duration
--             Stripe coupon and records it on partner_referrals.
begin;

/* ------------------------------------------------------------- settings */
create table if not exists public.partner_program_settings (
  id boolean primary key default true check (id),
  reward_mode text not null default 'one_month_plan' check (reward_mode in ('one_month_plan', 'fixed')),
  reward_credit_cents integer check (reward_credit_cents is null or reward_credit_cents > 0), -- only for reward_mode = 'fixed'
  reward_cap_cents integer check (reward_cap_cents is null or reward_cap_cents > 0),
  max_credited_per_year integer check (max_credited_per_year is null or max_credited_per_year > 0),
  qualify_after_paid_invoices integer not null default 2 check (qualify_after_paid_invoices between 1 and 12),
  referee_discount_pct integer check (referee_discount_pct is null or referee_discount_pct between 1 and 100),
  referee_discount_months integer not null default 1 check (referee_discount_months between 1 and 12),
  stripe_coupon_id text, -- once-duration coupon for the referee discount; created by create-checkout-session if NULL
  updated_at timestamptz not null default now()
);
-- Approved program terms (Marcus, 2026-10-24): one month of plan price, $399 cap, 12 per partner per calendar year,
-- qualify on the 2nd paid invoice, 15% off the referred account's first month.
insert into public.partner_program_settings (id, reward_mode, reward_cap_cents, max_credited_per_year, qualify_after_paid_invoices, referee_discount_pct, referee_discount_months)
values (true, 'one_month_plan', 39900, 12, 2, 15, 1) on conflict (id) do nothing;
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
  quantity integer,
  landing_path text,
  paid_invoices integer not null default 0,
  referee_discount_pct integer,          -- discount granted at checkout (recorded, not inferred)
  referee_discount_at timestamptz,
  stripe_coupon_id text,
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
  status text not null default 'credited' check (status in ('credited', 'reversed')),
  reviewed_by uuid references auth.users (id),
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
    'credit_cents', (select coalesce(sum(amount_cents), 0) from partner_credits where user_id = auth.uid() and status = 'credited'),
    'credited_this_year', (select count(*) from partner_credits where user_id = auth.uid() and status = 'credited'
                             and created_at >= date_trunc('year', now())),
    'terms', (select jsonb_build_object('reward_mode', reward_mode, 'reward_credit_cents', reward_credit_cents,
                'reward_cap_cents', reward_cap_cents, 'max_credited_per_year', max_credited_per_year,
                'qualify_after_paid_invoices', qualify_after_paid_invoices,
                'referee_discount_pct', referee_discount_pct, 'referee_discount_months', referee_discount_months)
              from partner_program_settings where id)
  ) where auth.uid() is not null;
$$;

grant execute on function public.partner_enroll() to authenticated;
grant execute on function public.partner_attribute(text, text) to authenticated;
grant execute on function public.partner_summary() to authenticated;

/* ------------------------------------------------------------- paid-invoice mirror (service role only) */
create table if not exists public.billing_invoices (
  id text primary key, -- Stripe invoice id
  user_id uuid not null references auth.users (id) on delete cascade,
  subscription_id text,
  plan_code text references public.billing_plans (code),
  quantity integer not null default 1,
  amount_paid_cents integer not null default 0,
  paid_at timestamptz not null default now()
);
create index if not exists billing_invoices_user on public.billing_invoices (user_id, paid_at);
alter table public.billing_invoices enable row level security;
drop policy if exists billing_invoices_own on public.billing_invoices;
create policy billing_invoices_own on public.billing_invoices for select to authenticated using (user_id = auth.uid());

/* ------------------------------------------------------------- reward math (pure, testable in SQL) */
-- one month of the plan x quantity, capped; NULL when the yearly cap is reached or nothing is configured.
create or replace function public.partner_reward_cents(p_plan_cents integer, p_quantity integer, p_credited_this_year integer)
returns integer language sql stable set search_path = public as $$
  select case
    when s.max_credited_per_year is not null and p_credited_this_year >= s.max_credited_per_year then null
    when s.reward_mode = 'fixed' then s.reward_credit_cents
    when coalesce(p_plan_cents, 0) <= 0 then null
    else least(p_plan_cents * greatest(coalesce(p_quantity, 1), 1), coalesce(s.reward_cap_cents, 2147483647))
  end
  from public.partner_program_settings s where s.id;
$$;

/* ------------------------------------------------------------- qualify on the Nth paid invoice */
create or replace function public.partner_qualify() returns trigger
language plpgsql security definer set search_path = public as $$
declare r partner_referrals; st partner_program_settings; v_paid integer; v_plan integer; v_year integer; v_amount integer;
begin
  if coalesce(new.amount_paid_cents, 0) <= 0 then return new; end if;
  select * into r from partner_referrals where referee_user_id = new.user_id and status = 'pending' for update;
  if r.id is null then return new; end if;
  select * into st from partner_program_settings where id;
  select count(*) into v_paid from billing_invoices where user_id = new.user_id and amount_paid_cents > 0;
  update partner_referrals set paid_invoices = v_paid, plan_code = coalesce(new.plan_code, plan_code), quantity = new.quantity where id = r.id;
  if v_paid < coalesce(st.qualify_after_paid_invoices, 2) then return new; end if;
  update partner_referrals set status = 'qualified', qualified_at = now() where id = r.id;
  insert into funnel_events (account_id, stage, source, ref) values (r.partner_user_id, 'referral', 'partner_qualified', new.plan_code);
  select amount_cents into v_plan from billing_plans where code = new.plan_code;
  select count(*) into v_year from partner_credits where user_id = r.partner_user_id and status = 'credited'
    and created_at >= date_trunc('year', now());
  v_amount := public.partner_reward_cents(v_plan, new.quantity, v_year);
  if v_amount is not null and v_amount > 0 then
    insert into partner_credits (user_id, referral_id, amount_cents, note)
    values (r.partner_user_id, r.id, v_amount, 'referral qualified: ' || coalesce(new.plan_code, '?') || ' x' || new.quantity)
    on conflict (referral_id) do nothing;
  end if;
  return new;
end $$;
drop trigger if exists partner_qualify on public.billing_invoices;
create trigger partner_qualify after insert on public.billing_invoices
  for each row execute function public.partner_qualify();

-- service role (create-checkout-session) records the referee discount it attached
create or replace function public.partner_record_discount(p_user uuid, p_pct integer, p_coupon text) returns void
language sql security definer set search_path = public as $$
  update partner_referrals set referee_discount_pct = p_pct, referee_discount_at = now(), stripe_coupon_id = p_coupon
  where referee_user_id = p_user and status = 'pending' and referee_discount_at is null;
$$;
revoke execute on function public.partner_record_discount(uuid, integer, text) from public, anon, authenticated;

commit;
