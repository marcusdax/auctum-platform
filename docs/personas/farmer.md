# Farmer guide — Grow more, sell higher, learn free

**Who this is for:** coffee producers and the collectors who work with them.
**What it costs:** nothing, ever. Floor payments are never gated by a subscription or a credential.
**Your colour on the platform:** green.

---

## 0. Ask AUCTUM — just talk

Tap **Hỏi AUCTUM / Ask AUCTUM** (the round button; drag it wherever you like). Tap the big microphone and speak in your own language, or tap a picture (🌱 care, 🍒 harvest, ☀️ drying, 🫙 fermenting, 💰 price, 📒 records). The answer is read aloud; tap **Nghe lại / Listen again** to hear it again, and the green button opens the right page. No account needed. On a phone with a recent Chrome you can tap **Dùng không cần mạng / Use without internet** once on Wi-Fi to keep a small helper on the phone for places with no signal.

## 1. Getting in

1. Create a free account at **`/account`** → **Create account** → **Farmer** (name, farm, email, password). There is nothing to pay — no plan, no card.
2. Open the platform and choose **Enter the platform**, or go to `/app`.
3. Sign up as a **Farmer**. Your persona comes from your account, and after you confirm your email you land on your Farmer home with a **Getting started** checklist (profile, first plot, harvest, first lot, price check, a Learn module, your farm on the map). Each step ticks itself when you do it.
4. The five icons on the left (bottom on a phone) are your primitives: **Feed · Trust · Biz · Market · Learn**.

> First visit tip: `/app/learn?first=1` opens Learn with the "start with Track D" welcome. Learn, Market and Map can be previewed without an account.

---

## 2. Your desk (Biz)

Open **Biz**. You'll see your tools. Tap a tool card to open it in a drawer; tools with sub-tabs show them across the top of the drawer.

### 2.1 Record a harvest — Harvest Log

**Quick Capture tab** — the fastest entry: plot, date, weight, and optional moisture, Brix, pH, temperature. Press **Write entry** (or **Queue entry** when the offline switch is on, then **Sync now** later).

**ODK Form tab** — the guided field form (same rules as ODK Collect forms):

1. Choose the **plot** and **harvest date** (it will not accept a future date).
2. Choose **what you are weighing**: fresh cherry, wet parchment, or dried.
   - *Cherry* asks for **Brix** (5–35) and **ferment pH**.
   - *Parchment / dried* asks for **moisture**; dried coffee must read **10.5–12.5%** before bagging, the band in Exhibit A of your Revenue Share agreement.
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

### 2.3 Know your price — Price Benchmark and Income Guarantee Tracker

- **Price Benchmark** compares origins and grades against the **$3.00/lb floor** line.
- **Income Guarantee Tracker** shows what you have been paid this year by kind (floor, share, tips, advances), the five pillars that make up the floor, and lets you **record an advance**.

How you are paid:

| You are paid | When |
|---|---|
| **The floor, $3.00/lb** | Always — independent of the market |
| **A revenue share** of the net above the floor | By cup score: 86+ → 50% · 80–85 → 35% · 75–79 → 20% · 70–74 → 10% · below 70 → none |

*Example:* 1,000 lb at 84 points → $3,000 floor + 35% of $1,200 net = $420 → **$3,420, or $3.42/lb**. At least 80% of every share dollar goes to the named farmer.

### 2.4 Learn — Learning Catalog

Lists the six tracks and their modules, the same curriculum the Learn page teaches. Signed in, press **Enroll →** on a track. Tap any module to open it on the Learn page. Your progress comes from your transcript on the server. The **Offline Packs** tab saves whole tracks to your phone (see §4).

### 2.5 Crop Health

Photograph a leaf (the camera opens in-app) and get a same-minute classification against the five most common coffee leaf problems — rust, leaf miner, Cercospora, brown leaf spot, red spider mite — with a severity level, a confidence score and one short note on what to do next. Optionally tag the photo to a plot. Capped at 20 photos a day. Advisory only, not a lab diagnosis.

### 2.6 Field Intelligence

Pick a plot and see its live 7-day weather forecast, growing-degree days (base 10°C) and total rainfall, plus a soil profile (pH, organic carbon, nitrogen, clay, sand) read straight from that plot's coordinates — no typing required. Press **Check now** under Satellite View for a vegetation reading from the latest cloud-free Sentinel-2 pass over the plot — how dense and healthy the canopy looks from space, with the pass date and cloud cover. This needs an administrator to switch it on; until then it reads "not switched on for this server yet."

### 2.7 Farm Activities

Plan and check off field work (planting, pruning, fertilizing, pest control, harvest, irrigation) and work through an 8-item organic-certification readiness checklist for your own records — a working checklist, not a certifying body's standard.

