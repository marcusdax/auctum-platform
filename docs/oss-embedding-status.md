# Open-source embedding status

An honest audit of every GitHub project the platform draws on: what is **fully embedded**, what is **partially embedded**, and **exactly what it takes** to embed the rest seamlessly into the persona tools.

**How to read the status**

| Status | Meaning |
|---|---|
| ✅ **Complete** | The capability the platform needs from this project works end to end inside the named tool. |
| 🟡 **Partial** | The core pattern works, but named capabilities of the project are missing. |
| ⚪ **Pattern only** | A UX/data pattern was borrowed; the project's functionality itself is not present. |
| ❌ **Not embedded** | Evaluated and documented; not built. |

Ground rule: AGPL/GPL projects are reimplemented natively (no code copied); MIT/Apache/ISC libraries may be used as dependencies.

---

## 1. Fully embedded (✅)

| # | Project | Licence | Where (persona → tool → tab) | What works end to end |
|---|---|---|---|---|
| 1 | **nayuki/QR-Code-generator** + **qrcode** (npm) | MIT | Shop → QR Generator → Sheet / Print Batch | Real QR encoding, ECC L/M/Q/H, vector SVG, PNG, print sheet, ZIP batch + manifest CSV |
| 2 | **gcoro/react-qrcode-logo** (pattern) | MIT | Shop → QR Generator → Print Batch | Centre seal overlay with forced ECC H |
| 3 | **zubair-trabzada/ai-restaurant-claude** (Kasavana–Smith) | MIT | Shop → Menu Engineering → Matrix | Quadrants from real 28-day POS units, units-weighted CM, per-group thresholds, inline re-pricing |
| 4 | **restaurant-menu-engineering** (plate costing) | — | Shop → Menu Engineering → Recipe Costing | Recipe cards → cost per unit → food-cost % → written back to the menu |
| 5 | **TallyUp / munch-stamp** (café punch cards) | — | Shop → Loyalty → Punch Cards | Phone identity, one-time nonce QR (120 s), replay-proof, reward rollover |
| 6 | **Brewtarget** (recipe lineage/diff) | GPL-3.0 | Roaster → Recipe Versioning → Diff | Field diff, curve overlay, ΔBT per minute, parent-hash check |
| 7 | **api-platform/schema-generator** (schema.org) | MIT | Shop → Schema Export / Review Aggregation; `/p/:handle`, `/scan/:lot` | Typed CafeOrCoffeeShop / LocalBusiness / Product / AggregateRating JSON-LD (first-party ratings only) |
| 8 | **openfoodfacts** (scan-to-story) | AGPL-3.0 | Consumer → `/scan/:lot` | No-login scan page, live lot resolution, badges with evidence, cost autopsy, scan counter, tip the farmer |
| 9 | **supabase/auth** | MIT | Everyone → `/account` | Sign-up with persona, sign-in, password reset, session, account + public profile created on sign-up |
| 10 | **vercel/nextjs-subscription-payments** (schema + webhook sync) | MIT | Roaster & Shop → paywall, `/account`, `/pricing` | Plans, Stripe customers/subscriptions mirror, signed + idempotent webhook, entitlements in SQL, tool and sub-tab gating — *goes live once Stripe keys are set (§4)* |
| 11 | **stripe-samples/checkout-single-subscription** | MIT | `/account`, Paywall | Stripe Checkout for subscriptions + Customer Portal for change/cancel — *needs Stripe keys (§4)* |

---

## 2. Partially embedded (🟡) — what works, what's missing, what to do

### Farmer

| Project | Tool → tab | Works today | Missing | To embed fully |
|---|---|---|---|---|
| **getodk/collect** (Apache-2.0) | Harvest Log → ODK Form | XLSForm engine: relevant, constraint, required, calculate, if/round/string-length; durable outbox; auto-send on reconnect; survey CSV export | `select_multiple`, repeat groups, GPS/photo/barcode questions, form versioning, multi-form library; interop with real ODK Collect / ODK Central | (1) Add question types `geopoint` (Geolocation API), `image` (camera → Supabase Storage), `select_multiple`, `begin repeat`. (2) A `forms` table so collectors pick from versioned forms. (3) Optional: accept ODK Central submissions via an Edge Function so Android ODK Collect devices post straight into `harvest_logs`. |
| **farmOS** (GPL-2.0) | Harvest Log → Farm Records; Plot Map → GeoJSON | Input/observation/activity/maintenance logs with status; plots from GeoJSON Point/Polygon (centroid + ha); GeoJSON export | Polygons not stored (only centroid/area); fermentation logs as time series; logs not hash-anchored; no farmOS server sync; geodata not shown on roaster lot pages | (1) Add `plots.boundary jsonb` and keep the polygon; render it on Plot Map and on `/scan/:lot`. (2) A `fermentation` log type with readings `{t, temp, pH, brix}[]`. (3) Hash each log row and add it as a transparency-log leaf. (4) Optional: two-way sync with a farmOS instance via its JSON:API. |
| **learningequality/kolibri** (MIT) | Learning Catalog → Offline Packs; Learn page | Service-worker shell; per-track packs in the Cache API; offline device TTS in each lesson's language; **lesson completion queued on the device with client-generated keys and synced idempotently** | Packs hold text only (no audio/video files); assessments need a connection (graded on the server by design); no per-co-op content channels | (1) Store lesson media in Supabase Storage and add file URLs to packs (the SW caches them). (2) A `content_channels` table so a co-op publishes its own track set. |

