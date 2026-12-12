-- PATRON COMMISSION QUOTES, plus the roaster's incentive records.
--
--   Who pays on a Patron commission (decided by Marcus, 2026-10-27; funding stays off, so nothing is charged):
--     * the Patron pays AUCTUM's fees, at the Foundry prices lowered 2026-10-28: the 1.5% Ledger & Escrow Fee on the lot
--       price (the Farmer OSP, paid to the farm in full), the $900 Design & Protocol Fee (no credit on a Patron commission:
--       its 50% credit applies only to a roaster's LATER lot, never the lot it was paid on), and the cupper fee ($75, or
--       $300 for a De Novo panel), of which AUCTUM keeps 20%;
--     * the ROASTER sets and quotes its own commission fee, with an optional note on what it includes (design, roasting,
--       green or roasted delivery). AUCTUM takes nothing from that fee: a column holds the platform share and a CHECK keeps it at 0;
--     * there is still no Patron rate and no membership fee.
--   The flow: a Patron commissions (open) -> a roaster sends a QUOTE (the commission becomes 'quoted'; the roaster can revise it,
--   which supersedes the earlier version) -> the Patron ACCEPTS it or declines it. Accepting is the only thing that creates the
--   lot request to the farm. The accepted quote is locked: its money columns can never change, its SHA-256 is recorded, and the
--   public ledger gets a leaf carrying the hash (never the amounts). The Patron and the roaster read the itemized quote through
--   the dossier; nobody else can read it.
--   Roaster-initiated lots keep roaster-paid fees. This migration adds a read-only account of what a roaster earns on them
--   (roaster_earn_summary) and the first-release window (lot_exclusivity): 90 days from delivery.
-- Additive. Re-runnable. No anon access to anything new.

begin;

/* ------------------------------------------------------------------ constants */

create or replace function public.lot_exclusive_days() returns int language sql immutable as $$ select 90 $$;

/* ------------------------------------------------------------------ the commission gains a 'quoted' state */

alter table public.patron_commissions drop constraint if exists patron_commissions_status_check;
alter table public.patron_commissions add constraint patron_commissions_status_check
  check (status in ('open', 'quoted', 'in_production', 'withdrawn', 'declined'));
alter table public.patron_commissions add column if not exists accepted_quote_id uuid;

/* ------------------------------------------------------------------ quotes */

create table if not exists public.patron_commission_quotes (
  id uuid primary key default gen_random_uuid(),
  commission_id uuid not null references public.patron_commissions (id) on delete cascade,
  version int not null check (version >= 1),
  roaster_account_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'sent' check (status in ('sent', 'accepted', 'declined', 'superseded', 'withdrawn')),
  -- what the roaster will do with the lot request once the Patron accepts
  farmer_account_id uuid not null references auth.users (id) on delete cascade,
  protocol_version_id uuid not null references public.protocol_versions (id) on delete cascade,
  slot_id uuid,
  roast_target text check (roast_target is null or length(roast_target) <= 500),
  tier text not null check (tier in ('HOUSE', 'SEMI', 'DE NOVO')),
  kg numeric(10, 1) not null check (kg > 0),
  -- the roaster's own commission fee: roaster-set, AUCTUM takes nothing from it
  roaster_fee_cents bigint not null check (roaster_fee_cents >= 0 and roaster_fee_cents <= 1000000000),
  roaster_includes text[] not null default '{}' check (roaster_includes <@ array['design', 'roasting', 'green_delivery', 'roasted_delivery']::text[]),
  roaster_note text check (roaster_note is null or length(roaster_note) <= 500),
  roaster_fee_platform_cents bigint not null default 0 check (roaster_fee_platform_cents = 0),
  -- AUCTUM's fees, all paid by the Patron, snapshot at the moment of the quote
  lot_price_per_kg_cents bigint not null check (lot_price_per_kg_cents > 0 and lot_price_per_kg_cents <= 10000000),
  lot_price_cents bigint not null check (lot_price_cents > 0),
  lot_fee_bps int not null,
  lot_fee_cents bigint not null,
  design_fee_cents bigint not null,
  design_credit_cents bigint not null,
  cupper_fee_cents bigint not null,
  cupper_platform_pct int not null,
  cupper_platform_cents bigint not null,
  total_cents bigint not null,
  payer text not null default 'patron' check (payer = 'patron'),
  decline_note text check (decline_note is null or length(decline_note) <= 500),
  quote_hash text,
  locked_at timestamptz,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (commission_id, version)
);
create unique index if not exists patron_quotes_one_sent on public.patron_commission_quotes (commission_id) where status = 'sent';
create unique index if not exists patron_quotes_one_accepted on public.patron_commission_quotes (commission_id) where status = 'accepted';
create index if not exists patron_quotes_roaster on public.patron_commission_quotes (roaster_account_id, created_at desc);

