# Roaster / Distiller guide — Source with proof, roast with confidence, sell with story

**Who this is for:** coffee roasters, and distillers working with coffee.
**Plans:** Roaster Pro $79/mo · Roaster Business $199/mo · Roaster Scale $399/mo · Founding Roaster $99.50/mo (first 50 members, 24 months). Marketplace: 2.0% of settled card trade (founding 1.25%), paid by the seller.
**Your colour on the platform:** teal.

---

## 1. Getting in

**Create your account** at `/account` → **Create account** → **Roaster / Distiller**. Then pick a plan:

| Plan | Price | Includes |
|---|---|---|
| **Roaster Pro** | $79/mo | Lot Verification, Recipe Versioning (Artisan + Croaster), Menu Builder, Counterparty Score, Order Pipeline, Cooperative Purchase, Marketing Composer, Products, Sales Orders, Customer Feed |
| **Roaster Business** | $199/mo | Pro + email campaigns and automations, **License Compliance** (distillers), multi-seat, **verified farmer relationships with direct lot requests, and De Novo lots** |
| **Roaster Scale** | $399/mo | Business + multi-facility; custom volume |
| **Founding Roaster (24 mo)** | $99.50/mo | Roaster Business at half price for the first 50 paying members, locked 24 months |

**Subscribe** opens Stripe checkout; **Manage billing** on `/account` switches plans or cancels. Without a plan, tools show **UNLOCK WITH …**; signed-out visitors can preview Market, Learn and Map read-only; the tools themselves need an account.

Open your desk (`/app/biz`). Your tools start empty — each one says what it is for and offers "Add your first …". Your home (`/app`) has a **Getting started** checklist: profile, plan, green lot, first roast profile, catalog item, wholesale price list, start your circle, Stripe payouts. It shows:

- **The Inherited Layer pill** — *"You inherited 6 farmer tools."* Expand it to view farmer tools **read-only** (inherited ≠ owned). This is how you see the farm side of your supply chain.
- **Native — 8 roaster tools.** Type `/` to focus the tool filter.

---

## 2. Sourcing with proof

### 2.1 Check a lot — Lot Verification

**Badge Ledger tab:** pick a lot to see its five badges, their evidence and the hash chain, with a verdict of **VERIFIED / PARTIAL / UNVERIFIED**. **Download due-diligence summary** gives you a transparency-record summary for a buyer or importer — the badge chain, cupping record, and the farmer's plot deforestation-risk record (checked — no concern noted / checked — flagged for review / boundary marked, not yet checked / no boundary marked). A lot isn't matched to one specific plot yet, so this lists the farmer's full plot record rather than claiming a false precision. It is a transparency-record summary, not a legal due-diligence determination.

**Intake QC tab** — inspect green coffee when it arrives:

1. Pick the lot, then enter **moisture %, water activity (aw), Category-1 and Category-2 defects, screen size**, and a **cup score** if cupped (leave blank to **hold**).
2. The **live verdict** applies the acceptance criteria as you type:

   | Criterion | Accept |
   |---|---|
   | Moisture | 10.5–12.5% (Revenue Share Exhibit A, read from policy) |
   | Water activity | ≤ 0.70 aw |
   | Category-1 defects | 0 |
   | Category-2 defects | ≤ 5 per 350 g |
   | Screen | ≥ 15 |
   | Cup score | ≥ 80. Recording one needs **CUPPER_TIER_2** (see §5) |

3. Press **File inspection**. The history table keeps every inspection with its verdict (accepted / hold / rejected).

**Cup scores need a credential.** A cup score sets the farmer's revenue-share tier, so it is a financial instrument. The cup-score field opens only for a signed-in cupper holding **CUPPER_TIER_2**, and the database refuses it otherwise. Without the credential, the field shows the reason and a link straight to the lesson that fixes it. You can still file a **hold** without a cup score. A QC manager can grant a time-boxed, reason-required override, which is logged.

### 2.2 Score a supplier — Counterparty Score

