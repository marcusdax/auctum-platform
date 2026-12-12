-- PaymentGateway.tsx (and any future per-profile client settings) calls
-- supabase.rpc("update_profile_metadata", {p_key, p_value}) and reads
-- profiles.metadata — neither existed, so every "Save" silently fell back
-- to the "will sync when online" local-only path and never persisted.
begin;

alter table public.profiles add column if not exists metadata jsonb not null default '{}'::jsonb;

create or replace function public.update_profile_metadata(p_key text, p_value jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_profile uuid; v_metadata jsonb;
begin
  select profile_id into v_profile from public.accounts where user_id = auth.uid();
  if v_profile is null then raise exception 'sign in' using errcode = '42501'; end if;
  update public.profiles
    set metadata = jsonb_set(coalesce(metadata, '{}'::jsonb), array[p_key], p_value, true)
    where id = v_profile
    returning metadata into v_metadata;
  if v_metadata is null then raise exception 'profile not found'; end if;
  return v_metadata;
end $$;
revoke all on function public.update_profile_metadata(text, jsonb) from public, anon;
grant execute on function public.update_profile_metadata(text, jsonb) to authenticated;

commit;

notify pgrst, 'reload schema';
