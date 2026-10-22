-- Social layer: HumHub's model rebuilt natively (no HumHub code), plus Cloudflare Stream media
-- and cupping groups.
--   * every account has a home space; communities have streams (topic channels);
--   * posts carry text, up to 10 photos, an uploaded video or a live broadcast, a lot, #topics,
--     @mentions; reactions (one per member), threaded replies, pins, reports, edits;
--   * follow a space (read its stream without joining) or a member (their home space);
--   * unread counts per space, a Following stream, a Commons stream ranked by recent engagement;
--   * video and live rows are written only by the `media` Edge Function (service role);
--   * a certified cupper (active CUPPER_* credential) convenes a cupping group for one lot. Scores
--     stay private until the convener closes the group; the result posts to the farmer's and the
--     roaster's home spaces once each side accepts the link, and to the lot's public scores.

begin;

/* ================================================================ vocabulary */

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('comment', 'like', 'post', 'join', 'moderation', 'invite', 'task', 'quote', 'order', 'lead', 'invoice',
                  'follow', 'mention', 'reply', 'live', 'cupping', 'report'));

create or replace function public.integration_key_names() returns text[]
language sql immutable as $$
  select array['ANTHROPIC_API_KEY', 'COPARTNER_DAILY_LIMIT', 'FALLBACK_AI_API_KEY', 'FALLBACK_AI_PROVIDER', 'FALLBACK_AI_MODEL',
               'EMAIL_PROVIDER', 'RESEND_API_KEY', 'POSTMARK_SERVER_TOKEN', 'EMAIL_FROM',
               'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'SITE_URL',
               'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_STREAM_TOKEN']::text[];
$$;

/* ================================================================ member card */

-- Name, picture and persona for any account, without exposing the accounts row.
create or replace function public.member_card(p_user uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', a.user_id, 'name', public.sender_name(a.user_id),
                            'avatar', coalesce(p.avatar_url, p.logo_url), 'persona', a.persona_tier, 'profileId', a.profile_id)
    from accounts a left join profiles p on p.id = a.profile_id where a.user_id = p_user;
$$;
grant execute on function public.member_card(uuid) to anon, authenticated;

create or replace function public.member_search(p_q text, p_limit int default 8) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.member_card(x.user_id)), '[]'::jsonb) from (
    select a.user_id from accounts a
     where auth.uid() is not null and length(btrim(coalesce(p_q, ''))) >= 1
       and (a.display_name ilike '%' || btrim(p_q) || '%' or a.business_name ilike '%' || btrim(p_q) || '%')
     order by a.business_name nulls last, a.display_name limit greatest(1, least(p_limit, 20))) x;
$$;
grant execute on function public.member_search(text, int) to authenticated;

/* ================================================================ spaces: kinds and home spaces */

alter table public.spaces
  add column if not exists kind text not null default 'community',
  add column if not exists home_of uuid references auth.users (id) on delete cascade,
  add column if not exists avatar_path text,
  add column if not exists cover_path text,
  add column if not exists last_activity_at timestamptz not null default now();
alter table public.spaces drop constraint if exists spaces_kind_check;
alter table public.spaces add constraint spaces_kind_check check (kind in ('community', 'home', 'cupping'));
create unique index if not exists spaces_home_of on public.spaces (home_of) where home_of is not null;

create or replace function public.slugify(p text) returns text
language sql immutable as $$
  select coalesce(nullif(trim(both '-' from regexp_replace(lower(coalesce(p, '')), '[^a-z0-9]+', '-', 'g')), ''), 'space');
$$;

-- kind and home_of are set by the database, never by the client
create or replace function public.space_kind_guard() returns trigger
language plpgsql as $$
begin
  if coalesce(current_setting('app.tenant_write', true), '') = 'on' or current_user in ('postgres', 'service_role') then return new; end if;
  if tg_op = 'INSERT' then new.kind := 'community'; new.home_of := null;
  else new.kind := old.kind; new.home_of := old.home_of; end if;
  return new;
end $$;
drop trigger if exists space_kind_guard on public.spaces;
create trigger space_kind_guard before insert or update on public.spaces for each row execute function public.space_kind_guard();

