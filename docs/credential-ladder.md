# Credential ladder (Flavor Foundry Phase 8)

A farmer's standing on AUCTUM is a level, earned from the record and shown as a badge. It gates two actions and nothing else. **It never changes a fee, a price or the order of anything**: the upfront quote (Farmer OSP, $900 Design & Protocol Fee at 50% creditable, Independent Cupper Fee, 1.5% Ledger & Escrow Fee on the OSP) and the $3/lb floor are the same at every level, and there is no way to pay for a level.

Source of truth: `supabase/migrations/20261216000000_credential_ladder.sql`. Pure rules for the screens: `src/lib/ladder.ts`; data hooks: `src/lib/ladderData.ts`; screens: `src/components/foundry/Ladder.tsx`. Parity tests: `scripts/ladder.test.ts`.

## The four levels

| Level | How a farmer gets it | What it unlocks |
|---|---|---|
| **Listed** | Has a farmer account | Appears in the roaster's picker; can finish Track G |
| **Qualified** | A current **Fermentation Operator** credential (finish Track G, Fermentation Processing) | Accept a roaster's HOUSE or SEMI lot request |
| **Proven** | Qualified, plus **3 clean lots** | Accept a **DE NOVO** lot request |
| **Partner** | Proven, plus **one clean lot that an independent cupper scored 86 or higher** | A Partner badge (`ladder.partner_status`, not money-adjacent); the opportunity board (Phase 9) can show Partner-only requests |

**A clean lot** is a roaster-request lot that reached `delivered` or `feedback` with no failed cupping round, no dispute and no refund. A lot that failed a round and was reworked is *not* clean, however well it finally cupped: the point of the level is "this farmer gets it right the first time".

**86** is the top band of the existing lot bonus table (86+ → 5%, 80+ → 3%, 75+ → 1%). **3 clean lots** and **86** are AUCTUM's own definitions and are single-line SQL constants (`ladder_proven_lots()`, `ladder_partner_score()`, `ladder_partner_lots()`), mirrored in `src/lib/ladder.ts` and parity-tested, so changing them is one migration plus one constant.

## Two new credentials from the courses

- **FERMENT_OPERATOR** is issued by completing Track G (`track-g-fermentation-processing`, modules G1 to G5) through the existing `edu_try_issue` path. It is gating, renews yearly (365 days) and is subject to the same states as every credential (active, expiring, stale, probation, lapsed). It is the only thing that makes a farmer Qualified, so if it lapses the farmer falls back to Listed and cannot accept new requests until renewed. Lots already accepted continue.
- **BUYER_LITERATE** is issued by completing Track F (`track-f-buyer-literacy`). It is **advisory**: no action requires it. A roaster who holds it shows a **Buyer Literate** mark on their profile.

Two derived credentials, **LADDER_PROVEN** and **LADDER_PARTNER**, are issued, suspended and reinstated by `ladder_sync(farmer)` from the track record, so the credential event log (`edu_credential_events`, append-only) shows when and why a level was gained or lost. `ladder_sync` runs on three triggers: a lot reaching delivered or feedback, a lot funding row moving to disputed or refunded, and any call to `my_ladder()` or `accept_custom_lot`.

## What is enforced where

- `accept_custom_lot` checks `edu_gate('ladder.accept_lot_request')`, and for a DE NOVO lot also `edu_gate('ladder.accept_de_novo_request')`. Both are money-adjacent, so they **block**; they are not just warnings. The refusal names what is missing and the shortest path (for Track G, the first module and its length).
- `advance_lot_request` refuses `fermenting → qc_cupping` until the lot has **at least one signed fermentation QC check** (`fermentation_qc_checks`, stage fermentation, not hidden) and **none left failing**. A failing check is cleared by signing a later passing check with the same label.
- `lot_request_board()` returns, per lot, `farmerLevel` (for roasters), `acceptCheck` (for the farmer, on a lot still requested) and `qc` (`{checks, failing}` while the lot is scheduled, fermenting or in cupping). `lot_request_farmers()` returns each farmer's `level` for the roaster's picker.
- `my_ladder()` (signed in) returns the level, the next step, the track record and the credential states. `profile_ladder(profile)` (public, callable by `anon`) returns **only** a farmer's level and clean-lot count or a roaster's Buyer Literate flag. No score, no lot, no name, no e-mail.
- The view `farmer_track_record` and every helper are revoked from `anon`, `authenticated` and `PUBLIC`; clients reach them only through the two RPCs above.

## Admins and the demo accounts

Platform admins are given FERMENT_OPERATOR and BUYER_LITERATE in the migration backfill (event reason: administrative certification), the same way every other credential was given to the admin account. Existing Track F or Track G enrollees who had already completed the course are issued the credential by the backfill.

The **Demo Farmer (Free)** account was certified Fermentation Operator by an administrative issue on 2026-10-27 (event reason: *demo account: administrative certification*) so demos can accept requests; it is Qualified, with no clean lots. Applied to prod 2026-10-27 (migration `20261216000000`, recorded).

## Screens

- **Market › LOT REQUESTS** starts with the ladder card: your level, the four steps, what is next, the Track G state and the record (failed cuppings and disputes shown plainly). Roasters see the optional Buyer Literacy line instead.
- On a request the farmer cannot accept yet, the card says why in place of a disabled button's silence ("ACCEPTING NEEDS QUALIFIED LEVEL" or "DE NOVO NEEDS PROVEN LEVEL").
- A lot in `fermenting` shows a **BEFORE CUPPING** hint until the QC checks are in order, and the move to cupping is refused with the same sentence.
- Profile pages show the level badge and clean-lot count (farmers) or the Buyer Literate mark (roasters).
- The roaster's farmer picker shows each farmer's level next to the name. It is information; the roaster can still ask a Listed farmer, who will see the request but be unable to accept until Qualified.

![A Listed farmer: the ladder card and a request they cannot accept yet](screenshots/credential-ladder/desktop-1-farmer-listed.png)

![A Qualified farmer on a phone: De Novo blocked, QC hint before cupping](screenshots/credential-ladder/phone-2-farmer-qualified.png)

![Partner](screenshots/credential-ladder/desktop-3-farmer-partner.png)

![Roaster picker with levels](screenshots/credential-ladder/desktop-4-roaster-picker-and-card.png)

![Profile badge](screenshots/credential-ladder/desktop-5-profile-badge.png)

## Tests

`scripts/ladder.test.ts` (11 tests): constants against the SQL, the level rules (`levelFor` against `ladder_level`), the accept rules, the clean-lot definition in the view, the course-to-credential mapping, the QC prerequisite, the grants discipline, and that the migration never touches a fee, a price or the funding switch. The migration itself was validated in a BEGIN/ROLLBACK script against the production schema covering: Track F and G completion issuing credentials, accept blocked at Listed and allowed at Qualified, DE NOVO blocked until Proven, QC refusal with none, with a failing check and its clearing, Proven at the third clean lot, a failed-then-passed lot not counting, a dispute suspending Proven, Partner at an 87, Track G expiry dropping to Listed, anon access and grants.

## Known limits

- Levels and thresholds are AUCTUM's own definitions, not an industry standard. They are deliberately simple and public.
- A clean lot needs a delivered lot with an independent cupping. Lots run before Phase 3 (no cupping record) do not count.
- Hiding a QC check through the admin console is currently refused by the append-only trigger on `fermentation_qc_checks` (pre-existing; `admin_moderate('qc_checks', …)` updates a table that forbids updates). The ladder ignores hidden checks, so it will behave correctly once that is fixed.
