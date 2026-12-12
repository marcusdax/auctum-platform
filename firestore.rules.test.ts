/**
 * Security Rules Audit Suite Specification (Dirty Dozen Coverage)
 * Verifies AUCTUM.COFFEE Firestore rules invariants against unauthorized access,
 * schema pollution, timestamp forgery, below-floor pricing, and WORM tampering.
 */
export const FIRESTORE_RULES_AUDIT_CASES = [
  { id: "DD-01", path: "users/uid-1", op: "get", auth: null, expected: "DENY", reason: "Unauthenticated profile read" },
  { id: "DD-02", path: "users/uid-2/outbox/m1", op: "create", auth: "uid-1", expected: "DENY", reason: "Cross-tenant outbox write" },
  { id: "DD-03", path: "users/uid-1", op: "create", auth: "uid-1", payload: { isAdmin: true }, expected: "DENY", reason: "Undeclared field injection blocked by keys().hasOnly" },
  { id: "DD-04", path: "users/uid-1/custody/c1", op: "delete", auth: "uid-1", expected: "DENY", reason: "WORM custody entries are append-only" },
  { id: "DD-05", path: "sharedLots/LOT-01", op: "create", auth: "uid-1", payload: { pricePerLbUsd: 1.95 }, expected: "DENY", reason: "Below $3.00/lb True Price Floor" },
  { id: "DD-06", path: "sharedLots/LOT-01", op: "get", auth: null, expected: "ALLOW", reason: "Zero-login consumer QR provenance read" },
  { id: "DD-07", path: "secrets/api_keys", op: "get", auth: "uid-1", expected: "DENY", reason: "Default-deny catch-all" },
  { id: "DD-08", path: "users/uid-1/intakes/i1", op: "update", auth: "uid-1", expected: "DENY", reason: "Intakes are WORM insert-only" },
  { id: "DD-09", path: "users/uid-1/payments/p1", op: "create", auth: "uid-1", payload: { paidUsd: 5.7 }, expected: "DENY", reason: "Payment attestation requires 4-decimal string format" },
  { id: "DD-10", path: "users/uid-1/containers/c1", op: "update", auth: "uid-1", existingStatus: "submitted", expected: "DENY", reason: "Terminal container submission lock for non-admin" },
  { id: "DD-11", path: "users/uid-1/audits/a1", op: "create", auth: "uid-1", emailVerified: false, expected: "DENY", reason: "Unverified email blocked on ledger write" },
  { id: "DD-12", path: "users/uid-1/containers/c1", op: "create", auth: "uid-1", payload: { scaleGrams: 18000.5 }, expected: "DENY", reason: "Container scale weights must be integer grams" },
] as const;
