# Payments rail + repricing — sprint plan (amended)

Source: *Auctum — Payments-Rail Implementation Blueprint* (October 2026, HEAD `4eade5d`). This file is the
engineering plan as executed; the blueprint's business rationale lives outside the repo. Amendments to the
blueprint are marked **AMENDMENT** with the reason.

## Goal

1. A corrected plan catalog: Shops $69 / $179 / $349 (per location), Roasters $79 / $199 / $399, a Founding-50
   tier at exactly 50 % of Business ($89.50 shop, $99.50 roaster) for the first 50 paying logos, farmers and
   consumers free forever. The uncatalogued $499 / $1,499 / $4,000 supply-side block is removed and replaced by
   an "Auctum Verified (coming)" waitlist.
2. A Stripe Connect payments rail so buyers pay sellers by card for business-suite invoices, legacy wholesale
   orders and group-buy cycle balances — additive, behind `PAYMENTS_ENABLED` (off until the go-live checklist).
3. Money-table hardening: no client can mark an order paid; farmer payouts are written through one RPC.

Non-goals (deferred to their triggers): brand "Verified" tier, education fees, roasted-kg metering, annual
toggle, multi-currency, escrow, bridging `orders` ↔ `sales_orders`.

## Creeds (merge blockers)

- The $3.00/lb farmer floor and all floor payments are never gated, held or conditioned on payment state.
- Never advertising, never paid rank.
- Farmers and consumers are never charged platform fees and never need a connected account.
- Webhook idempotency follows the `billing_events` pattern.
- Offline-first: payment actions fail closed with a clear message; offline drafts keep queueing; no payment
  writes in demo mode.
- All fee math is server-side in SQL; every money parameter comes from Vault settings or the plan catalog.

## AMENDMENT 1 — direct charges, not destination charges

The blueprint chose destination charges on the premise that "the charge lives on the seller's account" and
"refunds/disputes debit the seller". Stripe's Connect documentation says the opposite for destination charges:
the charge settles to the platform, Stripe debits the platform for its fees, refunds and chargebacks, and with
Express accounts the platform is responsible for disputes and fraud. Direct charges deliver what the blueprint
intends, so (decided by the founder, 2026-10-23):

- Sellers onboard a **Stripe-dashboard (Standard-type) account** through Account Links — they own their Stripe
  dashboard, refunds and disputes. Accounts are created with `controller` properties
  (`stripe_dashboard.type = full`, `fees.payer = account`, `losses.payments = stripe`).
- PaymentIntents are created **on the connected account** (`Stripe-Account` header) with
  `application_fee_amount`. The browser confirms with `loadStripe(pk, { stripeAccount })`.
- Stripe charges its processing fee to the seller directly. Auctum's application fee is therefore
  **marketplace take + platform margin** only. The processing fee (`PAYMENTS_PROCESSING_FEE_PCT` /
  `_FLAT_CENTS`) is quoted for disclosure, never collected by Auctum, and never written to `fee_ledger`.
- Refunds are seller-initiated in their own dashboard. On `charge.refunded` the webhook refunds Auctum's
  application fee proportionally (full refund → whole take back) and writes negative `fee_ledger` rows — so the
  ledger and the money agree (the blueprint's "reverse the take in the ledger but don't refund the fee" was
  inconsistent).

## AMENDMENT 2 — the catalog reaches hosted through a new migration

Regenerating `20261021000000_auth_billing.sql` only helps fresh databases (applied migrations never re-run).
`scripts/gen-billing-migration.ts` now also writes `20261119000000_plan_catalog.sql`, an idempotent upsert of
every plan. When a plan's amount changes, its `stripe_price_id` is cleared so checkout cannot charge the old
price for the new number; existing subscriptions keep their own price id (grandfathered) and the webhook still
maps them by `price.metadata.plan_code`. `create-checkout-session` additionally refuses when the Stripe price's
`unit_amount` differs from the catalog (`price_mismatch`).

## AMENDMENT 3 — fee parameters are readable by SQL

