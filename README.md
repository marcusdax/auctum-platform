# AUCTUM Platform

**AUCTUM. Verified, from origin.** — a verified professional network and small-business platform for one industry at a time, starting with specialty coffee.

AUCTUM connects the four parties in a coffee's life — **farmers → roasters/distillers → shops/bars → consumers** — on one platform where every lot carries verifiable evidence, every business gets the tools to run on that evidence, and every claim can be checked by anyone without trusting AUCTUM's database.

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
- [Recent platform features (PRs #4–#50)](#recent-platform-features-prs-4-50)
- [Tests, build and deploy](#tests-build-and-deploy)
- [Migrations](#migrations)
- [Environment variables](#environment-variables)
- [Status and known limits](#status-and-known-limits)

---

## What the platform does

| Pillar | What it gives members |
|---|---|
| **Social & professional community** | Public profiles "with receipts", a feed of harvest logs, cuppings and roaster-to-shelf stories, spaces per farm/roaster/circle, free education with certificates |
| **Small-business management tools** | 41 operating tools — field capture, roast-profile versioning, intake QC, RFQs, price lists, group buying, POS, inventory, menu engineering, loyalty, CRM, email campaigns, QR provenance, schema.org SEO |
| **Trust — the hub beneath both** | Five evidence badges per lot, hash-chained records, and an RFC 6962 transparency log whose proofs are verified in the visitor's browser |

**Business model:** subscriptions for businesses plus a seller-paid marketplace fee on settled card trade (2.0%; founding members 1.25%). Flavor Foundry adds its own fees, paid by the roaster and the buyer, or by the Patron on a Patron commission (see Fees at a glance below). Farmers and consumers are never charged; Patrons pay no rate and no membership fee, but pay AUCTUM's fees and the cupper fee on each commission. **Never advertising, never paid rank.**

---

## The four personas

Each tier **inherits** the tools of the tiers upstream of it (read-only, shown as the *Inherited Layer* pill) and **adds** its own. *Value compounds, it doesn't replace.*

| Persona | Colour | Promise | Native tools | Inherits |
|---|---|---|---|---|
| **Farmer** | green `#4a8b3a` | Grow more, sell higher, learn free | 6 | — |
| **Roaster / Distiller** | teal `#1f7a7a` | Source with proof, roast with confidence, sell with story | 10 (11 on Business) | 16 farmer tools |
| **Shop / Bar** | navy `#1a3a6b` | Buy verified, tell the story, keep the margin | 14 | 16 farmer + 10 roaster tools |
| **Consumer** | purple `#5b3a8b` | Know where it came from, who made it, that it's real | — (transparency, not tools) | Trust only |

**Which persona you see (Phase 1):** your persona comes from your account (`accounts.persona_tier`). In-app links carry no `?tier=`, and `?tier=` is ignored for members. Only platform admins get a persona switcher, labelled **VIEW AS (ADMIN)**. Signed-out visitors don't pick a persona: they get read-only previews of Market, Learn and Map, and every tool shows the members-only gate. The rule lives in `src/lib/persona.ts` (`resolvePersona`), and a single `usePersona()` hook uses it.

Persona how-to guides: [Farmer](docs/personas/farmer.md) · [Roaster/Distiller](docs/personas/roaster.md) · [Shop/Bar](docs/personas/shop.md) · [Consumer](docs/personas/consumer.md).

---

## AUCTUM Copartner (AI expert guide)

A floating **Copartner** on every page: a coffee expert from seed to cup (agronomy, fermentation and flavor engineering, trading and hedging, trade rules and EUDR, roasting, sensory QA, café economics, brand and IP, and the Vietnam, Brazil, Colombia and trade-hub markets) who also knows every AUCTUM page and tool and **works in them for the member** — opening tools, reading their own records, and setting things up (automations, campaigns, CRM tasks and quotes, price lists, order cycles, farm records, posts, co-op channels) after the member confirms each change. Long answers widen the panel and open in a full-page reader with copy and Markdown download. Free with any account; Claude Opus 5.5 through the `copartner` Edge Function ([Ops Manual §2d](docs/ops-manual.md#2d-platform-services)).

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

The registry is **16 / 10 / 14 — 41 tools** (Roaster Business adds the License Compliance register, so 11 roaster tools on that plan), matching `src/lib/plans.ts`. It includes the business suite (products, orders and invoices, CRM and customer email for every persona). **Cupper Pro Circle** and **Marketing Studio** are free on every plan. Open-source functionality lives *inside* the tool it strengthens as sub-tabs.

### Farmer
| Tool (slug) | Sub-tabs |
|---|---|
| Agronomy Scorecard (`agronomy-scorecard`) | Plot quality scores |
| Price Benchmark (`price-benchmark`) | Benchmarks vs. the $3.00/lb floor |
| Income Guarantee Tracker (`income-guarantee-tracker`) | Payouts by kind, five-pillar floor, record advance |
| Harvest Log (`harvest-log`) | Quick Capture · **ODK Form** · **Farm Records** |
| Plot Map (`plot-map`) | Plots & Scores · **GeoJSON** |
| Learning Catalog (`learn-catalog`) | Catalog (the Learn curriculum, enrolment via the server) · **Offline Packs** · **Channels** · **Cohorts** |
| Products & Listings (`farm-products`) | Cherry, parchment and green lots for sale — photos, price, stock; coffee goes live only on a verified lot |
| Orders & Invoices (`farm-orders`) | Buyer orders, status steps with customer emails, numbered invoices, offline payments |
| Buyers CRM (`buyers-crm`) | Buyers · **Buyer updates (email)** — 500 marketing emails a month free |
| Fermentation Lab (`fermentation-lab`) | Field Manual processes step by step — readings and photos to the ledger and feed |
| Crop Health (`crop-health`) | Photograph a leaf — AI flags rust, leaf miner and other disease, with severity |
| Field Intelligence (`field-intelligence`) | Live 7-day weather, growing-degree days, soil profile and a satellite vegetation reading, by plot |
| Farm Activities (`farm-management`) | Plan field work; organic-certification readiness checklist |
| Sensor Readings (`sensor-monitor`) | Soil and weather readings from the field, with low/high flags |
| Export Readiness (`eudr-compliance`) | Your plots' export-record status — a downloadable record |
| Marketing Studio (`marketing-studio`) | Farm-gate signs and posters with your logo, colors and a scannable link (free on every plan) |

### Roaster / Distiller
| Tool (slug) | Sub-tabs |
|---|---|
| Lot Verification (`lot-verify`) | Badge Ledger · **Intake QC** |
| Recipe Versioning (`recipe-versioning`) | Versions · **Artisan Import** · **Diff** |
| Menu Builder (`menu-builder`) | Catalog · **Price Lists** |
| Counterparty Score (`counterparty-score`) | Evidence-weighted supplier scores |
| Order Pipeline (`order-pipeline`) | Pipeline · **RFQ** |
| Cooperative Purchase (`cooperative-purchase`) | Group Buys · **Order Cycles** |
| License Compliance (`compliance-license`) | Licence register with expiry countdowns (distillers) — Roaster Business |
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
| Vendors (`vendors`) | Suppliers you buy from on AUCTUM, reorders, vendor contacts |

---

## Accounts and subscriptions

Members create an account at **`/account`** (email + password, choosing their persona). Sign-up creates an `accounts` row and their public profile.

| Plan | Price | Includes |
|---|---|---|
| Farmer | Free forever | Every farmer tool, Learn, Feed, Trust |
| Cupper (consumer) | Free | Trust home, scan-to-story, follow, Feed, Learn |
| Cupper Pro (consumer) | $19/mo | For certified cuppers — 3 sample packages a month, claimed at $0 from participating roasters and shops (the seller funds samples as marketing) |
| Roaster Pro | $79/mo | 10 roaster tools |
| Roaster Business | $199/mo | Pro + email campaigns and automations, License Compliance (distillers), multi-seat, **verified farmer relationships with direct lot requests, and De Novo lots** (Flavor Foundry Phase 6) |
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
  pages/                 Route pages (Home = Open the box, Story = former homepage, Doors, Trust, Pricing, Stack, AppHome, Feed, Biz, Market, Learn, Profile, Scan)
  components/
    primitives/          Biz tool implementations (farmer/roaster/shop/misc), drawers, data hooks, curriculum
    oss/                 Open-source-pattern modules mounted as tool sub-tabs (+ extensions.tsx registry)
    trust/ home/ doors/ stack/ proof/ app/ ui/
  lib/
    supabase.ts          Supabase client + live→UI adapters with fallbacks
    store.ts             Hybrid LIVE/LOCAL table store with sync
    merkle.ts            RFC 6962 Merkle log (inclusion + consistency proofs)
    alog.ts              Artisan .alog roast-profile reader
    alogExport.ts        Artisan .alog writer, export-target list (Artisan and Kaffelogic live; Aillio coming soon)
    kproExport.ts        Kaffelogic Studio .kpro writer + reader (tested against real Kaffelogic core profiles in scripts/fixtures/kpro)
    protocol.ts          Fermentation protocol vs roast profile: dial split, roast-only saves, legacy backfill plan
    xlsform.ts           XLSForm expression engine (ODK semantics)
    offline.ts           Service worker registration, Cache API packs, outbox, device TTS
    zip.ts               Dependency-free ZIP writer
    payees.ts            Payee rules (kinds, attestation, account-number guard, payout milestones); payeesData.ts RPC wrappers
    relationships.ts     Phase 6 verified-relationship rules (statuses, plan gate, refusal copy, grouping); relationshipsData.ts RPC wrappers
    opportunities.ts     Phase 9 opportunity-board rules (floor level per tier, post refusals, level filter, fee note); opportunitiesData.ts RPC hooks
    ladder.ts            Phase 8 credential-ladder rules (levels, clean-lot thresholds, accept and QC refusals); ladderData.ts RPC hooks
    lotFunding.ts        Phase 5 funding rules (fee, floor, milestones, bonus, ledger, refunds) and the test-mode key guard; lotFundingData.ts RPC wrappers
    payoutRails.ts       Payout rail adapter interface + Payoneer / Wise / manual stubs (no provider calls)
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
| [docs/personas/patron.md](docs/personas/patron.md) | Patrons, by application |
| [docs/patron.md](docs/patron.md) | Patron access: how it works, who pays, security, operating rules |
| [docs/ops-manual.md](docs/ops-manual.md) | Operators: deploy, migrate, configure, monitor, troubleshoot |
| [docs/architecture.md](docs/architecture.md) | Engineers: data model, data flow, conventions |
| [OSS-INTEGRATION.md](OSS-INTEGRATION.md) | Which open-source project powers which feature |
| [docs/oss-embedding-status.md](docs/oss-embedding-status.md) | Fully vs. partially embedded projects, and what it takes to finish each |
| [docs/education-localization.md](docs/education-localization.md) | Curriculum decisions, translation status, addendum discrepancies |

---

## Open-source credits and licensing

AUCTUM reimplements **patterns, data models and file formats** from these projects natively; it embeds **no** AGPL/GPL code: Google Trillian (RFC 6962), getodk/collect (XLSForm), farmOS, Kolibri, Frappe LMS, Artisan (`.alog`), Brewtarget, ERPNext, Medusa, Open Food Network, Foodsoft, OSPOS / Odoo, listmonk, Mautic, Twenty, Krayin, refref, HumHub, Open Food Facts. Permissive libraries (`qrcode`, `@supabase/supabase-js`, React, etc.) are standard dependencies. Licences for every bundled package are in `/third-party-notices.txt` (generated at build, linked from the footer). Details: [OSS-INTEGRATION.md](OSS-INTEGRATION.md).

---

## Recent platform features (PRs #4–#50)

> **Rule:** every PR updates this README: add or edit the section for what changed, plus Tests/Migrations/Status if they moved.

### Fees at a glance (Flavor Foundry)

**The upfront quote (live today, Phase 3 follow-up, 2026-10-27)** — shown before the farmer accepts, on every request path (open, Phase 6 direct, Phase 9 opportunity board, Patron commission claims):

| Fee | Who pays | Rate |
|---|---|---|
| Farmer OSP (Original Sourced Price) | Roaster, paid straight to the farmer | $/kg, agreed between the two; floor $3.00/lb, never gated |
| Design & Protocol Fee | Roaster, to AUCTUM | $900 flat; 50% later creditable |
| Ledger & Escrow Fee | Roaster, to AUCTUM | 1.5% of the OSP |
| Independent Cupper Fee | Roaster, to AUCTUM then the cupper | $75 per panel, $300 for a De Novo panel; AUCTUM keeps 20% |

**Phase 5 funding (built but off; test mode only)** — reconciled with the quote above on 2026-10-28 (migration `20261227000000_foundry_oct28_prices.sql`): the roaster is charged `Farmer OSP + 1.5% Ledger & Escrow Fee + $900 Design & Protocol Fee + cupper fee − a $450 credit from an EARLIER lot` (never the same lot). The OSP goes to escrow in full and is released to the farm 30 / 20 / 40 / 10. At $8/kg a 300 kg House lot is $3,411 and a 600 kg Semi lot $5,847, the same as `lot_request_quote`. The post-sale Value Share is display only and never charged.

**Post-sale Value Share (display-only; not wired into any screen yet)** — `lot_request_value_share()` / `valueShare()` in `src/lib/lotRequests.ts` estimate that once a lot sells, AUCTUM keeps 15% of gross profit (revenue − OSP − the roaster's direct costs) and the remainder splits 60% farmer / 40% roaster.

Other fees, unaffected by the above:

| Fee | Who pays | Rate |
|---|---|---|
| Royalty surcharge | Buyer | 15% on top of the royalty; the author keeps 100% of the royalty |
| Farmers | Nobody | Nothing |
| Patron | Nobody | No rate and no membership fee |

The True Price Floor is $3.00/lb. Milestone releases are 30 / 20 / 40 / 10 %, plus a cup-score bonus of 5 / 3 / 1 % at 86 / 80 / 75. Funding is coming soon. Customer guides are in `public/guides/` (Guides 01 to 07, the overview brochure and the index), written to [docs/voice-and-terminology.md](docs/voice-and-terminology.md).

### Patron: a fifth persona, by application

- **What it is.** A buyer approved by an administrator to commission high-value Flavor Foundry lots. `/patron` (linked from `/foundry`) explains it and holds the application; a free consumer account applies; Admin → Patron applications approves or declines with a reason. No sign-up path creates a Patron. Full description and fees: [docs/patron.md](docs/patron.md).
- **Workspace.** Market › COMMISSIONS: commission a lot to one roaster or the board (optional farm, optional named cuppers), follow it on a milestone strip, open the provenance dossier (farm, roaster, protocol hash, lab slot, cupping, roast recipe, release). A roaster sees commissions addressed to it, the board and the ones it holds, takes one into an ordinary lot request, and publishes the roast recipe.
- **Fees.** There is no Patron rate and no Patron membership fee. **On a Patron commission the Patron pays AUCTUM's fees and the cupper fee, not the roaster of record** (decided by Marcus): the commission quote (`patron_commission_quotes`, `payer` CHECK-constrained to `patron`, migration `20261228000000_patron_quotes.sql`) itemizes the Farmer OSP (paid to the farm in full), the 1.5% Ledger & Escrow Fee, the $900 Design & Protocol Fee (no credit on a Patron commission) and the cupper fee ($75, or $300 for a De Novo panel; AUCTUM keeps 20%), plus the roaster's own commission fee, from which AUCTUM takes nothing. Roaster-initiated lots keep roaster-paid fees. Rules: `WHO_PAYS` in `src/lib/patron.ts`. Funding is coming soon, so nothing is charged.
- **Also added:** Patron in View as and the demo switch, a demo Patron login, a Patron checklist, the antique-gold `--c-patron`, and Guide 07 (`/guides/patron.pdf`).
- Migration `20261220000000_patron.sql`. Test `scripts/patron.test.ts`.

### Flavor Foundry and Community Compositions (#4)
- **Royalty surcharge.** When a recipe or process royalty is part of a lot, the **buyer** pays the royalty **plus 15% on top**; the **author keeps 100%** of the royalty and AUCTUM keeps the 15%, shown as its own line (*Royalty surcharge · 15% · paid by buyer*) in the Foundry quote and on the invoice, never netted out of the author's share. Rules: `ROYALTY_SURCHARGE_BPS` and `royaltySplit()` in `src/lib/foundry.ts`, tested in `scripts/foundry.test.ts`. No migration: royalties are only a quote line today (nothing in SQL charges one yet); when royalty billing is built it must call the same split. The upfront quote (Farmer OSP, Design & Protocol Fee, Cupper Fee, Ledger & Escrow Fee) and the $3/lb floor are unchanged.
- **Design & Protocol Fee is $900** on every lot; 50% of it ($450) is credited against the roaster's **later** lot, never the lot it was paid on, and the credit does not expire (`design_fee_payments.expires_at` defaults to `infinity` since `20261227000000_foundry_oct28_prices.sql`; the old 90-day rule is gone). No credit applies on a Patron commission. The customer guide for all of this is `public/guides/foundry.pdf` (Guide 06).
- **Flavor Foundry** (roaster tool, `src/components/foundry/FlavorFoundry.tsx`, `src/lib/foundry.ts`): nine process dials plus roast dials from the Flavor Foundry Menu, a transparent heuristic flavor prediction (labelled as such), three composition modes with their MOQs. Migration `20261125000000_flavor_foundry.sql`.
- **Protocol / roast split (Phase 1 of the Lot-to-Roast pipeline).** Flavor Foundry has two tabs. **Process** versions the nine fermentation dials as a *fermentation protocol* (`fermentation_protocols` and `protocol_versions`: append-only, hash-chained, RLS matching `recipes` / `recipe_versions`). **Roast** versions charge / drop / time / DTR as `recipe_versions` rows that carry only the roast dials plus `protocol_version_id`, the protocol version they were built for. Editing the tank creates a protocol version, never a roast version, and the Roast tab refuses to save over unsaved process changes. If no protocol version has been saved (or the tables are not applied yet), a roast save falls back to the legacy all-13-dials `foundry` payload so nothing is lost. Existing roast versions are append-only and are **not rewritten**: the migration *copies* their process dials into protocol versions (one protocol per recipe; a new protocol version only when the process dials change) and records the mapping in `protocol_backfill_links`; the legacy `foundry` column stays readable and old versions load onto the dials as before. Protocol versions are not yet leaves in the transparency log (a later phase). Migration `20261210000000_foundry_protocols.sql`; code `src/lib/protocol.ts`, `src/components/foundry/protocolData.ts`. Tests: `scripts/protocol.test.ts` (dial split, roast-only saves, backfill mapping, SQL / TypeScript key parity).
- **Community Compositions** (Market, `CommunityCompositions.tsx`, `src/lib/community.ts`): pooled Foundry lots sold in 25/50 kg shares with read-only dials, join and share-from-Foundry, and shares in the Order Pipeline. Migration `20261125000001_community_compositions.sql`.

### Menu recipe cards and Artisan `.alog` import (#5)
- **Menu recipe cards** under Community Compositions (`MenuCards.tsx`): 56 outcome archetypes and 9 Field Manual recipes, generated from the menu document by `scripts/gen-menu-cards.py` into `src/lib/menuCards.generated.ts`. Seed pools are labelled as illustrative examples.
- **Artisan `.alog` import** (`src/lib/alog.ts`, Roast Profiles): accepts `.alog` and `.json`, with fallbacks for computed blocks (CHARGE/TP/DRY/FCs/DROP), metadata, BOM/NaN handling and a field-mapping preview. Tests: `scripts/alog.test.ts` with `scripts/fixtures/sample-roast.alog`.
- **Create your first recipe** (`src/components/oss/NewRecipe.tsx`, `src/lib/recipeName.ts`): a roaster with no recipes sees an empty state with a name field and a **Create your first recipe** button on the Versions tab and the Flavor Foundry Roast tab (the Artisan Import tab already had one); with recipes, a **＋ New recipe** control sits next to the recipe picker. The name is trimmed and checked (not empty, at most 80 characters, no duplicate of your own recipes, case-insensitive). The insert is `recipes (name, owner_id = your profile)`, which the existing `write recipes` RLS policy allows only for your own profile, so no migration is needed. The Versions tab now lists only *your* recipes when you are signed in (recipes are publicly readable for the Trust log, so it used to list everyone's). Signed-out visitors are asked to sign in. Tests: `scripts/recipeName.test.ts`.
- **Artisan `.alog` export** (`src/lib/alogExport.ts`, `ExportMenu.tsx`): the **Export to machine** drop-down on the Foundry Roast tab and on each version in Recipe Versioning lists Artisan (`.alog`, live), Kaffelogic Studio (`.kpro`, live since Phase 7, 2026-10-27; see below) and Aillio RoasTime (coming soon: no documented profile file; details in `docs/machine-exports.md`). The file is a single-line Python-literal dict with `timex`, `temp2` (bean temperature), `temp1` as `-1` placeholders (no environment-temperature data is invented), `timeindex` and a `computed` block. A version with a stored curve exports it as stored; otherwise the file carries a labelled target curve (straight segments through charge, turning point, dry end, first crack and drop on a 1-second grid) built from the version's charge / drop / time / DTR. It is a plan to roast toward, not a measured roast. Open it in Artisan with File → Open, or load it as a background with Roast → Background → Load. Not yet opened in Artisan itself; the round trip is tested through the importer. Tests: `scripts/alogExport.test.ts`.
- **Kaffelogic `.kpro` export (Phase 7).** `src/lib/kproExport.ts` writes the Nano 7's plain-text profile (54 `key:value` lines; `roast_profile` and `fan_profile` as cubic-Bézier knots) from a version's charge / drop / time / DTR or its stored curve. The format is not published, so it was built from real Kaffelogic Ltd core profiles; `scripts/kpro.test.ts` parses seven of them (kept in `scripts/fixtures/kpro/`) and pins the key list, the curve encoding, handle ranges and value ranges, and round-trips parse → build → parse. **Not yet opened in Studio or roasted on a Nano**; the app, the guides and the file's own description say to check the curve and fan profile in Studio and roast a test batch first. Kaffelogic Studio also imports Artisan files, so Artisan is a second route. Aillio RoasTime stays coming soon (nothing to verify against; reasons in `docs/machine-exports.md`).

### Custom lot pipeline (#6)
- **Custom lot states** (`src/lib/customLot.ts`): committed → harvest → fermentation → drying/milling → shipped → received → roast linked. Shown in the roaster Order Pipeline, the shop Procurement Ledger and Market › My orders.
- **Co-op purchase** for shops (Procurement Ledger › Co-op purchase), priced in $/kg and $/lb.
- **Fermentation Lab** (farmer tool, `FermentationLab.tsx`, `src/lib/fermentLab.ts`): Field Manual step wizard, camera capture, pH/Brix/temperature/time readings to the ledger and Feed, and QC SOP check forms (photo required) that gate the move from fermentation to drying.
- **Capacity calendar (Phase 2 of the Lot-to-Roast pipeline).** The Fermentation Lab now has two tabs, **Batch log** (the step wizard above) and **Capacity** (deep link `/app/biz?tool=fermentation-lab&lab=capacity`). A farmer adds **tanks** (name, tank / bed / drum / other, max kg) and opens **weekly slots** per tank: a Monday–Sunday window, a kg capacity (never above the tank's), a status of **open** (roasters can see it), **held** (blocked for the farmer's own lots), **booked** (promised, with booked kg) or **done** (a closed record), and an optional note. **Open next 4 weeks** fills the free weeks in one tap; tapping a week edits, holds, books or deletes it. The layout is one column of 52 px rows so it works on a phone in the field, and with no tanks the tab shows the standard empty state (**Add your first tank**) plus **Load sample data** (2 sample tanks, 6 weekly slots, removed again with **Remove sample data**). Tables: `lab_tanks` (private to the farmer and platform admins) and `lab_slots` (the farmer reads and writes their own; any signed-in member, such as a roaster, can **read open slots that still have room**, read-only; slots of demo farmers stay hidden). Rules enforced in the database (trigger `lab_slots_guard`, an exclusion constraint and checks): a weekly slot starts on a Monday and spans 7 days; a tank cannot have two overlapping slots; slot capacity cannot exceed the tank's; new slots start open or held, cannot start before this week and are at most 400 days ahead; a booked slot cannot reopen, move or be deleted, and a done slot is closed (sample rows, an erased account and the admin demo purge are the exceptions). `starts_on` / `ends_on` plus `granularity` (`week` now, `day` allowed by the schema) leave room for daily booking later without a schema change. Nothing here touches `custom_lots`: booking from a roaster's request and `custom_lots.lab_slot_id` arrive with the Phase 3 lifecycle, so today the farmer marks a slot booked by hand. If the tables are not applied yet the tab says so and the batch log keeps working. Migration `20261211000000_lab_slots.sql`; code `src/components/foundry/LabCalendar.tsx`, `src/lib/labSlots.ts` (pure rules), `src/lib/labSlotsData.ts` (data access). Tests: `scripts/labSlots.test.ts` (week maths, validation, status moves, kg totals, TypeScript / SQL constant parity, RLS and sample-data static checks). Screenshots: `docs/screenshots/lab-slots/`.
- **Custom lot requests (Phase 3 of the Lot-to-Roast pipeline).** Market has a **LOT REQUESTS** tab (signed-in members; deep link `/app/market?tab=requests`). A roaster picks one of their saved protocol versions, one farmer who has open Fermentation Lab capacity, a kilogram figure at or above the tier minimum (HOUSE 300 kg, SEMI and DE NOVO 600 kg), an optional preferred window and a roast target, and sends the request. The form shows the upfront quote first, built from the roaster's offered **Farmer OSP** ($/kg, floor-checked at $3.00/lb): the OSP total (paid to the farmer first, in full, never gated), a **Design & Protocol Fee** of $900 flat (50% later creditable), a cupper fee of $75 (one Tier 2 cupper) or $300 (a three-seat De Novo panel) of which AUCTUM keeps 20 percent, and a **Ledger & Escrow Fee** of 1.5% of the OSP — plus what AUCTUM collects upfront and what the farmer receives, each spelled out (`lot_request_quote`; added 2026-10-27, migration `20261221000000_lot_request_osp_quote.sql`). The farmer sees the same disclosure and **accepts by booking one of their own open slots**, in one transaction that adds the lot's kg to that slot (the slot becomes `booked` once it is full). The lot then runs **requested → accepted → scheduled → fermenting → qc_cupping → shipped → delivered → feedback**; a request can only be declined (farmer) or cancelled (roaster) before an accept. **QC gate:** an independent cupper records a cup score (80 or above passes). HOUSE and SEMI lots need one approval from a current `CUPPER_TIER_2` holder (the existing `cupping.independent_standard_check` gate); DE NOVO lots need three distinct `CUPPER_PANEL` seats (new gated action `foundry.lot_cupping_panel`). The farmer's **MARK SHIPPED** button is hidden (it shows "shipping unlocks when the cupping gate passes") until the gate has passed; the server still refuses an early ship. A failed round sends the lot back to fermenting for rework and the next cupping is a new round. The platform has no employment data, so independence is enforced as: the cupper is neither the farmer nor the roaster, their business name differs from both, and they sign an attestation with every result. **No money moves:** fees are display-only snapshots (holding funds is Phase 5). Requests are private to the two parties and platform admins; the public ledger records each stage but never a request's free text or a cup score. Everything is written by security-definer RPCs (`request_custom_lot`, `accept_custom_lot`, `close_lot_request`, `advance_lot_request`, `record_lot_cupping`, `submit_lot_feedback`; reads through `lot_request_board`, `lots_awaiting_cupping`, `lot_request_farmers`). The group-sell lifecycle is unchanged and ignores request lots. A separate, display-only **post-sale Value Share** estimate (`lot_request_value_share`: AUCTUM keeps 15% of gross profit, the rest splits 60% farmer / 40% roaster) exists as a pure function but is not wired into any screen yet. Migrations `20261212000000_lot_requests.sql`, `20261221000000_lot_request_osp_quote.sql` (Farmer OSP, the upfront quote, the Value Share estimate); code `src/lib/lotRequests.ts` (pure rules), `src/lib/lotRequestsData.ts`, `src/components/foundry/LotRequests.tsx`; tests `scripts/lotRequests.test.ts`; screenshots `docs/screenshots/lot-requests/`.
- **Payees and payout plans (Phase 4, set-up only; live on prod since 2026-10-26).** Market has a **GET PAID** tab (phone-friendly, with an empty state). A farmer records who is paid for a custom lot: **self**, their **co-op** or their **exporter**. A co-op or exporter payee needs the `COLLECTOR_PASSTHROUGH_ATTESTED` confirmation (stored with the time and the member; also enforced by a check constraint), meaning it receives the farmer's share only to pass it through in full. The payee picks a **payout rail**: **Payoneer** (default), **Wise** (secondary) or **Manual** (an admin reviews and pays by hand). `src/lib/payoutRails.ts` holds one adapter interface and three **stubs**: there is no provider API call, key or env access, and every payout or onboarding call answers `needs_provider_account` (manual: `not_live`) until Marcus opens the Payoneer and Wise business accounts and legal signs off. Only the bank name and the **last four** of an account are stored, never a full account number (the form refuses 8 or more digits and the database re-checks it). Each accepted request lot gets an idempotent **payout plan** of milestone rows (deposit 30% at accepted, fermentation 20% at fermenting, delivery 40% at delivered, feedback 10% at feedback, plus a cup-score bonus line at feedback; the split is a proposal for Marcus to confirm), tied to a payee the farmer picks. Statuses are only `planned`, `reached` and `reached_no_payee`: there is **no paid state, amount or transfer id, and no money moves** (that is Phase 5). **Privacy:** `payees`, `payee_accounts` and `custom_lot_payouts` are select-only for signed-in members and visible only to the owning farmer and platform admins; a roaster sees a lot's milestones and a yes-or-no `payeeReady`, never a payee id, name, rail or bank. Payee status is never set from the client (`save_payee` sets draft / needs_provider_account / pending_review; only `admin_set_payee_status` can mark `ready` or `suspended`). RPCs: `save_payee`, `delete_payee`, `my_payees`, `admin_set_payee_status`, `plan_lot_payouts`, `set_lot_payee`, `lot_payout_plan`. Migration `20261213000000_payees.sql` (validated in a rolled-back transaction only); code `src/lib/payees.ts` (pure rules), `src/lib/payoutRails.ts`, `src/lib/payeesData.ts`, `src/components/foundry/PayeeSetup.tsx`; tests `scripts/payees.test.ts`; screenshots `docs/screenshots/payees/`.
- **Funding and milestone releases (Phase 5, built but off; Stripe test mode only; funding is coming soon).** *Migration applied to prod 2026-10-26 (PR #33); the switch is off, so it is not live.* For a request lot the roaster gets a quote (`Farmer OSP + 1.5% Ledger & Escrow Fee + $900 Design & Protocol Fee + cupper fee − a $450 credit from an EARLIER lot`, never the same lot; reconciled with the Phase 3 upfront quote by `20261227000000_foundry_oct28_prices.sql`, so nothing is double-counted), checked against the True Price Floor (US$3.00/lb, $6.62/kg, × kg, rounded up). On a Patron commission the Patron pays this quote, not the roaster. One Stripe charge is taken on AUCTUM's own platform account (no Connect destination). The OSP is held in a bucket of an append-only double-entry ledger (`lot_escrow_ledger`) and released to the farmer's Phase 4 payout queue at 30 / 20 / 40 / 10 % as the lot reaches accepted / fermenting / delivered / feedback, plus a cup-score bonus (86+ → 5 %, 80+ → 3 %, 75+ → 1 %) that the roaster tops up at feedback. Lots of US$10,000 or more may choose bank transfer (the Edge Function answers 501 until a Stripe Customer flow is built). Disputes pause releases; refunds restore the design credit first, return the fee in proportion and never refund the cupper fee. **The switch is the Vault key `app_LOT_FUNDING_ENABLED`; unset means off**, and while off every lot shows one grey line, *Funding is coming soon*. There is no live mode in the schema (`mode` is CHECK-constrained to `test`) and the Edge Function `lot-funding-intent` refuses any key that is not `sk_test_` / `rk_test_` / `pk_test_`. Releases stop at the Phase 4 rail stubs (statuses `no_payee`, `needs_provider_account`, `manual_review`; never *sent*). Farmers see only what they receive; fee, cupper fee, credit, total and ledger are for the roaster and staff. Not built: the Stripe webhook that settles a charge (a test-mode staff simulator stands in), cupper payouts, design-fee checkout, bank-transfer instructions. Screenshots: `docs/screenshots/funding/`. Details: `docs/ops-manual.md`.
- **Verified relationships (Phase 6, live on prod since 2026-10-27).** Market has a **RELATIONSHIPS** tab (signed-in members; deep link `/app/market?tab=partners`; phone-friendly, with empty states). A farmer and a roaster who have already worked together invite each other, **both confirm**, and an **AUCTUM admin verifies** against a prior verified lot or invoice, writing what they saw as the evidence note. Either party or an admin can end it at any time; leaving is never plan-gated. A **verified** pair gets (1) a **direct lot request**, which skips the open-capacity step, needs no listed slot, and sits first on the farmer's board marked DIRECT REQUEST, and (2) a public **Verified relationship** badge on both profiles (names only, verified pairs only) and on the lot card. **It changes no price**: the upfront quote (Farmer OSP, $900 Design & Protocol Fee, Cupper Fee, 1.5% Ledger & Escrow Fee) and the $3/lb floor are the same on every lot, and the ledger leaf says only *direct request · verified relationship*. **Plans:** farmers are always free. Verified relationships (invite, accept, direct request) and **De Novo** authoring are Roaster Business ($199/mo) and up (feature keys `foundry:verified-relationships` and `foundry:de-novo`, in Business, Founding and Scale); a Pro roaster sees a clear upgrade prompt, can still decline an invitation or leave a relationship, and keeps House and Semi lots. The gate is enforced in the database (`account_has_feature` inside the RPCs and a `BEFORE INSERT` trigger on `protocol_versions`), not only on the screen, and a roaster who downgrades keeps the relationship but loses the gated actions. The open request path stays for everyone else; the opportunity board is a later phase. Data: `farmer_roaster_relationships` (partial unique index: one live pair; RLS select for the two parties and admins; no client writes), `relationship_events` (append-only for UPDATE), and `custom_lots.relationship_id` / `direct_request`.
- **Credential ladder (Phase 8, live on prod since 2026-10-27).** A farmer has a level, **Listed, Qualified, Proven or Partner**, shown as a badge on profile pages, on the roaster's lot cards and farmer picker, and on a ladder card at the top of Market › LOT REQUESTS. **Qualified** = a current **Fermentation Operator** credential, issued by finishing Learn Track G; it unlocks accepting a roaster's request. **Proven** = Qualified plus 3 clean lots (delivered with no failed cupping round, no dispute, no refund); it unlocks **De Novo** requests. **Partner** = Proven plus a clean lot that an independent cupper scored 86+. Track F (Buyer Literacy) issues an advisory **Buyer Literate** mark for roasters. The accept gates are enforced in the database through `edu_gate` (`ladder.accept_lot_request`, `ladder.accept_de_novo_request`); Proven and Partner are credentials derived from the `farmer_track_record` view, so their history is in the append-only credential event log. A lot also cannot enter **cupping** until it has a signed fermentation QC check and none is left failing. **The level changes no fee and no price and cannot be bought.** Thresholds are AUCTUM's own definitions, one-line SQL constants. Details and limits: `docs/credential-ladder.md`. Tests: `scripts/ladder.test.ts`.
- **Opportunity board (Phase 9, live on prod since 2026-10-27).** Market has an **OPPORTUNITIES** tab. A roaster posts an open lot (one of their protocol versions, kg at or above the tier minimum, a roast target, a minimum farmer level of Qualified, Proven or Partner, open 1 to 30 days; 5 open at a time; De Novo needs Roaster Business). Farmers see only the posts their ladder level reaches, **newest first**, and apply with an optional lab window and a short message. The roaster sees applicants **in the order they applied** with level and clean-lot count, and selects one: that creates an ordinary lot request (the farmer still accepts into a slot, so the Phase 8 gate and the whole lifecycle apply). **No paid boosts, no ranking, no new fee**: the upfront quote (Farmer OSP, $900 Design & Protocol Fee, Cupper Fee, 1.5% Ledger & Escrow Fee) and the $3/lb floor are the same. Details: `docs/opportunity-board.md`. Tests: `scripts/opportunities.test.ts`.
- **Custom lot sales** (Market): farmer-opened custom lot sales with live harvest/readiness countdowns and kg available/committed.
- **Track G — Fermentation Processing** (G1–G5) in Learn, including ledger QC verification.
- Migrations: `20261126000000_custom_lot_pipeline.sql`, `20261126000001_education_track_g.sql`.

### Sales Funnel (#7) and partner program (#8)
- **Phase 1**: `/app/funnel` board (top-nav tab) across attract → capture → nurture → convert → retain → referral, persona-aware, counted from existing tables (`src/lib/funnel.ts`, `src/pages/Funnel.tsx`); `funnel:*` plan features (`20261127000000_funnel_features.sql`). Signed-out visitors see labelled example data.
- **Phase 2 — partner program** (`20261128000000_partner_program.sql`, `src/lib/partner.ts`): partner links use `?via=CODE` (the shop customer program keeps `?ref=`). Approved terms: credit equal to one month of the referred plan × locations, qualifying on the referred account's **2nd paid invoice** (mirrored from Stripe `invoice.paid` into `billing_invoices`), capped at $399 per referral and 12 credited referrals per year. The referred account gets **15% off its first month** via a once-duration Stripe coupon in `create-checkout-session`. Credits live in the `partner_credits` ledger; there is also a funnel event ledger (`funnel_events`).

### Admin console (#9)
- Hidden route **`/app/admin`** (not in any nav). Authority is server-side only: `public.platform_admins` + `public.is_platform_admin()`. Every `admin_*` RPC is security definer, re-checks admin status and writes `admin_audit`.
- Sections: Curriculum maker, Partner program, Circles, Plans & features, Moderation, Users & roles, Platform health.
- Grant the first admin manually from the SQL editor (service role): `select public.grant_admin('<sign-in email>');` No email is hardcoded. Migration `20261129000000_admin_console.sql`.

### Cupper Pro Circles — phase 1 (#10)
- **Circles** owned by a shop location or a roaster org (`owner_type` + `owner_id`), with the same rules for both (`src/lib/circles.ts`, `src/pages/Circle.tsx`, `20261130000000_circles_phase1.sql`).
- **`/c/:slug`**: public circle landing and join. Joining requires accepting the current terms, which disclose the one-home-circle / 90-day switch rule and refund terms.
- **`/app/circle`**: the member's home circle and role, plus an owner console with the shareable link and disclosure, stats, a staff list and create-circle for shop/roaster accounts.
- **Roles**: anyone can join; certified cuppers (`is_certified_cupper`) submit official scores, everyone else is an observer/taster.
- **Referral credit**: joining through a circle link creates a `partner_referrals` row with `circle_id`. The circle owner earns a fixed **$19** credit at the member's 2nd paid Cupper Pro invoice, with no yearly cap; the referring owner keeps it if the member switches. The member gets the existing 15% first-month discount. Credit is **bill-only** (`circle_settings.cash_payouts_enabled` is pinned false); `cash_eligible_at` records a 60-day hold for a later payouts phase.
- **Fraud flags**: staff self-referral (owner-listed `circle_staff`); one-per-card (the `stripe-webhook` stores a SHA-256 of the Stripe card fingerprint via service-role-only `circle_record_fingerprint`); a household hook (same RPC, nothing calls it yet). Flagged referrals and their credit are held.
- **Admin › Circles**: lists circles and circle referrals (held first), with Release / Void via `admin_circle_review` (audited).

### Circles nav and tool entries (#11)
- Nav links and tool entries (`tool:roaster-circle`, `tool:shop-circle`, free on every plan) pointing at `/app/circle`.

### Partner Directory and disclosed affiliate links (#12)
- **Partner Directory** in the Sales Funnel: programs each door already relies on, linked directly. `auctum_earns_enabled` is **false** by default, so AUCTUM earns nothing from directory links.
- **Affiliate links** (`/app/settings?section=affiliate`): members list the gear and services they use on their profile (up to 12), each with a disclosure saying who earns.
- **Creator partner applications** are built but closed (`creator_partners_enabled` false, review required when opened). Not advertised as available.
- Migration `20261201000000_affiliate_directory.sql`.

### Cupper Pro Circles phase 2: house box, camera scanner and feed camera (#13)
- **House box**: each month the circle owner builds a box from its menu (`src/components/circles/HouseBox.tsx`). Members confirm and pick up with a QR code, or choose shipping and pay it themselves (payment kind `shipment`).
- **Pickup scanner**: owners/staff scan a member's pickup QR with the device camera (`src/components/camera/CameraCapture.tsx`, BarcodeDetector with a jsQR fallback) or type the code; `box_confirm_pickup` records it.
- **Feed camera**: the post composer has a CAMERA button for photos, and scans lot/circle/profile QR codes to attach them; pickup codes are refused (`src/lib/qr.ts`).
- Migration `20261202000000_circles_phase2_house_box.sql`. Tests `scripts/circles-box.test.ts`, `scripts/qr.test.ts`.

### Flavor Foundry overview tab and first-visit audit (#43)
- **A top-level FLAVOR FOUNDRY tab** for signed-out visitors (`MarketingNav`, between MARKET and SALES FUNNEL; also in the footer and the Home close) opens `/foundry` (`src/pages/FoundryOverview.tsx`; `/flavor-foundry` redirects there). It explains what the Foundry is, the nine-stage lot pipeline, who it is for, verified relationships, the opportunity board, the credential ladder, machine export (Artisan and Kaffelogic live, the Kaffelogic Nano 7 caveat disclosed, Aillio coming soon), every fee, and a sign-up CTA. Every number is imported from `lotFunding`, `lotRequests` and `foundry`, so it cannot drift. The desktop nav switches to the hamburger below 1280 px so nine links never wrap.
- **Audit fixes.** Signed-out visitors now start on LOTS (not Cherry Bulk) and Learn follows the browser language (Vietnamese is the default only for a signed-in farmer). The Market Foundry panel and RFQ table showed stale 300/600/900 lb minimums; they now read 300/600/600 kg from `TIERS`. "Buyers never pay AUCTUM fees" is scoped to marketplace trade (Pricing, PaymentSheet). Pricing gains a Flavor Foundry fees band, a Foundry-cost FAQ and Phase 6-9 entries; the stale "What is Phase 2?" FAQ is renamed. The What's new list adds verified relationships, the opportunity board, the credential ladder and the Kaffelogic export. Cancelled lot requests collapse under "Cancelled requests" so a demo account is not cluttered. The nav button reads OPEN YOUR WORKSPACE when signed in.
- Test `scripts/foundryOverview.test.ts`. Screenshots in `docs/screenshots/foundry-overview/`. No migration.

### Admin platform settings and the plan-aware View as (#44)

- **Admin → Settings** (`/app/admin?section=settings`, `src/components/admin/PlatformSettings.tsx`) is one place for the whole platform: feature flags (funding is **display only**, never switched from the UI), fees and rules (the app's constants next to what the database enforces, MATCH or MISMATCH), the demo switch matrix (every persona and plan against the tools it unlocks, with a link to each), demo logins and sample-data controls, **credential grants** (grant or suspend a member's credential with a stated reason; the ladder levels Proven and Partner are earned and cannot be granted), integration key status (set or not, never the value) and operations at a glance. Migration `20261218000000_admin_settings.sql`: `admin_platform_settings`, `admin_demo_accounts`, `admin_user_credentials`, `admin_grant_credential`, `admin_revoke_credential`, each behind `admin_guard()` and written to `admin_audit`.
- **View as plan** (`src/lib/viewAs.ts`, `ViewAsPlanSelect`, `ViewAsBanner`): next to the persona chips an admin picks a plan (own access, Roaster Pro, Business, Founding, Scale, Shop and so on) and every screen shows what that account sees, including paywalls and the Foundry gates (verified relationships and De Novo need Roaster Business). It is **UI only**: the database still decides with the admin's own entitlements, and a banner says so. The override lives in `sessionStorage`, applies only to admins and only when the plan belongs to the persona being viewed.
- Fixes found on the way: a `?tab=` deep link on Market is no longer replaced by the farmer default when the persona resolves after sign-in; the effective persona follows the view-as persona.
- Tests `scripts/viewAs.test.ts` and `scripts/admin.test.ts`. Screenshots in `docs/screenshots/admin-settings/`.

### New features surfaced across the hub (#14)
- One list, `src/lib/newFeatures.ts`, describes every new tool once (name, line, persona doors, deep link, plan per `src/lib/plans.ts`, honest caveats).
- Shown on **Home** (`/`, between *Facts you can check* and the closing CTA) and **Story** (`/story`) (`NEW ON THE LEDGER`), each **Door** (`NEW BEHIND THIS DOOR`), the **Today** page (`NEW FOR YOU`, per persona), and **Pricing** (`NEW TOOLS · NO NEW CARD`, no new plan card). Footer gains FUNNEL and CIRCLES.
- `scripts/newFeatures.test.ts` checks every link is a real route, nothing links the admin console, and nothing claims earning for switched-off programs.

### Phase 1 — identity and data safety
- **Persona from the account.** See *The four personas*. The two `usePersona` hooks are now one, and the three public switchers (AppNav chip, AppSurface chip row, PersonaSwitcher) render only for admins.
- **Tools start empty.** When you're signed in, every business tool writes as your own profile (`useBusinessId`, `src/lib/owner.ts`). Tools never write under The Ledger Café, Meridian Roast Works or a seed farmer, and feed posts are authored by your own profile. If you have no profile yet, tools refuse to write. Signed-in lists show only your rows. Sample rows are no longer mixed in from the local mirror.
- **Farmer Compliance Dashboard (honest empty).** The farmer Compliance Dashboard (`src/components/farmer/ComplianceDashboard.tsx`) no longer invents an 80% "low-risk" share from mapped plot count, and no longer shows sample business figures ($5.70/lb realized, $420 pending). Risk stays **UNVERIFIED** until a real risk screen exists. Realized and pending settlement show an em dash until ledgered settlements exist. The $3.00/lb floor remains the platform constant.
- **Demo data (`is_demo`).** The 12 seed profiles and the 11 demo login accounts are flagged in `profiles.is_demo` and `accounts.is_demo`. RLS (RESTRICTIVE `demo_hidden` policies plus `map_pins()`) hides them and their content from everyone except admins, so they don't appear on the map, in lists, in directories, on `/p/` pages or in the feed. Admins see an oxblood **DEMO** label. Referral code `DEMOAFF1` is paused.
- **Delete all demo data.** Admin console → *Demo data*. You type `DELETE DEMO DATA` to confirm, which runs the `admin_purge_demo` RPC. See [docs/demo-data.md](docs/demo-data.md) for how it treats the hash-chained trust log: `transparency_log` is never modified, and purged rows are recorded as tombstones.
- **Tenant RLS.** On the 24 tenant tables, sample rows (`account_id is null`) were readable by anyone. Now only admins can read them. Members read only their own rows. Open `with check (true)` write policies on profiles, plots, harvest logs, listings, reviews, menu items and the roaster catalog now require writing as your own profile.
- **Orders privacy.** Orders used to be world-readable. Now only the buyer, the account that placed the order (or the order-cycle owner), the listing's seller and admins can read one. Service-role paths such as webhooks and edge functions, and the `SECURITY DEFINER` RPCs, are unchanged. `spaces_read` now actually matches space members.
- **Voice and terminology (PR #45).** One audit of every customer-facing string on auctum.coffee, with a style guide ([docs/voice-and-terminology.md](docs/voice-and-terminology.md)) that fixes one term per concept: AUCTUM in capitals in English prose; American spelling; sentence case in headings and prose (mono UI labels stay capitals by design); *Sign in* / *Sign up*; *independent cupper (Cupper Tier 2)*; *cupper fee*; *Verified relationship* (tab RELATIONSHIPS, key `partners` kept so links keep working); *custom lot sale* (tab CUSTOM LOT SALES, key `groupsell`); *lot request* for the record and *commission* as the verb. The `/foundry` overview and the Pricing Foundry band were rewritten in a private-reserve voice for the buyer who commissions a Foundry lot: precise, restrained, provenance first, no hype, and no claim of any score or price (records are named only as an aim). Every number on those pages is read from the shared libraries (`lotFunding`, `lotRequests`, `foundry`, `ladder`, `opportunities`), so copy and fees cannot drift. Developer wording (migration and SQL file names) no longer reaches users: unavailable features say "not switched on yet". `scripts/voice.test.ts` guards the rules (AUCTUM casing, retired terms such as "Verified partner", "group sell" and "this release", no exclamation marks or hype words on the Foundry surfaces, American spelling, and the decided fees stated without any invented record or statistic). Funding is unchanged and still off.

### Profile backgrounds and AI-generated drafts
- **Settings → Appearance** (`/app/settings?section=appearance`, `src/components/profile/AppearanceSettings.tsx`): a profile cover (21:9, exported 2400 px wide), a storefront background for Farmer, Roaster and Shop pages (16:9, 1920 px) and an optional muted loop video of up to 15 seconds. Uploads are cropped in the browser with a focal point and zoom, re-encoded to WebP (which drops EXIF and location data), accepted as JPEG, PNG, WebP or HEIC of any size and at least 1600 × 600 px: the browser decodes the photo (EXIF orientation applied), resizes it to 2560 px on the longest side and lowers quality step by step until it fits the 5 MB bucket. They publish straight away to the public `profile-backgrounds` bucket under the member's own folder. A text-contrast setting (auto, light, medium, strong) keeps type at WCAG AA. Space owners and moderators set a Space cover (3:1) from the Space header (**COVER**).
- **Public profile** (`/p/:handle`, `src/components/profile/ProfileHero.tsx`): the cover band with its scrim, the loop video (replaced by the still image for visitors who prefer reduced motion or save data), the storefront background behind the shop sections, and a **REPORT IMAGE** link. Without a cover the page keeps its AUCTUM plate (the persona default plates in `src/lib/appearance.ts`). The page now also renders what Persona brand and Brand kit save in `profiles.metadata` (`persona_profile`: avatar, bio, accent, favorite origin, cupping notes; `brand_kit`: logo, colors, business name), all validated before render.
- **AI drafts with sunra.ai.** Members on paid plans and every Shop and Roaster account can generate a background from a short description. Partners and free Farmer accounts upload only. Images use `bytedance/seedream-5.0-pro/text-to-image` at 1K; loop videos (paid plans only) use `bytedance/seedance-1.0-pro-fast` at 720p for 5 seconds, with `wan-3.0` on the allowlist as a backup. Calls go only through the `profile-ai` Edge Function, which holds `SUNRA_KEY`; the browser never sees the key or calls sunra.ai. Each result is a private draft (`profile-ai-drafts` bucket) that the creator approves or discards, and every approved image or video is labeled **AI-GENERATED**. The label follows the `ai/` storage path, which members cannot write to, so it cannot be removed. Unapproved drafts count toward the month and are deleted after 30 days (pg_cron `profile_ai_expire_drafts`).
- **Real photos only:** Patron pages, Foundry provenance, Cupper scores and Spaces linked to a Foundry lot or a cupping table never offer generation.
- **Caps** (all editable in **Admin → Platform settings → AI BACKGROUNDS**): $100 a month for the whole platform, 20 images per member per month, 3 loop videos per paid member per month, the on/off switch, who is eligible, the model allowlist and per-request prices. The budget is reserved in SQL (`profile_ai_reserve`, row-locked) before any call. At 100% generation pauses for everyone until the next month and uploads keep working; the admin dashboard shows a banner at 80% and at 100%. Generation is included in plans; no credits are sold.
- **Reports:** members report a background, video or Space cover; admins hide or dismiss it in the same card. A hidden image cannot be set again.
- Loop videos use Cloudflare Stream through the `media` function (`profile_video_upload`, `profile_video_save`, `profile_video_delete`) and stay off until the Stream keys are set.
- **Automatic image resize** (`src/lib/imageResize.ts`): every image picker (profile photo and logo in Settings, persona avatar, Brand kit logo in Marketing Studio, backgrounds and Space covers, Feed, Space and product photos) decodes the file in the browser, converts HEIC from iPhone (native in Safari, `heic2any` loaded on demand elsewhere), applies EXIF orientation, resizes (avatars to a 512 × 512 square, backgrounds to 2560 px, Feed and Space photos to 2000 px) and re-encodes as WebP (JPEG where WebP is unsupported), stepping quality down and then size until the file is under the bucket limit. A friendly error appears only if the image cannot be decoded or still does not fit. Earlier, Settings rejected any file over 2 MB and backgrounds over 5 MB before resizing, HEIC was refused, and the persona avatar was stored as a full-size data URL. Bucket limits were unchanged (`avatars` 2 MB, `profile-backgrounds` 5 MB, `space-images` 3 MB). Tests: `scripts/imageResize.test.ts`.
- Tests: `scripts/appearance.test.ts`.
- **Marketing Studio AI** (`src/components/oss/MarketingAi.tsx`, migration `20261236000000_marketing_ai.sql`): posters, signs and Feed cards take a photo background, either uploaded (resized on the device) or generated with sunra.ai. Generation uses the same `profile-ai` Edge Function (surfaces `marketing` and `marketing_video`) and the same caps: images count toward the 20 per member per month, videos (Seedance 1.0 Pro Fast text-to-video, 720p, 5 seconds, with Wan 3.0 as an automatic fallback when Seedance fails for a reason other than balance, auth or policy) toward the 3 per paid member per month, and the $100 platform month pauses generation for everyone at 100% (uploads keep working; the admin banner shows at 80%). Drafts are private until approved and deleted after 30 days. Approved images are stored under `profile-backgrounds/ai/{uid}/marketing-…` and are labeled **AI-GENERATED** in the preview and on the exported poster. Who may generate follows `profile_ai_eligibility` (Shop and Roaster through `eligible_personas`, paid plans through `paid_plans_eligible`), and **Admin → AI BACKGROUNDS → Marketing Studio images and videos** (`marketing_enabled`, `admin_set_marketing_ai`) switches the Studio on or off. Patron accounts and real-data layouts (the Roaster lot card, which carries Foundry provenance; Cupper scores) are upload-only, and Spaces linked to Foundry lots or cupping events stay real photos only. Videos need the Cloudflare Stream keys. Tests: `scripts/marketingAi.test.ts`.
- **Table Kit and Patron Atelier** (`/app/studio`, `src/pages/PersonaStudio.tsx`, rules in `src/lib/personaStudio.ts`, cards in `src/lib/personaCards.ts`). These bring Marketing Studio's personal pieces to members who are not businesses. In the app bar they take the BIZ slot, which those members never had: **TABLE KIT** for Cupper and Cupper Pro, **ATELIER** for Patron. Today links to them too.
  - **Table Kit:** a profile cover, a score card (a credential card on Cupper Pro) and a table invite. Free Cuppers upload only. Cupper Pro is offered drafts only when `profile_ai_eligibility` allows paid plans.
  - **Atelier:** a profile cover from a real photograph or the default plate, a private provenance card from the commission record, and a monogram name card.
  - **Real data only:** score, invite, provenance and name cards are drawn on the device from real records on flat color. The renderers take no image input, so nothing generated can sit behind or beside a score.
  - **Business personas:** they are redirected to Marketing Studio.
  - **Tests:** `scripts/personaStudio.test.ts`.

---

## Homepage: "Open the box" (`/`)

The top of the sales funnel for visitors who have never heard of AUCTUM, adapted from the brochure (`/guides/brochure.pdf`).

- **Routing:** signed-out visitors get the page; signed-in members hitting `/` are redirected to their persona home `/app` (`homeRoute` in `src/lib/openBox.ts`). If a stored Supabase session exists while auth is still loading (`hasStoredSession`), `/` renders nothing instead of flashing the box; signed-out visitors still see it immediately. On phones the floating *Ask AUCTUM* button is icon-only (label kept for screen readers) on `/` and the page has extra bottom padding so it doesn't cover content.
- **Sections:** hook hero (*Your coffee business, in a box.*, "Open your box", "Download the brochure") → *Which door is yours?* picker (Farmer, Roaster, Café/Shop, Cupper + Partner/affiliate guide link) that opens the box with six tools, real prices from `src/lib/plans.ts`, the founding offer and why it pays → *Better together* farm→roastery→café→cup flow → *Facts you can check* ($3.00/lb floor, $0 to join for farmers and cuppers, no ads, verifiable ledger; no invented stats or testimonials) → `NEW ON THE LEDGER` → close (sign-up with the persona preselected, brochure + persona guide PDFs, share link + QR, /funnel, /circles, /download, /guides).
- **Shareable:** the chosen door is in the URL, `/?door=farmer|roaster|shop|cupper` (aliases `cafe`, `consumer`).
- **Motion:** framer-motion; `prefers-reduced-motion` gets fades only.
- **Images:** responsive WebP copies in `public/openbox/` (640/1280 px), lazy-loaded below the hero. **SEO:** title, description, canonical, Open Graph and Twitter card in `index.html`; OG image `public/og-image.jpg` (1200×630).
- **The previous homepage** (word hero, creed, ladder, pillars, descent, evidence lots, inheritance) moved intact to **`/story`** ("OUR STORY" in the footer, linked from the Facts section).

## Tests, build and deploy

```bash
npm ci
npm run dev                          # http://localhost:5173
npx node@22 --test scripts/*.test.ts # pure-logic unit tests (Node 22 runs the .ts tests directly)
npm run build                        # tsc -b && vite build into dist/
```

**Deploy:** pushing to `main` triggers **Cloudflare Workers Builds** for the `auctum-web` Worker (`wrangler.jsonc`: static `dist/` assets plus the `/api` assistant in `worker/index.ts`). Edge Functions deploy separately, e.g. `supabase functions deploy stripe-webhook --project-ref <ref>`.

## Migrations

SQL migrations live in `supabase/migrations/` (timestamped, additive and idempotent). Recent ones:

| Migration | Adds |
|---|---|
| `20261234000000_profile_appearance_ai.sql` | `profiles.appearance` and `update_profile_appearance`; buckets `profile-backgrounds` (public, own folder) and `profile-ai-drafts` (private); `profile_ai_settings` ($100/month cap, 20 images and 3 videos per member, model allowlist), `profile_ai_generations`, `profile_ai_reserve` (service role), `profile_ai_my_status`, the 30-day draft expiry cron, `profile_media_reports` with the admin hide queue, and `admin_profile_ai_settings` / `admin_set_profile_ai_settings` |
| `20261236000000_marketing_ai.sql` | Marketing Studio AI: surfaces `marketing` / `marketing_video` on `profile_ai_generations` (plus `aspect`), `profile_ai_reserve` treats `marketing_video` as video and honors `profile_ai_settings.marketing_enabled`, `admin_set_marketing_ai`. Applied to prod 2026-10-29 and recorded in `schema_migrations` |
| `20261222000000_patron_commission_osp_fix.sql` | Fixes `patron_commission_claim` (added `p_osp_per_kg`), broken by the migration above's `lot_request_insert` signature change |
| `20261221000000_lot_request_osp_quote.sql` | Farmer OSP (`custom_lots.osp_per_kg_usd`, `lot_opportunities.osp_per_kg_usd`), the upfront quote (`lot_request_quote`: Design & Protocol Fee at 50% creditable, Ledger & Escrow Fee at 1.5% of OSP), the display-only post-sale Value Share estimate (`lot_request_value_share`); `lot_request_insert`, `request_custom_lot`, `request_custom_lot_direct`, `post_lot_opportunity`, `select_opportunity_applicant` and `lot_request_board` all updated to carry it |
| `20261220000000_patron.sql` | Patron persona, applications, commissions, provenance dossier (RLS on, no anon) |
| `20261219010000_brand_functions.sql` | AUCTUM.COFFEE mark in function bodies and notifications |
| `20261219000000_brand_content.sql` | Brand and American-spelling content fixes |
| `20261123000000_cupping_surfaces_rls.sql` | Cupping/social RLS tightening |
| `20261124000000_catalog_sync.sql` | Plan catalog replay (adds `cupper_pro`) |
| `20261124000001_cupping_groups_for_lot.sql` | Cupping groups per lot |
| `20261125000000_flavor_foundry.sql` | Flavor Foundry |
| `20261218000000_admin_settings.sql` | Admin platform settings, credential grants |
| `20261125000001_community_compositions.sql` | Community Compositions |
| `20261126000000_custom_lot_pipeline.sql` | Custom lot pipeline, Fermentation Lab, custom lot sales |
| `20261126000001_education_track_g.sql` | Track G curriculum |
| `20261127000000_funnel_features.sql` | `funnel:*` plan features |
| `20261128000000_partner_program.sql` | Partner program, `billing_invoices`, funnel ledger |
| `20261129000000_admin_console.sql` | Admin console RPCs and audit |
| `20261130000000_circles_phase1.sql` | Cupper Pro Circles phase 1 |
| `20261204000000_identity_demo_flags_tenant_rls.sql` | `is_demo` flags, demo hiding, `DEMOAFF1` paused, tenant RLS, rehoming real rows saved under sample businesses (Phase 1) |
| `20261205000000_admin_purge_demo.sql` | `admin_demo_summary` / `admin_purge_demo` and `demo_purge_tombstones` (Phase 1) |
| `20261206000000_public_write_tightening.sql` | Closes open public write policies (Phase 1) |
| `20261207000000_orders_read_privacy.sql` | Orders readable only by buyer, writing account, listing seller and admins; `spaces_read` membership fix (Phase 1) |
| `20261208000000_onboarding.sql` | `onboarding_steps`, `my_onboarding()` for the getting-started checklist; `menu_items` owner write (incl. delete) and anon write grants removed (Phase 3) |
| `20261209000000_sample_data.sql` | `is_sample` on recipes, recipe_versions, farm_logs, crm_contacts; `load_sample_data` / `remove_sample_data`; samples skip the transparency log and the checklist; recipe writes limited to the owner (Phase 3 follow-up) |
| `20261210000000_foundry_protocols.sql` | `fermentation_protocols`, `protocol_versions` (append-only, hash-chained, RLS like recipe_versions), `protocol_backfill_links`, `recipe_versions.protocol_version_id`, `custom_lots.protocol_version_id`; copies legacy Foundry process dials into protocol versions without rewriting any roast version (Phase 1 of the Lot-to-Roast pipeline) |
| `20261211000000_lab_slots.sql` | `lab_tanks`, `lab_slots` (weekly slots per tank with kg capacity, status and a date window; exclusion constraint, guard trigger, RLS: farmer writes, signed-in members read open capacity), `lab` sample set in `load_sample_data` / `remove_sample_data`, demo-purge coverage (Phase 2 of the Lot-to-Roast pipeline) |
| `20261212000000_lot_requests.sql` | `custom_lots` gains the `roaster_request` source, the eight-stage request lifecycle (plus declined / cancelled), roaster, slot, kg, tier, cupper-fee snapshot and feedback columns; `lot_cupping_results` (append-only); request lots private to the two parties; `foundry.lot_cupping_panel` gated action; the request, accept, close, advance, cupping and feedback RPCs (Phase 3 of the Lot-to-Roast pipeline) |
| `20261213000000_payees.sql` | `payees` (farmer self, co-op or exporter; Payoneer / Wise / manual rail; `COLLECTOR_PASSTHROUGH_ATTESTED` required for co-op and exporter), `payee_accounts` (bank name and last four only), `custom_lot_payouts` (milestone plan rows, no money fields); owner-or-admin RLS; the `save_payee`, `delete_payee`, `my_payees`, `admin_set_payee_status`, `plan_lot_payouts`, `set_lot_payee` and `lot_payout_plan` RPCs (Phase 4, set-up only). Applied to prod 2026-10-26 |
| `20261214000000_lot_funding.sql` | **Phase 5, applied to prod 2026-10-26 (switch off).** `design_fee_payments`, `lot_funding` (test mode only, floor and total CHECKs, one active per lot), `lot_escrow_ledger` (append-only), `lot_releases`; gate and quote/start/cancel/dispute/refund RPCs, `settle_lot_funding` (service role only), staff test controls; all behind the Vault switch `app_LOT_FUNDING_ENABLED` (unset = off); admin-select RLS, no client writes, nothing for `anon` |
| `20261215000000_verified_relationships.sql` | **Phase 6 (applied to prod 2026-10-27; recorded in `supabase_migrations`).** Adds `foundry:verified-relationships` and `foundry:de-novo` to the Business, Founding and Scale plans; `farmer_roaster_relationships`, `relationship_events`; `custom_lots.relationship_id` and `direct_request`; the gated De Novo trigger on `protocol_versions`; RPCs for directory search, invite, respond, withdraw, revoke, verify, the admin queue, direct partners and the direct request; `request_custom_lot` becomes a wrapper over one shared insert; `lot_request_board` gains `direct` and `verifiedRelationship`; `profile_verified_relationships` is the only function open to `anon` |
| `20261216000000_credential_ladder.sql` | **Phase 8 (applied to prod 2026-10-27; recorded in `supabase_migrations`).** Credential types `FERMENT_OPERATOR` (Track G), `BUYER_LITERATE` (Track F), `LADDER_PROVEN`, `LADDER_PARTNER`; three gated actions on `edu_gated_actions`; the `farmer_track_record` view and the level functions (internal, revoked from clients); triggers that keep the level current; `my_ladder()` and `profile_ladder()`; `accept_custom_lot` and `advance_lot_request` gain the level gate and the QC prerequisite; `lot_request_board` and `lot_request_farmers` gain level fields; backfill of existing Track F/G completers and admins |
| `20261217000000_opportunity_board.sql` | **Phase 9 (applied to prod 2026-10-27; recorded in `supabase_migrations`).** Tables `lot_opportunities` and `lot_opportunity_applications` (RLS on, no client access); internal helpers (`opportunity_max_open`, `opportunity_max_days`, `ladder_rank`, `opportunity_floor_level`, `opportunity_can_apply`); RPCs `post_lot_opportunity`, `close_lot_opportunity`, `apply_to_opportunity`, `withdraw_opportunity_application`, `select_opportunity_applicant`, `opportunity_board`. No change to any fee |

As of 2026-10-26 every migration above up to `20261211000000` is recorded in the hosted project's `supabase_migrations.schema_migrations` (`20261210000000_foundry_protocols.sql` was applied when Flavor Foundry Phase 1 merged, `20261211000000_lab_slots.sql` when the Fermentation Lab Phase 2 PR merged). `20261212000000_lot_requests.sql` ships with the Phase 3 PR (validated in a rolled-back transaction) and is applied after that PR merges; until then the LOT REQUESTS tab says custom lot requests are not switched on yet and everything else is unaffected. `20261212000000_lot_requests.sql` was applied to prod on 2026-10-26 after the Phase 3 merge. `20261213000000_payees.sql` was validated in a rolled-back transaction and applied to prod on 2026-10-26 after the Phase 4 merge (recorded in `schema_migrations`); a smoke test on prod created a payee, a lot plan and a cupping approval and was cleaned up afterwards.

**How they are applied:** direct Postgres ports are blocked from the build box, so migrations go through the Supabase Management API. POST the file as `{"query": ...}` (e.g. `jq -n --rawfile q <file> '{query:$q}'`) to `https://api.supabase.com/v1/projects/<ref>/database/query` with a personal access token in the `Authorization: Bearer` header. Then record it with `insert into supabase_migrations.schema_migrations (version, name) values ('<timestamp>', '<name>') on conflict do nothing;`. `supabase db push` or the SQL editor also work where reachable.

## Environment variables

Names only — set values in the hosting dashboards, never in the repo.

- **Web app (Vite):** `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_GOOGLE_CLIENT_ID`
- **Edge Functions:** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_API_HOST`, `EMAIL_LINK_BASE`, `EMAIL_LINK_SECRET`, `ANTHROPIC_BASE_URL`, `COPARTNER_MODEL`, `COPARTNER_DEEP_MODEL`, `COPARTNER_EFFORT`, `COPARTNER_SKIP_SECONDS`, `FALLBACK_AI_BASE_URL`, `FALLBACK_AI_FULL_KNOWLEDGE`, `FALLBACK_AI_MAX_TOKENS`, `GOOGLE_BUSINESS_API_BASE`, `GOOGLE_OAUTH_TOKEN_URL`, `GITHUB_TOKEN`, `GITHUB_WITNESS_REPO`, `TREE_HEAD_SIGNING_SEED`, `TREE_HEAD_WITNESS_URL`, `CLOUDFLARE_API_BASE`, `SUNRA_KEY` (profile-ai)
- **Tooling (local / CI):** `SUPABASE_ACCESS_TOKEN` for the Management API and `supabase functions deploy`

---

## Status and known limits

- **Stripe webhook must send `invoice.paid`**, along with checkout and subscription events. Without it, partner and circle referrals never qualify.
- **Credits are a ledger only**: `partner_credits` (including circle credit) is not yet applied to Stripe customer balances automatically.
- **Circles phase 1 is not browser-tested.** There is no shop-location entity (a location is a label); staff are added by user id; household de-dup has no data source; card fingerprinting is skipped when an invoice has no payment intent; there are no circle Feed spaces, events or sample boxes yet.
- The Flavor Foundry → Circles features listed above are verified by unit tests and the build, not end-to-end in a browser, unless noted in their PRs.

- **Members start empty.** Seeded demonstration businesses (The Ledger Café, Meridian Roast Works, four seeded farms) are flagged `is_demo` and visible only to admins. Signed-out visitors get read-only previews of Market, Learn and Map with real public data only.
- Business tables are owner-scoped by RLS with plan checks in the database (`tenant_can`); sample rows are readable only by admins. The hosted project needs migrations up to `20261105000000_google_reviews.sql` applied before this applies there ([Ops Manual §2d](docs/ops-manual.md#2d-platform-services)).
- Checkout is live only after Stripe keys and Edge Functions are configured ([Ops Manual §2b](docs/ops-manual.md#2b-accounts-and-billing)).
- Email (opt-in, campaigns, automations, receipts, quotes, notifications) is sent by the `email-worker` function once an email provider key is set; until then it runs with the `log` provider.
- Google review sync needs a Google OAuth client approved for the Business Profile API.
- What every embedded project does today and what is left: [docs/oss-embedding-status.md](docs/oss-embedding-status.md). Platform checks: `scripts/platform-e2e.mjs` (275).
- Service workers do not register in some embedded browsers; use Chrome, Edge, Firefox or Safari.

## Card payments (Stripe Connect)

Buyers pay roasters and shops by card for invoices, wholesale orders and group-buy balances. Each seller connects
their own Stripe account (Settings → Getting paid); charges are **direct charges** on that account, so the seller
is merchant of record and handles refunds. AUCTUM's application fee is the marketplace take (2.0%, founding 1.25%)
plus an optional platform margin (unset). Farmers and consumers never pay AUCTUM fees and never need an account.
All amounts come from the SQL `payment_quote`; the rail is off until `PAYMENTS_ENABLED=true`.
Plan: [docs/payments/SPRINT-PLAN.md](docs/payments/SPRINT-PLAN.md).

## Progressive Web App / Install

AUCTUM is installable as a PWA (Android, desktop Chrome/Edge, iOS Safari).

- **Manifest:** `public/manifest.webmanifest` (served as `application/manifest+json`, `no-cache` via `public/_headers`). Starts at `/app`, scope `/`, `display: standalone`, parchment `#F1F2EA` theme/background, shortcuts for Feed, Circles, Market, Learn.
- **Icons:** `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (20% safe padding), `public/apple-touch-icon.png` (180), `favicon.svg` / `favicon-32.png` — all rendered from `public/seal-auctum.svg`.
- **Service worker:** `public/sw.js` (served `no-cache`). Navigations are network-first (new deploys show up immediately; cached shell only when offline); hashed `/assets/*` are cache-first. Bump `SHELL` version when changing precache contents.
- **Install prompt:** `src/components/InstallPrompt.tsx` (in AppHome and Footer). Chromium: captures `beforeinstallprompt` and shows an *Install app* button. iOS Safari: shows *Share → Add to Home Screen* hint (iOS has no install API). Hidden when running standalone or after dismissal (`localStorage["auctum.install.dismissed"]`).
- **Safe areas:** `viewport-fit=cover` + `.pt-safe` / `.pb-safe` utilities on the top navs and mobile bottom bar.

**iOS notes:** no programmatic install prompt; Web Push only works on iOS/iPadOS 16.4+ *after* the app is added to the Home Screen; storage for non-installed sites may be evicted after ~7 days of no use.

### Next phase — Play Store (Trusted Web Activity)

Wrap the PWA with Bubblewrap / PWABuilder as a TWA for Google Play. Required future step: publish `public/.well-known/assetlinks.json` with the Android package name and the signing key SHA-256 fingerprint so Chrome verifies the domain and hides the URL bar.

## App download (auctum.coffee/download)

[`/download`](https://auctum.coffee/download) is the public "Get the AUCTUM app" page (`src/pages/Download.tsx`), linked from the marketing nav, footer, Today (`/app`) and the What's new list:

- **Android:** direct download of the signed TWA APK at [`/downloads/auctum.apk`](https://auctum.coffee/downloads/auctum.apk) (served by `public/_headers` as `application/vnd.android.package-archive`, `attachment; filename="AUCTUM.apk"`; requires Android 7.0+, user allows "install from this source"). The PWA "Install app" button is offered alongside.
- **iPhone:** Safari → Share → Add to Home Screen.
- **Desktop:** QR code to `https://auctum.coffee/download` (generated with `qrcode`).

`public/downloads/*.apk` is explicitly un-ignored in `.gitignore` (android/.gitignore ignores `*.apk` only inside `android/`).

**Google Play submission is tabled for now** — the APK on the site is the distribution channel.

**When bumping `appVersionCode`** in `android/twa-manifest.json`, rebuild + re-sign the APK and recopy it to `public/downloads/auctum.apk`, or the site keeps serving the old build.

## Android app (Google Play, Trusted Web Activity)

`android/` is a [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap) TWA wrapper around the live PWA
(`https://auctum.coffee/manifest.webmanifest`, start URL `/app?source=pwa`). Package id **`coffee.auctum.app`**, app name **AUCTUM**,
minSdk 24, notification delegation enabled (`enableNotifications`). The config source of truth is `android/twa-manifest.json`.

**Rebuild** (needs JDK 17 + Android SDK; point Bubblewrap at them in `~/.bubblewrap/config.json`):

```bash
cd android
# bump appVersionCode / appVersionName in twa-manifest.json for every Play upload
npx @bubblewrap/cli update          # regenerate the Gradle project from twa-manifest.json
BUBBLEWRAP_KEYSTORE_PASSWORD=... BUBBLEWRAP_KEY_PASSWORD=... npx @bubblewrap/cli build
# -> app-release-bundle.aab (upload to Play) + app-release-signed.apk (sideload testing)
```

Build outputs, `local.properties` and any keystore are git-ignored.

**Signing keys are NOT in the repo.** The upload key lives on the build box at
`/workspace/auctum-android-keys/auctum-upload.jks` (alias `upload`) with its password in
`keystore-password.txt` beside it (both chmod 600). Back both up somewhere safe (password manager).
If lost, request an upload-key reset in Play Console (Play App Signing keeps the real app-signing key).

**Digital Asset Links.** `public/.well-known/assetlinks.json` lists the upload key SHA-256
(`28:3C:45:…:1E:69`). It is served as `application/json` (see `public/_headers`) and the Worker also answers
`/.well-known/assetlinks.json` directly (`run_worker_first` in `wrangler.jsonc`), so it is served even if the static-asset
upload skipped dot-directories. **Once Play App Signing is enabled, copy the *App signing key* SHA-256 from
Play Console → Test and release → App integrity and ADD it to `sha256_cert_fingerprints`** — otherwise the
Play-installed app shows a browser URL bar. Verify with
`https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://auctum.coffee&relation=delegate_permission/common.handle_all_urls`.

**Play Console steps (owner must do these):**
1. Register a Google Play developer account ($25 one-time, identity verification).
2. Create app → name AUCTUM, default language English, App, Free.
3. Store listing: 512×512 icon (`android/store_icon.png` or `public/icons/icon-512.png`), 1024×500 feature graphic,
   at least 2 phone screenshots, short + full description, **privacy policy URL** (the site has no privacy page yet —
   publish one, e.g. `https://auctum.coffee/privacy`, before submitting).
4. App content: content rating questionnaire, data safety form (Supabase account data, assistant voice/text), target audience, ads declaration.
5. Testing → Internal testing → create release → upload the `.aab` (accept Play App Signing) → add testers.
6. Add the Play app-signing SHA-256 to `public/.well-known/assetlinks.json`, deploy, and re-verify.

### Phase 2: public previews and the sign-in gate
- **Public, read-only previews**: `/market`, `/learn` and `/map` (and their `/app/*` twins plus `/app/feed`) open without an account. They show real public data only: no bundled demo lots, group buys or map pins, and empty states that invite sign-up. A "PUBLIC PREVIEW — READ ONLY" bar replaces the app rail for visitors. Signed out, Market shows only the Lots, Group buys, Cherry and Map tabs. Order cycles are hidden, and committing to a group buy goes to sign-up.
- **Members-only tools**: Biz, the Funnel board, the Circle console, Settings, Admin and every other `/app/*` route are wrapped in `RequireMember` (`src/components/app/SignInGate.tsx`). Signed-out visitors get a gate that says what the tool does and offers Sign up / Sign in (`/account?mode=…&next=…`). Rules are in `src/lib/gate.ts`. The signed-out `?tier=` demo preview links are gone.
- **Marketing pages**: `/funnel` (SALES FUNNEL: the six stages and the tools for each; `/sales-funnel` redirects here) and `/circles` (CIRCLES: the share-one-link loop, house box and owner credit, with facts read from `src/lib/circles.ts`). Neither page links into `/app`, and each has a single sign-up CTA. The in-app board stays at `/app/funnel`.
- AppNav rail has a **My circle** link to `/app/circle`. Footer, Doors and the new-features list point visitors at public pages or sign-up.
- Tests: `scripts/gate.test.ts`.

### Phase 3: getting started
- **Getting-started checklist** on every persona home (`src/components/onboarding/GettingStarted.tsx`, steps in `src/lib/onboarding.ts`). It shows progress (x of n), each step links to its tool, it can be collapsed or dismissed (per browser), and it hides when complete. Ticks come from real activity via `public.my_onboarding()`. Steps with no data source (price check run, table QR printed, partner link copied, lot scanned) are recorded in `public.onboarding_steps` when you do them.
  - **Farmer:** profile, first plot, harvest, first lot, price check*, Learn module, farm on the map.
  - **Roaster:** profile, plan, green lot, first roast profile, catalog item, wholesale price list, circle, Stripe payouts.
  - **Shop:** profile, plan, menu items, first customers, loyalty card, table QR*, circle, first campaign.
  - **Consumer / cupper:** profile, follow 3 producers, first feed post, scan a lot*, join a circle, cupping credential, first cupping score.
  - **Partner** (only with a creator partner row or application): partner link, link copied*, first referral, payouts. (*manual steps)
- **Post-signup landing.** Email confirmation returns to `/account?welcome=1`, and signing in goes straight to the persona home (`/app`), unless a `?next=` or a pending plan checkout says otherwise (`landingAfterAuth`, `src/lib/gate.ts`). Pricing stays one tap away (checklist step and the More menu). The home waits for the account persona instead of flashing the farmer home.
- **Empty states, no sample flash.** One `ToolEmpty` component (`src/components/app/ToolEmpty.tsx`): what the tool is for plus an "Add your first …" action, or a loading skeleton while rows load. `useTable` starts empty instead of with seed rows. Used in farm logs, loyalty and referrals, campaigns, automations, CRM, QC, RFQs, price lists, order cycles, recipe costing, inventory, Google reviews, menu, loyalty members, story ledger, POS, roast profiles and the Funnel board. The Funnel board no longer shows example numbers to members.
- **Add menu items.** There was no screen to create a menu item, so the shop checklist step had nowhere to go. Menu Engineering now has an **Add item** form; the migration adds an owner-only write policy (including delete) and removes anon write grants on `menu_items`.
- **Roast profiles** list only your own recipes (they were reading everyone's), with an "Add your first recipe" step. **Load sample profile** stays and only parses the bundled `.alog` into the preview; nothing is saved until you chain it.
- **My circle on phones**: a small **More** button above the six-item bottom bar opens My circle, Map, Account & billing, Settings, Pricing and Get the app.
- Tests: `scripts/onboarding.test.ts`.

### Phase 3 follow-up: sample data, more empty states, hosted guides
- **Load sample data / Remove sample data** in four tools where a sample teaches the tool: **Roast profiles** (one recipe with two versions to diff), **Farm records** (three log entries), **CRM** (three contacts at different stages) and the Fermentation Lab **Capacity** tab (two tanks with six weekly slots: four open, one held, one booked). Samples are the member's own rows flagged `is_sample`, labelled "Sample ·", and `remove_sample_data()` deletes exactly those rows. Sample rows never enter the public transparency log and never tick a getting-started step. Sample roast versions are the only roast versions that can be deleted.
- **Recipe writes tightened.** `recipes` and `recipe_versions` accepted inserts for any owner. Members can now only write their own recipes and versions, and signed-out visitors can't write at all.
- **More empty states** with the same `ToolEmpty` component: the Feed (follow producers), My circle (no home circle yet; a new circle with no members), Market seller views (buyer requests to quote, custom lot sells, your custom-lot pipeline, which no longer shows example lots to members).
- **User guides on the site.** The five persona guides, the **Flavor Foundry guide** (process and roast tabs, protocol versioning, Artisan export, capacity calendar, custom lot lifecycle and pricing; `public/guides/foundry.pdf`) and the overview brochure are hosted as PDFs at **/guides** (`public/guides/*.pdf`, compressed copies of the Drive versions). Empty states link to the matching guide. Internal docs (the README copy, demo accounts) are not hosted. The service worker no longer caches PDF or APK navigations as the app shell.
- Tests: `scripts/samples.test.ts`.
