-- Copartner observability and the free simple assistant.
--   * copartner_events: one row per model call (provider, model, latency, tokens, cache use, error),
--     written by the copartner Edge Function so slow or failing answers are visible to admins.
--   * Members read their own rows; platform admins read all (copartner_health()).

begin;

create table if not exists public.copartner_events (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete cascade,
  at timestamptz not null default now(),
  provider text not null,
  model text,
  deep boolean not null default false,
  ms_first_text int,
  ms_total int,
  input_tokens int,
  output_tokens int,
  cache_read_tokens int,
  cache_write_tokens int,
  knowledge_chars int,
  error text,
  note text
);
create index if not exists copartner_events_at on public.copartner_events (at desc);
alter table public.copartner_events enable row level security;
revoke all on public.copartner_events from anon, authenticated;
grant select on public.copartner_events to authenticated;
drop policy if exists copartner_events_own on public.copartner_events;
create policy copartner_events_own on public.copartner_events for select to authenticated
  using (user_id = auth.uid() or public.is_platform_admin());

-- last 7 days, for Settings → Platform keys
create or replace function public.copartner_health() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.is_platform_admin() then null else jsonb_build_object(
    'calls', count(*),
    'errors', count(*) filter (where error is not null),
    'byProvider', coalesce((select jsonb_object_agg(provider, n) from (select provider, count(*) n from copartner_events where at > now() - interval '7 days' group by provider) x), '{}'::jsonb),
    'medianFirstTextMs', percentile_cont(0.5) within group (order by ms_first_text) filter (where ms_first_text is not null),
    'medianTotalMs', percentile_cont(0.5) within group (order by ms_total),
    'inputTokens', coalesce(sum(input_tokens), 0), 'cacheReadTokens', coalesce(sum(cache_read_tokens), 0), 'outputTokens', coalesce(sum(output_tokens), 0),
    'lastError', (select error || ' (' || to_char(at, 'YYYY-MM-DD HH24:MI') || ')' from copartner_events where error is not null order by at desc limit 1)
  ) end
  from copartner_events where at > now() - interval '7 days';
$$;
grant execute on function public.copartner_health() to authenticated;

notify pgrst, 'reload schema';
commit;
