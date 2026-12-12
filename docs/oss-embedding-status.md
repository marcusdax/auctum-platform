# Open-source embedding status

An honest audit of every GitHub project the platform draws on: what works end to end, inside which persona tool, and what is still missing.

| Status | Meaning |
|---|---|
| ✅ **Complete** | The capability the platform needs from this project works end to end inside the named tool, enforced by the database, covered by `scripts/platform-e2e.mjs`. |
| 🟡 **Partial** | The core works; a named capability is still missing (listed). |
| ❌ **Not embedded** | Evaluated and documented; not built. |

Ground rule: AGPL/GPL projects are reimplemented natively (no code copied); MIT/Apache/ISC libraries may be used as dependencies. Everything below runs inside the existing persona tools — no new tool slugs.

Test coverage: `node scripts/platform-e2e.mjs <api> <anon key> <db container> [section]` — 15 sections, **275 checks**, all passing on the local stack (2026-10-21).

---

## 1. Complete (✅)

### Foundation

| Project | Where (persona → tool → tab) | What works end to end | e2e section |
|---|---|---|---|
| nayuki/QR-Code-generator + `qrcode` (MIT), react-qrcode-logo (pattern) | Shop → QR Generator | Real QR encoding, ECC L–H, SVG/PNG, print sheet, ZIP batch, centre seal | — |
| ai-restaurant-claude, restaurant-menu-engineering | Shop → Menu Engineering | Kasavana–Smith matrix from POS units; recipe costing written back to the menu | — |
| TallyUp / munch-stamp | Shop → Loyalty → Punch Cards | Phone identity, one-time nonce QR, replay-proof, reward rollover | — |
| Brewtarget | Roaster → Recipe Versioning → Diff | Field diff, curve overlay, ΔBT/min, parent-hash check | — |
| api-platform/schema-generator | Shop → Schema Export; `/p/:handle`, `/scan/:lot` | Typed JSON-LD, AggregateRating from first-party reviews only | — |
| openfoodfacts (scan-to-story) | Consumer → `/scan/:lot` | No-login scan page, badges with evidence, cost breakdown, tip the farmer | — |
| supabase/auth, nextjs-subscription-payments, checkout-single-subscription | `/account`, `/pricing`, paywall | Accounts, plans, Stripe mirror, entitlements in SQL; **every business table owner-scoped by RLS with plan checks in the database** | `tenancy` |

### Previously partial — now complete