Each counterparty gets a score out of 100: **0.45 × verified-badge ratio + 0.35 × (average review ÷ 5) + 0.20 × min(orders ÷ 10, 1)**, with the evidence in a drawer. Use it before you buy from someone new; invite unverified farms to verify.

### 2.3 Request quotes — Order Pipeline → RFQ

1. Under **New RFQ**, enter title, spec (e.g. *Washed · 84+ · ≤ 11.5% moisture*), quantity and need-by date; press **Publish RFQ**.
2. Log quotes as they arrive (supplier, $/kg, lead days, cup, verified badges 0–5).
3. Quotes are ranked by a **value score**: 40 price + 20 lead time + 20 cup + 20 verified badges, each relative to the best quote.
4. Press **Award** on the winner. **Unverified suppliers (0 badges) cannot be awarded.**

The **Pipeline** tab tracks orders through *placed → paid → sealed → shipped → delivered*; each stage change appends a hash-chained handoff event.

### 2.4 Buy together — Cooperative Purchase

- **Group Buys:** organise or commit to a shared lot; commitments that would overshoot the target are refused.
- **Order Cycles:** buying windows that open and close on the clock — *upcoming → open → closed → finalized*.
  1. **Schedule cycle**: name, open date, close date, listing.
  2. While open, commitments made on the Market's group-buy cards count toward it.
  3. After it closes, press **Finalize & settle**: every member's commitment becomes a charge in the **shared ledger**.
  4. Record payments as they arrive; balances show **OWES $…** or **SETTLED**. Overpayments are refused.

---

## 3. Roasting with confidence — Recipe Versioning

**Versions tab:** every roast recipe is a chain of versions (charge °C, drop °C, duration, notes). **New version** chains to the previous one; versions are never edited.

**Artisan Import tab** — bring in a real roast from Artisan:

1. Choose the recipe, then **Choose .alog file** (or **Load sample profile** to try it).
2. The platform reads the file and shows bean (BT) and environment (ET) curves with **TP, Dry end, First crack, Drop** markers, plus **development time ratio**, **weight loss** and **mean rate of rise**. Fahrenheit files are converted.
3. Press **Chain as next version** to add it to the recipe with the measured curve.

**Diff tab:** pick a base and a compare version. You get a field-by-field table (charge, drop, duration, notes, parent hash), an overlaid curve, and **ΔBT at each minute**.

---

## 4. Selling with story

**Your shop inside AUCTUM:**
- **Products & Storefront** (Roaster Pro): roasted coffees, green resale, merch, equipment and services with photos, stock and minimums. Coffee goes live on a verified lot. Products appear in **Market → Shop the network**, on your public profile and, when you press **Promote to Feed**, in the Feed with Order and Contact buttons.
- **Sales Orders & Invoices** (Pro): requested (stock held the moment a buyer orders — not a promise two buyers can both make on the last unit) → confirm → ship → deliver → complete, each step emailed to the customer; numbered invoices, offline payments marked paid; record phone and wholesale orders for CRM customers.
- **Customer Feed** (Pro: CRM · Business: email campaigns and automations): customers and leads in stages (new lead, wholesale lead, customer, regular, advocate), tasks with reminders, wholesale quotes from your price lists, purchase history. Automations can start when a subscriber places a **first order** or an order **ships** — for example a brew guide three days after delivery.


- **Menu Builder → Catalog:** your products with a status lifecycle (draft → active → retired) linked to lots.
- **Menu Builder → Price Lists:** discounts by customer group (e.g. *Wholesale — cafés −12% from 6 kg*, *Co-op members −18% from 30 kg*). Choose a group and an order size to see each catalog item's price; the **best qualifying list wins**. Toggle lists **ON/OFF**.
- **Marketing Composer:** branded posts tied to verified lots, published to the feed with the lot's trust strip.
- **Marketing Studio:** lot cards and posters with your logo, your own colors, and a QR code that links wherever you choose — generated on your device, free.
- **License Compliance** *(distillers)*: licence register with type, jurisdiction, number and **expiry countdowns**; add records as you renew.

