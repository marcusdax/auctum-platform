# AUCTUM Platform — Key Rotation, Device Revocation & On-Call Runbook

## 1. Scope & Objectives
- **Key Rotation Cadence**: Quarterly (90 days) scheduled rotation for Field Handset Ed25519 + ML-DSA-87 signing keys, plus immediate rotation on suspected device loss or compromise.
- **Passkey Enforcement**: Importer's Desk reviewers authorizing Tier 2 / Tier 3 exception dispositions or TRACES-NT filings perform a WebAuthn passkey step-up (`POST /v1/auth/passkey/options`).
- **Tenancy Guarantee**: Every endpoint scopes queries by `tenant_id` (`app.tenant_id` PostgreSQL RLS).

---

## 2. Emergency Device Revocation & Key Rotation SOP
1. **Confirm Incident**: Verify `deviceId` and suspect `merkleRoot` packet timestamps in the Exception Queue or `/v1/outbox`.
2. **Execute Atomic Rotation (`POST /v1/admin/keys/rotate`)**:
   - Provide `deviceId`, `reason: "suspected_compromise"`, `newPublicKeyEd25519`, and `confirmOperatorReview: true`.
   - The Desk API:
     - Issues a rotated sub-device identity (or updates active key slot), marks compromised key metadata revoked,
     - Appends an immutable `key_rotation_event` leaf hash into `auditLog` and `outbox` (`security.key_rotated.v1`),
     - Immediately rejects any packet signed by the retired/revoked Ed25519 key with HTTP `422 REVOKED_DEVICE` or `INVALID_SIGNATURE`.
3. **Field Re-Pairing**:
   - Issue a fresh 15-minute single-use code via `POST /v1/pairing-codes`.
   - Field officer scans the code on a clean handset (`POST /v1/devices/pair`).

---

## 3. Segregated Exception Escalation (Tiers 1–3)
| Tier | Trigger Examples | Default Gate Effect | Mandatory Resolution Requirement |
| :--- | :--- | :--- | :--- |
| **Tier 1** | Minor doc delta, SLA > 7d alert | `OPEN` (48h cure) | Independent reviewer + reason & remedy (`>= 8` chars) |
| **Tier 2** | Moisture > 12.5%, collector split > 20%, weight delta > 0.5% | `BLIND_PANEL_REQUIRED` | Independent reviewer + blind 350g/60kg retained sample pull (`BLIND-*`) |
| **Tier 3** | Boundary overlap fraud, seal mismatch, deforestation conflict | `QUARANTINE_HOLD` | Mandatory lot freeze + blind panel clearance before `RELEASE` |

- **Self-Review Prohibition**: Both API logic (`evaluateExceptionDisposition`) and SQL constraint (`chk_segregated_reviewer`) reject any close/dispose call where `reviewerActorId === detectedByActorId` (`422 SEGREGATED_REVIEWER_REQUIRED`).
- **Adaptive Supplier Scorecard**: 1 Tier-3 or 2+ Tier-2 events escalate supplier sampling from `10%` to `100% hold-for-panel`.

---

## 4. Backup, Restore Rehearsal & On-Call Severity Matrix
- **PostgreSQL 16 (`0001` + `0002`)**: Nightly automated snapshot + 7-day PITR WAL archive. Quarterly rehearsal verifies row counts across `packet`, `decision`, `filing`, `custody_exception`, and `payment_attest` before promoting staging snapshot.
- **SEV-1 (Cross-Tenant Leak / Broken Merkle Root / TRACES Outage)**: Page Platform Lead within 5 min; pause outbound TRACES-NT queue; verify RLS `current_setting('app.tenant_id', true)` on all DB pools.
- **SEV-2 (10x Ingest Spike / Pub/Sub Outbox Lag > 60s)**: Scale `services/ingest` Cloud Run concurrency; replay idempotent outbox batches (`Idempotency-Key === merkleRoot`).