### 2.8 Sensor Readings

Log soil moisture, soil temperature, air temperature, humidity and rainfall readings by hand (a device-ingest path for real sensors is a natural next step, not built yet). The latest reading for each type shows as a card, and low soil moisture is flagged.

### 2.9 Export Readiness

Shows which of your plots are ready for export, in three states: **Needs your help** (mark its edges in Plot Map), **Being checked** (edges marked, AUCTUM staff are looking at it — this never holds up your payment at the floor price), and **Ready** (checked, no concern noted). Download a plain export record for a buyer's paperwork — your name, location, the plot's location, area, how it was marked, and the check result once there is one.

### 2.10 Marketing Studio

Build a farm-gate sign or poster with your logo, your own colors, and a QR code that links wherever you choose. The QR is generated on your device — nothing you type here is sent anywhere until you choose to share it. Free.

---

## 3. Selling (Market)

**Run your own sales in AUCTUM (free):**
- **Products & Listings:** add cherry, parchment or green lots with photos, price per kg, stock and a minimum order. A coffee product goes live only on a lot with a verified badge (the same rule as every Market listing); until then, save it as a draft. Press **Promote to Feed** to post it — buyers can order or message you straight from the post.
- **Orders & Invoices:** orders arrive from the Market, your profile and the Feed with stock already held — a second buyer can't order what the first one just claimed. **Confirm**, **Mark shipped** with a note (truck number, pickup time), **Mark delivered**. Each step emails the buyer. **Issue invoice** gives it a number (INV-0001…) and emails it; when the money arrives by bank transfer, cash or mobile money, **Mark paid**. Took an order by phone or at the stall? **Record an order** for a buyer in your CRM.
- **Buyers CRM:** every buyer who orders or messages you is added automatically, with their history. Add follow-up tasks, quotes and notes. **Buyer updates** sends harvest news to buyers who opted in (500 emails a month free).


- **Lots** — your lots appear here once at least one badge is **verified**. *Every listing needs a verified badge.*
- **Cherry Bulk** — pooled cherry purchases for a harvest window.
- **Group Buys** — shared purchases with progress bars and deadlines; below them, **Order Cycles** show which buying windows are open, upcoming or finalized.

---

## 4. Learning (Learn) — free, Vietnamese-first, offline

1. Open **Learn**. For farmers it opens in **Tiếng Việt**; change it with **Ngôn ngữ / Language** at the top right.
2. The page starts with **readiness**: which credentials you hold, what expires, and what you would be blocked or warned from, each with its reason and the shortest lesson that fixes it.
3. Start with **Track D — Producer & Collector**, marked **START HERE**:
   - D1 *You are paid twice*
   - D2 *Reading your True Price Receipt*, with a worked receipt
   - D3 *What a cup score is*
   - D4 *The five tiers*
   - D5 *Moisture and drying*, the 10.5–12.5 % band
   - D6 *Disclosing a protocol deviation*
   - D7 *Your rights*
   - D8 *Collector obligations*
4. Open a module and press **▶ Nghe / Listen**. Your phone's own voice reads the lesson in Vietnamese, and this works without internet. Then press **Đánh dấu đã học xong / Mark lesson complete**. With no signal, the completion is **saved on the phone and syncs later**, and it counts only once however many times it syncs.
5. Each module has its own short check. Press **Bắt đầu bài kiểm tra / Start assessment**, answer, then **Nộp để chấm / Submit**. The server grades it, and the answers are never sent to your phone. The pass mark comes from policy (80 %). If you miss, the result tells you how many items to review, and you can re-sit.
6. Finishing Track D issues **PRODUCER_ONBOARDED**. It is **advisory only**: it never gates anything, least of all your payment.
7. **Collectors:** after reading D8, sign the **pass-through attestation** (Exhibit C: at least 80 % of every share dollar passes through to the farmer, at most 20 % is kept, and the floor is remitted within 3 business days). Signing issues **COLLECTOR_PASSTHROUGH_ATTESTED** for 12 months.
8. **Offline Packs:** press **Save for offline** on a track while you have signal. It shows **ON DEVICE ✓** when saved.

Vietnamese lessons are marked *machine translation — awaiting review*. For contract terms, the English Revenue Share agreement governs.

> Doctrine: **no credential may gate a floor payment**, and education never feeds a trust score.

---

## 5. Community (Feed)

- **Commons and Spaces:** post harvest photos, drying-bed videos or go **LIVE** from the field with your phone; everything you post lands in your own space and the Commons. Start a circle for your co-op (farmers-only if you like) with streams such as *Harvest updates* and *Processing*.
- **Cupping tables on your lots:** when a certified cupper scores one of your lots you are notified and added to the table's space. After the table closes, choose **Accept** to show the panel result in your space, or **Decline** — nothing is posted until you decide.

