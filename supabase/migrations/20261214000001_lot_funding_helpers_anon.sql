-- Phase 5 follow-up: the pure rule helpers (fee, floor, milestone math) are not callable by anon or PUBLIC.
-- They hold no data, but nothing outside a signed-in session needs them. Idempotent.
-- Only the pure helpers are touched. The internal writers (post, balance, credit_available, refund_escrow, flag,
-- require) and the service-role settle stay closed to authenticated, exactly as in 20261214000000.
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'lot\_funding\_%' escape '\'
             and p.provolatile = 'i'
  loop
    execute format('revoke execute on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated, service_role', r.sig);
  end loop;
end $$;
