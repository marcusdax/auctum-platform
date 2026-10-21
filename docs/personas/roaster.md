# Roaster / Distiller guide — Source with proof, roast with confidence, sell with story

**Who this is for:** coffee roasters, and distillers working with coffee.
**Plans:** Roaster Pro $49/mo · Roaster Business $149/mo (multi-seat, distillers, scale). Marketplace: 1.0–1.5% of settled trade, buyer side.
**Your colour on the platform:** teal.

---

## 1. Getting in

**Create your account** at `/account` → **Create account** → **Roaster / Distiller**. Then pick a plan:

| Plan | Price | Includes |
|---|---|---|
| **Roaster Pro** | $49/mo | Lot Verification, Recipe Versioning, Menu Builder, Counterparty Score, Order Pipeline, Cooperative Purchase, Marketing Composer |
| **Roaster Business** | $149/mo | Pro + **License Compliance** (distillers) + multi-seat |

**Subscribe** opens Stripe checkout; **Manage billing** on `/account` switches plans or cancels. Without a plan, tools show **UNLOCK WITH …**; signed-out visitors can try every tool in demo mode.

Open your desk (`/app/biz?tier=roaster`). It shows:

- **The Inherited Layer pill** — *"You inherited 6 farmer tools."* Expand it to view farmer tools **read-only** (inherited ≠ owned). This is how you see the farm side of your supply chain.
- **Native — 8 roaster tools.** Type `/` to focus the tool filter.

---

## 2. Sourcing with proof

### 2.1 Check a lot — Lot Verification

**Badge Ledger tab:** pick a lot to see its five badges, their evidence and the hash chain, with a verdict of **VERIFIED / PARTIAL / UNVERIFIED**.

**Intake QC tab** — inspect green coffee when it arrives:

1. Pick the lot, then enter **moisture %, water activity (aw), Category-1 and Category-2 defects, screen size**, and a **cup score** if cupped (leave blank to **hold**).
2. The **live verdict** applies the acceptance criteria as you type:

   | Criterion | Accept |
   |---|---|
   | Moisture | 9–12% |
   | Water activity | ≤ 0.70 aw |
   | Category-1 defects | 0 |
   | Category-2 defects | ≤ 5 per 350 g |
   | Screen | ≥ 15 |
   | Cup score | ≥ 80 |

3. Press **File inspection**. The history table keeps every inspection with its verdict (accepted / hold / rejected).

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

- **Menu Builder → Catalog:** your products with a status lifecycle (draft → active → retired) linked to lots.
- **Menu Builder → Price Lists:** discounts by customer group (e.g. *Wholesale — cafés −12% from 6 kg*, *Co-op members −18% from 30 kg*). Choose a group and an order size to see each catalog item's price; the **best qualifying list wins**. Toggle lists **ON/OFF**.
- **Marketing Composer:** branded posts tied to verified lots, published to the feed with the lot's trust strip.
- **License Compliance** *(distillers)*: licence register with type, jurisdiction, number and **expiry countdowns**; add records as you renew.

---

## 5. Community and learning

- **Feed → Spaces:** post roast releases and cupping results in your roaster space; join producer circles (trade spaces are hidden from consumers).
- **Learn:** Track A (Cupper Certification, 8 lessons) and Track B (Retained Sample Custody) are aimed at roasters. Completing a track issues a hash-identified certificate.

---

## Troubleshooting

| You see | What to do |
|---|---|
| `.alog` "could not read" | The file must contain bean temperatures (`temp2`) and time (`timex`). Re-export from Artisan with CHARGE and DROP marked. |
| "Profile has no CHARGE / DROP events" | Mark CHARGE and DROP in Artisan, save, re-import. |
| Award button refused | The supplier has 0 verified badges — ask them to verify first. |
| Cycle button says "Opens at window start" | Cycles open on their start date; nothing to press. |
| `LOCAL STORE — … PENDING MIGRATION` | Data is held on this device until the operator applies the database update. |
