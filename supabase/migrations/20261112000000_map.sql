-- Member map: where farmers, roasters, shops and coffee drinkers are.
--   * profiles carry an optional pin (geo_lat/geo_lng) and a visibility the member chooses:
--     hidden · area (rounded to ≈ 5 km, the default) · exact. Consumers start hidden.
--   * a farmer without a pin shows at the centre of their mapped plots.
--   * "verified origin": the farmer has mapped plots AND a lot with a verified origin badge — the
--     ledger evidence. Every other pin is member-set (GPS or a point they picked), and says so.
--   * map_pins() is the only public read; it never returns an exact point the member did not share.

begin;

alter table public.profiles
  add column if not exists geo_lat numeric(9, 6),
  add column if not exists geo_lng numeric(9, 6),
  add column if not exists geo_source text,
  add column if not exists geo_set_at timestamptz,
  add column if not exists map_visibility text not null default 'area';
alter table public.profiles drop constraint if exists profiles_geo_check;
alter table public.profiles add constraint profiles_geo_check check (
  (geo_lat is null and geo_lng is null) or (geo_lat between -90 and 90 and geo_lng between -180 and 180));
alter table public.profiles drop constraint if exists profiles_map_visibility_check;
alter table public.profiles add constraint profiles_map_visibility_check check (map_visibility in ('hidden', 'area', 'exact'));
alter table public.profiles drop constraint if exists profiles_geo_source_check;
alter table public.profiles add constraint profiles_geo_source_check check (geo_source is null or geo_source in ('gps', 'map', 'seed'));

-- consumers are private until they choose otherwise; members may only claim gps / map as the source
create or replace function public.profile_geo_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' and new.persona_tier = 'consumer' and new.map_visibility = 'area' then new.map_visibility := 'hidden'; end if;
  if coalesce(current_setting('app.tenant_write', true), '') = 'on' or current_user in ('postgres', 'service_role', 'supabase_admin') then return new; end if;
  if new.geo_lat is distinct from (case when tg_op = 'UPDATE' then old.geo_lat end)
     or new.geo_lng is distinct from (case when tg_op = 'UPDATE' then old.geo_lng end) then
    if new.geo_lat is null then new.geo_source := null; new.geo_set_at := null;
    else
      if new.geo_source is null or new.geo_source not in ('gps', 'map') then new.geo_source := 'map'; end if;
      new.geo_set_at := now();
    end if;
  elsif tg_op = 'UPDATE' then
    new.geo_source := old.geo_source; new.geo_set_at := old.geo_set_at;
  end if;
  return new;
end $$;
drop trigger if exists profile_geo_guard on public.profiles;
create trigger profile_geo_guard before insert or update on public.profiles for each row execute function public.profile_geo_guard();

-- demo profiles: city-level points from their location text (members set their own)
do $$
declare r record;
begin
  perform set_config('app.tenant_write', 'on', true);
  for r in select * from (values
      ('%Lạc Dương%', 12.0003, 108.4229), ('%Đắk Lắk%', 12.6675, 108.0378), ('%Huila%', 2.5359, -75.5277),
      ('%Portland%', 45.5152, -122.6784), ('%Austin%', 30.2672, -97.7431), ('%Melbourne%', -37.8136, 144.9631),
      ('%Brooklyn%', 40.6782, -73.9442), ('%Ho Chi Minh%', 10.7769, 106.7009), ('%Chicago%', 41.8781, -87.6298),
      ('%London%', 51.5072, -0.1276), ('%Oslo%', 59.9139, 10.7522)) as t(pat, lat, lng) loop
    update profiles p set geo_lat = r.lat + (row_number) * 0.03, geo_lng = r.lng + (row_number) * 0.03, geo_source = 'seed',
                          map_visibility = 'area'
      from (select id, row_number() over (order by created_at) - 1 as row_number from profiles
             where location ilike r.pat and geo_lat is null and user_id is null) x
     where p.id = x.id;
  end loop;
  perform set_config('app.tenant_write', 'off', true);
end $$;

create or replace function public.map_round(v numeric, vis text) returns numeric
language sql immutable as $$
  select case when vis = 'exact' then round(v, 5) else round(v * 20) / 20 end;  -- area: nearest 0.05° (≈ 5 km)
$$;

-- every visible pin, with what it can prove
create or replace function public.map_pins() returns jsonb
language sql stable security definer set search_path = public as $$
  with base as (
    select p.*,
           coalesce(p.geo_lat, (select avg(pl.geo_lat) from plots pl where pl.owner_id = p.id and pl.geo_lat is not null)) as lat,
           coalesce(p.geo_lng, (select avg(pl.geo_lng) from plots pl where pl.owner_id = p.id and pl.geo_lng is not null)) as lng,
           (select count(*) from plots pl where pl.owner_id = p.id and pl.geo_lat is not null) as mapped_plots
      from profiles p
     where p.map_visibility <> 'hidden'
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', b.id, 'name', coalesce(nullif(b.business_name, ''), b.display_name), 'displayName', b.display_name,
      'persona', b.persona_tier, 'lat', public.map_round(b.lat, b.map_visibility)::float8, 'lng', public.map_round(b.lng, b.map_visibility)::float8,
      'precision', case when b.map_visibility = 'exact' then 'exact' else 'area' end,
      'place', concat_ws(', ', nullif(b.location, ''), nullif(b.country, '')),
      'source', case when b.geo_lat is null then 'plots' else coalesce(b.geo_source, 'map') end,
      'verified', b.persona_tier = 'farmer' and b.mapped_plots > 0 and exists (
        select 1 from lots l join trust_badges t on t.entity_type = 'lot' and t.entity_id = l.id
         where l.owner_id = b.id and t.badge_type = 'origin_verified' and t.status = 'verified'),
      'mappedPlots', b.mapped_plots,
      'lots', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'origin', l.origin)) from lots l where l.owner_id = b.id), '[]'::jsonb),
      'products', (select count(*) from products pr where pr.seller_profile_id = b.id and pr.status = 'published'),
      'reputation', b.reputation_score
    )), '[]'::jsonb)
  from base b where b.lat is not null and b.lng is not null;
$$;
grant execute on function public.map_pins() to anon, authenticated;

-- the member's own pin (exact, for Settings)
create or replace function public.my_map_pin() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('lat', p.geo_lat, 'lng', p.geo_lng, 'source', p.geo_source, 'visibility', p.map_visibility, 'setAt', p.geo_set_at,
                            'plotCentre', (select jsonb_build_object('lat', avg(pl.geo_lat), 'lng', avg(pl.geo_lng)) from plots pl where pl.owner_id = p.id and pl.geo_lat is not null))
    from accounts a join profiles p on p.id = a.profile_id where a.user_id = auth.uid();
$$;
revoke all on function public.my_map_pin() from public, anon;
grant execute on function public.my_map_pin() to authenticated;

notify pgrst, 'reload schema';
commit;
