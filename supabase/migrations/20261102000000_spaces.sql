-- HumHub patterns for Feed · Spaces (OSS embedding status, priority 12):
--   * memberships belong to accounts (space_members.user_id), with roles owner / moderator / member;
--   * who reads a stream is decided in the database: 'all' anyone, 'trade' signed-in non-consumers,
--     'farmer' farmer accounts — and members always;
--   * comments, likes, images (Storage bucket space-images, one folder per uploader);
--   * owner moderation: hide a post or comment with a reason (the author still sees it, marked);
--   * invite links for invite-only spaces;
--   * notifications in-app (notifications table) and, when the member opted in, by email
--     (transactional email_queue rows — no tracking pixel, no list footer).
-- Sample rows (account_id / user_id null) stay readable and read-only.

begin;

alter table public.spaces
  add column if not exists account_id uuid references auth.users (id) on delete cascade,
  add column if not exists join_policy text not null default 'open' check (join_policy in ('open', 'invite'));
alter table public.space_members
  add column if not exists user_id uuid references auth.users (id) on delete cascade;
alter table public.space_posts
  add column if not exists author_id uuid references auth.users (id) on delete set null,
  add column if not exists image_path text,
  add column if not exists hidden_at timestamptz,
  add column if not exists hidden_reason text;
alter table public.accounts
  add column if not exists notify_email boolean not null default false;

do $$
declare c text;
begin
  for c in select conname from pg_constraint where conrelid = 'public.space_members'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%role%' loop
    execute format('alter table public.space_members drop constraint %I', c);
  end loop;
end $$;
alter table public.space_members add constraint space_members_role_check check (role in ('owner', 'moderator', 'member'));

create unique index if not exists space_members_user on public.space_members (space_id, user_id) where user_id is not null;
create unique index if not exists spaces_slug_unique on public.spaces (slug);

create table if not exists public.space_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.space_posts (id) on delete cascade,
  author_id uuid references auth.users (id) on delete set null,
  author_label text not null,
  body text not null check (length(btrim(body)) between 1 and 1000),
  hidden_at timestamptz, hidden_reason text,
  created_at timestamptz not null default now()
);
create table if not exists public.space_likes (
  post_id uuid not null references public.space_posts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create table if not exists public.space_invites (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.spaces (id) on delete cascade,
  code text not null unique default encode(extensions.gen_random_bytes(12), 'hex'),
  created_by uuid not null references auth.users (id) on delete cascade,
  max_uses int not null default 20 check (max_uses between 1 and 500),
  uses int not null default 0,
  expires_at timestamptz not null default now() + interval '14 days',
  created_at timestamptz not null default now()
);
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('comment', 'like', 'post', 'join', 'moderation', 'invite')),
  title text not null,
  body text not null default '',
  link text,
  actor_id uuid references auth.users (id) on delete set null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user on public.notifications (user_id, created_at desc);

/* ---------------------------------------------------------------- who may read */

create or replace function public.my_persona() returns text
language sql stable security definer set search_path = public as $$
  select persona_tier from accounts where user_id = auth.uid();
$$;

