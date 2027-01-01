# AUCTUM Platform Engine

**Status:** technical companion to [business-engine.md](business-engine.md). Grounded in the live repo (`packages/chain`, `packages/domain`, `packages/contracts`, `packages/tokens`, `services/*`), the evidence-kit patch (`packages/evidence`), ADRs 0005–0008, and `AGENTS.md`.

> One sentence: **one evidence kernel, many doors — partners connect at the edges and share one core, so a second market changes settings rather than code.**

---

## 1. One kernel, many doors

The platform is deliberately shaped as a **kernel + adapters**, not a monolith with many features bolted on:

```
                    ┌──────────────────────────────────────────────┐
                    │            EVIDENCE KERNEL (shared)           │
                    │  canonical JSON → SHA-256 leaf → RFC 6962     │
                    │  Merkle → signed tree head → inclusion proof  │
                    │  Value Receipt · Trust Stack · Block (code/   │
                    │  reason/remedy) · EPCIS 2.0 · W3C VC 2.0      │
                    └───────┬──────────────────┬───────────────────┘
                            │                  │
              ┌─────────────▼───┐   ┌──────────▼──────────────┐
              │  Field (origin) │   │  Desk / Importer (EU-US) │
              │  apps/field     │   │  apps/desk · src/ web    │
              │  Origin store   │   │  Postgres Tenant Vault   │
              └─────────────────┘   └─────────────────────────┘
                            ▲                  ▲
              ┌─────────────┴──────────────────┴──────────────┐
              │  Partner Bridge: X12 944/945 · API · receipts  │
              │  Warehouse · Importer · SaaS · Market · Verifier│
              └───────────────────────────────────────────────┘
```

The same kernel that seals a harvest on a phone verifies a container in a warehouse browser and issues a receipt on the server. The Partner Bridge is a **read-only edge**: a partner sends what already happened in its own system and gets back evidence and a receipt. There is no endpoint that releases stock, moves money, or changes the partner's records.

---

## 2. The evidence core

Reference implementation lives in `packages/evidence/src/` (and, for the public log, `src/lib/merkle.ts`). House rules from `AGENTS.md`:

- **Money is `numeric(14,4)` / decimal strings** (`"3.0000"`); **weights are integer grams**. Floats are refused at seal time.
- **Append-only.** Evidence, events, and audit rows are insert-only; a correction writes a new row referencing `supersedes`.
- **Every blocked state returns `code`, `reason`, `remedy`** — a stable id, a plain sentence, and the next action.
- **Deterministic rules decide; models advise.** TypeScript/Python rule engines compute Ship/Hold, floor, and reconciliation; models only explain, OCR, forecast, or flag.

Primitives (all in the evidence kit):

| Module | Does | Does not |
|---|---|---|
| `sha256.ts` | Dependency-free FIPS 180-4 SHA-256, byte-identical to `node:crypto` | — |
| `merkle.ts` | RFC 6962 root, inclusion proof, RFC 9162 verifier, tree-size-bound | Sign tree heads |
| `receipt.ts` | Value Receipt: every dollar has a payee, every saving has a baseline | Move money |
| `trustStack.ts` | Counts a layer only when an independent party accepted it | Score quality |
| `bridge.ts` | Reads X12 944/945, holds miscounts, makes replays harmless | Send releases; full X12 sets |
| `exports.ts` | EPCIS 2.0 shape; W3C credential with `eddsa-jcs-2022` proof | Claim conformance (not yet run against external suites) |
| `plotDispute.ts` | Gets a flagged plot ready for a human reviewer | Clear a plot |
| `blocks.ts` | PII detection; overclaim detection (`guarantee`, `certified`, `EUDR-compliant`, …) | — |

### 2.1 Signing (ADR 0006)

Sealed packets use **Ed25519** device keys today, with an **ML-DSA-87 (FIPS 204)** slot as a placeholder for post-quantum hardening. In runtimes without native `liboqs`, the code emits an authentic Ed25519 signature alongside a clearly flagged `eddsa + ml-dsa-87-slot-ready` descriptor — it never forges post-quantum bytes. **Do not claim post-quantum signing is live; it is planned.** The public transparency log already verifies signatures and proofs in the visitor's browser.

### 2.2 Open formats

| Format | Role | Status |
|---|---|---|
| **GS1 EPCIS 2.0** | Interoperable event export (`receiving`/`shipping`, quantity lists) | Shaped to spec; **not** run against the GS1 conformance suite |
| **W3C Verifiable Credentials 2.0** | A signed receipt credential (`eddsa-jcs-2022` data-integrity proof) | Signed + verified in tests; **not** run against the W3C test suite |
| **C2PA** | Media authenticity signal | Treat as **one signal, not standalone proof** |
| **RFC 9162 / SCITT** | Transparency-log verifier; IETF SCITT alignment | Verifier implemented; SCITT registration not claimed |
| **GS1 Digital Link** | `/01/<GTIN>/10/<lot>` canonical URIs | Live |