create or replace function public.ensure_home_space(p_user uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_name text; v_slug text;
begin
  if p_user is null then return null; end if;
  select id into v_id from spaces where home_of = p_user;
  if v_id is not null then return v_id; end if;
  if not exists (select 1 from accounts where user_id = p_user) then return null; end if;
  v_name := public.sender_name(p_user);
  v_slug := public.slugify(v_name) || '-' || left(replace(p_user::text, '-', ''), 6);
  perform set_config('app.tenant_write', 'on', true);
  insert into spaces (slug, name, owner_profile_id, persona_scope, description, account_id, join_policy, kind, home_of)
  values (v_slug, v_name, coalesce((select profile_id from accounts where user_id = p_user), gen_random_uuid()), 'all',
          'News, photos, videos and live sessions from ' || v_name || '.', p_user, 'open', 'home', p_user)
  on conflict do nothing
  returning id into v_id;
  perform set_config('app.tenant_write', 'off', true);
  if v_id is null then select id into v_id from spaces where home_of = p_user; end if;
  return v_id;
end $$;
revoke all on function public.ensure_home_space(uuid) from public, anon, authenticated;

create or replace function public.home_space() returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'sign in required' using errcode = '42501'; end if;
  v_id := public.ensure_home_space(auth.uid());
  return (select jsonb_build_object('id', id, 'slug', slug, 'name', name) from spaces where id = v_id);
end $$;
grant execute on function public.home_space() to authenticated;

/* ================================================================ streams (topic channels) */

create table if not exists public.space_streams (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  slug text not null,
  name text not null check (length(btrim(name)) between 1 and 40),
  description text not null default '' check (length(description) <= 280),
  position int not null default 0,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (space_id, slug)
);
alter table public.space_streams enable row level security;
drop policy if exists space_streams_read on public.space_streams;
create policy space_streams_read on public.space_streams for select to anon, authenticated using (public.space_visible(space_id));
drop policy if exists space_streams_write on public.space_streams;
create policy space_streams_write on public.space_streams for all to authenticated
  using (public.space_is_mod(space_id)) with check (public.space_is_mod(space_id));
grant select on public.space_streams to anon, authenticated;
grant insert, update, delete on public.space_streams to authenticated;

create or replace function public.space_stream_slug() returns trigger
language plpgsql as $$
begin
  new.slug := public.slugify(new.name);
  return new;
end $$;
drop trigger if exists space_stream_slug on public.space_streams;
create trigger space_stream_slug before insert or update of name on public.space_streams for each row execute function public.space_stream_slug();

/* ================================================================ media (Cloudflare Stream) */

create table if not exists public.space_media (
  id uuid primary key default gen_random_uuid(),
  uid text not null unique,
  owner_id uuid not null references auth.users (id) on delete cascade,
  space_id uuid not null references public.spaces (id) on delete cascade,
  status text not null default 'uploading' check (status in ('uploading', 'processing', 'ready', 'error')),
  duration_s numeric,
  thumbnail text,
  playback_host text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.space_media enable row level security;
drop policy if exists space_media_read on public.space_media;
create policy space_media_read on public.space_media for select to anon, authenticated
  using (owner_id = auth.uid() or (status = 'ready' and public.space_can_read(space_id)));
grant select on public.space_media to anon, authenticated;

create table if not exists public.space_lives (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  host_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 120),
  input_uid text not null unique,
  playback_host text,
  status text not null default 'idle' check (status in ('idle', 'live', 'ended')),
  started_at timestamptz,
  ended_at timestamptz,
  replay_uid text,
  last_checked_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.space_lives enable row level security;
drop policy if exists space_lives_read on public.space_lives;
create policy space_lives_read on public.space_lives for select to anon, authenticated
  using (host_id = auth.uid() or public.space_can_read(space_id));
grant select on public.space_lives to anon, authenticated;
create index if not exists space_lives_live on public.space_lives (space_id) where status = 'live';

-- broadcast credentials: service role only (the media function hands them to the host)
create table if not exists public.space_live_secrets (
  live_id uuid primary key references public.space_lives (id) on delete cascade,
  whip_url text, rtmps_url text, rtmps_key text
);
alter table public.space_live_secrets enable row level security;
revoke all on public.space_live_secrets from anon, authenticated;

-- the media function asks, as the member, whether they may post in a space
create or replace function public.space_can_post(p_space uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and public.space_role(p_space) is not null;
$$;
grant execute on function public.space_can_post(uuid) to authenticated;

/* ================================================================ cupping groups (tables first; posts reference them) */

create or replace function public.is_certified_cupper(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from edu_credentials c
                  where c.user_id = p_user and c.credential_type like 'CUPPER\_%'
                    and public.edu_credential_state(c) in ('active', 'expiring', 'probation'));
$$;
grant execute on function public.is_certified_cupper(uuid) to anon, authenticated;

create table if not exists public.cupping_groups (
  id uuid primary key default gen_random_uuid(),
  lot_id uuid not null references public.lots (id) on delete cascade,
  convener_id uuid not null references auth.users (id) on delete cascade,
  space_id uuid references public.spaces (id) on delete set null,
  roaster_id uuid references auth.users (id) on delete set null,
  farmer_id uuid references auth.users (id) on delete set null,
  name text not null check (length(btrim(name)) between 3 and 120),
  protocol text not null default 'sca' check (protocol in ('sca', 'cva')),
  session_at timestamptz,
  location text not null default '' check (length(location) <= 200),
  notes text not null default '' check (length(notes) <= 2000),
  blind boolean not null default true,
  max_cuppers int not null default 8 check (max_cuppers between 1 and 30),
  status text not null default 'open' check (status in ('open', 'scoring', 'closed')),
  result jsonb,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create table if not exists public.cupping_group_members (
  group_id uuid not null references public.cupping_groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('convener', 'cupper', 'observer')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create table if not exists public.cupping_group_scores (
  group_id uuid not null references public.cupping_groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  fragrance numeric(4, 2) not null, flavor numeric(4, 2) not null, aftertaste numeric(4, 2) not null,
  acidity numeric(4, 2) not null, body numeric(4, 2) not null, balance numeric(4, 2) not null,
  uniformity numeric(4, 2) not null, clean_cup numeric(4, 2) not null, sweetness numeric(4, 2) not null,
  overall numeric(4, 2) not null, defects numeric(4, 2) not null default 0,
  total numeric(5, 2) not null,
  descriptors text[] not null default '{}',
  notes text not null default '' check (length(notes) <= 1000),
  submitted_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create table if not exists public.cupping_group_links (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.cupping_groups (id) on delete cascade,
  space_id uuid not null references public.spaces (id) on delete cascade,
  party text not null check (party in ('farmer', 'roaster')),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  decided_at timestamptz,
  published_post uuid,
  unique (group_id, party)
);
alter table public.cupping_groups enable row level security;
alter table public.cupping_group_members enable row level security;
alter table public.cupping_group_scores enable row level security;
alter table public.cupping_group_links enable row level security;

create or replace function public.cupping_party(p_group uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from cupping_groups g where g.id = p_group
                  and auth.uid() in (g.convener_id, g.roaster_id, g.farmer_id))
      or exists (select 1 from cupping_group_members m where m.group_id = p_group and m.user_id = auth.uid());
$$;

drop policy if exists cupping_groups_read on public.cupping_groups;
create policy cupping_groups_read on public.cupping_groups for select to anon, authenticated
  using (status = 'closed' or (auth.uid() is not null and coalesce(public.my_persona(), 'consumer') <> 'consumer')
         or auth.uid() in (convener_id, roaster_id, farmer_id));
drop policy if exists cupping_members_read on public.cupping_group_members;
create policy cupping_members_read on public.cupping_group_members for select to anon, authenticated
  using (exists (select 1 from cupping_groups g where g.id = group_id));
drop policy if exists cupping_scores_own on public.cupping_group_scores;
create policy cupping_scores_own on public.cupping_group_scores for select to authenticated
  using (user_id = auth.uid()
         or (exists (select 1 from cupping_groups g where g.id = group_id and (g.status = 'closed' or not g.blind)) and public.cupping_party(group_id)));
drop policy if exists cupping_links_read on public.cupping_group_links;
create policy cupping_links_read on public.cupping_group_links for select to anon, authenticated
  using (exists (select 1 from cupping_groups g where g.id = group_id));
grant select on public.cupping_groups, public.cupping_group_members, public.cupping_group_links to anon, authenticated;
grant select on public.cupping_group_scores to authenticated;

/* ================================================================ posts */

alter table public.space_posts
  add column if not exists stream_id uuid references public.space_streams (id) on delete set null,
  add column if not exists kind text not null default 'text',
  add column if not exists images text[] not null default '{}',
  add column if not exists video_id uuid references public.space_media (id) on delete set null,
  add column if not exists live_id uuid references public.space_lives (id) on delete set null,
  add column if not exists cupping_group_id uuid references public.cupping_groups (id) on delete set null,
  add column if not exists lot_id uuid references public.lots (id) on delete set null,
  add column if not exists mentions uuid[] not null default '{}',
  add column if not exists tags text[] not null default '{}',
  add column if not exists pinned_at timestamptz,
  add column if not exists edited_at timestamptz;

do $$
declare c text;
begin
  for c in select conname from pg_constraint where conrelid = 'public.space_posts'::regclass and contype = 'c'
              and (pg_get_constraintdef(oid) like '%body%' or pg_get_constraintdef(oid) like '%kind%' or pg_get_constraintdef(oid) like '%images%') loop
    execute format('alter table public.space_posts drop constraint %I', c);
  end loop;
end $$;
alter table public.space_posts add constraint space_posts_kind_check check (kind in ('text', 'photo', 'video', 'live', 'cupping'));
alter table public.space_posts add constraint space_posts_body_check check (length(body) <= 5000);
alter table public.space_posts add constraint space_posts_images_check check (cardinality(images) <= 10);
alter table public.space_posts add constraint space_posts_content_check
  check (length(btrim(body)) > 0 or cardinality(images) > 0 or video_id is not null or live_id is not null or cupping_group_id is not null);
create index if not exists space_posts_space_time on public.space_posts (space_id, created_at desc);
create index if not exists space_posts_tags on public.space_posts using gin (tags);

-- authors and moderators keep their fields; validate attachments; derive kind and #topics
create or replace function public.space_post_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_img text; v_sys boolean := coalesce(current_setting('app.tenant_write', true), '') = 'on';
begin
  if tg_op = 'UPDATE' then
    new.pinned_at := case when v_sys or coalesce(current_setting('app.space_pin', true), '') = 'on' then new.pinned_at else old.pinned_at end;
    new.video_id := old.video_id; new.live_id := old.live_id; new.cupping_group_id := old.cupping_group_id;
    if new.body is distinct from old.body or new.images is distinct from old.images then new.edited_at := now(); end if;
  end if;
  if not v_sys then
    if new.cupping_group_id is not null and tg_op = 'INSERT' then raise exception 'cupping results are published by the group'; end if;
    foreach v_img in array new.images loop
      if split_part(v_img, '/', 1) is distinct from auth.uid()::text then raise exception 'photos must be your own uploads'; end if;
    end loop;
    if tg_op = 'INSERT' and new.video_id is not null and not exists (
      select 1 from space_media m where m.id = new.video_id and m.owner_id = auth.uid() and m.space_id = new.space_id) then
      raise exception 'that video belongs to another post or space';
    end if;
    if tg_op = 'INSERT' and new.live_id is not null and not exists (
      select 1 from space_lives l where l.id = new.live_id and l.host_id = auth.uid() and l.space_id = new.space_id) then
      raise exception 'that broadcast belongs to another space';
    end if;
  end if;
  if new.stream_id is not null and not exists (select 1 from space_streams st where st.id = new.stream_id and st.space_id = new.space_id) then
    raise exception 'that stream is in another space';
  end if;
  new.kind := case when new.cupping_group_id is not null then 'cupping' when new.live_id is not null then 'live'
                   when new.video_id is not null then 'video' when cardinality(new.images) > 0 then 'photo' else 'text' end;
  new.tags := coalesce((select array_agg(distinct lower(m[1])) from regexp_matches(new.body, '#([[:alnum:]_]{2,40})', 'g') as m), '{}');
  -- mentions: members of the space, or anyone when the space is public
  new.mentions := coalesce((select array_agg(distinct u) from unnest(new.mentions) u
                            where u is distinct from new.author_id and exists (select 1 from accounts a where a.user_id = u)
                              and (exists (select 1 from spaces s where s.id = new.space_id and s.persona_scope = 'all')
                                   or exists (select 1 from space_members m where m.space_id = new.space_id and m.user_id = u))), '{}');
  return new;
end $$;
-- named to run after space_stamp (triggers fire alphabetically), so author_id is already the caller
drop trigger if exists space_post_check on public.space_posts;
drop trigger if exists space_zz_post_check on public.space_posts;
create trigger space_zz_post_check before insert or update on public.space_posts for each row execute function public.space_post_check();

create or replace function public.space_post_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare s spaces; u uuid; f record;
begin
  select * into s from spaces where id = new.space_id;
  update spaces set last_activity_at = now() where id = new.space_id;
  foreach u in array new.mentions loop
    if tg_op = 'INSERT' or not (u = any (old.mentions)) then
      perform public.notify(u, 'mention', public.sender_name(new.author_id) || ' mentioned you in ' || s.name, new.body, '/app/feed?space=' || s.slug || '&post=' || new.id);
    end if;
  end loop;
  if tg_op = 'INSERT' and new.kind = 'live' then
    for f in select user_id from space_follows where space_id = s.id
             union select user_id from space_members where space_id = s.id and user_id is not null loop
      perform public.notify(f.user_id, 'live', public.sender_name(new.author_id) || ' is going live in ' || s.name, new.body, '/app/feed?space=' || s.slug || '&post=' || new.id);
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists space_post_after on public.space_posts;
create trigger space_post_after after insert or update of body, mentions on public.space_posts
  for each row when (new.author_id is not null) execute function public.space_post_after();

create or replace function public.space_pin(p_post uuid, p_on boolean) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_space uuid;
begin
  select space_id into v_space from space_posts where id = p_post;
  if v_space is null or not public.space_is_mod(v_space) then raise exception 'only the owner or a moderator pins' using errcode = '42501'; end if;
  perform set_config('app.space_pin', 'on', true);
  update space_posts set pinned_at = case when p_on then now() end where id = p_post;
  perform set_config('app.space_pin', 'off', true);
  return p_on;
end $$;
grant execute on function public.space_pin(uuid, boolean) to authenticated;

/* ================================================================ reactions and replies */

alter table public.space_likes add column if not exists reaction text not null default 'like';
alter table public.space_likes drop constraint if exists space_likes_reaction_check;
alter table public.space_likes add constraint space_likes_reaction_check check (reaction in ('like', 'love', 'fire', 'clap', 'coffee', 'insight'));
grant update on public.space_likes to authenticated;
drop policy if exists space_likes_update on public.space_likes;
create policy space_likes_update on public.space_likes for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.space_comments
  add column if not exists parent_id uuid references public.space_comments (id) on delete cascade,
  add column if not exists edited_at timestamptz;

create or replace function public.space_comment_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_parent uuid; v_post space_posts; s spaces;
begin
  update spaces set last_activity_at = now() where id = (select space_id from space_posts where id = new.post_id);
  if new.parent_id is null then return new; end if;
  select author_id into v_parent from space_comments where id = new.parent_id;
  select * into v_post from space_posts where id = new.post_id;
  select * into s from spaces where id = v_post.space_id;
  if v_parent is distinct from v_post.author_id then
    perform public.notify(v_parent, 'reply', public.sender_name(auth.uid()) || ' replied to you in ' || s.name, new.body, '/app/feed?space=' || s.slug || '&post=' || v_post.id);
  end if;
  return new;
end $$;
drop trigger if exists space_comment_after on public.space_comments;
create trigger space_comment_after after insert on public.space_comments for each row execute function public.space_comment_after();

-- a reply belongs to the same post
create or replace function public.space_comment_check() returns trigger
language plpgsql as $$
begin
  if new.parent_id is not null and not exists (select 1 from space_comments c where c.id = new.parent_id and c.post_id = new.post_id and c.parent_id is null) then
    raise exception 'replies go under a comment on the same post';
  end if;
  return new;
end $$;
drop trigger if exists space_comment_check on public.space_comments;
create trigger space_comment_check before insert on public.space_comments for each row execute function public.space_comment_check();

/* ================================================================ follows, reads, reports */

create table if not exists public.space_follows (
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, space_id)
);
alter table public.space_follows enable row level security;
drop policy if exists space_follows_own on public.space_follows;
create policy space_follows_own on public.space_follows for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.space_visible(space_id));
drop policy if exists space_follows_count on public.space_follows;
grant select, insert, delete on public.space_follows to authenticated;

create table if not exists public.space_reads (
  user_id uuid not null references auth.users (id) on delete cascade,
  space_id uuid not null references public.spaces (id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (user_id, space_id)
);
alter table public.space_reads enable row level security;
drop policy if exists space_reads_own on public.space_reads;
create policy space_reads_own on public.space_reads for select to authenticated using (user_id = auth.uid());
grant select on public.space_reads to authenticated;

create or replace function public.space_mark_seen(p_space uuid) returns void
language sql security definer set search_path = public as $$
  insert into space_reads (user_id, space_id, seen_at) select auth.uid(), p_space, now() where auth.uid() is not null
  on conflict (user_id, space_id) do update set seen_at = now();
$$;
grant execute on function public.space_mark_seen(uuid) to authenticated;

create table if not exists public.space_reports (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  target_kind text not null check (target_kind in ('post', 'comment')),
  target_id uuid not null,
  reporter_id uuid not null references auth.users (id) on delete cascade,
  reason text not null check (length(btrim(reason)) between 3 and 500),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (target_kind, target_id, reporter_id)
);
alter table public.space_reports enable row level security;
drop policy if exists space_reports_mods on public.space_reports;
create policy space_reports_mods on public.space_reports for select to authenticated using (public.space_is_mod(space_id) or reporter_id = auth.uid());
grant select on public.space_reports to authenticated;

create or replace function public.space_report(p_kind text, p_id uuid, p_reason text) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_space uuid; s spaces; m record;
begin
  if auth.uid() is null then raise exception 'sign in required' using errcode = '42501'; end if;
  if p_kind = 'post' then select space_id into v_space from space_posts where id = p_id;
  else select p.space_id into v_space from space_comments c join space_posts p on p.id = c.post_id where c.id = p_id; end if;
  if v_space is null or not public.space_can_read(v_space) then raise exception 'unknown %', p_kind; end if;
  insert into space_reports (space_id, target_kind, target_id, reporter_id, reason) values (v_space, p_kind, p_id, auth.uid(), btrim(p_reason))
  on conflict do nothing;
  select * into s from spaces where id = v_space;
  for m in select user_id from space_members where space_id = v_space and role in ('owner', 'moderator') and user_id is not null loop
    perform public.notify(m.user_id, 'report', 'A ' || p_kind || ' in ' || s.name || ' was reported', btrim(p_reason), '/app/feed?space=' || s.slug);
  end loop;
  return true;
end $$;
grant execute on function public.space_report(text, uuid, text) to authenticated;

-- following people: follows rows belong to the follower's profile (drops the local demo-parity write policies)
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'follows' and cmd <> 'SELECT' loop
    execute format('drop policy %I on public.follows', p.policyname);
  end loop;
end $$;
revoke insert, update, delete on public.follows from anon;
create unique index if not exists follows_pair on public.follows (follower_id, followed_id);
grant insert, delete on public.follows to authenticated;
drop policy if exists follows_own_insert on public.follows;
create policy follows_own_insert on public.follows for insert to authenticated
  with check (follower_id = (select profile_id from accounts where user_id = auth.uid()) and followed_id <> follower_id);
drop policy if exists follows_own_delete on public.follows;
create policy follows_own_delete on public.follows for delete to authenticated
  using (follower_id = (select profile_id from accounts where user_id = auth.uid()));

create or replace function public.follow_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.notify((select user_id from accounts where profile_id = new.followed_id limit 1), 'follow',
                        public.sender_name(auth.uid()) || ' started following you', '', '/app/feed?tab=spaces');
  return new;
end $$;
drop trigger if exists follow_notify on public.follows;
create trigger follow_notify after insert on public.follows for each row when (auth.uid() is not null) execute function public.follow_notify();

-- the main feed's composer: authors post as their own profile only
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'feed_posts' and cmd = 'INSERT' loop
    execute format('drop policy %I on public.feed_posts', p.policyname);
  end loop;
end $$;
revoke insert on public.feed_posts from anon;
create policy feed_posts_own_insert on public.feed_posts for insert to authenticated
  with check (author_id = (select profile_id from accounts where user_id = auth.uid()));

/* ================================================================ reading: one call per screen */

create or replace function public.space_post_json(p space_posts) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'spaceId', p.space_id, 'streamId', p.stream_id, 'kind', p.kind, 'body', p.body, 'images', to_jsonb(p.images),
    'tags', to_jsonb(p.tags), 'mentions', coalesce((select jsonb_agg(public.member_card(u)) from unnest(p.mentions) u), '[]'::jsonb),
    'createdAt', p.created_at, 'editedAt', p.edited_at, 'pinnedAt', p.pinned_at, 'hidden', p.hidden_at is not null, 'hiddenReason', p.hidden_reason,
    'author', coalesce(public.member_card(p.author_id), jsonb_build_object('name', p.author_label)),
    'space', (select jsonb_build_object('id', s.id, 'slug', s.slug, 'name', s.name, 'kind', s.kind) from spaces s where s.id = p.space_id),
    'reactions', coalesce((select jsonb_object_agg(r.reaction, r.n) from (select reaction, count(*) n from space_likes where post_id = p.id group by reaction) r), '{}'::jsonb),
    'reactionCount', (select count(*) from space_likes where post_id = p.id),
    'recentReactors', coalesce((select jsonb_agg(public.sender_name(l.user_id)) from (select user_id from space_likes where post_id = p.id order by created_at desc limit 2) l), '[]'::jsonb),
    'myReaction', (select reaction from space_likes where post_id = p.id and user_id = auth.uid()),
    'commentCount', (select count(*) from space_comments c where c.post_id = p.id and c.hidden_at is null),
    'video', (select jsonb_build_object('id', m.id, 'uid', m.uid, 'status', m.status, 'thumbnail', m.thumbnail, 'host', m.playback_host, 'duration', m.duration_s)
                from space_media m where m.id = p.video_id and (m.status = 'ready' or m.owner_id = auth.uid())),
    'live', (select jsonb_build_object('id', l.id, 'title', l.title, 'status', l.status, 'inputUid', l.input_uid, 'host', l.playback_host,
                                       'replayUid', l.replay_uid, 'startedAt', l.started_at, 'endedAt', l.ended_at, 'isHost', l.host_id = auth.uid())
               from space_lives l where l.id = p.live_id),
    'lot', (select jsonb_build_object('id', lo.id, 'name', lo.name, 'origin', lo.origin, 'process', lo.process) from lots lo where lo.id = p.lot_id),
    'cupping', (select jsonb_build_object('id', g.id, 'name', g.name, 'result', g.result, 'lot', (select name from lots where id = g.lot_id))
                  from cupping_groups g where g.id = p.cupping_group_id),
    'mine', p.author_id = auth.uid(),
    'canModerate', public.space_is_mod(p.space_id));
$$;
grant execute on function public.space_post_json(space_posts) to anon, authenticated;

-- a space's stream: pinned first, then newest; keyset pagination by created_at
create or replace function public.space_feed(p_space uuid, p_stream uuid default null, p_before timestamptz default null,
                                             p_limit int default 20, p_tag text default null) returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(public.space_post_json(x.post) order by x.pin_order, x.created_at desc), '[]'::jsonb) from (
    select p as post, p.created_at, case when p.pinned_at is not null and p_before is null then 0 else 1 end pin_order
      from space_posts p
     where p.space_id = p_space and (p_stream is null or p.stream_id = p_stream)
       and (p_tag is null or lower(p_tag) = any (p.tags))
       and (p_before is null or p.created_at < p_before)
     order by pin_order, p.created_at desc limit greatest(1, least(p_limit, 50))) x;
$$;
grant execute on function public.space_feed(uuid, uuid, timestamptz, int, text) to anon, authenticated;

-- one post (deep links)
create or replace function public.space_post_get(p_post uuid) returns jsonb
language sql stable set search_path = public as $$
  select public.space_post_json(p) from space_posts p where p.id = p_post;
$$;
grant execute on function public.space_post_get(uuid) to anon, authenticated;

-- Commons: posts from public spaces. 'latest' is newest first; 'top' ranks the last 14 days by
-- engagement with time decay (score / (age_h + 2)^1.5); 'following' is spaces you joined or follow
-- and the home spaces of people you follow.
create or replace function public.commons_feed(p_mode text default 'top', p_before timestamptz default null,
                                               p_offset int default 0, p_limit int default 20, p_tag text default null) returns jsonb
language plpgsql stable set search_path = public as $$
declare v_profile uuid := (select profile_id from accounts where user_id = auth.uid());
begin
  return coalesce((select jsonb_agg(public.space_post_json(x.post) order by x.score desc, x.created_at desc) from (
    select p as post, p.created_at,
           case when p_mode = 'top' then
             (1 + (select count(*) from space_likes l where l.post_id = p.id) + 2 * (select count(*) from space_comments c where c.post_id = p.id)
                + case when p.kind in ('video', 'live') then 2 else 0 end)
             / power(extract(epoch from now() - p.created_at) / 3600 + 2, 1.5)
           else extract(epoch from p.created_at) end as score
      from space_posts p join spaces s on s.id = p.space_id
     where p.hidden_at is null
       and (p_tag is null or lower(p_tag) = any (p.tags))
       and (p_before is null or p.created_at < p_before)
       and case p_mode
             when 'following' then exists (select 1 from space_members m where m.space_id = s.id and m.user_id = auth.uid())
                                or exists (select 1 from space_follows f where f.space_id = s.id and f.user_id = auth.uid())
                                or (s.home_of is not null and exists (select 1 from follows fo join accounts a on a.profile_id = fo.followed_id
                                                                      where fo.follower_id = v_profile and a.user_id = s.home_of))
             when 'top' then s.persona_scope = 'all' and p.created_at > now() - interval '14 days'
             else s.persona_scope = 'all' end
       and public.space_can_read(s.id)
     order by score desc, p.created_at desc
     offset greatest(0, p_offset) limit greatest(1, least(p_limit, 50))) x), '[]'::jsonb);
end $$;
grant execute on function public.commons_feed(text, timestamptz, int, int, text) to anon, authenticated;

create or replace function public.space_summary(s spaces) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', s.id, 'slug', s.slug, 'name', s.name, 'description', s.description, 'kind', s.kind, 'scope', s.persona_scope,
    'joinPolicy', s.join_policy, 'avatar', s.avatar_path, 'cover', s.cover_path, 'homeOf', s.home_of,
    'owner', public.member_card(s.account_id), 'lastActivityAt', s.last_activity_at,
    'memberCount', (select count(*) from space_members m where m.space_id = s.id),
    'followerCount', (select count(*) from space_follows f where f.space_id = s.id),
    'postsThisWeek', (select count(*) from space_posts p where p.space_id = s.id and p.created_at > now() - interval '7 days' and p.hidden_at is null),
    'memberPreview', coalesce((select jsonb_agg(public.member_card(m.user_id)) from (select user_id from space_members where space_id = s.id and user_id is not null order by created_at limit 5) m), '[]'::jsonb),
    'liveNow', (select jsonb_build_object('id', l.id, 'title', l.title) from space_lives l where l.space_id = s.id and l.status = 'live' order by l.started_at desc limit 1),
    'myRole', public.space_role(s.id),
    'following', exists (select 1 from space_follows f where f.space_id = s.id and f.user_id = auth.uid()),
    'canRead', public.space_can_read(s.id),
    'unread', case when auth.uid() is null then 0 else (select count(*) from space_posts p where p.space_id = s.id and p.hidden_at is null and p.author_id is distinct from auth.uid()
                     and p.created_at > coalesce((select r.seen_at from space_reads r where r.space_id = s.id and r.user_id = auth.uid()),
                                                 (select m.created_at from space_members m where m.space_id = s.id and m.user_id = auth.uid()),
                                                 (select f.created_at from space_follows f where f.space_id = s.id and f.user_id = auth.uid()), now())) end,
    'streams', coalesce((select jsonb_agg(jsonb_build_object('id', st.id, 'slug', st.slug, 'name', st.name, 'description', st.description) order by st.position, st.created_at)
                           from space_streams st where st.space_id = s.id), '[]'::jsonb));
$$;
grant execute on function public.space_summary(spaces) to anon, authenticated;

create or replace function public.space_get(p_slug text) returns jsonb
language sql stable set search_path = public as $$
  select public.space_summary(s) from spaces s where s.slug = p_slug;
$$;
grant execute on function public.space_get(text) to anon, authenticated;

-- mine: joined or followed, with unread counts and live badges
create or replace function public.my_spaces() returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(public.space_summary(s) order by (s.home_of = auth.uid()) desc nulls last, s.last_activity_at desc), '[]'::jsonb)
    from spaces s
   where auth.uid() is not null
     and (exists (select 1 from space_members m where m.space_id = s.id and m.user_id = auth.uid())
          or exists (select 1 from space_follows f where f.space_id = s.id and f.user_id = auth.uid()));
$$;
grant execute on function public.my_spaces() to authenticated;

-- discover: visible community spaces you are not in, live first, then by activity this week
create or replace function public.discover_spaces(p_q text default null, p_limit int default 24) returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(public.space_summary(x.sp) order by x.live desc, x.activity desc, x.last_activity_at desc), '[]'::jsonb) from (
    select s as sp, s.last_activity_at, exists (select 1 from space_lives l where l.space_id = s.id and l.status = 'live') live,
           (select count(*) from space_posts p where p.space_id = s.id and p.created_at > now() - interval '7 days')
             + (select count(*) from space_members m where m.space_id = s.id and m.created_at > now() - interval '7 days') activity
      from spaces s
     where s.kind in ('community', 'home')
       and (p_q is null or s.name ilike '%' || p_q || '%' or s.description ilike '%' || p_q || '%')
       and (auth.uid() is null or s.home_of is distinct from auth.uid())
       and not exists (select 1 from space_members m where m.space_id = s.id and m.user_id = auth.uid())
       and not exists (select 1 from space_follows f where f.space_id = s.id and f.user_id = auth.uid())
     order by live desc, activity desc, s.last_activity_at desc limit greatest(1, least(p_limit, 60))) x;
