-- Google review pull + embeddable widget (OSS embedding status, priority 15):
--   * google_connections: which Business Profile location a shop pulls from, sync status (owner-visible);
--   * google_tokens: the OAuth refresh token — no policies, only the service role reads it;
--   * import_google_reviews: the sync function's single write path; dedupes on Google's review id per
--     account, writes reviews as source 'google' (shown as Google, kept out of AggregateRating markup);
--   * review_widget: a public summary for the embeddable widget (review-widget Edge Function);
--   * schedule_google_review_sync(): pg_cron + pg_net, every 6 hours, URL/key from Vault.

begin;

create table if not exists public.google_connections (
  account_id uuid primary key references auth.users (id) on delete cascade,
  location_name text check (location_name is null or location_name ~ '^accounts/[0-9]+/locations/[0-9]+$'),
  target_profile_id uuid,
  google_email text,
  status text not null default 'pending' check (status in ('pending', 'connected', 'error', 'revoked')),
  auto_sync boolean not null default true,
  last_sync_at timestamptz,
  last_error text,
  reviews_imported int not null default 0,
  connected_at timestamptz,
  updated_at timestamptz not null default now()
);
create table if not exists public.google_tokens (
  account_id uuid primary key references auth.users (id) on delete cascade,
  refresh_token text not null,
  scope text,
  updated_at timestamptz not null default now()
);
alter table public.google_connections enable row level security;
alter table public.google_tokens enable row level security;
revoke all on public.google_tokens from anon, authenticated;
grant select, update on public.google_connections to authenticated;

drop policy if exists google_connections_own on public.google_connections;
create policy google_connections_own on public.google_connections for select to authenticated using (account_id = auth.uid());
drop policy if exists google_connections_toggle on public.google_connections;
create policy google_connections_toggle on public.google_connections for update to authenticated
  using (account_id = auth.uid()) with check (account_id = auth.uid());
-- owners may only flip auto_sync / location; status and counters belong to the sync function
create or replace function public.google_connection_guard() returns trigger
language plpgsql as $$
begin
  if coalesce(auth.role(), '') = 'service_role' or current_user in ('postgres', 'supabase_admin') then return new; end if;
  if (new.status, new.last_sync_at, new.last_error, new.reviews_imported, new.connected_at, new.google_email, new.account_id)
     is distinct from (old.status, old.last_sync_at, old.last_error, old.reviews_imported, old.connected_at, old.google_email, old.account_id) then
    raise exception 'sync status is written by the sync function' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists google_connection_guard on public.google_connections;
create trigger google_connection_guard before update on public.google_connections for each row execute function public.google_connection_guard();

create unique index if not exists review_sources_account_source on public.review_sources (account_id, source, source_id) where account_id is not null;

-- p_reviews: [{reviewId, author, rating 1-5, text, createTime}]
create or replace function public.import_google_reviews(p_account uuid, p_reviews jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; v_profile uuid; v_review uuid; v_new int := 0; v_dup int := 0; v_bad int := 0; v_rating int;
begin
  if coalesce(auth.role(), '') <> 'service_role' and current_user not in ('postgres', 'supabase_admin') then
    raise exception 'imports come from the sync function' using errcode = '42501';
  end if;
  select coalesce(g.target_profile_id, a.profile_id) into v_profile
    from accounts a left join google_connections g on g.account_id = a.user_id where a.user_id = p_account;
  if v_profile is null then raise exception 'the account has no profile to attach reviews to'; end if;
  perform set_config('app.tenant_write', 'on', true);
  for r in select * from jsonb_array_elements(coalesce(p_reviews, '[]'::jsonb)) loop
    v_rating := case when (r ->> 'rating') ~ '^[1-5]$' then (r ->> 'rating')::int end;
    if coalesce(r ->> 'reviewId', '') = '' or v_rating is null then v_bad := v_bad + 1; continue; end if;
    if exists (select 1 from review_sources where account_id = p_account and source = 'google' and source_id = r ->> 'reviewId') then
      v_dup := v_dup + 1;
      continue;
    end if;
    insert into reviews (reviewer_id, target_profile_id, rating, body, source, created_at)
    values (v_profile, v_profile, v_rating,
            left(coalesce(nullif(btrim(r ->> 'text'), '') || ' ', '') || '— ' || coalesce(nullif(btrim(r ->> 'author'), ''), 'Google user') || ' (Google)', 4000),
            'google', coalesce((r ->> 'createTime')::timestamptz, now()))
    returning id into v_review;
    insert into review_sources (review_id, source, source_id, author, imported_at, account_id)
    values (v_review, 'google', r ->> 'reviewId', coalesce(r ->> 'author', ''), now(), p_account);
    v_new := v_new + 1;
  end loop;
  perform set_config('app.tenant_write', 'off', true);
  update google_connections set reviews_imported = reviews_imported + v_new, last_sync_at = now(), last_error = null,
         status = case when status = 'pending' then 'connected' else status end where account_id = p_account;
  return jsonb_build_object('imported', v_new, 'duplicates', v_dup, 'skipped', v_bad);
end $$;
revoke all on function public.import_google_reviews(uuid, jsonb) from public, anon, authenticated;

-- Public widget data for one profile: average and count (all sources, labelled), latest reviews.
create or replace function public.review_widget(p_profile uuid, p_limit int default 5) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'profile', (select jsonb_build_object('name', coalesce(nullif(p.business_name, ''), p.display_name), 'location', p.location) from profiles p where p.id = p_profile),
    'count', (select count(*) from reviews where target_profile_id = p_profile),
    'average', (select round(avg(rating)::numeric, 1) from reviews where target_profile_id = p_profile),
    'bySource', coalesce((select jsonb_object_agg(coalesce(source, 'auctum'), n) from (select source, count(*) n from reviews where target_profile_id = p_profile group by 1) s), '{}'::jsonb),
    'latest', coalesce((select jsonb_agg(jsonb_build_object('rating', rating, 'body', left(body, 400), 'source', coalesce(source, 'auctum'), 'at', created_at) order by created_at desc)
                          from (select * from reviews where target_profile_id = p_profile order by created_at desc limit greatest(1, least(coalesce(p_limit, 5), 20))) x), '[]'::jsonb));
$$;
grant execute on function public.review_widget(uuid, int) to anon, authenticated;

-- call  select public.schedule_google_review_sync();  once (vault: google_sync_url, google_sync_key)
create or replace function public.schedule_google_review_sync() returns text
language plpgsql security definer set search_path = public as $$
begin
  create extension if not exists pg_net;
  perform cron.unschedule(jobid) from cron.job where jobname = 'google_review_sync';
  perform cron.schedule('google_review_sync', '17 */6 * * *', $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'google_sync_url'),
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'google_sync_key')),
      body := '{"action":"sync_all"}'::jsonb)
  $job$);
  return 'google_review_sync scheduled every 6 hours';
end $$;
revoke all on function public.schedule_google_review_sync() from public, anon, authenticated;

commit;

notify pgrst, 'reload schema';