The honesty rule: say **"designed to follow"** until a body's conformance suite passes — never "conformant."

---

## 3. The Partner Bridge

API contract: `docs/partner-bridge/openapi.yaml`. Data: `supabase/migrations/20261244000000_partner_bridge.sql`.

- **Read-only toward the partner.** `POST /events` accepts a stock receipt or shipment (JSON or a full X12 944/945 interchange). Nothing can release stock.
- **Replay-safe.** One message per `(partner_id, source, control_number)`. A replayed identical message returns `DUPLICATE`; a changed replay under the same control number is refused (`CONFLICTING_REPLAY`).
- **Reconciled.** Lines must equal the total (`COUNT_MISMATCH` holds a miscount); units on hand can never go negative (`SHIPPED_MORE_THAN_RECEIVED`).
- **Append-only + tenant-isolated.** `partners`, `partner_members`, `partner_events`, `value_receipts` all have RLS scoped to partner membership; update/delete are blocked by an append-only trigger; a rollback script exists.
- **`/receipts/{id}/proof`** is public — an inclusion proof against a signed tree head, verifiable without an account.

The Value Receipt table enforces reconciliation in SQL: `payer_total_usd = auctum_revenue_usd + partner_share_usd + pass_through_usd`, and `(lot_ref IS NULL) <> (container_ref IS NULL)`.

---

## 4. The two-door architecture (ADR 0005)

- **Field (origin, Vietnam)** writes sealed packets to the origin store (Firestore/Room) with `Idempotency-Key = merkle_root`. Personal data is governed by Vietnam Decree 13/2023 and Law 91.
- **`services/ingest`** verifies hashes, device signatures, and register overlaps, then emits versioned domain events via a transactional outbox to Pub/Sub.
- **Desk (EU/US)** builds a Postgres 16 Tenant Vault **only** from verified events, with RLS on `current_setting('app.tenant_id')` on every tenant table.
- **Zero PII crosses the door.** Every model call passes through `services/relay` (Sovereign Shield), which strips PII, refuses leaky payloads, and logs `{ modelId, promptSha256, responseSha256 }` to the chain. No farmer name, phone, national ID, bank/wallet account, or raw unhashed coordinates enter any external model prompt.

Consequence: importers keep private margin and buyer books isolated, while buyers verify zero-PII Proof Links (`/p/:proofId`).

---

## 5. Repositories, models, and skills → concrete value

The January brief asked how the external repos, Hugging Face, k-dense, nature.com, and the connectors/agents/skills add value. The answer is a **ranked build map** — each item earns its place because it removes a real cost or a real dispute, not because it is technically novel.

| Priority | Feature | Built from | License | Why it earns its place |
|---|---|---|---|---|
| 1 | **Warehouse sidecar + Value Receipt** | Evidence kit (this repo) | — | The first paid product; already demoed in `_inputs/sidecar` |
| 2 | **Plot dispute** | Evidence kit + field app + map research | — | Forest maps misread coffee (see §5.1); a farmer needs a way to answer a wrong flag |
| 3 | **Shipping-paper reader** | `vision-ocr-ai-agent-logistics` + Granite Docling | Apache-2.0 | Reads bills of lading and checks them against each other; a person confirms |
| 4 | **Bean defect assistant** | Roboflow sets (6,332 and 966 images, 17 classes) | CC BY 4.0 | The `services/vision` stub becomes usable; photograph both sides (accuracy 0.727 → 0.908 in the literature) |
| Later | **Partner dashboards** | Apache Superset | Apache-2.0 | Each partner gets its own read-only DB role; graphs/charts on receipts, counts, disputes |
| Later | **Evidence cards for thresholds** | `k-dense-byok` + `scientific-agent-skills` | MIT | Internal research tools (BYOK inference + science Q&A), **not** customer-facing claims |
| Later | **Shared screen components** | `astryx` | MIT | Already mapped to AUCTUM's tokens; avoid its early chart packages |
| Keep separate | AI compliance sidecar / intent ledger | `MASTERNEX.os` (`G:\masternex-repo`) | — | One machine only, behind its own limits page; a second story weakens this raise |
| Keep separate | Entity / trust-planning tools | `wealth-resonance` | — | Useful to the founder, not part of the product |

