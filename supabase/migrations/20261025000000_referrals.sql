-- Referral capture and automatic attribution (refref pattern; OSS embedding status, priority 4).
--
--   share link  /scan/<lot>?ref=CODE  → the visitor's browser keeps the code (localStorage + cookie)
--   claim       the new customer enters name + phone on that page → claim_referral() (no login)
--   convert     their first loyalty stamp (or POS sale with their phone) at that shop converts the
--               referral and puts a stamp on the referrer's card — no staff data entry.

begin;

alter table public.referral_events
  add column if not exists source text not null default 'staff' check (source in ('staff', 'link')),
  add column if not exists landing_path text;

-- A customer can be referred once per shop, not once on the whole platform.
alter table public.referral_events drop constraint if exists referral_events_referee_phone_key;

-- Security-definer functions that write on another tenant's behalf set this for one transaction;
-- tenant_stamp() then keeps the account_id they chose. Clients cannot call set_config through the API.
create or replace function public.tenant_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('app.tenant_write', true), '') = 'on' then return new; end if;
  if coalesce(auth.role(), '') <> 'service_role' then
    if tg_op = 'INSERT' then
      new.account_id := auth.uid();
    elsif new.account_id is distinct from old.account_id then
      raise exception 'account_id cannot be changed' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- Phones compare on the national number: the last 9 digits, so "+84 91 222 3333",
-- "0912 223 333" and "091-222-3333" are the same customer.
create or replace function public.phone_digits(p text) returns text
language sql immutable as $$ select right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 9); $$;

-- Public: who sent this link (first name only, never the phone) and for which shop.
create or replace function public.referral_lookup(p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('code', c.code, 'referrer', split_part(c.referrer_name, ' ', 1), 'shop', public.sender_name(c.account_id))
  from referral_codes c where c.code = upper(btrim(p_code));
$$;

-- Public: the new customer claims the referral from the landing page.
create or replace function public.claim_referral(p_code text, p_name text, p_phone text, p_path text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c referral_codes; v_digits text := public.phone_digits(p_phone); v_id uuid;
begin
  select * into c from referral_codes where code = upper(btrim(p_code));
  if c.id is null then return jsonb_build_object('status', 'unknown_code'); end if;
  if length(v_digits) < 7 or length(btrim(coalesce(p_name, ''))) < 2 then return jsonb_build_object('status', 'invalid'); end if;
  if public.phone_digits(c.referrer_phone) = v_digits then return jsonb_build_object('status', 'self'); end if;
  if exists (select 1 from referral_events e join referral_codes rc on rc.id = e.code_id
              where rc.account_id is not distinct from c.account_id and public.phone_digits(e.referee_phone) = v_digits) then
    return jsonb_build_object('status', 'already_referred');
  end if;
  if exists (select 1 from loyalty_cards l where l.account_id is not distinct from c.account_id and public.phone_digits(l.phone) = v_digits)
     or exists (select 1 from referral_codes r where r.account_id is not distinct from c.account_id and public.phone_digits(r.referrer_phone) = v_digits) then
    return jsonb_build_object('status', 'existing_customer');
  end if;
  perform set_config('app.tenant_write', 'on', true);
  insert into referral_events (code_id, referee_name, referee_phone, account_id, source, landing_path)
  values (c.id, btrim(p_name), btrim(p_phone), c.account_id, 'link', left(p_path, 200))
  returning id into v_id;
  perform set_config('app.tenant_write', 'off', true);
  return jsonb_build_object('status', 'claimed', 'referrer', split_part(c.referrer_name, ' ', 1), 'shop', public.sender_name(c.account_id));
end $$;

-- Conversion: a pending referral for this phone at this shop pays the referrer one stamp.
create or replace function public.referral_convert(p_account uuid, p_phone text, p_source text) returns int
language plpgsql security definer set search_path = public as $$
declare e record; v_card loyalty_cards; v_n int := 0;
begin
  for e in select ev.id, c.referrer_name, c.referrer_phone
             from referral_events ev join referral_codes c on c.id = ev.code_id
            where c.account_id is not distinct from p_account and ev.converted_at is null
              and public.phone_digits(ev.referee_phone) = public.phone_digits(p_phone)
            for update of ev loop
    perform set_config('app.tenant_write', 'on', true);
    update referral_events set converted_at = now(), reward_issued = true where id = e.id;
    select * into v_card from loyalty_cards where account_id is not distinct from p_account and public.phone_digits(phone) = public.phone_digits(e.referrer_phone);
    if v_card.id is null then
      insert into loyalty_cards (shop_id, phone, holder, stamps, account_id)
      values (gen_random_uuid(), e.referrer_phone, e.referrer_name, 0, p_account) returning * into v_card;
    end if;
    update loyalty_cards
       set stamps = case when stamps + 1 >= reward_threshold then stamps + 1 - reward_threshold else stamps + 1 end,
           rewards_issued = rewards_issued + case when stamps + 1 >= reward_threshold then 1 else 0 end
     where id = v_card.id;
    insert into stamp_events (card_id, delta, staff, nonce, account_id) values (v_card.id, 1, 'referral', 'ref:' || e.id, p_account)
    on conflict (nonce) do nothing;
    perform set_config('app.tenant_write', 'off', true);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- A stamp is a purchase: convert the customer's pending referral. Referral reward stamps are not visits.
create or replace function public.stamp_is_visit() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_card loyalty_cards; s subscribers;
begin
  if new.delta <= 0 or new.staff = 'referral' then return new; end if;
  select * into v_card from loyalty_cards where id = new.card_id;
  perform public.referral_convert(v_card.account_id, v_card.phone, 'stamp');
  for s in select * from subscribers
            where account_id is not distinct from v_card.account_id
              and public.phone_digits(attribs ->> 'phone') = public.phone_digits(v_card.phone)
              and public.phone_digits(attribs ->> 'phone') <> '' loop
    update subscribers
       set attribs = attribs || jsonb_build_object('visits', public.attr_num(attribs, 'visits') + 1, 'last_visit', to_char(now(), 'YYYY-MM-DD'))
     where id = s.id;
    perform public.award_points(s.account_id, s.id, 'visit', 'stamp', 'visit:' || new.id);
  end loop;
  return new;
end $$;

revoke all on function public.referral_lookup(text), public.claim_referral(text, text, text, text), public.referral_convert(uuid, text, text) from public;
grant execute on function public.referral_lookup(text), public.claim_referral(text, text, text, text) to anon, authenticated;

commit;

notify pgrst, 'reload schema';
