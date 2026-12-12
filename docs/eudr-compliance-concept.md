# EUDR compliance — conceptual architecture (draft for founder review)

Status: concept, not yet built. Grounded in the live repo (`src/lib/education/*`, `src/components/oss/PlotMap.tsx`, `src/components/oss/FarmerOps.tsx`, `src/lib/forms.ts`, `docs/voice-and-terminology.md`) rather than the pasted outside draft, which got two load-bearing facts wrong — see §0.

## 0. Corrections to the pasted draft

| Pasted draft said | What the repo actually has | Why it matters |
|---|---|---|
| Propose **Track G — EUDR Compliance & Due Diligence** | Track G already exists and ships today: **Fermentation Processing** (`src/lib/education/curriculum.track-g.ts`) | Naming collision. Call the new track **Track H**. |
| Plot geolocation is new — proposes a `plots` table with `geojson_polygon`, `point_lat/lng`, `area_hectares` from scratch | A `plots` table with exactly that shape already exists and is live: `boundary` (GeoJSON `Polygon`), `geo_lat`/`geo_lng` fallback, `polygonStats()` computing centroid + hectares, GeoJSON export (RFC 7946, WGS 84) and a farmOS JSON:API export — all in `FarmerOps.tsx` / `PlotMap.tsx`, with the map already labeling the boundary column "EUDR GEOLOCATION" | The hard part (farmer-facing plot capture, boundary math, export format) is **built**. The EUDR work is risk assessment, DDS, volume reconciliation and credentialing on top of it — not a new plot registry. |
| EUDR is framed as a brand-new content library (Track H modules G1–G8) | Buyer-facing EUDR education already exists in **Track F**: "EUDR documentation and what AUCTUM supplies" (`bodies.track-f.ts:78`) | Keep buyer literacy in Track F as today. Track H is for the people who *do* the compliance work (geolocation verification, risk assessment, DDS signing), not for buyers reading about it. |
| — | `Pricing.tsx` already lists **"EUDR officer tooling, exporter/importer consoles, enterprise compliance — not available yet"** as a named, priced-but-unbuilt tier | Confirms this is roadmap, not speculative scope creep. The founder has already told buyers it's coming. |
| — | `forms.ts` already has a GPS field on the harvest-weight form with the hint *"Optional — fixes the harvest to the plot for EUDR evidence."* | Harvest-to-plot linkage (the volume-reconciliation input) already has a capture point. |

Net effect: this is **smaller and more concrete** than the pasted draft implied. Most of the plumbing exists; the gap is risk/DDS/reconciliation plus the credentials that gate them.

## 1. The one hard constraint: farmer simplicity

Per the house voice rules (`docs/voice-and-terminology.md` §3): farmer-facing copy is *"plain, respectful, concrete; never patronizing, never jargon-first."* EUDR content is dense regulatory language (DDS, Art. 9/10/11, TRACES-NT, polygon vs. point, risk class) that cannot survive contact with that rule unmodified. So the design principle for every farmer-facing surface in this doc is:

- **The farmer never sees the acronym.** "EUDR", "DDS", "polygon", "Art. 9" appear in admin/exporter screens and in this doc — never in a farmer-facing label, hint, or error. A farmer sees "mark your plot's edges" and "your plot is ready for export," not "submit geolocation for Art. 9 compliance."
- **One screen, one decision.** The existing `PlotGeo` / plot-boundary flow in `FarmerOps.tsx` is already a single map-tap-and-save interaction. Everything new attaches to that same flow instead of opening a parallel "compliance" section the farmer has to discover.
- **The task is physical, not administrative.** "Walk the edge of your plot with your phone" or "drop a pin at the middle of your plot" — not "upload a shapefile." The existing boundary capture already supports a drawn polygon or a single point; the UI gap to close is a guided walk-the-edge mode (phone GPS trail → polygon) for farmers without a surveyed boundary, since asking a smallholder to author GeoJSON by hand is not realistic.
- **Status is a traffic light, not a form.** A farmer-facing plot card shows one of three states — *Ready*, *Needs your help* (with the one missing thing named), *Being checked* — never a table of fields. This mirrors the existing empty-state rule ("say what will appear here and who makes it appear") rather than a bare validation error.
- **Offline is not an edge case, it's the default.** Plot boundary capture must queue locally and sync when back online, idempotent on a client-generated key — consistent with how `FarmerOps.tsx` already treats farm logs. A farmer in the field has no reliable signal; the save button cannot depend on one.
- **Nothing here ever blocks the floor payment.** This repeats the one invariant from the original draft that was correct and must not be diluted: a farmer who hasn't finished plot mapping still gets paid at the $3.00/lb floor on verification. EUDR status can gate an *export shipment* later in the chain; it never gates the farmer's money.

