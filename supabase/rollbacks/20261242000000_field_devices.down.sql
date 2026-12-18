-- Rollback for 20261242000000_field_devices.sql. Run by hand only after a person approves:
-- it deletes paired-device records and field packets (evidence). Export field_packets first.
begin;
drop function if exists public.field_device_for_token(text);
drop function if exists public.field_pair_device(text, uuid, text, text, text, text, text);
drop function if exists public.revoke_field_device(uuid, text);
drop function if exists public.push_field_device_inbox(uuid, text, jsonb);
drop function if exists public.my_field_fleet();
drop function if exists public.issue_field_pairing_code(text, text, text, text, int);
drop function if exists public.field_role_modes(text);
drop function if exists public.field_persona_allows(text, text);
drop trigger if exists field_packets_no_update on public.field_packets;
drop function if exists public.field_packets_insert_only();
drop table if exists public.field_device_inbox;
drop table if exists public.field_packets;
alter table if exists public.field_pairing_codes drop constraint if exists field_pairing_codes_device_fk;
drop table if exists public.field_devices;
drop table if exists public.field_pairing_codes;
notify pgrst, 'reload schema';
commit;
