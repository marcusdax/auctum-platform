# AUCTUM — Phase 5 concept

## Creator toolkit, tiered subscriptions, and the AUCTUM Floor warehouse app

Status: concept only. Nothing in here is shipped.
Companion: `docs/map-surfaces-concept.md` (Phases 1 – 4 of the map surfaces).

---

## 0. One-line summary

Turn AUCTUM from a traceability + marketplace platform into a platform where **verified origin becomes publishable media** — and back that up with a tiered subscription business that funds the storage and compute it needs. Separately, start a warehouse-floor Android app that reuses the Android variants already on the user's GitHub.

---

## 1. Why, in plain words

Phase 3 landed the static Journey Poster and a 6-second WebM/MP4 Journey Loop. The next obvious move is: **let an AUCTUM creator drop that media straight into a Spaces post or a live podcast, dress it up, schedule it, and measure how it lands.** Today the platform ends at "download the file and post it somewhere else." Phase 5 closes that loop.

The same phase also covers the work the user asked to conceptualize alongside the toolkit: paid tiers that make the storage and bandwidth sustainable, a real creator/educator dashboard, and a new warehouse-floor app that reuses the existing Android work.

---

## 2. The Creator Studio (inside Marketing Studio Pro)

A new **CREATOR** module in Marketing Studio Pro that sits alongside Journey Poster / Influencer / Spaces.

### 2.1 Drop-in embed for Spaces posts

- A new `<JourneyMediaEmbed lotCode="24-031" kind="loop" />` React block:
  - `kind: "poster" | "loop_webm" | "loop_mp4" | "share_link"`.
  - Lazy-loads the asset from `/og/lot/:code.svg` or from signed storage URLs when the creator has uploaded a custom render.
  - Shows a small AUCTUM-verified chip in the corner so readers can tell the clip is chain-backed.
- The Spaces composer adds an "INSERT JOURNEY BRIEF" button that opens a lot picker, chooses the media kind, and inserts the block.
- The block's JSON shape is part of the Spaces post schema so it survives edits, re-renders, and archival.

### 2.2 Drop-in overlay for live podcasts

- A broadcaster surface at `/app/studio/live/:sessionId` that runs on the creator's phone or laptop:
  - Grabs the live camera/mic (existing `getUserMedia` path).
  - Composites the Journey Loop or the poster on top of the video in a small picture-in-picture slot (configurable corner + size).
  - Supports a lower-third **overlay textbox** the creator types into during the stream, with a brand preset the organization can pin (color, font weight, AUCTUM chip on/off).
  - Outputs a `MediaStream` the existing stream path (WebRTC relay, HLS, or the ThunderPhone Talk Link on voice-only episodes) can send.

### 2.3 Creator overlay + graphics library

A small, curated library the creator picks from — no infinite-scroll marketplace, keeps it curated:

- **Text overlays**: headline, lower third, ticker, big quote, end card. Each is a token-driven SVG the renderer rasterizes on the fly.
- **Graphical addons**: region badge, species dot, cup score ribbon (a 1-second reveal), "verified origin" seal, harvest window chip, EUDR-ready chip. Addons are pure React components so they stay consistent across the share page, the poster and the live overlay.
- **Greenscreens (mobile-ready)**: a chroma-key path using `VideoFrame` + WebCodecs on modern mobile browsers (Chrome 94+, Safari 16.4+). When WebCodecs is missing, fall back to a canvas-based per-pixel filter (slower, still works at 720p). Ship with three studio backdrops (AUCTUM studio, farm at harvest, warehouse floor) as WebP loops, loaded lazily. Budget for the chroma-key path: one video-encoder worker, one audio track pass-through. No SharedArrayBuffer, no COOP/COEP — same rule as Phase 3C's MP4 choice.
- **Simple edits**: trim, split, cut, per-clip volume, crossfade. Implemented with WebCodecs `VideoEncoder` + `AudioEncoder` + `mp4-muxer` (already on the platform after Phase 3C). Explicitly NOT a full Premiere — one track of video, one track of audio, one overlay.

