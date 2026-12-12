# Shop / Bar guide — Buy verified, tell the story, keep the margin

**Who this is for:** café, bar and coffee-shop owners, managers and bar staff.
**Your colour on the platform:** navy.

## Your account and plan

1. Go to **`/account`** → **Create account**, choose **Shop / Bar**, enter your name, business, email and a password (8+ characters).
2. Pick a plan:
   | Plan | Price | Includes |
   |---|---|---|
   | **Shop Pro** | $69/location/mo | All 14 shop tools |
   | **Shop Business** | $179/location/mo | Shop Pro + Email Campaigns, Automations, CRM, multi-location |
   | **Shop Scale** | $349/location/mo | Business + multi-seat teams across locations (custom from 5 locations) |
   | **Founding Shop (24 mo)** | $89.50/location/mo | Shop Business at half price for the first 50 paying members, locked 24 months |
3. **Subscribe** opens secure Stripe checkout; after paying you return to `/account` and the tools unlock within seconds.
4. **Manage billing** (on `/account`) changes plan, updates your card, shows invoices or cancels.

Without a plan, tools show **UNLOCK WITH SHOP PRO** and open an upgrade card. Before you sign in you can preview Market, Learn and Map read-only; the business tools need an account. After sign-up you land on your Shop home with a **Getting started** checklist: profile, plan, menu items, first customers, loyalty card, table QR, start your circle, first campaign.

---

Your desk (`/app/biz`) has **12 native tools**, plus two Inherited Layer pills showing the **14 farmer and roaster tools** read-only — so you can see the evidence behind everything you buy.

---

## Daily routine (bar staff)

| When | Tool | Do |
|---|---|---|
| Every sale | **POS Integration → Register** | Tap items, check the ticket, **Charge** |
| Customer gives their phone | **Loyalty → Punch Cards** | Find card → **Mint stamp token** → customer scans → **Redeem token** |
| New customer with a code | **Loyalty → Referrals** | **Attribute** the code; **Record first purchase** after they buy |
| Delivery arrives | **POS Integration → Inventory** | **Post move** → *Receive* |
| End of day | **POS Integration → Inventory** | Log *Waste*; check items marked **REORDER** |

## Weekly routine (manager)

| Tool | Do |
|---|---|
| **Menu Engineering** | Review the quadrant matrix; re-price or retire items |
| **Customer Feed → CRM** | Follow up contacts flagged **ROTTING** |
| **Customer Feed → Email Campaigns** | Send the week's lot-arrival or win-back campaign |
| **Review Aggregation** | Import new Google reviews; refresh JSON-LD |
| **Procurement Ledger** | Export the purchase book (CSV) for the accountant |

---

## 1. Selling — POS Integration

**Register:** tap item tiles to build a ticket (use −/+ to adjust), check subtotal, tax (8.75%) and total, then **Charge**. Each charge:
- writes an order to the ledger,
- records **one sales line per item** (this feeds Menu Engineering), and
- posts a **stock move** for each retail bag sold (this feeds Inventory).

**Inventory:** on-hand per SKU is the sum of all moves. Post **Receive**, **Sale**, **Waste** or **Adjust (+)** moves with quantity and a note. A move that would take stock below zero is refused. Items at or below their reorder point show **REORDER** (12 ea, 3 kg, 10 l by default).

## 2. Pricing — Menu Engineering

**Matrix tab** (Kasavana–Smith method, from the last 28 days of real till sales; beverages and retail are analysed separately):

| Quadrant | Meaning | Action |
|---|---|---|
| **KEEP-FRONT** | Popular and profitable | Feature it; hold the price |
| **WORKHORSE** | Popular, low margin | Trim cost or raise price carefully |
| **RE-PRICE** | Profitable, unpopular | Reposition, re-name, train staff to suggest it |
| **RETIRE** | Neither | Strike it from the menu |

*Popular* = at least 70% of an even share of its group's sales. *Profitable* = contribution margin at or above the group's units-weighted average. Edit a price inline — prices at or below cost are refused — and the quadrant re-derives.

**Recipe Costing tab:** each drink or bag has a recipe card (e.g. espresso: 18 g coffee, cup and lid, water). The tool totals the **cost per unit** and **food-cost %**, and compares it with the cost on your menu (Δ). Add or remove ingredient lines; press **Apply cost to menu** to update the menu cost the matrix uses.

## 3. Regulars — Loyalty

**Members & Points:** named members accrue and redeem points (redemptions above the balance are refused); tiers brass → silver → gold.

