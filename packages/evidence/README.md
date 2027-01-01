# @auctum/evidence

One evidence core that any partner surface can use. Browser-safe except `./sign`.

| Module | Does | Does not |
|---|---|---|
| `merkle` | RFC 6962 root, inclusion proof, verifier. Same tree as `src/lib/merkle.ts` | Sign tree heads (see the `tree-head` function) |
| `receipt` | Value Receipt: every dollar has a payee, every saving has a baseline | Move money |
| `trustStack` | Counts a layer only when an independent party accepted it | Score quality |
| `bridge` | Reads X12 944 and 945, holds miscounts, makes replays harmless | Send releases; cover the full X12 sets |
| `exports`, `sign` | EPCIS 2.0 shape, W3C credential with an eddsa-jcs-2022 proof | Claim conformance. Neither has been run against an external suite |
| `plotDispute` | Gets a flagged plot ready for a human reviewer | Clear a plot |

Tests: `node --test scripts/evidenceKit.test.ts`. Tables: `20270103000000_partner_bridge.sql`. API draft: `docs/partner-bridge/openapi.yaml`.

## Decisions needed

1. Move `packages/chain` and the field app's `src/field/chain.ts` to this tree. New roots would differ, so it needs a packet schema version bump and an app release. Until then `verifySealedPacket` refuses repeated records.
2. Who may sign as `did:web:auctum.coffee`, and where that key lives.
