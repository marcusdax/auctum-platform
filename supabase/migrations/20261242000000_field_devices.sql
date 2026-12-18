-- AUCTUM Field pairing and sync on Supabase (Phase 1 · Connect).
--
-- The desk mints a 15-minute single-use pairing code; the field app redeems it through the
-- field-sync Edge Function and gets a device token (only its SHA-256 is stored, like odk_tokens).
-- The handset then sends sealed packets (plot walks, harvest logs, intake QC, tool actions) and
-- polls its inbox for desk directives on each heartbeat.
--
--   field_pairing_codes  single-use codes; only the code's hash is stored
--   field_devices        paired handsets, one account each; role and modes fixed at pairing
--   field_packets        insert-only evidence from handsets; idempotent per device + key
--   field_device_inbox   desk → handset directives, delivered on heartbeat, acknowledged once
--
-- House rules: insert-only evidence (trigger), blocked states carry code + reason + remedy,
-- no polymorphic keys, RLS on every table, no raw tokens or codes at rest.
-- Rollback: supabase/rollbacks/20261242000000_field_devices.down.sql

begin;

create table if not exists public.field_pairing_codes (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users (id) on delete cascade,
  code_sha256 text not null unique check (code_sha256 ~ '^[0-9a-f]{64}$'),
  issued_by_persona text not null check (issued_by_persona in (
    'steward_admin', 'compliance', 'qc', 'ops', 'finance', 'collector', 'roaster', 'farmer')),
  actor_role text not null check (actor_role in ('collector', 'auditor', 'qc', 'logistics', 'finance')),
  allowed_modes text[] not null check (cardinality(allowed_modes) between 1 and 7),
  region_shard text not null check (region_shard ~ '^[a-z]{2}-[a-z0-9-]{2,40}$'),
  device_label text not null check (char_length(device_label) between 1 and 80),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  consumed_by_device uuid,
  created_at timestamptz not null default now()
);
create index if not exists field_pairing_codes_account on public.field_pairing_codes (account_id, created_at desc);

create table if not exists public.field_devices (
  id uuid primary key,
  account_id uuid not null references auth.users (id) on delete cascade,
  pairing_code_id uuid not null unique references public.field_pairing_codes (id),
  label text not null check (char_length(label) between 1 and 80),
  actor_role text not null check (actor_role in ('collector', 'auditor', 'qc', 'logistics', 'finance')),
  allowed_modes text[] not null,
  region_shard text not null,
  token_sha256 text not null unique check (token_sha256 ~ '^[0-9a-f]{64}$'),
  public_key_ed25519 text check (public_key_ed25519 is null or public_key_ed25519 ~ '^[A-Za-z0-9_-]{43}$'),
  key_attestation_level text not null default 'software'
    check (key_attestation_level in ('strongbox', 'tee', 'keystore', 'webcrypto', 'software')),
  app_version text check (app_version is null or char_length(app_version) <= 40),
  paired_at timestamptz not null default now(),
  last_heartbeat_at timestamptz,
  last_sync_latency_ms integer check (last_sync_latency_ms is null or last_sync_latency_ms between 0 and 600000),
  outbox_pending_count integer not null default 0 check (outbox_pending_count between 0 and 100000),
  revoked_at timestamptz,
  revoke_reason text check (revoke_reason is null or revoke_reason in ('lost_device', 'role_ended', 'compromised'))
);
create index if not exists field_devices_account on public.field_devices (account_id, paired_at desc);

alter table public.field_pairing_codes
  drop constraint if exists field_pairing_codes_device_fk,
  add constraint field_pairing_codes_device_fk foreign key (consumed_by_device) references public.field_devices (id);

create table if not exists public.field_packets (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users (id) on delete cascade,
  device_id uuid not null references public.field_devices (id),
  idempotency_key text not null check (idempotency_key ~ '^[A-Za-z0-9_.:-]{4,96}$'),
  kind text not null check (kind in ('plot_walk', 'harvest_log', 'intake_qc', 'audio_memo', 'tool_action')),
  payload jsonb not null,
  payload_sha256 text not null check (payload_sha256 ~ '^[0-9a-f]{64}$'),
  signature_ed25519 text check (signature_ed25519 is null or signature_ed25519 ~ '^[A-Za-z0-9_-]{86}$'),
  signature_verified boolean not null default false,
  merkle_root text check (merkle_root is null or merkle_root ~ '^[0-9a-f]{64}$'),
  captured_at timestamptz not null,
  received_at timestamptz not null default now(),
  constraint field_packets_idem unique (device_id, idempotency_key)
);
create index if not exists field_packets_account on public.field_packets (account_id, received_at desc);

