-- Deletes partner evidence. Export bridge_partner_events and value_receipts first.
begin;
drop table if exists public.value_receipts;
drop table if exists public.bridge_partner_events;
drop policy if exists partners_member_read on public.bridge_partners;
drop table if exists public.bridge_partner_members;
drop table if exists public.bridge_partners;
drop function if exists public.partner_bridge_append_only();
commit;
