# ADR 0005 — Monorepo Two-Door Architecture & Tenant Vault Isolation

- **Status**: Accepted
- **Date**: 2026-12-11
- **Context**: `auctum-platform` pairs **AUCTUM Field** (`apps/field`) at origin in Vietnam with **AUCTUM Importer's Desk** (`apps/desk` / Door 06) in EU/US corridors. Origin personal data is governed by Vietnam Decree 13/2023 and Law 91, while EU importers require EUDR (Regulation 2023/1115 and amendment 2025/2650) five-year traceability without cross-tenant commercial leakage.
- **Decision**:
  1. Keep one pnpm/npm workspace containing `apps/field`, `apps/desk`, shared deterministic packages (`packages/chain`, `packages/domain`, `packages/contracts`, `packages/tokens`), `tools/filing-pack`, and isolated backend services (`services/ingest`, `services/desk-api`, `services/relay`, `services/vision`, `services/eo`, `services/forecast`, `services/assistant`).
  2. Never share database tables directly between Origin and Desk. Field writes sealed packets to Origin (Firestore / Room) with `Idempotency-Key = merkle_root`. `services/ingest` verifies hashes, device signatures, and register overlaps, then emits versioned domain events via a transactional `outbox` table to Google Pub/Sub.
  3. `services/desk-api` builds the PostgreSQL 16 Tenant Vault solely from verified events and enforces `ENABLE ROW LEVEL SECURITY` scoped by `current_setting('app.tenant_id', true)::uuid` on every tenant table.
- **Consequences**: Identical chain verification runs offline on phones and online at ingest; importers keep private margin and buyer books strictly isolated (Ring 3) while buyers verify zero-PII Proof Links (`/p/:proofId`).