---

## 5. Community and learning

- **Feed → Commons and Spaces:** your composer on the Commons posts to your own space — add photos, a video, a lot, or press **LIVE** to broadcast a roast or a cupping from your phone. Join producer circles, follow spaces, and react or reply to build buyer relationships. Post roast releases and cupping results in your roaster space; join producer circles (trade spaces are hidden from consumers). Start your own space (public, trade or farmers-only; open or invite-only), share an **Invite link**, make a member a moderator, and hide off-topic posts with a reason. Comments and likes reach the author under **Notifications**.
- **Cooperative Purchase → Order Cycles:** create a cycle with its window and fee (% and/or flat per member). Members commit inside the window (one line each; a new commit replaces the old). After it closes, **Finalize & settle**: over-subscribed lots are split pro-rata, each member is charged goods plus fee, and each gets a **draft order** to confirm under **My Account**. Record payments as they arrive (overpayments are refused).
- **Learn → Cohorts:** mentor a group through a track: create a cohort, share the 8-character code, follow lessons, assessments and credential state (never drift).
- **Learn:** Track A (*Cupper Certification*, A1–A8) earns **CUPPER_TIER_2**. Its knowledge checks and scenarios are graded on the server. A2 (aroma identification), A3 (lexicon) and A4 (consistency) are practicals recorded by a Q-Grader holding **CUPPER_TIER_1** in the **Assessor desk** on the Learn page. Track B (*Retained Sample Custody*) earns **SAMPLE_CUSTODY**, and Track C (*Exception Handling*) earns **EXCEPTION_ADJUDICATOR**.
- **Drift:** QC managers record calibration sessions. A mean variance beyond ±3 points puts a cupper on **probation** (the gate warns), and three consecutive breaches **lapse** the credential (the gate blocks). An in-band session reinstates it. Only you and the QC manager can see your drift data.

---

## Troubleshooting

| You see | What to do |
|---|---|
| `.alog` "could not read" | The file must contain bean temperatures (`temp2`) and time (`timex`). Re-export from Artisan with CHARGE and DROP marked. |
| "Profile has no CHARGE / DROP events" | Mark CHARGE and DROP in Artisan, save, re-import. |
| Award button refused | The supplier has 0 verified badges — ask them to verify first. |
| Cycle button says "Opens at window start" | Cycles open on their start date; nothing to press. |
| `LOCAL STORE — … PENDING MIGRATION` | Data is held on this device until the operator applies the database update. |

## Settings

Open **Settings** from your account page (or `/app/settings`). There you can upload your photo and logo, edit your name and bio, add a phone number (shown publicly only if you tick the box), set your timezone and currency, and link your website and social pages. You can also choose where notifications go, set a reply-to address for customer emails, save the payment instructions printed on your invoices, and change your password or email, sign out other devices or download your data.

## Cupping tables

With an active cupper credential (Learn Track A earns CUPPER_TIER_2), open **Feed → Spaces → Cupping tables → Convene a cupping table**: pick the lot, name the table, set the time and place, link a roaster if one is buying, choose blind scoring and the number of seats. Certified cuppers take seats; you can add observers (the farmer, a buyer). **Open scoring**, everyone submits the SCA form, then **Close table & publish**. The result goes to the lot's public record and the table's space; the farmer and the roaster each accept before it shows in their own spaces. When someone else links you to a table, the **Accept / Decline** prompt appears on that table in your space.

## Log roasts live with a Croaster
Recipe Versioning → CROASTER LIVE. Pair a Croaster (an inexpensive open-source thermocouple logger) over Bluetooth in Chrome or Edge, tap CHARGE → DRY END → FIRST CRACK → DROP, add weights, and chain the roast as the recipe's next version. Try the demo roast first. On iPhone or over Wi-Fi, record in Artisan and use ARTISAN IMPORT.

