# Opportunity board (Flavor Foundry Phase 9)

A roaster who has no particular farmer in mind posts an **open lot opportunity**. Farmers whose credential-ladder level allows it see it in a queue, apply, and the roaster picks one. The pick becomes an ordinary lot request, so everything after it is the existing lot lifecycle. **Nothing here can be bought or boosted, and nothing changes a fee.**

Source of truth: `supabase/migrations/20261217000000_opportunity_board.sql`. Pure rules: `src/lib/opportunities.ts`; data hooks: `src/lib/opportunitiesData.ts`; screen: `src/components/foundry/Opportunities.tsx` (Market › **OPPORTUNITIES**). Parity tests: `scripts/opportunities.test.ts`.

## How it works

1. **Post.** A roaster (Market › OPPORTUNITIES) chooses one of their own saved protocol versions, the kilograms (at or above the tier's minimum: HOUSE 300, SEMI 600, DE NOVO 600), a roast target, who may apply, how many days it stays open (1 to 30, default 14) and an optional note of up to 300 characters. A **De Novo** post needs Roaster Business or higher, the same as a De Novo request. A roaster can have **5 open** at once.
2. **Who may apply.** The roaster picks a minimum level: **Qualified and up**, **Proven and up** or **Partner only**. It can never be lower than the gate for accepting that tier: a HOUSE or SEMI post can be Qualified and up, a DE NOVO post needs Proven at least.
3. **Queue.** A farmer sees only the open posts their level reaches, **newest first**, with a count of how many more need a higher level. Roaster names are shown; no e-mail and no ids.
4. **Apply.** The farmer applies with an optional lab window of their own (an open slot with room) and a message of up to 300 characters. One application per post. A farmer can withdraw and apply again while the post is open.
5. **Select.** The roaster sees the applicants **in the order they applied**, each with level and clean-lot count (the same facts as the farmer's public badge), and selects one. The database re-checks that the farmer still meets the level. Selecting creates a normal lot at stage `requested` through the same function as a direct request, marks the post **filled**, and marks the other applicants **not selected**.
6. **Accept.** The farmer must still **accept** the lot in Lot Requests, into a slot, so the Phase 8 level gate and the whole lifecycle apply: scheduled, fermenting, QC cupping with an independent cupper, shipped, delivered, feedback. The lot's cupper fee ($75 for HOUSE and SEMI, $300 for De Novo; AUCTUM keeps 20%) is shown on every card before anyone applies.
7. **Close or expire.** The roaster can close a post at any time (applicants become not selected). A post past its date drops off the queue and shows as expired on the roaster's board.

## What it does not do

- **No paid boosts and no ranking.** There is no column, plan feature or function that promotes a post or an applicant. The queue is newest first; applicants are in apply order; a level is a filter, never a score. A test asserts the migration contains no such term.
- **No new fee.** The upfront quote (Farmer OSP, $900 Design & Protocol Fee at 50% creditable, Independent Cupper Fee, 1.5% Ledger & Escrow Fee on the OSP) and the $3/lb floor are exactly what they are on any lot. Funding is still off in this release.
- **No way around the gates.** The board only creates a `requested` lot; it cannot move a lot to any later stage.
- **Demo accounts stay apart from real ones**: a demo farmer can only apply to a demo roaster's post and the reverse.

## Tables and functions

- `lot_opportunities` and `lot_opportunity_applications`: RLS on, every client privilege revoked; all access is through the RPCs below.
- Client RPCs (signed-in only): `post_lot_opportunity`, `close_lot_opportunity`, `apply_to_opportunity`, `withdraw_opportunity_application`, `select_opportunity_applicant`, `opportunity_board` (role-aware: farmers get the queue, roasters get their posts with applicants).
- Internal helpers, revoked from clients: `opportunity_max_open()` (5), `opportunity_max_days()` (30), `ladder_rank(text)`, `opportunity_floor_level(tier)`, `opportunity_can_apply(farmer, opportunity)`.

## Operations

- Cap and window are one-line functions. Change them in a migration and in `src/lib/opportunities.ts`; the parity test fails until both agree.
- A farmer who cannot apply sees the reason on the card (the same wording as the Lot Requests refusal). Almost always it is Listed: Track G, then the Fermentation Operator credential. See `docs/credential-ladder.md`.
- Posts and applications are ordinary deletable rows (no ledger leaf); the **lot** a selection creates is on the ledger like any other. Tombstone test lots with the pattern in the ops manual, never delete them.

## Limits to know

- Applicants are not scored or recommended by AUCTUM; the roaster decides. Level and clean-lot count are shown because they are public facts already.
- The board does not message anyone. A farmer finds out they were selected on the board and in Lot Requests; there is no e-mail in this release.