| Project | Where | What works end to end | e2e section |
|---|---|---|---|
| **knadh/listmonk** | Shop → Customer Feed → Email Campaigns | Double opt-in with signed confirm links; campaigns rendered in SQL, sent by `email-worker` (Resend / Postmark / log); open pixel and signed click redirects; one-click unsubscribe (RFC 8058); scheduled sends; delivery log | `email` |
| **mautic/mautic** | Shop → Automations | Runs created by real events (sign-up, visit, lapse); waits scheduled; `automation_tick` every 5 min; points persisted; "run due steps now" | `email` |
| **amicalhq/refref** | Shop → Loyalty → Referrals | `?ref=` captured on the home and scan pages; claim on sign-up or first POS sale (phone matched on the national number); fraud guards | `referrals` |
| **google/trillian** | Trust → Transparency log | Append-only log fed by triggers (badges, certificates, roast versions, farm logs); `tree-head` signs Ed25519 heads; optional witness (webhook / GitHub); browser verifies signatures and proofs | `trillian` |
| **Stripe Connect** (stripe-node / stripe-js / react-stripe-js, MIT; patterns from stripe-samples/accept-a-payment and stripe-connect-rocketrides; tested against stripe/stripe-mock) | Invoices, Market orders, group-buy balances (PAY ONLINE); Settings → Getting paid | Direct charges on each seller's own account with AUCTUM's application fee; SQL quote is the only source of amounts; idempotent signed webhook settles, refunds and disputes; settled payments are transparency-log leaves. Replaces the Foodsoft/Mercur payment gaps. | `payments` |
| **artisan-roaster-scope/artisan** | Roaster → Recipe Versioning → Artisan Import | `.alog` parsing, SHA-256 version hashes chained and logged; drag-and-drop and folder import; **`.alog` export** from Recipe Versioning and Flavor Foundry (stored curve, or a labelled target curve; round trip tested through the importer, not yet opened in Artisan itself) | `trillian` |
| **IiemB/Croaster** (MIT) | Roaster → Recipe Versioning → Croaster Live | Web Bluetooth BT/ET/RoR stream, CHARGE/DRY/FCs/DROP marks, chained as the next recipe version, CSV export; demo simulator | unit: `retail-roast.test.ts` |
| **gs1/GS1DigitalLinkToolkit** (Apache-2.0, standard only) | Biz → products (GTIN), Shop → QR | GTIN check digits (app + database), canonical `/01/<GTIN>/10/<lot>` URIs printed on QR codes and resolved by the app | `map` |
| **maplibre/maplibre-gl-js** (BSD-3) + OpenFreeMap / OSM | Market → MAP, `/app/map`, location links | Member map with privacy rounding, verified-origin pins from ledger evidence | `map` |
| **medusajs/medusa** | Roaster → Menu Builder → Price Lists; Market | Customer groups; the database prices every order (`price_order`); best list at checkout; draft orders from cycles | `commerce`, `cycles` |
| **frappe/erpnext** | Roaster → Lot Verification, Order Pipeline | Supplier portal quotes with ledger-counted badges; `award_rfq` creates the purchase order; green-bean inventory fed by accepted inspections | `commerce` |
| **opensourcepos + odoo** | Shop → POS Integration → Register / Inventory / Shift | Server-priced tickets, cash/card tenders, receipts (print + email), barcode input, voids, refunds, Z-report, idempotent offline charges | `pos` |
| **getodk/collect** | Farmer → Harvest Log → ODK Form | Forms library with versions; select_multiple, GPS, photo, repeats; offline outbox; **real ODK Collect devices** via the OpenRosa `odk` function (device tokens) | `odk` |
| **farmOS** | Farmer → Plot Map → GeoJSON; Farm Records; `/scan/:lot` | Polygon boundaries stored and drawn; fermentation series from the form; logs hashed into the transparency log; farmOS JSON:API export | `odk`, `farmos` |
| **learningequality/kolibri** | Learn; Learning Catalog → Offline Packs / Channels | Packs cache lesson audio/images (Track D ≤ 1.5 MB per lesson); offline assessments (attempt saved, answers queued, graded on reconnect, idempotent); co-op channels at `/app/learn?channel=` | `learn` |
| **openfoodfoundation/openfoodnetwork** | Roaster → Cooperative Purchase → Order Cycles; Market; `/p/:handle` | Member commitments tied to a cycle and window; cycle fees (% + flat); producer shopfront on the seller profile | `cycles` |
| **foodcoops/foodsoft** | Cooperative Purchase → Order Cycles / My Account | Pro-rata allocation to 0.1 kg when over-subscribed; charges + fees on finalize; payments without overpayment; member account across cycles; draft orders to confirm | `cycles` |
| **humhub/humhub** | Feed → Spaces | Memberships on accounts with owner/moderator/member roles; scope-enforced streams; comments, likes, images; moderation with reasons; invite links; notifications in-app + opt-in email | `spaces` |
| **twentyhq/twenty + krayin/laravel-crm** | Shop → CRM | Custom fields validated by the database; tasks with reminders (cron sweep → notifications); wholesale quotes priced by the server from the shop's price lists and emailed; purchase history from POS by phone | `crm` |
| **frappe/lms** | Learn → Certificates / Cohorts; QC authoring desk | Certificates issued by the database with the credential, on the account's certificate name, hash reproducible in the browser; public verification by hash; lesson authoring with content versions (material edits re-certify); mentor cohorts (no drift data) | `lms` |
| **GoogleReviewWidget** | Shop → Review Aggregation → Google Sync & Widget | OAuth connect (refresh token server-side), paginated pull every 6 h, deduped on Google's review id; embeddable iframe / script / JSON widget | `reviews` |

### Business suite (added 2026-10-22)

| Project | Where | What works end to end | e2e section |
|---|---|---|---|
| **mercurjs/mercur** (MIT) + **spree/spree** (BSD) | Farmer → Products & Listings; Roaster → Products & Storefront; Shop → Online Store; Market → Shop the network; `/p/:handle` | Every member is a vendor: products with photos, stock and minimums; coffee publishes only on a verified lot; one order per seller, server-priced; buyer order history | `business` |
| **invoiceninja/invoiceninja** (pattern) + **crater-invoice-inc/crater** (AGPL, pattern) | Orders & Invoices / Sales Orders & Invoices / Online Store → Orders | Order → confirm (stock) → ship → deliver → complete; numbered invoices per seller; offline payments (bank, cash, mobile money, card); customer emails each step; printable invoices | `business` |
| **inventree/InvenTree** (MIT) | Shop → Vendors | Suppliers you buy from, spend and order counts, reorder at today's prices, vendor contacts (Shop Pro, without the full CRM) | `business` |
| **chatwoot/chatwoot** (MIT core, pattern) | Feed → For sale on the network; product cards; profiles | "Contact seller" from a post, product or profile becomes a lead in the seller's CRM with a notification | `business` |
| CRM, email and automations for every persona | Buyers CRM (farmer), Customer Feed (roaster) | The shop's CRM, campaigns and automations now serve farmers (CRM + buyer updates, free, 500 emails a month) and roasters (CRM in Pro; campaigns and automations in Business); automations start on `first_order` and `order_shipped` | `business` |