### Roaster / Distiller

| Project | Tool → tab | Works today | Missing | To embed fully |
|---|---|---|---|---|
| **artisan-roaster-scope/artisan** (AGPL-3.0) | Recipe Versioning → Artisan Import | `.alog` parsing (Python literal/JSON), milestones, DTR, loss, RoR, chained version with measured curve | Live roast capture from roaster hardware; roast logs not in the transparency log; version hash is a demo FNV hash, not SHA-256 | (1) Switch recipe version hashes to SHA-256 and add each version as a transparency-log leaf (processing evidence for the Process badge). (2) Live capture stays in Artisan (desktop); add **watch-folder upload**: drag many `.alog` files at once. |
| **frappe/erpnext** (GPL-3.0) | Lot Verification → Intake QC; Order Pipeline → RFQ | QC against acceptance criteria; RFQ → quotes → value-ranked award, unverified suppliers blocked | Green-bean batch inventory ledger; supplier portal (suppliers enter their own quotes); purchase order generated from the award | (1) `green_inventory` (lot, batch, kg in/out) fed by accepted inspections and orders. (2) Supplier-side quote form for signed-in farmers/exporters (RLS: supplier writes own quote). (3) On **Award**, create an `orders` row in the Pipeline automatically. |
| **medusajs/medusa** (MIT core) | Menu Builder → Price Lists | Customer-group price lists with minimums; best list wins | Price lists not applied at checkout in Market; no cart, draft orders or reservations | (1) Store a buyer's customer group on `accounts`. (2) Apply the best price list in Market **Place order** and on order rows. (3) Cart + draft orders for group-buy commitments. |
| **openfoodfoundation/openfoodnetwork** (AGPL-3.0) | Cooperative Purchase → Order Cycles; Market → Group Buys | Clock-driven cycle states; live commits counted inside the window; finalize to ledger | Per-producer shopfronts; distributor fees; commitments linked to a cycle explicitly (today: by time window) | (1) Add `cycle_id` to `group_buy_commits` and choose the cycle when committing. (2) A fee line per cycle (coordinator/distributor). (3) Producer shopfront page listing a farm's open cycles. |
| **foodcoops/foodsoft** (AGPL-3.0) | Order Cycles → Shared ledger | Charges posted on finalize, payments, balances, overpayment guard | Pro-rata allocation when under/over-subscribed; member balances across cycles; payment rails | (1) Allocation step before finalize (scale each commit to available kg). (2) A member account view summing all cycles. (3) Record payments from Stripe/bank transfer. |
| **google/trillian** (Apache-2.0) | Trust → Transparency log | RFC 6962 tree, inclusion and consistency proofs verified in the browser, tree heads, tamper demo | Signed tree heads; heads stored outside the operator's DB (witness); append-only enforced in Postgres | (1) An Edge Function that signs each tree head (Ed25519 key in Supabase secrets) and publishes it. (2) Mirror signed heads to a public place (e.g. a GitHub repo or a witness). (3) Revoke UPDATE/DELETE on `trust_badges`, `certificates`, `tree_heads` (Ops Manual §6). |

### Shop / Bar

