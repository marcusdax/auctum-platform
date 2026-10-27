# Architecture

## Overview

A single-page React application served as static files. All data access goes from the browser straight to Supabase (PostgREST) with the publishable key; authorization is enforced by Postgres row-level security. There is no custom application server.

```
┌──────────────────────────── Browser ────────────────────────────┐
│ React SPA (react-router)                                        │
│   pages/*  ── marketing doors, Trust, App primitives, /p, /scan │
│   components/primitives/*  ── Biz tools (locked 6/8/12 registry)│
│   components/oss/*  ── OSS-pattern modules (tool sub-tabs)       │
│                                                                 │
│   lib/supabase.ts  ── client + live→UI adapters + fallbacks     │
│   lib/store.ts     ── hybrid LIVE/LOCAL table store + sync      │
│   lib/merkle.ts    ── RFC 6962 log (WebCrypto SHA-256)          │
│   lib/offline.ts   ── SW registration, Cache API, outbox, TTS   │
└──────────┬───────────────────────────────┬──────────────────────┘
           │ HTTPS (PostgREST, RLS)        │ Cache API / SW
           ▼                               ▼
   Supabase Postgres               Offline shell + lesson packs
```

## Routing

| Route | Page | Notes |
|---|---|---|
| `/` | Home ("Open the box") | Top-of-funnel marketing for signed-out visitors; `?door=` picks a persona; signed-in → `/app` |
| `/story` | Story | Former homepage (creed, ladder, evidence, inheritance) |
| `/doors` | Doors | Four persona chapters |
| `/trust` | Trust | Badges, ledger, chain verifier, transparency log |
| `/pricing` | Pricing | Floor, ladder, plans |
| `/app/map` | Map | Member map (also Market → MAP tab; `/map` redirects) |
| `/01/*` | DigitalLink | GS1 Digital Link → `/scan/:lot` or the product on the network |
| `/stack` | Redirect | → `/` (page removed) |
| `/app` | AppHome | Persona "Today" |
| `/app/feed` · `/app/biz` · `/app/market` · `/app/learn` | Primitives | Persona from the account (admins may "View as") |
| `/p/:handle` | Profile | Public profile |
| `/scan/:lot` | Scan | No-login scan-to-story |
| `/market`, `/learn` | Redirects | → `/app/...` |
| `*` | Not found | |

Persona comes from the signed-in account (`accounts.persona_tier`, via `my_entitlements`). Only platform admins see a "View as" switcher, which uses `?tier=`. Signed-out visitors get read-only previews of `/market`, `/learn` and `/map`; every other `/app/*` route shows the members-only gate (`RequireMember`, `src/lib/gate.ts`). Public marketing pages `/funnel` and `/circles` explain the sales funnel and Cupper Pro Circles. New members land on their persona home with a getting-started checklist (`my_onboarding()`).

## Tool registry and extensions

`components/primitives/data.ts` defines the locked registry (6 farmer · 8 roaster · 12 shop). `pages/Biz.tsx` renders:

1. **Inherited Layer pills** — upstream tiers' tools, opened read-only.
2. **Native grid** — clicking a card opens a drawer whose body is resolved by `BaseToolBody(slug)` (biztools + `FARMER_TOOLS`, `ROASTER_TOOLS`, `SHOP_TOOLS`, `MISC_TOOLS` maps).
3. **Extensions** — `components/oss/extensions.tsx` maps a slug to a `ToolTabs` wrapper that puts the base tool first and adds OSS-pattern tabs. A slug with no functional body falls back to a generic read-out drawer (never blank).

## Data model (public schema)

**Core** (pre-existing): `profiles` (persona_tier, tier_rank, business_name, location) · `tools` · `lots` (name carries the code: `LOT 26-007 · …`) · `trust_badges` (entity_type/entity_id, badge_type, status, hash, prev_hash) · `cupping_scores` (total_score) · `reviews` (reviewer_id, target_profile_id, source) · `feed_posts` · `follows` · `listings` (lot / group_buy / cherry_bulk / custom_lot) · `group_buy_commits` · `orders` (handoff_log jsonb) · `courses` (module) · `enrollments` · `menu_items` · `loyalty_members` / `loyalty_events` · `plots` / `plot_scores` · `harvest_logs` · `recipes` / `recipe_versions` (curve jsonb, hash chain) · `story_entries` · `scan_events` · `tips` · `farmer_payouts` · `roaster_catalog_items` · `license_records` · `price_benchmarks` · `integrations`.

**OSS-pattern** (migration `20261020_oss_patterns.sql`):

