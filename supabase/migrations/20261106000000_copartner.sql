-- Auctum Copartner (AI expert guide): per-member daily usage, enforced by the copartner Edge Function.
-- One row per member per UTC day; the function takes a request slot before calling the model and
-- records token usage after. Members read their own usage; only the service role writes.

begin;

create table if not exists public.copartner_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default (now() at time zone 'utc')::date,
  requests int not null default 0,
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  cache_read_tokens bigint not null default 0,
  primary key (user_id, day)
);
alter table public.copartner_usage enable row level security;
revoke all on public.copartner_usage from anon, authenticated;
grant select on public.copartner_usage to authenticated;
drop policy if exists copartner_usage_own on public.copartner_usage;
create policy copartner_usage_own on public.copartner_usage for select to authenticated using (user_id = auth.uid());

-- Take one request slot; returns the requests left today after this one, or -1 when the limit is reached.
create or replace function public.copartner_take(p_user uuid, p_limit int) returns int
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  insert into copartner_usage (user_id, requests) values (p_user, 1)
  on conflict (user_id, day) do update set requests = copartner_usage.requests + 1
    where copartner_usage.requests < p_limit
  returning requests into v;
  if v is null then return -1; end if;
  return p_limit - v;
end $$;

create or replace function public.copartner_record(p_user uuid, p_in bigint, p_out bigint, p_cache bigint) returns void
language sql security definer set search_path = public as $$
  update copartner_usage set input_tokens = input_tokens + coalesce(p_in, 0), output_tokens = output_tokens + coalesce(p_out, 0),
         cache_read_tokens = cache_read_tokens + coalesce(p_cache, 0)
   where user_id = p_user and day = (now() at time zone 'utc')::date;
$$;

revoke all on function public.copartner_take(uuid, int), public.copartner_record(uuid, bigint, bigint, bigint) from public, anon, authenticated;

commit;

notify pgrst, 'reload schema';