| Project | Tool → tab | Works today | Missing | To embed fully |
|---|---|---|---|---|
| **opensourcepos** (MIT) + **odoo** (LGPL) | POS Integration → Register / Inventory | Tickets, tax, charge → orders + per-item sales lines + retail stock moves; on-hand, reorder points | Receipt printing/email; barcode scanning; refunds/voids; tender types (cash/card); shift close; offline POS | (1) Receipt view (print CSS + email via the SMTP relay). (2) Barcode input via camera (BarcodeDetector API) mapped to SKUs. (3) Void/refund writes a negative sale + stock move. (4) Shift Z-report. (5) Route charges through the offline outbox. |
| **knadh/listmonk** (AGPL-3.0) | Customer Feed → Email Campaigns *(Shop Business)* | Subscribers with JSON attributes, double-opt-in status, RFM segments, merge tags, preview, delivery log, `.mbox` export | **Actual sending**; confirmation email with link; open/click tracking; scheduled sends; one-click unsubscribe | (1) Edge Function `send-campaign` using an email API (Resend/Postmark/SES). (2) Opt-in email with a signed confirm link → Edge Function sets `confirmed`. (3) Tracking pixel + link redirects writing `opened_at` / `clicked_at`. (4) `send_at` executed by a scheduled function (pg_cron). (5) Unsubscribe link endpoint. |
| **mautic/mautic** (GPL-3.0) | Customer Feed → Automations *(Shop Business)* | Trigger → send/wait/condition/points builder; point rules; dry-run over contacts | **Execution**: nothing runs on real events; waits not scheduled; points not persisted | (1) `automation_runs` table (contact, automation, step, due_at). (2) DB triggers on `pos_sales`, `subscribers`, `reviews` create runs for matching triggers. (3) A pg_cron job (every 5 min) advances due runs, sends via the email function, persists points. |
| **twentyhq/twenty** (AGPL-3.0) + **krayin/laravel-crm** (MIT) | Customer Feed → CRM *(Shop Business)* | Stage pipeline, rotting windows, activity timeline, duplicate guard | Custom fields; tasks with due dates/assignees; quotes & win probability (wholesale leads); link to POS/loyalty history | (1) `crm_contacts.attribs jsonb` with editable fields. (2) Tasks with `due_at` + reminders. (3) Quotes for wholesale leads (reuse Price Lists). (4) Show the contact's purchases (match phone/email to loyalty/POS). |
| **amicalhq/refref** (AGPL-3.0) | Loyalty → Referrals | Codes, share links, attribution, reward on first purchase (stamp), fraud guards | The share link's `?ref=` is **not captured** — attribution is entered by staff | (1) Read `?ref=` on `/scan/:lot` and the home page, store it (localStorage + cookie). (2) On sign-up or first POS sale with that phone/email, create the `referral_events` row automatically. |
| **GoogleReviewWidget** (MIT, stale) | Review Aggregation → Google Import | Real GBP export import (API JSON/CSV), dedupe on Google id, displayed but excluded from AggregateRating | Scheduled pull from Google; embeddable review widget | (1) OAuth-connected Google Business Profile + scheduled Edge Function import. (2) A small `<script>` widget endpoint rendering first-party reviews + JSON-LD for the shop's own website. |

### Learn / Feed (all personas)

| Project | Where | Works today | Missing | To embed fully |
|---|---|---|---|---|
| **frappe/lms** (AGPL-3.0) | Learn → Certificates | A certificate (SHA-256 identified, verifiable by hash, downloadable, logged as a transparency leaf) is recorded each time the **server** issues a credential; course structure, enrolment, progress, server-graded attempts and credentials are native (`edu_*` tables) | Course authoring UI; cohorts; certificate name still taken from the device | (1) Put the signed-in account's name and `user_id` on certificates. (2) An authoring screen that writes `curriculum.ts`-shaped rows and bumps `content_version`. (3) Cohorts with a mentor. |
| **humhub/humhub** (AGPL-3.0) | Feed → Spaces | Spaces, membership, public/trade/farmer-only visibility, posting | Membership tied to real accounts (today: persona labels); comments, likes, files; notifications; moderation; invites | (1) `space_members.user_id` + RLS from `auth.uid()`. (2) Comments/likes tables. (3) Images via Supabase Storage. (4) Notifications (in-app + email via the relay). (5) Owner moderation. |

---

## 3. Evaluated, not embedded (❌)

| Project | Why not (now) | When it would make sense |
|---|---|---|
| **stripe/sync-engine** (Apache-2.0) | Our webhook already mirrors the objects the paywall needs | If you need invoices, payment methods, refunds etc. queryable in Postgres |
| **getlago/lago** (AGPL), **meteroid** (AGPL), **flexprice** (AGPL), **openmeter** (Apache) | Usage-based/metered billing engines; Auctum's plans are flat monthly | When billing the 1.0–1.5% marketplace take or usage-based supply-side plans |
| **killbill/killbill** (Apache) | Self-hosted billing platform — heavy ops for flat plans | Enterprise invoicing, multiple gateways |
| **polarsource/polar** (Apache) | Merchant-of-record alternative to Stripe | If you want Polar to handle global sales tax/VAT for you |
| **better-auth**, **logto**, **ory/kratos** | Supabase Auth already provides identity and is wired into RLS | Only if you leave Supabase |
| **juspay/hyperswitch** | Payment orchestration across processors | Multi-processor routing at scale |
| **moodle** | Heavier than needed; Kolibri pattern fits offline producers better | Institutional course catalogues |

