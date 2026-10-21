# Farmer guide — Grow more, sell higher, learn free

**Who this is for:** coffee producers and the collectors who work with them.
**What it costs:** nothing, ever. Floor payments are never gated by a subscription or a credential.
**Your colour on the platform:** green.

---

## 1. Getting in

1. Create a free account at **`/account`** → **Create account** → **Farmer** (name, farm, email, password). There is nothing to pay — no plan, no card.
2. Open the platform and choose **Enter the platform**, or go to `/app`.
3. Use the **persona switcher** (top of the app) and choose **Farmer**. The address bar shows `?tier=farmer`.
4. The five icons on the left (bottom on a phone) are your primitives: **Feed · Trust · Biz · Market · Learn**.

> First visit tip: `/app/learn?tier=farmer&first=1` opens Learn with the "start with Track D" welcome.

---

## 2. Your desk (Biz)

Open **Biz**. You'll see your six tools. Tap a tool card to open it in a drawer; tools with sub-tabs show them across the top of the drawer.

### 2.1 Record a harvest — Harvest Log

**Quick Capture tab** — the fastest entry: plot, date, weight, and optional moisture, Brix, pH, temperature. Press **Write entry** (or **Queue entry** when the offline switch is on, then **Sync now** later).

**ODK Form tab** — the guided field form (same rules as ODK Collect forms):

1. Choose the **plot** and **harvest date** (it will not accept a future date).
2. Choose **what you are weighing**: fresh cherry, wet parchment, or dried.
   - *Cherry* asks for **Brix** (5–35) and **ferment pH**.
   - *Parchment / dried* asks for **moisture**; dried coffee must read **9–12.5%** before bagging.
   - *Dried* also calculates **green-equivalent lb** and the **floor value at $3.00/lb** for you.
3. Fix anything shown in red, then press **Finalize & send**.

**No signal?** The form still works. The header says **OFFLINE — SUBMISSIONS QUEUE ON DEVICE** and finalized forms wait in the **outbox** on your phone — they survive closing the browser. When you reconnect they send automatically; you can also press **Send outbox (n)**.

**Download XLSForm survey sheet** gives the form definition as a CSV you can paste into an XLSForm workbook for ODK Collect.

**Farm Records tab** — everything else that happens on the farm, in one timeline with your harvests:

| Log type | Use it for |
|---|---|
| Input | Compost, fertiliser, lime — with quantity and unit |
| Observation | Pest or disease scouting, e.g. "leaf rust 2% of leaves" |
| Activity | Picking passes, pruning, planting |
| Maintenance | Drying beds, tanks, equipment |

Set the status to **Pending (planned)** for future work and press **Mark done** when it happens.

### 2.2 Map your plots — Plot Map

- **Plots & Scores** shows each plot with its coordinates and agronomy scores.
- **GeoJSON → Export GeoJSON** downloads all plots as a standard map file.
- **GeoJSON → Add plot**: paste a Point or Polygon from any GPS app, name it, add variety and altitude, press **Add plot**. For a polygon the platform calculates the centre and the **area in hectares**. Coordinates must be `[longitude, latitude]`.

### 2.3 Know your price — Price Benchmark and Income Floor Tracker

- **Price Benchmark** compares origins and grades against the **$3.00/lb floor** line.
- **Income Floor Tracker** shows what you have been paid this year by kind (floor, share, tips, advances), the five pillars that make up the floor, and lets you **record an advance**.

How you are paid:

| You are paid | When |
|---|---|
| **The floor, $3.00/lb** | Always — independent of the market |
| **A revenue share** of the net above the floor | By cup score: 86+ → 50% · 80–85 → 35% · 75–79 → 20% · 70–74 → 10% · below 70 → none |

*Example:* 1,000 lb at 84 points → $3,000 floor + 35% of $1,200 net = $420 → **$3,420, or $3.42/lb**. At least 80% of every share dollar goes to the named farmer.

### 2.4 Learn — Learning Catalog

Lists every course grouped by track. Press **Enroll →** to start; progress follows you to the Learn page. The **Offline Packs** tab saves whole tracks to your phone (see §4).

---

## 3. Selling (Market)

- **Lots** — your lots appear here once at least one badge is **verified**. *Every listing needs a verified badge.*
- **Cherry Bulk** — pooled cherry purchases for a harvest window.
- **Group Buys** — shared purchases with progress bars and deadlines; below them, **Order Cycles** show which buying windows are open, upcoming or finalized.

---

## 4. Learning (Learn) — free, Vietnamese-first, offline

1. Open **Learn**. Start with **Track D — Producer & Collector**: short, audio-first lessons (D1 *Paid Twice* … D8 *Collector Obligations*).
2. Open a lesson and press **▶**. Track D lessons are read aloud **in Vietnamese** by your phone's own voice — this works without internet. (If your phone has no Vietnamese voice installed, the label says so and the default voice is used.)
3. Take the **quiz**. Pass mark **80%**; three attempts, then a short cool-down. A miss tells you what to review.
4. Finishing a track's final quiz issues a **certificate** with a unique hash (see *Certificates*). Set the **name printed on new certificates** first.
5. **Offline Packs**: press **Save for offline** on a track while you have signal. It shows **ON DEVICE ✓** when saved.

> Doctrine: credentials are advisory. **No credential may gate a floor payment**, and education never feeds a trust score.

---

## 5. Community (Feed)

- Post harvest notes, drying-bed updates and protocol learnings.
- **Spaces**: join your farm's space or a circle such as *Đắk Lắk Fine Robusta Circle*. The **Producer Knowledge Bank** space is **farmers-only** — buyers and consumers never see it.

## 6. Your public profile (Trust)

Your profile at `/p/<your-handle>` shows your lots, badges, cupping scores and reviews — "coffee LinkedIn with receipts." Anyone scanning a bag of your coffee lands on `/scan/<lot>` and sees your name, region, altitude and realised farmgate price.

---

## Troubleshooting

| You see | What to do |
|---|---|
| `LOCAL STORE — … PENDING MIGRATION` | Your entries are saved on this device and will sync once the operator applies the database update. Nothing is lost. |
| Form won't finalize | Look for red messages under fields — usually a missing moisture reading or a value out of range. |
| Outbox not emptying | Check the header says **ONLINE**, then press **Send outbox**. |
| No audio | Your browser has no speech engine; read the text shown under the play button. |