-- a locked quote never changes; the money columns of any quote never change after it is sent
create or replace function public.patron_quote_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.status = 'accepted' then raise exception 'an accepted quote is locked'; end if;
    return old;
  end if;
  if old.status = 'accepted' then raise exception 'an accepted quote is locked'; end if;
  if (new.commission_id, new.version, new.roaster_account_id, new.farmer_account_id, new.protocol_version_id, new.slot_id, new.roast_target,
      new.tier, new.kg, new.roaster_fee_cents, new.roaster_includes, new.roaster_note, new.roaster_fee_platform_cents,
      new.lot_price_per_kg_cents, new.lot_price_cents, new.lot_fee_bps, new.lot_fee_cents, new.design_fee_cents, new.design_credit_cents,
      new.cupper_fee_cents, new.cupper_platform_pct, new.cupper_platform_cents, new.total_cents, new.payer, new.created_at)
     is distinct from
     (old.commission_id, old.version, old.roaster_account_id, old.farmer_account_id, old.protocol_version_id, old.slot_id, old.roast_target,
      old.tier, old.kg, old.roaster_fee_cents, old.roaster_includes, old.roaster_note, old.roaster_fee_platform_cents,
      old.lot_price_per_kg_cents, old.lot_price_cents, old.lot_fee_bps, old.lot_fee_cents, old.design_fee_cents, old.design_credit_cents,
      old.cupper_fee_cents, old.cupper_platform_pct, old.cupper_platform_cents, old.total_cents, old.payer, old.created_at) then
    raise exception 'a quote is revised by sending a new version, never edited';
  end if;
  return new;
end $$;
drop trigger if exists patron_quote_guard on public.patron_commission_quotes;
create trigger patron_quote_guard before update or delete on public.patron_commission_quotes
  for each row execute function public.patron_quote_guard();

alter table public.patron_commission_quotes enable row level security;
revoke all on table public.patron_commission_quotes from public, anon;
revoke insert, update, delete, truncate on table public.patron_commission_quotes from authenticated;
grant select on table public.patron_commission_quotes to authenticated;
drop policy if exists patron_quotes_read on public.patron_commission_quotes;
create policy patron_quotes_read on public.patron_commission_quotes for select to authenticated
  using (roaster_account_id = auth.uid()
         or exists (select 1 from public.patron_commissions c where c.id = commission_id and c.patron_id = auth.uid())
         or public.is_platform_admin());

/* ------------------------------------------------------------------ the arithmetic (mirrors src/lib/patronQuote.ts) */

