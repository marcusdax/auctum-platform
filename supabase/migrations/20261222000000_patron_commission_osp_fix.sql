-- Fix: 20261221000000_lot_request_osp_quote.sql dropped the 7-arg lot_request_insert overload and replaced it
-- with an 8-arg one that takes a Farmer OSP, but patron_commission_claim (20261220000000_patron.sql) still
-- called the 7-arg form. Since that overload no longer exists, every Patron commission claim was failing with
-- "function does not exist" — this restores it by adding the same p_osp_per_kg the open and direct paths take.

begin;

drop function if exists public.patron_commission_claim(uuid, uuid, uuid, uuid, text);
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
  if c.via = 'team' and c.roaster_account_id is distinct from v_uid then raise exception 'this commission is addressed to another roaster' using errcode = '42501'; end if;
  if c.status = 'in_production' then
    select stage into v_stage from custom_lots where id = c.custom_lot_id;
    if c.roaster_account_id is distinct from v_uid or v_stage not in ('declined', 'cancelled') then
      raise exception 'this commission is already in production';
    end if;
  elsif c.status <> 'open' then raise exception 'this commission is already %', c.status;
  end if;
  if c.farmer_account_id is not null and p_farmer is distinct from c.farmer_account_id then
    raise exception 'the patron has named a farm for this commission; request that farm';
  end if;
  select coalesce(pv.tier, 'SEMI') into v_tier from protocol_versions pv where pv.id = p_protocol_version;
  if v_tier is distinct from c.tier then raise exception 'this is a % commission; choose one of your % protocol versions', c.tier, c.tier; end if;
  v_target := case when c.delivery = 'green' then coalesce(nullif(btrim(p_roast_target), ''), 'Green coffee, not roasted: delivered to the patron') else p_roast_target end;
  v_res := public.lot_request_insert(v_uid, p_farmer, p_protocol_version, c.kg, v_target, p_osp_per_kg, p_slot, null);
  v_lot := (v_res ->> 'customLotId')::uuid;
  update custom_lots set patron_commission_id = c.id, patron_cupper_ids = c.cupper_ids where id = v_lot;
  update patron_commissions set status = 'in_production', roaster_account_id = v_uid, farmer_account_id = p_farmer, custom_lot_id = v_lot,
         claimed_at = now(), updated_at = now() where id = c.id;
  perform public.notify(c.patron_id, 'task', 'A roaster has taken your commission', 'Follow it in Market › Commissions. Your dossier opens as the lot moves.', '/app/market');
  return jsonb_build_object('commissionId', c.id, 'customLotId', v_lot);
end $$;
revoke all on function public.patron_commission_claim(uuid, uuid, uuid, uuid, text, numeric) from public, anon;
grant execute on function public.patron_commission_claim(uuid, uuid, uuid, uuid, text, numeric) to authenticated;

notify pgrst, 'reload schema';
commit;