`payment_quote` runs in Postgres, which cannot see Edge Function secrets. Fee parameters therefore live in Vault
(set on the Settings page, `app_<NAME>`) and are read by one definer function, `payment_param(name)`, whose
defaults table is the only place default values appear. Stripe keys stay secrets read by Edge Functions.
`STRIPE_PUBLISHABLE_KEY` is a Vault setting returned by `create-payment-intent` — no build-time env needed.

## Further amendments found while building

- **AMENDMENT 4 — fee ledger kinds.** With direct charges Auctum never earns processing, so `fee_ledger.kind` is
  `marketplace_take | platform_margin | refund_reversal | adjustment`; `payments` gains `margin_cents` and
  `refunded_cents`, and a check that `application_fee_cents = take_cents + margin_cents`.
- **AMENDMENT 5 — refunds move money, not just the ledger.** `refund_payment` returns the take to hand back and
  the webhook refunds exactly that much of the application fee (idempotent per event). Margin is kept.
- **AMENDMENT 6 — cash-paid wholesale orders.** `paid` means a settled card payment. A seller paid off-platform
  seals the order directly (`advance_order` placed → sealed, logged "settled off-platform (seller-confirmed)");
  otherwise offline trade could never progress past `placed`.
- **AMENDMENT 7 — no double payment for group buys.** A cycle's draft orders are `orders` rows too; the quote
  refuses them (`pay_through_cycle`) so members pay once, through their cycle balance to the coordinator.
  Settled card-payment lines in `cycle_ledger` are locked against coordinator edits.
- **AMENDMENT 8 — one live charge per bill.** `create-payment-intent` reuses an open payment for the same bill
  (or cancels it if the amount changed), so two clicks never create two chargeable PaymentIntents.
- **AMENDMENT 9 — founding seats enforced.** `billing_plans.seat_limit` (50, generated from the catalog) closes
  founding checkout automatically (`founding_full`) instead of relying only on an ops step.
- **AMENDMENT 10 — Verified waitlist.** The Pricing page's "Auctum Verified (coming)" link is a real list
  (`join_brand_waitlist`, admin-readable only), not a dead link.
- **Sign-up fix carried into the generator.** The hosted-schema fallback in `handle_new_auth_user` had been
  hand-edited into the generated billing migration; it now lives in `scripts/gen-billing-migration.ts` so
  regeneration keeps it.

## Open-source survey (GitHub, 2026-10-23)

