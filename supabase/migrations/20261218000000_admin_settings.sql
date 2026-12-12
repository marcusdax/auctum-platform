begin;
-- Admin > Platform settings (additive; no money moves, no existing function changes).
--
--   admin_platform_settings()   one read-only snapshot for the settings page: the funding gate (read-only), the fee rules as the DATABASE
--                               enforces them (so the page can show whether the app and the database agree), and a few counts.
--   admin_demo_accounts()       the demo logins with persona, plan and level, for the demo / View-as matrix.
--   admin_user_credentials()    one member's credentials and their state.
--   admin_grant_credential()    grant (or reinstate) a credential with a stated reason; audited twice (admin_audit + the credential event log).
--   admin_revoke_credential()   suspend a credential with a stated reason; audited the same way.
--   The ladder credentials (LADDER_PROVEN / LADDER_PARTNER) are derived from a farmer's lots and cannot be granted by hand: the next recompute
--   would undo it, and a level that can be handed out stops meaning anything.
-- All four write paths and reads re-check admin_guard(); none is callable by anon.

create or replace function public.admin_platform_settings() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return jsonb_build_object(
    'funding', public.lot_funding_gate(),
    'rules', jsonb_build_object(
      'feeBps', public.lot_funding_fee_bps(),
      'designFeeCents', public.lot_funding_design_fee_cents(),
      'designWindowDays', public.lot_funding_design_window_days(),
      'floorCentsPerLb', public.lot_funding_floor_cents_per_lb()),
    'counts', jsonb_build_object(
      'admins', (select count(*) from platform_admins),
      'demoAccounts', (select count(*) from accounts where is_demo),
      'activePlans', (select count(*) from billing_plans where active)));
end $$;

create or replace function public.admin_demo_accounts() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  perform public.admin_guard();
  return coalesce((select jsonb_agg(r order by r.persona_tier, r.email) from (
    select u.id as user_id, u.email, a.persona_tier, a.display_name, a.business_name,
           exists (select 1 from platform_admins pa where pa.user_id = u.id) as is_admin,
           coalesce((select array_agg(s.plan_code order by s.plan_code) from billing_subscriptions s
                      where s.user_id = u.id and s.status in ('active', 'trialing', 'past_due')), '{}') as plans,
           coalesce((select array_agg(c.credential_type order by c.credential_type) from edu_credentials c
                      where c.user_id = u.id and c.revoked_at is null and (c.expires_at is null or c.expires_at > now())), '{}') as credentials
      from accounts a join auth.users u on u.id = a.user_id
     where a.is_demo) r), '[]'::jsonb);
end $$;

create or replace function public.admin_user_credentials(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.admin_guard();
  return coalesce((select jsonb_agg(jsonb_build_object(
      'type', c.credential_type, 'issuedAt', c.issued_at, 'expiresAt', c.expires_at, 'revokedAt', c.revoked_at,
      'issuance', t.issuance, 'derived', c.credential_type like 'LADDER\_%',
      'state', case when c.revoked_at is not null then 'revoked' when c.expires_at is not null and c.expires_at <= now() then 'expired' else 'current' end)
      order by c.credential_type)
    from edu_credentials c join edu_credential_types t on t.credential_type = c.credential_type where c.user_id = p_user), '[]'::jsonb);
end $$;

create or replace function public.admin_grant_credential(p_user uuid, p_type text, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_admin uuid := public.admin_guard(); t edu_credential_types; c edu_credentials; v_exp timestamptz; v_event text;
begin
  if length(btrim(coalesce(p_reason, ''))) < 10 then raise exception 'state the reason (at least 10 characters)'; end if;
  select * into t from edu_credential_types where credential_type = p_type;
  if t.credential_type is null then raise exception 'unknown credential type'; end if;
  if p_type like 'LADDER\_%' then raise exception '% is derived from a farmer''s lots and cannot be granted by hand', p_type; end if;
  if not exists (select 1 from auth.users where id = p_user) then raise exception 'unknown member'; end if;
  v_exp := case when t.renewal_term_days is null then null else now() + make_interval(days => t.renewal_term_days) end;
  select * into c from edu_credentials where user_id = p_user and credential_type = p_type for update;
  if c.id is null then
    insert into edu_credentials (user_id, credential_type, expires_at, issued_by_user_id, content_version_set_json)
    values (p_user, p_type, v_exp, v_admin, '{}'::jsonb) returning * into c;
    v_event := 'issued';
  else
    update edu_credentials set revoked_at = null, expires_at = v_exp, issued_by_user_id = v_admin, updated_at = now() where id = c.id;
    v_event := case when c.revoked_at is not null then 'reinstated' else 'renewed' end;
  end if;
  insert into edu_credential_events (credential_id, user_id, event_type, actor_user_id, reason, evidence_json)
  values (c.id, p_user, v_event, v_admin, 'admin grant: ' || btrim(p_reason), jsonb_build_object('adminGrant', true));
  if v_event = 'issued' then
    perform public.edu_emit('education.credential.issued', p_user, jsonb_build_object('credentialType', p_type, 'credentialId', c.id));
  end if;
  perform public.admin_log('credential.grant', p_user::text, jsonb_build_object('type', p_type, 'reason', btrim(p_reason), 'event', v_event));
  return jsonb_build_object('credentialId', c.id, 'event', v_event, 'expiresAt', v_exp);
end $$;

create or replace function public.admin_revoke_credential(p_user uuid, p_type text, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_admin uuid := public.admin_guard(); c edu_credentials;
begin
  if length(btrim(coalesce(p_reason, ''))) < 10 then raise exception 'state the reason (at least 10 characters)'; end if;
  if p_type like 'LADDER\_%' then raise exception '% is derived from a farmer''s lots and cannot be revoked by hand', p_type; end if;
  select * into c from edu_credentials where user_id = p_user and credential_type = p_type for update;
  if c.id is null then raise exception 'that member does not hold %', p_type; end if;
  if c.revoked_at is not null then return jsonb_build_object('credentialId', c.id, 'event', 'already revoked'); end if;
  update edu_credentials set revoked_at = now(), updated_at = now() where id = c.id;
  insert into edu_credential_events (credential_id, user_id, event_type, actor_user_id, reason, evidence_json)
  values (c.id, p_user, 'suspended', v_admin, 'admin revoke: ' || btrim(p_reason), jsonb_build_object('adminRevoke', true));
  perform public.admin_log('credential.revoke', p_user::text, jsonb_build_object('type', p_type, 'reason', btrim(p_reason)));
  return jsonb_build_object('credentialId', c.id, 'event', 'suspended');
end $$;

do $$ declare f text; begin
  foreach f in array array['admin_platform_settings()', 'admin_demo_accounts()', 'admin_user_credentials(uuid)',
                           'admin_grant_credential(uuid, text, text)', 'admin_revoke_credential(uuid, text, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
commit;
