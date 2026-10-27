-- AUCTUM is a proper name: member-facing text inside database functions (errors, notifications, sender names, the
-- opt-in email) is written AUCTUM, and the sender mark is AUCTUM.COFFEE. Idempotent. cert_canonical is left exactly as
-- it is: its "issuer" string is part of every certificate's hashed payload. The fallback holder name in
-- edu_issue_certificate changes only for certificates issued from now on (issued rows keep their stored holder).
begin;

do $$
declare r record; v text;
begin
  for r in select p.oid, p.proname from pg_proc p
            where p.pronamespace = 'public'::regnamespace and p.proname <> 'cert_canonical'
              and pg_get_functiondef(p.oid) ~ '(?<![A-Za-z])Auctum(?![A-Za-z])' loop
    v := pg_get_functiondef(r.oid);
    -- a bare sender name or a notification from-name is the full mark
    v := replace(v, '''Auctum'' limit 1', '''AUCTUM.COFFEE'' limit 1');
    v := replace(v, '''notification'', v_email, ''Auctum'',', '''notification'', v_email, ''AUCTUM.COFFEE'',');
    v := regexp_replace(v, '(?<![A-Za-z])Auctum(?![A-Za-z])', 'AUCTUM', 'g');
    execute v;
  end loop;
end $$;

commit;
