-- Kolibri patterns for Learn (OSS embedding status, priority 10):
--   * lesson media (audio, images) in a public bucket, listed in edu_lessons.media_manifest_json,
--     cached by offline packs; Track D lessons keep a hard byte ceiling (spec §10 "weight");
--   * co-op content channels: a curated, ordered set of tracks with an announcement,
--     shared by link (/app/learn?channel=<slug>).

begin;

/* ---------------------------------------------------------------- media */

do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('lesson-media', 'lesson-media', true, 2097152, array['audio/mpeg', 'audio/ogg', 'audio/webm', 'image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do nothing;
    drop policy if exists lesson_media_write on storage.objects;
    create policy lesson_media_write on storage.objects for insert to authenticated
      with check (bucket_id = 'lesson-media' and public.edu_is_qc_manager());
  end if;
end $$;

-- Attach a media file to a lesson (QC managers / admins). Track D: at most 1.5 MB per lesson.
create or replace function public.edu_add_lesson_media(p_lesson uuid, p_kind text, p_url text, p_bytes int, p_locale text default 'vi') returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_track text; v_total int;
begin
  if not public.edu_is_staff(auth.uid()) then raise exception 'lesson media is managed by QC managers' using errcode = '42501'; end if;
  if p_kind not in ('audio', 'image') then raise exception 'audio or image only (no video: spec §10)'; end if;
  if p_url !~ '^https?://' or p_bytes is null or p_bytes <= 0 then raise exception 'url and size required'; end if;
  select co.track into v_track from edu_lessons l join edu_modules m on m.id = l.module_id join edu_courses co on co.id = m.course_id where l.id = p_lesson;
  if v_track is null then raise exception 'unknown lesson'; end if;
  select coalesce(sum((e ->> 'bytes')::int), 0) into v_total from edu_lessons l, jsonb_array_elements(l.media_manifest_json) e where l.id = p_lesson;
  if v_track = 'D' and v_total + p_bytes > 1572864 then
    raise exception 'Track D lessons stay under 1.5 MB of media (now % bytes) — field phones, mobile data', v_total;
  end if;
  update edu_lessons set media_manifest_json = media_manifest_json || jsonb_build_array(jsonb_build_object('kind', p_kind, 'url', p_url, 'bytes', p_bytes, 'locale', p_locale))
   where id = p_lesson;
  return jsonb_build_object('lesson', p_lesson, 'bytes', v_total + p_bytes);
end $$;

/* ---------------------------------------------------------------- channels */

create table if not exists public.edu_channels (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,40}$'),
  name text not null check (length(btrim(name)) between 3 and 80),
  announcement_md text not null default '' check (announcement_md !~* '<\s*(script|iframe|object|embed|style|img|svg)'),  -- markdown, never HTML
  locale text not null default 'vi',
  course_ids uuid[] not null default '{}',
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.edu_channels enable row level security;
revoke all on table public.edu_channels from anon, authenticated;
grant select on table public.edu_channels to anon, authenticated;
drop policy if exists edu_channels_read on public.edu_channels;
create policy edu_channels_read on public.edu_channels for select to anon, authenticated using (published or account_id = auth.uid());

create or replace function public.edu_save_channel(p_slug text, p_name text, p_announcement text, p_locale text, p_courses uuid[], p_published boolean default true)
returns jsonb language plpgsql security definer set search_path = public as $$
declare c edu_channels;
begin
  if auth.uid() is null then raise exception 'sign in to publish a channel' using errcode = '42501'; end if;
  if exists (select 1 from unnest(p_courses) x where x not in (select id from edu_courses)) then raise exception 'unknown track in the channel'; end if;
  select * into c from edu_channels where slug = lower(btrim(p_slug));
  if c.id is not null and c.account_id <> auth.uid() then raise exception 'that channel name is taken' using errcode = '23505'; end if;
  insert into edu_channels (account_id, slug, name, announcement_md, locale, course_ids, published)
  values (auth.uid(), lower(btrim(p_slug)), btrim(p_name), coalesce(p_announcement, ''), coalesce(p_locale, 'vi'), p_courses, p_published)
  on conflict (slug) do update set name = excluded.name, announcement_md = excluded.announcement_md, locale = excluded.locale,
    course_ids = excluded.course_ids, published = excluded.published, updated_at = now()
  returning * into c;
  return to_jsonb(c);
end $$;

revoke all on function public.edu_add_lesson_media(uuid, text, text, int, text), public.edu_save_channel(text, text, text, text, uuid[], boolean) from public, anon;
grant execute on function public.edu_add_lesson_media(uuid, text, text, int, text), public.edu_save_channel(text, text, text, text, uuid[], boolean) to authenticated;

commit;

notify pgrst, 'reload schema';