- Post harvest notes, drying-bed updates and protocol learnings.
- **Spaces**: join your farm's space or a circle such as *Đắk Lắk Fine Robusta Circle*. The **Producer Knowledge Bank** space is **farmers-only** — buyers and consumers never see it. Add a photo to a post (up to 3 MB); comment and like; invite-only spaces need a link from their owner.
- **Your co-op's channel:** a co-op can send you a link like `/app/learn?channel=ea-tam-coop` with only the tracks it wants you to take, and its announcement on top.
- **Learning without signal:** save a track for offline (lesson audio and pictures are saved too), and press **Save to sit offline** on a quiz while you still have signal. Answer it later in the field; it is graded when the phone reconnects.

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

## Settings

Open **Settings** from your account page (or `/app/settings`). There you can upload your photo and logo, edit your name and bio, add a phone number (shown publicly only if you tick the box), set your timezone and currency, and link your website and social pages. You can also choose where notifications go, set a reply-to address for customer emails, save the payment instructions printed on your invoices, and change your password or email, sign out other devices or download your data.

## Your pin on the map
Settings → MAP LOCATION. Use your phone's GPS, tap the map, or use the centre of your mapped plots. Choose area (≈ 5 km, the default), exact, or hidden. Your pin shows **VERIFIED ORIGIN** once you have mapped plots and a lot with a verified origin badge — buyers can filter for exactly that.

## Sample data and the full guide
Farm records has **Load sample data**: three sample log entries. **Remove sample data** deletes exactly those rows. Samples never reach your public log or your checklist.
The illustrated guide is at **auctum.coffee/guides/farmer.pdf** (all guides: **auctum.coffee/guides**). Empty tools link to it.

## Share your door

The homepage opens this persona's box directly at `https://auctum.coffee/?door=farmer` (tools, price, why it pays, sign-up preselected). Use it in outreach instead of a bare homepage link.

## Get paid (Phase 4, set-up only)

Market › **Get paid** lets a farmer record who is paid for custom lots: themselves, their co-op or their exporter (a co-op or exporter needs the `COLLECTOR_PASSTHROUGH_ATTESTED` confirmation). The payee picks a payout rail (Payoneer by default, Wise, or a manual fallback) and only the bank name and last four of the account are kept. Each accepted lot gets a milestone plan (30 / 20 / 40 / 10 plus a cup-score bonus). **No money moves**; payouts are Phase 5. Rails are stubs until AUCTUM's Payoneer and Wise business accounts exist. Only the farmer and AUCTUM admins see payee details.

## Funding and milestone releases (Phase 5, test mode only, not switched on)

Funding is coming soon. When it is switched on, your lot shows what you receive and when: **you pay nothing**; the roaster pays AUCTUM's 5 % fee on top. Each milestone (30 % when you accept, 20 % when fermentation starts, 40 % when the roaster has the coffee, 10 % at feedback, plus any cup-score bonus) moves from *held by AUCTUM* to *queued for payout* when the lot reaches it. Until Payoneer and Wise are connected, a queued release reads "ready, waiting for the payout provider (not live)". You can open a dispute, which pauses releases. You never see the roaster's fee, the cupper fee or the ledger. No real money moves in test mode.

## Verified roasters (Phase 6, free for farmers)
- **Prove who you have worked with.** Open **Market › PARTNERS**, find a roaster you have shipped to and invite them with a short note, or accept an invitation that arrives there. When you both confirm, an AUCTUM admin checks a prior verified lot or invoice and verifies it. Nothing else is needed from you.
- **What you get.** A **Verified relationship** badge on your profile (it shows the roaster's name) and on lots you run together. A verified roaster can send you a **direct lot request**: it appears first on your LOT REQUESTS board marked DIRECT REQUEST, and you do not need an open slot to receive it. You still choose whether to accept, and the cupper fee and the fees shown are the same as on any other lot.
- **No price change, no cost to you.** It is free for farmers, AUCTUM's fees (the $900 Design & Protocol Fee and the 1.5% Ledger & Escrow Fee) fall on the roaster, and the $3/lb floor holds for every lot. Roasters need Roaster Business ($199/mo) to invite, accept or send direct requests; you can always decline or end a relationship.
- **Ending it.** Either of you can end it at any time, with an optional reason.

## Profile backgrounds

Settings → Appearance sets your profile cover and the background behind your shopfront. Upload your own photos of the farm (JPEG, PNG or WebP, up to 5 MB). On a paid plan you can also generate a draft from a short description; it carries the AI-GENERATED label once you approve it.