### Social layer (added 2026-10-22)

HumHub is a PHP/Yii application (AGPL), so its model is rebuilt natively on Supabase rather than embedded: one login, one database, RLS everywhere, no AGPL code copied.

| Project | Pattern taken | Where | e2e section |
|---|---|---|---|
| **humhub/humhub** | Spaces per member and community, streams (topic channels), follow vs join, pinned posts, mentions, topics, unread counts, moderation and reports | Feed → Spaces | `social` |
| **bluesky-social/social-app** (MIT) | Thread layout, optimistic reactions, "new posts" pill, share sheet, clear end-of-feed marker | PostCard, Commons | `social` |
| **mastodon/mastodon** (AGPL, pattern) + **misskey-dev/misskey** (AGPL, pattern) | #topic extraction and trending topics; emoji reactions with one reaction per member | Commons, PostCard | `social` |
| **pixelfed/pixelfed** (AGPL, pattern) | Multi-photo posts, grid and swipeable lightbox, client-side compression | Composer, PostCard | `social` |
| **owncast/owncast** (MIT, pattern) | Go-live flow from the space, live badge and "live now" rail, replay after the broadcast | GoLive, Spaces hub | `social` |
| **Chocobozzz/PeerTube** (AGPL, evaluated) | Video hosting — replaced by Cloudflare Stream (transcoding, adaptive playback, WebRTC live) | `media` function | `social` |
| **forem/forem** + **discourse/discourse** (patterns) | Engagement ranking with time decay (score / (age+2)^1.5), threaded replies, report-to-moderator | Commons TOP, replies, reports | `social` |

Engagement design: reactions, mentions, follows, unread counts, live notifications and share links drive return visits; deliberately left out are streak pressure, fake scarcity, auto-playing endless video and notification bait. Email notifications stay opt-in, and the feed ends with "You're all caught up".

### Assistant (added 2026-10-23)

| Project | Used for | Where |
|---|---|---|
| **mlc-ai/web-llm** (Apache-2.0) | On-device offline assistant (Gemma 3 1B / Qwen3 1.7B over WebGPU, in a Web Worker) | Ask · Free → Use without internet |
| **openai/whisper** via Workers AI (MIT weights) | Voice questions in Vietnamese and 90+ languages | `/api/transcribe` |
| **google/gemma** 4 and **aisingapore/sea-lion** v4 via Workers AI (open weights) | Free, keyless answers; SEA-LION for Southeast Asian languages | `/api/assist` |
| **lucaong/minisearch** (MIT, pattern) | BM25 retrieval, re-implemented in ~80 lines shared by the Edge Function and the Worker | `_shared/knowledge-search.ts` |
| **assistant-ui/assistant-ui** + **CopilotKit/CopilotKit** (MIT, patterns) | Streaming states, confirm-before-act tool cards, floating draggable launcher | Copartner panel |
| **open-webui/open-webui** (pattern) | Mode switch between a local/open model and a hosted expert model | Ask · Free / Expert tabs |