| Area | Tables |
|---|---|
| POS / inventory / costing | `pos_sales`, `inventory_moves`, `recipe_lines` |
| Email marketing | `subscribers` (attribs jsonb, unique shop+email), `campaigns`, `campaign_deliveries` |
| Automation | `automations` (nodes jsonb), `score_rules` |
| CRM | `crm_contacts`, `crm_activities` |
| Loyalty | `loyalty_cards` (unique shop+phone), `stamp_events` (nonce unique), `referral_codes`, `referral_events` (referee_phone unique) |
| Community | `spaces`, `space_members`, `space_posts` |
| Group buying | `order_cycles` (listing_ids uuid[]), `cycle_ledger` |
| Trade | `price_lists`, `quality_inspections`, `rfqs`, `rfq_quotes` |
| Learn | `edu_*` (courses, modules, lessons, localized content, assessments, **keys (no client access)**, enrollments, progress, attempts, credentials, append-only credential events, calibration, attestations, overrides, outbox, policy, i18n). See Ops Manual §2c · `certificates` (cert_hash unique) |
| Farm | `farm_logs` |
| Payees and payout plans (Phase 4, set-up only; applied to prod 2026-10-26) | `payees` (self / co-op / exporter; Payoneer, Wise or manual rail; `COLLECTOR_PASSTHROUGH_ATTESTED` required for co-op and exporter), `payee_accounts` (bank name and last four only) and `custom_lot_payouts` (milestone plan rows for a request lot; no amount, paid state or transfer id). Select-only to members, visible to the owning farmer and admins; roasters get a yes-or-no `payeeReady`. Rail adapters in `src/lib/payoutRails.ts` are stubs with no provider call or key. |
| Funding and milestone releases (Phase 5, built, OFF, test mode only; migration applied to prod 2026-10-26) | `lot_funding`, `lot_escrow_ledger` (append-only, double entry: external_stripe, design_fee_held, escrow_farmer, release_queue, platform_fee, cupper_held, platform_cupper_share, external_refund), `lot_releases`, `design_fee_payments`. One platform-account Stripe PaymentIntent (`supabase/functions/lot-funding-intent`); money amounts come from the database row, never the browser. Rules live twice, in `src/lib/lotFunding.ts` and SQL, and a test plus a 404-case randomized check keep them equal. Everything is gated by Vault `app_LOT_FUNDING_ENABLED`; `mode` is CHECK-constrained to `test`. Releases hand off to the Phase 4 payout queue and end at the rail stubs. Needs legal + Stripe sign-off before any live charge. |
| Verified relationships (Phase 6, in review; migration not yet applied to prod) | `farmer_roaster_relationships` (invited / confirmed / verified / declined / withdrawn / revoked; one live pair per farmer and roaster; both-confirmed and verified-shape CHECKs; RLS select for the parties and admins; no client writes), `relationship_events` (append-only for UPDATE), `custom_lots.relationship_id` and `direct_request` (CHECK: a direct lot names a relationship). Every write goes through a security-definer RPC. Plan gating lives in the database: the RPCs call `account_has_feature(user, 'foundry:verified-relationships')` and a `BEFORE INSERT` trigger on `protocol_versions` calls it with `foundry:de-novo`; farmers are never gated and leaving is never gated. `request_custom_lot` and `request_custom_lot_direct` are thin wrappers over one internal insert (`lot_request_insert`), so fee, MOQ, cupper snapshot and ledger leaf are identical on both paths. Internal helpers are revoked from public, anon and authenticated; `profile_verified_relationships` (names only, verified pairs only) is the only function open to anon. Client rules: `src/lib/relationships.ts`; screen: `src/components/foundry/Relationships.tsx`. |
| Flavor Foundry | `fermentation_protocols` and `protocol_versions` (the nine process dials, append-only and hash-chained, readable by everyone, writable by the owner); `protocol_backfill_links` (legacy roast version → protocol version it was copied into; written only by the migration); `recipe_versions.protocol_version_id` (the protocol version a new roast was built for); `custom_lots.protocol_version_id` (the protocol a roaster-requested lot is fermented to, set by `request_custom_lot`); `custom_lots` rows with source `roaster_request` carry the eight-stage request lifecycle, the booked `lab_slot_id`, and are private to the farmer and roaster, with the append-only `lot_cupping_results` behind the QC gate. Old `recipe_versions` rows are never rewritten and keep their legacy `foundry` payload. |
| Trust | `tree_heads`, `review_sources` (source_id unique) |

## Adapters (live ↔ UI shapes)

The UI types in `lib/fallback-data.ts` predate the live schema. `lib/supabase.ts` maps live rows into them:

- **Lots:** code parsed from `lots.name`; producer from `profiles`; cup score averaged from `cupping_scores.total_score`; farmgate $/lb = (floor + share payouts mentioning the lot code) ÷ floor lb; chain head from the latest `trust_badges` row.
- **Badges:** `entity_id` → `lot_id`; `origin_verified` → `origin`, etc.
- **Profiles:** handle = slug of `display_name` (NFD, diacritics and `đ` stripped). The four story handles (`toi-nguyen`, `vuong-family`, `hana-choi`, `meridian-bar`) resolve to bundled story profiles.
- **Lists** (`fetchLots`, `fetchTrustBadges`, `fetchProfiles`, `fetchCuppingScores`, `fetchReviews`) return bundled story rows **plus** mapped live rows, so narrative pages keep their references and live data is visible.

## Trust: transparency log

`lib/merkle.ts` implements RFC 6962: leaf `SHA-256(0x00‖data)`, node `SHA-256(0x01‖l‖r)`, split at the largest power of two below n; inclusion and consistency proofs with RFC 9162 verifiers. Leaves are canonical JSON (sorted keys) of `trust_badges`, `price_benchmarks` and `certificates`, ordered by timestamp then id. Tree heads are stored in `tree_heads`. Unit-tested for every tree size 1–20 plus tamper cases and CT test vectors.

(The older `ChainVerifier` on the same page checks the seeded MD5 per-row chain and is kept for continuity.)

## Conventions

- **Never blank, never fake:** every fetch degrades to bundled data; a missing table yields a labelled LOCAL store; nothing invents values (e.g. Google reviews are imported, never generated).
- **Design law:** parchment surfaces, ink text, oxblood accents, tier colours as accents only; Fraunces (display), Archivo (body), IBM Plex Mono for every number; 2px radius, hairline borders.
- **Voice:** "lot / cup score / process / offer"; numbers before adjectives; Vietnamese diacritics preserved.
- **Seeds:** `lib/oss-seeds.ts` → `scripts/gen-oss-migration.ts` → SQL; the LOCAL store seeds from the same rows.
