# Warehouse Desk — Phase 2/3 Plan (reconciled with remote)

**Date:** January 1, 2027 · **Branch:** `feat/warehouse-desk-phase2` (off `feat/warehouse-premier-group-buy` @ `8b358d7`)
**Sits on top of:** [business-engine.md](business-engine.md) · [platform-engine.md](platform-engine.md) · [protocol-transparency.md](protocol-transparency.md)

---

## 0. Reconciled state

The remote `feat/warehouse-premier-group-buy` branch was already ahead of the local non-git checkout. This branch adopts it as canonical. What it already contains (verified on clone):

| Layer | State |
|---|---|
| Evidence core | `packages/evidence/*` (SHA-256, RFC 6962, Value Receipt, trust stack, X12 944/945, EPCIS/VC) |
| Domain engines | `warehouseDesk.ts` (6 engines), `warehousePartner.ts`, `caTax2027.ts`, `warehouseClimate.ts` (`auditBayClimateAndStratification`), `sampleCustody.ts` (`reconcileSampleCustody`) |
| Migrations | `20270101000000_warehouse_partner_opt_in` · `20270102000000_warehouse_desk_access` · `20270103000000_partner_bridge` (+ rollbacks in `supabase/migrations/rollbacks/`) |
| UI | `src/pages/WarehouseDesk.tsx` + 6 panels (`ReleaseDesk`, `ContainerReceiving`, `StorageRecord`, `TailAndWave`, `SplitPackQueue`, `WarehouseAudit`) + `WarehouseFixModal` + `WarehouseCommercialOverview`; `useHardwareScanner`, `useFloorVoiceNote` |
| Audit gaps | #1–#5 closed (incl. `open_split_pool(p_pool, p_note)` floor-check sign-off, `warehouseConcurrency.test.ts`) |
| Docs | `warehouse-premier-partner-program.md`, `california-2027-saas-playbook.md` |

**Rollback convention:** `supabase/migrations/rollbacks/*.rollback.sql` (not `supabase/rollbacks/`).

---

## 1. What remains (Phase 2 — build on this branch)

| # | Deliverable | Notes |
|---|---|---|
| 1 | ✅ `supabase/migrations/20270104000000_warehouse_operations_ledger.sql` + rollback | **Done this session** — `warehouse_release_events`, `warehouse_bay_readings`, `warehouse_sample_draws` (append-only, RLS, service-role writes) |
| 2 | `supabase/functions/partner-bridge/index.ts` + `package.json` | Implements `docs/partner-bridge/openapi.yaml` (`POST /events` JSON + X12, `POST /receipts`, `GET /receipts/:id`, public `GET /receipts/:id/proof`, `GET /export`) |
| 3 | `services/logistics_ocr/docling_adapter.py` | Paper Reader: table extraction, Sovereign Shield PII scrub, `advisory_only` |
| 4 | `src/components/warehouse/PaperReaderDrawer.tsx` | Side-by-side OCR candidates + human confirm |
| 5 | `src/pages/BrandedReleasePortal.tsx` | Co-branded read-only portal (`$1,500/mo/site` after Apr 1) |

---

## 2. Phase 3 (pilot + platform)

| # | Deliverable | Notes |
|---|---|---|
| 6 | `src/components/warehouse/PilotScorecardPanel.tsx` | Five 90-day exit gates (48h +10pts, wrong-holds <2%, zero unauthorized release, split margin ≥$30/bag, ≥2/3 importers pay in writing) |
| 7 | Superset embedded dashboards | Lane-control + partner value attribution; short-lived guest tokens, read-only roles |
| 8 | Crypto unification | `packages/chain` + field app → `@auctum/evidence` RFC 6962 tree (packet schema v2); decide `did:web:auctum.coffee` key custody |
| 9 | RF-DETR defect assistant | CC BY 4.0 Roboflow 17-class sets; dual-sided capture; human grader sign-off |

---

## 3. Additional features still open (conceptualized; unbuilt on this branch)

| Id | Feature | Lands |
|---|---|---|
| A1 | Demurrage-coupled release clock (`demurrageGuard.ts` + `measureReleaseClock`) | Phase 3 |
| A2 | Release SLI attribution ("who holds the ball" per `evaluateReleaseGate` owner) — enabled by `warehouse_release_events` | Phase 3 |
| A3 | Expiring proof links (random code issued by the database) on printed WR#/split-box labels | Phase 2 |
| A4 | Cycle-count drift ledger (attributable shrink; ties to `COUNT_MISMATCH` dual sign-off) | Phase 2 |
| A7 | Bay/rack heat-map chart (top-rack vs floor stratification) | Phase 2 |
| A8 | Paper-reader cross-document reconciliation (BOL vs WR# vs DO#) | Phase 2 |
| A9 | Outbox dead-letter + `APPLIED|DUPLICATE|RETRY|REJECTED|CONFLICT` taxonomy | Phase 3 |
| A10 | Split-margin waterfall chart (gross → labor → packaging → net) | Phase 2 |
| A11 | `DecisionNeeded` billing hold for CA repacking tax (CDTFA 435.0900) | Phase 2 |
| A12 | Floor ergonomics/a11y hardening (56 px targets, outdoor contrast, haptics) | Phase 2 |

> A5 (sample custody) and A6 (climate classifier) are already built on the branch as `reconcileSampleCustody` / `auditBayClimateAndStratification`.

---

## 4. Verification

- **Deterministic (runnable now, in-process):** `node scripts/warehouseDesk.test.ts`, `scripts/evidenceKit.test.ts`, `scripts/warehouseFloorEngines.test.ts`, `scripts/samples.test.ts`, `scripts/warehousePartner.test.ts`.
- **Requires deps/runtime:** `npm run build`, `tsc -b`, `scripts/warehouseConcurrency.test.ts` (Postgres), Supabase Edge Function deploy, migration round-trip on local Postgres.

## 5. Standing guardrails (from AGENTS.md)

Decimal-string money / integer grams · append-only with `supersedes` · every block `{code, reason, remedy}` · deterministic rules decide, models advise · zero PII across the door · billing off until Apr 1, 2027 · no lending / paid rank / holding customer funds.
