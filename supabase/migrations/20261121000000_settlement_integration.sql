-- Settlement integration (docs/payments/SPRINT-PLAN.md, Track C): legacy wholesale orders move only through
-- advance_order (stage machine, server-side hash chain) or settle_payment (card). 'paid' therefore means
-- "a card payment settled" — evidence, not a click.
--
-- Stage machine (SPEC §3.1, plus the offline-trade rule):
--   placed → paid        refused here (card settlement only)
--   placed → sealed      seller-only: payment settled off-platform, recorded as the seller's confirmation
--   paid → sealed → shipped → delivered   seller-only
--   any open stage → disputed             buyer or seller
--   draft/placed → declined               buyer-only
begin;

create or replace function public.advance_order(p_order uuid, p_stage text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders; v_uid uuid := auth.uid(); v_seller uuid; v_buyer boolean; v_prev text; v_hash text; v_note text;
begin
  if v_uid is null then raise exception 'sign in to update an order' using errcode = '42501'; end if;
  select * into o from orders where id = p_order for update;
  if o.id is null then raise exception 'unknown order'; end if;
  v_seller := public.order_seller(o);
  v_buyer := o.account_id = v_uid or (o.buyer_id is not null and o.buyer_id = (select profile_id from accounts where user_id = v_uid));
  if v_seller is distinct from v_uid and not v_buyer then raise exception 'only the buyer or seller can update this order' using errcode = '42501'; end if;

  if p_stage = 'paid' then
    raise exception 'an order is marked paid only when a card payment settles — pay online, or the seller seals it after an off-platform payment' using errcode = '42501';
  elsif p_stage = 'sealed' then
    if v_seller is distinct from v_uid then raise exception 'only the seller seals an order' using errcode = '42501'; end if;
    if o.status not in ('paid', 'placed') then raise exception 'an order is sealed after it is paid (it is %)', o.status; end if;
    v_note := case when o.status = 'placed' then 'payment settled off-platform (seller-confirmed)' else 'sealed for shipping' end;
  elsif p_stage = 'shipped' then
    if v_seller is distinct from v_uid then raise exception 'only the seller ships an order' using errcode = '42501'; end if;
    if o.status <> 'sealed' then raise exception 'an order ships after it is sealed (it is %)', o.status; end if;
  elsif p_stage = 'delivered' then
    if v_seller is distinct from v_uid then raise exception 'only the seller marks delivery' using errcode = '42501'; end if;
    if o.status <> 'shipped' then raise exception 'an order is delivered after it ships (it is %)', o.status; end if;
  elsif p_stage = 'disputed' then
    if o.status in ('draft', 'declined', 'disputed') then raise exception 'this order cannot be disputed (it is %)', o.status; end if;
  elsif p_stage = 'declined' then
    if not v_buyer then raise exception 'only the buyer declines an order' using errcode = '42501'; end if;
    if o.status not in ('draft', 'placed') then raise exception 'only a draft or placed order can be declined (it is %)', o.status; end if;
  else
    raise exception 'unknown stage %', p_stage;
  end if;

  v_prev := coalesce((o.handoff_log -> -1) ->> 'hash', 'GENESIS');
  v_hash := encode(extensions.digest(v_prev || '|' || p_stage || '|' || o.id || '|' || v_uid || '|' || now(), 'sha256'), 'hex');
  perform set_config('app.tenant_write', 'on', true);
  update orders set status = p_stage,
         handoff_log = coalesce(handoff_log, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
           'stage', p_stage, 'event', upper(p_stage), 'at', now(), 'by', case when v_uid = v_seller then 'seller' else 'buyer' end,
           'note', v_note, 'prev', v_prev, 'hash', v_hash))
   where id = o.id;
  perform set_config('app.tenant_write', 'off', true);
  return jsonb_build_object('status', p_stage, 'hash', v_hash);
end $$;
revoke all on function public.advance_order(uuid, text) from public, anon;
grant execute on function public.advance_order(uuid, text) to authenticated;

notify pgrst, 'reload schema';
commit;
