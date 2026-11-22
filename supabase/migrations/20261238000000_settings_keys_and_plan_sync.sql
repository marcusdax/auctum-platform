-- Unified Platform Integration Keys (Vault allowlist) + Billing Plan Feature Sync
-- Migration: 20261238000000_settings_keys_and_plan_sync
--
-- 1. Expands public.integration_key_names() so Settings -> Platform Keys can save
--    all active Edge Function keys (including GEMINI_API_KEY, GEMINI_MODEL,
--    KDENSE_*, MASTERNEX_*, TRACES_NT_*, SUNRA_KEY, SENTINEL_HUB_*, GFW_API_KEY).
-- 2. Updates public.admin_integration_status() so non-secret URLs and model names
--    display unmasked while API keys show only their last 4 characters.
-- 3. Syncs public.billing_plans.features with src/lib/plans.ts so all 54 Biz tools
--    (including Phases 1-4 EUDR + K-Dense tools) are entitled server-side.

begin;

create or replace function public.integration_key_names() returns text[]
language sql immutable as $$
  select array[
    'GEMINI_API_KEY', 'GEMINI_MODEL',
    'ANTHROPIC_API_KEY', 'COPARTNER_DAILY_LIMIT',
    'FALLBACK_AI_API_KEY', 'FALLBACK_AI_PROVIDER', 'FALLBACK_AI_MODEL',
    'KDENSE_AGUI_ENDPOINT', 'KDENSE_API_KEY',
    'MASTERNEX_MCP_ENDPOINT', 'MASTERNEX_API_KEY',
    'TRACES_NT_ENDPOINT', 'TRACES_NT_API_KEY',
    'EMAIL_PROVIDER', 'RESEND_API_KEY', 'POSTMARK_SERVER_TOKEN', 'EMAIL_FROM',
    'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET',
    'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'SITE_URL',
    'CLOUDFLARE_ACCOUNT_ID', 'CLOUDFLARE_STREAM_TOKEN',
    'SUNRA_KEY',
    'SENTINEL_HUB_CLIENT_ID', 'SENTINEL_HUB_CLIENT_SECRET',
    'GFW_API_KEY',
    'STRIPE_PUBLISHABLE_KEY', 'STRIPE_CONNECT_WEBHOOK_SECRET', 'PAYMENTS_ENABLED',
    'PAYMENTS_PROCESSING_FEE_PCT', 'PAYMENTS_PROCESSING_FEE_FLAT_CENTS', 'PAYMENTS_PLATFORM_MARGIN_BPS',
    'MARKETPLACE_TAKE_PCT', 'FOUNDING_TAKE_PCT', 'FOUNDING_WINDOW_OPEN',
    'LOT_FUNDING_ENABLED', 'LOT_FUNDING_LEGAL_SIGNOFF', 'LOT_FUNDING_STRIPE_SIGNOFF'
  ]::text[];
$$;

create or replace function public.admin_integration_status() returns jsonb
language plpgsql stable security definer set search_path = public, vault as $$
begin
  if not public.is_platform_admin() then raise exception 'platform admins only' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_object_agg(
      n,
      jsonb_build_object(
        'set', d.decrypted_secret is not null,
        'last4', case
          when n in (
            'GEMINI_MODEL', 'KDENSE_AGUI_ENDPOINT', 'MASTERNEX_MCP_ENDPOINT', 'TRACES_NT_ENDPOINT',
            'EMAIL_PROVIDER', 'FALLBACK_AI_PROVIDER', 'FALLBACK_AI_MODEL', 'EMAIL_FROM',
            'SITE_URL', 'COPARTNER_DAILY_LIMIT', 'GOOGLE_CLIENT_ID', 'CLOUDFLARE_ACCOUNT_ID',
            'SENTINEL_HUB_CLIENT_ID', 'STRIPE_PUBLISHABLE_KEY', 'PAYMENTS_ENABLED',
            'MARKETPLACE_TAKE_PCT', 'FOUNDING_TAKE_PCT', 'FOUNDING_WINDOW_OPEN',
            'PAYMENTS_PLATFORM_MARGIN_BPS', 'PAYMENTS_PROCESSING_FEE_PCT', 'PAYMENTS_PROCESSING_FEE_FLAT_CENTS',
            'LOT_FUNDING_ENABLED', 'LOT_FUNDING_LEGAL_SIGNOFF', 'LOT_FUNDING_STRIPE_SIGNOFF'
          ) then d.decrypted_secret
          else right(d.decrypted_secret, 4)
        end,
        'updated', s.updated_at
      )
    )
      from unnest(public.integration_key_names()) n
      left join vault.secrets s on s.name = 'app_' || n
      left join vault.decrypted_secrets d on d.id = s.id
  ), '{}'::jsonb);
end $$;

-- Sync billing_plans.features additively so every tool in src/lib/plans.ts is entitled in Postgres.
do $$
declare
  v_farmer_add text[] := array[
    'tool:crop-health', 'tool:field-intelligence', 'tool:farm-management',
    'tool:sensor-monitor', 'tool:eudr-compliance', 'tool:marketing-studio',
    'tool:lot-provenance-share'
  ];
  v_roaster_add text[] := array[
    'tool:roaster-circle', 'tool:marketing-studio',
    'tool:eudr-supplier-check', 'tool:eudr-dds-import', 'tool:blend-eudr-validator',
    'tool:procurement-advisor', 'tool:roast-cost-calculator', 'tool:market-intelligence'
  ];
  v_shop_add text[] := array[
    'tool:shop-circle', 'tool:marketing-studio',
    'tool:eudr-transparency-badge', 'tool:procurement-eudr-status',
    'tool:ai-menu-copy', 'tool:customer-insights'
  ];
begin
  if to_regclass('public.billing_plans') is not null then
    update public.billing_plans
       set features = (select array_agg(distinct f order by f) from unnest(features || v_farmer_add) f)
     where code = 'farmer_free';

    update public.billing_plans
       set features = (select array_agg(distinct f order by f) from unnest(features || v_roaster_add) f)
     where persona_tier = 'roaster' and code like 'roaster_%';

    update public.billing_plans
       set features = (select array_agg(distinct f order by f) from unnest(features || v_shop_add) f)
     where persona_tier = 'shop' and code like 'shop_%';
  end if;
end $$;

commit;

notify pgrst, 'reload schema';
