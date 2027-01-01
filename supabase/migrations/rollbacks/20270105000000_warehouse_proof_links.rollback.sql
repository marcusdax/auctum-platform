-- Removes warehouse proof links. Every link already printed stops working.
begin;
drop function if exists public.check_warehouse_proof_link(text);
drop function if exists public.issue_warehouse_proof_link(uuid, text, integer);
drop table if exists public.warehouse_proof_links;
commit;
notify pgrst, 'reload schema';
