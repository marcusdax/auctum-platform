# Demo data and the purge

## What is demo
- `profiles.is_demo`: the 12 seed profiles (`user_id is null`) and the profiles of the 11 demo logins (auth metadata `is_demo=true`).
- `accounts.is_demo`: the 11 demo logins.
- Sample tenant rows: rows in the 26 tenant tables with `account_id is null` (the 24 earlier ones plus `lab_tanks` and `lab_slots`, whose rows always belong to an account, so for them it is the demo logins' rows that go).

## Who sees it
- Non-admins see none of it. The RESTRICTIVE `demo_hidden` select policies (via `demo_visible(owner)`) cover profiles and their content tables, `map_pins()` filters demo pins out, and tenant `*_read` policies limit sample rows to admins. A demo login can still see its own profile.
- Admins see everything, marked with the oxblood **DEMO** pill (`src/components/app/DemoPill.tsx`). Map pins carry `demo: true`.

## Delete all demo data (`admin_purge_demo('DELETE DEMO DATA')`)
The purge is admin-only (`admin_guard()`), requires the typed confirmation, and runs as one transaction. It is logged to `admin_audit` as `purge_demo` with the counts per table.

It runs in this order:
1. Trust badges on demo profiles, lots and listings are deleted. They have no FK to their subject.
2. Rows that point at a demo listing or lot through a NO ACTION FK are handled next. A real member's row is **kept and detached** (FK set to null). For example, 2 orders Marcus placed on sample listings survive. Sample rows are deleted.
3. Every FK to `profiles` is deleted in repeated passes until nothing blocks. Cascades handle the rest.
4. Sample and demo-login rows in the 26 tenant tables are deleted. The `lab_slots` guard lets this purge remove booked slots (it checks the `auctum.demo_purge` setting).
5. Seed profiles are deleted. The 11 demo login accounts and their profiles **stay**, flagged and hidden, so the auth users don't break. Their content is gone.

### Hash chains, deliberately
- `transparency_log` (the Merkle log) and `tree_heads` are **never modified**. Their append-only trigger has no bypass, so every published root and inclusion proof stays valid. When a leaf's subject (`ref_id`) was purged, a tombstone is written: `demo_purge_tombstones(table_name='transparency_log', row_id=ref_id, seq, note=leaf_type)`. A verifier can then tell "purged as demo" apart from "missing".
- `trust_badges`, `story_entries` and `recipe_versions` carry per-entity `hash`/`prev_hash` chains. For each deleted row, its id, `hash` and `prev_hash` are copied into `demo_purge_tombstones` first, so a surviving successor's `prev_hash` still resolves.
- `protocol_versions` (Flavor Foundry fermentation protocols) are hash-chained too, but are **not** tombstoned: the purge does not list them, and a protocol's versions are deleted together with the protocol, so no surviving successor can point at a purged hash. Backfilled protocol versions reuse the hash of the roast version they were copied from, and that roast version's hash is tombstoned as above.
- Other append-only ledgers (`recipe_versions`, `certificates`, `green_inventory`, `fermentation_*`, `fermentation_protocols`, `protocol_versions`, `custom_lot_events`) use `forbid_change()`. That function now allows a delete only when the transaction-local flag `auctum.demo_purge=on` is set **and** the caller is a platform admin. Only the purge sets that flag. Each deleted id is tombstoned.

A dry run against production in `BEGIN … ROLLBACK` on 2026-10-26 removed 12 seed profiles, 20 badges, 6 feed posts, 20 sample POS sales and more. It wrote 24 hashed-row tombstones and 25 log-leaf tombstones, and `transparency_log` stayed at 31 rows.

## Seeing the app as any demo plan (admin)

Platform admins can look at the app as any persona **and plan** with the chips and plan select at the top of every app page (the left-rail persona button opens the same menu). The choice is UI-only and stored for the browser session; it never changes data or what the database allows. **Admin → Settings → Demo switch matrix** lists every persona and plan with the tools each one unlocks, and **Demo logins** lists the demo accounts. Funding remains in test mode.