**Punch Cards** — phone number is the card, no app needed:
1. Type the customer's phone in any format and press **Find / open card** (add their name if it's a new number).
2. Press **Mint stamp token** — a QR appears, valid for **120 seconds**.
3. The customer scans it; paste the scanned payload and press **Redeem token**. The card gains a stamp.
4. Every 9 stamps (default) earns a reward; the card rolls over automatically.

*Fraud guards:* a token works once only, expires after 120 s, and must have been minted at this till.

**Referrals:**
1. **Issue a code** for a regular (e.g. `LEDGER-AMARA`). Share the link shown — it opens the lot story page with the code attached.
2. When a new customer arrives with a code, **Attribute** it (code, name, phone).
3. After their first purchase, **Record first purchase** — the referrer gets a stamp on their punch card.

*Blocked:* self-referral, a phone already referred, existing customers, unknown codes.

## 4. Marketing — Customer Feed

**Posts:** publish updates to your customers' feed.

**Email Campaigns:**
1. **Subscribers:** add people with **Add subscriber (double opt-in)** — they start *unconfirmed*. Press **Record opt-in** when they confirm, **Unsubscribe** when asked. Attributes (favourite drink, visits, spend, last visit) are JSON and drive segments and merge tags.
2. **Segments:** all confirmed, or RFM groups — **Champions**, **Loyal**, **At risk**, **New**. Unconfirmed subscribers are never mailed.
3. **New campaign:** write the subject and body using merge tags — `{{ .Subscriber.name }}`, `{{ .Subscriber.email }}`, `{{ .Subscriber.attribs.favorite }}`. Use **Preview as** to read it as any subscriber; unknown tags are flagged.
4. **Save draft**, then **Send to n — export outbox**. The platform renders each message and downloads an **.mbox** file to hand to your email provider. Duplicate sends are blocked.

**Automations** (build once, run on triggers):
- Trigger: *contact confirms opt-in*, *first visit*, or *no visit in 30 days*.
- Nodes: **Send email**, **Wait n days**, **Condition** (visits / spend / points / emails opened), **Adjust points**. Re-order with ↑, remove with ×.
- **Point rules** score activity (visit, purchase, email open/click, review, referral).
- **Dry-run over contacts** shows each contact's path — nothing is sent or written. **Activate / Pause** controls the automation.

**CRM:** contacts move through **First visit → Regular → Advocate → Wholesale lead** with ← →. Each stage has a "rot" window (14 / 21 / 30 / 10 days); quiet contacts are flagged **ROTTING**. Open a contact to see the activity timeline and **Log activity** (note, visit, email, task). Duplicate phone/email is refused.

## 5. Provenance and SEO

- **QR Generator → Sheet:** one QR per SKU linking to its lot's scan page, printable with cut marks.
- **QR Generator → Print Batch:** choose error correction (**Q** recommended for print), optionally put the **AUCTUM seal in the centre** (forces level **H**), tick SKUs, and **Download ZIP** — vector SVGs plus `manifest.csv`.
- **Story Ledger:** write hash-chained stories tied to purchases; publish or unpublish. The **Cupping Context** tab surfaces recent public cupping scores on your lots, so a story can cite a real score.
- **Curated Lots:** pick verified lots for your bar's shelf.
- **SEO Pages:** per-SKU title, meta description and JSON-LD; copy or download.
- **Schema Export:** your full `CafeOrCoffeeShop` JSON-LD (address, menu, rating, items) for your website.
- **Marketing Studio:** counter signs and posters with your logo, your own colors, and a QR code that links wherever you choose — generated on your device, free.

## 5b. Online Store and Vendors

- **Online Store** (Shop Pro): retail bags, merch, equipment, gift cards and classes for online orders, with the same order → invoice → payment flow as the roasters and farmers (each step emailed to the customer). Promote a product to the Feed to reach regulars and other members.
- **Vendors** (Shop Pro): the roasters and farmers you buy from on AUCTUM with order counts and spend, a one-click **Reorder** at today's prices, and contacts for suppliers outside AUCTUM. Your own purchases are under **Market → My orders**, with invoices to download.

## 6. Reviews — Review Aggregation

