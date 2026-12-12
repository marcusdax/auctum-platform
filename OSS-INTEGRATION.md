# Open-source functionality — integrated natively (2026-10-29 update)

Each repo's *functionality* runs inside the page or locked registry tool it strengthens. No AGPL/GPL code is embedded: patterns, data models and file formats are reimplemented. MIT/ISC/BSD libraries are normal dependencies.

## Where each repo lives

| Repo | Where | What actually runs |
|---|---|---|
| google/trillian | Trust → Transparency log | RFC 6962 Merkle tree (SHA-256, WebCrypto) over badges + price benchmarks + certificates; inclusion proofs, consistency proofs, tree heads (`tree_heads`), tamper demo. `src/lib/merkle.ts` |
| getodk/collect | Farmer → Harvest Log → ODK FORM | XLSForm engine (relevant / constraint / required / calculate); durable outbox, auto-send on reconnect; survey sheet export. `src/lib/xlsform.ts` |
| farmOS | Harvest Log → FARM RECORDS; Plot Map → GEOJSON | input/observation/activity/maintenance logs (`farm_logs`) merged with harvests; GeoJSON export; Point/Polygon import with centroid + area |
| learningequality/kolibri | Learn page + Learning Catalog → OFFLINE PACKS | Service worker app shell (`public/sw.js`); per-track packs in the Cache API; device TTS narration (Vietnamese for Track D) |
| frappe/lms | Learn → Certificates | Track completion at ≥80% issues a SHA-256-identified certificate (`certificates`); verify by hash; downloadable certificate |
| artisan-roaster-scope/artisan | Roaster → Recipe Versioning → ARTISAN IMPORT | Parses `.alog` (Python literal or JSON); TP / DRY / FCs / DROP / DTR / loss / RoR; chains a version with the measured curve. Sample: `public/samples/` (synthetic, labelled) |
| Brewtarget | Recipe Versioning → DIFF | Field diff + curve overlay with ΔBT per minute |
| frappe/erpnext | Lot Verify → INTAKE QC; Order Pipeline → RFQ | Quality inspection vs. acceptance criteria (`quality_inspections`); RFQ → quotes → value-ranked award, unverified suppliers blocked (`rfqs`, `rfq_quotes`) |
| medusajs/medusa | Menu Builder → PRICE LISTS | Customer-group price lists with minimum kg; best qualifying list applied live (`price_lists`) |
| openfoodnetwork + foodcoops/foodsoft | Cooperative Purchase → ORDER CYCLES; Market → Group buys | Clock-driven cycle states; live group-buy commits counted inside the window; finalize posts charges to a member ledger; payments, balances (`order_cycles`, `cycle_ledger`) |
| opensourcepos / odoo | POS → REGISTER + INVENTORY | Each charge writes `pos_sales` lines and retail stock moves; on-hand, reorder points (`inventory_moves`) |
| menu-engineering repos | Menu Engineering → MATRIX + RECIPE COSTING | Kasavana–Smith on real 28-day POS units, units-weighted CM, beverage/retail groups; recipe cards → cost per unit → write to `menu_items` |
| knadh/listmonk | Customer Feed → EMAIL CAMPAIGNS | Subscribers with JSON attribs, double opt-in, RFM segments, merge tags, delivery log, RFC 5322 `.mbox` outbox export |
| mautic/mautic | Customer Feed → AUTOMATIONS | Trigger → send / wait / condition / points chains, editable point rules, dry-run executor |
| twentyhq/twenty + krayin | Customer Feed → CRM | Stage pipeline with per-stage rotting windows, activity timeline, duplicate guard |
| amicalhq/refref | Loyalty → REFERRALS | Codes, share links, attribution, reward on first purchase (stamps referrer's card), fraud guards |
| TallyUp / munch-stamp | Loyalty → PUNCH CARDS | Phone identity, one-time nonce QR tokens (120 s TTL, replay-proof), reward rollover |
| nayuki QR + react-qrcode-logo | QR Generator → PRINT BATCH | ECC L/M/Q/H, centre seal (forces H), per-SKU SVG + manifest CSV in a ZIP (`src/lib/zip.ts`) |
| schema.org / Google review rules | Review Aggregation → GOOGLE IMPORT; Schema Export | Real GBP export import (API JSON or CSV), deduped on Google's id (`review_sources`); AggregateRating counts first-party reviews only |
| humhub/humhub | Feed → Spaces | Spaces with membership, scoped streams, visibility (public / trade / farmer-only) |
| openfoodfacts | Scan | Live lot resolution (was silently showing a demo lot), scan events |
| keylorpineda/healthycropping | Farmer → Crop Health | Live. Photo disease screening for coffee (leaf rust, leaf miner, Cercospora, brown leaf spot, red spider mite + severity). No TFLite model is bundled (none was ever trained for this project); the `crop-health` Edge Function classifies via Claude's vision model instead, scoped per account, rate-limited, written to `crop_observations`. |
| superzero11/OpenFarm | Farmer → Field Intelligence | Sentinel-2 NDVI/EVI/SAVI/NDWI, auto field boundaries, Open-Meteo weather + GDD, SoilGrids soil profiles, anomaly alerts. Patterns for Plot Map + Agronomy Scorecard satellite layers. BSD-3. |
| LiteFarmOrg/LiteFarm + usetania/tania-core | Farmer → Farm Management | Activity planning, organic certification checklists, PES pathways, diversified farm records. Patterns only (GPL/Apache); reimplemented inside Farm Records. |
| ersha-os/ersha-os | Farmer → Sensor Monitor | Edge sensor readings (soil moisture/temp, air, humidity, rainfall) via gateways to central store. MIT; for co-op or higher-end plots linked to observations. |
| georoots/* + forestdatapartnership/whisp + fraunhofer-iml/forestguard + TerraTrac/Tracer patterns | Farmer → EUDR Compliance | GeoJSON prep/validation (GeoRoots browser tools), plot deforestation risk screening (Whisp convergence-of-evidence), blockchain evidence chain (ForestGuard coffee example), offline field geolocation capture (TerraTrac/Tracer). Patterns for plot registration, risk flags, and due-diligence export that feed Trust badges. |

## Backend: apply the migration

`supabase/migrations/20261020_oss_patterns.sql` creates 27 tables with RLS and 114 seed rows. It was validated on PostgreSQL (PGlite): it runs clean and is idempotent. Generated from `src/lib/oss-seeds.ts` by `node scripts/gen-oss-migration.ts`.

Until it is applied, every new module runs on a **local store** (`src/lib/store.ts`) and says so in the UI (`LOCAL STORE — public.<table> PENDING MIGRATION`). After applying it, local rows are pushed up on the next load.

Apply it with the Supabase SQL editor, or with `supabase db push` from this folder.

The RLS policies mirror the existing demo tables (anon read/write). Tighten them to `auth.uid()` before onboarding real tenants.

## Fixes to pre-existing defects found while integrating

- `/scan/:lot` always showed a bundled demo lot, because live lots have no `lot_code`. It now resolves the live lot, producer, cup score, farmgate (from `farmer_payouts`) and badges.
- `/p/:handle`: an unknown handle showed Toi Nguyen. Live profiles now get derived handles, and unknown handles show a not-found state. Vietnamese diacritics are slugged correctly.
- `fetchLots()` / `fetchTrustBadges()` / `fetchProfiles()` / `fetchCuppingScores()` / `fetchReviews()` leaked raw live rows of the wrong shape ("undefined" fields). They now return the bundled story entities plus correctly mapped live rows. A crash on `/p/the-ledger-cafe` (live `total_score` read as `score`) is fixed.
- Learning Catalog grouped every live course under `undefined` (live rows have `module`, not `track`).
- Review Aggregation's "Import from Google" wrote **canned review text** as Google reviews. It was replaced by a real export import. AggregateRating JSON-LD now excludes Google reviews, per Google's policy.
- Menu Engineering popularity came from a hash of the SKU. It now uses real POS units.
- The Biz drawer's blank-tool fallback (`body ?? …`) could never trigger. Fixed.
- "CACHED FOR OFFLINE ✓" and "PRE-CACHED" labels were shown with nothing cached. They now reflect real cache state, and the lesson "audio" (previously a timer with no sound) uses the device voice.

## Run in Docker (localhost)

```bash
docker compose up -d --build
```

Open http://localhost:8088. The image is two stages: `node:22-alpine` builds, then `nginx:1.27-alpine` serves. `nginx.conf` provides the SPA fallback for deep links, immutable caching for `/assets/`, and a no-cache `sw.js`. A health check is at `/healthz`.

The browser still talks to the hosted Supabase project, so the migration above must be applied there for the new tables to go LIVE.

To stop it: `docker compose down`. After code changes, re-run the `up` command.

## Build note

`package-lock.json` pointed every package at an unreachable private mirror (`npm.mirrors.msh.team`). URLs were rewritten to `registry.npmjs.org`; integrity hashes are unchanged. The original lockfile is kept in the session scratchpad, not in this folder.

## Verified

`tsc -b` clean and `vite build` green. In the browser: every native tool for farmer / roaster / shop opens with every sub-tab rendering, and no console errors. Inclusion and consistency proofs pass, and the tamper cases fail as they should. Punch-card replay is refused. The Artisan sample parses. Order cycles count live commits. Offline packs land in the Cache API. Link audit across 28 page states finds every internal link resolving to a defined route; the only external links are the 15 GitHub cards on `/stack`. Unit tests for `merkle`, `alog`, `zip` and `xlsform` all pass.
