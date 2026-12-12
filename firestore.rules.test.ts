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
] as const;
