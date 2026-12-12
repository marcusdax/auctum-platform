-- Public cupping score cards on a lot's own page (/scan/:lot). cupping_group_detail already lets anyone
-- read a CLOSED table's result; this adds the one query the scan page needs — every closed cupping panel
-- for a given lot, newest first — mirroring cupping_groups_for_space's shape so the client reuses the same
-- CuppingGroup type and rendering.
begin;

create index if not exists cupping_groups_lot_status_idx on public.cupping_groups (lot_id, status, closed_at desc);

create or replace function public.cupping_groups_for_lot(p_lot uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.cupping_group_detail(g.id) order by g.closed_at desc), '[]'::jsonb)
    from cupping_groups g where g.lot_id = p_lot and g.status = 'closed';
$$;
grant execute on function public.cupping_groups_for_lot(uuid) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
