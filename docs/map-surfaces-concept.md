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

1. **Journey Poster (SVG + PNG)** — static export of `JourneyCompactStrip` at print resolution (1080×240, 2160×480) with the farmer's `producer` name, lot code, farmgate (decimal string per House Rule #1), cup score, and "VERIFIED FROM ORIGIN — AUCTUM.COFFEE" kicker. Saved as two files: `.svg` (brand ops) and `.png` (socials).
2. **Journey Loop (WebM + MP4)** — 12 s looping export of the animated strip or the globe view. Client-side MediaRecorder on an offscreen canvas. First frame is the poster.
3. **Per-lot shareable page with OG preview** — `/share/lot/:code` with the animated strip as hero, lot card body, and a server-rendered Open Graph image. Sharers post the link, the preview surfaces the journey on every chat app that unfurls OG.

**Zero-PII contract.** The poster/loop redacts the same fields as the globe brief (no farmer name in the strip — the card's `producer` already uses the cooperative/farm name; never the individual farmer). Every export passes through the same adapter discipline that the control-tower overlay uses: fields leaving the journey resolver are whitelisted, not whatever the resolver returns.

### 2.5 Origin popout — add journey strip to pin card

**Problem.** `PinCard` in `Location.tsx` shows the persona, place, verification, and lot list, but **not** the journey. Users who tap an origin on the drawer don't see how its coffee is traveling right now.

**Approach.** Under the lot list in `PinCard`, render a single `<LotJourneyPathMap lotCode={pin.lots[0].id} variant="compact" />`. One extra draw call, reuses all the machinery from §1.

---

## 3. What each Phase delivers to the user

**Phase 2 (one PR).**
- Hover any lot card on Market → the strip swaps to live OpenStreetMap tiles for that card.
- Journey strip appears in the origin popout pin card.

**Phase 3 (larger, probably a Sprint.)**
- `app/globe` (route not yet added) — the animated-brief globe.
- Harvest timeline map in Market.
- Journey Poster + Journey Loop + shareable `/share/lot/:code` in Marketing Studio Pro.

**Phase 4 (follow-on).**
- Varietal heatmap, cupping ribbon, EUDR plot map.

---

## 4. House-rule checklist (AGENTS.md)

- **#7 Zero-PII**: every new surface redacts farmer name, phone, ID, wallet, and raw farm GPS. Only fields already on the public lot card and verified-origin pin ever cross the wire.
- **#8 Deterministic rules decide**: models never drive a Ship/Hold verdict from a map interaction; the globe and heatmap purely render domain outputs.
- **#9 Brand**: uppercase `AUCTUM`, American English, no hype; the globe's brief copy ships under the same copy review as the cards.
- **§5 Stop and ask**: no live outbound messages, no production writes, no billing, no floor/split/tolerance changes from any of these surfaces.