create or replace function public.space_role(p_space uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when s.account_id = auth.uid() then 'owner'
              else (select m.role from space_members m where m.space_id = s.id and m.user_id = auth.uid() limit 1) end
    from spaces s where s.id = p_space;
$$;

-- The space itself (name, description) is visible unless it is farmer-only.
create or replace function public.space_visible(p_space uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from spaces s where s.id = p_space
                  and (s.persona_scope <> 'farmer' or public.my_persona() = 'farmer' or public.space_role(s.id) is not null));
$$;

-- The stream: by scope, and members always.
create or replace function public.space_can_read(p_space uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from spaces s where s.id = p_space and (
    public.space_role(s.id) is not null
    or s.persona_scope = 'all'
    or (s.persona_scope = 'trade' and auth.uid() is not null and coalesce(public.my_persona(), 'consumer') <> 'consumer')
    or (s.persona_scope = 'farmer' and public.my_persona() = 'farmer')));
$$;

create or replace function public.space_is_mod(p_space uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.space_role(p_space) in ('owner', 'moderator'), false);
$$;

/* ---------------------------------------------------------------- RLS */

alter table public.space_comments enable row level security;
alter table public.space_likes enable row level security;
alter table public.space_invites enable row level security;
alter table public.notifications enable row level security;

do $$
declare t text; p record;
begin
  foreach t in array array['spaces', 'space_members', 'space_posts', 'space_comments', 'space_likes', 'space_invites', 'notifications'] loop
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
  end loop;
end $$;

revoke insert, update, delete on public.spaces, public.space_members, public.space_posts from anon;
grant select on public.spaces, public.space_members, public.space_posts, public.space_comments, public.space_likes to anon, authenticated;
grant insert, update, delete on public.spaces, public.space_posts, public.space_comments to authenticated;
grant insert, delete on public.space_likes to authenticated;
grant delete on public.space_members to authenticated;
grant select, update on public.notifications to authenticated;
grant select on public.space_invites to authenticated;

-- inlined (not space_visible): the helper's snapshot cannot see a row being inserted (RETURNING)
create policy spaces_read on public.spaces for select to anon, authenticated
  using (persona_scope <> 'farmer' or account_id = auth.uid() or public.my_persona() = 'farmer'
         or exists (select 1 from space_members m where m.space_id = id and m.user_id = auth.uid()));
create policy spaces_insert on public.spaces for insert to authenticated with check (account_id = auth.uid());
create policy spaces_update on public.spaces for update to authenticated using (account_id = auth.uid()) with check (account_id = auth.uid());
create policy spaces_delete on public.spaces for delete to authenticated using (account_id = auth.uid());

create policy space_members_read on public.space_members for select to anon, authenticated using (public.space_visible(space_id));
-- leave (not the owner) or the owner removes someone; joining goes through space_join
create policy space_members_delete on public.space_members for delete to authenticated
  using (user_id is not null and role <> 'owner' and (user_id = auth.uid() or public.space_role(space_id) = 'owner'));

create policy space_posts_read on public.space_posts for select to anon, authenticated
  using (public.space_can_read(space_id) and (hidden_at is null or author_id = auth.uid() or public.space_is_mod(space_id)));
create policy space_posts_insert on public.space_posts for insert to authenticated
  with check (author_id = auth.uid() and public.space_role(space_id) is not null and hidden_at is null);
create policy space_posts_update on public.space_posts for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid() and hidden_at is null);
create policy space_posts_delete on public.space_posts for delete to authenticated
  using (author_id = auth.uid() or public.space_is_mod(space_id));

create policy space_comments_read on public.space_comments for select to anon, authenticated
  using (exists (select 1 from space_posts p where p.id = post_id and public.space_can_read(p.space_id))
         and (hidden_at is null or author_id = auth.uid()
              or exists (select 1 from space_posts p where p.id = post_id and public.space_is_mod(p.space_id))));
create policy space_comments_insert on public.space_comments for insert to authenticated
  with check (author_id = auth.uid() and hidden_at is null
              and exists (select 1 from space_posts p where p.id = post_id and p.hidden_at is null and public.space_role(p.space_id) is not null));
create policy space_comments_delete on public.space_comments for delete to authenticated
  using (author_id = auth.uid() or exists (select 1 from space_posts p where p.id = post_id and public.space_is_mod(p.space_id)));

create policy space_likes_read on public.space_likes for select to anon, authenticated
  using (exists (select 1 from space_posts p where p.id = post_id and public.space_can_read(p.space_id)));
create policy space_likes_insert on public.space_likes for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from space_posts p where p.id = post_id and p.hidden_at is null and public.space_can_read(p.space_id)));
create policy space_likes_delete on public.space_likes for delete to authenticated using (user_id = auth.uid());

create policy space_invites_read on public.space_invites for select to authenticated using (public.space_is_mod(space_id));

create policy notifications_read on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_update on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

/* ---------------------------------------------------------------- stamps */

-- author identity comes from the account, never the client
create or replace function public.space_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('app.tenant_write', true), '') = 'on' then return new; end if;
  if tg_table_name = 'spaces' then
    new.account_id := auth.uid();
    if tg_op = 'INSERT' then new.owner_profile_id := (select profile_id from accounts where user_id = auth.uid()); end if;
  elsif tg_table_name = 'space_posts' then
    new.author_id := auth.uid();
    new.author_label := public.sender_name(auth.uid());
    if tg_op = 'UPDATE' then new.hidden_at := old.hidden_at; new.hidden_reason := old.hidden_reason; new.space_id := old.space_id; end if;
  elsif tg_table_name = 'space_comments' then
    new.author_id := auth.uid();
    new.author_label := public.sender_name(auth.uid());
  end if;
  return new;
end $$;
drop trigger if exists space_stamp on public.spaces;
create trigger space_stamp before insert or update on public.spaces for each row execute function public.space_stamp();
drop trigger if exists space_stamp on public.space_posts;
create trigger space_stamp before insert or update on public.space_posts for each row execute function public.space_stamp();
drop trigger if exists space_stamp on public.space_comments;
create trigger space_stamp before insert on public.space_comments for each row execute function public.space_stamp();