Evaluated, not embedded: vercel/ai (the Anthropic SDK already streams what we need), lobehub and open-webui as whole apps (separate servers), whisper.cpp / sherpa-onnx in the browser (larger downloads than Workers AI Whisper for the same result), Piper TTS (the phone's built-in voices already speak Vietnamese).

## 2. Still partial (🟡)

| Project | Missing | Why / next step |
|---|---|---|
| farmOS | Two-way sync with a running farmOS server (export only today) | Needs a farmOS instance and OAuth client; a `farmos-sync` function would push logs via JSON:API |
| Artisan | Live roast capture from hardware | Covered by Croaster Live (Bluetooth); other hardware stays in Artisan, import is complete, and `.alog` export is live (Kaffelogic `.kpro` export is live since Phase 7, tested against real Kaffelogic profiles; Aillio RoasTime is listed as coming soon, no documented profile file: `docs/machine-exports.md`) |
| Medusa | Stock reservations on draft orders | Draft orders do not hold inventory yet |
| HumHub | Non-image file attachments (PDF, documents) | Photos (up to 10 per post) and Stream video today; a `space-files` bucket is the next step |

## 3. Evaluated, not embedded (❌)

| Project | Why not (now) | When it would make sense |
|---|---|---|
| stripe/sync-engine | The webhook mirrors what the paywall needs | Invoices, refunds etc. queryable in Postgres |
| lago, meteroid, flexprice, openmeter | Metered billing; plans are flat | Billing the marketplace take |
| killbill | Heavy ops for flat plans | Enterprise invoicing |
| polar | Merchant-of-record alternative | Global sales tax handled for you |
| better-auth, logto, ory/kratos | Supabase Auth is wired into RLS | Only if you leave Supabase |
| hyperswitch | Multi-processor routing | At scale |
| moodle | Heavier than needed | Institutional catalogues |

---

## 4. What only you can do

Nothing below can be done from code: each needs your accounts, keys or a decision. Exact commands are in the [Ops Manual §2d](ops-manual.md#2d-platform-services).

| # | Action | Unlocks |
|---|---|---|
| 1 | **Apply all migrations** in `supabase/migrations/` to the hosted project, in filename order (`supabase db push`) — 20 files up to `20261105000000_google_reviews.sql` | Every feature above goes LIVE on the hosted project (today it runs on the local stack) |
| 2 | **Stripe**: 4 recurring prices with `plan_code` metadata, the webhook endpoint, Customer Portal, `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | Paid plans |
| 3 | **Email provider**: a Resend or Postmark account, a verified sending domain (SPF/DKIM), then `EMAIL_PROVIDER`, `RESEND_API_KEY` or `POSTMARK_SERVER_TOKEN`, `EMAIL_FROM`, `EMAIL_LINK_SECRET`, `EMAIL_LINK_BASE` | Real opt-in, campaign, receipt, quote and notification email |
| 4 | **Google Cloud**: an OAuth web client with the Business Profile API enabled (Google approval for `business.manage` is required), `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` as function secrets, `VITE_GOOGLE_CLIENT_ID` in the web build, redirect URI `https://<site>/app/biz` | Scheduled Google review pull |
| 5 | **Transparency-log signing key**: `TREE_HEAD_SIGNING_SEED` (64 hex) and optionally a witness (`TREE_HEAD_WITNESS_URL` or `GITHUB_WITNESS_REPO` + `GITHUB_TOKEN`) | Production-signed tree heads (without it heads are marked `dev-`) |
| 6 | **Supabase settings**: site URL + redirect URLs, auth SMTP, enable `pg_cron` and `pg_net`, store the Vault secrets (`email_worker_url/key`, `tree_head_url/key`, `google_sync_url/key`) and run the three `schedule_*()` functions once | Every scheduled job |
| 7 | **Deploy the Edge Functions** (`supabase functions deploy …`, with `--no-verify-jwt` for `stripe-webhook`, `email-link`, `tree-head`, `odk`, `review-widget`) | Everything server-side |
| 8 | **Name QC managers**: insert their user ids into `edu_staff_roles` | Assessor desk, lesson media, course authoring |
| 9 | **Anthropic API key** for the Copartner: create one in the Claude Console (set a monthly spend limit there), then `supabase secrets set ANTHROPIC_API_KEY=…` | The AI expert guide on every page. Optional backup when Claude credit runs out: a free Gemini API key from Google AI Studio → `supabase secrets set FALLBACK_AI_API_KEY=…` (read the Gemini free-tier data and EU/UK terms in Ops Manual §2d first) |
| 10 | **Legal review** of the Vietnamese pass-through attestation text and the certificate wording | Production use of Track D attestations |
| 11 | **Cloudflare Stream**: subscribe in the Cloudflare dashboard, create an API token with Stream: Edit, paste it and the account id in Settings → Platform keys | Video uploads and live broadcasts in Spaces |

## 5. Remaining engineering (I can build these)

| Item | What | Where |
|---|---|---|
| Gate surfaces | Retained samples (pull signature, cabinet log, destruction witness) → `SAMPLE_CUSTODY`; Tier 2 disposition → `EXCEPTION_ADJUDICATOR` (money-adjacent, blocks); document-intake OCR acceptance → `DOC_OPERATOR`; collector partner status → `COLLECTOR_PASSTHROUGH_ATTESTED` | The Learn sidebar marks these "GATE DEFINED · SURFACE NOT BUILT YET" |
| farmOS sync | `farmos-sync` push function | Farmer → Farm Records |
| Foodsoft payments | Stripe payment link per member balance | Cooperative Purchase → My Account |