| Project | Licence | Use in this sprint |
| --- | --- | --- |
| [stripe/stripe-mock](https://github.com/stripe/stripe-mock) | MIT | **Adopted (tests).** The e2e payments section runs `connect-onboarding` and `create-payment-intent` against stripe-mock (Stripe's OpenAPI-validated fake) when no test key is set, so request shapes are checked without a Stripe account. |
| [stripe/stripe-js](https://github.com/stripe/stripe-js) + [stripe/react-stripe-js](https://github.com/stripe/react-stripe-js) | MIT | **Adopted (dependency).** Payment Element inside `PaymentSheet` only — card data never touches Auctum. |
| [stripe-samples/accept-a-payment](https://github.com/stripe-samples/accept-a-payment) | MIT | **Pattern.** PaymentIntent → Payment Element → `confirmPayment` with `redirect: "if_required"` and a return URL. |
| [stripe/stripe-connect-rocketrides](https://github.com/stripe/stripe-connect-rocketrides) | MIT | **Pattern.** Account Link onboarding with refresh/return URLs and status polling. |
| [stripe/stripe-node](https://github.com/stripe/stripe-node) | MIT | Already used (17.7.0) by the billing functions; the rail reuses it. |
| [stripe/stripe-cli](https://github.com/stripe/stripe-cli) | Apache-2.0 | **Tooling.** `stripe listen --forward-connect-to` for test-mode webhooks (ops manual). |
| [juspay/hyperswitch](https://github.com/juspay/hyperswitch) | Apache-2.0 | **Pattern.** Transition-guarded payment state machine; out-of-order events never move a payment backwards. |
| [stripe/sync-engine](https://github.com/stripe/sync-engine) | Apache-2.0 | Considered, not adopted: mirrors the whole Stripe account into a `stripe` schema and adds a service; the rail needs four narrow, RLS-scoped tables. |
| [stripe/connect-js](https://github.com/stripe/connect-js) / react-connect-js | MIT | Deferred: embedded onboarding/payout components are a follow-up once sellers ask for in-app payouts. |
| [dinerojs/dinero.js](https://github.com/dinerojs/dinero.js) | MIT | Not adopted: `Intl.NumberFormat` over integer cents is enough for USD-only. |
| [theory/pgtap](https://github.com/theory/pgtap) | PostgreSQL | Not adopted: RLS is already tested hostile-client over REST in `platform-e2e.mjs`. |
| adrienverge/localstripe | GPL-3.0 | Rejected (licence; stateful fake not needed). |
| getlago/lago | AGPL-3.0 | Rejected (licence; usage metering is out of scope). |

## Tracks (executed in merge order A → B → C → D → E → F)

**A — catalog.** `src/lib/plans.ts` (Scale + Founding codes, cents-aware `fmtPrice`), generator writes the base
migration and `20261119000000_plan_catalog.sql`, `scripts/plans.test.ts`. Shop plans check out with a location
quantity. Founding checkout closes after 50 founding subscriptions.

**B — rail core.** `20261120000000_payments_rail.sql`: `connected_accounts`, `payments`, `payment_events`,
`fee_ledger` (append-only), `payouts`, `payment_id` on `orders` / `sales_orders` / `invoices`, `payment_param`,
`payment_quote`, `settle_payment`, `fail_payment`, `refund_payment`, `connect_status`, `record_farmer_payout`,
transparency-log `payment` leaf. Edge Functions `connect-onboarding`, `create-payment-intent`,
`payments-webhook`, shared `_shared/payments.ts`. `scripts/payments.test.ts`.

**C — settlement.** `20261121000000_settlement_integration.sql`: `advance_order` (the only stage machine;
`paid` only via `settle_payment`). Order pipeline uses the RPC; fake-order seeding removed; the CHARGED-fiat
order insert removed; cycle balances payable online; Income Guarantee writes through `record_farmer_payout`.

**D — frontend.** `src/lib/payments.ts` (the only payments client), `PayButton` / `PaymentSheet` /
`ConnectCard`, catalog-driven Pricing page, founding cards in the paywall, PAY ONLINE on invoices with the fee
disclosure, Connect card in Settings, plan strings from the catalog.

**E — RLS tightening.** `20261122000000_rls_tightening.sql`: drop `advance orders`, orders insert requires a
signed-in user, `farmer_payouts` inserts only through the RPC, public payout reads kept (transparency creed).

**F — docs and harness.** e2e `payments` section, `PLAN_CODES` in one place, README / ops manual / persona
docs / Copartner notes, go-live checklist.

## Go-live (human, after deploy)

1. Stripe: Connect platform profile, KYC, branding; register the Connect webhook endpoint for
   `payments-webhook` (events: `payment_intent.succeeded`, `payment_intent.payment_failed`, `charge.refunded`,
   `charge.dispute.created`, `charge.dispute.closed`, `account.updated`, `payout.paid`, `payout.failed`).
2. Settings → Payments: `STRIPE_CONNECT_WEBHOOK_SECRET`, `STRIPE_PUBLISHABLE_KEY`, fee parameters; decide
   `PAYMENTS_PLATFORM_MARGIN_BPS` (ships unset = 0).
3. Create live recurring prices for the 8 paid plan codes with `metadata.plan_code`; archive the old $49/$149
   prices (grandfathered subscribers keep them until they change plan).
4. $1 live charge + refund rehearsal with one onboarded seller, then set `PAYMENTS_ENABLED=true`.
5. Platform terms + fee-disclosure copy; pricing-change notice to existing subscribers.
