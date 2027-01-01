# AUCTUM Business Engine

**Status:** working paper — grounded in the January 1, 2027 research report, the operating-and-raise workbook, the live repo, and the evidence-kit patch. Prices are proposals; no partner named here has signed anything.

> One sentence: **AUCTUM sells a neutral, standards-based evidence layer that coffee businesses plug into — starting with green importers and ICE-licensed warehouses — where every paid action ends in a Value Receipt, the partner keeps the customer, and AUCTUM earns a stated fee.**

---

## 1. What the business engine is

The business engine is a loop, not a product catalogue. It is built so that **each sale manufactures the next sale**:

1. **A partner's own system records something that matters** — a container arriving, a lot verified, a trade settling.
2. **AUCTUM turns it into sealed evidence and checks it against a published rule** — count, weight, seal, custody, quality.
3. **Someone independent accepts it** — a buyer, a lab, the next holder. AUCTUM vouching for its own record does not count.
4. **A Value Receipt is issued** — what was done, which evidence supports it, what it cost, and who received each dollar. AUCTUM's fee and the partner's share appear on the same page.
5. **The record travels with the lot** — the next business meets AUCTUM already working, with no AUCTUM account required.

Step 5 is the growth engine. It only works if the record **opens without an AUCTUM account** and **survives if AUCTUM closes**. That constraint — portability and a public verifier — is what turns a vendor into infrastructure.

**The atomic unit of the business engine is the Value Receipt.** Every paid action ends in one. Every receipt reconciles to the cent, names a payee for every dollar, refuses hidden money, hidden referrals, and unsupported claims. (Implementation: `packages/evidence/src/receipt.ts`.)

---

## 2. Positioning: evidence layer, not marketplace

- AUCTUM does **not** run a coffee marketplace that competes with importers, warehouses, or roaster software. It sells the **evidence and verification** those businesses already need, and plugs into the systems they already run.
- The first paying wedge is **compliance-grade lot evidence for green importers and ICE-licensed / specialty coffee warehouses** — the two parties with a concrete cost to remove today (manual release orders, count disputes, status calls) and the highest willingness to pay.
- Roaster and shop subscriptions are a **secondary** line, not the lead.

**Why neutral wins (evidence, not assertion):** closed, single-sponsor traceability networks have been abandoned or absorbed — IBM's blockchain supply product (withdrawal notice modified January 14, 2025) and Farmer Connect (acquired by Agridence, announced August 19, 2025). Buyers are wary of locking into a closed vendor. The opening is for a **cheap, portable, verifiable** layer that plugs into incumbents rather than fighting them.

---

## 3. Partner value propositions

Every offer below leaves the partner's **customer, screen, and price** alone. Each price is a proposal. The pattern in every row is the same: **"They keep X. AUCTUM adds Y. AUCTUM charges Z."**

| Partner | What they keep | What AUCTUM adds | Proposed charge | Partner share | First step |
|---|---|---|---|---|---|
| **Warehouse / 3PL** | Its stock system, its floor process, its importer accounts | Sealed intake counts, seal photos, and a record importers can check without calling; fewer disputes | Basic desk free; branded release portal $1,500/month per site; $250 per container | 20% of evidence fees | 90-day read-only shadow run on ~500 lots |
| **Green importer / exporter** | Supplier list, buy prices, customers | Plot, weight, and quality evidence per lot; supplier names held back from buyers | $0.05/lb ≈ $2,100 per 42,000 lb container; first container free | — | One container of 84+ washed Arabica |
| **Coffee software (SaaS)** | The screen, the login, the billing, the customer | Evidence by API, shown inside its own product under its own name | $500/month minimum + $0.25 per accepted record | 25% of usage fees | One roaster workflow |
| **Online marketplace** | Its buyers, its listings, its ranking | A proof panel on each listing and a fee split both sides can see | Part of the trade fee | 25% of the fee | Ten listed lots |
| **Rival verifier / compliance suite** | Its method, its brand, its price, its clients | A neutral record its clients can carry anywhere, including away from AUCTUM | $0.25 per record | — | Exchange one signed record each way |

The five personas are demonstrated live in the **partner sidecar** (`_inputs/sidecar/index.html` + `evidence-kit.js`): a self-contained receipt-and-proof panel a partner can embed without giving up its own software. The partner keeps the customer relationship; AUCTUM becomes the receipt, not the storefront.

### 3.1 Why a competitor says yes

A rival verifier or compliance suite will ask one question: **"What happens if AUCTUM turns against me — or disappears?"** The answer must be structural, in the contract, not rhetorical:

1. **Full export at any time**, including after the contract ends.
2. **A public checker** that works without AUCTUM's servers.
3. **One published price list** — no negotiated, invisible pricing.
4. **No selling to a partner's customers** using that partner's data.
5. **Rank is never for sale.**

This is the "protocol, not policy" promise in commercial form: AUCTUM supplies the verifiable protocol and does **not** impose its own market rules, pricing floors, or ranking on the partner.

---

## 4. Revenue streams, ranked by "passive, no-to-low risk, high reward"

**No stream is both passive and risk-free.** The ones that come closest are software-delivered and unregulated. The ones that *look* easiest — referral fees, lot co-funding, revenue share — carry the most legal exposure.