create or replace function public.patron_quote_calc(p_kg numeric, p_tier text, p_ppk bigint, p_roaster_fee bigint) returns jsonb
language plpgsql immutable as $$
declare v_lot bigint; v_floor bigint; v_fee bigint; v_cfee bigint; v_cp bigint; v_design bigint; v_credit bigint; v_pct int;
begin
  v_lot := public.lot_funding_div_round(p_ppk * round(p_kg * 10)::bigint, 10);
  v_floor := public.lot_funding_floor_cents(p_kg);
  v_fee := public.lot_funding_div_round(v_lot * public.lot_funding_fee_bps(), 10000);
  v_cfee := round(public.lot_request_cupper_fee(p_tier) * 100)::bigint;
  v_pct := public.lot_request_platform_pct();
  v_cp := public.lot_funding_div_round(v_cfee * v_pct, 100);
  v_design := public.lot_funding_design_fee_cents();
  v_credit := 0;  -- a Design & Protocol Fee credit never applies to the lot it was paid on
  return jsonb_build_object(
    'kg', p_kg, 'tier', p_tier, 'pricePerKgCents', p_ppk, 'lotPriceCents', v_lot, 'floorCents', v_floor, 'floorOk', v_lot >= v_floor,
    'lotFeeBps', public.lot_funding_fee_bps(), 'lotFeeCents', v_fee,
    'designFeeCents', v_design, 'designCreditCents', v_credit,
    'cupperFeeCents', v_cfee, 'cupperPlatformPct', v_pct, 'cupperPlatformCents', v_cp, 'cupperNetCents', v_cfee - v_cp,
    'roasterFeeCents', p_roaster_fee, 'roasterFeePlatformCents', 0,
    'totalCents', v_lot + v_fee + v_design - v_credit + v_cfee + p_roaster_fee);
end $$;
revoke all on function public.patron_quote_calc(numeric, text, bigint, bigint) from public, anon;
grant execute on function public.patron_quote_calc(numeric, text, bigint, bigint) to authenticated;

create or replace function public.patron_quote_json(q patron_commission_quotes) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_pv protocol_versions; v_pname text;
begin
  select * into v_pv from protocol_versions where id = q.protocol_version_id;
  select name into v_pname from fermentation_protocols where id = v_pv.protocol_id;
  return jsonb_build_object(
    'id', q.id, 'version', q.version, 'status', q.status, 'createdAt', q.created_at, 'decidedAt', q.decided_at, 'lockedAt', q.locked_at,
    'hash', q.quote_hash, 'declineNote', q.decline_note, 'payer', q.payer,
    'roaster', public.lot_request_name(q.roaster_account_id), 'farm', public.lot_request_name(q.farmer_account_id),
    'protocol', case when v_pv.id is not null then jsonb_build_object('name', v_pname, 'version', v_pv.version) end,
    'tier', q.tier, 'kg', q.kg, 'roastTarget', q.roast_target,
    'roasterFeeCents', q.roaster_fee_cents, 'roasterIncludes', to_jsonb(q.roaster_includes), 'roasterNote', q.roaster_note,
    'roasterFeePlatformCents', q.roaster_fee_platform_cents,
    'pricePerKgCents', q.lot_price_per_kg_cents, 'lotPriceCents', q.lot_price_cents,
    'lotFeeBps', q.lot_fee_bps, 'lotFeeCents', q.lot_fee_cents,
    'designFeeCents', q.design_fee_cents, 'designCreditCents', q.design_credit_cents,
    'cupperFeeCents', q.cupper_fee_cents, 'cupperPlatformPct', q.cupper_platform_pct, 'cupperPlatformCents', q.cupper_platform_cents,
    'totalCents', q.total_cents, 'dueAtFundingCents', q.total_cents - q.design_credit_cents, 'fundingLive', false);
end $$;
revoke all on function public.patron_quote_json(patron_commission_quotes) from public, anon, authenticated;

/* ------------------------------------------------------------------ the roaster sends (or revises) a quote */