---

## 4. What you need to do

### A. Things only you can do (accounts, keys, decisions)

| # | Action | Unlocks |
|---|---|---|
| 1 | **Apply the migrations** to your Supabase project, in order: `20261019000000_base_profiles_local_parity.sql` (no-op on yours), `20261020_oss_patterns.sql`, `20261021000000_auth_billing.sql` | All 27 OSS tables go LIVE; accounts, plans, entitlements |
| 2 | **Create a Stripe account** (test mode first). Create 4 recurring prices — Roaster Pro $49, Roaster Business $149, Shop Pro $49, Shop Business $149 — each with **price metadata `plan_code`** = `roaster_pro` / `roaster_business` / `shop_pro` / `shop_business` | Checkout knows what to sell |
| 3 | **Set Edge Function secrets**: `supabase secrets set STRIPE_SECRET_KEY=… STRIPE_WEBHOOK_SECRET=… SITE_URL=https://your-site` | Checkout, portal, webhook |
| 4 | **Deploy the functions**: `supabase functions deploy create-checkout-session customer-portal` and `supabase functions deploy stripe-webhook --no-verify-jwt` | Same |
| 5 | **Add the webhook endpoint** in Stripe → `https://<project>.supabase.co/functions/v1/stripe-webhook` with events `checkout.session.completed`, `customer.subscription.created/updated/deleted`, `price.created/updated` | Subscriptions sync; price ids fill in automatically |
| 6 | **Enable the Customer Portal** in Stripe (plan switching between Pro/Business, cancellation) | Manage billing |
| 7 | **Auth settings** in Supabase: site URL + redirect URLs (`/account`), email confirmation on/off, SMTP for auth emails | Sign-up emails |
| 8 | **Pick an email provider** (Resend, Postmark, SES) and give its API key as a function secret | Real campaign sending, opt-in emails, automations |
| 9 | **Google Business Profile API** access (optional) | Scheduled review import |

### B. Engineering work, in recommended order (I can build these)

| Priority | Work | Repos completed | Persona tools improved |
|---|---|---|---|
| 1 | **Tenant RLS**: owner columns + `has_feature()`-based policies on business tables (server-side paywall, not just UI) | Stripe/Supabase pattern | All paid roaster & shop tools |
| 2 | **Email sending + tracking + opt-in + unsubscribe** (Edge Functions) | listmonk | Shop → Email Campaigns |
| 3 | **Automation executor** (pg_cron + runs table + event triggers) | Mautic | Shop → Automations |
| 4 | **Referral `?ref=` capture + auto-attribution** | refref | Shop → Referrals |
| 5 | **Signed tree heads + append-only enforcement + roast/farm-log leaves** | Trillian, Artisan, farmOS | Trust; Roaster → Recipe Versioning; Farmer → Farm Records |
| 6 | **Price lists at checkout + award → order + green inventory** | Medusa, ERPNext | Roaster → Menu Builder, Order Pipeline, Lot Verification |
| 7 | **POS receipts, barcode, voids, shift close, offline charges** | OSPOS / Odoo | Shop → POS Integration |
| 8 | **ODK question types (GPS, photo, multi-select, repeats) + forms library** | ODK Collect | Farmer → Harvest Log |
| 9 | **Plot polygons + fermentation series + lot-page map** | farmOS | Farmer → Plot Map / Farm Records; Consumer → Scan |
| 10 | **Offline media packs + offline quiz outbox + co-op channels** | Kolibri | Farmer → Learn |
| 11 | **Cycle-linked commits, allocation, fees, member accounts** | OFN, Foodsoft | Roaster → Cooperative Purchase; Market |
| 12 | **Spaces on real accounts: comments, likes, files, notifications** | HumHub | Feed (all) |
| 13 | **CRM custom fields, tasks, quotes, purchase history** | Twenty, Krayin | Shop → CRM |
| 14 | **Certificates on accounts + course authoring** | Frappe LMS | Learn (all) |
| 15 | **Scheduled Google review pull + embeddable widget** | GoogleReviewWidget | Shop → Review Aggregation |

Each item is self-contained: a migration, Edge Function(s) where needed, and the UI inside the existing tool tab — no new tool slugs.