create table if not exists public.field_device_inbox (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references auth.users (id) on delete cascade,
  device_id uuid not null references public.field_devices (id),
  topic text not null check (topic in (
    'register.updated.v1', 'lot.decided.v1', 'model.manifest.v1', 'booking.manifest.v1', 'device.revoked.v1')),
  payload jsonb not null default '{}'::jsonb,
  payload_sha256 text not null check (payload_sha256 ~ '^[0-9a-f]{64}$'),
  issued_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  acked_at timestamptz
);
create index if not exists field_device_inbox_pending on public.field_device_inbox (device_id, created_at) where acked_at is null;

-- Evidence is insert-only: a correction is a new packet, never an edit.
create or replace function public.field_packets_insert_only() returns trigger
language plpgsql as $$
begin
  raise exception 'field_packets is insert-only (code FIELD_PACKET_IMMUTABLE)' using errcode = '42501';
end $$;
drop trigger if exists field_packets_no_update on public.field_packets;
create trigger field_packets_no_update before update or delete on public.field_packets
  for each row execute function public.field_packets_insert_only();

do $$
declare t text;
begin
  foreach t in array array['field_pairing_codes', 'field_devices', 'field_packets', 'field_device_inbox'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;
-- Owners read their own fleet; every write goes through the functions below or the Edge Function.
grant select (id, account_id, issued_by_persona, actor_role, allowed_modes, region_shard, device_label, expires_at, consumed_at, consumed_by_device, created_at)
  on public.field_pairing_codes to authenticated;
grant select (id, account_id, label, actor_role, allowed_modes, region_shard, key_attestation_level, app_version, paired_at,
              last_heartbeat_at, last_sync_latency_ms, outbox_pending_count, revoked_at, revoke_reason)
  on public.field_devices to authenticated;
grant select on public.field_packets, public.field_device_inbox to authenticated;
drop policy if exists field_pairing_codes_own on public.field_pairing_codes;
create policy field_pairing_codes_own on public.field_pairing_codes for select to authenticated using (account_id = auth.uid());
drop policy if exists field_devices_own on public.field_devices;
create policy field_devices_own on public.field_devices for select to authenticated using (account_id = auth.uid());
drop policy if exists field_packets_own on public.field_packets;
create policy field_packets_own on public.field_packets for select to authenticated using (account_id = auth.uid());
drop policy if exists field_device_inbox_own on public.field_device_inbox;
create policy field_device_inbox_own on public.field_device_inbox for select to authenticated using (account_id = auth.uid());

/* ---------------------------------------------------------------- desk side (signed-in owner) */

-- Which field roles each desk persona may pair (mirrors packages/domain/src/pairing.ts).
create or replace function public.field_persona_allows(p_persona text, p_role text) returns boolean
language sql immutable as $$
  select p_role = any (case p_persona
    when 'steward_admin' then array['collector', 'auditor', 'qc', 'logistics', 'finance']
    when 'compliance' then array['collector', 'auditor']
    when 'qc' then array['qc']
    when 'ops' then array['logistics']
    when 'finance' then array['finance']
    when 'collector' then array['collector', 'qc']
    when 'roaster' then array['qc']
    when 'farmer' then array['collector']
    else array[]::text[] end)
$$;

create or replace function public.field_role_modes(p_role text) returns text[]
language sql immutable as $$
  select case p_role
    when 'collector' then array['PLOT_WALK', 'HARVEST', 'INTAKE_QC']
    when 'auditor' then array['ORIGIN_AUDIT', 'PLOT_WALK']
    when 'qc' then array['INTAKE_QC', 'SPECLAB_NIR']
    when 'logistics' then array['CONTAINER_STUFF']
    when 'finance' then array['PAYMENT_ATTEST']
    else array[]::text[] end
$$;

create or replace function public.issue_field_pairing_code(
  p_persona text, p_role text, p_region text default 'vn-central-highlands',
  p_label text default 'AUCTUM Field handset', p_ttl_minutes int default 15
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  alphabet constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';  -- Crockford Base32
  b bytea := extensions.gen_random_bytes(8);
  raw text := '';
  v_code text;
  v_exp timestamptz := now() + make_interval(mins => least(30, greatest(5, coalesce(p_ttl_minutes, 15))));
  v_modes text[] := public.field_role_modes(p_role);
  v_open int;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'code', 'SIGN_IN_REQUIRED', 'reason', 'You need to be signed in to pair a handset.',
                              'remedy', 'Sign in to AUCTUM, then open Field fleet again.');
  end if;
  if not public.field_persona_allows(p_persona, p_role) then
    return jsonb_build_object('ok', false, 'code', 'PERSONA_ROLE_FORBIDDEN',
      'reason', format('This desk cannot pair a %s handset.', p_role),
      'remedy', 'Pick a role this desk allows, or ask the importer desk admin to issue the code.');
  end if;
  if p_region !~ '^[a-z]{2}-[a-z0-9-]{2,40}$' then
    return jsonb_build_object('ok', false, 'code', 'REGION_INVALID', 'reason', 'The region shard is not recognised.',
                              'remedy', 'Choose a region from the list.');
  end if;
  select count(*) into v_open from field_pairing_codes
   where account_id = auth.uid() and consumed_at is null and expires_at > now();
  if v_open >= 10 then
    return jsonb_build_object('ok', false, 'code', 'TOO_MANY_OPEN_CODES', 'reason', 'Ten pairing codes are already waiting to be used.',
                              'remedy', 'Pair those handsets or wait 15 minutes for the codes to expire.');
  end if;
  for i in 0..7 loop
    raw := raw || substr(alphabet, (get_byte(b, i) % 32) + 1, 1);
  end loop;
  v_code := 'AUCT-' || substr(raw, 1, 4) || '-' || substr(raw, 5, 4);
  insert into field_pairing_codes (account_id, code_sha256, issued_by_persona, actor_role, allowed_modes, region_shard, device_label, expires_at)
  values (auth.uid(), encode(extensions.digest(v_code, 'sha256'), 'hex'), p_persona, p_role, v_modes, p_region,
          left(coalesce(nullif(trim(p_label), ''), 'AUCTUM Field handset'), 80), v_exp);
  -- the code is shown once; only its hash is stored
  return jsonb_build_object('ok', true, 'code', v_code, 'actorRole', p_role, 'allowedModes', to_jsonb(v_modes),
    'regionShard', p_region, 'expiresAt', v_exp,
    'qrUri', 'auctum://pair?v=1&c=' || v_code || '&r=' || p_role || '&m=' || array_to_string(v_modes, ',')
             || '&s=' || p_region || '&exp=' || to_char(v_exp at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'));
end $$;

create or replace function public.my_field_fleet() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'devices', coalesce((select jsonb_agg(jsonb_build_object(
        'id', d.id, 'label', d.label, 'actorRole', d.actor_role, 'allowedModes', to_jsonb(d.allowed_modes),
        'regionShard', d.region_shard, 'keyAttestationLevel', d.key_attestation_level, 'appVersion', d.app_version,
        'pairedAt', d.paired_at, 'revokedAt', d.revoked_at, 'lastHeartbeatAt', d.last_heartbeat_at,
        'lastSyncLatencyMs', d.last_sync_latency_ms, 'outboxPendingCount', d.outbox_pending_count,
        'packetCount', (select count(*) from field_packets p where p.device_id = d.id),
        'pendingInbox', (select count(*) from field_device_inbox i where i.device_id = d.id and i.acked_at is null))
      order by d.paired_at desc) from field_devices d where d.account_id = auth.uid()), '[]'::jsonb),
    'openCodes', (select count(*) from field_pairing_codes c where c.account_id = auth.uid() and c.consumed_at is null and c.expires_at > now()))
$$;

create or replace function public.push_field_device_inbox(p_device uuid, p_topic text, p_payload jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d field_devices; v_id uuid;
begin
  select * into d from field_devices where id = p_device and account_id = auth.uid();
  if d.id is null then
    return jsonb_build_object('ok', false, 'code', 'DEVICE_NOT_FOUND', 'reason', 'That handset is not in your fleet.', 'remedy', 'Refresh the fleet list.');
  end if;
  if d.revoked_at is not null then
    return jsonb_build_object('ok', false, 'code', 'DEVICE_REVOKED', 'reason', 'That handset was revoked.', 'remedy', 'Pair a new handset to send it directives.');
  end if;
  if p_topic not in ('register.updated.v1', 'lot.decided.v1', 'model.manifest.v1', 'booking.manifest.v1') then
    return jsonb_build_object('ok', false, 'code', 'INBOX_TOPIC_INVALID', 'reason', 'That directive type is not supported.', 'remedy', 'Choose a listed directive.');
  end if;
  if octet_length(coalesce(p_payload, '{}'::jsonb)::text) > 16384 then
    return jsonb_build_object('ok', false, 'code', 'INBOX_PAYLOAD_TOO_LARGE', 'reason', 'The directive is larger than 16 KB.', 'remedy', 'Send a smaller directive.');
  end if;
  insert into field_device_inbox (account_id, device_id, topic, payload, payload_sha256, issued_by)
  values (auth.uid(), d.id, p_topic, coalesce(p_payload, '{}'::jsonb),
          encode(extensions.digest(coalesce(p_payload, '{}'::jsonb)::text, 'sha256'), 'hex'), auth.uid())
  returning id into v_id;
  return jsonb_build_object('ok', true, 'inboxId', v_id);
end $$;

create or replace function public.revoke_field_device(p_device uuid, p_reason text default 'lost_device') returns jsonb
language plpgsql security definer set search_path = public as $$
declare d field_devices;
begin
  if p_reason not in ('lost_device', 'role_ended', 'compromised') then
    return jsonb_build_object('ok', false, 'code', 'REVOKE_REASON_INVALID', 'reason', 'Choose why the handset is being revoked.', 'remedy', 'Pick lost, role ended or compromised.');
  end if;
  update field_devices set revoked_at = coalesce(revoked_at, now()), revoke_reason = coalesce(revoke_reason, p_reason)
   where id = p_device and account_id = auth.uid() returning * into d;
  if d.id is null then
    return jsonb_build_object('ok', false, 'code', 'DEVICE_NOT_FOUND', 'reason', 'That handset is not in your fleet.', 'remedy', 'Refresh the fleet list.');
  end if;
  insert into field_device_inbox (account_id, device_id, topic, payload, payload_sha256, issued_by)
  values (d.account_id, d.id, 'device.revoked.v1', jsonb_build_object('reason', d.revoke_reason),
          encode(extensions.digest(jsonb_build_object('reason', d.revoke_reason)::text, 'sha256'), 'hex'), auth.uid());
  return jsonb_build_object('ok', true, 'revokedAt', d.revoked_at);
end $$;

/* ---------------------------------------------------------------- handset side (Edge Function, service role) */

-- Redeem a pairing code atomically: the code is consumed by exactly one handset.
create or replace function public.field_pair_device(
  p_code text, p_device uuid, p_label text, p_token_sha256 text,
  p_public_key text, p_attestation text, p_app_version text
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c field_pairing_codes; v_hash text := encode(extensions.digest(upper(trim(p_code)), 'sha256'), 'hex');
begin
  select * into c from field_pairing_codes where code_sha256 = v_hash for update;
  if c.id is null then
    return jsonb_build_object('ok', false, 'status', 404, 'code', 'PAIRING_CODE_UNKNOWN',
      'reason', 'That pairing code was not found.', 'remedy', 'Check the code on the desk screen, or ask for a new one.');
  end if;
  if c.consumed_at is not null then
    return jsonb_build_object('ok', false, 'status', 409, 'code', 'PAIRING_CODE_USED',
      'reason', 'That pairing code was already used by another handset.', 'remedy', 'Ask the desk for a new code.');
  end if;
  if c.expires_at <= now() then
    return jsonb_build_object('ok', false, 'status', 410, 'code', 'PAIRING_CODE_EXPIRED',
      'reason', 'That pairing code has expired.', 'remedy', 'Ask the desk for a new code; codes last 15 minutes.');
  end if;
  if exists (select 1 from field_devices where id = p_device) then
    return jsonb_build_object('ok', false, 'status', 409, 'code', 'DEVICE_ALREADY_PAIRED',
      'reason', 'This handset is already paired.', 'remedy', 'Unpair it in the field app first, then pair again.');
  end if;
  insert into field_devices (id, account_id, pairing_code_id, label, actor_role, allowed_modes, region_shard, token_sha256,
                             public_key_ed25519, key_attestation_level, app_version)
  values (p_device, c.account_id, c.id, left(coalesce(nullif(trim(p_label), ''), c.device_label), 80), c.actor_role, c.allowed_modes,
          c.region_shard, p_token_sha256, p_public_key, coalesce(p_attestation, 'software'), left(p_app_version, 40));
  update field_pairing_codes set consumed_at = now(), consumed_by_device = p_device where id = c.id;
  return jsonb_build_object('ok', true, 'deviceId', p_device, 'actorRole', c.actor_role, 'allowedModes', to_jsonb(c.allowed_modes),
                            'regionShard', c.region_shard, 'label', c.device_label, 'pairedAt', now());
end $$;

create or replace function public.field_device_for_token(p_token_sha256 text) returns field_devices
language sql stable security definer set search_path = public as $$
  select * from field_devices where token_sha256 = p_token_sha256
$$;

revoke all on function public.field_pair_device(text, uuid, text, text, text, text, text), public.field_device_for_token(text)
  from public, anon, authenticated;
grant execute on function public.field_pair_device(text, uuid, text, text, text, text, text), public.field_device_for_token(text) to service_role;
revoke all on function public.issue_field_pairing_code(text, text, text, text, int), public.my_field_fleet(),
  public.push_field_device_inbox(uuid, text, jsonb), public.revoke_field_device(uuid, text) from public, anon;
grant execute on function public.issue_field_pairing_code(text, text, text, text, int), public.my_field_fleet(),
  public.push_field_device_inbox(uuid, text, jsonb), public.revoke_field_device(uuid, text) to authenticated;

notify pgrst, 'reload schema';
commit;
