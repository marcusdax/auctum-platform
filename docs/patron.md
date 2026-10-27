# Patron

Patron is the fifth persona: a buyer who commissions high-value Flavor Foundry lots. It is the premium way into AUCTUM.COFFEE, by application. Migration `20261220000000_patron.sql`; rules in `src/lib/patron.ts`; tests in `scripts/patron.test.ts`.

## How a Patron gets in

1. A free account (consumer persona) opens `/patron` (linked from `/foundry`: **Apply for Patron access**) and fills in the application: who is commissioning, role, website, scale (a first lot, several lots, an ongoing program), the commission in a few sentences (40 to 1,500 characters), and who introduced them.
2. An administrator reads it under **Admin → Patron applications** (`/app/admin?section=patrons`) and approves, or declines with a reason (3 characters or more). Both are written to `admin_log`, and the applicant is notified in the app.
3. Approval runs `patron_set_persona`, which sets the persona on `accounts` and `profiles`. Nothing else grants it: sign-up still coerces any unknown tier to consumer, `?tier=patron` works only for admins (View as), and no client can write the persona.
4. A non-consumer account cannot apply. Patron access is held on its own account.

## What a Patron does

- **Commissions** (Market › COMMISSIONS, `?tab=commissions`; also the Patron's home): a brief, a tier (House 300 kg, Semi 600 kg, De Novo 600 kg minimum, from `lot_request_moq_kg`), kilograms, delivery (roasted by the roaster, or green delivered to the Patron), either a named roaster or the board, an optional named farm, and optionally named cuppers (up to 5; a De Novo lot needs 3 or more, or none). At most 10 commissions may wait for a roaster.
- **Follows** each commission on a milestone strip (the eight lot stages, with the time each was reached) and opens its **provenance dossier**: farm, roaster of record, protocol (name, version, tier, hash; never the dials), lab slot, cupping rounds and scores, roast target, published roast recipe, release status. Milestones carry stage and time only; the private notes between farm and roaster never cross.
- Can **withdraw** a commission nobody has taken, or **open cupping** (stop naming cuppers) once it is in production.

## The roaster's side

A roaster sees commissions **addressed to it**, the **board** (the Patron's identity is shown as "A Patron" until the roaster takes it), and the ones it **holds**. To take one the roaster chooses one of its own protocol versions (the tier must match), a farm (the one the Patron named, if any) and a roast target. That creates an ordinary lot request, so the farm's accept, the lab slot, the cupping gate and the ledger are the existing ones. If the farm declines or the roaster cancels, the same roaster may request another farm. The roaster of record publishes the roast recipe into the dossier. A roaster may decline a commission addressed to it.

## Who pays

| Party | Pays |
|---|---|
| Patron | Nothing to AUCTUM. No subscription, no platform fee. Any price for the coffee or the work is agreed with the roaster directly. |
| Roaster of record | The existing Foundry terms, unchanged: the 5% lot fee, the $900 design fee credited against the lot, and the cupper fee ($75 House or Semi, $300 De Novo panel). |
| AUCTUM | Keeps 20% of the cupper fee. |

Funding stays OFF: nothing moves through AUCTUM today. The migration adds no rate. **Any Patron price is a decision for Marcus** (see below).

## Security

- Tables `patron_applications` and `patron_commissions` have RLS on, no anon policy, and no client insert or update policy; every write is a `security definer` RPC that re-checks `auth.uid()` and the persona.
- Every Patron RPC is revoked from `public` and `anon`. Internal helpers (`patron_dossier_json`, `patron_is_patron`, `patron_set_persona`) are not executable by `authenticated`.
- Demo accounts never mix with real ones (`lab_account_is_demo` check on every pick list and every claim).
- A Patron cannot read `custom_lots` or `custom_lot_events` directly.

## Operating it

- Demo login: `demo+patron@auctum.coffee` (password in `/workspace/demo/creds.tsv`, listed under Admin → Settings → Demo logins, never in docs).
- Support: "I applied and nothing happened" means the application is pending; "I was approved but see the consumer home" means a refresh or a new sign-in. To revoke, set the tier back to consumer under Admin → Users & roles; the Patron's commissions stay on the record.
- Cupper nomination: `custom_lots.patron_cupper_ids` narrows `lots_awaiting_cupping` and `record_lot_cupping` to the named cuppers, who must still hold the credential and pass the independence checks.

## Decisions for Marcus

1. **Patron pricing and who pays.** Today the Patron pays AUCTUM nothing and the roaster of record pays the existing fees. Options: keep as is; a Patron membership; a platform fee on a commission; or a pass-through of the cupper fee. None is set.
2. **Approval criteria and a reapply cooldown.** There are none: an administrator reads and decides. Suggested: a named organization, a plausible scale, and a reference.
3. **Cupper nomination** is an exclusive list with a release option; independence is still enforced by the existing attestation and business-name checks.
4. **The dossier hides the protocol dials** and shows only the hash; the roaster may choose to share more outside AUCTUM.
5. **The Patron's identity is hidden on the board** until a roaster takes the commission.
