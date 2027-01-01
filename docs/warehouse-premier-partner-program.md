# AUCTUM.COFFEE — Premier Storage Partner Program (Warehouse Opt-In & Fractional Group-Buy Playbook)

> **Governance Notice:** Commercial, operational, and California 2027 regulatory playbook for onboarding specialty coffee warehouses into the **AUCTUM Premier Storage Partner** network. All California affiliate-nexus, bailment, and Marketplace Facilitator determinations must be signed off by licensed California SALT counsel / CPA before activating Track 2 cash referral payouts.

---

## 1. Category Positioning: Why Warehouses Opt In

Specialty green-coffee warehouses face two structural margin limits:
1. **Commoditized pallet storage** (replace the illustrative tariff in the calculator with each facility's own published monthly bag rate) with low differentiation and minimal switching cost.
2. **Manual split-lot friction:** Micro-roasters, cafes, and community cupping circles want 22 lb, 25 lb, or 50 lb splits of high-scoring micro-lots, not full 69 kg jute/GrainPro bags. Splitting bags manually creates paperwork, broken provenance, and small-buyer accounts-receivable risk.

**The AUCTUM Premier Value Proposition:**
- **\$0 Basic Desk to Opt In:** Warehouses receive the AUCTUM Basic Warehouse Desk (`evaluateReleaseGate`, 48-hour release clock, `demurrageGuard`, `shelfLife` moisture/water-activity log, `summarizeStorageRecord`, and `triageTailLot`) at \$0 software cost; branded multi-importer release portals (\$1,500/mo/site) and Container Evidence Receipts (\$250/container, 20% warehouse share) remain off until April 1, 2027.
- **Paid Branded Release Portal:** A release portal under the warehouse's own name, for several importers, is \$1,500/month per site. It is optional, it is not built yet, and billing stays off until April 1, 2027. The basic desk never requires it.
- **Pre-Funded Fractional Group-Buy Revenue (Track 3):** Importers propose Fractional Spot Pools on stored bags (`warehouse_split_pools`), and the warehouse physically checks the bag before opening the pool (`open_split_pool`). Micro-roasters and shops reserve whole boxes until filled. On six 25 lb boxes at \$15/box (\$90 gross), break-even after timed setup/packing labor and cartons is **\$7.77/box**, leaving **\$43.40/bag** before rent, insurance, and overhead (40 bags/mo is roughly \$1,736; time five real splits at the pilot site before quoting final rates).
- **Opt-In Vendor Subscription Incentives (Tracks 1 & 2):** Warehouses embed their unique AUCTUM referral code (`partners.kind = 'warehouse'`) on digital Warehouse Receipts (`WR#`), Delivery Orders (`DO#`), and storage statements, earning Track 1 subscription credits (credits only in California until written California tax adviser sign-off) while giving referred vendors **15% off Month 1**.
- **Retention Moat for Stored Clients:** Every AUCTUM.COFFEE feature (4-Ring Sovereign Shield, EUDR Art. 9 inheritance, `.alog` roast versioning, shop margin/QR tools, and consumer Scan-to-Story) rides directly on stored lots, turning the warehouse into an irreplaceable logistics partner.

---

> **FSMA 204:** Coffee is not on FDA's Food Traceability List, and FDA has been directed not to enforce the rule before July 20, 2028. Lot-split records are a voluntary operational service to buyers. Do not sell them as FSMA 204 compliance.
>
> **California Repacking Tax Caveat (CDTFA Annotation 435.0900):** California treats storage for a buyer's convenience as untaxed, while mixing or fabrication labor can be taxable unless charges are separately stated and cleared for food/coffee repacking. Obtain written California SALT adviser sign-off before quoting 0% tax on split-repacking labor.

## 2. Opt-In Incentive Tracks & California 2027 Compliance Guardrails

| Track | Incentive Structure | Qualification & Payout Base | California 2027 Regulatory Posture |
| :--- | :--- | :--- | :--- |
| **Track 1 · SaaS Credits & Directory Placement (Default CA Opt-In)** | 1 month of referred vendor's base SaaS plan (up to \$399/vendor, up to 12/yr) credited toward AUCTUM Enterprise Warehouse Analytics / WMS connectors + Priority Directory placement. | Qualifies on vendor's **2nd paid invoice**. Calculated strictly on **net base SaaS** (never on SB 122 sales tax). | **Credits only in California** until a California tax adviser signs off in writing. |
| **Track 2 · Cash Vendor Bounty & Premier Volume Rev-Share (Opt-In, Gated)** | 1 month base SaaS bounty (up to \$399 for Roaster/Shop; up to \$1,000 for Door 06 Steward Importers). At **13+ active retained tenants**, adds **10% net monthly SaaS rev-share** for 12 months. | Qualifies on **2nd paid invoice**; W-9 & 1099-NEC required; strictly net of discounts and SB 122 sales tax. | **Gated in California** by `CA_WAREHOUSE_AFFILIATE_NEXUS_REVIEW` until CPA signs off `us_ca_warehouse_affiliate_nexus` or AUCTUM is CDTFA-registered at M4 (April 1, 2027). |
| **Track 3 · Fractional Split-Handling Fees (All Opt-In Warehouses)** | Warehouse sets its own per-box split/repacking fee (starting benchmark \$15/box; break-even \$7.77/box on 25 lb boxes), collected directly by the warehouse when a pooled bag fills. | Paid directly on warehouse's own Merchant-of-Record rail before physical bag split begins. | **Separate bailment/handling invoice** (never bundled with AUCTUM SaaS). Storage is untaxed; confirm repacking-labor treatment under CDTFA Annotation `435.0900` with a California tax adviser. |

---

## 3. California 2027 Four-Rail Unbundled Settlement Firewall

Under California SB 122 (effective January 1, 2027, CDTFA Emergency Regs. `1502.2`, `1600` to `1600.3`), bundling taxable SaaS with nontaxable storage or exempt coffee risks contaminating the entire invoice with 7.25% to 11.75% sales tax. AUCTUM enforces four isolated settlement rails:

1. **Rail 1 · Warehouse Storage & Split-Handling Fee:** Real-property bailment storage (untaxed) and separately stated split-handling labor invoiced directly by the warehouse as Merchant of Record (verify coffee repacking-labor treatment under CDTFA Annotation `435.0900` with California tax counsel).
2. **Rail 2 · Wholesale Green Coffee to Roasters/Shops (0% CA Sales Tax):** Exempt sale for resale when buyer submits a valid **California Resale Certificate (`CDTFA-230`)** stored in `public.tax_exemption_certificates` (`certificate_type = 'resale'`).
3. **Rail 3 · Unprepared Whole-Bean Coffee to Consumer Circles (0% CA Sales Tax):** Exempt food for home consumption under **CA RTC § 6359** (prepared hot cafe drinks remain taxable at retail by the shop). Default fulfillment routes **Warehouse -> Licensed Roaster/Shop -> Consumer Circle** (`b2b_roaster_shop`) to keep food-repackaging liability with licensed roasters.
4. **Rail 4 · AUCTUM SaaS Subscription (SB 122 Taxable):** Billed directly by AUCTUM, sourced billing-address-first (Reg. `1600`), with Blanket MPU (Reg. `1600.2`), Out-of-State Safe Harbor, and \$5M Direct-Pay (Reg. `1600.1`) support.

---

## 4. Warehouse Onboarding Sequence (4 Steps)

1. **Explicit Opt-In & Facility Verification:** Warehouse operator signs into AUCTUM, reviews the Bailment & Title Boundary (`AUCTUM` never takes title to stored coffee), enters its FDA Food Facility Registration or California CDPH Processed Food Registration number, and starts in `pending` status on Track 1 credits until staff review.
2. **QR & Referral Code Placement:** Warehouse receives its unique `partners` code (`kind = 'warehouse'`) and embeds the scannable QR block onto digital Warehouse Receipts (`WR#`), Delivery Orders (`DO#`), and monthly storage statements.
3. **First Importer Fractional Spot Pool:** A stored importer listed in `warehouse_clients` proposes a 69 kg specialty micro-lot split (`status = 'proposed'`). The warehouse physically verifies the bag on its floor and runs `open_split_pool` so buyers see only boxes left, facility, and fee (`warehouse_pool_board()`), never the importer identity or lot code.
4. **Consolidated Pick-and-Split Release:** Once whole packs are reserved (`tailGrams` explicitly disclosed, `expected_loss_grams` measured), direct charges settle across isolated rails, the warehouse prints pre-generated Ed25519 Scan-to-Story QR and GS1-128 box labels, and AUCTUM emits append-only lot-split records for every split share.

---

## 5. California Warehouse Owner & CPA FAQ

- **Does AUCTUM take title to our stored coffee or act as a bailee?** No. AUCTUM provides software and provenance record keeping only (`Legal.tsx` §1). The warehouse remains bailee and Merchant of Record for storage and split-handling fees.
- **Will California SB 122 tax our storage or bag-splitting fees?** SB 122 taxes remote prewritten software, not bailment storage, provided storage and handling charges are invoiced separately by the warehouse and never bundled onto AUCTUM's SaaS invoice. Separately confirm California sales tax treatment of coffee repacking labor under CDTFA Annotation `435.0900` with a California tax adviser.
- **Does opting into Track 1 create California sales tax nexus for our warehouse?** A California warehouse already has physical presence in California; its bailment storage fees remain nontaxable. For AUCTUM (if operating remotely), Track 2 cash payouts to a California warehouse are gated behind `us_ca_warehouse_affiliate_nexus` CPA sign-off so affiliate nexus is never triggered inadvertently.
- **How are consumer group buys handled safely?** By default (`b2b_roaster_shop`), warehouses release green splits strictly to licensed roasters and shops (with `CDTFA-230` resale certificates), who roast, package, and fulfill local Consumer Circles under their existing retail food permits.