$$;
grant execute on function public.discover_spaces(text, int) to anon, authenticated;

create or replace function public.space_comments_for(p_post uuid) returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'parentId', c.parent_id, 'body', c.body, 'createdAt', c.created_at,
                                               'author', coalesce(public.member_card(c.author_id), jsonb_build_object('name', c.author_label)),
                                               'hidden', c.hidden_at is not null, 'mine', c.author_id = auth.uid()) order by c.created_at), '[]'::jsonb)
    from space_comments c where c.post_id = p_post;
$$;
grant execute on function public.space_comments_for(uuid) to anon, authenticated;

create or replace function public.trending_tags(p_limit int default 10) returns jsonb
language sql stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('tag', t, 'posts', n) order by n desc), '[]'::jsonb) from (
    select t, count(*) n from space_posts p join spaces s on s.id = p.space_id, unnest(p.tags) t
     where p.created_at > now() - interval '14 days' and p.hidden_at is null and s.persona_scope = 'all'
     group by t order by n desc limit greatest(1, least(p_limit, 30))) x;
$$;
grant execute on function public.trending_tags(int) to anon, authenticated;

/* ================================================================ cupping groups: flow */

create or replace function public.cupping_group_create(p_lot uuid, p_name text, p_session_at timestamptz default null,
    p_location text default '', p_protocol text default 'sca', p_roaster uuid default null, p_blind boolean default true,
    p_max int default 8, p_notes text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare g cupping_groups; lo lots; v_farmer uuid; v_space uuid; v_slug text; v_home uuid;
begin
  if auth.uid() is null then raise exception 'sign in required' using errcode = '42501'; end if;
  if not public.is_certified_cupper(auth.uid()) then
    raise exception 'only certified cuppers convene cupping groups — earn a cupper credential in Learn' using errcode = '42501';
  end if;
  select * into lo from lots where id = p_lot;
  if lo.id is null then raise exception 'unknown lot'; end if;
  select user_id into v_farmer from accounts where profile_id = lo.owner_id limit 1;
  if p_roaster is not null and not exists (select 1 from accounts where user_id = p_roaster and persona_tier = 'roaster') then
    raise exception 'pick a roaster account';
  end if;
  insert into cupping_groups (lot_id, convener_id, roaster_id, farmer_id, name, protocol, session_at, location, notes, blind, max_cuppers)
  values (p_lot, auth.uid(), p_roaster, v_farmer, btrim(p_name), p_protocol, p_session_at, coalesce(p_location, ''), coalesce(p_notes, ''), p_blind, p_max)
  returning * into g;
  insert into cupping_group_members (group_id, user_id, role) values (g.id, auth.uid(), 'convener');

  -- the group's own space: discussion, photos, videos, live from the cupping table
  v_slug := 'cupping-' || public.slugify(p_name) || '-' || left(replace(g.id::text, '-', ''), 6);
  perform set_config('app.tenant_write', 'on', true);
  insert into spaces (slug, name, owner_profile_id, persona_scope, description, account_id, join_policy, kind)
  values (v_slug, btrim(p_name), coalesce((select profile_id from accounts where user_id = auth.uid()), gen_random_uuid()), 'trade',
          'Cupping group for ' || lo.name || '. Members discuss, share photos and go live here; scores stay private until the group closes.',
          auth.uid(), 'invite', 'cupping')
  returning id into v_space;
  perform set_config('app.tenant_write', 'off', true);
  update cupping_groups set space_id = v_space where id = g.id;

  -- links to the farmer's and the roaster's home spaces, pending their acceptance
  if v_farmer is not null then
    v_home := public.ensure_home_space(v_farmer);
    insert into cupping_group_links (group_id, space_id, party) values (g.id, v_home, 'farmer');
    insert into space_members (space_id, member_label, role, user_id) values (v_space, public.sender_name(v_farmer), 'member', v_farmer) on conflict do nothing;
    perform public.notify(v_farmer, 'cupping', public.sender_name(auth.uid()) || ' opened a cupping group for your lot ' || lo.name,
                          'Accept the link to show the panel result in your space.', '/app/feed?tab=spaces&space=' || v_slug);
  end if;
  if p_roaster is not null then
    v_home := public.ensure_home_space(p_roaster);
    insert into cupping_group_links (group_id, space_id, party) values (g.id, v_home, 'roaster');
    insert into space_members (space_id, member_label, role, user_id) values (v_space, public.sender_name(p_roaster), 'member', p_roaster) on conflict do nothing;
    perform public.notify(p_roaster, 'cupping', public.sender_name(auth.uid()) || ' linked you to a cupping of ' || lo.name,
                          'Accept the link to show the panel result in your space.', '/app/feed?tab=spaces&space=' || v_slug);
  end if;
  return public.cupping_group_detail(g.id);
end $$;
grant execute on function public.cupping_group_create(uuid, text, timestamptz, text, text, uuid, boolean, int, text) to authenticated;

-- certified cuppers join as cuppers while seats are open; the convener can add observers
create or replace function public.cupping_group_join(p_group uuid) returns text
language plpgsql security definer set search_path = public as $$
declare g cupping_groups;
begin
  if auth.uid() is null then raise exception 'sign in required' using errcode = '42501'; end if;
  select * into g from cupping_groups where id = p_group for update;
  if g.id is null then raise exception 'unknown cupping group'; end if;
  if exists (select 1 from cupping_group_members where group_id = g.id and user_id = auth.uid()) then
    return (select role from cupping_group_members where group_id = g.id and user_id = auth.uid());
  end if;
  if not public.is_certified_cupper(auth.uid()) then raise exception 'scoring seats are for certified cuppers' using errcode = '42501'; end if;
  if g.status = 'closed' then raise exception 'this cupping group is closed'; end if;
  if (select count(*) from cupping_group_members where group_id = g.id and role in ('convener', 'cupper')) >= g.max_cuppers then
    raise exception 'the table is full';
  end if;
  insert into cupping_group_members (group_id, user_id, role) values (g.id, auth.uid(), 'cupper');
  insert into space_members (space_id, member_label, role, user_id) values (g.space_id, public.sender_name(auth.uid()), 'member', auth.uid()) on conflict do nothing;
  perform public.notify(g.convener_id, 'cupping', public.sender_name(auth.uid()) || ' joined ' || g.name, '', '/app/feed?tab=spaces&space=' || (select slug from spaces where id = g.space_id));
  return 'cupper';
end $$;
grant execute on function public.cupping_group_join(uuid) to authenticated;

create or replace function public.cupping_group_add(p_group uuid, p_user uuid, p_role text default 'observer') returns text
language plpgsql security definer set search_path = public as $$
declare g cupping_groups;
begin
  select * into g from cupping_groups where id = p_group;
  if g.convener_id is distinct from auth.uid() then raise exception 'only the convener adds people' using errcode = '42501'; end if;
  if p_role not in ('cupper', 'observer') then raise exception 'role is cupper or observer'; end if;
  if p_role = 'cupper' and not public.is_certified_cupper(p_user) then raise exception 'that member is not a certified cupper'; end if;
  if not exists (select 1 from accounts where user_id = p_user) then raise exception 'unknown member'; end if;
  insert into cupping_group_members (group_id, user_id, role) values (g.id, p_user, p_role)
  on conflict (group_id, user_id) do update set role = excluded.role;
  insert into space_members (space_id, member_label, role, user_id) values (g.space_id, public.sender_name(p_user), 'member', p_user) on conflict do nothing;
  perform public.notify(p_user, 'cupping', public.sender_name(auth.uid()) || ' added you to ' || g.name, 'Role: ' || p_role, '/app/feed?tab=spaces&space=' || (select slug from spaces where id = g.space_id));
  return p_role;
end $$;
grant execute on function public.cupping_group_add(uuid, uuid, text) to authenticated;

create or replace function public.cupping_group_start(p_group uuid) returns text
language plpgsql security definer set search_path = public as $$
declare g cupping_groups; m record;
begin
  select * into g from cupping_groups where id = p_group;
  if g.convener_id is distinct from auth.uid() then raise exception 'only the convener starts scoring' using errcode = '42501'; end if;
  if g.status <> 'open' then raise exception 'scoring has already started'; end if;
  update cupping_groups set status = 'scoring' where id = g.id;
  for m in select user_id from cupping_group_members where group_id = g.id and role = 'cupper' loop
    perform public.notify(m.user_id, 'cupping', 'Scoring is open: ' || g.name, 'Submit your form before the convener closes the table.', '/app/feed?tab=spaces&space=' || (select slug from spaces where id = g.space_id));
  end loop;
  return 'scoring';
end $$;
grant execute on function public.cupping_group_start(uuid) to authenticated;

-- SCA form: six quality attributes and overall 6.00–10.00 in quarters; uniformity, clean cup and
-- sweetness 0–10 in steps of 2; defects (taints ×2, faults ×4) subtracted.
create or replace function public.cupping_submit(p_group uuid, p_scores jsonb, p_descriptors text[] default '{}', p_notes text default '') returns jsonb
language plpgsql security definer set search_path = public as $$
declare g cupping_groups; k text; v numeric; v_total numeric := 0; v_defects numeric := coalesce((p_scores ->> 'defects')::numeric, 0);
begin
  select * into g from cupping_groups where id = p_group;
  if g.id is null then raise exception 'unknown cupping group'; end if;
  if not exists (select 1 from cupping_group_members where group_id = g.id and user_id = auth.uid() and role in ('convener', 'cupper')) then
    raise exception 'only cuppers at this table score' using errcode = '42501';
  end if;
  if not public.is_certified_cupper(auth.uid()) then raise exception 'your cupper credential is not active' using errcode = '42501'; end if;
  if g.status <> 'scoring' then raise exception 'scoring is not open'; end if;
  foreach k in array array['fragrance', 'flavor', 'aftertaste', 'acidity', 'body', 'balance', 'overall'] loop
    v := (p_scores ->> k)::numeric;
    if v is null or v < 6 or v > 10 or (v * 4) <> trunc(v * 4) then raise exception '% must be 6.00–10.00 in quarter points', k; end if;
    v_total := v_total + v;
  end loop;
  foreach k in array array['uniformity', 'clean_cup', 'sweetness'] loop
    v := (p_scores ->> k)::numeric;
    if v is null or v < 0 or v > 10 or mod(v, 2) <> 0 then raise exception '% must be 0–10 in steps of 2', k; end if;
    v_total := v_total + v;
  end loop;
  if v_defects < 0 or v_defects > 40 then raise exception 'defects must be 0–40'; end if;
  insert into cupping_group_scores (group_id, user_id, fragrance, flavor, aftertaste, acidity, body, balance, uniformity, clean_cup, sweetness, overall, defects, total, descriptors, notes)
  values (g.id, auth.uid(), (p_scores ->> 'fragrance')::numeric, (p_scores ->> 'flavor')::numeric, (p_scores ->> 'aftertaste')::numeric,
          (p_scores ->> 'acidity')::numeric, (p_scores ->> 'body')::numeric, (p_scores ->> 'balance')::numeric, (p_scores ->> 'uniformity')::numeric,
          (p_scores ->> 'clean_cup')::numeric, (p_scores ->> 'sweetness')::numeric, (p_scores ->> 'overall')::numeric, v_defects,
          v_total - v_defects, coalesce((select array_agg(distinct lower(btrim(d))) from unnest(p_descriptors) d where length(btrim(d)) between 1 and 40), '{}'),
          coalesce(p_notes, ''))
  on conflict (group_id, user_id) do update set fragrance = excluded.fragrance, flavor = excluded.flavor, aftertaste = excluded.aftertaste,
    acidity = excluded.acidity, body = excluded.body, balance = excluded.balance, uniformity = excluded.uniformity, clean_cup = excluded.clean_cup,
    sweetness = excluded.sweetness, overall = excluded.overall, defects = excluded.defects, total = excluded.total,
    descriptors = excluded.descriptors, notes = excluded.notes, submitted_at = now();
  return jsonb_build_object('total', v_total - v_defects);
end $$;
grant execute on function public.cupping_submit(uuid, jsonb, text[], text) to authenticated;

-- publish the result into an accepted linked space (system post by the convener)
create or replace function public.cupping_publish(p_link uuid) returns void
language plpgsql security definer set search_path = public as $$
declare l cupping_group_links; g cupping_groups; v_post uuid;
begin
  select * into l from cupping_group_links where id = p_link;
  select * into g from cupping_groups where id = l.group_id;
  if l.status <> 'accepted' or g.status <> 'closed' or l.published_post is not null then return; end if;
  perform set_config('app.tenant_write', 'on', true);
  insert into space_posts (space_id, author_label, author_id, body, cupping_group_id, lot_id)
  values (l.space_id, public.sender_name(g.convener_id), g.convener_id,
          'Panel result for ' || (select name from lots where id = g.lot_id) || ': ' || (g.result ->> 'mean') || ' (' || (g.result ->> 'cuppers') || case when (g.result ->> 'cuppers') = '1' then ' cupper, ' else ' cuppers, ' end || upper(g.protocol) || ').',
          g.id, g.lot_id)
  returning id into v_post;
  perform set_config('app.tenant_write', 'off', true);
  update cupping_group_links set published_post = v_post where id = l.id;
end $$;
revoke all on function public.cupping_publish(uuid) from public, anon, authenticated;

create or replace function public.cupping_group_close(p_group uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g cupping_groups; v_result jsonb; v_n int; l record; m record; v_profile uuid;
begin
  select * into g from cupping_groups where id = p_group for update;
  if g.convener_id is distinct from auth.uid() then raise exception 'only the convener closes the table' using errcode = '42501'; end if;
  if g.status <> 'scoring' then raise exception 'start scoring before closing'; end if;
  select count(*) into v_n from cupping_group_scores where group_id = g.id;
  if v_n = 0 then raise exception 'no scores yet'; end if;
  select jsonb_build_object(
           'cuppers', count(*), 'mean', round(avg(total), 2), 'median', round(percentile_cont(0.5) within group (order by total)::numeric, 2),
           'min', min(total), 'max', max(total), 'sd', round(coalesce(stddev_samp(total), 0), 2),
           'attributes', jsonb_build_object('fragrance', round(avg(fragrance), 2), 'flavor', round(avg(flavor), 2), 'aftertaste', round(avg(aftertaste), 2),
                                            'acidity', round(avg(acidity), 2), 'body', round(avg(body), 2), 'balance', round(avg(balance), 2),
                                            'uniformity', round(avg(uniformity), 2), 'clean_cup', round(avg(clean_cup), 2), 'sweetness', round(avg(sweetness), 2),
                                            'overall', round(avg(overall), 2), 'defects', round(avg(defects), 2)),
           'descriptors', coalesce((select jsonb_agg(d order by n desc) from (select d, count(*) n from cupping_group_scores s2, unnest(s2.descriptors) d
                                                                             where s2.group_id = g.id group by d order by n desc limit 8) t), '[]'::jsonb))
    into v_result from cupping_group_scores where group_id = g.id;
  update cupping_groups set status = 'closed', closed_at = now(), result = v_result where id = g.id returning * into g;

  -- the lot's public record: one panel row
  select profile_id into v_profile from accounts where user_id = g.convener_id;
  insert into cupping_scores (lot_id, panelist_id, fragrance, aroma, flavor, aftertaste, acidity, body, balance, uniformity, clean_cup, sweetness, overall, total_score, notes)
  values (g.lot_id, v_profile, (v_result #>> '{attributes,fragrance}')::numeric, (v_result #>> '{attributes,fragrance}')::numeric,
          (v_result #>> '{attributes,flavor}')::numeric, (v_result #>> '{attributes,aftertaste}')::numeric, (v_result #>> '{attributes,acidity}')::numeric,
          (v_result #>> '{attributes,body}')::numeric, (v_result #>> '{attributes,balance}')::numeric, (v_result #>> '{attributes,uniformity}')::numeric,
          (v_result #>> '{attributes,clean_cup}')::numeric, (v_result #>> '{attributes,sweetness}')::numeric, (v_result #>> '{attributes,overall}')::numeric,
          (v_result ->> 'mean')::numeric, 'Panel of ' || (v_result ->> 'cuppers') || ' (' || g.name || ')');

  -- the group's own space gets the result; linked spaces get it once accepted
  perform set_config('app.tenant_write', 'on', true);
  insert into space_posts (space_id, author_label, author_id, body, cupping_group_id, lot_id)
  values (g.space_id, public.sender_name(g.convener_id), g.convener_id, 'Table closed. Panel mean ' || (v_result ->> 'mean') || '.', g.id, g.lot_id);
  perform set_config('app.tenant_write', 'off', true);
  for l in select id from cupping_group_links where group_id = g.id and status = 'accepted' loop
    perform public.cupping_publish(l.id);
  end loop;
  for m in select user_id from cupping_group_members where group_id = g.id union select g.farmer_id union select g.roaster_id loop
    perform public.notify(m.user_id, 'cupping', g.name || ' closed: ' || (v_result ->> 'mean'), (v_result ->> 'cuppers') || case when (v_result ->> 'cuppers') = '1' then ' cupper' else ' cuppers' end || ' scored this lot.',
                          '/app/feed?tab=spaces&space=' || (select slug from spaces where id = g.space_id));
  end loop;
  return v_result;
end $$;
grant execute on function public.cupping_group_close(uuid) to authenticated;

create or replace function public.cupping_link_decide(p_link uuid, p_accept boolean) returns text
language plpgsql security definer set search_path = public as $$
declare l cupping_group_links;
begin
  select * into l from cupping_group_links where id = p_link;
  if l.id is null or (select account_id from spaces where id = l.space_id) is distinct from auth.uid() then
    raise exception 'only the space owner decides' using errcode = '42501';
  end if;
  update cupping_group_links set status = case when p_accept then 'accepted' else 'declined' end, decided_at = now() where id = l.id;
  if p_accept then perform public.cupping_publish(l.id); end if;
  return case when p_accept then 'accepted' else 'declined' end;
end $$;
grant execute on function public.cupping_link_decide(uuid, boolean) to authenticated;

create or replace function public.cupping_group_detail(p_group uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', g.id, 'name', g.name, 'protocol', g.protocol, 'sessionAt', g.session_at, 'location', g.location, 'notes', g.notes,
    'blind', g.blind, 'maxCuppers', g.max_cuppers, 'status', g.status, 'result', g.result, 'closedAt', g.closed_at,
    'lot', (select jsonb_build_object('id', lo.id, 'name', lo.name, 'origin', lo.origin, 'process', lo.process, 'variety', lo.variety) from lots lo where lo.id = g.lot_id),
    'space', (select jsonb_build_object('id', s.id, 'slug', s.slug, 'name', s.name) from spaces s where s.id = g.space_id),
    'convener', public.member_card(g.convener_id), 'farmer', public.member_card(g.farmer_id), 'roaster', public.member_card(g.roaster_id),
    'members', coalesce((select jsonb_agg(public.member_card(m.user_id) || jsonb_build_object('role', m.role,
                          'submitted', exists (select 1 from cupping_group_scores sc where sc.group_id = g.id and sc.user_id = m.user_id)) order by m.joined_at)
                          from cupping_group_members m where m.group_id = g.id), '[]'::jsonb),
    'links', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'party', l.party, 'status', l.status,
                          'space', (select jsonb_build_object('slug', s.slug, 'name', s.name) from spaces s where s.id = l.space_id),
                          'canDecide', (select account_id from spaces where id = l.space_id) = auth.uid()))
                          from cupping_group_links l where l.group_id = g.id), '[]'::jsonb),
    'myRole', (select role from cupping_group_members where group_id = g.id and user_id = auth.uid()),
    'iAmCertified', public.is_certified_cupper(auth.uid()),
    'myScore', (select to_jsonb(sc) - 'user_id' - 'group_id' from cupping_group_scores sc where sc.group_id = g.id and sc.user_id = auth.uid()),
    'scores', case when g.status = 'closed' or not g.blind then
                coalesce((select jsonb_agg(jsonb_build_object('cupper', case when g.blind then 'Cupper ' || r.n else public.sender_name(r.user_id) end,
                                                              'total', r.total, 'descriptors', to_jsonb(r.descriptors)) order by r.n)
                            from (select sc.*, row_number() over (order by sc.submitted_at) n from cupping_group_scores sc where sc.group_id = g.id) r
                           where public.cupping_party(g.id)), '[]'::jsonb) end)
  from cupping_groups g where g.id = p_group
    and (g.status = 'closed' or (auth.uid() is not null and coalesce(public.my_persona(), 'consumer') <> 'consumer')
         or auth.uid() in (g.convener_id, g.roaster_id, g.farmer_id));
$$;
grant execute on function public.cupping_group_detail(uuid) to anon, authenticated;

-- groups shown in a space: its own group, or groups linked to it (pending links only to the owner)
create or replace function public.cupping_groups_for_space(p_space uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.cupping_group_detail(g.id) order by g.created_at desc), '[]'::jsonb)
    from cupping_groups g
   where g.space_id = p_space
      or exists (select 1 from cupping_group_links l where l.group_id = g.id and l.space_id = p_space
                  and (l.status = 'accepted' or (select account_id from spaces where id = p_space) = auth.uid()));
$$;
grant execute on function public.cupping_groups_for_space(uuid) to anon, authenticated;

-- open tables a certified cupper can join, and the lots they can convene on
create or replace function public.cupping_groups_open() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.cupping_group_detail(g.id) order by g.session_at nulls last, g.created_at desc), '[]'::jsonb)
    from cupping_groups g where g.status in ('open', 'scoring') and auth.uid() is not null;
$$;
grant execute on function public.cupping_groups_open() to authenticated;

create or replace function public.roaster_search(p_q text default '') returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public.member_card(a.user_id)), '[]'::jsonb) from (
    select user_id from accounts where persona_tier = 'roaster' and auth.uid() is not null
       and (coalesce(p_q, '') = '' or business_name ilike '%' || p_q || '%' or display_name ilike '%' || p_q || '%')
     order by business_name nulls last limit 20) a;
$$;
grant execute on function public.roaster_search(text) to authenticated;

notify pgrst, 'reload schema';
commit;
