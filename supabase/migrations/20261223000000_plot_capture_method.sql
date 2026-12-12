-- Tags how a plot's boundary was captured, so the UI can tell a farmer-walked
-- polygon apart from a single dropped pin or an admin/exporter GeoJSON paste.
-- Additive only — no change to existing rows' meaning.
alter table public.plots add column if not exists capture_method text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'plots_capture_method_known') then
    alter table public.plots add constraint plots_capture_method_known check (
      capture_method is null or capture_method in ('point', 'walked_boundary', 'drawn_boundary')
    );
  end if;
end $$;
