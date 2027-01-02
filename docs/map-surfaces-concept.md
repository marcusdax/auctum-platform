# Map Surfaces Concept — Phase 2 and Beyond

**Status:** Concept, not built. Written 2027-01-02.
**Owner surface:** `src/components/map/*`, `src/components/oss/MarketingStudioPro.tsx`
**Ships after:** PR #188 (control-tower wiring) and PR #189 (compact strip silhouette + animated vessel)

---

## 1. What is already shipped

| Surface | State | File |
| :--- | :--- | :--- |
| Full variant OSM base map | MapLibre + OpenFreeMap positron; route, waypoints, vessel, control-tower halos | `LotJourneyPathMap.tsx` (JourneyOsmBaseMap) |
| Archival SVG fallback | Continental silhouettes, dashed corridor, port-event halos, when WebGL unavailable | `LotJourneyPathMap.tsx` (JourneyArchivalBaseMap) |
| Compact strip (Market, AppHome, Profile, Story cards) | Water gradient + procedural continental silhouette + animated vessel slide + pulse rings; zero GL cost per card | `LotJourneyPathMap.tsx` (JourneyCompactStrip) |
| Origin popout (`LocationLink` → `MapDrawer`) | MapLibre + OpenFreeMap liberty, clustered member pins, verified-origin gold ring, AIS vessel overlay | `Location.tsx`, `MapView.tsx` |
| Control-tower → journey map pipe | `controlTowerAlerts` + `controlTowerPortArrivals` adapted to journey waypoints, no PII | `controlTowerOverlays.ts`, `journeyOverlays.types.ts` |

---

## 2. Concept queue

### 2.1 Lazy hover OSM on the compact strip — Phase 2 (next PR)

**Problem.** The compact strip's default backdrop is a procedural silhouette — beautiful, but not *actual* OpenStreetMap tiles. Users who hover want the real thing.

**Approach.**
- On `onMouseEnter` / `onFocus` of a `JourneyCompactStrip`, position-absolute a tiny MapLibre GL canvas over the SVG for that one card.
- Module-level active-context counter with a budget of 4. If over budget, skip (leave the SVG up).
- Release the GL context on `onMouseLeave` / `onBlur` after a 400 ms grace period so rapid hover-unhover doesn't thrash.
- Reuse `JourneyOsmBaseMap` with a new `compact` layout profile (smaller padding, hidden labels, no attribution text at this scale but a link-on-tap disclosure).

**Why it's safe.** The Market grid can show ~6 cards at once; at budget = 4 the browser's WebGL context limit (usually 16) is never close. Cards below the fold never initialize.

### 2.2 Globe view with animated briefs — Phase 3

**Problem.** The Market, Flavor Foundry, and Story pages currently show many lots flat in a grid. There's no surface that reads "this is a global marketplace of verified origin" at a glance.

