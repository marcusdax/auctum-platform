# Auctum Platform

**Auctum. Verified, from origin.** — a verified professional network and small-business platform for one industry at a time, starting with specialty coffee.

Auctum connects the four parties in a coffee's life — **farmers → roasters/distillers → shops/bars → consumers** — on one platform where every lot carries verifiable evidence, every business gets the tools to run on that evidence, and every claim can be checked by anyone without trusting Auctum's database.

> Creed: *If you did not write it down, it did not happen.* · *Numbers before adjectives.* · *Value is co-created, not extracted.*

---

## Contents

- [What the platform does](#what-the-platform-does)
- [The four personas](#the-four-personas)
- [The five primitives](#the-five-primitives)
- [Tool registry](#tool-registry)
- [Trust architecture](#trust-architecture)
- [Education and credentials](#education-and-credentials)
- [Producer economics](#producer-economics)
- [Tech stack and architecture](#tech-stack-and-architecture)
- [Quick start](#quick-start)
- [Project structure](#project-structure)
- [Documentation](#documentation)
- [Open-source credits and licensing](#open-source-credits-and-licensing)
- [Status and known limits](#status-and-known-limits)

---

## What the platform does

| Pillar | What it gives members |
|---|---|
| **Social & professional community** | Public profiles "with receipts", a feed of harvest logs, cuppings and roaster-to-shelf stories, spaces per farm/roaster/circle, free education with certificates |
| **Small-business management tools** | 26 operating tools — field capture, roast-profile versioning, intake QC, RFQs, price lists, group buying, POS, inventory, menu engineering, loyalty, CRM, email campaigns, QR provenance, schema.org SEO |
| **Trust — the hub beneath both** | Five evidence badges per lot, hash-chained records, and an RFC 6962 transparency log whose proofs are verified in the visitor's browser |

**Business model:** subscriptions for businesses plus a seller-paid marketplace fee on settled card trade (2.0%; founding members 1.25%). Farmers and consumers are never charged. **Never advertising, never paid rank.**

---

## The four personas

Each tier **inherits** the tools of the tiers upstream of it (read-only, shown as the *Inherited Layer* pill) and **adds** its own. *Value compounds, it doesn't replace.*

| Persona | Colour | Promise | Native tools | Inherits |
|---|---|---|---|---|
| **Farmer** | green `#4a8b3a` | Grow more, sell higher, learn free | 6 | — |
| **Roaster / Distiller** | teal `#1f7a7a` | Source with proof, roast with confidence, sell with story | 8 | 6 farmer tools |
| **Shop / Bar** | navy `#1a3a6b` | Buy verified, tell the story, keep the margin | 12 | 6 farmer + 8 roaster tools |
| **Consumer** | purple `#5b3a8b` | Know where it came from, who made it, that it's real | — (transparency, not tools) | Trust only |

Persona how-to guides: [Farmer](docs/personas/farmer.md) · [Roaster/Distiller](docs/personas/roaster.md) · [Shop/Bar](docs/personas/shop.md) · [Consumer](docs/personas/consumer.md).

---

## Auctum Copartner (AI expert guide)

A floating **Copartner** on every page: a coffee expert from seed to cup (agronomy, fermentation and flavor engineering, trading and hedging, trade rules and EUDR, roasting, sensory QA, café economics, brand and IP, and the Vietnam, Brazil, Colombia and trade-hub markets) who also knows every Auctum page and tool and **works in them for the member** — opening tools, reading their own records, and setting things up (automations, campaigns, CRM tasks and quotes, price lists, order cycles, farm records, posts, co-op channels) after the member confirms each change. Long answers widen the panel and open in a full-page reader with copy and Markdown download. Free with any account; Claude Opus 5.5 through the `copartner` Edge Function ([Ops Manual §2d](docs/ops-manual.md#2d-platform-services)).

---

## The five primitives

| Primitive | Route | What lives there |
|---|---|---|
| **Feed** | `/app/feed` | Community stream, filters (farmers / roasters / shops / stories / knowledge / group buys / following), composer, **Spaces** |
| **Trust** | `/trust` | Verification strip, the five badges and their evidence, reputation ledger, chain verifier, **transparency log**, Brave Few honour roll |
| **Biz** | `/app/biz` | The persona's desk: Inherited Layer pills + native tool grid; each tool opens in a drawer, many with sub-tabs |
| **Market** | `/app/market` | Lots (badge-gated), Group Buys + **Order Cycles**, Cherry Bulk, Flavor Foundry custom lots, Brave Few |
| **Learn** | `/app/learn` | A **readiness surface** first (credentials held, what expires, what is blocked or warned and the shortest fix), then tracks A–F (42 modules, 44 lessons). Assessments are **graded on the server**; lesson completion works **offline**; 13 locales, Vietnamese-first Track D; offline packs; certificates |

Other public pages: `/` (home), `/doors` (persona doors), `/pricing`, `/app/map` (member map), `/account` (sign up, sign in, plan and billing), `/p/:handle` (public profile), `/scan/:lot` (no-login scan-to-story), `/01/<GTIN>/10/<lot>` (GS1 Digital Link — resolves to the lot's scan page).

---

## Tool registry

The registry is **9 / 11 / 14**: the original 6 / 8 / 12 plus the business suite (products, orders and invoices, CRM and customer email for every persona). Open-source functionality lives *inside* the tool it strengthens as sub-tabs.

### Farmer
| Tool (slug) | Sub-tabs |
|---|---|
| Agronomy Scorecard (`agronomy-scorecard`) | Plot quality scores |
| Price Benchmark (`price-benchmark`) | Benchmarks vs. the $3.00/lb floor |
| Income Floor Tracker (`income-guarantee-tracker`) | Payouts by kind, five-pillar floor, record advance |
| Harvest Log (`harvest-log`) | Quick Capture · **ODK Form** · **Farm Records** |
| Plot Map (`plot-map`) | Plots & Scores · **GeoJSON** |
| Learning Catalog (`learn-catalog`) | Catalog (the Learn curriculum, enrolment via the server) · **Offline Packs** · **Channels** · **Cohorts** |
| Products & Listings (`farm-products`) | Cherry, parchment and green lots for sale — photos, price, stock; coffee goes live only on a verified lot |
| Orders & Invoices (`farm-orders`) | Buyer orders, status steps with customer emails, numbered invoices, offline payments |
| Buyers CRM (`buyers-crm`) | Buyers · **Buyer updates (email)** — 500 marketing emails a month free |

### Roaster / Distiller
| Tool (slug) | Sub-tabs |
|---|---|
| Lot Verification (`lot-verify`) | Badge Ledger · **Intake QC** |
| Recipe Versioning (`recipe-versioning`) | Versions · **Artisan Import** · **Diff** |
| Menu Builder (`menu-builder`) | Catalog · **Price Lists** |
| Counterparty Score (`counterparty-score`) | Evidence-weighted supplier scores |
| Order Pipeline (`order-pipeline`) | Pipeline · **RFQ** |
| Cooperative Purchase (`cooperative-purchase`) | Group Buys · **Order Cycles** |
| License Compliance (`compliance-license`) | Licence register with expiry countdowns (distillers) |
| Marketing Composer (`marketing-composer`) | Branded posts tied to the ledger |
| Customer Feed (`roaster-customer-feed`) | **CRM** · **Email campaigns** · **Automations** (Business) · Posts |
| Sales Orders & Invoices (`sales-orders`) | Wholesale and retail orders, fulfilment, invoices, payments |
| Products & Storefront (`roaster-products`) | Roasted coffee, green resale, merch — Market, profile shopfront, Feed |

### Shop / Bar
| Tool (slug) | Sub-tabs |
|---|---|
| Menu Engineering (`menu-engineering`) | Matrix (Kasavana–Smith) · **Recipe Costing** |
| Loyalty (`loyalty`) | Members & Points · **Punch Cards** · **Referrals** |
| POS Integration (`pos-integration`) | Register · **Inventory** |
| SEO Pages (`seo-pages`) | Per-SKU title/meta/JSON-LD |
| Review Aggregation (`review-aggregation`) | Rollup · **Google Import** |
| Margin Dashboard (`margin-dashboard`) | Full-canvas COGS-to-price view |
| QR Generator (`qr-generator`) | Sheet · **Print Batch** |
| Story Ledger (`story-ledger`) | Hash-chained stories |
| Customer Feed (`customer-feed`) | Posts · **Email Campaigns** · **Automations** · **CRM** |
| Curated Lots (`curated-lots`) | Verified-only selection shelf |
| Schema Export (`schema-export`) | CafeOrCoffeeShop + menu + rating JSON-LD |
| Procurement Ledger (`procurement-ledger`) | Purchases joined to listings, CSV export |
| Online Store (`online-store`) | Products · **Orders & invoices** |
| Vendors (`vendors`) | Suppliers you buy from on Auctum, reorders, vendor contacts |

---

## Accounts and subscriptions

Members create an account at **`/account`** (email + password, choosing their persona). Sign-up creates an `accounts` row and their public profile.

| Plan | Price | Includes |
|---|---|---|
| Farmer | Free forever | Every farmer tool, Learn, Feed, Trust |
| Cupper (consumer) | Free | Trust home, scan-to-story, follow, Feed, Learn |
| Cupper Pro (consumer) | $19/mo | For certified cuppers — 3 sample packages a month, claimed at $0 from participating roasters and shops (the seller funds samples as marketing) |
| Roaster Pro | $79/mo | 10 roaster tools |
| Roaster Business | $199/mo | Pro + email campaigns and automations, License Compliance (distillers), multi-seat |
| Roaster Scale | $399/mo | Business + multi-facility; custom volume |
| Founding Roaster (24 mo) | $99.50/mo | Roaster Business at half price — first 50 paying members, locked 24 months |
| Shop Pro | $69/location/mo | All 14 shop tools |
| Shop Business | $179/location/mo | Shop Pro + Email Campaigns, Automations, CRM, multi-location |
| Shop Scale | $349/location/mo | Business + multi-seat teams across locations; custom from 5 locations |
| Founding Shop (24 mo) | $89.50/location/mo | Shop Business at half price — first 50 paying members, locked 24 months |

Prices come from `src/lib/plans.ts`; the billing migrations are generated from it (`node scripts/gen-billing-migration.ts`). Subscribers on the earlier $49/$149 prices keep them until they change plan.

- **Paywall:** for signed-in members, paid tools show **UNLOCK WITH …** and open an upgrade card; Shop Business sub-tabs are gated individually. **Signed-out visitors keep a labelled demo** of every tool on seeded data.
- **Billing:** Stripe Checkout + Customer Portal via Supabase Edge Functions; a signed, idempotent webhook mirrors subscriptions into Postgres; `my_entitlements()` / `has_feature()` decide access. The catalog lives in `src/lib/plans.ts` and generates the SQL seed.
- Floor payments are **never** gated by a plan or credential.

Setup: [Ops Manual §2b](docs/ops-manual.md#2b-accounts-and-billing).

---

## Trust architecture

- **Five badges per lot**, each a pointer to evidence: ✓ Origin verified (farm GPS + harvest log) · ✓ Process documented (protocol + temperature log) · ✓ Quality attested (Q-grader scorecard, 3 panelists) · ✓ Logistics sealed (photo + timestamp per handoff) · ✓ Story published (roaster-to-shelf narrative). States: verified (green) · in review (amber) · flagged (oxblood — blocks market transitions).
- **Every listing needs a verified badge** to activate in the Market.
- **Transparency log** (`/trust`): badges, price benchmarks and certificates are leaves in an RFC 6962 Merkle tree (SHA-256). Visitors can verify any leaf's **inclusion proof**, record **tree heads**, and prove the log only grew with a **consistency proof** — all computed in their own browser. A tamper demo shows forged data failing.
- **Public profiles** `/p/:handle` and **scan pages** `/scan/:lot` (no login) expose the evidence to anyone.

---

## Producer economics

| Rule | Value |
|---|---|
| True Price Floor | **$3.00/lb** (Household $1.20 · Operating $0.80 · Debt $0.20 · Infrastructure $0.30 · Resilience $0.50); specialty floors $3.50–$4.00/lb |
| Revenue-share ladder (by cup score) | 86+ → 50% · 80–85 → 35% · 75–79 → 20% · 70–74 → 10% · <70 → 0% |
| 80/20 register rule | ≥ 80% of each share dollar to the named farmer; collector ≤ 20% |
| Worked example | 1,000 lb @ 84 pts → $3,000 floor + 35% × $1,200 net = $420 → **$3,420 ($3.42/lb)** |
| Guarantees | Floor payments are never gated by a subscription or credential; never clawed back except confirmed fraud |

---

## Education and credentials

Credentials gate authority on the server (Curriculum Architecture v1). Eight credential types cover the cupper tiers, sample custody, the exception adjudicator, the document operator, collector pass-through and producer onboarding. Each is earned through its track, an assessor-witnessed practical, a calibration or a signed attestation.

- Money-adjacent actions block when a credential is missing or lapsed: recording a cup score, Tier 1 exception cupping, Tier 2 disposition. Everything else warns. A QC manager can grant an audited override.
- Every block names the missing credential, the reason and the shortest lesson, localized.
- **Intake QC enforces CUPPER_TIER_2 on cup scores**, in the UI and in a database trigger.
- Thresholds live in one policy module (`src/lib/education/policy.ts`). Lessons cite them as tokens, so changing the moisture band (Exhibit A: 10.5–12.5 %) changes the ODK form, Intake QC and the training at once.
- No credential ever gates a floor payment, and education never feeds Trust.
- Details: [Ops Manual §2c](docs/ops-manual.md#2c-education-learn-credentials-gates) and [education-localization.md](docs/education-localization.md).

## Tech stack and architecture

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite 7, Tailwind CSS 3, shadcn/ui, Framer Motion, Lenis |
| Backend | Supabase (Postgres + PostgREST + RLS), called directly from the browser with the publishable key |
| Offline | Service worker app shell (`public/sw.js`), Cache API lesson packs, localStorage outboxes |
| Crypto | WebCrypto SHA-256 (Merkle log, certificates) |
| Serving | nginx (Docker image) — any static host works |

```
Browser ──► React SPA (Vite build, served by nginx)
              │
              ├─► Supabase PostgREST  (profiles, lots, trust_badges, listings, orders, menu_items, … + 27 OSS-pattern tables)
              ├─► src/lib/store.ts     (hybrid store: LIVE when a table exists, LOCAL mirror + sync when it doesn't)
              └─► Service worker / Cache API (offline shell, lesson packs)
```

Data rule: every fetch degrades gracefully. Pages ship with bundled story data (`src/lib/fallback-data.ts`) and merge live rows on top; tools built on `src/lib/store.ts` label themselves `LIVE — public.<table>` or `LOCAL STORE — … PENDING MIGRATION`.

Deeper detail: [docs/architecture.md](docs/architecture.md).

---

## Quick start

### Docker (recommended)

```bash
docker compose up -d --build
```

Open **http://localhost:8088**. Health check: `http://localhost:8088/healthz`.

### Node

Requires Node 20+.

```bash
npm ci
npm run dev        # http://localhost:5173
npm run build      # production build into dist/
npm run preview    # serve dist/ locally
```

### Backend migration (one time)

Apply `supabase/migrations/20261020_oss_patterns.sql` to the Supabase project (SQL editor, or `supabase db push`). Until it is applied, the new tools work against a local store and say so. See the [Ops Manual](docs/ops-manual.md#2-database-migration).

---

## Project structure

```
src/
  pages/                 Route pages (Home, Doors, Trust, Pricing, Stack, AppHome, Feed, Biz, Market, Learn, Profile, Scan)
  components/
    primitives/          Biz tool implementations (farmer/roaster/shop/misc), drawers, data hooks, curriculum
    oss/                 Open-source-pattern modules mounted as tool sub-tabs (+ extensions.tsx registry)
    trust/ home/ doors/ stack/ proof/ app/ ui/
  lib/
    supabase.ts          Supabase client + live→UI adapters with fallbacks
    store.ts             Hybrid LIVE/LOCAL table store with sync
    merkle.ts            RFC 6962 Merkle log (inclusion + consistency proofs)
    alog.ts              Artisan .alog roast-profile reader
    xlsform.ts           XLSForm expression engine (ODK semantics)
    offline.ts           Service worker registration, Cache API packs, outbox, device TTS
    zip.ts               Dependency-free ZIP writer
    oss-seeds.ts         Seed rows for the OSS-pattern tables (single source for the migration)
    fallback-data.ts     Bundled story data
public/                  Images, badges, sw.js, samples/
supabase/migrations/     SQL migrations
scripts/                 gen-oss-migration.ts, gen-sample-alog.mjs
docs/                    Persona guides, ops manual, architecture
```

---

## Documentation

| Document | For |
|---|---|
| [docs/personas/farmer.md](docs/personas/farmer.md) | Farmers and field collectors |
| [docs/personas/roaster.md](docs/personas/roaster.md) | Roasters and distillers |
| [docs/personas/shop.md](docs/personas/shop.md) | Café, bar and shop owners and staff |
| [docs/personas/consumer.md](docs/personas/consumer.md) | Coffee drinkers |
| [docs/ops-manual.md](docs/ops-manual.md) | Operators: deploy, migrate, configure, monitor, troubleshoot |
| [docs/architecture.md](docs/architecture.md) | Engineers: data model, data flow, conventions |
| [OSS-INTEGRATION.md](OSS-INTEGRATION.md) | Which open-source project powers which feature |
| [docs/oss-embedding-status.md](docs/oss-embedding-status.md) | Fully vs. partially embedded projects, and what it takes to finish each |
| [docs/education-localization.md](docs/education-localization.md) | Curriculum decisions, translation status, addendum discrepancies |

---

## Open-source credits and licensing

Auctum reimplements **patterns, data models and file formats** from these projects natively; it embeds **no** AGPL/GPL code: Google Trillian (RFC 6962), getodk/collect (XLSForm), farmOS, Kolibri, Frappe LMS, Artisan (`.alog`), Brewtarget, ERPNext, Medusa, Open Food Network, Foodsoft, OSPOS / Odoo, listmonk, Mautic, Twenty, Krayin, refref, HumHub, Open Food Facts. Permissive libraries (`qrcode`, `@supabase/supabase-js`, React, etc.) are standard dependencies. Licences for every bundled package are in `/third-party-notices.txt` (generated at build, linked from the footer). Details: [OSS-INTEGRATION.md](OSS-INTEGRATION.md).

---

## Status and known limits

- Runs on **seeded demonstration data** (The Ledger Café, Meridian Roast Works, four seeded farms).
- Business tables are owner-scoped by RLS with plan checks in the database (`tenant_can`); sample rows stay readable and read-only. The hosted project needs migrations up to `20261105000000_google_reviews.sql` applied before this applies there ([Ops Manual §2d](docs/ops-manual.md#2d-platform-services)).
- Checkout is live only after Stripe keys and Edge Functions are configured ([Ops Manual §2b](docs/ops-manual.md#2b-accounts-and-billing)).
- Email (opt-in, campaigns, automations, receipts, quotes, notifications) is sent by the `email-worker` function once an email provider key is set; until then it runs with the `log` provider.
- Google review sync needs a Google OAuth client approved for the Business Profile API.
- What every embedded project does today and what is left: [docs/oss-embedding-status.md](docs/oss-embedding-status.md). Platform checks: `scripts/platform-e2e.mjs` (275).
- Service workers do not register in some embedded browsers; use Chrome, Edge, Firefox or Safari.

## Card payments (Stripe Connect)

Buyers pay roasters and shops by card for invoices, wholesale orders and group-buy balances. Each seller connects
their own Stripe account (Settings → Getting paid); charges are **direct charges** on that account, so the seller
is merchant of record and handles refunds. Auctum's application fee is the marketplace take (2.0%, founding 1.25%)
plus an optional platform margin (unset). Farmers and consumers never pay Auctum fees and never need an account.
All amounts come from the SQL `payment_quote`; the rail is off until `PAYMENTS_ENABLED=true`.
Plan: [docs/payments/SPRINT-PLAN.md](docs/payments/SPRINT-PLAN.md).
