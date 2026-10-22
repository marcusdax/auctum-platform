-- farmOS: plot polygons kept (not just centroid + area) so they can be drawn on the Plot Map
-- and on the consumer scan page, and exported as farmOS land assets (OSS embedding status, priority 9).

begin;

alter table public.plots add column if not exists boundary jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'plots_boundary_polygon') then
    alter table public.plots add constraint plots_boundary_polygon check (
      boundary is null or (boundary ->> 'type' = 'Polygon' and jsonb_typeof(boundary -> 'coordinates') = 'array'
                           and jsonb_array_length(boundary -> 'coordinates' -> 0) >= 4));
  end if;
end $$;

commit;

notify pgrst, 'reload schema';