**Approach.**
- New component `LotJourneyGlobe` — WebGL orthographic globe using MapLibre's `projection: "globe"` (or Three.js if we want richer parallax) centred on the roastery vault.
- **Animated briefs**: as the camera rotates to each origin on a slow 30 s carousel, a short text brief (farmer name redacted per House Rule #7 — region only, species, cup score, harvest window) scrambles in using the `text-scramble` motion pattern from AnimatedWebs; a lit arc traces origin → port → vault; the next brief scrambles in as the camera eases to the next origin.
- **Zero-PII contract**: briefs only show province-level coordinates (no raw farm GPS), species, harvest window, and verified badges — every field already public on the lot card.
- **Reduced motion**: swap the carousel for a static grid of the six regions with manual navigation arrows.

**Marketing use.** Drop into the top of Story and the public landing page. Record a 12-second loop for the Marketing Studio Pro asset library (see §2.4).

### 2.3 New map kinds — Phase 3+

| Map kind | What it shows | Where it lives |
| :--- | :--- | :--- |
| **Harvest-moment timeline** | A horizontal time-axis map where each origin pulses during its harvest window; scrub the axis to see which origins are in-season on a given date | New `HarvestTimelineMap` in Market / Flavor Foundry |
| **Varietal density heatmap** | OSM base with a heat layer weighted by verified lots per varietal (Bourbon, Geisha, Sidra, Liberica, Fine Robusta…) | New tab in `/app/map` |
| **Cupping-score ribbon world map** | OSM base with a ribbon whose opacity tracks score tier (80–82, 83–85, 86+); hover a ribbon to see the lots in that band | Flavor Foundry landing |
| **EUDR due-diligence map** | OSM base + plot-boundary polygons for EUDR lots, colored by DDS status (`FILED`, `PENDING`, `REJECTED`, `WITHDRAWN`) | Desk/Steward EUDR workspace |

All inherit `JourneyOsmBaseMap`'s zero-PII discipline: no farmer names, no raw coordinates beyond what the origin pin already publishes.

### 2.4 Marketing Studio Pro lift — Phase 3

**Problem.** Marketing Studio Pro already drafts social posts and brand assets but has no first-class "journey poster" output, even though the journey strip is the most-viewed element on the platform.

**Approach.** Add three asset types to `MarketingStudioPro.tsx`:

1. **Journey Poster (SVG + PNG)** — landed. Portrait 800×1000 print-ready asset in the new "Journey Poster" module. Pure SVG renderer at `src/components/marketing/JourneyPoster.tsx`; Studio tab at `src/components/oss/JourneyPosterTab.tsx` with lot picker, live preview, SVG download, 2× PNG download via canvas `toBlob`, and "Copy share link" button. QR code back to the public share URL.
2. **Journey Loop (WebM + MP4)** — both landed. WebM: 6-second 800×1000 loop recorded client-side with `MediaRecorder` + `canvas.captureStream()` in Phase 3B. MP4: same loop re-encoded via the WebCodecs `VideoEncoder` API + `mp4-muxer` package in Phase 3C — no ffmpeg.wasm (which would have cost ~31 MB and required cross-origin isolation, breaking third-party iframes like the Google Maps guide and ThunderPhone Talk Links), no SharedArrayBuffer. The browser encodes H.264 natively; `mp4-muxer` writes the MP4 container for ~40 KB added to the bundle. Chrome 94+, Safari 16.4+, Firefox 130+; older browsers get a plain-language blocked-state message and still have the WebM download.
3. **Per-lot shareable page with OG preview** — landed. `/share/lot/:code` is a public (no member gate) route with the poster as hero, a plain-language narrative of the journey, a chain-note panel, and a link through to the globe. Title and full `og:`/`twitter:` meta (including `og:image`) are set at render time.
4. **Server-side OG image** — landed in Phase 3B. `/og/lot/:code.svg` is served by the Cloudflare Worker with `Content-Type: image/svg+xml` and a 1 h / 1 d cache. The Worker calls the same `buildJourneyPosterSvg()` pure function that tests cover, with a whitelisted meta object that never reads the lot's producer column. Published date is fixed to the request's UTC day so cache entries stay stable.

**Zero-PII contract.** Both the React poster renderer and the pure SVG string builder take only a pre-resolved journey plus a whitelisted meta object (region, species, process, altitude, harvest, cup score, QR). They never read the lot record's producer column or any farmer displayName/phone/wallet/raw-farm-GPS field. `scripts/journeyPoster.test.ts` and `scripts/journeyPosterSvg.test.ts` enforce that statically AND against every demo lot's rendered output; the Marketing Studio Pro tab and the Worker's OG route match.

### 2.5 Origin popout — add journey strip to pin card

**Problem.** `PinCard` in `Location.tsx` shows the persona, place, verification, and lot list, but **not** the journey. Users who tap an origin on the drawer don't see how its coffee is traveling right now.

**Approach.** Under the lot list in `PinCard`, render a single `<LotJourneyPathMap lotCode={pin.lots[0].id} variant="compact" />`. One extra draw call, reuses all the machinery from §1.

---

## 3. What each Phase delivers to the user

**Phase 2 (one PR).**
- Hover any lot card on Market → the strip swaps to live OpenStreetMap tiles for that card.
- Journey strip appears in the origin popout pin card.

**Phase 3 (larger, probably a Sprint.)**
- `/app/globe` — the animated-brief globe (landed).
- Marketing Studio Pro "Journey Poster" module — SVG + PNG export, QR to share page (landed).
- `/share/lot/:code` — public provenance page with poster hero + full `og:`/`twitter:` meta (landed).
- Journey Loop WebM — client-side MediaRecorder loop (landed in 3B).
- Server-rendered OG image at `/og/lot/:code.svg` — Cloudflare Worker route (landed in 3B).
- `/app/harvest` — harvest-moment timeline map with month scrubber, grouped by region, colored by species (landed in 3C).
- Journey Loop MP4 — WebCodecs `VideoEncoder` + `mp4-muxer` (landed in 3C, ~40 KB added, no COOP/COEP required).

**Phase 4 (landed).**
- `/app/varietals` — species × region varietal heatmap, cupping ribbon (sortable by region / high→low / low→high), and an EUDR Art. 9 region-aggregate panel (plot counts, total ha, deforestation-free %, geometry-valid %). All three read only the public Lot columns; the EUDR panel shows no individual plot coordinates or farmer codes — plot-level work stays behind the Steward Desk.

**Phase 5 (next — concept).**
- See `docs/phase-5-creator-toolkit-concept.md`: Creator Studio inside Marketing Studio Pro (Spaces / live-podcast embed, overlay textbox, graphics library, mobile greenscreen, simple edits, posting calendar, creator dashboard), tiered subscriptions across every persona, AUCTUM Floor Android app built from the existing Android variants.

---

## 4. House-rule checklist (AGENTS.md)

- **#7 Zero-PII**: every new surface redacts farmer name, phone, ID, wallet, and raw farm GPS. Only fields already on the public lot card and verified-origin pin ever cross the wire.
- **#8 Deterministic rules decide**: models never drive a Ship/Hold verdict from a map interaction; the globe and heatmap purely render domain outputs.
- **#9 Brand**: uppercase `AUCTUM`, American English, no hype; the globe's brief copy ships under the same copy review as the cards.
- **§5 Stop and ask**: no live outbound messages, no production writes, no billing, no floor/split/tolerance changes from any of these surfaces.