### 2.4 Automated posting calendar

- A `/app/studio/calendar` surface with month / week / day views.
- Each creator can pre-make a post or a podcast episode, attach assets, set a publish time, and a channel mix (Spaces, Podcasts, optional external syndication hooks later).
- Storage for pre-made assets goes in the Creator bucket (see §4.1).
- A deterministic scheduler in the Worker fires due posts once a minute (no LLM in the critical path).

### 2.5 Creator dashboard

- A `/app/studio/creator` surface that shows, per lot and per post:
  - Impressions, unique viewers, watch-through on video (by quartile), taps on the share link, region breakdown of viewers.
  - Reactions, comments, follows earned in the window.
  - Revenue attribution when a post leads to a lot purchase (attribution window set per creator, default 30 days; zero-PII — only lot ids and anonymized session ids cross the boundary).
- The analytics pipeline uses the existing event stream (insert-only, per House Rule #3). New views added as Supabase materialized views, refreshed on the minute.

---

## 3. Influencer tier on top

A paid "Creator Pro" tier for influencers / educators / industry voices. What it unlocks on top of the free creator module:

- Longer Journey Loops (up to 60 s) and custom aspect ratios (9:16 for Reels/Shorts, 1:1 for grid posts).
- Custom studio backdrops they upload themselves (subject to the same PII scan + watermarking we already run on Profile media).
- Access to the live overlay compositor (§2.2).
- Higher storage quota (§4.1) and higher scheduled-post quota.
- Vanity share URL (e.g. `/share/lot/24-031?by=<handle>`).
- Access to aggregate audience metrics (origin, device class, retention curve — never individual viewer PII).

---

## 4. Backend uplift needed

### 4.1 Storage

- **Creator bucket** per organization: presigned uploads for pre-made assets, signed download URLs for the embed. Default 1 GB per Creator Pro seat, billed overage at cost + margin (exact number set in §5.4).
- **Journey render cache**: SVG and MP4 outputs written once by the Worker, served from Cloudflare KV for small assets and R2 for video. MP4 loops are ~2–6 MB each, so even at 10k lots the total cache sits under 60 GB.
- **Chain-audit bucket**: every published post snapshots the {lot_code, render_hash, asset_url, utc_published} and writes one append-only audit row, per House Rule #3. No deletes, ever.

### 4.2 Database

New insert-only Supabase tables, each with `tenant_id` RLS per House Rule, each with a matching rollback script:

- `studio_asset` — one row per uploaded creator asset (id, sha256, content_type, bytes, creator_id, uploaded_at).
- `studio_post` — one row per scheduled / published post (id, creator_id, lot_ids[], body, asset_ids[], scheduled_for, published_at, channels[]).
- `studio_post_view` — the insert-only view / interaction stream used by §2.5 metrics.
- `studio_live_session` — one row per live session (id, creator_id, started_at, ended_at, stream_sha256_root).
- `studio_subscription` — one row per tier assignment, superseded on change per House Rule #3.

### 4.3 Compute

- Live chroma-key runs entirely on the creator's device. Nothing server-side.
- Scheduled-post firing is a Worker cron every minute.
- MP4 rendering stays client-side for the creator. The Worker does not transcode video.
- Analytics rollups run as Supabase materialized views on a 60-second schedule.

### 4.4 PII and zero-PII contract

- Viewer identity is hashed + salted per creator, per 24 h window. The raw identity never leaves the Supabase edge function.
- No creator ever gets a list of individual viewers.
- Live-stream audio/video stays end-to-end on the WebRTC/HLS path; the platform does not record unless the creator explicitly opts in to record that session, and opt-in records go into the creator's own storage bucket.
- Every model call (auto-caption suggestions, content-safety screen) continues to route through `services/relay` (Sovereign Shield) per House Rule #7.

---

## 5. Tiered subscriptions — draft, for review

All money per month, USD, paid annually or monthly, prices HERE are placeholders to be validated. House Rule #1: money as decimal strings at the API layer, `numeric(14,4)` in SQL.

### 5.1 Consumer personas

| Tier | Price | What it's for | Headlines |
| --- | --- | --- | --- |
| **Consumer — Free** | $0 | Anyone who wants to scan a lot, read its provenance, follow creators. | /scan, feed, public posts, follow up to 25 creators. |
| **Consumer — Steward** | $4 | Lot subscribers, home-roasters. | Unlimited follows, per-origin harvest alerts, saved lot notes, no ads. |

### 5.2 Trade personas

| Tier | Price | What it's for | Headlines |
| --- | --- | --- | --- |
| **Roaster — Starter** | $29 | Small specialty roaster, single location. | 1 Desk seat, 25 active lots, base Steward tools, standard support. |
| **Roaster — Studio** | $99 | Growing shop, 2–5 staff. | 5 Desk seats, 250 active lots, Marketing Studio Pro (§2), 10 GB creator storage. |
| **Roaster — Atelier** | $299 | Multi-location, wholesale. | 15 seats, 1000 active lots, full Creator Pro (§3), 50 GB storage, SSO, sandbox. |
| **Shop — Storefront** | $49 | Retail café with a POS integration. | Menu sync, transparency microsite at `/shop/<slug>`, 5 GB storage. |

### 5.3 Supply personas

| Tier | Price | What it's for | Headlines |
| --- | --- | --- | --- |
| **Farmer — Free** | $0 | Every origin. The platform never charges the people at origin. | Collector Desk, outbound sync, device-vault storage, 100 % payout transparency. |
| **Collector — Operator** | $15 | Collectors running routes for multiple farmers. | Route planning, ±0.5 % container tolerance calc, bulk evidence upload. |

### 5.4 Creator personas

| Tier | Price | What it's for | Headlines |
| --- | --- | --- | --- |
| **Creator — Free** | $0 | Any roaster / shop on paid tier gets one free creator seat. | Journey Poster, Journey Loop WebM/MP4, 1 GB storage, 5 scheduled posts / month. |
| **Creator — Pro** | $39 | Influencers, educators, industry voices. | §3 in full. 25 GB storage, 100 scheduled posts / month, live overlay compositor, vanity share URL. |
| **Creator — Studio** | $129 | Teams (publication, roaster collective, trade body). | 5 Pro seats, 200 GB shared storage, white-label overlay brand preset, API access. |

### 5.5 Desk seats + enterprise

- **Steward Desk** (Door 06): billing stays off until M4 (1 April 2027) per AGENTS.md §5. When it opens, price lives in the Roaster tier table above; there is no separate Steward subscription.
- **Enterprise**: custom; includes dedicated Relay quota for model calls, private connector endpoints, and a named security contact. Starts at $2,400 / month.

### 5.6 Overage and metering

- Creator storage beyond the tier allowance: $0.02 / GB-month (passes Cloudflare R2 + margin).
- Scheduled posts beyond the tier allowance: $0.10 / post.
- Journey Loop rendering: free (runs on the creator's device).
- Relay model calls: metered per model at pass-through cost + 15 %, with a per-tier monthly included pool. Any call beyond that pool blocks with an actionable remedy ("Add Relay credits" button), never silent-upgrades or drops.

### 5.7 Billing rules (House Rules observed)

- Everything stored as decimal strings at the API boundary, `numeric(14,4)` in SQL (House Rule #1).
- Every billing state transition is insert-only with a `supersedes` pointer (House Rule #3).
- A blocked payment returns `{code, reason, remedy}` (House Rule #4): e.g. `code: CARD_DECLINED_INSUFFICIENT_FUNDS`, `reason: "Your card was declined for insufficient funds."`, `remedy: "Update the card in Settings → Billing, then click Retry."`.
- Price changes that require a human sign-off ($3.00/lb floor, Market + 15 % 70–79 track, 80/20 upside split, moisture bands, ±0.5 % container tolerance) are NOT changed here. AGENTS.md §5 still requires a person's go-ahead.
- Billing stays disabled until **M4: 1 April 2027**. Until then, paid tiers are visible only as a "coming soon" card.

---

## 6. AUCTUM Floor — the warehouse app

A new Android app paired with the AUCTUM warehouse surfaces (`apps/desk` / Door 06 warehouse modules, `packages/domain/src/warehouse*.ts`).

### 6.1 What it is

The on-the-floor companion to the Steward Desk's warehouse views. Runs on a rugged Android phone or a tablet mounted to a forklift. Uses the existing camera, barcode and NFC paths from the user's existing Android variants on GitHub.

### 6.2 Scope for v1

- **Cycle-count scan**: scan a lot / container barcode → the app shows its Steward Desk card (origin, species, harvest window, cup score, last packet) and asks the operator to confirm the pallet count. Writes to `warehouseCycleCount` evidence with the operator's user-id + device-id (not the pallet's location).
- **Release-clock check**: scan a container → the app shows its release-clock SLI (from `packages/domain/src/warehouseReleaseSli.ts`), flagging any container past its SLI window with `{code: SLI_OVERDUE, reason, remedy}`.
- **Climate snapshot**: if the warehouse has sensors, scan the zone → the app pulls the last hour of climate (from `warehouseClimate`) and draws a small sparkline. No sensors = "no readings in the last hour" blocked-state message.
- **Outbound sync**: the app queues every write to the device vault first, per the existing Collector Desk pattern, and syncs when network is present. Never loses an evidence row.

### 6.3 Reuse from existing Android work

- The user has multiple Android variants on GitHub (CollectorDesk mobile, field apps). The Floor app starts from the best-maintained of those:
  - Reuse the outbound-sync queue and device-vault modules whole.
  - Reuse the barcode + NFC reader path.
  - Reuse the chain-proof uploader.
- New code needed: the warehouse-specific screens (cycle-count, release-clock, climate), the zone/pallet scanner wiring, and the Steward-Desk card renderer.

### 6.4 Rollout

- Ship as an unlisted APK first to the warehouse partner pilots, per AGENTS.md § Mobile/Field Engineer ownership (the existing Mobile engineer owns `apps/field` and outbound sync; this app sits in the same slot).
- No Play Store listing until the Steward Desk warehouse modules are out of pilot.

---

## 7. What lands first (sprint suggestion)

Sprint 5A:
1. `<JourneyMediaEmbed>` React block + Spaces composer button.
2. `studio_asset` + `studio_post` tables, RLS + rollback.
3. Calendar surface at `/app/studio/calendar`, no scheduler yet.

Sprint 5B:
4. Scheduler Worker cron (every minute) + the creator dashboard at `/app/studio/creator`.
5. Billing surfaces in the Settings panel, disabled (coming soon); tier definitions exposed as read-only API.

Sprint 5C:
6. Live overlay compositor at `/app/studio/live`.
7. Chroma-key + studio backdrops library.
8. AUCTUM Floor v1 scaffold from the best-fit Android variant.

Sprint 5D:
9. Billing live (gated to M4: 1 April 2027).
10. Creator Pro tier goes live.
11. Floor v1 to first warehouse partner.

---

## 8. Reminders to surface

- **AUCTUM Floor app** — build it from the Android variants already on the user's GitHub. v1 scope in §6.2 above.
- **Billing stays dark until 1 April 2027** (AGENTS.md § 5). The Settings surface can carry the tier cards as "coming soon" before that date.
- **Every price in §5 is placeholder** until the user signs off. Same for storage allowances and overage rates.
- **Zero-PII contract** (House Rule #7) applies to every Creator Studio surface — viewer identity is hashed, farmer names never cross the Door, and every model call stays on `services/relay`.