| Rank | Stream | Gross margin (est.) | Operational burden | Regulatory exposure | Verdict |
|---|---|---|---|---|---|
| 1 | **Evidence API, metered per accepted record** | 80–90% | Low once built | Low (data protection, contract) | Closest to passive |
| 2 | **Hosted proof pages / QR, white-label** | 80–90% | Low | Low–medium (claims must match evidence; Green Guides) | Strong |
| 3 | **EUDR packet export** | 70–85% | Medium (rules change) | Medium — never imply AUCTUM certifies; the operator stays liable | Strong, time-limited pull |
| 4 | **Per-pound / per-container verification** | 60–80% | Medium (onboarding, exceptions) | Low–medium (weights-and-measures) | Best wedge; validate price |
| 5 | **Warehouse sidecar SaaS** | 70–85% | Medium (one integration each) | Low | Good if tied to release-order savings |
| 6 | Opt-in benchmarks / data | 80%+ | Medium | Privacy + antitrust (aggregation safeguards) | Later |
| 7 | Education credentials | 60–80% | Medium | Low | Side line |
| 8 | Certification-mark licensing ("Verified by AUCTUM") | High | High (standards, audits, disputes) | US certification-mark owner may not use the mark on its own goods | Later, with counsel |
| 9 | Sponsored placement | High | Low | FTC endorsement guides; Consumer Reviews rule | **Conflicts with neutrality — avoid** |
| 10 | Referral fees (insurance, finance, lab, freight) | High | Low | Producer licence / loan-brokering / customs-broker rules | Flat, disclosed fees only, after legal review |
| 11 | Lot co-funding / revenue share | n/a | High | Possible securities offering; money transmission | **Do not launch pre-seed** |

**Two items need legal review before any investor or customer sees them as commitments:**

- The hardcoded **$3.00/lb "True Price Floor"** is a minimum price on sellers and raises competition-law questions; it also needs a funding source for when the market falls below it. Keep it, but frame it correctly: the December agreement limits the floor to verified lots of 80+ points, and no customer has signed it.
- **Referral, finance, insurance, and co-funding** streams are the "passive revenue" trap. They read as passive but carry licensing exposure. Only flat, non-contingent marketing fees after counsel.

---

## 5. Pricing (proposed, untested)

From the operating model's Inputs tab. Treat every number as a hypothesis to validate in the pilots, not a result.

| Line | Price | Notes |
|---|---|---|
| Importer verification | $0.05/lb | ≈ $2,100 per 42,000 lb container; first container free |
| Warehouse container evidence | $250/container | Warehouse keeps 20% |
| Warehouse site fee | $1,000–$2,000/month | Low four figures is realistic for the segment |
| Platform API minimum | $500/month | + $0.25 per accepted record |
| Platform share of usage fees | 25% | Inside the 10–30% software-referral norm |
| Rival verifier | $0.25/record | Neutral record, no share |
| Roaster / shop plans | $69–$399/month | Secondary line; founding plans $89.50/$99.50 |

Gross margin lands ~72–79% in the base case. Warehouses bring **roughly half** of base-case 2028 revenue — and none has agreed to anything yet. That is the single largest assumption to de-risk.

---

## 6. The growth flywheel

Each integrator extends reach without AUCTUM hiring a sales team:

- **A warehouse** reaches many importers at once. Its sealed container evidence is the first receipt importers ever see.
- **An importer's container** carries a receipt that a roaster opens when it scans the lot — the roaster meets AUCTUM already working.
- **A SaaS platform** puts the proof panel inside a workflow AUCTUM never had to build, under the partner's brand.
- **A marketplace** puts a proof panel on every listing, and both sides see the fee split.
- **A rival verifier** becomes distribution: its clients carry AUCTUM's neutral record to *their* next counterparty.

The engine compounds because **the record, not the salesperson, moves to the next business.**

---

## 7. What this means for the raise

The price is not the problem ($1.0M post-money SAFE at a $9M cap ≈ 11.1%, in line with Carta's ~$10M median). The weakness is evidence: **0 customers, 0 LOIs.**

The raise opens only when **all four gates** are met:

1. Two or three partners have signed a **paid pilot** with a written price.
2. ODASI's papers, founder stock, and IP are complete (one company, IP assigned, vesting, 83(b)).
3. An outside engineer has reviewed the proof system.
4. No investor page makes a claim the code cannot show.

**Milestones that change the outcome, in order:**

1. One company with a clean cap table and IP chain.
2. A signed paid importer container **and** a warehouse pilot, each with a written per-container price.
3. Ten paying roasters/shops after April 1, 2027.
4. One incumbent integration (a Cropster/Algrano/Agridence-style export, or EUDR packet acceptance by an EU operator).
5. A second commodity or non-coffee customer using the same engine.

**Stop or change course** if no warehouse or importer signs by April 30: the next step is to ask ten of them why, not to raise.

---

## 8. Status on January 1, 2027

| Piece | State |
|---|---|
| Platform (`auctum-platform`) | Live on demo data, billing off; 486 tests pass on `main` |
| Evidence kit | Built on a branch: receipts, trust stack, warehouse messages, open exports, plot disputes; 497 tests pass |
| Partner tables | Tested on Postgres: tenants isolated, rows append-only, rollback works |
| Partners | **0 signed.** Covoya asked for one 84+ container; no warehouse is chosen and the offer is the same for any of them; no pilot letter is signed |

*See also:* [platform-engine.md](platform-engine.md) (the technical engine) · [protocol-transparency.md](protocol-transparency.md) (protocol-not-policy and transparency in every click) · `_inputs/blueprint.txt` (the full working paper) · `_inputs/operating_model.txt` (the model).
