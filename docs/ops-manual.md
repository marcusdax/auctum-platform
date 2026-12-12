# AUCTUM Ops Manual

For whoever builds, deploys and runs the platform.

| § | Topic |
|---|---|
| 1 | [Environments and configuration](#1-environments-and-configuration) |
| 2 | [Database migration](#2-database-migration) |
| 2b | [Accounts and billing](#2b-accounts-and-billing) |
| 3 | [Build and deploy](#3-build-and-deploy) |
| 4 | [Data flow: LIVE vs LOCAL](#4-data-flow-live-vs-local) |
| 5 | [Offline and caching](#5-offline-and-caching) |
| 6 | [Security](#6-security) |
| 7 | [Monitoring and health](#7-monitoring-and-health) |
| 8 | [Backups and recovery](#8-backups-and-recovery) |
| 9 | [Routine operations](#9-routine-operations) |
| 10 | [Release checklist](#10-release-checklist) |
| 11 | [Troubleshooting](#11-troubleshooting) |

---

## 1. Environments and configuration

| Item | Where | Notes |
|---|---|---|
| Supabase URL | `src/lib/supabase.ts` (`SUPABASE_URL`) | Project `auctum-platform` |
| Supabase publishable key | `src/lib/supabase.ts` (`SUPABASE_PUBLISHABLE_KEY`) | Browser-safe by design; protection comes from RLS |
| Web port (Docker) | `docker-compose.yml` | `8088:80` |
| nginx | `nginx.conf` | SPA fallback, cache headers, `/healthz` |
| Service worker | `public/sw.js` | Cache names `auctum-shell-v1`, `auctum-learn-v1` |

To point at a different Supabase project (staging/production), change the two constants in `src/lib/supabase.ts`, apply all migrations to that project, rebuild and redeploy. (Moving them to `VITE_` environment variables is a recommended follow-up.)

Requirements: Node 20+ (Docker image uses Node 22), npm 10+, Docker 24+ for container builds.

---

## 2. Database migration

The base schema (profiles, tools, lots, trust_badges, cupping_scores, reviews, feed_posts, follows, listings, orders, courses, enrollments, menu_items, loyalty_*, harvest_logs, plots, plot_scores, recipes, recipe_versions, story_entries, scan_events, tips, farmer_payouts, roaster_catalog_items, license_records, group_buy_commits, price_benchmarks, integrations) already exists on the project.

`supabase/migrations/20261020_oss_patterns.sql` adds **27 tables** used by the open-source-pattern features, with RLS policies and **114 seed rows**:

`pos_sales, recipe_lines, inventory_moves, subscribers, campaigns, campaign_deliveries, automations, score_rules, crm_contacts, crm_activities, loyalty_cards, stamp_events, referral_codes, referral_events, spaces, space_members, space_posts, order_cycles, cycle_ledger, price_lists, quality_inspections, rfqs, rfq_quotes, certificates, farm_logs, tree_heads, review_sources`

### Apply

**Option A — SQL editor:** Supabase dashboard → SQL Editor → paste the file → Run.

**Option B — CLI:**
```bash
supabase link --project-ref <project-ref>
supabase db push
```

The migration is **idempotent** (`create table if not exists`, `drop policy if exists`, `on conflict (id) do nothing`) and ends with `notify pgrst, 'reload schema'` so PostgREST sees the new tables immediately. It has been validated on PostgreSQL (runs clean twice).

### Verify
```sql
select count(*) from information_schema.tables
where table_schema = 'public' and table_name in
('pos_sales','subscribers','order_cycles','tree_heads','review_sources'); -- expect 5
```
In the app, tools should switch from `LOCAL STORE — … PENDING MIGRATION` to `LIVE — public.<table>` on next load.

### Changing seed data
Seed rows live in `src/lib/oss-seeds.ts` (single source of truth). After editing:
```bash
node scripts/gen-oss-migration.ts
```
This regenerates the SQL. For a project that already has the tables, write a new dated migration rather than editing the applied one.

---

## 2b. Accounts and billing

### Components
| Piece | File |
|---|---|
| Plan catalog (single source) | `src/lib/plans.ts` → `node scripts/gen-billing-migration.ts` |
| Schema, entitlements, sign-up trigger | `supabase/migrations/20261021000000_auth_billing.sql` (`accounts`, `billing_plans`, `billing_customers`, `billing_subscriptions`, `billing_events`, `my_active_plans()`, `has_feature()`, `my_entitlements()`) |
| Local-parity profiles table | `supabase/migrations/20261019000000_base_profiles_local_parity.sql` (no-op on the hosted project) |
| Edge Functions | `supabase/functions/create-checkout-session`, `customer-portal`, `stripe-webhook`, shared `_shared/billing.ts` |
| Frontend | `src/lib/auth.tsx`, `src/pages/Account.tsx`, `src/components/billing/Paywall.tsx`, gating in `src/pages/Biz.tsx` and `src/components/oss/extensions.tsx` |

### Go-live steps
1. **Migrations:** apply `20261019000000_…`, `20261020_…`, `20261021000000_…` (`supabase db push`).
2. **Supabase Auth settings:** Site URL = your site; add `https://your-site/account` to redirect URLs; decide on email confirmation; configure SMTP for auth emails.
3. **Stripe (test mode first):** create a recurring monthly price for each paid plan and give each price the metadata key **`plan_code`**. The amount must equal the catalog — checkout refuses a mismatched price (`price_mismatch`):
   | Product | Price | `plan_code` |
   |---|---|---|
   | Roaster Pro | $79 | `roaster_pro` |
   | Roaster Business | $199 | `roaster_business` (also carries `foundry:verified-relationships` and `foundry:de-novo`) |
   | Roaster Scale | $399 | `roaster_scale` |
   | Founding Roaster (24 mo) | $99.50 | `roaster_founding` |
   | Shop Pro | $69 per location | `shop_pro` |
   | Shop Business | $179 per location | `shop_business` |
   | Shop Scale | $349 per location | `shop_scale` |
   | Founding Shop (24 mo) | $89.50 per location | `shop_founding` |
   | Cupper Pro (consumer) | $19 | `cupper_pro` |
   Shop prices are per location: Checkout lets the buyer set the quantity. Cupper Pro is the consumer plan — a single seat, not per location. **Archive** (never delete) the old $49 / $149 prices — subscribers on them keep billing until they change plan. Enable the **Customer Portal** and allow switching between plans within a persona.
4. **Secrets:**
   ```bash
   supabase secrets set STRIPE_SECRET_KEY=sk_test_... STRIPE_WEBHOOK_SECRET=whsec_... SITE_URL=https://your-site
   ```
5. **Deploy functions:**
   ```bash
   supabase functions deploy create-checkout-session
   supabase functions deploy customer-portal
   supabase functions deploy stripe-webhook --no-verify-jwt
   ```
6. **Webhook endpoint** in Stripe: `https://<project-ref>.supabase.co/functions/v1/stripe-webhook`, events `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `price.created`, `price.updated`. Prices created **after** this point map themselves to plans; for prices created earlier, run `update billing_plans set stripe_price_id = 'price_…' where code = '…'` or edit the price's metadata in Stripe (triggers `price.updated`).
7. **Test:** Stripe test card `4242 4242 4242 4242`; after checkout `/account` shows the plan within seconds; the tools unlock.

### How access is decided
- `my_entitlements()` returns the member's persona, active plans (`active`/`trialing` and not past the period end) and features. Free farmer features are granted to everyone.
- Signed-out visitors get **read-only previews** of Market, Learn and Map (real public data only) and a members-only gate on every tool; there is no signed-out demo mode. Signed-in members are gated by features. If the billing migration is missing, the app treats members as farmer-free and says so on `/account`.
- One live subscription per persona: switching Pro ↔ Business goes through the Customer Portal (`already_subscribed` otherwise).
- Webhook events are idempotent (`billing_events`); a failed event is forgotten so Stripe's retry is processed.

### Local end-to-end testing
```bash
npx supabase start -x studio,imgproxy,vector,logflare,realtime,storage-api,postgres-meta,supavisor
npx supabase functions serve --env-file supabase/functions/.env   # STRIPE_WEBHOOK_SECRET=whsec_local... (any test value)
VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_PUBLISHABLE_KEY=<anon key> npm run dev
```
Local auth emails are captured by Mailpit at http://127.0.0.1:54324. Webhooks can be exercised without Stripe by signing test events with the local secret (HMAC-SHA256 of `timestamp.payload`, header `t=…,v1=…`), or with `stripe listen --forward-to localhost:54321/functions/v1/stripe-webhook`.

---

## 2c. Education (Learn, credentials, gates)

### Components
| Piece | File |
|---|---|
| Curriculum (tracks A–F, modules, lessons, answer keys) | `src/lib/education/curriculum.ts`. It is only ever imported by scripts, never by the browser; a test enforces this. |
| Policy (every threshold, tier, band, renewal term, gated action) | `src/lib/education/policy.ts` |
| String catalog (13 locales) and Vietnamese Track D | `src/lib/education/i18n.ts`, `content.vi.ts` |
| Generator | `npm run gen:education` writes `supabase/migrations/20261022000000_education.sql` and `src/lib/education/catalog.generated.ts` (the public catalog, with no keys). It refuses to write if the content audit finds a hardcoded threshold. |
| Browser client | `src/lib/education/api.ts` (`useEducation`, offline completion outbox, gate checks), `markdown.tsx` (safe renderer), `src/pages/Learn.tsx` |
| Point of work | Intake QC (`src/components/oss/TradeOps.tsx`). Recording a cup score needs `CUPPER_TIER_2`; the database trigger `edu_cup_score_gate` enforces it on `quality_inspections`. |
| Decisions and translation discrepancies | [education-localization.md](education-localization.md) |

### Go-live
1. Apply the migration (`supabase db push`). It creates the `edu_*` tables, RLS, the security-definer API (`edu_catalog`, `edu_readiness`, `edu_enroll`, `edu_complete_lesson`, `edu_start_attempt`, `edu_submit_attempt`, `edu_record_practical`, `edu_record_calibration`, `edu_sign_attestation`, `edu_record_external_credential`, `edu_override`, `edu_can`) and the seeds.
2. Enable **pg_cron** (Database → Extensions) *before* applying, or re-run the last block of the migration afterwards. It schedules `edu_scan_credentials()` daily at 02:00 UTC, which emits `credential.expiring` at 30, 7 and 1 days, `credential.lapsed` and `credential.stale`. Without pg_cron, call `select public.edu_scan_credentials();` from any scheduler.
3. Name the QC managers. Only SQL (service role) can do this:
   ```sql
   insert into public.edu_staff_roles (user_id, role) values ('<auth user id>', 'qc_manager');
   ```
4. Record each Q-Grader's external licence, which every Track A practical needs. A signed-in QC manager can call the `edu_record_external_credential` RPC, which needs their session. From the SQL editor, insert the row and its event:
   ```sql
   with c as (
     insert into public.edu_credentials (user_id, credential_type, expires_at, external_ref)
     values ('<user id>', 'CUPPER_TIER_1', now() + interval '3 years', '<Q licence ref>')
     returning id, user_id)
   insert into public.edu_credential_events (credential_id, user_id, event_type, reason)
   select id, user_id, 'issued', 'external Q-Grader licence recorded' from c;
   ```
5. Check the build: `npm test` (21 checks) and the local end-to-end run below.

### How authority is decided
- A credential's state is derived on read: `active`, `expiring` (inside 30 days), `stale` (earned against an older course `content_version`), `probation` (drift breaches > 0), `lapsed` (expired, revoked, or 3 consecutive drift breaches).
- **Money-adjacent** actions block when the credential is not held or has lapsed: cupping sign-off, Tier 1 exception cupping, Tier 2 disposition. All other actions warn. `stale` and `probation` always warn.
- A QC manager can lift a block with `edu_override` (reason of at least 10 characters, at most 72 hours). The override is written to the credential's event log and the outbox.
- **No credential gates a floor payment.** `PRODUCER_ONBOARDED` is advisory. Education data never feeds Trust.
- Drift data (`edu_calibration_points`, restricted events) is readable only by the person and QC managers.
- Answer keys live in `edu_assessment_keys`. No client role can read that table, and grading happens in `edu_submit_attempt`.
- QC managers edit lesson text and attach lesson media from the Learn page itself; their operating guide is [course-authoring.md](course-authoring.md).

### Changing content or a threshold
Edit `curriculum.ts` or `policy.ts`, then run `npm run gen:education` and `npm test`. For a project that already has the migration applied, write a new dated migration from the generator's output, or re-run the seeds section, which is idempotent (`on conflict … do update`). When you change a course's substance, bump its `content_version`: every credential earned on the old version turns `stale`, and the scan emits `credential.stale` once.

### Local end-to-end testing
```bash
npx supabase start -x studio,imgproxy,vector,logflare,realtime,storage-api,postgres-meta,supavisor
npx supabase migration up --local
node scripts/education-e2e.mjs http://127.0.0.1:54321 <anon key> <service key> supabase_db_<project>
```
The script runs 71 checks: server grading, key secrecy, idempotent completion, attempts, practicals and assessor rules, drift probation and lapse, privacy, override, the Intake QC cup-score trigger, Track E calibration, the scheduled scan, the append-only log and the stored-XSS guard. It refuses to run against anything but localhost.

---

## 2d. Platform services

Migrations `20261023000000_tenant_rls.sql` → `20261109000000_social.sql` add tenancy, email, automations, referrals, the transparency log, commerce, POS, forms/ODK, farmOS, Learn offline, order cycles, spaces, CRM, LMS, Google reviews, the Copartner, the business suite, Settings and the social layer (Spaces, video, live, cupping groups). Apply them all in filename order (`supabase db push`). Each is idempotent and ends with `notify pgrst, 'reload schema'`.

### Edge Functions

| Function | JWT | What it does | Secrets |
|---|---|---|---|
| `email-worker` | verified (service key or signed-in owner) | Claims queued email (opt-in, campaign, automation, receipt, notification), renders, sends | `EMAIL_PROVIDER` (`resend` \| `postmark` \| `log`), `RESEND_API_KEY` or `POSTMARK_SERVER_TOKEN`, `EMAIL_FROM`, `EMAIL_LINK_SECRET`, `EMAIL_LINK_BASE` |
| `email-link` | `--no-verify-jwt` (POST checks caller) | Signed confirm / unsubscribe (RFC 8058 POST) / open pixel / click redirect | `EMAIL_LINK_SECRET` |
| `tree-head` | `--no-verify-jwt` (POST checks caller) | Signs RFC 6962 tree heads (Ed25519), optional witness | `TREE_HEAD_SIGNING_SEED`, optional `TREE_HEAD_WITNESS_URL`, `GITHUB_WITNESS_REPO`, `GITHUB_TOKEN` |
| `odk` | `--no-verify-jwt` (device token in path) | OpenRosa formList / form XML / submission for ODK Collect | — |
| `google-reviews` | verified | OAuth connect, sync now, disconnect; `sync_all` for the scheduler (service key only) | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (never set `GOOGLE_OAUTH_TOKEN_URL` / `GOOGLE_BUSINESS_API_BASE` in production — they exist for the local mock) |
| `copartner` | verified (signed-in members) | The AUCTUM Copartner (AI expert guide): streams Claude Opus 5.5 answers; tools run in the browser as the member; daily per-member limit | `ANTHROPIC_API_KEY`; optional `COPARTNER_MODEL` (default `claude-opus-5-5`), `COPARTNER_EFFORT` (default `medium`), `COPARTNER_DAILY_LIMIT` (default 150 requests/member/day) |
| `review-widget` | `--no-verify-jwt` | Public review widget: iframe HTML, `&format=js`, `&format=json` | `SITE_URL` |
| `pos-ingest` | `--no-verify-jwt` (POS link token as Bearer) | Imports till sales from a linked POS by SKU or barcode; resending a sale never double-counts | — |
| `media` | verified (signed-in members) | Spaces video and live on Cloudflare Stream: one-time direct upload URLs, processing status, live inputs (keys only to the host), live status and replays, ending a broadcast | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_STREAM_TOKEN` (or Settings → Platform keys). Never set `CLOUDFLARE_API_BASE` on a hosted project — it exists for the local mock |
| `profile-ai` | verified (signed-in members) | AI background drafts with sunra.ai: status, generate (reserves budget in SQL first), poll, approve (copies to the public `ai/` path and labels it AI-GENERATED), discard; removes files of expired drafts. Images 1K, video 720p for 5 s | `SUNRA_KEY` (function secret or Settings → Platform keys). Video also needs `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_STREAM_TOKEN` |
| `platform-check` | verified (platform admins only) | Reports which integration keys the functions use and where each comes from (function secret or Settings); never returns a value | — |

```bash
supabase functions deploy email-worker google-reviews copartner platform-check create-checkout-session customer-portal media
supabase functions deploy email-link tree-head odk review-widget pos-ingest stripe-webhook --no-verify-jwt
supabase secrets set EMAIL_PROVIDER=resend RESEND_API_KEY=… EMAIL_FROM="AUCTUM <hello@your-domain>" \
  EMAIL_LINK_SECRET=$(openssl rand -hex 32) EMAIL_LINK_BASE=https://<project>.supabase.co/functions/v1 \
  TREE_HEAD_SIGNING_SEED=$(openssl rand -hex 32) GOOGLE_CLIENT_ID=… GOOGLE_CLIENT_SECRET=…
```
Until an email provider is set, `email-worker` answers 503 and leaves every message queued (nothing is marked sent); the shop sees "email is not set up on this server yet". `EMAIL_PROVIDER=log` (local development only) marks mail sent without delivering it.

Keep `TREE_HEAD_SIGNING_SEED` in a password manager as well: losing it means a new key id (old heads stay verifiable with the old public key, which `tree-head` GET publishes).

The web build needs `VITE_GOOGLE_CLIENT_ID` (public OAuth client id) for the CONNECT GOOGLE button; register `https://<site>/app/biz` as its redirect URI.

### Video and live (Cloudflare Stream)

1. In the Cloudflare dashboard, subscribe to **Stream** (billed by minutes stored and delivered).
2. Create an API token with the **Stream: Edit** permission for the account; copy the account id from the dashboard overview.
3. Paste both in **Settings → Platform keys → Cloudflare Stream** (or `supabase secrets set CLOUDFLARE_ACCOUNT_ID=… CLOUDFLARE_STREAM_TOKEN=…`).

Members then upload videos up to 200 MB / 30 minutes straight to Stream (the token never reaches the browser) and go live from a space. Browser and phone broadcasts use WebRTC (WHIP): sub-second latency, but Cloudflare does not record them. Broadcasts from OBS or Larix over RTMPS are recorded and the replay replaces the live player. Playback uses Cloudflare's player, which picks HLS or WebRTC automatically. Until the keys are set, the VIDEO and LIVE buttons explain that video is not switched on; photos and text work regardless.

### Integration keys from the Settings page

Platform admins can paste the AI, email, Stripe, Google and site keys in **Settings → Platform keys** (`/app/settings?section=platform`) instead of running `supabase secrets set`.

- Each key is stored encrypted in Vault as `app_<NAME>`. The page shows only whether it is set and its last 4 characters; clearing a field deletes it.
- Functions read a key from their own secret first, then from Settings (`_shared/settings.ts`, cached for 60 seconds). A function secret always wins, so remove it if you want the Settings value to apply.
- When the page opens it calls `platform-check`, which shows each key's source and whether the Copartner, email, Stripe and Google reviews are ready.
- Make someone a platform admin with `insert into platform_admins (user_id) values ('<uuid>');`. The migration seeds the owner account.
- Members manage their own settings on the same page: photo and logo, contact details (phone public only when chosen), website and social links, notification email, a reply-to address for customer emails, payment instructions printed on invoices, POS links, and password, email, sessions and data export.

### Admin → Settings (platform settings, View as, credential grants)

`/app/admin?section=settings` (platform admins only; every call goes through `admin_guard()` and is written to `admin_audit`).

- **Feature flags and fees.** Read-only. Funding stays off until legal and Stripe sign-off; it is never switched from this page. The fees table shows the app's value next to the one the database enforces and marks MATCH or MISMATCH, so a drift after a change is visible.
- **Demo switch matrix.** Every persona and plan against the tools it unlocks, each with a link. Use **View as** (persona chips plus the plan select in the app chrome) to look at any screen as that plan. It changes only what the screens show; saves and server checks still run as your admin account. Choose OWN ACCESS or EXIT VIEW to return.
- **Demo logins and sample data.** Lists the demo accounts with persona, plans and credentials (never passwords; sign in with each account's own password to test the true production experience). Operations at a glance links to Admin → Demo data, where the purge lives (`docs/demo-data.md`), and to Moderation, Users & roles and Plans.
- **Credential grants.** Search a member, pick a credential, give a reason, grant or suspend. The reason is stored in the credential event log and the admin audit. Ladder levels (Proven, Partner) are derived from a farmer's lots and cannot be granted.
- **Integration keys.** Operations at a glance shows which keys are set, never their values; edit them in Settings → Platform keys.

### The Copartner (AI expert guide)

Two modes share one floating launcher (drag it anywhere; it snaps to the nearest side and remembers the spot; on wide screens the open panel drags by its top strip):

- **Ask · Free** (default for farmers, consumers and visitors, no sign-in): the Worker's `/api/assist` runs open-source models on Cloudflare Workers AI through the `AI` binding — no API key. Gemma 4 (`@cf/google/gemma-4-26b-a4b-it`, thinking off) for most languages, SEA-LION v4 (`@cf/aisingapore/gemma-sea-lion-v4-27b-it`) for Vietnamese and other Southeast Asian languages; `/api/transcribe` uses Whisper large-v3-turbo for voice. Answers are short, read aloud with the phone's own voices, and may carry one big "open" button. 12 requests a minute per address (`ASSIST_LIMIT`). Cost: about $0.10 / $0.30 per million tokens (Gemma) and $0.0005 per audio minute, after the daily free allowance. Phones with WebGPU can download a small model once (Gemma 3 1B ≈ 0.7 GB or Qwen3 1.7B ≈ 1.2 GB, WebLLM) and keep answering with no signal.
- **Expert** (signed-in members): Claude through the `copartner` function. Everyday turns use `claude-sonnet-5-5` at effort `low`; the **DEEP** switch uses `claude-opus-5-5` at `medium` for long deliverables. The system prompt is the persona plus a compact platform core (~14k characters, cached for an hour); expert knowledge is retrieved per question (BM25 over 152 chunks with a Vietnamese → English glossary, `_shared/knowledge-search.ts`) and the conversation is cached automatically. When Claude fails hard (bad key, no credit), members go straight to the backup model for 10 minutes (`COPARTNER_SKIP_SECONDS`) instead of waiting on a failing call.
- **Health**: every call is logged in `copartner_events` (provider, model, time to first words, tokens, cache reads, errors); platform admins see a 7-day summary in Settings → Platform keys.

Local test of the free assistant: `npm run build && npx wrangler dev` (the AI binding always uses Cloudflare, so it needs `wrangler login`).

- Knowledge bank: `docs/copartner/expert-profiles.md` (the owner-supplied expert profiles, one copy each, trade advice framed as lawful optimization) and `docs/copartner/platform-notes.md`, plus the README, persona guides, embedding status and the live tool/tab registry. After changing any of them run `node scripts/gen-copartner-knowledge.mjs`, then redeploy `copartner` and the Worker (`npx wrangler deploy`) — both read the generated chunks (`npm test` fails if the generated file is stale).
- Cost control: a first question costs roughly 8k input tokens (persona + core + retrieved knowledge) instead of ~40k, follow-ups read the cached prefix; `copartner_usage` records requests and tokens per member per day, and `COPARTNER_DAILY_LIMIT` caps requests. Watch it with `select day, count(*) members, sum(requests), sum(output_tokens) from copartner_usage group by day order by day desc;`.
- Without `ANTHROPIC_API_KEY` (and no backup) the panel says the Copartner is not switched on yet; nothing else changes.
- **Backup model.** When Claude is unavailable — no key, credit exhausted (spend limit reached), rate-limited, overloaded or down — the same turn goes to a backup model over an OpenAI-compatible API, and the panel says so. Genuine request errors are not retried on the backup; the next turn tries Claude again. Set `FALLBACK_AI_API_KEY` and optionally `FALLBACK_AI_PROVIDER` (`gemini` default, `groq`, `openrouter`, `custom` + `FALLBACK_AI_BASE_URL`), `FALLBACK_AI_MODEL`, `FALLBACK_AI_FULL_KNOWLEDGE` (send the expert profiles; default on for Gemini, off for Groq/OpenRouter whose free daily token budgets are small), `FALLBACK_AI_MAX_TOKENS` (default 16000). The backup has no web search.
- **Gemini free tier terms:** Google may use free-tier prompts and answers to improve its products (humans may review them), and its terms allow only *paid* Gemini services for apps serving users in the EEA, Switzerland or the UK. For those members, either enable billing on the Gemini project (paid tier, not used for training) or use `FALLBACK_AI_PROVIDER=groq`.

### Scheduled jobs (pg_cron)

Created by the migrations (no secrets): `automation_tick` (every 5 min), `crm_reminders` (every 5 min), `edu_scan_credentials` (02:00 daily).

Calling Edge Functions needs `pg_net` and two Vault secrets each. Store them once, then run the schedule helper:

```sql
select vault.create_secret('https://<project>.supabase.co/functions/v1/email-worker', 'email_worker_url');
select vault.create_secret('<service role key>', 'email_worker_key');
select vault.create_secret('https://<project>.supabase.co/functions/v1/tree-head', 'tree_head_url');
select vault.create_secret('<service role key>', 'tree_head_key');
select vault.create_secret('https://<project>.supabase.co/functions/v1/google-reviews', 'google_sync_url');
select vault.create_secret('<service role key>', 'google_sync_key');

select public.schedule_email_worker();        -- every minute
select public.schedule_tree_head_signer();    -- hourly
select public.schedule_google_review_sync();  -- every 6 hours
```
Check with `select jobname, schedule, active from cron.job;` and failures with `select * from cron.job_run_details order by start_time desc limit 20;`.

### Storage buckets

Created by the migrations: `field-photos` (private, ODK photos), `lesson-media` (public, QC managers write), `space-images` (public, one folder per uploader), `product-images` (public, one folder per seller), `avatars` (public, member photos and logos, one folder per member).

### Roles you assign

- **QC managers**: `insert into edu_staff_roles (user_id, role) values ('<uuid>', 'qc_manager');` — assessor desk, lesson media, course authoring.
- **Platform admins**: `insert into platform_admins (user_id) values ('<uuid>');` — integration keys in Settings and `platform-check`.
- Space owners, cohort mentors and order-cycle coordinators are whoever creates the space / cohort / cycle.

### Privacy defaults

- Notification email is **off** until a member turns it on (Feed → Notifications).
- Certificates are listed only to their holder; anyone verifies one by hash.
- Mentors see cohort progress, never calibration drift.
- Google refresh tokens live in `google_tokens`, which has no client policies (service role only).

### Local end-to-end testing (all services)

```bash
npx supabase start -x studio,imgproxy,vector,logflare,realtime,postgres-meta,supavisor
npx supabase migration up --local
npx supabase functions serve --env-file supabase/functions/.env   # EMAIL_PROVIDER=log for local
SERVICE_ROLE_KEY=<service key> node scripts/platform-e2e.mjs http://127.0.0.1:54321 <anon key> supabase_db_<project> [section]
```
Sections: `tenancy email referrals trillian commerce pos odk farmos learn cycles spaces crm lms reviews copartner business settings social` — 461 checks. The `social` section starts a mock Cloudflare Stream API on port 54396; the local functions `.env` points `CLOUDFLARE_API_BASE` at `http://host.docker.internal:54396/client/v4` with dummy `CLOUDFLARE_ACCOUNT_ID` / `CLOUDFLARE_STREAM_TOKEN`. The `reviews` section starts a mock Google server on port 54399; for it, the local functions `.env` points `GOOGLE_OAUTH_TOKEN_URL` / `GOOGLE_BUSINESS_API_BASE` at `http://host.docker.internal:54399` with dummy client credentials. Never copy those lines to a hosted project.

---

## 3. Build and deploy

### Docker (any host with Docker)
```bash
docker compose up -d --build     # build + start
docker compose logs -f web       # logs
docker compose down              # stop
```
Image: two stages — `node:22-alpine` runs `npm ci` + `npm run build`; `nginx:1.27-alpine` serves `dist/`. ~125 MB. Restart policy `unless-stopped`.

### Cloudflare Workers (production: auctum.coffee)

`wrangler.jsonc` deploys `dist/` as the `auctum-web` Worker (static assets only, no Worker code) on the custom domains `auctum.coffee` and `www.auctum.coffee`. Unknown paths fall back to `index.html` so app routes load directly; `public/_headers` carries the same cache rules as `nginx.conf`, and `/healthz` answers `ok`.

```bash
npx wrangler login          # once per machine
npm run build && npx wrangler deploy
```

Roll back with `npx wrangler rollback`. The functions' `SITE_URL` secret lists `https://auctum.coffee,https://www.auctum.coffee,http://localhost:8088` (the first entry is the canonical site); Supabase Auth's Site URL and redirect URLs must include the same domains.

### Static hosting (Vercel, Netlify, Cloudflare Pages, S3+CloudFront)
```bash
npm ci
npm run build    # outputs dist/
```
Upload `dist/`. **Required:** a rewrite of all unknown paths to `/index.html` (client-side routes such as `/scan/26-007`, `/p/vuong-family`), and `Cache-Control: no-cache` for `/sw.js` and `/index.html`. Mirror the rules in `nginx.conf`.

### Build notes
- Run builds on an SSD. On slow spinning disks `npm ci` (≈ 500 packages) can stall for a long time.
- `package-lock.json` resolves from `registry.npmjs.org`.
- The build is `tsc -b && vite build`; a type error fails the build.
- The JS bundle is ~1.6 MB (≈ 460 KB gzip). Route-level code splitting is a recommended follow-up.

---

## 4. Data flow: LIVE vs LOCAL

`src/lib/store.ts` backs the open-source-pattern tools:

| Mode | When | Behaviour |
|---|---|---|
| **LIVE** | The table exists and answers | Reads/writes go to Postgres |
| **LOCAL** | Table missing (before migration) or unreachable | Rows live in the browser's `localStorage` (`auctum:<table>`), seeded from the same seed rows; writes are marked pending |

When a LOCAL table becomes LIVE, the next load **pushes pending local rows up** (`upsert`). LOCAL data is per browser — before the migration, two devices do not share state.

Core pages (`src/lib/supabase.ts`) always render: they combine the bundled story data (`src/lib/fallback-data.ts`) with live rows mapped to the UI's shapes. If Supabase is unreachable they show the bundled data.

Field-capture forms (ODK Form) use a separate durable **outbox** (`auctum:outbox:odk-harvest`) and flush on the browser's `online` event.

To reset a browser's local mirror: DevTools → Application → Local Storage → delete keys starting `auctum:`.

---

## 5. Offline and caching

- The service worker registers **only in production builds** and caches the app shell, `/assets/*`, images and samples.
- Lesson packs are written by the page to the `auctum-learn-v1` cache at `/offline/learn/track-<X>.json`.
- **Releasing a change to `sw.js`:** bump the cache name (`auctum-shell-v1` → `-v2`) so old caches are deleted on activate.
- Some embedded browsers (in-app webviews) refuse service workers; the app still works online there.

---

## 6. Security

**Current state:** accounts and billing tables are owner-scoped (members read only their own `accounts`/`billing_subscriptions`; `billing_customers` and `billing_events` are service-role only; subscriptions can only be written by the webhook). The **business and demo tables** still allow the `anon` role to read and write, which keeps the public demo working but means the paywall is enforced in the UI and billing functions, not yet on those tables.

**Before onboarding real tenants:**
1. Add an `owner_id uuid references auth.users` (or tenant id) to business tables and require `public.has_feature('tool:<slug>')` in their write policies, so the paywall holds even against direct API calls. Keep the demo on separate seeded rows (or a separate project).
2. Replace the `*_anon_*` policies with owner-scoped ones, e.g.
   ```sql
   create policy subscribers_owner_rw on public.subscribers
     for all to authenticated
     using (shop_id in (select id from profiles where user_id = auth.uid()))
     with check (shop_id in (select id from profiles where user_id = auth.uid()));
   ```
3. Keep **public read** only where the product promises it: `trust_badges`, `lots`, `price_benchmarks`, `certificates`, `tree_heads`, published `story_entries`, `reviews`, `profiles`.
4. Make `tree_heads`, `trust_badges` and `certificates` **append-only** (no update/delete policies) — the transparency log depends on it.
5. Personal data: `subscribers`, `crm_contacts`, `loyalty_cards`, `referral_*` hold emails and phone numbers — restrict them to the owning shop, honour unsubscribe, and keep opt-in records.
6. Never put a Supabase **service-role** key in the frontend.

Open-source licensing: AGPL/GPL projects are reimplemented as patterns only; do not paste code from them into this repo.

---

## 7. Monitoring and health

| Check | How |
|---|---|
| Container health | `docker ps` shows `(healthy)`; endpoint `GET /healthz` → `ok` |
| Deep-link routing | `curl -I http://localhost:8088/scan/26-007` → `200 text/html` |
| Supabase reachable | Trust page shows **LEAVES FROM LIVE TABLES** in the transparency log |
| Migration applied | Tools show `LIVE — public.<table>` |
| Log integrity | Record a tree head weekly; **Verify consistency** against it — any failure is an incident |

---

## 8. Backups and recovery

- **Database:** Supabase daily backups (dashboard → Database → Backups); enable PITR for production. Before major changes: `supabase db dump -f backup.sql`.
- **Code:** GitHub repo `marcusdax/auctum-platform`.
- **Seeds/migration:** reproducible from `src/lib/oss-seeds.ts` via `scripts/gen-oss-migration.ts`.
- **Transparency log:** recorded tree heads (`tree_heads`) are the audit anchor — include them in backups; never delete rows.

---

## 9. Routine operations

| Task | Frequency | How |
|---|---|---|
| Record a transparency-log tree head | Weekly | Trust → Record tree head |
| Verify consistency vs. last head | Weekly | Trust → choose head → Verify consistency |
| Review expiring licences | Monthly | Roaster desk → License Compliance |
| Check price benchmarks | Monthly | Update `price_benchmarks`; they become log leaves |
| Dependency updates | Monthly | `npm outdated`, update, `npm run build`, smoke test |
| Smoke test | Each release | See §10 |
| Refresh the customer user guides | When a tool, price or plan changes | Regenerate the PDFs from the guides pipeline, compress with `gs -dPDFSETTINGS=/ebook`, replace `public/guides/*.pdf` (`foundry.pdf` is the Flavor Foundry guide) and re-upload the PDF and DOCX to the "AUCTUM User Guides" Drive folder. Guides must not contain internal revenue projections |

---

## 10. Release checklist

1. `npm ci && npm run build` passes (type-check + bundle).
2. `npm run lint` — review new findings.
3. Any new table → new dated migration in `supabase/migrations/`, applied to staging first.
4. If `public/sw.js` changed → bump cache names.
5. `docker compose up -d --build`, then smoke test:
   - `/healthz` → ok
   - `/trust` → transparency log shows live leaves; inclusion proof passes; tamper demo fails
   - signed out: `/market`, `/learn`, `/map`, `/funnel`, `/circles` load; `/app/biz` shows the members-only gate
   - signed in as each demo persona: `/app` shows that persona's home and checklist; `/app/biz` → every tool and sub-tab opens, no console errors
   - `/scan/26-007` → shows LOT 26-007 (not a demo lot)
   - `/p/no-such-party` → "No party on the ledger"
6. **UI audit is clean** (`scripts/ui-audit.mjs`, below): no dead links, unwired buttons, broken deep links, crashing tabs, failing API calls or serious accessibility problems.
7. `npm test` passes — it includes `scripts/links.test.ts`, which checks every deep link written as text (Copartner knowledge, the free assistant's page buttons, docs and source strings) against the real routes, tools, tool tabs, market tabs and Settings sections.
8. Commit, push, tag the release.

### UI audit

The crawler opens every page, tool, sub-tab, market tab and Settings section as a visitor and as each persona, clicks every tab, and reports dead links, missing anchors, unwired buttons, deep links that open the wrong tool or tab, 404 or blank pages, crashes, failed API calls, broken external links and serious/critical WCAG 2 A/AA problems (axe-core). It drives the installed Chrome through `playwright-core` (no browser download).

```bash
# a build served against the LOCAL Supabase stack, plus local test logins {persona: {email, password}}
node scripts/ui-audit.mjs http://127.0.0.1:5181 audit-logins.json ./audit          # desktop
AUDIT_MOBILE=1 AUDIT_PERSONAS=farmer,consumer node scripts/ui-audit.mjs http://127.0.0.1:5181 audit-logins.json ./audit-mobile
```
It writes `ui-audit.md` / `ui-audit.json` and exits 1 when anything is found. Options: `AUDIT_MAX_PAGES` (per pass, default 260), `AUDIT_CONCURRENCY` (default 4), `AUDIT_A11Y=0` to skip accessibility, `AUDIT_BROWSER=msedge`. Test logins are local-stack accounts only — never hosted.

Accessibility rules the design follows (the audit enforces them): text colours are the AA tokens in `src/index.css` (`--slate`, `--sage`, `--c-farmer`, `--c-roaster`, `--status-*`), with lighter variants inside navy `bg-[var(--c-trust)]` panels; every field has a label or `aria-label` (`In`/`Sel`/`Area` fall back to the placeholder); scrollable tables and code blocks take keyboard focus; animated headings keep their text for screen readers (`sr-only`); a control never sits inside another control.

---

## 11. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Tools say `LOCAL STORE — … PENDING MIGRATION` | 27-table migration not applied | §2 |
| `npm ci` "can only install with an existing package-lock.json" | Run from the wrong folder | `cd` into the app folder that contains `package-lock.json` |
| `npm ci` hangs | Slow disk, or a lockfile pointing at a private mirror | Build on an SSD; check `resolved` URLs in `package-lock.json` point to `registry.npmjs.org` |
| Deep link returns 404 on a static host | Missing SPA rewrite | Rewrite unknown paths to `/index.html` |
| Users see an old version | Service worker serving cached shell | Ensure `sw.js`/`index.html` are `no-cache`; bump cache names |
| Service worker never registers | Dev build, or an embedded webview | Expected in dev; test in a normal browser |
| Scan page shows a different lot | Lot name missing the `LOT xx-xxx ·` prefix | Live lot codes come from `lots.name` (`LOT 26-007 · …`) — keep that format |
| Profile shows "No party on the ledger" | Handle not derived from a profile's display name | Handles are the slugged `display_name` (diacritics stripped), or one of the story handles |
| Inclusion proof fails without tampering | A badge/benchmark row was edited after the root was published | Treat as an incident; compare with the last recorded tree head |
| Port 8088 in use | Another service | Change the left side of `8088:80` in `docker-compose.yml` |

## 11. Map, barcodes and roast logging

### Member map
- Migration `20261112000000_map.sql`: `profiles.geo_lat/geo_lng/geo_source/geo_set_at/map_visibility`, trigger `profile_geo_guard` (consumers default hidden; members can only set source gps/map), `map_pins()` (anon; area pins rounded to 0.05°), `my_map_pin()` (signed-in only).
- Tiles: OpenFreeMap (`tiles.openfreemap.org`, no key, OSM attribution shown). Renderer: MapLibre GL, loaded only when a map opens. Without WebGL the map falls back to a list.
- Verified pins come only from ledger evidence (mapped plots + `origin_verified` lot badge). Never mark a pin verified by hand.

### GS1 Digital Link
- Migration `20261113000000_gs1.sql`: `gs1_valid()`, `products.gtin` (check constraint), unique per seller on the 14-digit form.
- `/01/<gtin>[/10/<lot>]` is resolved in the app on every host (no server route needed). Shops must use GTINs they own (GS1 member prefix) — the platform validates digits, not ownership.

### Flavor Foundry protocols and Artisan export
- Migration `20261210000000_foundry_protocols.sql` (apply with the Management API, as in the README). It is additive and re-runnable. It creates `fermentation_protocols`, `protocol_versions` and `protocol_backfill_links`, adds `recipe_versions.protocol_version_id` and `custom_lots.protocol_version_id`, and copies existing Foundry roast versions' process dials into protocol versions (one protocol per recipe, a new protocol version only when the process dials change). **It never updates or deletes a `recipe_versions` row.** Check after applying: `select count(*) from protocol_backfill_links;` equals the number of owned, non-sample `recipe_versions` rows with a `foundry.dials` payload that has at least one process dial.
- Until the migration is applied the Foundry tabs still work: the Process tab cannot save (the tables do not exist) and the Roast tab saves the legacy all-13-dials payload.
- Both protocol tables are append-only (`forbid_change()`), publicly readable like `recipes`, and writable only by the recipe owner's profile. Protocol versions are not yet transparency-log leaves.
- **Artisan export** is client-side only (no storage, no server call). **Kaffelogic `.kpro` is live (Phase 7, 2026-10-27)**, built and tested against real Kaffelogic core profiles (`scripts/fixtures/kpro/`) but not yet opened in Studio or roasted on a Nano: if a customer reports Studio refusing a file, ask for the file and add it as a fixture. Aillio RoasTime stays disabled (no documented profile file; see `docs/machine-exports.md`). Kaffelogic Studio also imports Artisan files.

### Creating a first recipe
- Roasters create recipes themselves: Recipe Versioning → Versions or Flavor Foundry → Roast shows **Create your first recipe** when there are none. No admin step or database insert is needed (the old workaround of inserting a recipe by SQL for a demo account is no longer required).
- RLS: the `write recipes` policy only accepts `owner_id` equal to the caller's own profile. If a new account cannot create one, check that the account has a profile (`accounts.profile_id`).
- Recipes are never deleted by users; `remove_sample_data('roast')` removes only sample recipes.

### Fermentation Lab capacity (lab_tanks / lab_slots)
- Migration `20261211000000_lab_slots.sql` (apply with the Management API, as in the README). Additive and re-runnable. It enables `btree_gist` (in the `extensions` schema) for the no-overlap constraint, creates `lab_tanks` and `lab_slots`, replaces `load_sample_data` / `remove_sample_data` (same three sets plus `lab`) and `_demo_tenant_tables()` (adds both tables). It does not touch `custom_lots`.
- Who can do what: a farmer reads and writes only their own tanks and slots. Any signed-in member reads **open slots with room left** (not tanks), read-only. Anonymous visitors read nothing. Slots of demo farmers are hidden from real members. Platform admins read all.
- Database rules (`lab_slots_guard`, `lab_tanks_guard`): weekly slots start on a Monday and span 7 days; two slots on one tank cannot overlap; slot kg cannot exceed the tank's; new slots start open or held, not before this week, at most 400 days ahead; a booked slot cannot reopen, move or be deleted; a done slot is closed; a tank cannot shrink below a live slot or be archived with a booked slot. The guard lets sample rows, an erased account (the `auth.users` row is gone) and `admin_purge_demo` (setting `auctum.demo_purge`) delete slots in any state.
- Until the migration is applied the Capacity tab shows "capacity scheduling is not switched on yet"; the batch log is unaffected.
- Check after applying: `select count(*) from lab_slots;` is 0 until farmers add slots; `select polname from pg_policy where polrelid = 'public.lab_slots'::regclass;` lists `lab_slots_read`, `_write`, `_update`, `_delete`. Roaster requests book a slot through `accept_custom_lot` (see Custom lot requests below).; until then a farmer marks a slot booked by hand.

### Custom lot requests (Phase 3: lifecycle v2, slot booking, cupping gate)
- Migration `20261212000000_lot_requests.sql` (apply with the Management API, as in the README; validate first in a `begin; … rollback;`). Additive. Adds the `roaster_request` source and the stages requested, accepted, scheduled, fermenting, qc_cupping, shipped, delivered, feedback (plus the terminal declined and cancelled) to `custom_lots`; the group-sell stages are untouched and `advance_custom_lot` cannot move a request lot.
- Who sees what: a request is visible only to its farmer, its roaster and platform admins (`custom_lots_read` and `custom_lot_events_read` were narrowed for `roaster_request` rows; custom lot sales stay public). The public ledger gets a leaf per stage, never free text or a cup score. All writes are security-definer RPCs; clients have no table writes. Demo and real accounts cannot request each other.
- Accepting books the farmer's own slot in the same transaction (kg added to `lab_slots.booked_kg`; the slot flips to `booked` when full). A booked slot still cannot reopen, move or be deleted (`lab_slots_guard`). Declining or cancelling is only possible before an accept, so a slot is never released by this flow.
- The farmer's MARK SHIPPED button is hidden until the gate has passed (`advanceButtonVisible` in `src/lib/lotRequests.ts`); `advance_lot_request` still refuses an early ship on the server.
- The cupping gate: `record_lot_cupping` needs a current credential through `edu_gate` (`cupping.independent_standard_check` for HOUSE and SEMI, new `foundry.lot_cupping_panel` for DE NOVO), refuses the farmer, the roaster and any cupper whose business name matches either side's, and requires an attestation, which is stored on the result. A score of 80 or more approves. HOUSE and SEMI need one approval, DE NOVO three distinct panel seats; one failing result closes the round and the farmer reworks (qc_cupping → fermenting) before a new round. Results are append-only in `lot_cupping_results`. There is no employment data, so independence is attested, not verified; a QC manager can revoke a credential in Learn as usual.
- No money moves. `cupper_fee_usd` ($75 or $300) and `cupper_platform_pct` (20) are snapshots for the disclosure; nothing writes to payments or `fee_ledger`. Escrow is Phase 5.
- **Farmer OSP and the upfront quote (migration `20261221000000_lot_request_osp_quote.sql`, applied to prod 2026-10-27).** Every request now carries the roaster-offered Farmer OSP (`custom_lots.osp_per_kg_usd`, $/kg, floor-checked against the $3.00/lb True Price Floor). `lot_request_quote(tier, kg, osp_per_kg)` is the single source of truth for the four-line upfront quote — OSP total, the $900 Design & Protocol Fee (50% later creditable), the Independent Cupper Fee, and a new 1.5% Ledger & Escrow Fee on the OSP — mirrored in `src/lib/lotRequests.ts` (`lotRequestQuote`) and shown on the open request form, the Phase 6 direct-request form, the Phase 9 opportunity board and the Patron commission-claim form. `lot_request_value_share(revenue, roaster_costs, osp_total)` is a separate, display-only estimate of the post-sale split (AUCTUM 15% of gross profit, 60/40 farmer/roaster on the rest) — it is not wired into any screen yet. Still no money moves: these are quotes, never charges. A follow-up migration (`20261222000000_patron_commission_osp_fix.sql`) fixed `patron_commission_claim`, which the OSP migration's `lot_request_insert` signature change had broken.
- **Known gap, needs a decision before Phase 5 goes on:** this request-time quote and the Phase 5 funding-time formula below were decided at different times and have not been reconciled. The upfront quote collects the Design & Protocol Fee and the Cupper Fee at request time; Phase 5's `quoteFunding` independently counts a design credit and the cupper fee again at funding time. Turning Phase 5 on as written today would double-count both. Pick one before the switch flips: either Phase 5's funding charge excludes what the upfront quote already collected, or the upfront quote becomes the only collection point and Phase 5 only moves the OSP into escrow.
- Check after applying: `select policyname, qual from pg_policies where tablename = 'custom_lots';` shows the narrowed `custom_lots_read`; `select action from edu_gated_actions where action like 'foundry.%';` returns `foundry.lot_cupping_panel`; the Market LOT REQUESTS tab loads for a signed-in member.
- Owner credential grant (2026-10-26): the owner's admin account (the only `platform_admins` row, non-demo) was issued all eight credential types in `edu_credential_types` (COLLECTOR_PASSTHROUGH_ATTESTED, CUPPER_PANEL, CUPPER_TIER_1, CUPPER_TIER_2, DOC_OPERATOR, EXCEPTION_ADJUDICATOR, PRODUCER_ONBOARDED, SAMPLE_CUSTODY) through `edu_issue_or_renew`, each with an `issued` event reading 'owner grant by Marcus Oct 26 2026'; no guard was disabled. Terms follow the type (DOC_OPERATOR lapses after 31 days; renew it through the same function). **Independence caveat:** an owner-held cupper credential must not count as independent on any lot where the owner has a stake. The gate only compares the cupper with the lot's farmer, roaster and their business names, so the owner must not cup lots from their own businesses or partners; the credential is for testing and QA. To revoke, set `revoked_at` on the credential row as a recorded admin action; never delete the row.
- Known limit: `custom_lot_events` is append-only with no `account_id`, so erasing an account that owns custom lots (custom lot sale or request) is refused by the append-only guard until that table gets the same cascade exception as `lot_cupping_results`. This predates Phase 3.
- Live smoke test (2026-10-26, prod): a demo roaster sent a request to a demo farmer, the farmer accepted and booked a slot and advanced it to QC / cupping, the farmer's "ship" attempt was refused by the gate, and a demo cupper without a credential saw an empty queue. Test data was removed except what append-only guards keep: one cancelled `custom_lots` row titled `ZZ-LIVE-TEST TOMBSTONE…`, its 5 `custom_lot_events`, and the `ZZ-LIVE-TEST protocol` with its one `protocol_versions` row (demo roaster). Slots and the tank were removed with `auctum.demo_purge`. Leave the tombstone; it is harmless.

### Payees and payout plans (Phase 4: set-up only, no money moves)
- Migration `20261213000000_payees.sql` (apply with the Management API, as in the README; validate first in a `begin; … rollback;`). Additive. **Applied to prod on 2026-10-26** after the Phase 4 merge and recorded in `supabase_migrations.schema_migrations`. On a database without it, the Market GET PAID tab and the lot payout panel say payee setup is not switched on and nothing else changes.
- Tables: `payees` (kind self / coop / exporter, rail payoneer / wise / manual, status draft / needs_provider_account / pending_review / ready / suspended, one default per account), `payee_accounts` (holder name, bank name, last four, currency, provider reference, manual note) and `custom_lot_payouts` (deposit 30, fermentation 20, delivery 40, feedback 10, cup_bonus 0; statuses planned / reached / reached_no_payee only, no amount, paid state or transfer id).
- Collectors: a co-op or exporter payee must carry `COLLECTOR_PASSTHROUGH_ATTESTED` with `attested_at` (check constraint `payees_collector_attested`). The attestation wording is a **legal item** for counsel; the code only records that the farmer ticked it.
- Privacy: all three tables are select-only for `authenticated` (no writes, nothing for `anon`) and visible to the owning farmer and `is_platform_admin()` only. Roasters get milestones and a yes-or-no `payeeReady` from `lot_payout_plan`, never a payee id, name, rail or bank. Free-text fields refuse 8 or more digits (`payee_text_ok`) so a full account number is never stored.
- Verifying a payee: the client can never set `ready` or `suspended`. An admin calls `select admin_set_payee_status('<payee uuid>', 'ready');` (or `'suspended'`) after the provider onboarding or the manual review is done. Editing a payee resets its status.
- Provider status: **Payoneer (default) and Wise (secondary) are stubs.** `src/lib/payoutRails.ts` makes no network call and reads no key; `createPayout` and `startOnboarding` answer `needs_provider_account`. To go live Marcus must open Payoneer and Wise business accounts, store API credentials in Vault, build the provider onboarding and webhook handlers and fill `BLOCKED_COUNTRIES` / coverage with counsel. **Manual** is the fallback: an admin reviews (`pending_review` → `ready`) and pays outside the platform; it answers `not_live` in code.
- Check after applying: `select relrowsecurity from pg_class where relname in ('payees','payee_accounts','custom_lot_payouts');` is all true; `select grantee, privilege_type from information_schema.role_table_grants where table_name like 'payee%' and grantee in ('anon','authenticated');` shows only SELECT for authenticated; a roaster session reads 0 rows from `payees`.
- Validation run before the PR (rolled back, prod untouched): RLS on; anon 0 grants; co-op and exporter without attestation refused; a full account number refused; client insert / update / mark-ready refused; farmer cannot call the admin RPC; roaster sees 0 payee rows and cannot edit a farmer's payee; plan idempotent (5 rows, 100%); payout statuses follow the lot stage and payee readiness; editing resets status; roaster plan leaks nothing; a paid status is refused by the database; deleting a payee nulls the payout payee ids.
- Payouts themselves (Stripe charges, AUCTUM-held transfers, rail payouts, escrow) are Phase 5, after legal and provider sign-off.

### Funding and milestone releases (Phase 5: built, OFF, Stripe test mode only)
**Status: the migrations `20261214000000_lot_funding.sql` and `20261214000001_lot_funding_helpers_anon.sql` were applied to prod and recorded on 2026-10-26; the switch (`app_LOT_FUNDING_ENABLED`) is unset, so funding is OFF.** Until the switch is turned on, the app shows only a grey "needs legal + Stripe sign-off" line on request lots (a missing RPC is treated as off). **Do not turn this on for real customers: it needs legal and Stripe sign-off first.**
- Switch: Vault secrets `app_LOT_FUNDING_ENABLED` (master), `app_LOT_FUNDING_LEGAL_SIGNOFF`, `app_LOT_FUNDING_STRIPE_SIGNOFF`; the value `true` means on, anything else or unset means off. They are listed in `integration_key_names()` so the admin keys page can set them. The two sign-off keys only change the label the UI shows; they do not unlock anything. **There is no live mode:** `lot_funding.mode` is CHECK-constrained to `test`, and `lot-funding-intent` refuses any Stripe key that is not `sk_test_` / `rk_test_` with a `pk_test_` publishable key.
- Money flow (all cents, integer math): roaster pays `Farmer OSP + 1.5 % Ledger & Escrow Fee (half-up) + $900 Design & Protocol Fee + cupper fee − design credit` (prices lowered 2026-10-28, migration `20261227000000`). The lot price sits in `escrow_farmer` and is released per milestone to `release_queue` (30 / 20 / 40 / 10 %, the last takes the remainder) when the lot reaches accepted / fermenting / delivered / feedback. The cupper fee splits 80 % cupper / 20 % AUCTUM. Each settled lot's $900 Design & Protocol Fee is recorded in `design_fee_payments` (with `source_custom_lot_id`) and becomes one $450 (50 %) credit against the Design & Protocol Fee of a LATER lot; it never applies to its own lot, never reduces the OSP, and no longer expires. A refund returns escrow in cash plus the fee in proportion; the design and cupper fees are kept. Floor: the price must be at least `300 ¢/lb × 2.204623 lb/kg × kg`, rounded up (600 kg → $3,968.33).
- Release statuses are `no_payee`, `needs_provider_account`, `manual_review`. Nothing is ever marked sent, because the Phase 4 rails are stubs. A release is capped by the escrow balance (a partial refund shrinks the last milestones first). `completed` means the lot reached feedback, every release is queued, the bonus is waived or paid, and escrow is zero.
- Cup-score bonus (decided 2026-10-26): score 86+ → 5 %, 80+ → 3 %, 75+ → 1 %, else none; the roaster tops it up at feedback with the 1.5 % Ledger & Escrow Fee on top.
- Bank transfer (decided 2026-10-26): allowed when the total charge is at least $10,000. The Edge Function returns 501 for it (needs a Stripe Customer balance flow). A refund of a bank-transfer lot has to be paid back by hand.
- Disputes and refunds: either party can open a dispute (releases pause); staff resolve with `select admin_resolve_lot_dispute('<funding>', 'resume' | 'refund' | 'partial_refund', <cents>);`. A refund of the unreleased escrow restores the design credit first, returns the fee in proportion and refunds the rest as cash; the cupper fee is never refunded. A roaster can request a refund (`request_lot_refund`) and staff approve or decline (`admin_decide_lot_refund`).
- Applied 2026-10-26: `20261214000000` was validated twice in `begin … rollback`, applied and recorded. A follow-up, `20261214000001_lot_funding_helpers_anon.sql`, removes `anon`/PUBLIC execute from the ten pure rule helpers (`lot_funding_fee_bps` and friends). Its first draft briefly granted every `lot_funding_*` function to `authenticated`; that was corrected within a minute (internal writers `lot_funding_post`, `_balance`, `_credit_available`, `_refund_escrow`, `_flag`, `_require` and service-only `settle_lot_funding` stay closed), with funding OFF and zero rows. Live smoke test: lots show the grey line, the farmer sees no fees or ledger, and every quote/start/settle call is refused while the switch is off.
- Staff test controls (admin only, switch must be on): `select admin_record_design_fee('<roaster account uuid>', 'note');`, `select admin_test_settle_lot_funding('<funding>');` (stands in for the Stripe test webhook), `select process_lot_releases('<lot>');`.
- **Not built (needs work before anyone could go live):** the Stripe webhook that calls the service-role `settle_lot_funding` on `payment_intent.succeeded` (and for refunds and disputes); the design-fee checkout; cupper payouts; bank-transfer instructions; any real payout through Payoneer or Wise; a live-mode migration (it deliberately does not exist).
- **Go-live gate (all needed, none done):** (1) legal sign-off on holding customer funds (money transmission, who the escrow holder is, terms of service for roasters and farmers, the farmer pass-through wording); (2) Stripe sign-off that this use is allowed on AUCTUM's platform account, plus a decision on Connect vs. platform-held funds; (3) Payoneer and Wise business accounts for the payout side; (4) Marcus's decision on the refund rules (the 15 % royalty surcharge was decided 2026-10-27: buyer pays it on top, the author keeps 100 %; the bonus ladder, the $10,000 bank-transfer threshold and the flat $3/lb floor were decided 2026-10-26); (5) the webhook built, tested in Stripe test mode and reviewed; (6) a separate migration adding a live mode, reviewed on its own.
- Validation before the PR (rolled back, prod untouched): RLS on all four tables; `anon` 0 grants; `authenticated` 0 write grants; `settle_lot_funding` executable by `service_role` only; switch off refuses quote and start; floor, bank-threshold, stranger and farmer refusals; ledger sums to zero; append-only enforced; live-mode and under-floor rows blocked; releases `no_payee` then `needs_provider_account`; dispute pause; partial refund; bonus; bank-transfer decline and approve; TS and SQL quotes agree in 404 of 404 randomized cases.


### Verified relationships (Phase 6: live on prod since 2026-10-27)
**Status: `20261215000000_verified_relationships.sql` was applied to prod and recorded on 2026-10-27 (CDT) after two rollback validations. Post-apply check: RLS on, plan keys on the three business plans, no internal-function grants, only `profile_verified_relationships` open to anon. Live demo-account check passed (invite, confirm, admin verify with proof text, direct request, badge on the lot card and profile, a Pro roaster sees the upgrade prompt); the test relationship was deleted and the test lot tombstoned.**
- What it is: a farmer and a roaster who have already worked together are linked, with both sides confirming and an admin verifying. A verified pair can send a direct lot request (no open capacity needed) and both profiles show a **Verified relationship** badge. It never changes a price: the upfront quote (Farmer OSP, $900 Design & Protocol Fee at 50% creditable, Independent Cupper Fee, 1.5% Ledger & Escrow Fee on the OSP) and the $3/lb floor are the same on every lot.
- Plan gating (enforced in SQL and mirrored in the UI): farmers always free; invite, accept and direct request need the feature `foundry:verified-relationships`, and authoring or requesting a De Novo lot needs `foundry:de-novo`. Both are in Roaster Business, Founding Roaster and Roaster Scale (`src/lib/plans.ts`, regenerate the seed with `node scripts/gen-billing-migration.ts`); Roaster Pro is not. Declining, withdrawing and ending are never gated, and a downgraded roaster keeps existing relationships (they simply cannot use the gated actions).
- Verify a relationship (admin): open **Market › RELATIONSHIPS** while signed in as an admin; the **Admin · verify relationships** list shows pairs that both confirmed. Record what you saw (a prior verified lot id or invoice number, at least 5 characters) and press VERIFY. In SQL: `select verify_relationship('<relationship id>', 'Lot L-2025-118, invoice INV-204');` while acting as an admin. If you cannot find proof, press CANNOT VERIFY (ends it as revoked, reason *Could not verify*).
- End one: either party, or an admin, from the same tab (`revoke_relationship`). The row stays for the record (status `revoked`, reason, who, when); a new invitation between the same two can be sent afterwards because the one-live-pair index only covers invited / confirmed / verified.
- Look at one: `select r.status, r.verified_at, r.evidence, e.event, e.created_at from farmer_roaster_relationships r join relationship_events e on e.relationship_id = r.id where r.id = '<id>' order by e.created_at;` (service role or the SQL editor; clients cannot read other people's rows).
- Ledger: a direct request writes one leaf, *direct request · verified relationship*, with no names. The public badge RPC returns display names of verified pairs only.
- Privilege check after applying: `select routine_name, grantee from information_schema.routine_privileges where routine_schema = 'public' and routine_name in ('relationship_event', 'relationship_plan_error', 'lot_request_insert', 'protocol_version_denovo_gate', 'relationship_events_no_update') and grantee in ('PUBLIC', 'anon', 'authenticated');` must return no rows, and `anon` may execute only `profile_verified_relationships`.
- Known limit: deleting an `auth.users` row that has custom-lot events is blocked by the append-only guard on `custom_lot_events` (unchanged from Phase 3). `relationship_events` rows cascade with their relationship.
- Validation run before the PR (rolled back, prod untouched): both parties must confirm; only an admin verifies and only after both confirmed; evidence required; a stranger cannot read or act; the one-live-pair index; decline, withdraw and revoke paths; a Pro roaster is refused (invite, accept, direct request) with the plan message while a Business roaster and every farmer pass; a downgraded roaster loses the gated actions and keeps leaving; De Novo trigger blocks a Pro roaster and lets Semi and House through; a direct request creates a normal request with `direct_request` true and the same fee snapshot; the board puts it first with `verifiedRelationship`; the public badge shows verified pairs only; internal helpers have 0 grants to anon, authenticated or PUBLIC; `request_custom_lot` behaves exactly as before.

### Credential ladder (Phase 8: live on prod since 2026-10-27)

- What it is: farmer levels **Listed, Qualified, Proven, Partner**, earned from Track G (Fermentation Operator credential) and the farmer's clean-lot record. Full rules, thresholds and limits: `docs/credential-ladder.md`.
- It gates two actions in the database (`accept_custom_lot`): any request needs Qualified, a DE NOVO request needs Proven. It also gates `fermenting → qc_cupping` on signed fermentation QC checks. It never changes a fee or a price.
- **Support:** a farmer who "cannot accept" is almost always Listed: check Learn Track G completion, then the Fermentation Operator credential state in the admin credentials view (lapsed after 365 days, renew by the refresher). `select public.ladder_level('<user uuid>')` is not callable from the client; as an admin use the SQL editor: `select * from farmer_track_record where farmer_id = '<uuid>'` for the counts.
- **Adjusting thresholds:** `ladder_proven_lots()`, `ladder_partner_score()`, `ladder_partner_lots()` are one-line SQL functions; change them in a migration and the constants in `src/lib/ladder.ts` (the parity test will fail until both agree). Run `select public.ladder_sync(user_id) from accounts where persona_tier = 'farmer'` afterwards to refresh derived credentials.
- **Certifying a demo or staff account:** insert through `edu_issue_or_renew(user, 'FERMENT_OPERATOR', …)` so the event log records who and why; do not insert into `edu_credentials` directly.
- Known issue: admin Hide on a QC check is refused by the append-only trigger (pre-existing, not changed here).

### Opportunity board (Phase 9: live on prod since 2026-10-27)

- What it is: Market › OPPORTUNITIES. A roaster posts an open lot; farmers at or above the minimum level apply; the roaster selects one and an ordinary `requested` lot is created. Full description: `docs/opportunity-board.md`.
- **No boosts, no ranking, no new fee.** Do not add a "featured" flag, a paid placement or a score without a new decision from Marcus; the parity test fails if the migration gains such a term.
- **Support:** "I cannot apply" is the Phase 8 level gate (read the reason on the card). "I was selected but cannot see it": the lot is in Market › LOT REQUESTS at stage requested; the farmer must accept it into a slot. "The roaster cannot post": persona must be roaster, De Novo needs Roaster Business, 5 open at a time, kg at or above the tier minimum.
- **Cleanup of test data:** opportunities and applications can be deleted in SQL. A lot a selection created must be tombstoned like any lot (stage `cancelled`, title `ZZ-LIVE-TEST TOMBSTONE`, under `auctum.demo_purge`), never deleted.
- **Adjusting the cap or window:** `opportunity_max_open()` and `opportunity_max_days()` are one-line SQL functions; change them and `src/lib/opportunities.ts` together.

### Patron (live on prod since 2026-10-27)

- What it is: a fifth persona approved by an administrator. Description, fees and decisions: [patron.md](patron.md).
- **Approve or decline:** Admin → Patron applications. A decline needs a reason (the applicant reads it). Both write `admin_log` (`patron.approve`, `patron.decline`).
- **No new fee, no plan, funding off.** Do not add a Patron price, membership or rate without a decision from Marcus; `scripts/patron.test.ts` fails if the migration gains such a term.
- **Revoke:** set the tier back to consumer under Users & roles. Commissions stay on the record.
- **Demo login:** `demo+patron@auctum.coffee`; password only in the demo credentials file, never in a doc.
- Tests: `scripts/patron.test.ts`.

### Croaster
- Browser-only (Web Bluetooth, service `1cc9b045-a6e9-4bd5-b874-07d4f2d57843`). Nothing is stored until the roaster chains a version into `recipe_versions` (RLS applies as for Artisan import).

### Tests
- `npm test` → `scripts/retail-roast.test.ts` (GTIN, Digital Link, Croaster parsing and profile building); `scripts/protocol.test.ts` (protocol / roast split and backfill mapping); `scripts/labSlots.test.ts` (capacity calendar rules and SQL parity); `scripts/lotRequests.test.ts` (request lifecycle, MOQ, slot booking, cupping gate, independence and SQL parity); `scripts/relationships.test.ts` (verified-relationship rules, plan gate, SQL parity and privilege guards); `scripts/alogExport.test.ts` (`.alog` export round trip).
- `platform-e2e.mjs … map` → map privacy, verified origins, GTIN constraint.

## 12. Payments rail (Stripe Connect)

Design and amendments: `docs/payments/SPRINT-PLAN.md`. Migrations `20261119000000_plan_catalog` → `20261122000000_rls_tightening`.

**Changing the plan catalog after the first hosted deploy:** edit `src/lib/plans.ts`, run `node scripts/gen-billing-migration.ts` (regenerates `20261021000000_auth_billing.sql` and `20261119000000_plan_catalog.sql` in place — correct for a fresh database, but a database that has already applied those timestamps never re-runs them). To reach an already-migrated database (hosted), copy the regenerated `20261119000000_plan_catalog.sql` body into a new, freshly dated migration (`supabase/migrations/<today>_catalog_sync.sql`) — it is a full idempotent upsert of the whole catalog, so replaying it is always safe, even against a database several catalog versions behind. See `20261124000000_catalog_sync.sql` for the pattern.

### How money moves
- Charges are **direct charges** on the seller's own Stripe account (Stripe-dashboard accounts via Account Links). The seller is merchant of record: refunds, disputes and Stripe's processing fee hit their balance. AUCTUM's `application_fee_amount` = marketplace take + platform margin.
- `payment_quote(kind, ref)` (SQL) is the only source of amounts. `create-payment-intent` copies it; `payments-webhook` settles through `settle_payment` (transition-guarded, one transparency-log leaf, two `fee_ledger` rows). Refunds return the take in proportion (the webhook refunds that part of the application fee); the margin is kept.
- Legacy orders reach `paid` only through a settled card payment. A seller paid off-platform seals the order (`advance_order` → `sealed`, noted "settled off-platform").
- Group-buy orders are paid through the member's cycle balance (to the coordinator), never separately.
- Farmers record floor/share/tip payouts through `record_farmer_payout` (never plan-gated); direct inserts are closed.

### Settings (Settings → Platform keys → Stripe Connect; stored in Vault)
| Key | Default | Meaning |
|---|---|---|
| `PAYMENTS_ENABLED` | `false` | Kill switch. Off → quotes say `payments_disabled`; invoices fall back to mark-paid. |
| `MARKETPLACE_TAKE_PCT` | `2.0` | Take for sellers who connect while the founding window is closed (snapshotted per seller). |
| `FOUNDING_TAKE_PCT` | `1.25` | Take snapshotted while `FOUNDING_WINDOW_OPEN=true`. |
| `FOUNDING_WINDOW_OPEN` | `true` | Close it when the founding cohort is full. |
| `PAYMENTS_PLATFORM_MARGIN_BPS` | `0` | Founder decision; adds to the application fee. |
| `PAYMENTS_PROCESSING_FEE_PCT` / `_FLAT_CENTS` | `2.9` / `30` | Shown to buyers only (Stripe charges the seller). |
| `STRIPE_PUBLISHABLE_KEY`, `STRIPE_CONNECT_WEBHOOK_SECRET` | — | Browser key; Connect endpoint signing secret. |

Defaults live in one place: `payment_param()` in `20261120000000_payments_rail.sql`.

### Connect webhook
Endpoint `https://<project-ref>.supabase.co/functions/v1/payments-webhook` as a **Connect** endpoint; deploy with `--no-verify-jwt`. Events: `payment_intent.succeeded`, `payment_intent.processing`, `payment_intent.payment_failed`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.closed`, `account.updated`, `payout.paid`, `payout.failed`. Local testing: `stripe listen --forward-connect-to localhost:54321/functions/v1/payments-webhook` (stripe/stripe-cli).

### Go-live checklist
1. Connect platform profile, KYC and branding in Stripe; register the Connect webhook; set the keys above (test mode first).
2. Decide `PAYMENTS_PLATFORM_MARGIN_BPS`.
3. Create the nine live plan prices (section 2b) and archive the old ones.
4. Onboard one seller to `charges_enabled`, run a $1 live charge and a refund, then set `PAYMENTS_ENABLED=true`.
5. Platform terms with the fee disclosure; pricing-change notice to existing subscribers.

### Runbooks
- **Grandfathered subscribers:** `select user_id, plan_code, stripe_price_id from billing_subscriptions where status in ('active','trialing','past_due') and stripe_price_id not in (select stripe_price_id from billing_plans where stripe_price_id is not null);`
- **Founding cohort:** checkout closes each founding plan at `billing_plans.seat_limit` (50). After month 24, set `active = false` on `*_founding` and move remaining founding subscribers to `*_business` prices in the Customer Portal.
- **Kill switch mid-incident:** set `PAYMENTS_ENABLED=false` (Settings); open payments still settle when Stripe reports them; nothing new is charged.
- **Disputes:** sellers respond in their own Stripe dashboard; AUCTUM flags the payment and emails both parties. A lost dispute returns AUCTUM's take.
- **Founding take:** `select user_id, take_pct, founding_member from connected_accounts order by created_at;`

### Tests
`npm test` (`plans.test.ts`, `payments.test.ts`) and `platform-e2e.mjs … payments` — with stripe-mock (`docker run -p 12111:12111 stripe/stripe-mock:v0.206.0`) and the local functions env `STRIPE_API_HOST=host.docker.internal:12111`; pass `CONNECT_WEBHOOK_SECRET` to the harness to exercise the signed webhook.

### Money-table policies (after `20261122000000_rls_tightening`; hosted policies verified 2026-10-24 — still open by design: `listings`, `group_buy_commits`, `tips` inserts and the `orders` read, follow-ups)
| Table | Read | Write |
|---|---|---|
| `orders` | open (follow-up: party-only) | insert: signed-in users; update/delete: none — `advance_order`, `confirm_draft_order`, `settle_payment` |
| `farmer_payouts` | public (transparency) | `record_farmer_payout` only |
| `cycle_ledger` | member / coordinator | coordinator edits offline lines; settled **card-payment** lines are locked (trigger) |
| `payments`, `fee_ledger` | the two parties | service role only; `fee_ledger` append-only |
| `connected_accounts`, `payouts` | the seller | service role only |
| `payment_events` | nobody | service role only |

## 13. AI backgrounds (sunra.ai)

- **Key:** `npx supabase secrets set SUNRA_KEY=... --project-ref <ref>` (never in the web app or the repo). Deploy with `npx supabase functions deploy profile-ai --project-ref <ref>`.
- **Controls:** Admin → Platform settings → AI BACKGROUNDS. Switch generation off, change the monthly cap (default $100), per-member caps (20 images, 3 videos), eligible personas, the model allowlist and the per-request prices used to reserve budget. Every save is in `admin_audit`.
- **Spend:** `profile_ai_generations` records an estimate when the request is made and the billed amount from sunra.ai when it finishes. The banner on every admin section appears at 80% and at 100%. At 100% generation pauses for everyone until the 1st of the next month (UTC); uploads keep working.
- **Drafts:** pg_cron job `profile_ai_expire_drafts` (03:23 UTC daily) marks drafts older than 30 days expired; the next `profile-ai` call removes their files.
- **Reports:** the REPORTED BACKGROUNDS card hides or dismisses reported media. Hiding removes it from the page and adds it to the profile's hidden list.
- **Loop videos** stay off until the Cloudflare Stream keys are set.

## Security notes (2026-10-29, migration 20261235000000)
- POS merchant keys (MoMo, ZaloPay, VNPay) live in `pos_payment_settings`, owner-only RLS. Never put a key in `profiles.metadata`: profiles are publicly readable.
- `demo_hidden` on `profiles` must stay RESTRICTIVE (the migration asserts it); demo profiles are visible only to their own login and platform admins.
- `space-documents` is a private bucket. Reads use signed URLs (`documentUrl()`, 5 minutes) and the `space_documents_read` policy: the uploader, or a reader `space_can_read` allows on the post that carries the document.
- `ndvi_readings` is written by the `satellite-ndvi` Edge Function (service role) or the plot's owner; anon cannot write.

## Lint status (2026-10-29)

`npx eslint .` reports 128 errors (down from 153). What remains is two rule families that need component refactors, not mechanical fixes: `react-hooks/set-state-in-effect` (about 66: data loads that call setState inside useEffect) and `react-refresh/only-export-components` (59: files that export helpers next to components, which only affects hot reload in dev). Move helpers to `src/lib/` when you touch one of those files. The profiles row type lives in `src/lib/profile.ts`; use `Pick<ProfileRow, ...>` rather than redeclaring columns. Unknown paths render `src/pages/NotFound.tsx` with `robots: noindex`; the Worker still returns status 200 for them.
