-- "Auctum Verified (coming)": brands, exporters and importers leave their details instead of the old
-- uncatalogued $499 / $1,499 / $4,000 supply-side tiers (SPEC §5.4). No price, no plan code — a list.
begin;

create table if not exists public.brand_waitlist (
  id           uuid primary key default gen_random_uuid(),
  email        text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 200),
  organization text not null default '' check (length(organization) <= 200),
  role         text not null default '' check (length(role) <= 60),
  user_id      uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (email)
);
alter table public.brand_waitlist enable row level security;
revoke all on public.brand_waitlist from anon, authenticated;
drop policy if exists brand_waitlist_admin_read on public.brand_waitlist;
create policy brand_waitlist_admin_read on public.brand_waitlist for select to authenticated using (public.is_platform_admin());
grant select on public.brand_waitlist to authenticated;

create or replace function public.join_brand_waitlist(p_email text, p_organization text default '', p_role text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if p_email is null or lower(btrim(p_email)) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'a valid email is required'; end if;
  -- a light brake on scripted sign-ups
  if (select count(*) from brand_waitlist where created_at > now() - interval '1 minute') > 20 then raise exception 'busy — try again in a minute'; end if;
  insert into brand_waitlist (email, organization, role, user_id)
  values (lower(btrim(p_email)), left(btrim(coalesce(p_organization, '')), 200), left(btrim(coalesce(p_role, '')), 60), auth.uid())
  on conflict (email) do nothing;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.join_brand_waitlist(text, text, text) from public;
grant execute on function public.join_brand_waitlist(text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
