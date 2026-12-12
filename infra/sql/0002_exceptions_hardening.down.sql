-- Down migration for 0002_exceptions_hardening.sql

drop policy if exists passkey_credential_tenant on passkey_credential;
drop table if exists passkey_credential;

drop policy if exists key_rotation_event_tenant on key_rotation_event;
drop table if exists key_rotation_event;

drop policy if exists supplier_scorecard_tenant on supplier_scorecard;
drop table if exists supplier_scorecard;

drop policy if exists retained_sample_pull_tenant on retained_sample_pull;
drop table if exists retained_sample_pull;

drop policy if exists custody_exception_tenant on custody_exception;
drop table if exists custody_exception;
