-- HumHub "partly built" item: allow documents in Spaces, not only photos and video. A farm,
-- co-op or shop can now attach a PDF or spreadsheet to a space post (a lab report, a
-- certification, a price list) the same way they already attach a photo.
begin;

alter table public.space_posts add column if not exists documents jsonb not null default '[]'::jsonb;
alter table public.space_posts add constraint space_posts_documents_check check (jsonb_array_length(documents) <= 5);

alter table public.space_posts drop constraint if exists space_posts_content_check;
alter table public.space_posts add constraint space_posts_content_check
  check (length(btrim(body)) > 0 or cardinality(images) > 0 or video_id is not null or live_id is not null or cupping_group_id is not null or jsonb_array_length(documents) > 0);

alter table public.space_posts drop constraint if exists space_posts_kind_check;
alter table public.space_posts add constraint space_posts_kind_check check (kind in ('text', 'photo', 'video', 'live', 'cupping', 'document'));

create or replace function public.space_post_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_img text; v_doc jsonb; v_sys boolean := coalesce(current_setting('app.tenant_write', true), '') = 'on';
begin
  if tg_op = 'UPDATE' then
    new.pinned_at := case when v_sys or coalesce(current_setting('app.space_pin', true), '') = 'on' then new.pinned_at else old.pinned_at end;
    new.video_id := old.video_id; new.live_id := old.live_id; new.cupping_group_id := old.cupping_group_id;
    if new.body is distinct from old.body or new.images is distinct from old.images or new.documents is distinct from old.documents then new.edited_at := now(); end if;
  end if;
  if not v_sys then
    if new.cupping_group_id is not null and tg_op = 'INSERT' then raise exception 'cupping results are published by the group'; end if;
    foreach v_img in array new.images loop
      if split_part(v_img, '/', 1) is distinct from auth.uid()::text then raise exception 'photos must be your own uploads'; end if;
    end loop;
    for v_doc in select jsonb_array_elements(new.documents) loop
      if split_part(v_doc ->> 'path', '/', 1) is distinct from auth.uid()::text then raise exception 'documents must be your own uploads'; end if;
      if coalesce(v_doc ->> 'path', '') = '' or coalesce(v_doc ->> 'name', '') = '' then raise exception 'a document needs a path and a name'; end if;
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
                   when new.video_id is not null then 'video' when cardinality(new.images) > 0 then 'photo'
                   when jsonb_array_length(new.documents) > 0 then 'document' else 'text' end;
  new.tags := coalesce((select array_agg(distinct lower(m[1])) from regexp_matches(new.body, '#([[:alnum:]_]{2,40})', 'g') as m), '{}');
  new.mentions := coalesce((select array_agg(distinct u) from unnest(new.mentions) u
                   where exists (select 1 from space_members sm where sm.space_id = new.space_id and sm.user_id = u)
                      or (select visibility from spaces where id = new.space_id) = 'public'), '{}');
  return new;
end $$;

create or replace function public.space_post_json(p space_posts) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'spaceId', p.space_id, 'streamId', p.stream_id, 'kind', p.kind, 'body', p.body, 'images', to_jsonb(p.images), 'documents', p.documents,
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

do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('space-documents', 'space-documents', true, 10485760, array[
      'application/pdf', 'text/plain', 'text/csv',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/msword', 'application/vnd.ms-excel'
    ])
    on conflict (id) do nothing;
    drop policy if exists space_documents_write on storage.objects;
    create policy space_documents_write on storage.objects for insert to authenticated
      with check (bucket_id = 'space-documents' and (storage.foldername(name))[1] = auth.uid()::text);
    drop policy if exists space_documents_delete on storage.objects;
    create policy space_documents_delete on storage.objects for delete to authenticated
      using (bucket_id = 'space-documents' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
end $$;

commit;

notify pgrst, 'reload schema';
