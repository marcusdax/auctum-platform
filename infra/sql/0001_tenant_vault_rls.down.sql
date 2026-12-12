-- Rollback for 0001_tenant_vault_rls.sql
drop table if exists outbox;
drop table if exists ai_evidence_log;
drop table if exists proof_link;
drop table if exists offer;
drop table if exists canopy_alert;
drop table if exists payment_attest;
drop table if exists filing;
drop table if exists decision;
drop table if exists container_lot;
drop table if exists container;
drop table if exists lot_plot;
drop table if exists lot;
drop table if exists plot;
drop table if exists packet;
drop table if exists device;
drop table if exists member;
drop table if exists tenant;
