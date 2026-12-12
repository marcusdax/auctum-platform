-- A certified cupper's solo scorecard, logged in one step from wherever they're writing (the ledger
-- composer's "CUPPING SCORE" option; reusable anywhere else a quick score makes sense). It is not a new
-- code path: it chains the same convene → start scoring → submit → close functions a public multi-cupper
-- table already uses, with max_cuppers = 1 and blind = false (nothing to hide from with one taster) — so a
-- quick score gets exactly the same consequences a full panel does: it lands on the lot's public ledger
-- (cupping_scores), gets its own space, and is offered to the farmer's and roaster's spaces for acceptance.
begin;

create or replace function public.cupping_quick_score(
  p_lot uuid, p_scores jsonb, p_descriptors text[] default '{}', p_notes text default '', p_name text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_name text; v_group jsonb; v_group_id uuid;
begin
  if auth.uid() is null then raise exception 'sign in required' using errcode = '42501'; end if;
  v_name := coalesce(nullif(btrim(p_name), ''), (select name from lots where id = p_lot) || ' — quick cup');
  -- cupping_group_create itself checks the certified-cupper credential and raises a readable error
  v_group := public.cupping_group_create(p_lot, v_name, null, '', 'sca', null, false, 1, coalesce(p_notes, ''));
  v_group_id := (v_group ->> 'id')::uuid;
  perform public.cupping_group_start(v_group_id);
  perform public.cupping_submit(v_group_id, p_scores, p_descriptors, p_notes);
  perform public.cupping_group_close(v_group_id);
  return public.cupping_group_detail(v_group_id);
end $$;
revoke all on function public.cupping_quick_score(uuid, jsonb, text[], text, text) from public, anon;
grant execute on function public.cupping_quick_score(uuid, jsonb, text[], text, text) to authenticated;

notify pgrst, 'reload schema';
commit;