## 2. Track H — Export Compliance (renamed from the draft's "Track G")

Audience: the collector/exporter staff and the farmer-facing field agent who help a farm finish its plot record — not buyers (Track F already covers them) and not an open credential farmers "pass" as a gate to payment.

| # | Module | Covers | Credential |
|---|---|---|---|
| H1 | Why plots matter for export | Cut-off date, why a declaration alone isn't evidence, what "simplified" vs. "full" due diligence means for Vietnam-origin lots | — (knowledge check) |
| H2 | Helping a farmer finish their plot | How to run the walk-the-edge capture with a farmer in the field; reading the three plot states; what "good enough" looks like for a point vs. a polygon | `PLOT_VERIFIER` |
| H3 | Reading a risk check | What the deforestation check actually compares (plot boundary vs. baseline imagery) and why it needs more than one data source | `RISK_REVIEWER` |
| H4 | Matching volume across buyers | Why the same harvest can't be declared in full to two buyers, and how to read a reconciliation flag | — (procedure, not a credential — matches the draft's correct call that this isn't gating work) |
| H5 | Preparing an export record | Assembling the plot, risk, and volume pieces into one shipment-ready record | `EXPORT_RECORD_SIGNER` |

Credentials are server-side gated exactly as the existing credential ladder is (`docs/credential-ladder.md` conventions: earned from the record, never bought, never bypassed client-side). None of them touch the farmer's account — they sit on collector/exporter accounts only.

## 3. Data model — additive, not a rebuild

Extend the existing `plots` table rather than replacing it. New tables cover the pieces that don't exist yet:

```sql
-- plots already has: id, owner_id, name, variety, geo_lat, geo_lng, boundary (GeoJSON)
alter table plots add column area_ha numeric(8,2);         -- from polygonStats(), stored not recomputed
alter table plots add column capture_method text;          -- 'point' | 'walked_boundary' | 'drawn_boundary'
alter table plots add column verified_by_user_id uuid;      -- must hold PLOT_VERIFIER
alter table plots add column verified_at timestamptz;

create table plot_risk_checks (
  id uuid primary key default gen_random_uuid(),
  plot_id uuid not null references plots(id),
  checked_at timestamptz not null default now(),
  datasets_used text[] not null,              -- must have >= 2 entries, enforced by check constraint
  deforestation_flagged boolean not null,
  reviewed_by_user_id uuid not null,           -- must hold RISK_REVIEWER
  evidence_ref text,
  constraint datasets_used_min_two check (array_length(datasets_used, 1) >= 2)
);

create table harvest_volume_ledger (
  id uuid primary key default gen_random_uuid(),
  plot_id uuid not null references plots(id),
  harvest_log_id uuid references farm_logs(id),   -- the existing harvest capture in FarmerOps.tsx
  buyer_party_id uuid not null,
  declared_kg numeric(10,2) not null,
  status text not null default 'pending',          -- matched | over_declared | disputed
  source_ref text
);

create table export_records (
  id uuid primary key default gen_random_uuid(),
  lot_id uuid not null,                             -- existing lot/lot_request id
  risk_check_id uuid references plot_risk_checks(id),
  volume_match boolean not null,
  signed_by_user_id uuid,                           -- must hold EXPORT_RECORD_SIGNER
  status text not null default 'draft',             -- draft | ready | blocked
  idempotency_key text unique
);
```

