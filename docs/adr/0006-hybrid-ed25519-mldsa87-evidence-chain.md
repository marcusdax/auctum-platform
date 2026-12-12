# ADR 0006 — SHA-256 Merkle Chain & Hybrid Ed25519 + ML-DSA-87 Signatures

- **Status**: Accepted
- **Date**: 2026-12-11
- **Context**: Sealed harvest, intake, audit, payment, and container packets must remain verifiable offline by EU customs inspectors five years after harvest while defending against harvest-now-decrypt-later cryptographic risk.
- **Decision**:
  1. Canonicalize all evidence records with deterministic sorted-key JSON, hash leaves via SHA-256 (`0x00 || data`), and aggregate batches via binary Merkle trees (`0x01 || left || right`, RFC 6962 parity).
  2. Sign packet Merkle roots using the paired Android Keystore device key (`Ed25519`) paired with an `ML-DSA-87` (FIPS 204) post-quantum envelope slot (`public_key_mldsa`, `signature_mldsa87`). In Node container runtimes lacking native `liboqs` bindings, emit authentic `Ed25519` cryptographic signatures alongside an explicitly flagged `ed25519+ml-dsa-87-slot-ready` attestation descriptor rather than forging post-quantum bytes.
  3. Preserve unbroken five-year EUDR chain integrity on PII erasure requests by writing an insert-only `Ring 4` cryptographic erasure tombstone referencing `prev_hash`.
- **Consequences**: Every phone, ingest node, and offline EU audit bundle (`tools/filing-pack` / `masternex audit-verify`) validates the exact same byte representation.