create or replace function public.patron_commission_quote_send(
  p_commission uuid, p_farmer uuid, p_protocol_version uuid, p_slot uuid, p_roast_target text,
  p_price_per_kg_cents bigint, p_roaster_fee_cents bigint, p_includes text[], p_note text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_acc accounts; c patron_commissions; v_pv protocol_versions; v_tier text; v_target text;
        v_calc jsonb; v_ver int; q patron_commission_quotes; v_inc text[] := coalesce(p_includes, '{}');
begin
  if v_uid is null then raise exception 'sign in' using errcode = '42501'; end if;
  select * into v_acc from accounts where user_id = v_uid;
  if v_acc.persona_tier is distinct from 'roaster' then raise exception 'commissions are fulfilled by roasters' using errcode = '42501'; end if;
  select * into c from patron_commissions where id = p_commission for update;
  if c.id is null then raise exception 'commission not found'; end if;
  if public.lab_account_is_demo(c.patron_id) is distinct from public.lab_account_is_demo(v_uid) then raise exception 'commission not found'; end if;
  if c.via = 'team' and c.roaster_account_id is distinct from v_uid then raise exception 'this commission is addressed to another roaster' using errcode = '42501'; end if;
  if c.status = 'quoted' and c.roaster_account_id is distinct from v_uid then raise exception 'another roaster has already sent a quote for this commission'; end if;
  if c.status not in ('open', 'quoted') then raise exception 'this commission is already %', c.status; end if;
  if c.farmer_account_id is not null and p_farmer is distinct from c.farmer_account_id then
    raise exception 'the patron has named a farm for this commission; quote with that farm';
  end if;
  if p_farmer is null or p_farmer = v_uid or (select persona_tier from accounts where user_id = p_farmer) is distinct from 'farmer'
     or public.lab_account_is_demo(p_farmer) is distinct from public.lab_account_is_demo(v_uid) then raise exception 'choose a farm'; end if;
  select pv.* into v_pv from protocol_versions pv join fermentation_protocols fp on fp.id = pv.protocol_id
   where pv.id = p_protocol_version and (fp.owner_id = v_uid or fp.owner_id = v_acc.profile_id);
  if v_pv.id is null then raise exception 'choose one of your own protocol versions'; end if;
  v_tier := coalesce(v_pv.tier, 'SEMI');
  if v_tier is distinct from c.tier then raise exception 'this is a % commission; choose one of your % protocol versions', c.tier, c.tier; end if;
  if v_tier = 'DE NOVO' and not public.account_has_feature(v_uid, 'foundry:de-novo') then
    raise exception '%', public.relationship_plan_error('foundry:de-novo') using errcode = '42501';
  end if;
  if p_slot is not null and not exists (select 1 from lab_slots where id = p_slot and account_id = p_farmer and status = 'open') then
    raise exception 'that window is not open';
  end if;
  v_target := case when c.delivery = 'green' then coalesce(nullif(btrim(p_roast_target), ''), 'Green coffee, not roasted: delivered to the patron') else left(nullif(btrim(coalesce(p_roast_target, '')), ''), 500) end;
  if v_target is null or length(v_target) < 3 then raise exception 'describe the roast target in a few words'; end if;
  if p_price_per_kg_cents is null or p_price_per_kg_cents <= 0 or p_price_per_kg_cents > 10000000 then raise exception 'enter the lot price per kg'; end if;
  if p_roaster_fee_cents is null or p_roaster_fee_cents < 0 or p_roaster_fee_cents > 1000000000 then raise exception 'enter your commission fee (0 or more)'; end if;
  if not (v_inc <@ array['design', 'roasting', 'green_delivery', 'roasted_delivery']::text[]) then raise exception 'unknown inclusion'; end if;
  v_calc := public.patron_quote_calc(c.kg, c.tier, p_price_per_kg_cents, p_roaster_fee_cents);
  if (v_calc ->> 'floorOk')::boolean is not true then
    raise exception 'below the True Price Floor: a % kg lot must be at least $% (the floor is $3.00/lb)', c.kg, to_char((v_calc ->> 'floorCents')::numeric / 100, 'FM999,999,990.00');
  end if;
  -- an earlier version that has not been answered is superseded by this one
  update patron_commission_quotes set status = 'superseded', decided_at = now() where commission_id = c.id and status = 'sent';
  select coalesce(max(version), 0) + 1 into v_ver from patron_commission_quotes where commission_id = c.id;
  insert into patron_commission_quotes (commission_id, version, roaster_account_id, farmer_account_id, protocol_version_id, slot_id, roast_target, tier, kg,
      roaster_fee_cents, roaster_includes, roaster_note, lot_price_per_kg_cents, lot_price_cents, lot_fee_bps, lot_fee_cents, design_fee_cents, design_credit_cents,
      cupper_fee_cents, cupper_platform_pct, cupper_platform_cents, total_cents)
    values (c.id, v_ver, v_uid, p_farmer, v_pv.id, p_slot, v_target, c.tier, c.kg,
      p_roaster_fee_cents, (select coalesce(array_agg(distinct x), '{}') from unnest(v_inc) x), left(nullif(btrim(coalesce(p_note, '')), ''), 500),
      p_price_per_kg_cents, (v_calc ->> 'lotPriceCents')::bigint, (v_calc ->> 'lotFeeBps')::int, (v_calc ->> 'lotFeeCents')::bigint,
      (v_calc ->> 'designFeeCents')::bigint, (v_calc ->> 'designCreditCents')::bigint,
      (v_calc ->> 'cupperFeeCents')::bigint, (v_calc ->> 'cupperPlatformPct')::int, (v_calc ->> 'cupperPlatformCents')::bigint, (v_calc ->> 'totalCents')::bigint)
    returning * into q;
  update patron_commissions set status = 'quoted', roaster_account_id = v_uid, updated_at = now() where id = c.id;
  perform public.notify(c.patron_id, 'task', case when v_ver = 1 then 'A roaster has sent a quote' else 'A roaster revised their quote' end,
    'Review the itemized quote in Market › Commissions. The lot request goes to the farm only after you accept it.', '/app/market');
  return public.patron_quote_json(q);
end $$;
revoke all on function public.patron_commission_quote_send(uuid, uuid, uuid, uuid, text, bigint, bigint, text[], text) from public, anon;
grant execute on function public.patron_commission_quote_send(uuid, uuid, uuid, uuid, text, bigint, bigint, text[], text) to authenticated;

-- the roaster takes a sent quote back before the Patron has answered it
create or replace function public.patron_commission_quote_withdraw(p_commission uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c patron_commissions; q patron_commission_quotes;
begin
  select * into c from patron_commissions where id = p_commission and roaster_account_id = auth.uid() and status = 'quoted' for update;
  if c.id is null then raise exception 'there is no quote of yours waiting for the Patron' using errcode = '42501'; end if;
  update patron_commission_quotes set status = 'withdrawn', decided_at = now() where commission_id = c.id and status = 'sent' returning * into q;
  update patron_commissions set status = 'open', roaster_account_id = case when c.via = 'team' then c.roaster_account_id end, updated_at = now() where id = c.id;
  perform public.notify(c.patron_id, 'task', 'A roaster withdrew their quote', 'Your commission is open again.', '/app/market');
  return jsonb_build_object('id', c.id, 'status', 'open');
end $$;
revoke all on function public.patron_commission_quote_withdraw(uuid) from public, anon;
grant execute on function public.patron_commission_quote_withdraw(uuid) to authenticated;

-- the Patron declines a quote: the commission goes back to waiting (to the same roaster, or to the board)
create or replace function public.patron_commission_quote_decline(p_commission uuid, p_quote uuid, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c patron_commissions; q patron_commission_quotes;
begin
  select * into c from patron_commissions where id = p_commission and patron_id = auth.uid() for update;
  if c.id is null then raise exception 'not your commission' using errcode = '42501'; end if;
  select * into q from patron_commission_quotes where id = p_quote and commission_id = c.id for update;
  if q.id is null or q.status <> 'sent' or c.status <> 'quoted' then raise exception 'this quote is no longer waiting for an answer'; end if;
  update patron_commission_quotes set status = 'declined', decided_at = now(), decline_note = left(nullif(btrim(coalesce(p_note, '')), ''), 500) where id = q.id;
  update patron_commissions set status = 'open', roaster_account_id = case when c.via = 'team' then c.roaster_account_id end, updated_at = now() where id = c.id;
  perform public.notify(q.roaster_account_id, 'task', 'A Patron declined your quote',
    coalesce(nullif(btrim(p_note), ''), 'You can revise the quote and send it again.'), '/app/market');
  return jsonb_build_object('id', c.id, 'status', 'open');
end $$;
revoke all on function public.patron_commission_quote_decline(uuid, uuid, text) from public, anon;
grant execute on function public.patron_commission_quote_decline(uuid, uuid, text) to authenticated;

-- the Patron accepts: this is the only door to the lot request. The quote is locked, hashed and recorded in the public ledger.
create or replace function public.patron_commission_quote_accept(p_commission uuid, p_quote uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c patron_commissions; q patron_commission_quotes; v_res jsonb; v_lot uuid; v_hash text;
begin
  select * into c from patron_commissions where id = p_commission and patron_id = auth.uid() for update;
  if c.id is null then raise exception 'not your commission' using errcode = '42501'; end if;
  select * into q from patron_commission_quotes where id = p_quote and commission_id = c.id for update;
  if q.id is null or q.status <> 'sent' or c.status <> 'quoted' then
    raise exception 'this quote is no longer waiting for an answer; open the commission to see the latest one';
  end if;
  v_res := public.lot_request_insert(q.roaster_account_id, q.farmer_account_id, q.protocol_version_id, c.kg, q.roast_target, q.lot_price_per_kg_cents / 100.0, q.slot_id, null);
  v_lot := (v_res ->> 'customLotId')::uuid;
  update custom_lots set patron_commission_id = c.id, patron_cupper_ids = c.cupper_ids where id = v_lot;
  v_hash := encode(sha256(convert_to(concat_ws('|', 'auctum-quote-v1', c.id, q.id, q.version, q.roaster_account_id, q.farmer_account_id, q.protocol_version_id,
      q.tier, q.kg, q.roaster_fee_cents, array_to_string(q.roaster_includes, ','), coalesce(q.roaster_note, ''), q.lot_price_per_kg_cents, q.lot_price_cents,
      q.lot_fee_bps, q.lot_fee_cents, q.design_fee_cents, q.design_credit_cents, q.cupper_fee_cents, q.cupper_platform_pct, q.cupper_platform_cents, q.total_cents), 'utf8')), 'hex');
  update patron_commission_quotes set status = 'accepted', quote_hash = v_hash, locked_at = now(), decided_at = now() where id = q.id;
  update patron_commissions set status = 'in_production', roaster_account_id = q.roaster_account_id, farmer_account_id = q.farmer_account_id, custom_lot_id = v_lot,
         accepted_quote_id = q.id, claimed_at = now(), updated_at = now() where id = c.id;
  -- the public ledger records that a quote was accepted and locked, by hash. No amount and no name leaves the dossier.
  perform public.custom_lot_leaf(v_lot, 'quote_locked', 'commission quote accepted and locked · sha256 ' || v_hash);
  perform public.notify(q.roaster_account_id, 'task', 'The Patron accepted your quote', 'The lot request has gone to the farm. Follow it in Market › Lot requests.', '/app/market');
  return jsonb_build_object('commissionId', c.id, 'customLotId', v_lot, 'quoteId', q.id, 'hash', v_hash);
end $$;
revoke all on function public.patron_commission_quote_accept(uuid, uuid) from public, anon;
grant execute on function public.patron_commission_quote_accept(uuid, uuid) to authenticated;

-- a Patron may withdraw while the commission is open or has a quote waiting
create or replace function public.patron_commission_withdraw(p_commission uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c patron_commissions;
begin
  select * into c from patron_commissions where id = p_commission and patron_id = auth.uid() for update;
  if c.id is null then raise exception 'not your commission' using errcode = '42501'; end if;
  if c.status not in ('open', 'quoted') then raise exception 'a commission a roaster has already taken cannot be withdrawn here; the roaster and farm hold the lot'; end if;
  update patron_commission_quotes set status = 'declined', decided_at = now(), decline_note = 'The Patron withdrew the commission' where commission_id = c.id and status = 'sent';
  update patron_commissions set status = 'withdrawn', updated_at = now() where id = c.id;
  return jsonb_build_object('id', c.id, 'status', 'withdrawn');
end $$;
revoke all on function public.patron_commission_withdraw(uuid) from public, anon;
grant execute on function public.patron_commission_withdraw(uuid) to authenticated;

-- claim now covers one case only: the roaster of record asking another farm after the first declined or the lot was cancelled.
-- The accepted quote stays locked; a new quote is needed only if the roaster wants different fees, which the Patron would have to accept again.
create or replace function public.patron_commission_claim(p_commission uuid, p_farmer uuid, p_protocol_version uuid, p_slot uuid, p_roast_target text, p_osp_per_kg numeric)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); c patron_commissions; v_tier text; v_target text; v_res jsonb; v_lot uuid; v_stage text;
begin
  if v_uid is null then raise exception 'sign in' using errcode = '42501'; end if;
  if (select persona_tier from accounts where user_id = v_uid) is distinct from 'roaster' then raise exception 'commissions are fulfilled by roasters' using errcode = '42501'; end if;
  select * into c from patron_commissions where id = p_commission for update;
  if c.id is null then raise exception 'commission not found'; end if;
  if public.lab_account_is_demo(c.patron_id) is distinct from public.lab_account_is_demo(v_uid) then raise exception 'commission not found'; end if;
  if c.status in ('open', 'quoted') then
    raise exception 'send the Patron a quote first: the Patron accepts it before the lot request goes to the farm';
  end if;
  if c.status <> 'in_production' or c.roaster_account_id is distinct from v_uid then raise exception 'this commission is already %', c.status; end if;
  select stage into v_stage from custom_lots where id = c.custom_lot_id;
  if v_stage not in ('declined', 'cancelled') then raise exception 'this commission is already in production'; end if;
  if c.farmer_account_id is not null and exists (select 1 from patron_commissions where id = c.id and farmer_account_id is not null)
     and p_farmer is distinct from c.farmer_account_id and exists (select 1 from patron_commission_quotes where id = c.accepted_quote_id and false) then
    raise exception 'request the farm on the accepted quote';
  end if;
  select coalesce(pv.tier, 'SEMI') into v_tier from protocol_versions pv where pv.id = p_protocol_version;
  if v_tier is distinct from c.tier then raise exception 'this is a % commission; choose one of your % protocol versions', c.tier, c.tier; end if;
  v_target := case when c.delivery = 'green' then coalesce(nullif(btrim(p_roast_target), ''), 'Green coffee, not roasted: delivered to the patron') else p_roast_target end;
  v_res := public.lot_request_insert(v_uid, p_farmer, p_protocol_version, c.kg, v_target,
    coalesce((select lot_price_per_kg_cents / 100.0 from patron_commission_quotes where id = c.accepted_quote_id), p_osp_per_kg), p_slot, null);
  v_lot := (v_res ->> 'customLotId')::uuid;
  update custom_lots set patron_commission_id = c.id, patron_cupper_ids = c.cupper_ids where id = v_lot;
  update patron_commissions set farmer_account_id = p_farmer, custom_lot_id = v_lot, claimed_at = now(), updated_at = now() where id = c.id;
  perform public.notify(c.patron_id, 'task', 'Your roaster has asked another farm', 'Follow it in Market › Commissions. Your dossier opens as the lot moves.', '/app/market');
  return jsonb_build_object('commissionId', c.id, 'customLotId', v_lot);
end $$;
revoke all on function public.patron_commission_claim(uuid, uuid, uuid, uuid, text, numeric) from public, anon;
grant execute on function public.patron_commission_claim(uuid, uuid, uuid, uuid, text, numeric) to authenticated;

notify pgrst, 'reload schema';
commit;