- **Rollup:** average, platform vs. Google counts, distribution, and **AggregateRating JSON-LD**. The markup counts **only first-party reviews** — Google's rules forbid re-marking up Google reviews.
- **Google Import:** choose your Google Business Profile export (the API's reviews JSON, or a CSV with `review_id,author,rating,text,date`), **Preview**, then **Import n new**. Already-imported reviews (same Google id) are skipped.
- **Google Sync & Widget:** enter your location name (`accounts/…/locations/…`, from Business Profile settings), press **Connect Google** and approve. New reviews then arrive every 6 hours (**Pull now** for an immediate pull; untick **Automatic** to stop). Below it, copy the **script** or **iframe** line into your own website to show your reviews; it never adds AggregateRating markup.

## 6b. CRM (Shop Business)

- **Custom fields:** open **Custom fields** under the pipeline and add the fields your wholesale customers need (number, date, select, yes/no, text). The database refuses values that don't fit.
- **Tasks:** on a contact, add a follow-up with a due time and a reminder. Reminders arrive in **Feed → Notifications** (and by email if you turned email on). Open tasks, overdue first, sit above the pipeline.
- **Quotes:** pick menu items and quantities, choose one of your price lists, **Draft quote**. The server prices it (your list's minimum applies), then **Email** sends it to the contact and logs it on the timeline. Mark it **Accepted** or **Declined** when they answer.
- **Purchase history:** every register ticket that carries the contact's phone (any format, +84 or 0…) is listed with visits, spend and usual order.

## 7. Money

- **Margin Dashboard:** full-screen COGS-to-price view per SKU.
- **Procurement Ledger:** every purchase joined to its listing, with running totals and **CSV export**.

## 7b. Community (Feed)

Post new menu items, latte-art videos and events from your shop's space, follow your roasters' spaces, and go **LIVE** for a tasting. Followers and members are notified when you go live.

## 8. Learning (Learn)

- **Track F — Buyer Literacy** (free, optional) gives bar staff the facts behind the story: reading a verification record, why cup scores are never rounded, retained samples, EUDR documentation.
- **Track E — Document Intake** earns **DOC_OPERATOR** for anyone accepting documents into the ledger. It is renewed by a monthly calibration set recorded by a QC manager.

---

## Troubleshooting

| You see | What to do |
|---|---|
| `LOCAL STORE — … PENDING MIGRATION` | Data is saved on this device until the operator applies the database update; it syncs afterwards. Use one device per tool until then. |
| "Token expired" | Mint a new token — they last 120 seconds. |
| "Token already used" | Working as designed: each token stamps once. |
| Campaign won't send | Check the segment has confirmed subscribers and no **unresolved merge tags**. |
| Menu matrix shows 0 units | No till sales in the last 28 days for that item — ring sales through **Register**. |
| "Apply cost to menu" greyed out | The menu couldn't be loaded from the server; reconnect and reopen the tool. |

## Settings

Open **Settings** from your account page (or `/app/settings`). There you can upload your photo and logo, edit your name and bio, add a phone number (shown publicly only if you tick the box), set your timezone and currency, and link your website and social pages. You can also choose where notifications go, set a reply-to address for customer emails, save the payment instructions printed on your invoices, and change your password or email, sign out other devices or download your data.

Shop Pro accounts can link a till under **Settings → POS**: create a link, copy the token (shown once) into your POS or integration, and sales are imported by SKU or barcode. Revoke the link to stop it.

## Barcodes on your QR codes
Add your product's barcode (GTIN / EAN-13) in Biz → products, or the barcode field on a menu item. QR codes you print from the QR tool then follow the GS1 Digital Link standard: retail scanners read the barcode and lot, and any phone camera opens the lot's story. Use barcodes your business owns through GS1.

## Card payments
Connect Stripe in Settings → Getting paid to take card payments on your invoices and online orders — the money goes straight to your own Stripe account. Buying green or roasted coffee? **PAY ONLINE** appears on invoices from sellers who take cards (Market → My orders). Buyers never pay AUCTUM fees.

## Sample data and the full guide
The CRM has **Load sample data**: three sample contacts at different stages. **Remove sample data** deletes exactly those rows, and samples never tick your checklist.
The illustrated guide is at **auctum.coffee/guides/shop.pdf** (all guides: **auctum.coffee/guides**). Empty tools link to it.

## Share your door

The homepage opens this persona's box directly at `https://auctum.coffee/?door=shop` (tools, price, why it pays, sign-up preselected). Use it in outreach instead of a bare homepage link.

## Profile backgrounds

Settings → Appearance sets your profile cover, the background behind your storefront and an optional 15-second loop video. Upload a photo (JPEG, PNG or WebP, up to 5 MB) or generate a draft from a short description: up to 20 images a month, plus 3 loop videos on a paid plan. Drafts stay private until you approve one, and anything generated carries the AI-GENERATED label on your page.
