# AGENTS.md — AUCTUM Platform Engineering Protocol

This repository holds `auctum-platform`: the unified workspace pairing **AUCTUM Field** (`apps/field`) and **AUCTUM Importer's Desk** (`apps/desk` / Door 06: The Steward), sharing one evidence chain (`packages/chain`), one set of deterministic domain rules (`packages/domain`), shared schemas (`packages/contracts`), unified design tokens (`packages/tokens`), and backend verification services (`services/ingest`, `services/desk-api`, `services/relay`, `services/vision`, `services/eo`, `services/forecast`, `services/assistant`).

Every coding agent and human reviewer reads this file before making any change.

---

## 1. House Rules (Non-Negotiable)

1. **Money & Weights**: Money is stored as `numeric(14,4)` in SQL and serialized as decimal strings in JSON (`"3.0000"`). Never use floating-point numbers for money calculations or storage. Weights are integer grams (`bigint` in SQL, `integer` in JSON).
2. **No Polymorphic Foreign Keys**: A table row that can reference a lot or a container carries two nullable columns (`lot_id`, `container_id`) and a SQL `CHECK ((lot_id is null) <> (container_id is null))` constraint.
3. **Insert-Only Evidence, Events & Audit Rows**: Evidence packets, outbox events, and audit logs are append-only. A correction writes a new row referencing `supersedes`.
4. **Actionable Blocked States**: Every rejected packet, failed gate, or hold decision carries:
   - `code`: stable machine-readable identifier (e.g. `BOUNDARY_OVERLAP`, `FLOOR_DEFICIT`)
   - `reason`: plain-language sentence a person can read
   - `remedy`: concrete next action to resolve the block
5. **Working Shown & Stored**: Every computed financial, mass-balance, or agronomic figure stores its inputs and `formulaVersion` alongside the output.
6. **DecisionNeeded Over Assumptions**: Business threshold decisions that require human sign-off raise an explicit `DecisionNeeded` record rather than silently assuming defaults.
7. **Zero-PII Crossing the Door**: No farmer name, phone number, national ID, bank/wallet account, or raw unhashed farm coordinates leave the origin store or pass into any external AI model prompt. Every model call passes through `services/relay` (Sovereign Shield), which strips PII, refuses leaky payloads, and logs `{ modelId, promptSha256, responseSha256 }` to the evidence chain.
8. **Deterministic Rules Decide; Models Advise**: Models explain, extract OCR candidates, forecast quantile bands, or flag satellite anomalies; tested TypeScript/Python rule engines compute final Ship/Hold verdicts, floor/share checks, and regulatory filings.
9. **Terminology & Brand**: Use uppercase `AUCTUM` in prose (`AUCTUM.COFFEE` for the mark), American English spelling (`color`, `flavor`, `mold`, `judgment`, `labeled`, `standardized`, `organization`), and zero hype claims (`designed to` instead of `guarantees`).

---

## 2. Role Boundaries

| Role | Owns | Must Not |
| :--- | :--- | :--- |
| Sprint Lead | Ticket sequence, feature flags, integration checks | Merge unreviewed or failing code |
| Domain Engineer | `packages/domain`, `packages/chain`, `services/desk-api` | Change a rule without a failing test first |
| Schema Reviewer | `infra/sql/*`, `supabase/migrations/*` | Approve a migration without RLS on `tenant_id` tables or rollback script |
| Security Reviewer | Row-level security, `firestore.rules`, `services/relay`, secret hygiene | Skip cross-tenant isolation tests or commit secrets |
| Front-End Engineer | `apps/desk`, `src/pages/StewardDesk.tsx`, `packages/tokens` | Invent colors outside `packages/tokens` or use unverified smooth surfaces |
| Mobile / Field Engineer | `apps/field`, `src/pages/CollectorDesk.tsx`, outbox sync | Weaken device vault storage or skip idempotency keys |
| Data & ML Engineer | `services/vision`, `services/eo`, `services/forecast` | Ship a defect or alert model without per-class evaluation / calibration |
| QA & Code Reviewer | `scripts/*.test.ts`, contract tests, E2E checks | Mark any step done without running tests & build checks |

---

## 3. Ticket Template

```markdown
## <Verb> <thing> (Sprint N)
Why: <business outcome in one line>
Files: <paths>
Test first: <failing test name and assertion>
Done when: <observable result>
Out of scope: <what not to touch>
Decisions needed: <human sign-off items or none>
```

---

## 4. Definition of Done

- [ ] Failing test written first, now passing; domain code tested thoroughly.
- [ ] Typecheck (`tsc -b`), build (`vite build`), preflight (`npm run preflight`), and test suite (`npm test`) pass.
- [ ] Database migrations include `tenant_id` RLS policies and verified rollback scripts.
- [ ] Every blocked state returns `code`, `reason`, and `remedy`.
- [ ] Money uses decimal strings / `numeric(14,4)` and weights use integer grams.
- [ ] Zero PII in logs, events, Proof Links, or model prompts.
- [ ] Feature flags configured; billing stays off until M4 (1 April 2027); Tortellini CNC adapter stays isolated/disabled.

---

## 5. Stop and Ask a Person Before

1. Deploying to production or altering production data.
2. Submitting a real due diligence filing to live EU TRACES-NT or sending live outbound messages to farmers, collectors, or buyers.
3. Placing any live outbound voice call (`services/relay` / ThunderPhone pilot).
4. Changing the `$3.00/lb` specialty floor, `Market + 15%` 70–79 track, `80/20` upside split, moisture bands, or `±0.5%` container tolerance.
5. Enabling paid billing or adding paid external service keys.
6. Deleting production branches, tables, or audit records.