Other connectors/agents/skills, and how to treat them:

- **`superset`** → embedded read-only analytics per partner (see below).
- **Hugging Face** → inference for the vision/forecast services; **check every model licence first.** Ultralytics YOLO is AGPL-3.0 unless a commercial licence is bought; many HF models are CC BY-NC (non-commercial). `k-dense-byok` (MIT) is the safe BYOK host.
- **`thunderphoke` (ThunderPhone)** → live outbound voice is a `services/relay` pilot. **Stay disabled**; never place a live call without a person's go-ahead (AGENTS §5).
- **`tortellini cnc intelligence`** → appears in the code only as a **disabled adapter**. Keep it isolated and disabled.
- **`consensus`, `Laguna`, `roboflow`, `science`, `wiley scholar gateway`, `webflow`** → research and content-production inputs. They are not customer features; their outputs are cited as evidence sources, never as the product's own results.
- **`superpowers`** → reusable skill/agent patterns; treat as accelerators for the Copartner and field agents, with the same PII shield.

### 5.1 The science that shapes features (nature.com and peers)

| Finding | Source | Feature implication |
|---|---|---|
| NIR separated Yemeni vs other green coffee at ≥98% accuracy | *Scientific Reports* (2024), 221 samples | Offer origin checks only as a **lab partner's signed result**, never as AUCTUM's own claim |
| Portable NIR authenticated 4 Brazilian GIs at 97–100% | *J. Sci. Food Agric.* (2026) | Same: lab-signed, portable-device provenance |
| EUDR maps show ~12% more 2020 forest than FAO; up to 63% of coffee/cocoa/rubber agroforest mapped as forest in Indonesia | *People and Nature* (2025) | The **plot-dispute** feature is grounded in real, measurable false positives |
| Bean-defect CV accuracy drops on unseen beans; photographing both sides helps | peer-reviewed CV literature | Bean-defect assistant stays "advise, not decide"; require both sides |
| Trust in blockchain did not predict willingness to pay in a 400-buyer German study | literature | **Do not sell blockchain.** Sell fewer disputes and faster release |

**Deterministic rules decide; models advise** — the CV/ML outputs above are always advisory, never the final Ship/Hold or floor decision.

---

## 6. Graphs, charts, and front-end UI

The "graphs and charts and front-end UI design" part of the brief is answered by three layers:

1. **Design tokens** — `packages/tokens` is the single source of truth (parchment, ink, oxblood; Fraunces display, Archivo body, IBM Plex Mono for numbers; 2px radius, hairline borders). The partner sidecar already demonstrates a receipt-and-proof panel in these tokens. No new color is invented outside the token set (AGENTS §2).

2. **In-product charts** — the Value Receipt renders the fee split as a **horizontal stacked bar** (AUCTUM share vs. the rest) and the trust stack as a **six-layer ladder** with `accepted` / `recorded` / `self_vouched` / `expired` / `empty` states. These are the "graphs" that make the money and the trust visible in every click. See the sidecar's `.bar` and `#stack` implementations.

3. **Partner dashboards (Superset)** — after the bridge is live, each partner gets a **read-only Postgres role** and an embedded Superset view: containers evidenced, miscounts held, disputes, receipts issued, fee split over time. This is the "performance improvement + analytics" surface for warehouse and importer operators.

Performance budget (from the front-end skill profile): < 2s LCP, < 100ms CLS, WebP/AVIF for raster, inline SVG for badges and seals, `prefers-reduced-motion` respected. The proof panel must verify a Merkle inclusion proof client-side in the visitor's browser — that is a **correctness requirement**, not a nice-to-have.

---

## 7. Honesty notes (keep these in investor and customer material)

- Field packets are **not yet** on the RFC 6962 tree — the public log is. Consolidating them requires a packet schema version bump and an app release (decision open in the evidence kit).
- "Post-quantum signing" and "zero-knowledge proofs" are **not live**. Say: *"signed with Ed25519; post-quantum signing is planned"* and *"signed summary with private fields withheld."*
- EPCIS and VC exports are **shaped to spec, not conformance-certified.**
- `npm ci` currently fails on the platform (`package-lock.json` is stale); `bun install` works and 486 tests pass on `main`. Fix the lockfile before an outside engineer's first `npm` run.
- Rotate the four exposed API keys and remove the committed SQLite log that contains email addresses (see the blueprint's "Fix first" list) **before** any external review.

---

*See also:* [business-engine.md](business-engine.md) · [protocol-transparency.md](protocol-transparency.md) · `docs/adr/0005` and `0006` · `docs/oss-embedding-status.md` · `_inputs/blueprint.txt`.