## Card payments
Settings → Getting paid → **CONNECT STRIPE**. You get your own Stripe account (you are merchant of record; refunds and disputes are handled in your Stripe dashboard). Buyers then see **PAY ONLINE** on your invoices and orders, and group-buy members pay their balance to you when you coordinate a cycle. AUCTUM keeps its marketplace fee from each card payment (shown in Settings); Stripe's processing fee comes out of your Stripe balance. Paid in cash or by bank? Mark the invoice paid, or seal the wholesale order with **PAID OFF-PLATFORM → SEAL**.

## Sample data and the full guide
Roast profiles has **Load sample data**: one sample recipe with two versions so you can try the diff and Flavor Foundry. **Remove sample data** deletes exactly those rows. Samples never reach your public log or your checklist.
The illustrated guide is at **auctum.coffee/guides/roaster.pdf** (all guides: **auctum.coffee/guides**). Empty tools link to it.

## Share your door

The homepage opens this persona's box directly at `https://auctum.coffee/?door=roaster` (tools, price, why it pays, sign-up preselected). Use it in outreach instead of a bare homepage link.

## Farmer payouts (Phase 4, set-up only)

A request lot shows its payout plan (30 / 20 / 40 / 10 plus a cup-score bonus) and a yes-or-no **farmer's payee ready**. A roaster never sees a farmer's payee name, rail or bank details. Nothing is charged or paid yet (Phase 5).

## Funding a lot (Phase 5, test mode only, not switched on)

Funding is coming soon. When it is switched on, a request lot shows a **Funding** panel. Enter your price per kg to see the quote: the Farmer OSP (paid to the farm in full), the $900 Design & Protocol Fee, the cupper fee and a 1.5% Ledger & Escrow Fee on the OSP, all paid by you, not the farmer. Half of a Design & Protocol Fee you paid on an earlier lot ($450) is credited against this one; it never applies to the lot it was paid on. The OSP must be at least the True Price Floor ($3.00/lb, $6.62/kg). One test-mode charge funds the lot; AUCTUM holds the lot price and releases it to the farmer's payout queue at 30 / 20 / 40 / 10 % as the lot moves, plus a cup-score bonus you top up at feedback. Lots of $10,000 or more may use bank transfer (coming later). You can open a dispute, which pauses releases, or ask for a refund of the part not yet released. Until then you see one grey line, "Funding is coming soon", and nothing else. No real money moves in test mode.

## Verified farmer relationships (Phase 6, needs Roaster Business)
- **What it is.** Have you bought from a farmer before? Open **Market › PARTNERS**, find them by name and send an invitation with a short note. They confirm their side, then an AUCTUM admin checks a prior verified lot or invoice and verifies it. You will see **Needs your answer / Waiting / Verified / Ended** in that order.
- **What you get.** A **direct lot request** on the LOT REQUESTS tab: pick the verified farmer, a protocol version, the kilograms and a roast target. It skips the open-capacity step, and the farmer sees it first, marked DIRECT REQUEST. You and the farmer both get a **Verified relationship** badge on your profiles and on the lot.
- **What it does not change.** The price. The upfront quote (Farmer OSP, $900 Design & Protocol Fee at 50% creditable, Independent Cupper Fee, 1.5% Ledger & Escrow Fee on the OSP) and the $3/lb floor are the same on every lot.
- **Plans.** Verified relationships and **De Novo** protocols need Roaster Business ($199/mo) or higher. On Pro you will see an upgrade card; you can still decline an invitation, leave a relationship, and use House and Semi lots. If you downgrade, your relationships stay but you cannot invite, accept or send direct requests until you upgrade again.
- **Ending it.** Either of you can end a relationship at any time, with an optional reason. It stays on record as ended.

## Profile backgrounds

Settings → Appearance sets your profile cover, the background behind your storefront and an optional 15-second loop video. Upload a photo (JPEG, PNG or WebP, up to 5 MB) or generate a draft from a short description: up to 20 images a month, plus 3 loop videos on a paid plan. Drafts stay private until you approve one, and anything generated carries the AI-GENERATED label on your page.
