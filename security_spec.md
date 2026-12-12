# AUCTUM.COFFEE Firestore Security Specification

## 1. Access Control Matrix
- `users/{userId}`: Owner read/write only (`request.auth.uid == userId`), admin read via verified admin email (`wtpcollectivenexus@gmail.com`). No user-level listing of other accounts.
- `users/{userId}/outbox/{mutationId}`: Owner read/create/update/delete only; immutable `id`, `uid`, `createdAt`.
- `users/{userId}/custody/{entryId}`: Owner read/create only (WORM append-only custody ledger; updates and deletes denied to prevent tampering).
- `users/{userId}/exceptions/{exceptionId}`: Verified owner create/update only; disposition updates enforce `reviewedByActorId != detectedByActorId` (segregation of duties), `updatedAt == request.time`, and WORM delete lock.
- `users/{userId}/retainedSamples/{sampleId}`: Verified owner append-only cold-chain blind arbitration sample pulls (`sampleWeightG` integer grams, `^BLIND-` code); updates and deletes denied.
- `sharedLots/{lotId}`: Public zero-login `get` and bounded `list` (`limit <= 50`) for consumer QR provenance scans; authenticated owner `create`/`update` only with `$3.00/lb` True Price Floor enforced (`pricePerLbUsd >= 3.0`).
- `/{document=**}`: Default-deny catch-all (`allow read, write: if false`).

## 2. Invariants & Validation Rules
- Every document ID verified with `isValidId(id)` (`^[a-zA-Z0-9_-]{1,128}$`).
- `keys().hasOnly([...])` strictly bounds allowed keys on every create and update.
- `affectedKeys().hasOnly([...])` locks immutable identity/timestamp fields on update.
- `createdAt == request.time` and `updatedAt == request.time` prevent forged client timestamps.
- `pricePerLbUsd >= 3.0` enforces AUCTUM's non-negotiable True Price Floor on `sharedLots`.
- `reviewedByActorId != detectedByActorId` prevents self-approval of custody exceptions.
- No `get()` or `exists()` inside `allow list`.

## 3. Dirty Dozen Negative Attack Vectors
1. Unauthenticated read/write to `users/{uid}` -> DENIED.
2. Cross-tenant write to `users/{otherUid}/outbox/{id}` -> DENIED.
3. Unverified email claiming admin email -> DENIED (`email_verified == true` required).
4. Oversized string payload (> 4096 chars) in `payloadJson` -> DENIED.
5. Forged historical `createdAt` timestamp -> DENIED (`createdAt == request.time`).
6. Mutation of immutable `uid` or `ownerUid` during update -> DENIED.
7. Extra undeclared field (`isAdmin: true`) injected on user profile -> DENIED (`keys().hasOnly`).
8. Below-floor coffee price (`pricePerLbUsd: 1.85`) on `sharedLots` -> DENIED (`>= 3.0`).
9. Tampering/deleting an existing WORM custody record in `users/{uid}/custody/{id}` -> DENIED.
10. Unbounded collection scan on `sharedLots` without `limit <= 50` -> DENIED.
11. Path traversal / malformed document ID (`../admin`) -> DENIED (`isValidId`).
12. Accessing arbitrary unmodeled collection `secrets/keys` -> DENIED by default-deny catch-all.