Doctrine kept from the draft, now tied to real columns: a risk check with fewer than two datasets is rejected at the database level (`datasets_used_min_two`), not just in application code; `export_records` is idempotent on resubmit; nothing here has a foreign key into `farm_logs` or `plots` that a farmer can write to directly — those writes go through the credentialed verifier/reviewer/signer roles.

## 4. Where this shows up in the product

| Surface | Farmer-facing? | What changes |
|---|---|---|
| `FarmerOps.tsx` plot card | Yes | Add the traffic-light status (*Ready / Needs your help / Being checked*) next to each plot. Add the guided walk-the-edge capture as a second entry point beside the existing draw-on-map / paste-GeoJSON flow. No new vocabulary. |
| Harvest-weight form (`forms.ts`) | Yes | The GPS hint already there stays; nothing new is asked of the farmer here — the volume ledger is populated from the harvest log the farmer already fills in. |
| Collector/exporter console | No | New screens for H2–H5: plot verification queue, risk review queue, export-record assembly. This is where "EUDR", "DDS", "Art. 9" language is allowed, because the audience is staff, not farmers. |
| Track F (buyer education) | No (buyer) | Unchanged — still the one place a buyer reads about what AUCTUM supplies. |
| Track H (new) | No (staff/field-agent) | As above. |

## 5. Open decisions for the founder — resolved 2026-10-28

1. **Who runs the walk-the-edge capture** — **farmer alone, with a redesigned phone flow.** No field agent / collector step. Shipped: `PlotWalk` in `src/components/oss/FarmerOps.tsx`, mounted as the first tab ("MARK YOUR PLOT") on the Plot Map tool. Since there's no agent-assisted step, the `PLOT_VERIFIER` credential and the collector verification queue (module H2 above) are **not built** — there is no one to gate yet.
2. **Risk-check data source** — **built 2026-10-29** (migration `20261231000000_deforestation_risk_check.sql`), to this section's own spec: `plot_risk_checks` (the `datasets_used_min_two` check constraint, `reviewed_by_user_id` required) and the `RISK_REVIEWER` credential (`GRANTABLE_CREDENTIALS`, admin-granted, same mechanism as `FERMENT_OPERATOR`). `submit_plot_risk_check` is the only way to write a row and checks the caller holds a current `RISK_REVIEWER` credential; the table has no insert/update policy of its own, so a forged client write is refused by RLS. The reviewer's queue (Admin → Deforestation risk review) reads two independent Global Forest Watch datasets per plot (`forest-screen` edge function — admin-key-ready on `GFW_API_KEY`, answers "not switched on" rather than fabricating a reading) for the reviewer to read before they decide; nothing writes a check automatically. The §1 three-state traffic light is restored on the farmer-facing Export Readiness tool: *Ready* (checked, no concern noted) / *Being checked* (boundary marked, no completed check yet) / *Needs your help* (no boundary) — still no acronym, no dataset name, no risk score shown to the farmer. Module H3 and the collector/exporter console itself remain **not built**; review happens from the admin console for now, by whoever an admin has granted `RISK_REVIEWER`.
3. **Lapsed `EXPORT_RECORD_SIGNER`** — **wait**, same reason: `export_records` and that credential are **coming soon**, not built.

Net effect: `plot_risk_checks` and `RISK_REVIEWER` (§3) are built, to spec, as of 2026-10-29. Track H (§2), `harvest_volume_ledger`, `export_records` and the `EXPORT_RECORD_SIGNER` credential remain deferred. The farmer-facing surface (§1) keeps its vocabulary unchanged — only the *Being checked* state is new, and it was already specified here.