-- the creator becomes the owner member
create or replace function public.space_owner_member() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.account_id is not null then
    insert into space_members (space_id, member_label, role, user_id) values (new.id, public.sender_name(new.account_id), 'owner', new.account_id)
    on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists space_owner_member on public.spaces;
create trigger space_owner_member after insert on public.spaces for each row execute function public.space_owner_member();

/* ---------------------------------------------------------------- notifications */

create or replace function public.notify(p_user uuid, p_kind text, p_title text, p_body text, p_link text) returns void
language plpgsql security definer set search_path = public as $$
declare v_email text; v_opt boolean;
begin
  if p_user is null or p_user = auth.uid() then return; end if;
  insert into notifications (user_id, kind, title, body, link, actor_id) values (p_user, p_kind, p_title, left(p_body, 500), p_link, auth.uid());
  select a.notify_email, u.email into v_opt, v_email from accounts a join auth.users u on u.id = a.user_id where a.user_id = p_user;
  if coalesce(v_opt, false) and v_email is not null then
    insert into email_queue (account_id, kind, to_email, from_name, subject, body)
    values (p_user, 'notification', v_email, 'Auctum', p_title, left(p_body, 1500) || coalesce(E'\n\nOpen: ' || p_link, '') || E'\n\nYou receive this because email notifications are on in your account settings.');
  end if;
end $$;
revoke all on function public.notify(uuid, text, text, text, text) from public, anon, authenticated;

create or replace function public.space_notify() returns trigger
language plpgsql security definer set search_path = public as $$
declare p space_posts; s spaces; m record;
begin
  if tg_table_name = 'space_comments' then
    select * into p from space_posts where id = new.post_id;
    select * into s from spaces where id = p.space_id;
    perform public.notify(p.author_id, 'comment', public.sender_name(auth.uid()) || ' commented in ' || s.name, new.body, '/app/feed?space=' || s.slug);
  elsif tg_table_name = 'space_likes' then
    select * into p from space_posts where id = new.post_id;
    select * into s from spaces where id = p.space_id;
    perform public.notify(p.author_id, 'like', public.sender_name(auth.uid()) || ' liked your post in ' || s.name, left(p.body, 140), '/app/feed?space=' || s.slug);
  elsif tg_table_name = 'space_posts' then
    select * into s from spaces where id = new.space_id;
    for m in select user_id from space_members where space_id = s.id and user_id is not null and role in ('owner', 'moderator') loop
      perform public.notify(m.user_id, 'post', public.sender_name(auth.uid()) || ' posted in ' || s.name, new.body, '/app/feed?space=' || s.slug);
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists space_notify on public.space_comments;
create trigger space_notify after insert on public.space_comments for each row execute function public.space_notify();
drop trigger if exists space_notify on public.space_likes;
create trigger space_notify after insert on public.space_likes for each row execute function public.space_notify();
drop trigger if exists space_notify on public.space_posts;
create trigger space_notify after insert on public.space_posts for each row when (new.author_id is not null) execute function public.space_notify();

/* ---------------------------------------------------------------- RPCs */

create or replace function public.space_join(p_space uuid, p_code text default null) returns text
language plpgsql security definer set search_path = public as $$
declare s spaces; i space_invites;
begin
  if auth.uid() is null then raise exception 'sign in to join a space' using errcode = '42501'; end if;
  select * into s from spaces where id = p_space;
  if s.id is null or not public.space_visible(s.id) then raise exception 'unknown space'; end if;
  if public.space_role(s.id) is not null then return public.space_role(s.id); end if;
  if p_code is not null then
    select * into i from space_invites where code = p_code and space_id = s.id for update;
    if i.id is null or i.expires_at < now() or i.uses >= i.max_uses then raise exception 'this invite link has expired or is used up'; end if;
    update space_invites set uses = uses + 1 where id = i.id;
  elsif s.join_policy = 'invite' then
    raise exception 'this space is invite-only — ask its owner for a link';
  elsif not public.space_can_read(s.id) then
    raise exception 'this space is for % accounts', case s.persona_scope when 'trade' then 'trade' else 'farmer' end;
  end if;
  insert into space_members (space_id, member_label, role, user_id) values (s.id, public.sender_name(auth.uid()), 'member', auth.uid());
  perform public.notify(s.account_id, 'join', public.sender_name(auth.uid()) || ' joined ' || s.name, '', '/app/feed?space=' || s.slug);
  return 'member';
