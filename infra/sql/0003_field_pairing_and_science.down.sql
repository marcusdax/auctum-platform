-- Down migration for 0003_field_pairing_and_science.sql

drop policy if exists margin_stress_snapshot_tenant on margin_stress_snapshot;
drop table if exists margin_stress_snapshot;

drop policy if exists science_evaluation_tenant on science_evaluation;
drop table if exists science_evaluation;

drop policy if exists device_inbox_tenant on device_inbox;
drop index if exists idx_device_inbox_pending;
drop table if exists device_inbox;

alter table device
  drop column if exists model_manifest_sha256,
  drop column if exists outbox_pending_count,
  drop column if exists last_sync_latency_ms,
  drop column if exists last_heartbeat_at,
  drop column if exists key_attestation_level,
  drop column if exists region_shard,
  drop column if exists allowed_modes,
  drop column if exists actor_role;

drop policy if exists pairing_code_tenant on pairing_code;
drop table if exists pairing_code;
