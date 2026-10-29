-- Security P0 (platform audit 2026-10-29).
--  1. POS payment keys move out of the publicly readable profiles.metadata into an owner-only table.
--  2. Demo profiles: verified hidden already. demo_hidden is a RESTRICTIVE policy, so it is AND-ed with
--     profiles_public_read (the audit's P0-2 was a false positive). Kept as is; asserted here so a later
--     migration cannot silently turn it permissive.
--  3. space-documents becomes a private bucket; reads go through signed URLs and a policy that honors Space
--     membership (space_can_read on the post that carries the document) or the uploader.
--  4. ndvi_readings: no anon writes. Rows are written by the satellite-ndvi Edge Function (service role) or by
--     the plot's owner.
begin;

create table if not exists public.pos_payment_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  enabled text[] not null default array['cash','card','momo'],
  default_method text not null default 'card',
  keys jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.pos_payment_settings enable row level security;
drop policy if exists pos_payment_settings_own on public.pos_payment_settings;
create policy pos_payment_settings_own on public.pos_payment_settings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.pos_payment_settings from anon;
grant select, insert, update, delete on public.pos_payment_settings to authenticated;

insert into public.pos_payment_settings (user_id, enabled, default_method, keys)
select p.user_id,
       coalesce(array(select jsonb_array_elements_text(p.metadata->'payment_methods'->'enabled')), array['cash','card','momo']),
       coalesce(p.metadata->'payment_methods'->>'default', 'card'),
       jsonb_strip_nulls(jsonb_build_object('momo', p.metadata->'payment_methods'->>'momoKey',
         'zalopay', p.metadata->'payment_methods'->>'zalopayKey', 'vnpay', p.metadata->'payment_methods'->>'vnpayKey'))
from public.profiles p
where p.user_id is not null and p.metadata ? 'payment_methods'
on conflict (user_id) do nothing;
update public.profiles set metadata = metadata - 'payment_methods' where metadata ? 'payment_methods';

do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles'
                 and policyname = 'demo_hidden' and permissive = 'RESTRICTIVE') then
    raise exception 'demo_hidden must be a RESTRICTIVE policy on public.profiles';
  end if;
end $$;

update storage.buckets set public = false where id = 'space-documents';

create or replace function public.space_document_readable(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from space_posts sp, jsonb_array_elements(sp.documents) d
    where d->>'path' = p_path and public.space_can_read(sp.space_id));
$$;
revoke all on function public.space_document_readable(text) from public;
grant execute on function public.space_document_readable(text) to anon, authenticated;

drop policy if exists space_documents_read on storage.objects;
create policy space_documents_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'space-documents'
         and ((storage.foldername(name))[1] = auth.uid()::text or public.space_document_readable(name)));

drop policy if exists ndvi_readings_local_insert on public.ndvi_readings;
drop policy if exists ndvi_readings_owner_insert on public.ndvi_readings;
create policy ndvi_readings_owner_insert on public.ndvi_readings for insert to authenticated
  with check (exists (select 1 from public.plots pl join public.profiles pr on pr.id = pl.owner_id
                      where pl.id = ndvi_readings.plot_id and pl.owner_id = ndvi_readings.owner_id and pr.user_id = auth.uid()));

commit;

notify pgrst, 'reload schema';