end $$;

create or replace function public.space_invite(p_space uuid, p_max_uses int default 20, p_days int default 14) returns jsonb
language plpgsql security definer set search_path = public as $$
declare i space_invites; s spaces;
begin
  if not public.space_is_mod(p_space) then raise exception 'only the owner or a moderator invites' using errcode = '42501'; end if;
  select * into s from spaces where id = p_space;
  insert into space_invites (space_id, created_by, max_uses, expires_at) values (p_space, auth.uid(), p_max_uses, now() + make_interval(days => greatest(1, least(p_days, 90))))
  returning * into i;
  return jsonb_build_object('code', i.code, 'link', '/app/feed?space=' || s.slug || '&invite=' || i.code, 'expiresAt', i.expires_at, 'maxUses', i.max_uses);
end $$;

create or replace function public.space_invite_lookup(p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('spaceId', s.id, 'slug', s.slug, 'name', s.name, 'valid', i.expires_at > now() and i.uses < i.max_uses)
    from space_invites i join spaces s on s.id = i.space_id where i.code = p_code;
$$;

create or replace function public.space_set_role(p_space uuid, p_user uuid, p_role text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if public.space_role(p_space) <> 'owner' then raise exception 'only the owner assigns moderators' using errcode = '42501'; end if;
  if p_role not in ('member', 'moderator') then raise exception 'member or moderator'; end if;
  update space_members set role = p_role where space_id = p_space and user_id = p_user and role <> 'owner';
  if not found then raise exception 'not a member'; end if;
  return p_role;
end $$;

-- Hide or restore a post/comment (owner/moderator). The author sees it marked; others do not.
create or replace function public.space_moderate(p_kind text, p_id uuid, p_reason text, p_hide boolean default true) returns text
language plpgsql security definer set search_path = public as $$
declare v_space uuid; v_author uuid; v_name text;
begin
  if p_kind = 'post' then
    select space_id, author_id into v_space, v_author from space_posts where id = p_id;
  elsif p_kind = 'comment' then
    select p.space_id, c.author_id into v_space, v_author from space_comments c join space_posts p on p.id = c.post_id where c.id = p_id;
  else raise exception 'post or comment';
  end if;
  if v_space is null or not public.space_is_mod(v_space) then raise exception 'only the owner or a moderator moderates' using errcode = '42501'; end if;
  if p_hide and length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'say why (the author sees the reason)'; end if;
  perform set_config('app.tenant_write', 'on', true);
  if p_kind = 'post' then
    update space_posts set hidden_at = case when p_hide then now() end, hidden_reason = case when p_hide then btrim(p_reason) end where id = p_id;
  else
    update space_comments set hidden_at = case when p_hide then now() end, hidden_reason = case when p_hide then btrim(p_reason) end where id = p_id;
  end if;
  perform set_config('app.tenant_write', 'off', true);
  select name into v_name from spaces where id = v_space;
  if p_hide then
    perform public.notify(v_author, 'moderation', 'Your ' || p_kind || ' in ' || v_name || ' was hidden', 'Reason: ' || btrim(p_reason), null);
  end if;
  return case when p_hide then 'hidden' else 'visible' end;
end $$;

create or replace function public.set_notify_email(p_on boolean) returns boolean
language sql security definer set search_path = public as $$
  update accounts set notify_email = p_on where user_id = auth.uid() returning notify_email;
$$;

revoke all on function public.space_join(uuid, text), public.space_invite(uuid, int, int), public.space_set_role(uuid, uuid, text),
  public.space_moderate(text, uuid, text, boolean), public.set_notify_email(boolean) from public, anon;
grant execute on function public.space_join(uuid, text), public.space_invite(uuid, int, int), public.space_set_role(uuid, uuid, text),
  public.space_moderate(text, uuid, text, boolean), public.set_notify_email(boolean) to authenticated;
grant execute on function public.space_invite_lookup(text), public.space_can_read(uuid), public.space_visible(uuid), public.space_role(uuid), public.space_is_mod(uuid), public.my_persona() to anon, authenticated;

/* ---------------------------------------------------------------- images */

do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('space-images', 'space-images', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
    drop policy if exists space_images_write on storage.objects;
    create policy space_images_write on storage.objects for insert to authenticated
      with check (bucket_id = 'space-images' and (storage.foldername(name))[1] = auth.uid()::text);
    drop policy if exists space_images_delete on storage.objects;
    create policy space_images_delete on storage.objects for delete to authenticated
      using (bucket_id = 'space-images' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
end $$;

commit;

notify pgrst, 'reload schema';
